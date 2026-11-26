import { useCallback, useEffect, useRef, useState } from "react";
import {
  BrowserProvider,
  Contract,
  type Eip1193Provider,
  type ContractTransactionResponse,
} from "ethers";
import abis from "./contracts.json";
import {
  errorMessage,
  sameAddress,
  type Config,
  type Identity,
} from "./domain";

export interface WalletProvider extends Eip1193Provider {
  on(event: string, listener: (...args: unknown[]) => void): void;
  removeListener(event: string, listener: (...args: unknown[]) => void): void;
}
declare global {
  interface Window {
    ethereum?: WalletProvider;
  }
}
export interface Session extends Identity {
  registry: Contract;
  traceability: Contract;
  injected: WalletProvider;
  chainId: number;
}

export async function assertSession(session: Session) {
  const [accounts, chainId] = await Promise.all([
    session.injected.request({ method: "eth_accounts" }) as Promise<string[]>,
    session.injected.request({ method: "eth_chainId" }) as Promise<string>,
  ]);
  if (
    Number(chainId) !== session.chainId ||
    !accounts[0] ||
    !sameAddress(accounts[0], session.address)
  ) {
    throw new Error(
      "The wallet account or network changed. Reconnect before submitting.",
    );
  }
}

export function useWallet(config: Config | null) {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const generation = useRef(0);
  const providerRef = useRef<BrowserProvider | null>(null);
  const connect = useCallback(
    async (requestAccess = true) => {
      const current = ++generation.current;
      setSession(null);
      setError("");
      setConnecting(true);
      providerRef.current?.destroy();
      providerRef.current = null;
      try {
        if (!config) return;
        const injected = window.ethereum;
        if (!injected)
          throw new Error(
            "Install MetaMask in your browser to connect your organization wallet.",
          );
        const accounts = (await injected.request({
          method: requestAccess ? "eth_requestAccounts" : "eth_accounts",
        })) as string[];
        if (current !== generation.current || !accounts.length) return;
        const chainId = Number(
          await injected.request({ method: "eth_chainId" }),
        );
        if (chainId !== config.chainId)
          throw new Error(
            "Select " +
              config.chainName +
              " (chain " +
              config.chainId +
              ") in MetaMask, then reconnect.",
          );
        const provider = new BrowserProvider(injected);
        if (current !== generation.current) {
          provider.destroy();
          return;
        }
        providerRef.current = provider;
        const [registryCode, traceabilityCode] = await Promise.all([
          provider.getCode(config.registryAddress),
          provider.getCode(config.traceabilityAddress),
        ]);
        if (registryCode === "0x" || traceabilityCode === "0x")
          throw new Error(
            "No contracts found at the configured addresses. Deploy them and update frontend/.env.",
          );
        const signer = await provider.getSigner(accounts[0]);
        const registry = new Contract(
          config.registryAddress,
          abis.ParticipantRegistry,
          signer,
        );
        const traceability = new Contract(
          config.traceabilityAddress,
          abis.ProductTraceability,
          signer,
        );
        const [owner, organization, registryAddress] = await Promise.all([
          registry.owner(),
          registry.getOrganization(accounts[0]),
          traceability.registry(),
        ]);
        if (!sameAddress(registryAddress, config.registryAddress))
          throw new Error(
            "The traceability contract belongs to a different registry. Check your deployment addresses.",
          );
        if (current === generation.current)
          setSession({
            address: accounts[0],
            role: Number(organization.role),
            active: organization.active,
            name: organization.name,
            isAdmin: sameAddress(owner, accounts[0]),
            registry,
            traceability,
            injected,
            chainId,
          });
      } catch (cause) {
        if (current === generation.current) setError(errorMessage(cause));
      } finally {
        if (current === generation.current) setConnecting(false);
      }
    },
    [config],
  );

  useEffect(() => {
    if (!window.ethereum || !config) return;
    const injected = window.ethereum;
    const changed = () => {
      void connect(false);
    };
    const disconnected = () => {
      ++generation.current;
      setSession(null);
      setConnecting(false);
      setError("Wallet disconnected. Reconnect to continue.");
    };
    injected.on("accountsChanged", changed);
    injected.on("chainChanged", changed);
    injected.on("disconnect", disconnected);
    void connect(false);
    return () => {
      ++generation.current;
      injected.removeListener("accountsChanged", changed);
      injected.removeListener("chainChanged", changed);
      injected.removeListener("disconnect", disconnected);
      providerRef.current?.destroy();
      providerRef.current = null;
    };
  }, [config, connect]);
  return { session, error, connecting, connect };
}

export interface TransactionState {
  phase: "idle" | "signing" | "pending" | "confirmed" | "error";
  message: string;
  hash?: string;
}
export async function sendTransaction(
  session: Session,
  submit: () => Promise<ContractTransactionResponse>,
  update: (state: TransactionState) => void,
) {
  await assertSession(session);
  update({
    phase: "signing",
    message: "Confirm this transaction in MetaMask.",
  });
  const transaction = await submit();
  update({
    phase: "pending",
    message: "Transaction submitted. Waiting for confirmation…",
    hash: transaction.hash,
  });
  let receipt;
  try {
    receipt = await transaction.wait();
  } catch (error) {
    const replacement = error as {
      code?: string;
      cancelled?: boolean;
      receipt?: { status: number; hash: string };
    };
    if (
      replacement.code !== "TRANSACTION_REPLACED" ||
      replacement.cancelled ||
      replacement.receipt?.status !== 1
    )
      throw error;
    receipt = replacement.receipt;
  }
  if (!receipt || receipt.status !== 1)
    throw new Error("The transaction was not confirmed successfully.");
  update({
    phase: "confirmed",
    message: "Transaction confirmed.",
    hash: receipt.hash,
  });
}
