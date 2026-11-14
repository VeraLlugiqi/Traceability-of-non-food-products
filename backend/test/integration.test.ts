import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { it } from "node:test";
import { ContractFactory, JsonRpcProvider } from "ethers";
import request from "supertest";
import { createApp } from "../src/app";
import { EthersChainGateway } from "../src/gateway";
import { TraceabilityService } from "../src/service";

function artifact(name: string) {
  return JSON.parse(readFileSync(path.join(
    __dirname, "../../smart-contracts/artifacts/contracts", name + ".sol", name + ".json",
  ), "utf8"));
}

it("serves real contract data through the API on a local Hardhat node", { timeout: 60_000 }, async () => {
  // This test deploys and writes fixtures using unlocked development accounts.
  const provider = new JsonRpcProvider("http://127.0.0.1:8545");
  const gateways: EthersChainGateway[] = [];
  try {
    assert.equal((await provider.getNetwork()).chainId, 31337n);
    const [admin, manufacturer, inspector, distributor, retailer] = await Promise.all(
      [0, 1, 2, 3, 4].map((index) => provider.getSigner(index)),
    );
    const registryArtifact = artifact("ParticipantRegistry");
    const traceabilityArtifact = artifact("ProductTraceability");
    const registry = await new ContractFactory(registryArtifact.abi, registryArtifact.bytecode, admin)
      .deploy(admin.address);
    await registry.waitForDeployment();
    const traceability = await new ContractFactory(traceabilityArtifact.abi, traceabilityArtifact.bytecode, admin)
      .deploy(await registry.getAddress());
    await traceability.waitForDeployment();
    for (const [signer, name, role] of [
      [manufacturer, "Smoke Manufacturer", 1],
      [inspector, "Smoke Inspector", 2],
      [distributor, "Smoke Distributor", 3],
      [retailer, "Smoke Retailer", 4],
    ] as const) {
      await (await registry.getFunction("registerOrganization")(signer.address, name, role)).wait();
    }
    const batchId = "SMOKE-" + await traceability.getAddress();
    const serials = [batchId + "-01", batchId + "-02"];
    const config = {
      port: 3001,
      rpcUrl: "http://127.0.0.1:8545",
      participantRegistryAddress: await registry.getAddress(),
      productTraceabilityAddress: await traceability.getAddress(),
    };
    const gateway = new EthersChainGateway(config);
    gateways.push(gateway);
    const app = createApp(new TraceabilityService(gateway));
    const product = () => request(app).get("/api/serials/" + serials[0]);
    const history = () => request(app).get("/api/batches/" + batchId + "/history");

    await (await traceability.connect(manufacturer).getFunction("createBatch")(
      batchId, "Smoke Laptop", 2, 1_700_000_000, serials,
    )).wait();
    const registered = await product();
    assert.equal(registered.status, 200);
    assert.equal(registered.body.status, "Registered");
    assert.equal(registered.body.quality, null);
    assert.equal(registered.body.manufacturer.name, "Smoke Manufacturer");

    await (await traceability.connect(inspector).getFunction("recordInspection")(
      batchId, true, "ipfs://smoke-report",
    )).wait();
    const approved = await product();
    assert.equal(approved.status, 200);
    assert.equal(approved.body.status, "Approved");
    assert.equal(approved.body.quality.reportRef, "ipfs://smoke-report");
    assert.equal(approved.body.quality.inspector.role, "QualityInspector");
    await (await traceability.connect(manufacturer).getFunction("initiateTransfer")(
      batchId, distributor.address,
    )).wait();
    const pending = await history();
    assert.equal(pending.status, 200);
    assert.deepEqual(pending.body.events.map((event: { type: string }) => event.type),
      ["batchCreated", "inspection", "transfer"]);
    assert.equal(pending.body.events[2].status, "Pending");
    assert.equal(pending.body.events[2].acceptedAt, null);
    assert.equal((await product()).body.custodian.address, manufacturer.address);
    const firstTransfer = await traceability.getFunction("pendingTransferOf")(batchId);
    await (await traceability.connect(distributor).getFunction("acceptTransfer")(firstTransfer)).wait();
    assert.equal((await product()).body.stage, "Distributor");

    await (await traceability.connect(distributor).getFunction("initiateTransfer")(
      batchId, retailer.address,
    )).wait();
    const secondTransfer = await traceability.getFunction("pendingTransferOf")(batchId);
    await (await traceability.connect(retailer).getFunction("acceptTransfer")(secondTransfer)).wait();
    const batch = await request(app).get("/api/batches/" + batchId);
    assert.equal(batch.status, 200);
    assert.deepEqual(batch.body.serials, serials);
    assert.equal(batch.body.stage, "Retailer");
    assert.equal(batch.body.custodian.address, retailer.address);
    const complete = await history();
    assert.equal(complete.status, 200);
    assert.deepEqual(complete.body.events.map((event: { type: string }) => event.type),
      ["batchCreated", "inspection", "transfer", "transfer"]);
    for (const transfer of complete.body.events.slice(2)) {
      assert.equal(transfer.status, "Accepted");
      assert.equal(transfer.timestamp, transfer.acceptedAt);
    }
    const times = complete.body.events.map((event: { timestamp: number }) => event.timestamp);
    assert.deepEqual(times, [...times].sort((a, b) => a - b));
    for (const [url, field, value] of [
      ["/api/serials/SMOKE-MISSING", "serialNumber", "SMOKE-MISSING"],
      ["/api/batches/SMOKE-MISSING", "batchId", "SMOKE-MISSING"],
      ["/api/batches/SMOKE-MISSING/history", "batchId", "SMOKE-MISSING"],
    ]) {
      const missing = await request(app).get(url);
      assert.equal(missing.status, 404);
      assert.equal(missing.body[field], value);
    }
    const wrongGateway = new EthersChainGateway({ ...config, productTraceabilityAddress: admin.address });
    gateways.push(wrongGateway);
    const wrongApp = createApp(new TraceabilityService(wrongGateway));
    assert.equal((await request(wrongApp).get("/api/batches/" + batchId)).status, 502);
  } finally {
    gateways.forEach((gateway) => gateway.destroy());
    provider.destroy();
  }
});
