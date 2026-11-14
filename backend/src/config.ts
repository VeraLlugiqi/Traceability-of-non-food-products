import { isAddress } from "ethers";

export type IpfsProvider = "kubo" | "pinata";

export interface IpfsConfig {
  provider: IpfsProvider;
  kuboApiUrl: string;
  pinataJwt: string;
  pinataGatewayUrl: string;
  maxReportBytes: number;
}

export interface AppConfig {
  port: number;
  rpcUrl: string;
  participantRegistryAddress: string;
  productTraceabilityAddress: string;
  ipfs: IpfsConfig;
}

const DEFAULT_KUBO_API_URL = "http://127.0.0.1:5001";
const DEFAULT_PINATA_GATEWAY_URL = "https://gateway.pinata.cloud";
const DEFAULT_MAX_REPORT_BYTES = 10 * 1024 * 1024;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const rpcUrl = env.RPC_URL?.trim() ?? "";
  const participantRegistryAddress = env.PARTICIPANT_REGISTRY_ADDRESS?.trim() ?? "";
  const productTraceabilityAddress = env.PRODUCT_TRACEABILITY_ADDRESS?.trim() ?? "";
  const portValue = env.PORT?.trim() || "3001";
  const port = Number(portValue);

  if (!rpcUrl) {
    throw new Error("RPC_URL is required");
  }
  if (!isAddress(participantRegistryAddress)) {
    throw new Error("PARTICIPANT_REGISTRY_ADDRESS must be an Ethereum address");
  }
  if (!isAddress(productTraceabilityAddress)) {
    throw new Error("PRODUCT_TRACEABILITY_ADDRESS must be an Ethereum address");
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer from 1 to 65535");
  }

  return {
    port,
    rpcUrl,
    participantRegistryAddress,
    productTraceabilityAddress,
    ipfs: loadIpfsConfig(env),
  };
}

function loadIpfsConfig(env: NodeJS.ProcessEnv): IpfsConfig {
  const provider = (env.IPFS_PROVIDER?.trim().toLowerCase() || "kubo") as string;
  if (provider !== "kubo" && provider !== "pinata") {
    throw new Error("IPFS_PROVIDER must be 'kubo' or 'pinata'");
  }

  const pinataJwt = env.PINATA_JWT?.trim() ?? "";
  if (provider === "pinata" && !pinataJwt) {
    throw new Error("PINATA_JWT is required when IPFS_PROVIDER is 'pinata'");
  }

  const maxValue = env.MAX_REPORT_BYTES?.trim() || String(DEFAULT_MAX_REPORT_BYTES);
  const maxReportBytes = Number(maxValue);
  if (!Number.isInteger(maxReportBytes) || maxReportBytes < 1) {
    throw new Error("MAX_REPORT_BYTES must be a positive integer");
  }

  return {
    provider,
    kuboApiUrl: trimTrailingSlash(env.KUBO_API_URL?.trim() || DEFAULT_KUBO_API_URL),
    pinataJwt,
    pinataGatewayUrl: trimTrailingSlash(env.PINATA_GATEWAY_URL?.trim() || DEFAULT_PINATA_GATEWAY_URL),
    maxReportBytes,
  };
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}
