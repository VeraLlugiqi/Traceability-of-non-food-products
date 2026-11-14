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

  const base = {
    RPC_URL: "http://127.0.0.1:8545",
    PARTICIPANT_REGISTRY_ADDRESS: registry,
    PRODUCT_TRACEABILITY_ADDRESS: traceability,
  };

  it("defaults to a local Kubo node and a 10 MB report limit", () => {
    const { ipfs } = loadConfig(base);

    assert.equal(ipfs.provider, "kubo");
    assert.equal(ipfs.kuboApiUrl, "http://127.0.0.1:5001");
    assert.equal(ipfs.maxReportBytes, 10 * 1024 * 1024);
  });

  it("reads Pinata settings and requires a JWT for that provider", () => {
    const { ipfs } = loadConfig({
      ...base,
      IPFS_PROVIDER: "Pinata",
      PINATA_JWT: " secret ",
      PINATA_GATEWAY_URL: "https://gw.example/",
      MAX_REPORT_BYTES: "2048",
    });

    assert.equal(ipfs.provider, "pinata");
    assert.equal(ipfs.pinataJwt, "secret");
    assert.equal(ipfs.pinataGatewayUrl, "https://gw.example");
    assert.equal(ipfs.maxReportBytes, 2048);
    assert.throws(() => loadConfig({ ...base, IPFS_PROVIDER: "pinata" }), /PINATA_JWT is required/);
  });

  it("rejects an unknown IPFS provider and an invalid size limit", () => {
    assert.throws(() => loadConfig({ ...base, IPFS_PROVIDER: "s3" }), /IPFS_PROVIDER/);
    assert.throws(() => loadConfig({ ...base, MAX_REPORT_BYTES: "0" }), /MAX_REPORT_BYTES/);
    assert.throws(() => loadConfig({ ...base, MAX_REPORT_BYTES: "abc" }), /MAX_REPORT_BYTES/);
  });
});
