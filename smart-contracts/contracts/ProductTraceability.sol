// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IParticipantRegistry} from "./IParticipantRegistry.sol";

/// @title ProductTraceability
/// @notice Laptop batch registration, quality inspection, and full-batch custody transfers.
/// Permissions are read from ParticipantRegistry. A failed inspection rejects the batch
/// permanently. The current custodian changes only after the designated recipient accepts.
contract ProductTraceability {
    enum BatchStatus {
        Unknown,
        Registered,
        Approved,
        Rejected
    }

    enum CustodyStage {
        Manufacturer,
        Distributor,
        Retailer
    }

    enum TransferStatus {
        Unknown,
        Pending,
        Accepted
    }

    enum ActivityType {
        BatchCreated,
        InspectionRecorded,
        TransferAccepted
    }

    struct Batch {
        string batchId;
        string model;
        uint256 quantity;
        uint64 manufacturedAt;
        address manufacturer;
        address custodian;
        BatchStatus status;
        CustodyStage stage;
        uint64 createdAt;
        bool exists;
    }

    struct Inspection {
        address inspector;
        bool passed;
        string reportRef;
        uint64 inspectedAt;
    }

    struct Transfer {
        uint256 id;
        string batchId;
        address from;
        address to;
        TransferStatus status;
        uint64 initiatedAt;
        uint64 acceptedAt;
    }

    /// @dev Chronological activity. `actor` is who performed it. For an accepted transfer,
    /// `from` is the previous custodian and `to` is the recipient who accepted.
    /// `reportRef` is set for inspections and left empty otherwise.
    struct Activity {
        ActivityType activityType;
        uint64 timestamp;
        address actor;
        address from;
        address to;
        bool passed;
        string reportRef;
    }

    IParticipantRegistry public immutable registry;

    mapping(string => Batch) private _batches;
    mapping(string => string) private _serialToBatch;
    mapping(string => string[]) private _serials;
    mapping(string => Inspection[]) private _inspections;
    mapping(string => Activity[]) private _history;
    mapping(string => uint256[]) private _batchTransferIds;
    mapping(string => uint256) private _pendingTransferId;
    mapping(uint256 => Transfer) private _transfers;
    uint256 private _nextTransferId = 1;

    event BatchCreated(
        string batchId,
        address indexed manufacturer,
        string model,
        uint256 quantity,
        uint64 manufacturedAt,
        uint64 createdAt
    );
    event InspectionRecorded(
        string batchId,
        address indexed inspector,
        bool passed,
        string reportRef,
        uint64 inspectedAt
    );
    event TransferInitiated(
        uint256 indexed transferId,
        string batchId,
        address indexed from,
        address indexed to,
        uint64 initiatedAt
    );
    event TransferAccepted(
        uint256 indexed transferId,
        string batchId,
        address indexed from,
        address indexed to,
        uint64 acceptedAt
    );

    error ZeroAddress();
    error NotAuthorized(address wallet);
    error EmptyBatchId();
    error EmptyModel();
    error EmptySerial();
    error EmptyReportRef();
    error InvalidQuantity();
    error InvalidManufacturingDate();
    error QuantityMismatch(uint256 quantity, uint256 serialCount);
    error BatchAlreadyExists(string batchId);
    error BatchNotFound(string batchId);
    error SerialAlreadyUsed(string serial);
    error SerialNotFound(string serial);
    error BatchRejected(string batchId);
    error BatchNotApproved(string batchId);
    error InspectionClosed(string batchId);
    error NotCustodian(address wallet);
    error NotRecipient(address wallet);
    error InvalidRecipient(address recipient);
    error InvalidTransferSequence();
    error TransferAlreadyPending(string batchId);
    error TransferNotFound(uint256 transferId);
    error TransferNotPending(uint256 transferId);

    constructor(address registryAddress) {
        if (registryAddress == address(0)) revert ZeroAddress();
        registry = IParticipantRegistry(registryAddress);
    }

    function createBatch(
        string calldata batchId,
        string calldata model,
        uint256 quantity,
        uint64 manufacturedAt,
        string[] calldata serials
    ) external {
        if (!registry.hasActiveRole(msg.sender, IParticipantRegistry.Role.Manufacturer)) {
            revert NotAuthorized(msg.sender);
        }
        if (bytes(batchId).length == 0) revert EmptyBatchId();
        if (bytes(model).length == 0) revert EmptyModel();
        if (quantity == 0) revert InvalidQuantity();
        if (serials.length != quantity) revert QuantityMismatch(quantity, serials.length);
        if (manufacturedAt == 0 || manufacturedAt > block.timestamp) revert InvalidManufacturingDate();
        if (_batches[batchId].exists) revert BatchAlreadyExists(batchId);

        uint64 createdAt = uint64(block.timestamp);
        _batches[batchId] = Batch({
            batchId: batchId,
            model: model,
            quantity: quantity,
            manufacturedAt: manufacturedAt,
            manufacturer: msg.sender,
            custodian: msg.sender,
            status: BatchStatus.Registered,
            stage: CustodyStage.Manufacturer,
            createdAt: createdAt,
            exists: true
        });

        for (uint256 i = 0; i < serials.length; i++) {
            string calldata serial = serials[i];
            if (bytes(serial).length == 0) revert EmptySerial();
            if (bytes(_serialToBatch[serial]).length != 0) revert SerialAlreadyUsed(serial);
            _serialToBatch[serial] = batchId;
            _serials[batchId].push(serial);
        }

        _history[batchId].push(
            Activity({
                activityType: ActivityType.BatchCreated,
                timestamp: createdAt,
                actor: msg.sender,
                from: address(0),
                to: address(0),
                passed: false,
                reportRef: ""
            })
        );

        emit BatchCreated(batchId, msg.sender, model, quantity, manufacturedAt, createdAt);
    }

    function recordInspection(string calldata batchId, bool passed, string calldata reportRef) external {
        if (!registry.hasActiveRole(msg.sender, IParticipantRegistry.Role.QualityInspector)) {
            revert NotAuthorized(msg.sender);
        }
        Batch storage batch = _batches[batchId];
        if (!batch.exists) revert BatchNotFound(batchId);
        if (bytes(reportRef).length == 0) revert EmptyReportRef();
        if (batch.stage != CustodyStage.Manufacturer || _pendingTransferId[batchId] != 0) {
            revert InspectionClosed(batchId);
        }
        if (batch.status == BatchStatus.Rejected) revert BatchRejected(batchId);

        uint64 inspectedAt = uint64(block.timestamp);
        _inspections[batchId].push(
            Inspection({inspector: msg.sender, passed: passed, reportRef: reportRef, inspectedAt: inspectedAt})
        );
        batch.status = passed ? BatchStatus.Approved : BatchStatus.Rejected;

        _history[batchId].push(
            Activity({
                activityType: ActivityType.InspectionRecorded,
                timestamp: inspectedAt,
                actor: msg.sender,
                from: address(0),
                to: address(0),
                passed: passed,
                reportRef: reportRef
            })
        );

        emit InspectionRecorded(batchId, msg.sender, passed, reportRef, inspectedAt);
    }

    /// @notice Starts a full-batch transfer. The custodian does not change until acceptance.
    function initiateTransfer(string calldata batchId, address recipient) external returns (uint256 transferId) {
        Batch storage batch = _batches[batchId];
        if (!batch.exists) revert BatchNotFound(batchId);
        if (msg.sender != batch.custodian) revert NotCustodian(msg.sender);
        if (batch.stage == CustodyStage.Retailer) revert InvalidTransferSequence();
        if (!registry.hasActiveRole(msg.sender, _senderRole(batch.stage))) revert NotAuthorized(msg.sender);
        if (batch.status == BatchStatus.Rejected) revert BatchRejected(batchId);
        if (batch.status != BatchStatus.Approved) revert BatchNotApproved(batchId);
        if (_pendingTransferId[batchId] != 0) revert TransferAlreadyPending(batchId);
        if (recipient == address(0)) revert ZeroAddress();
        if (!registry.hasActiveRole(recipient, _recipientRole(batch.stage))) revert InvalidRecipient(recipient);

        transferId = _nextTransferId++;
        uint64 initiatedAt = uint64(block.timestamp);
        _transfers[transferId] = Transfer({
            id: transferId,
            batchId: batchId,
            from: msg.sender,
            to: recipient,
            status: TransferStatus.Pending,
            initiatedAt: initiatedAt,
            acceptedAt: 0
        });
        _batchTransferIds[batchId].push(transferId);
        _pendingTransferId[batchId] = transferId;

        emit TransferInitiated(transferId, batchId, msg.sender, recipient, initiatedAt);
    }

    /// @notice Completes a pending full-batch transfer and records it in the batch history.
    function acceptTransfer(uint256 transferId) external {
        Transfer storage transfer = _transfers[transferId];
        if (transfer.status == TransferStatus.Unknown) revert TransferNotFound(transferId);
        if (transfer.status != TransferStatus.Pending) revert TransferNotPending(transferId);
        if (msg.sender != transfer.to) revert NotRecipient(msg.sender);

        Batch storage batch = _batches[transfer.batchId];
        if (!registry.hasActiveRole(msg.sender, _recipientRole(batch.stage))) revert NotAuthorized(msg.sender);
        if (batch.status == BatchStatus.Rejected) revert BatchRejected(transfer.batchId);
        if (batch.status != BatchStatus.Approved) revert BatchNotApproved(transfer.batchId);

        uint64 acceptedAt = uint64(block.timestamp);
        transfer.status = TransferStatus.Accepted;
        transfer.acceptedAt = acceptedAt;
        _pendingTransferId[transfer.batchId] = 0;

        batch.custodian = msg.sender;
        batch.stage = _nextStage(batch.stage);

        _history[transfer.batchId].push(
            Activity({
                activityType: ActivityType.TransferAccepted,
                timestamp: acceptedAt,
                actor: msg.sender,
                from: transfer.from,
                to: transfer.to,
                passed: false,
                reportRef: ""
            })
        );

        emit TransferAccepted(transferId, transfer.batchId, transfer.from, transfer.to, acceptedAt);
    }

    function getBatch(string calldata batchId) external view returns (Batch memory) {
        Batch storage batch = _batches[batchId];
        if (!batch.exists) revert BatchNotFound(batchId);
        return batch;
    }

    function getSerials(string calldata batchId) external view returns (string[] memory) {
        if (!_batches[batchId].exists) revert BatchNotFound(batchId);
        return _serials[batchId];
    }

    function getBatchIdBySerial(string calldata serial) external view returns (string memory batchId) {
        batchId = _serialToBatch[serial];
        if (bytes(batchId).length == 0) revert SerialNotFound(serial);
    }

    function getInspections(string calldata batchId) external view returns (Inspection[] memory) {
        if (!_batches[batchId].exists) revert BatchNotFound(batchId);
        return _inspections[batchId];
    }

    function getHistory(string calldata batchId) external view returns (Activity[] memory) {
        if (!_batches[batchId].exists) revert BatchNotFound(batchId);
        return _history[batchId];
    }

    function getTransfer(uint256 transferId) external view returns (Transfer memory) {
        Transfer storage transfer = _transfers[transferId];
        if (transfer.status == TransferStatus.Unknown) revert TransferNotFound(transferId);
        return transfer;
    }

    function getTransfers(string calldata batchId) external view returns (Transfer[] memory) {
        if (!_batches[batchId].exists) revert BatchNotFound(batchId);
        uint256[] storage ids = _batchTransferIds[batchId];
        Transfer[] memory result = new Transfer[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) {
            result[i] = _transfers[ids[i]];
        }
        return result;
    }

    /// @return transferId The pending transfer, or 0 when the batch has none.
    function pendingTransferOf(string calldata batchId) external view returns (uint256 transferId) {
        if (!_batches[batchId].exists) revert BatchNotFound(batchId);
        return _pendingTransferId[batchId];
    }

    function _senderRole(CustodyStage stage) private pure returns (IParticipantRegistry.Role) {
        if (stage == CustodyStage.Manufacturer) return IParticipantRegistry.Role.Manufacturer;
        if (stage == CustodyStage.Distributor) return IParticipantRegistry.Role.Distributor;
        revert InvalidTransferSequence();
    }

    function _recipientRole(CustodyStage stage) private pure returns (IParticipantRegistry.Role) {
        if (stage == CustodyStage.Manufacturer) return IParticipantRegistry.Role.Distributor;
        if (stage == CustodyStage.Distributor) return IParticipantRegistry.Role.Retailer;
        revert InvalidTransferSequence();
    }

    function _nextStage(CustodyStage stage) private pure returns (CustodyStage) {
        if (stage == CustodyStage.Manufacturer) return CustodyStage.Distributor;
        if (stage == CustodyStage.Distributor) return CustodyStage.Retailer;
        revert InvalidTransferSequence();
    }
}
