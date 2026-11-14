import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const Role = { None: 0, Manufacturer: 1, QualityInspector: 2, Distributor: 3, Retailer: 4 } as const;

describe("ParticipantRegistry", () => {
  async function deployFixture() {
    const [admin, manufacturer, inspector, distributor, retailer, outsider] = await ethers.getSigners();
    const registry = await ethers.deployContract("ParticipantRegistry", [admin.address]);
    return { registry, admin, manufacturer, inspector, distributor, retailer, outsider };
  }

  describe("deployment", () => {
    it("sets the admin as owner", async () => {
      const { registry, admin } = await loadFixture(deployFixture);
      expect(await registry.owner()).to.equal(admin.address);
    });

    it("starts with no organizations", async () => {
      const { registry } = await loadFixture(deployFixture);
      expect(await registry.getOrganizationCount()).to.equal(0);
    });
  });

  describe("registerOrganization (FR-01, FR-02)", () => {
    it("registers an organization for each of the four roles", async () => {
      const { registry, manufacturer, inspector, distributor, retailer } = await loadFixture(deployFixture);
      const cases = [
        [manufacturer, "Acme Laptops", Role.Manufacturer],
        [inspector, "QA Labs", Role.QualityInspector],
        [distributor, "FastMove Logistics", Role.Distributor],
        [retailer, "TechShop", Role.Retailer],
      ] as const;

      for (const [signer, name, role] of cases) {
        await registry.registerOrganization(signer.address, name, role);
        const org = await registry.getOrganization(signer.address);
        expect(org.name).to.equal(name);
        expect(org.role).to.equal(role);
        expect(org.active).to.equal(true);
      }
      expect(await registry.getOrganizationCount()).to.equal(4);
    });

    it("emits OrganizationRegistered and stores the registration timestamp", async () => {
      const { registry, manufacturer } = await loadFixture(deployFixture);
      const tx = registry.registerOrganization(manufacturer.address, "Acme Laptops", Role.Manufacturer);
      await expect(tx)
        .to.emit(registry, "OrganizationRegistered")
        .withArgs(manufacturer.address, Role.Manufacturer, "Acme Laptops");

      const org = await registry.getOrganization(manufacturer.address);
      expect(org.registeredAt).to.equal(await time.latest());
    });

    it("lists registered wallets in registration order", async () => {
      const { registry, manufacturer, inspector } = await loadFixture(deployFixture);
      await registry.registerOrganization(manufacturer.address, "Acme", Role.Manufacturer);
      await registry.registerOrganization(inspector.address, "QA", Role.QualityInspector);
      expect(await registry.getOrganizationAt(0)).to.equal(manufacturer.address);
      expect(await registry.getOrganizationAt(1)).to.equal(inspector.address);
      await expect(registry.getOrganizationAt(2)).to.be.revertedWithCustomError(registry, "IndexOutOfBounds");
    });

    it("rejects registration by a non-admin (unauthorized)", async () => {
      const { registry, outsider, manufacturer } = await loadFixture(deployFixture);
      await expect(
        registry.connect(outsider).registerOrganization(manufacturer.address, "Acme", Role.Manufacturer),
      )
        .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount")
        .withArgs(outsider.address);
    });

    it("rejects a duplicate wallet address", async () => {
      const { registry, manufacturer } = await loadFixture(deployFixture);
      await registry.registerOrganization(manufacturer.address, "Acme", Role.Manufacturer);
      await expect(registry.registerOrganization(manufacturer.address, "Other", Role.Retailer))
        .to.be.revertedWithCustomError(registry, "AlreadyRegistered")
        .withArgs(manufacturer.address);
    });

    it("rejects the zero address", async () => {
      const { registry } = await loadFixture(deployFixture);
      await expect(
        registry.registerOrganization(ethers.ZeroAddress, "Acme", Role.Manufacturer),
      ).to.be.revertedWithCustomError(registry, "ZeroAddress");
    });

    it("rejects an empty name", async () => {
      const { registry, manufacturer } = await loadFixture(deployFixture);
      await expect(
        registry.registerOrganization(manufacturer.address, "", Role.Manufacturer),
      ).to.be.revertedWithCustomError(registry, "EmptyName");
    });

    it("rejects Role.None", async () => {
      const { registry, manufacturer } = await loadFixture(deployFixture);
      await expect(
        registry.registerOrganization(manufacturer.address, "Acme", Role.None),
      ).to.be.revertedWithCustomError(registry, "InvalidRole");
    });

    it("rejects an out-of-range role value", async () => {
      const { registry, manufacturer } = await loadFixture(deployFixture);
      await expect(registry.registerOrganization(manufacturer.address, "Acme", 5)).to.be.reverted;
    });
  });

  describe("setOrganizationStatus (FR-03)", () => {
    it("deactivates and reactivates, emitting events and keeping the record", async () => {
      const { registry, manufacturer } = await loadFixture(deployFixture);
      await registry.registerOrganization(manufacturer.address, "Acme", Role.Manufacturer);

      await expect(registry.setOrganizationStatus(manufacturer.address, false))
        .to.emit(registry, "OrganizationStatusChanged")
        .withArgs(manufacturer.address, false);
      const deactivated = await registry.getOrganization(manufacturer.address);
      expect(deactivated.active).to.equal(false);
      expect(deactivated.name).to.equal("Acme");
      expect(deactivated.role).to.equal(Role.Manufacturer);

      await expect(registry.setOrganizationStatus(manufacturer.address, true))
        .to.emit(registry, "OrganizationStatusChanged")
        .withArgs(manufacturer.address, true);
      expect((await registry.getOrganization(manufacturer.address)).active).to.equal(true);
    });

    it("rejects status changes by a non-admin (unauthorized)", async () => {
      const { registry, manufacturer, outsider } = await loadFixture(deployFixture);
      await registry.registerOrganization(manufacturer.address, "Acme", Role.Manufacturer);
      await expect(registry.connect(outsider).setOrganizationStatus(manufacturer.address, false))
        .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount")
        .withArgs(outsider.address);
    });

    it("rejects a status change for an unregistered wallet", async () => {
      const { registry, outsider } = await loadFixture(deployFixture);
      await expect(registry.setOrganizationStatus(outsider.address, false))
        .to.be.revertedWithCustomError(registry, "NotRegistered")
        .withArgs(outsider.address);
    });

    it("rejects a status change that does not change anything", async () => {
      const { registry, manufacturer } = await loadFixture(deployFixture);
      await registry.registerOrganization(manufacturer.address, "Acme", Role.Manufacturer);
      await expect(registry.setOrganizationStatus(manufacturer.address, true))
        .to.be.revertedWithCustomError(registry, "StatusUnchanged")
        .withArgs(manufacturer.address, true);
    });
  });

  describe("hasActiveRole", () => {
    it("is true only for an active organization with the matching role", async () => {
      const { registry, manufacturer, outsider } = await loadFixture(deployFixture);
      await registry.registerOrganization(manufacturer.address, "Acme", Role.Manufacturer);

      expect(await registry.hasActiveRole(manufacturer.address, Role.Manufacturer)).to.equal(true);
      expect(await registry.hasActiveRole(manufacturer.address, Role.Distributor)).to.equal(false);
      expect(await registry.hasActiveRole(outsider.address, Role.Manufacturer)).to.equal(false);
      expect(await registry.hasActiveRole(outsider.address, Role.None)).to.equal(false);
    });

    it("becomes false after deactivation and true again after reactivation", async () => {
      const { registry, distributor } = await loadFixture(deployFixture);
      await registry.registerOrganization(distributor.address, "FastMove", Role.Distributor);

      await registry.setOrganizationStatus(distributor.address, false);
      expect(await registry.hasActiveRole(distributor.address, Role.Distributor)).to.equal(false);

      await registry.setOrganizationStatus(distributor.address, true);
      expect(await registry.hasActiveRole(distributor.address, Role.Distributor)).to.equal(true);
    });
  });
});
