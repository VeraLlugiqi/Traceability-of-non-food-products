import type {
  BatchDetails,
  BatchHistory,
  OrganizationView,
} from "./domain";
import type {
  HistoryEvent,
  InspectionEvent,
  PublicProduct,
} from "../../backend/src/types";
import { shortAddress } from "./domain";

// Public, wallet-free verification. Nothing in this module may import the
// wallet code or read window.ethereum.

export class VerifyError extends Error {}

export interface VerifiedProduct {
  /** What the visitor typed. */
  query: string;
  /** Set when the query matched a laptop serial number. */
  serialNumber: string | null;
  batchId: string;
  model: string;
  quantity: number;
  manufacturedAt: number;
  status: string;
  stage: string;
  manufacturer: OrganizationView;
  custodian: OrganizationView;
  history: BatchHistory;
  /** Most recent inspection, or null when the batch has not been inspected. */
  inspection: InspectionEvent | null;
  /** True when the latest inspection points to a report stored on IPFS. */
  reportAvailable: boolean;
}

export type QualityStatus = "passed" | "failed" | "pending";

const VERIFY_PREFIX = "/verify";

export function parseVerifyPath(
  pathname: string,
): { identifier: string | null } | null {
  if (pathname !== VERIFY_PREFIX && !pathname.startsWith(VERIFY_PREFIX + "/"))
    return null;
  const rest = pathname.slice(VERIFY_PREFIX.length).replace(/^\/+|\/+$/g, "");
  if (!rest) return { identifier: null };
  try {
    return { identifier: decodeURIComponent(rest) };
  } catch {
    return { identifier: null };
  }
}

export function publicBaseUrl(
  env: Record<string, string | undefined>,
  origin: string,
): string {
  const configured = (env.VITE_PUBLIC_BASE_URL || "").trim();
  return (configured || origin).replace(/\/+$/, "");
}

export function verifyUrl(identifier: string, baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "") + VERIFY_PREFIX + "/" + encodeURIComponent(identifier);
}

export function qualityStatus(product: VerifiedProduct): QualityStatus {
  if (!product.inspection) return "pending";
  return product.inspection.passed ? "passed" : "failed";
}

export function organizationName(organization: OrganizationView): string {
  return organization.name || shortAddress(organization.address);
}

export function describeEvent(event: HistoryEvent): {
  title: string;
  detail: string;
} {
  if (event.type === "batchCreated")
    return {
      title: "Batch registered",
      detail: organizationName(event.actor),
    };
  if (event.type === "inspection")
    return {
      title: event.passed
        ? "Quality inspection passed"
        : "Quality inspection failed",
      detail: organizationName(event.inspector),
    };
  const route =
    organizationName(event.from) + " → " + organizationName(event.to);
  return event.status === "Pending"
    ? { title: "Transfer requested (awaiting acceptance)", detail: route }
    : { title: "Custody transfer accepted", detail: route };
}

interface Reply {
  status: number;
  body: Record<string, unknown>;
}

async function get(url: string, fetchFn: typeof fetch): Promise<Reply> {
  let response: Response;
  try {
    response = await fetchFn(url);
  } catch {
    throw new VerifyError(
      "The verification service could not be reached. Check your connection and try again.",
    );
  }
  const body = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  return { status: response.status, body };
}

function failure(reply: Reply): VerifyError {
  if (reply.status === 400)
    return new VerifyError("Enter a serial number or batch ID.");
  if (reply.status === 503)
    return new VerifyError(
      "The blockchain network is unavailable right now. Please try again shortly.",
    );
  return new VerifyError(
    "The verification service had a problem (" +
      reply.status +
      "). Please try again.",
  );
}

// A 404 only means "no such record" when it carries the API's own message; a
// generic "Not found" means the API itself is not reachable at that path.
const isMissing = (reply: Reply, message: string) =>
  reply.status === 404 && reply.body.error === message;

export async function verifyProduct(
  identifier: string,
  fetchFn: typeof fetch = fetch,
): Promise<VerifiedProduct> {
  const query = identifier.trim();
  if (!query) throw new VerifyError("Enter a serial number or batch ID.");
  const encoded = encodeURIComponent(query);

  let serialNumber: string | null = null;
  let summary: Pick<
    PublicProduct | BatchDetails,
    | "batchId"
    | "model"
    | "quantity"
    | "manufacturedAt"
    | "status"
    | "stage"
    | "manufacturer"
    | "custodian"
  >;

  const bySerial = await get("/api/serials/" + encoded, fetchFn);
  if (bySerial.status === 200) {
    summary = bySerial.body as unknown as PublicProduct;
    serialNumber = (bySerial.body as unknown as PublicProduct).serialNumber;
  } else if (isMissing(bySerial, "Serial number not found")) {
    const byBatch = await get("/api/batches/" + encoded, fetchFn);
    if (byBatch.status === 200) summary = byBatch.body as unknown as BatchDetails;
    else if (isMissing(byBatch, "Batch not found"))
      throw new VerifyError(
        "No product matches “" +
          query +
          "”. Check the serial number or batch ID and try again.",
      );
    else throw failure(byBatch);
  } else {
    throw failure(bySerial);
  }

  const historyReply = await get(
    "/api/batches/" + encodeURIComponent(summary.batchId) + "/history",
    fetchFn,
  );
  if (historyReply.status !== 200) throw failure(historyReply);
  const history = historyReply.body as unknown as BatchHistory;

  const inspections = history.events.filter(
    (event): event is InspectionEvent => event.type === "inspection",
  );
  const inspection = inspections[inspections.length - 1] ?? null;

  return {
    query,
    serialNumber,
    batchId: summary.batchId,
    model: summary.model,
    quantity: summary.quantity,
    manufacturedAt: summary.manufacturedAt,
    status: summary.status,
    stage: summary.stage,
    manufacturer: summary.manufacturer,
    custodian: summary.custodian,
    history,
    inspection,
    reportAvailable: !!inspection?.reportRef.startsWith("ipfs://"),
  };
}

export function reportUrl(batchId: string): string {
  return "/api/batches/" + encodeURIComponent(batchId) + "/report";
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new VerifyError("This browser cannot compute file hashes.");
  const digest = await subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function readBytes(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new VerifyError("The file could not be read."));
    reader.readAsArrayBuffer(blob);
  });
}

export interface DocumentCheck {
  match: boolean;
  fileHash: string;
  storedHash: string;
}

/** Compares a local file with the report stored for the batch, both hashed in the browser. */
export async function checkDocument(
  file: Blob,
  batchId: string,
  fetchFn: typeof fetch = fetch,
): Promise<DocumentCheck> {
  let response: Response;
  try {
    response = await fetchFn(reportUrl(batchId));
  } catch {
    throw new VerifyError(
      "The stored certificate could not be downloaded. Please try again.",
    );
  }
  if (!response.ok)
    throw new VerifyError("The stored certificate is not available.");
  const [storedHash, fileHash] = await Promise.all([
    response.arrayBuffer().then(sha256Hex),
    readBytes(file).then(sha256Hex),
  ]);
  return { match: storedHash === fileHash, fileHash, storedHash };
}
