import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadConfig } from "../src/config";

const registry = "0x0000000000000000000000000000000000000001";
const traceability = "0x0000000000000000000000000000000000000002";

describe("loadConfig", () => {
  it("reads the RPC URL, contract addresses, and port from the environment", () => {
    const config = loadConfig({
      RPC_URL: " http://127.0.0.1:8545 ",
      PARTICIPANT_REGISTRY_ADDRESS: registry,
      PRODUCT_TRACEABILITY_ADDRESS: traceability,
      PORT: "4000",
    });

    assert.equal(config.rpcUrl, "http://127.0.0.1:8545");
    assert.equal(config.participantRegistryAddress, registry);
    assert.equal(config.productTraceabilityAddress, traceability);
    assert.equal(config.port, 4000);
  });

  it("defaults the port and rejects missing connection settings", () => {
    const config = loadConfig({
      RPC_URL: "http://127.0.0.1:8545",
      PARTICIPANT_REGISTRY_ADDRESS: registry,
      PRODUCT_TRACEABILITY_ADDRESS: traceability,
    });
    assert.equal(config.port, 3001);

    assert.throws(
      () => loadConfig({ PARTICIPANT_REGISTRY_ADDRESS: registry, PRODUCT_TRACEABILITY_ADDRESS: traceability }),
      /RPC_URL is required/,
    );
    assert.throws(
      () =>
        loadConfig({
          RPC_URL: "http://127.0.0.1:8545",
          PARTICIPANT_REGISTRY_ADDRESS: "not-an-address",
          PRODUCT_TRACEABILITY_ADDRESS: traceability,
        }),
      /PARTICIPANT_REGISTRY_ADDRESS/,
    );
  });
});
