// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract ParticipantRegistry is Ownable {
    enum Role {
        None,
        Manufacturer,
        QualityInspector,
        Distributor,
        Retailer
    }

    struct Organization {
        string name;
        Role role;
        bool active;
        uint64 registeredAt;
    }

    mapping(address => Organization) private _organizations;
    address[] private _organizationList;

    event OrganizationRegistered(address indexed wallet, Role role, string name);
    event OrganizationStatusChanged(address indexed wallet, bool active);

    error ZeroAddress();
    error EmptyName();
    error InvalidRole();
    error AlreadyRegistered(address wallet);
    error NotRegistered(address wallet);
    error StatusUnchanged(address wallet, bool active);
    error IndexOutOfBounds(uint256 index);

    constructor(address admin) Ownable(admin) {}

    function registerOrganization(address wallet, string calldata name, Role role) external onlyOwner {
        if (wallet == address(0)) revert ZeroAddress();
        if (bytes(name).length == 0) revert EmptyName();
        if (role == Role.None) revert InvalidRole();
        if (_organizations[wallet].role != Role.None) revert AlreadyRegistered(wallet);

        _organizations[wallet] = Organization({
            name: name,
            role: role,
            active: true,
            registeredAt: uint64(block.timestamp)
        });

        _organizationList.push(wallet);

        emit OrganizationRegistered(wallet, role, name);
    }

    function setOrganizationStatus(address wallet, bool active) external onlyOwner {
        Organization storage org = _organizations[wallet];

        if (org.role == Role.None) revert NotRegistered(wallet);
        if (org.active == active) revert StatusUnchanged(wallet, active);

        org.active = active;

        emit OrganizationStatusChanged(wallet, active);
    }

    function hasActiveRole(address wallet, Role role) external view returns (bool) {
        Organization storage org = _organizations[wallet];
        return org.active && org.role == role && role != Role.None;
    }

    function getOrganization(address wallet) external view returns (Organization memory) {
        return _organizations[wallet];
    }

    function getOrganizationCount() external view returns (uint256) {
        return _organizationList.length;
    }

    function getOrganizationAt(uint256 index) external view returns (address) {
        if (index >= _organizationList.length) revert IndexOutOfBounds(index);
        return _organizationList[index];
    }
}