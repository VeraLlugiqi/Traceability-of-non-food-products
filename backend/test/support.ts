import { createHash } from "node:crypto";
import { ApiError } from "../src/errors";
import { createApp } from "../src/app";
import type { IpfsGateway } from "../src/ipfs";
import { ReportService } from "../src/reports";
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

export const pdfBytes = Buffer.from("%PDF-1.4\nfake inspection report\n%%EOF");

/** In-memory IPFS: the CID is derived from the content, like the real thing. */
export class FakeIpfs implements IpfsGateway {
  readonly files = new Map<string, Buffer>();
  failure: unknown = null;

  async add(content: Buffer, _name: string): Promise<string> {
    if (this.failure) throw this.failure;
    const cid = fakeCid(content);
    this.files.set(cid, content);
    return cid;
  }

  async cat(cid: string): Promise<Buffer> {
    if (this.failure) throw this.failure;
    const file = this.files.get(cid);
    if (!file) throw new ApiError(404, "Report not found on IPFS");
    return file;
  }
}

export function fakeCid(content: Buffer): string {
  const hex = createHash("sha256").update(content).digest("hex");
  return "b" + [...hex].map((char) => "abcdefghijklmnop"[parseInt(char, 16)]).join("");
}

export function reportApp(maxBytes = 1024) {
  const chain = new FakeChain();
  const ipfs = new FakeIpfs();
  const traceability = new TraceabilityService(chain);
  const reports = new ReportService(ipfs, traceability, maxBytes);
  return { app: createApp(traceability, reports), chain, ipfs };
}
