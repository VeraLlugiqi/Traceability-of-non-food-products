import assert from "node:assert/strict";
import { describe, it } from "node:test";
import request from "supertest";
import { batchId, distributor, inspector, manufacturer, testApp } from "./support";

describe("traceability API", () => {
  it("returns public product information for a serial number", async () => {
    const { app } = testApp();
    const response = await request(app).get("/api/serials/SN-001");

    assert.equal(response.status, 200);
    assert.equal(response.body.serialNumber, "SN-001");
    assert.equal(response.body.batchId, batchId);
    assert.equal(response.body.model, "Model X");
    assert.equal(response.body.quantity, 2);
    assert.equal(response.body.status, "Approved");
    assert.equal(response.body.stage, "Distributor");
    assert.equal(response.body.manufacturer.name, "Acme Laptops");
    assert.equal(response.body.custodian.address, distributor);
    assert.equal(response.body.custodian.active, false);
    assert.equal(response.body.quality.passed, true);
    assert.equal(response.body.quality.reportRef, "ipfs://first");
    assert.equal(response.body.quality.inspectedAt, 1_700_000_300);
    assert.equal(response.body.quality.inspector.role, "QualityInspector");
    assert.equal(response.body.serials, undefined);
  });

  it("returns batch details, serials, status, custodian, and stage", async () => {
    const { app } = testApp();
    const response = await request(app).get(`/api/batches/${batchId}`);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.serials, ["SN-001", "SN-002"]);
    assert.equal(response.body.status, "Approved");
    assert.equal(response.body.stage, "Distributor");
    assert.equal(response.body.custodian.name, "FastMove Logistics");
    assert.equal(response.body.manufacturer.address, manufacturer);
    assert.equal(response.body.manufacturedAt, 1_700_000_000);
    assert.equal(response.body.createdAt, 1_700_000_100);
  });

  it("returns inspections and transfers in chronological order", async () => {
    const { app } = testApp();
    const response = await request(app).get(`/api/batches/${batchId}/history`);

    assert.equal(response.status, 200);
    assert.deepEqual(
      response.body.events.map((event: { type: string; timestamp: number }) => [event.type, event.timestamp]),
      [
        ["batchCreated", 1_700_000_100],
        ["inspection", 1_700_000_200],
        ["inspection", 1_700_000_300],
        ["transfer", 1_700_000_500],
        ["transfer", 1_700_000_600],
      ],
    );

    const accepted = response.body.events[3];
    assert.equal(accepted.status, "Accepted");
    assert.equal(accepted.id, 1);
    assert.equal(accepted.initiatedAt, 1_700_000_400);
    assert.equal(accepted.acceptedAt, 1_700_000_500);
    assert.equal(accepted.from.address, manufacturer);
    assert.equal(accepted.to.address, distributor);

    const pending = response.body.events[4];
    assert.equal(pending.status, "Pending");
    assert.equal(pending.id, 2);
    assert.equal(pending.acceptedAt, null);
    assert.equal(pending.from.address, distributor);
    assert.equal(pending.to.name, null);
    assert.equal(response.body.events[1].reportRef, "ipfs://second");
    assert.equal(response.body.events[2].inspector.address, inspector);
  });

  it("returns 404 when the serial number or batch does not exist", async () => {
    const { app } = testApp();

    const serial = await request(app).get("/api/serials/SN-404");
    assert.equal(serial.status, 404);
    assert.equal(serial.body.error, "Serial number not found");
    assert.equal(serial.body.serialNumber, "SN-404");

    const batch = await request(app).get("/api/batches/LAP-MISSING");
    assert.equal(batch.status, 404);
    assert.equal(batch.body.error, "Batch not found");
    assert.equal(batch.body.batchId, "LAP-MISSING");

    const history = await request(app).get("/api/batches/LAP-MISSING/history");
    assert.equal(history.status, 404);
    assert.equal(history.body.batchId, "LAP-MISSING");
  });

  it("returns 400 when the identifier is blank", async () => {
    const { app } = testApp();
    const response = await request(app).get("/api/serials/%20");
    assert.equal(response.status, 400);
    assert.equal(response.body.error, "Serial number is required");
  });

  it("returns 503 when the blockchain node cannot be reached", async () => {
    const { app, chain } = testApp();
    chain.failure = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:8545"), { code: "ECONNREFUSED" });

    const response = await request(app).get("/api/serials/SN-001");
    assert.equal(response.status, 503);
    assert.equal(response.body.error, "Blockchain network is unavailable");
    assert.equal(response.body.stack, undefined);
  });

  it("returns 502 when a contract call fails for another reason", async () => {
    const { app, chain } = testApp();
    chain.failure = new Error("bad response");

    const response = await request(app).get(`/api/batches/${batchId}`);
    assert.equal(response.status, 502);
    assert.equal(response.body.error, "Blockchain request failed");
  });
});
