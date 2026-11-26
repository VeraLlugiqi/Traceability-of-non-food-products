import { getAddress, isAddress, ZeroAddress } from "ethers";
import type {
  BatchDetails,
  BatchHistory,
  OrganizationView,
  TransferEvent,
} from "../../backend/src/types";
export type { BatchDetails, BatchHistory, OrganizationView, TransferEvent };

export const roles = [
  "Unregistered",
  "Manufacturer",
  "Quality inspector",
  "Distributor",
  "Retailer",
] as const;
export interface Config {
  chainId: number;
  chainName: string;
  registryAddress: string;
  traceabilityAddress: string;
}
export interface Identity {
  address: string;
  role: number;
  active: boolean;
  isAdmin: boolean;
  name: string;
}

export function readConfig(env: Record<string, string | undefined>): Config {
  const chainId = Number(env.VITE_CHAIN_ID || "31337");
  if (!Number.isSafeInteger(chainId) || chainId < 1)
    throw new Error("Set VITE_CHAIN_ID to a positive chain ID.");
  const registryAddress = address(
    env.VITE_PARTICIPANT_REGISTRY_ADDRESS || "",
    "Registry address",
  );
  const traceabilityAddress = address(
    env.VITE_PRODUCT_TRACEABILITY_ADDRESS || "",
    "Traceability address",
  );
  return {
    chainId,
    chainName: env.VITE_CHAIN_NAME || "Configured network",
    registryAddress,
    traceabilityAddress,
  };
}

export function address(value: string, label = "Wallet address"): string {
  const cleaned = value.trim();
  if (!isAddress(cleaned) || cleaned.toLowerCase() === ZeroAddress)
    throw new Error(label + " must be a valid, non-zero Ethereum address.");
  return getAddress(cleaned);
}

export function sameAddress(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}
export function shortAddress(value: string): string {
  return value.slice(0, 6) + "…" + value.slice(-4);
}
export function dateTime(value: number): string {
  return new Date(value * 1000).toLocaleString();
}

export function createBatchInput(data: FormData) {
  const batchId = String(data.get("batchId") || "").trim();
  const model = String(data.get("model") || "").trim();
  const quantity = Number(data.get("quantity"));
  const serials = String(data.get("serials") || "")
    .split(/[\n,]+/)
    .map((value) => value.trim())
    .filter(Boolean);
  const manufacturedAt =
    Date.parse(String(data.get("manufacturedAt")) + "T00:00:00Z") / 1000;
  if (!batchId || !model) throw new Error("Enter a batch ID and laptop model.");
  if (!Number.isSafeInteger(quantity) || quantity < 1)
    throw new Error("Quantity must be a positive whole number.");
  if (serials.length !== quantity)
    throw new Error("The serial count must match the batch quantity.");
  if (new Set(serials).size !== serials.length)
    throw new Error("Each laptop needs a unique serial number.");
  if (
    !Number.isFinite(manufacturedAt) ||
    manufacturedAt <= 0 ||
    manufacturedAt > Date.now() / 1000
  )
    throw new Error(
      "Choose a valid manufacturing date that is not in the future.",
    );
  return { batchId, model, quantity, manufacturedAt, serials };
}

export function batchPermissions(
  identity: Identity,
  batch: BatchDetails,
  pending?: TransferEvent,
) {
  const custodian = sameAddress(identity.address, batch.custodian.address);
  const senderRole =
    batch.stage === "Manufacturer" ? 1 : batch.stage === "Distributor" ? 3 : 0;
  const recipientRole =
    batch.stage === "Manufacturer" ? 3 : batch.stage === "Distributor" ? 4 : 0;
  return {
    inspect:
      identity.active &&
      identity.role === 2 &&
      batch.stage === "Manufacturer" &&
      batch.status !== "Rejected" &&
      !pending,
    initiate:
      identity.active &&
      identity.role === senderRole &&
      custodian &&
      batch.status === "Approved" &&
      !pending,
    accept:
      identity.active &&
      identity.role === recipientRole &&
      batch.status === "Approved" &&
      !!pending &&
      sameAddress(identity.address, pending.to.address),
  };
}

const contractMessages: Record<string, string> = {
  NotAuthorized:
    "This wallet is not authorized for that action. Refresh your organization status.",
  OwnableUnauthorizedAccount:
    "Only the registry administrator can perform this action.",
  AlreadyRegistered: "This wallet is already registered.",
  StatusUnchanged: "The organization already has that status.",
  BatchAlreadyExists: "That batch ID is already registered.",
  SerialAlreadyUsed: "One of these serial numbers is already registered.",
  BatchNotFound: "Batch not found.",
  SerialNotFound: "Serial number not found.",
  BatchRejected:
    "This batch failed inspection and cannot move through the supply chain.",
  BatchNotApproved: "The batch must pass inspection before transfer.",
  InspectionClosed: "Inspections close once a transfer starts.",
  NotCustodian: "Only the current custodian can initiate this transfer.",
  NotRecipient: "Only the designated recipient can accept this transfer.",
  InvalidRecipient:
    "Choose an active organization with the next supply chain role.",
  InvalidTransferSequence:
    "Transfers must follow Manufacturer → Distributor → Retailer.",
  TransferAlreadyPending: "This batch already has a pending transfer.",
  TransferNotPending: "This transfer is no longer pending.",
};
export function errorMessage(error: unknown): string {
  const value = error as {
    code?: unknown;
    revert?: { name?: string };
    message?: string;
    reason?: string;
  } | null;
  if (value?.code === 4001 || value?.code === "ACTION_REJECTED")
    return "Transaction rejected in your wallet. No changes were submitted.";
  if (value?.code === -32002)
    return "A wallet request is already open. Check MetaMask.";
  if (value?.revert?.name && contractMessages[value.revert.name])
    return contractMessages[value.revert.name];
  if (value?.code === "INSUFFICIENT_FUNDS")
    return "This wallet needs test ETH to pay for gas.";
  if (value?.code === "CALL_EXCEPTION")
    return "The contract rejected this action. Refresh the batch and check your role and the current custody stage.";
  return (
    value?.reason || value?.message || "The request failed. Please try again."
  );
}
