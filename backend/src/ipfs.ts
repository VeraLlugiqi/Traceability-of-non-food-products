import { ApiError } from "./errors";
import type { IpfsConfig } from "./config";

export interface IpfsGateway {
  add(content: Buffer, name: string): Promise<string>;
  cat(cid: string): Promise<Buffer>;
}

export type FetchFn = typeof fetch;

const ADD_TIMEOUT_MS = 30_000;
const CAT_TIMEOUT_MS = 15_000;

export class KuboGateway implements IpfsGateway {
  constructor(
    private readonly apiUrl: string,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  async add(content: Buffer, name: string): Promise<string> {
    const body = new FormData();
    body.append("file", new Blob([new Uint8Array(content)]), name);
    const response = await send(this.fetchFn, `${this.apiUrl}/api/v0/add?pin=true&cid-version=1`, {
      method: "POST",
      body,
    }, ADD_TIMEOUT_MS);
    const json = (await response.json().catch(() => null)) as { Hash?: unknown } | null;
    return cidFrom(json?.Hash);
  }

  async cat(cid: string): Promise<Buffer> {
    const response = await send(
      this.fetchFn,
      `${this.apiUrl}/api/v0/cat?arg=${encodeURIComponent(cid)}`,
      { method: "POST" },
      CAT_TIMEOUT_MS,
    );
    return Buffer.from(await response.arrayBuffer());
  }
}

export class PinataGateway implements IpfsGateway {
  constructor(
    private readonly jwt: string,
    private readonly gatewayUrl: string,
    private readonly fetchFn: FetchFn = fetch,
    private readonly apiUrl = "https://api.pinata.cloud",
  ) {}

  async add(content: Buffer, name: string): Promise<string> {
    const body = new FormData();
    body.append("file", new Blob([new Uint8Array(content)]), name);
    body.append("pinataOptions", JSON.stringify({ cidVersion: 1 }));
    const response = await send(this.fetchFn, `${this.apiUrl}/pinning/pinFileToIPFS`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.jwt}` },
      body,
    }, ADD_TIMEOUT_MS);
    const json = (await response.json().catch(() => null)) as { IpfsHash?: unknown } | null;
    return cidFrom(json?.IpfsHash);
  }

  async cat(cid: string): Promise<Buffer> {
    const response = await send(
      this.fetchFn,
      `${this.gatewayUrl}/ipfs/${encodeURIComponent(cid)}`,
      { method: "GET" },
      CAT_TIMEOUT_MS,
    );
    return Buffer.from(await response.arrayBuffer());
  }
}

export function createIpfsGateway(config: IpfsConfig, fetchFn: FetchFn = fetch): IpfsGateway {
  if (config.provider === "pinata") {
    return new PinataGateway(config.pinataJwt, config.pinataGatewayUrl, fetchFn);
  }
  return new KuboGateway(config.kuboApiUrl, fetchFn);
}

async function send(fetchFn: FetchFn, url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  let response: Response;
  try {
    response = await fetchFn(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new ApiError(504, "IPFS request timed out");
    }
    throw new ApiError(503, "IPFS service is unavailable");
  }
  if (response.status === 404) {
    throw new ApiError(404, "Report not found on IPFS");
  }
  if (!response.ok) {
    throw new ApiError(502, "IPFS request failed");
  }
  return response;
}

function cidFrom(value: unknown): string {
  if (typeof value !== "string" || !isCid(value)) {
    throw new ApiError(502, "IPFS service returned an invalid response");
  }
  return value;
}

const CID_V0 = /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/;
const CID_V1_BASE32 = /^b[a-z2-7]{58,}$/;

export function isCid(value: string): boolean {
  return CID_V0.test(value) || CID_V1_BASE32.test(value);
}
