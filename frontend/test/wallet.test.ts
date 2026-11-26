import { describe, expect, it, vi } from "vitest";
import type { ContractTransactionResponse } from "ethers";
import {
  assertSession,
  sendTransaction,
  type Session,
  type TransactionState,
} from "../src/wallet";
import { errorMessage } from "../src/domain";

const wallet = "0x0000000000000000000000000000000000000001";
function session(account = wallet, chain = "0x7a69") {
  return {
    address: wallet,
    chainId: 31337,
    injected: {
      request: vi.fn(async ({ method }: { method: string }) =>
        method === "eth_accounts" ? [account] : chain,
      ),
    },
  } as unknown as Session;
}
describe("wallet transactions", () => {
  it("blocks submission after the account or network changes", async () => {
    await expect(
      assertSession(session("0x0000000000000000000000000000000000000002")),
    ).rejects.toThrow("changed");
    const submit = vi.fn();
    await expect(
      sendTransaction(session(wallet, "0x1"), submit, vi.fn()),
    ).rejects.toThrow("changed");
    expect(submit).not.toHaveBeenCalled();
  });
  it("reports signing, pending and confirmed only after a successful receipt", async () => {
    const states: TransactionState[] = [];
    const transaction = {
      hash: "0xtest",
      wait: vi.fn(async () => ({ status: 1, hash: "0xtest" })),
    } as unknown as ContractTransactionResponse;
    await sendTransaction(
      session(),
      async () => transaction,
      (state) => states.push(state),
    );
    expect(states.map((state) => state.phase)).toEqual([
      "signing",
      "pending",
      "confirmed",
    ]);
  });
  it("does not report a reverted receipt as confirmed", async () => {
    const update = vi.fn();
    const transaction = {
      hash: "0xtest",
      wait: async () => ({ status: 0 }),
    } as unknown as ContractTransactionResponse;
    await expect(
      sendTransaction(session(), async () => transaction, update),
    ).rejects.toThrow("not confirmed");
    expect(update.mock.calls.map(([state]) => state.phase)).toEqual([
      "signing",
      "pending",
    ]);
  });
  it("handles successful repricing but rejects cancelled replacements", async () => {
    const transaction = (cancelled: boolean) =>
      ({
        hash: "0xold",
        wait: async () => {
          throw {
            code: "TRANSACTION_REPLACED",
            cancelled,
            receipt: { status: 1, hash: "0xnew" },
          };
        },
      }) as unknown as ContractTransactionResponse;
    const update = vi.fn();
    await sendTransaction(session(), async () => transaction(false), update);
    expect(update).toHaveBeenLastCalledWith({
      phase: "confirmed",
      message: "Transaction confirmed.",
      hash: "0xnew",
    });
    await expect(
      sendTransaction(session(), async () => transaction(true), vi.fn()),
    ).rejects.toBeDefined();
  });
  it("provides readable feedback for wallet rejection and contract permissions", () => {
    expect(errorMessage({ code: 4001 })).toContain("rejected");
    expect(errorMessage({ code: "ACTION_REJECTED" })).toContain("rejected");
    expect(errorMessage({ revert: { name: "NotAuthorized" } })).toContain(
      "not authorized",
    );
  });
});
