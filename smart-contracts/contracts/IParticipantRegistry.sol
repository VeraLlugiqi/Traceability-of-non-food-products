// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Role checks used by ProductTraceability. The enum order matches ParticipantRegistry.Role.
interface IParticipantRegistry {
    enum Role {
        None,
        Manufacturer,
        QualityInspector,
        Distributor,
        Retailer
    }

    function hasActiveRole(address wallet, Role role) external view returns (bool);
}
