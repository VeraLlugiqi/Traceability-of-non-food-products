import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import request from "supertest";
import { ApiError } from "../src/errors";
import { batchId, fakeCid, pdfBytes, reportApp } from "./support";

const cid = fakeCid(pdfBytes);
const sha256 = createHash("sha256").update(pdfBytes).digest("hex");

function upload(app: ReturnType<typeof reportApp>["app"], body: Buffer, type = "application/pdf") {
  return request(app).post("/api/reports").set("Content-Type", type).send(body);
}

describe("POST /api/reports", () => {
  it("stores a PDF and returns the CID, on-chain reportRef, hash, and size", async () => {
    const { app, ipfs } = reportApp();
    const response = await upload(app, pdfBytes);

    assert.equal(response.status, 201);
    assert.deepEqual(response.body, { cid, reportRef: `ipfs://${cid}`, sha256, size: pdfBytes.length });
    assert.deepEqual(ipfs.files.get(cid), pdfBytes);
  });

  it("gives a changed report a different CID", async () => {
    const { app } = reportApp();
    const changed = Buffer.concat([pdfBytes, Buffer.from("tampered")]);
    const first = await upload(app, pdfBytes);
    const second = await upload(app, changed);

    assert.notEqual(first.body.cid, second.body.cid);
    assert.notEqual(first.body.sha256, second.body.sha256);
  });

  it("rejects a file that is not a PDF", async () => {
    const { app, ipfs } = reportApp();
    const response = await upload(app, Buffer.from("just some text"));

    assert.equal(response.status, 400);
    assert.equal(response.body.error, "Report must be a PDF file");
    assert.equal(ipfs.files.size, 0);
  });

  it("rejects an empty body", async () => {
    const { app } = reportApp();
    const response = await request(app).post("/api/reports").set("Content-Type", "application/pdf");

    assert.equal(response.status, 400);
  });

  it("rejects a file above the size limit", async () => {
    const { app, ipfs } = reportApp(64);
    const big = Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(200)]);
    const response = await upload(app, big);

    assert.equal(response.status, 413);
    assert.equal(ipfs.files.size, 0);
  });

  it("rejects other content types", async () => {
    const { app } = reportApp();
    const response = await upload(app, pdfBytes, "text/plain");

    assert.equal(response.status, 415);
  });

  it("reports an unavailable IPFS service", async () => {
    const { app, ipfs } = reportApp();
    ipfs.failure = new ApiError(503, "IPFS service is unavailable");
    const response = await upload(app, pdfBytes);

    assert.equal(response.status, 503);
    assert.equal(response.body.error, "IPFS service is unavailable");
  });
});

describe("GET /api/reports/:cid", () => {
  it("returns the stored PDF with integrity headers", async () => {
    const { app } = reportApp();
    await upload(app, pdfBytes);
    const response = await request(app).get(`/api/reports/${cid}`).responseType("blob");

    assert.equal(response.status, 200);
    assert.equal(response.headers["content-type"], "application/pdf");
    assert.equal(response.headers["x-content-sha256"], sha256);
    assert.equal(response.headers["x-content-type-options"], "nosniff");
    assert.equal(response.headers["cache-control"], "public, max-age=31536000, immutable");
    assert.deepEqual(response.body, pdfBytes);
  });

  it("rejects a malformed CID", async () => {
    const { app } = reportApp();
    const response = await request(app).get("/api/reports/not-a-cid");

    assert.equal(response.status, 400);
  });

  it("returns 404 for a CID that is not stored", async () => {
    const { app } = reportApp();
    const response = await request(app).get(`/api/reports/${cid}`);

    assert.equal(response.status, 404);
  });

  it("does not serve stored content that is not a PDF", async () => {
    const { app, ipfs } = reportApp();
    const html = Buffer.from("<script>alert(1)</script>");
    ipfs.files.set(fakeCid(html), html);
    const response = await request(app).get(`/api/reports/${fakeCid(html)}`);

    assert.equal(response.status, 404);
  });
});

describe("GET /api/batches/:batchId/report", () => {
  it("returns the report of the latest inspection", async () => {
    const { app, chain, ipfs } = reportApp();
    const older = Buffer.from("%PDF-older");
    ipfs.files.set(cid, pdfBytes);
    ipfs.files.set(fakeCid(older), older);
    chain.inspections = [
      { ...chain.inspections[0], reportRef: `ipfs://${fakeCid(older)}`, inspectedAt: 1_700_000_100n },
      { ...chain.inspections[1], reportRef: `ipfs://${cid}`, inspectedAt: 1_700_000_900n },
    ];
    const response = await request(app).get(`/api/batches/${batchId}/report`).responseType("blob");

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, pdfBytes);
    assert.equal(response.headers["cache-control"], "no-store");
  });

  it("returns the new PDF after another inspection without treating the latest-report URL as immutable", async () => {
    const { app, chain, ipfs } = reportApp();
    const changed = Buffer.from("%PDF-new inspection report");
    const changedCid = fakeCid(changed);
    ipfs.files.set(cid, pdfBytes);
    ipfs.files.set(changedCid, changed);
    chain.inspections = [{ ...chain.inspections[0], reportRef: `ipfs://${cid}` }];
    const first = await request(app).get(`/api/batches/${batchId}/report`).responseType("blob");
    assert.equal(first.status, 200);
    assert.equal(first.headers["cache-control"], "no-store");
    assert.deepEqual(first.body, pdfBytes);

    chain.inspections.push({ ...chain.inspections[0], reportRef: `ipfs://${changedCid}`, inspectedAt: chain.inspections[0].inspectedAt + 1n });
    const latest = await request(app).get(`/api/batches/${batchId}/report`).responseType("blob");
    assert.equal(latest.status, 200);
    assert.equal(latest.headers["cache-control"], "no-store");
    assert.deepEqual(latest.body, changed);

    const original = await request(app).get(`/api/reports/${cid}`).responseType("blob");
    assert.equal(original.headers["cache-control"], "public, max-age=31536000, immutable");
    assert.deepEqual(original.body, pdfBytes);
  });

  it("returns 404 when the batch has no inspection", async () => {
    const { app, chain } = reportApp();
    chain.inspections = [];
    const response = await request(app).get(`/api/batches/${batchId}/report`);

    assert.equal(response.status, 404);
    assert.equal(response.body.batchId, batchId);
  });

  it("returns 404 when the report reference is not an IPFS reference", async () => {
    const { app, chain } = reportApp();
    chain.inspections = [{ ...chain.inspections[0], reportRef: "https://example.com/report.pdf" }];
    const response = await request(app).get(`/api/batches/${batchId}/report`);

    assert.equal(response.status, 404);
    assert.equal(response.body.error, "Inspection report is not stored on IPFS");
  });

  it("returns 404 for an unknown batch", async () => {
    const { app } = reportApp();
    const response = await request(app).get("/api/batches/UNKNOWN/report");

    assert.equal(response.status, 404);
    assert.equal(response.body.error, "Batch not found");
  });
});
