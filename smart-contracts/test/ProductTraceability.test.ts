import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const Role = { None: 0, Manufacturer: 1, QualityInspector: 2, Distributor: 3, Retailer: 4 } as const;
const BatchStatus = { Unknown: 0, Registered: 1, Approved: 2, Rejected: 3 } as const;
const CustodyStage = { Manufacturer: 0, Distributor: 1, Retailer: 2 } as const;
const TransferStatus = { Unknown: 0, Pending: 1, Accepted: 2 } as const;
const ActivityType = { BatchCreated: 0, InspectionRecorded: 1, TransferAccepted: 2 } as const;

const BATCH_ID = "LAP-2026-001";
const MODEL = "Model X";
const SERIALS = ["SN-001", "SN-002"];
const REPORT = "ipfs://bafybeiexample";

describe("ProductTraceability", () => {
  async function deployFixture() {
    const [admin, manufacturer, inspector, distributor, retailer, outsider, otherDistributor] =
      await ethers.getSigners();

    const registry = await ethers.deployContract("ParticipantRegistry", [admin.address]);
    const traceability = await ethers.deployContract("ProductTraceability", [await registry.getAddress()]);

    await registry.registerOrganization(manufacturer.address, "Acme Laptops", Role.Manufacturer);
    await registry.registerOrganization(inspector.address, "QA Labs", Role.QualityInspector);
    await registry.registerOrganization(distributor.address, "FastMove Logistics", Role.Distributor);
    await registry.registerOrganization(retailer.address, "TechShop", Role.Retailer);
    await registry.registerOrganization(otherDistributor.address, "Other Logistics", Role.Distributor);

    const manufacturedAt = BigInt(await time.latest()) - 86_400n;

    return {
      registry,
      traceability,
      admin,
      manufacturer,
      inspector,
      distributor,
      retailer,
      outsider,
      otherDistributor,
      manufacturedAt,
    };
  }

  async function createBatch(
    traceability: Awaited<ReturnType<typeof deployFixture>>["traceability"],
    manufacturer: Awaited<ReturnType<typeof deployFixture>>["manufacturer"],
    manufacturedAt: bigint,
    batchId = BATCH_ID,
    serials: string[] = SERIALS,
  ) {
    return traceability
      .connect(manufacturer)
      .createBatch(batchId, MODEL, serials.length, manufacturedAt, serials);
  }

  describe("deployment", () => {
    it("stores the participant registry", async () => {
      const { registry, traceability } = await loadFixture(deployFixture);
      expect(await traceability.registry()).to.equal(await registry.getAddress());
    });

    it("rejects a zero registry address", async () => {
      const factory = await ethers.getContractFactory("ProductTraceability");
      await expect(factory.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(factory, "ZeroAddress");
    });
  });

  describe("createBatch (FR-04, FR-05, FR-06)", () => {
    it("registers a batch, links serials, and records the manufacturer as custodian", async () => {
      const { traceability, manufacturer, manufacturedAt } = await loadFixture(deployFixture);

      const tx = await createBatch(traceability, manufacturer, manufacturedAt);
      const receipt = await tx.wait();
      const createdAt = (await ethers.provider.getBlock(receipt!.blockNumber))!.timestamp;

      await expect(tx)
        .to.emit(traceability, "BatchCreated")
        .withArgs(BATCH_ID, manufacturer.address, MODEL, SERIALS.length, manufacturedAt, createdAt);

      const batch = await traceability.getBatch(BATCH_ID);
      expect(batch.model).to.equal(MODEL);
      expect(batch.quantity).to.equal(SERIALS.length);
      expect(batch.manufacturedAt).to.equal(manufacturedAt);
      expect(batch.manufacturer).to.equal(manufacturer.address);
      expect(batch.custodian).to.equal(manufacturer.address);
      expect(batch.status).to.equal(BatchStatus.Registered);
      expect(batch.stage).to.equal(CustodyStage.Manufacturer);
      expect(batch.createdAt).to.equal(createdAt);
      expect(await traceability.getSerials(BATCH_ID)).to.deep.equal(SERIALS);
      expect(await traceability.getBatchIdBySerial("SN-001")).to.equal(BATCH_ID);
      expect(await traceability.pendingTransferOf(BATCH_ID)).to.equal(0);

      const history = await traceability.getHistory(BATCH_ID);
      expect(history).to.have.length(1);
      expect(history[0].activityType).to.equal(ActivityType.BatchCreated);
      expect(history[0].actor).to.equal(manufacturer.address);
      expect(history[0].timestamp).to.equal(createdAt);
    });

    it("rejects callers who are not an active manufacturer", async () => {
      const { registry, traceability, manufacturer, inspector, outsider, manufacturedAt } =
        await loadFixture(deployFixture);

      await expect(
        traceability.connect(inspector).createBatch(BATCH_ID, MODEL, 2, manufacturedAt, SERIALS),
      ).to.be.revertedWithCustomError(traceability, "NotAuthorized");
      await expect(
        traceability.connect(outsider).createBatch(BATCH_ID, MODEL, 2, manufacturedAt, SERIALS),
      ).to.be.revertedWithCustomError(traceability, "NotAuthorized");

      await registry.setOrganizationStatus(manufacturer.address, false);
      await expect(createBatch(traceability, manufacturer, manufacturedAt)).to.be.revertedWithCustomError(
        traceability,
        "NotAuthorized",
      );
    });

    it("rejects duplicate batch ids and duplicate serials", async () => {
      const { traceability, manufacturer, manufacturedAt } = await loadFixture(deployFixture);
      await createBatch(traceability, manufacturer, manufacturedAt);

      await expect(
        traceability.connect(manufacturer).createBatch(BATCH_ID, MODEL, 1, manufacturedAt, ["SN-100"]),
      )
        .to.be.revertedWithCustomError(traceability, "BatchAlreadyExists")
        .withArgs(BATCH_ID);

      await expect(
        traceability.connect(manufacturer).createBatch("LAP-2026-002", MODEL, 1, manufacturedAt, ["SN-001"]),
      )
        .to.be.revertedWithCustomError(traceability, "SerialAlreadyUsed")
        .withArgs("SN-001");

      await expect(
        traceability
          .connect(manufacturer)
          .createBatch("LAP-2026-003", MODEL, 2, manufacturedAt, ["SN-200", "SN-200"]),
      )
        .to.be.revertedWithCustomError(traceability, "SerialAlreadyUsed")
        .withArgs("SN-200");
    });

    it("rejects invalid batch input", async () => {
      const { traceability, manufacturer, manufacturedAt } = await loadFixture(deployFixture);
      const create = (batchId: string, model: string, quantity: number, date: bigint, serials: string[]) =>
        traceability.connect(manufacturer).createBatch(batchId, model, quantity, date, serials);

      await expect(create("", MODEL, 1, manufacturedAt, ["SN-1"])).to.be.revertedWithCustomError(
        traceability,
        "EmptyBatchId",
      );
      await expect(create("LAP-1", "", 1, manufacturedAt, ["SN-1"])).to.be.revertedWithCustomError(
        traceability,
        "EmptyModel",
      );
      await expect(create("LAP-1", MODEL, 0, manufacturedAt, [])).to.be.revertedWithCustomError(
        traceability,
        "InvalidQuantity",
      );
      await expect(create("LAP-1", MODEL, 2, manufacturedAt, ["SN-1"]))
        .to.be.revertedWithCustomError(traceability, "QuantityMismatch")
        .withArgs(2, 1);
      await expect(create("LAP-1", MODEL, 1, manufacturedAt, [""])).to.be.revertedWithCustomError(
        traceability,
        "EmptySerial",
      );
      await expect(create("LAP-1", MODEL, 1, 0n, ["SN-1"])).to.be.revertedWithCustomError(
        traceability,
        "InvalidManufacturingDate",
      );
      const future = BigInt(await time.latest()) + 86_400n;
      await expect(create("LAP-1", MODEL, 1, future, ["SN-1"])).to.be.revertedWithCustomError(
        traceability,
        "InvalidManufacturingDate",
      );
    });

    it("keeps the batch readable after the manufacturer is deactivated", async () => {
      const { registry, traceability, manufacturer, manufacturedAt } = await loadFixture(deployFixture);
      await createBatch(traceability, manufacturer, manufacturedAt);
      await registry.setOrganizationStatus(manufacturer.address, false);

      const batch = await traceability.getBatch(BATCH_ID);
      expect(batch.manufacturer).to.equal(manufacturer.address);
      expect(batch.quantity).to.equal(SERIALS.length);
    });
  });

  describe("recordInspection (FR-07, FR-08, FR-09)", () => {
    it("lets an active inspector approve a batch and store the report reference", async () => {
      const { traceability, manufacturer, inspector, manufacturedAt } = await loadFixture(deployFixture);
      await createBatch(traceability, manufacturer, manufacturedAt);
      await time.increase(10);

      const tx = await traceability.connect(inspector).recordInspection(BATCH_ID, true, REPORT);
      const receipt = await tx.wait();
      const inspectedAt = (await ethers.provider.getBlock(receipt!.blockNumber))!.timestamp;

      await expect(tx)
        .to.emit(traceability, "InspectionRecorded")
        .withArgs(BATCH_ID, inspector.address, true, REPORT, inspectedAt);

      expect((await traceability.getBatch(BATCH_ID)).status).to.equal(BatchStatus.Approved);
      const inspections = await traceability.getInspections(BATCH_ID);
      expect(inspections).to.have.length(1);
      expect(inspections[0].inspector).to.equal(inspector.address);
      expect(inspections[0].passed).to.equal(true);
      expect(inspections[0].reportRef).to.equal(REPORT);

      const history = await traceability.getHistory(BATCH_ID);
      expect(history).to.have.length(2);
      expect(history[1].activityType).to.equal(ActivityType.InspectionRecorded);
      expect(history[1].passed).to.equal(true);
      expect(history[1].reportRef).to.equal(REPORT);
    });

    it("rejects a batch permanently when inspection fails", async () => {
      const { traceability, manufacturer, inspector, distributor, manufacturedAt } = await loadFixture(deployFixture);
      await createBatch(traceability, manufacturer, manufacturedAt);

      await traceability.connect(inspector).recordInspection(BATCH_ID, false, REPORT);
      expect((await traceability.getBatch(BATCH_ID)).status).to.equal(BatchStatus.Rejected);

      await expect(traceability.connect(inspector).recordInspection(BATCH_ID, true, "ipfs://retry"))
        .to.be.revertedWithCustomError(traceability, "BatchRejected")
        .withArgs(BATCH_ID);
      await expect(traceability.connect(manufacturer).initiateTransfer(BATCH_ID, distributor.address))
        .to.be.revertedWithCustomError(traceability, "BatchRejected")
        .withArgs(BATCH_ID);
    });

    it("rejects inspectors who are inactive or have another role, and empty reports", async () => {
      const { registry, traceability, manufacturer, inspector, distributor, manufacturedAt } =
        await loadFixture(deployFixture);
      await createBatch(traceability, manufacturer, manufacturedAt);

      await expect(traceability.connect(manufacturer).recordInspection(BATCH_ID, true, REPORT))
        .to.be.revertedWithCustomError(traceability, "NotAuthorized");
      await expect(traceability.connect(inspector).recordInspection(BATCH_ID, true, "")).to.be.revertedWithCustomError(
        traceability,
        "EmptyReportRef",
      );
      await expect(traceability.connect(inspector).recordInspection("MISSING", true, REPORT))
        .to.be.revertedWithCustomError(traceability, "BatchNotFound")
        .withArgs("MISSING");

      await registry.setOrganizationStatus(inspector.address, false);
      await expect(traceability.connect(inspector).recordInspection(BATCH_ID, true, REPORT))
        .to.be.revertedWithCustomError(traceability, "NotAuthorized");
      await registry.setOrganizationStatus(inspector.address, true);

      await expect(traceability.connect(distributor).recordInspection(BATCH_ID, true, REPORT))
        .to.be.revertedWithCustomError(traceability, "NotAuthorized");
    });

    it("allows another inspection before transfer, including a later failure", async () => {
      const { traceability, manufacturer, inspector, distributor, manufacturedAt } = await loadFixture(deployFixture);
      await createBatch(traceability, manufacturer, manufacturedAt);
      await traceability.connect(inspector).recordInspection(BATCH_ID, true, REPORT);
      await traceability.connect(inspector).recordInspection(BATCH_ID, false, "ipfs://second");

      expect((await traceability.getBatch(BATCH_ID)).status).to.equal(BatchStatus.Rejected);
      expect(await traceability.getInspections(BATCH_ID)).to.have.length(2);
      await expect(traceability.connect(manufacturer).initiateTransfer(BATCH_ID, distributor.address))
        .to.be.revertedWithCustomError(traceability, "BatchRejected")
        .withArgs(BATCH_ID);
    });
  });

  describe("custody transfers (FR-10, FR-11, FR-12)", () => {
    async function approvedBatch() {
      const fixture = await loadFixture(deployFixture);
      await createBatch(fixture.traceability, fixture.manufacturer, fixture.manufacturedAt);
      await fixture.traceability.connect(fixture.inspector).recordInspection(BATCH_ID, true, REPORT);
      return fixture;
    }

    it("keeps the transfer pending until the designated distributor accepts the full batch", async () => {
      const { traceability, manufacturer, distributor, retailer } = await approvedBatch();

      await expect(traceability.connect(retailer).initiateTransfer(BATCH_ID, distributor.address))
        .to.be.revertedWithCustomError(traceability, "NotCustodian")
        .withArgs(retailer.address);

      const tx = await traceability.connect(manufacturer).initiateTransfer(BATCH_ID, distributor.address);
      const receipt = await tx.wait();
      const initiatedAt = (await ethers.provider.getBlock(receipt!.blockNumber))!.timestamp;

      await expect(tx)
        .to.emit(traceability, "TransferInitiated")
        .withArgs(1, BATCH_ID, manufacturer.address, distributor.address, initiatedAt);

      expect(await traceability.pendingTransferOf(BATCH_ID)).to.equal(1);
      expect((await traceability.getBatch(BATCH_ID)).custodian).to.equal(manufacturer.address);
      expect((await traceability.getBatch(BATCH_ID)).quantity).to.equal(SERIALS.length);
      expect(await traceability.getHistory(BATCH_ID)).to.have.length(2);

      const pending = await traceability.getTransfer(1);
      expect(pending.status).to.equal(TransferStatus.Pending);
      expect(pending.from).to.equal(manufacturer.address);
      expect(pending.to).to.equal(distributor.address);
      expect(pending.acceptedAt).to.equal(0);

      await expect(traceability.connect(manufacturer).acceptTransfer(1))
        .to.be.revertedWithCustomError(traceability, "NotRecipient")
        .withArgs(manufacturer.address);
      await expect(traceability.connect(retailer).acceptTransfer(1))
        .to.be.revertedWithCustomError(traceability, "NotRecipient")
        .withArgs(retailer.address);

      await time.increase(20);
      const acceptTx = await traceability.connect(distributor).acceptTransfer(1);
      const acceptReceipt = await acceptTx.wait();
      const acceptedAt = (await ethers.provider.getBlock(acceptReceipt!.blockNumber))!.timestamp;

      await expect(acceptTx)
        .to.emit(traceability, "TransferAccepted")
        .withArgs(1, BATCH_ID, manufacturer.address, distributor.address, acceptedAt);

      const batch = await traceability.getBatch(BATCH_ID);
      expect(batch.custodian).to.equal(distributor.address);
      expect(batch.stage).to.equal(CustodyStage.Distributor);
      expect(batch.quantity).to.equal(SERIALS.length);
      expect(await traceability.pendingTransferOf(BATCH_ID)).to.equal(0);

      const accepted = await traceability.getTransfer(1);
      expect(accepted.status).to.equal(TransferStatus.Accepted);
      expect(accepted.acceptedAt).to.equal(acceptedAt);

      const history = await traceability.getHistory(BATCH_ID);
      expect(history).to.have.length(3);
      expect(history[2].activityType).to.equal(ActivityType.TransferAccepted);
      expect(history[2].actor).to.equal(distributor.address);
      expect(history[2].from).to.equal(manufacturer.address);
      expect(history[2].to).to.equal(distributor.address);
      expect(history[2].timestamp).to.equal(acceptedAt);
    });

    it("follows Manufacturer to Distributor to Retailer and then stops", async () => {
      const { traceability, manufacturer, distributor, retailer, otherDistributor } = await approvedBatch();

      await expect(traceability.connect(manufacturer).initiateTransfer(BATCH_ID, retailer.address))
        .to.be.revertedWithCustomError(traceability, "InvalidRecipient")
        .withArgs(retailer.address);
      await expect(traceability.connect(manufacturer).initiateTransfer(BATCH_ID, ethers.ZeroAddress))
        .to.be.revertedWithCustomError(traceability, "ZeroAddress");

      await traceability.connect(manufacturer).initiateTransfer(BATCH_ID, distributor.address);
      await expect(traceability.connect(manufacturer).initiateTransfer(BATCH_ID, otherDistributor.address))
        .to.be.revertedWithCustomError(traceability, "TransferAlreadyPending")
        .withArgs(BATCH_ID);

      await traceability.connect(distributor).acceptTransfer(1);
      await expect(traceability.connect(manufacturer).initiateTransfer(BATCH_ID, otherDistributor.address))
        .to.be.revertedWithCustomError(traceability, "NotCustodian")
        .withArgs(manufacturer.address);
      await expect(traceability.connect(distributor).initiateTransfer(BATCH_ID, otherDistributor.address))
        .to.be.revertedWithCustomError(traceability, "InvalidRecipient")
        .withArgs(otherDistributor.address);

      await traceability.connect(distributor).initiateTransfer(BATCH_ID, retailer.address);
      await traceability.connect(retailer).acceptTransfer(2);

      const batch = await traceability.getBatch(BATCH_ID);
      expect(batch.custodian).to.equal(retailer.address);
      expect(batch.stage).to.equal(CustodyStage.Retailer);
      expect(await traceability.getTransfers(BATCH_ID)).to.have.length(2);

      await expect(traceability.connect(retailer).initiateTransfer(BATCH_ID, distributor.address))
        .to.be.revertedWithCustomError(traceability, "InvalidTransferSequence");
      await expect(traceability.connect(retailer).acceptTransfer(2)).to.be.revertedWithCustomError(
        traceability,
        "TransferNotPending",
      );
    });

    it("blocks transfers that are not approved, and blocks inspection once a transfer starts", async () => {
      const { traceability, manufacturer, inspector, distributor, manufacturedAt } = await loadFixture(deployFixture);
      await createBatch(traceability, manufacturer, manufacturedAt);

      await expect(traceability.connect(manufacturer).initiateTransfer(BATCH_ID, distributor.address))
        .to.be.revertedWithCustomError(traceability, "BatchNotApproved")
        .withArgs(BATCH_ID);

      await traceability.connect(inspector).recordInspection(BATCH_ID, true, REPORT);
      await traceability.connect(manufacturer).initiateTransfer(BATCH_ID, distributor.address);

      await expect(traceability.connect(inspector).recordInspection(BATCH_ID, true, "ipfs://late"))
        .to.be.revertedWithCustomError(traceability, "InspectionClosed")
        .withArgs(BATCH_ID);

      await traceability.connect(distributor).acceptTransfer(1);
      await expect(traceability.connect(inspector).recordInspection(BATCH_ID, false, "ipfs://after"))
        .to.be.revertedWithCustomError(traceability, "InspectionClosed")
        .withArgs(BATCH_ID);
    });

    it("requires the recipient to still be active, and allows acceptance after reactivation", async () => {
      const { registry, traceability, manufacturer, distributor } = await approvedBatch();
      await traceability.connect(manufacturer).initiateTransfer(BATCH_ID, distributor.address);

      await registry.setOrganizationStatus(distributor.address, false);
      await expect(traceability.connect(distributor).acceptTransfer(1)).to.be.revertedWithCustomError(
        traceability,
        "NotAuthorized",
      );
      expect((await traceability.getBatch(BATCH_ID)).custodian).to.equal(manufacturer.address);
      expect((await traceability.getTransfer(1)).status).to.equal(TransferStatus.Pending);

      await registry.setOrganizationStatus(distributor.address, true);
      await traceability.connect(distributor).acceptTransfer(1);
      expect((await traceability.getBatch(BATCH_ID)).custodian).to.equal(distributor.address);
    });

    it("lets the recipient accept after the sender is deactivated", async () => {
      const { registry, traceability, manufacturer, distributor } = await approvedBatch();
      await traceability.connect(manufacturer).initiateTransfer(BATCH_ID, distributor.address);
      await registry.setOrganizationStatus(manufacturer.address, false);

      await traceability.connect(distributor).acceptTransfer(1);
      const batch = await traceability.getBatch(BATCH_ID);
      expect(batch.custodian).to.equal(distributor.address);
      expect(batch.manufacturer).to.equal(manufacturer.address);
    });

    it("rejects an inactive custodian and unknown transfers", async () => {
      const { registry, traceability, manufacturer, distributor } = await approvedBatch();
      await registry.setOrganizationStatus(manufacturer.address, false);
      await expect(traceability.connect(manufacturer).initiateTransfer(BATCH_ID, distributor.address))
        .to.be.revertedWithCustomError(traceability, "NotAuthorized")
        .withArgs(manufacturer.address);

      await expect(traceability.acceptTransfer(9)).to.be.revertedWithCustomError(traceability, "TransferNotFound").withArgs(9);
      await expect(traceability.getTransfer(9)).to.be.revertedWithCustomError(traceability, "TransferNotFound").withArgs(9);
    });
  });

  describe("traceability reads (FR-13, FR-14)", () => {
    it("returns batch, inspection, and accepted-transfer history in chronological order", async () => {
      const { traceability, manufacturer, inspector, distributor, retailer, manufacturedAt } =
        await loadFixture(deployFixture);

      await time.increase(5);
      await createBatch(traceability, manufacturer, manufacturedAt);
      await time.increase(5);
      await traceability.connect(inspector).recordInspection(BATCH_ID, true, REPORT);
      await time.increase(5);
      await traceability.connect(manufacturer).initiateTransfer(BATCH_ID, distributor.address);
      await time.increase(5);
      await traceability.connect(distributor).acceptTransfer(1);
      await time.increase(5);
      await traceability.connect(distributor).initiateTransfer(BATCH_ID, retailer.address);
      await time.increase(5);
      await traceability.connect(retailer).acceptTransfer(2);

      const history = await traceability.getHistory(BATCH_ID);
      expect(history.map((entry) => Number(entry.activityType))).to.deep.equal([
        ActivityType.BatchCreated,
        ActivityType.InspectionRecorded,
        ActivityType.TransferAccepted,
        ActivityType.TransferAccepted,
      ]);

      const timestamps = history.map((entry) => entry.timestamp);
      for (let i = 1; i < timestamps.length; i++) {
        expect(timestamps[i]).to.be.gt(timestamps[i - 1]);
      }

      expect(history[2].from).to.equal(manufacturer.address);
      expect(history[2].to).to.equal(distributor.address);
      expect(history[3].from).to.equal(distributor.address);
      expect(history[3].to).to.equal(retailer.address);

      const batch = await traceability.getBatch(BATCH_ID);
      expect(batch.status).to.equal(BatchStatus.Approved);
      expect(batch.custodian).to.equal(retailer.address);
      expect((await traceability.getInspections(BATCH_ID))[0].reportRef).to.equal(REPORT);
    });

    it("reverts reads for unknown batches and serials", async () => {
      const { traceability } = await loadFixture(deployFixture);
      await expect(traceability.getBatch("MISSING")).to.be.revertedWithCustomError(traceability, "BatchNotFound");
      await expect(traceability.getHistory("MISSING")).to.be.revertedWithCustomError(traceability, "BatchNotFound");
      await expect(traceability.getSerials("MISSING")).to.be.revertedWithCustomError(traceability, "BatchNotFound");
      await expect(traceability.getInspections("MISSING")).to.be.revertedWithCustomError(traceability, "BatchNotFound");
      await expect(traceability.getTransfers("MISSING")).to.be.revertedWithCustomError(traceability, "BatchNotFound");
      await expect(traceability.pendingTransferOf("MISSING")).to.be.revertedWithCustomError(
        traceability,
        "BatchNotFound",
      );
      await expect(traceability.getBatchIdBySerial("SN-404"))
        .to.be.revertedWithCustomError(traceability, "SerialNotFound")
        .withArgs("SN-404");
    });
  });
});
