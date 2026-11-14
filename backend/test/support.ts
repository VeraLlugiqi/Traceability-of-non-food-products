import { createApp } from "../src/app";
import { TraceabilityService } from "../src/service";
import type { ChainGateway, RawBatch, RawInspection, RawOrganization, RawTransfer } from "../src/types";

export const manufacturer = "0x0000000000000000000000000000000000000001";
export const inspector = "0x0000000000000000000000000000000000000002";
export const distributor = "0x0000000000000000000000000000000000000003";
export const batchId = "LAP-2026-001";

const organizations = new Map<string, RawOrganization>([
  [manufacturer, { name: "Acme Laptops", role: 1, active: true }],
  [inspector, { name: "QA Labs", role: 2, active: true }],
  [distributor, { name: "FastMove Logistics", role: 3, active: false }],
]);

export class FakeChain implements ChainGateway {
  failure: unknown = null;
  batch: RawBatch = {
    batchId,
    model: "Model X",
    quantity: 2n,
    manufacturedAt: 1_700_000_000n,
    manufacturer,
    custodian: distributor,
    status: 2,
    stage: 1,
    createdAt: 1_700_000_100n,
    exists: true,
  };
  serials = ["SN-001", "SN-002"];
  inspections: RawInspection[] = [
    { inspector, passed: true, reportRef: "ipfs://first", inspectedAt: 1_700_000_300n },
    { inspector, passed: true, reportRef: "ipfs://second", inspectedAt: 1_700_000_200n },
  ];
  transfers: RawTransfer[] = [
    {
      id: 2n,
      from: distributor,
      to: "0x0000000000000000000000000000000000000004",
      status: 1,
      initiatedAt: 1_700_000_600n,
      acceptedAt: 0n,
    },
    {
      id: 1n,
      from: manufacturer,
      to: distributor,
      status: 2,
      initiatedAt: 1_700_000_400n,
      acceptedAt: 1_700_000_500n,
    },
  ];

  async getBatchIdBySerial(serialNumber: string): Promise<string> {
    this.boom();
    if (serialNumber === "SN-001") return batchId;
    throw revert("SerialNotFound", [serialNumber]);
  }

  async getBatch(id: string): Promise<RawBatch> {
    this.boom();
    if (id !== batchId) throw revert("BatchNotFound", [id]);
    return this.batch;
  }

  async getSerials(id: string): Promise<string[]> {
    this.boom();
    if (id !== batchId) throw revert("BatchNotFound", [id]);
    return this.serials;
  }

  async getInspections(id: string): Promise<RawInspection[]> {
    this.boom();
    if (id !== batchId) throw revert("BatchNotFound", [id]);
    return this.inspections;
  }

  async getTransfers(id: string): Promise<RawTransfer[]> {
    this.boom();
    if (id !== batchId) throw revert("BatchNotFound", [id]);
    return this.transfers;
  }

  async getOrganization(wallet: string): Promise<RawOrganization | null> {
    this.boom();
    return organizations.get(wallet) ?? null;
  }

  private boom() {
    if (this.failure) throw this.failure;
  }
}

export function testApp(chain = new FakeChain()) {
  return { app: createApp(new TraceabilityService(chain)), chain };
}

function revert(name: string, args: string[]) {
  const error = new Error(name);
  return Object.assign(error, { code: "CALL_EXCEPTION", revert: { name, args } });
}
