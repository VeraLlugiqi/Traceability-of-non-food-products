import { createHash } from "node:crypto";
import { ApiError } from "./errors";
import { isCid, type IpfsGateway } from "./ipfs";
import type { TraceabilityService } from "./service";

const IPFS_SCHEME = "ipfs://";
const PDF_MAGIC = Buffer.from("%PDF-");

export interface UploadedReport {
  cid: string;
  /** Value to pass as `reportRef` to `ProductTraceability.recordInspection`. */
  reportRef: string;
  sha256: string;
  size: number;
}

export interface StoredReport {
  cid: string;
  data: Buffer;
  sha256: string;
}

export class ReportService {
  constructor(
    private readonly ipfs: IpfsGateway,
    private readonly traceability: Pick<TraceabilityService, "getLatestReportRef">,
    readonly maxBytes: number,
  ) {}

  async upload(content: Buffer, name: string): Promise<UploadedReport> {
    if (content.length === 0) throw new ApiError(400, "Report file is empty");
    if (content.length > this.maxBytes) throw new ApiError(413, "Report file is too large");
    if (!isPdf(content)) throw new ApiError(400, "Report must be a PDF file");

    const cid = await this.ipfs.add(content, name);
    return { cid, reportRef: `${IPFS_SCHEME}${cid}`, sha256: sha256(content), size: content.length };
  }

  async getByCid(cid: string): Promise<StoredReport> {
    if (!isCid(cid)) throw new ApiError(400, "Invalid IPFS CID", { cid });
    const data = await this.ipfs.cat(cid);
    if (!isPdf(data)) throw new ApiError(404, "Stored content is not a PDF report", { cid });
    return { cid, data, sha256: sha256(data) };
  }

  async getForBatch(batchId: string): Promise<StoredReport> {
    const reportRef = await this.traceability.getLatestReportRef(batchId);
    if (reportRef === null) {
      throw new ApiError(404, "No inspection report recorded for this batch", { batchId });
    }
    if (!reportRef.startsWith(IPFS_SCHEME)) {
      throw new ApiError(404, "Inspection report is not stored on IPFS", { batchId });
    }
    return this.getByCid(reportRef.slice(IPFS_SCHEME.length));
  }
}

function isPdf(content: Buffer): boolean {
  return content.length >= PDF_MAGIC.length && content.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC);
}

function sha256(content: Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}
