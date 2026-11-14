import { Interface } from "ethers";
import { productTraceabilityAbi } from "./abi";

const traceabilityInterface = new Interface(productTraceabilityAbi);

const UNREACHABLE_CODES = new Set([
  "NETWORK_ERROR",
  "TIMEOUT",
  "SERVER_ERROR",
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "ETIMEDOUT",
]);

export class ApiError extends Error {
  readonly status: number;
  readonly details: Record<string, string>;

  constructor(status: number, message: string, details: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export function toApiError(
  error: unknown,
  context: { serialNumber?: string; batchId?: string } = {},
): ApiError {
  if (error instanceof ApiError) return error;
  if (isUnreachable(error)) {
    return new ApiError(503, "Blockchain network is unavailable");
  }

  const revert = decodeRevert(error);
  if (revert?.name === "SerialNotFound") {
    const serialNumber = stringArg(revert.args[0]) || context.serialNumber || "";
    return new ApiError(404, "Serial number not found", { serialNumber });
  }
  if (revert?.name === "BatchNotFound") {
    const batchId = stringArg(revert.args[0]) || context.batchId || "";
    return new ApiError(404, "Batch not found", { batchId });
  }

  return new ApiError(502, "Blockchain request failed");
}

function isUnreachable(error: unknown, seen = new Set<unknown>()): boolean {
  if (!error || typeof error !== "object" || seen.has(error)) return false;
  seen.add(error);
  const record = error as { code?: unknown; cause?: unknown; error?: unknown };
  if (typeof record.code === "string" && UNREACHABLE_CODES.has(record.code)) return true;
  return isUnreachable(record.cause, seen) || isUnreachable(record.error, seen);
}

function decodeRevert(error: unknown, seen = new Set<unknown>()): { name: string; args: readonly unknown[] } | null {
  if (!error || typeof error !== "object" || seen.has(error)) return null;
  seen.add(error);
  const record = error as { revert?: { name?: string; args?: readonly unknown[] }; data?: unknown; error?: unknown; info?: { error?: unknown } };

  if (record.revert?.name) {
    return { name: record.revert.name, args: record.revert.args ?? [] };
  }

  const data = revertData(record.data);
  if (data) {
    try {
      const parsed = traceabilityInterface.parseError(data);
      if (parsed === null) return null;
      return { name: parsed.name, args: parsed.args };
    } catch {
      // Not a traceability custom error.
    }
  }

  return decodeRevert(record.error, seen) ?? decodeRevert(record.info?.error, seen);
}

function revertData(data: unknown): string | null {
  if (typeof data === "string" && data.startsWith("0x")) return data;
  if (data && typeof data === "object" && "data" in data) {
    const nested = (data as { data?: unknown }).data;
    if (typeof nested === "string" && nested.startsWith("0x")) return nested;
  }
  return null;
}

function stringArg(value: unknown): string {
  return typeof value === "string" ? value : "";
}
