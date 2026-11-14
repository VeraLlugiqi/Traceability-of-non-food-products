import { isAddress } from "ethers";

export interface AppConfig {
  port: number;
  rpcUrl: string;
  participantRegistryAddress: string;
  productTraceabilityAddress: string;
}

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

  return { port, rpcUrl, participantRegistryAddress, productTraceabilityAddress };
}
