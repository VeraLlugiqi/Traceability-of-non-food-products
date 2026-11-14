import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Interface } from "ethers";
import { productTraceabilityAbi } from "../src/abi";
import { toApiError } from "../src/errors";

const traceability = new Interface(productTraceabilityAbi);

describe("blockchain error mapping", () => {
  it("decodes a BatchNotFound revert payload", () => {
    const data = traceability.encodeErrorResult("BatchNotFound", ["LAP-2026-009"]);
    const error = toApiError({ code: "CALL_EXCEPTION", data }, { batchId: "unused" });

    assert.equal(error.status, 404);
    assert.equal(error.message, "Batch not found");
    assert.equal(error.details.batchId, "LAP-2026-009");
  });

  it("handles an unknown custom error selector", () => {
    const error = toApiError({ code: "CALL_EXCEPTION", data: "0x12345678" });
    assert.equal(error.status, 502);
    assert.equal(error.message, "Blockchain request failed");
  });

  it("treats a nested network failure as unreachable", () => {
    const error = toApiError({ code: "SERVER_ERROR", error: { code: "TIMEOUT" } });
    assert.equal(error.status, 503);
    assert.equal(error.message, "Blockchain network is unavailable");
  });
});
