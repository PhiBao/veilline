import type { Address, Hex, WalletClient } from "viem";
import { publicClient } from "../chain/clients.ts";
import { type AccountView, readAccount, writePool } from "../chain/contracts.ts";
import { CREDIT } from "../config.ts";
import type { FlowApi, StepDef } from "../hooks/useAction.ts";
import type { BoundZama } from "../hooks/useZama.ts";

export const DEFAULT_STEPS: StepDef[] = [
  { id: "sign", label: "Confirm in wallet" },
  { id: "mine", label: "Requesting check" },
  { id: "decryptBit", label: "KMS decrypting one bit" },
  { id: "finalize", label: "Finalizing" },
];

export const FINISH_DEFAULT_STEPS: StepDef[] = [
  { id: "decryptBit", label: "KMS decrypting one bit" },
  { id: "finalize", label: "Finalizing" },
];

export interface DefaultEligibility {
  eligible: boolean;
  reason: string;
}

/** Pure eligibility check mirroring VeillinePool.requestDefault guards. */
export function validateDefaultEligible(
  view: AccountView | null,
  nowSec: number,
): DefaultEligibility {
  if (!view?.opened) return { eligible: false, reason: "No credit file." };
  if (!view.loanActive) return { eligible: false, reason: "No active loan." };
  if (view.repayPending || view.defaultPending)
    return { eligible: false, reason: "Finish the pending check first." };
  if (nowSec <= Number(view.dueDate) + CREDIT.GRACE) {
    return { eligible: false, reason: "Too early — the grace window has not passed." };
  }
  return { eligible: true, reason: "Past due and checkable." };
}

async function decryptAndFinalizeDefault(args: {
  api: FlowApi;
  walletClient: WalletClient;
  borrower: Address;
  zama: BoundZama;
}): Promise<{ defaulted: boolean; finalizeHash: Hex }> {
  const { api, walletClient, borrower, zama } = args;
  api.setStep("decryptBit", { status: "running" });
  const pending = await readAccount(borrower);
  if (!pending.defaultPending || pending.pendingDefaultBit === `0x${"0".repeat(64)}`) {
    throw new Error("No pending default check to finish.");
  }
  const bitHandle = pending.pendingDefaultBit;
  const pub = await zama.publicDecrypt([bitHandle]);
  api.setStep("decryptBit", { status: "done" });

  api.setStep("finalize", { status: "running" });
  const finalizeHash = await writePool({
    walletClient,
    account: borrower,
    functionName: "finalizeDefault",
    args: [borrower, pub.abiEncodedClearValues, pub.decryptionProof],
  });
  await publicClient.waitForTransactionReceipt({ hash: finalizeHash });
  api.setStep("finalize", { status: "done", txHash: finalizeHash });
  return { defaulted: (pub.clearValues[bitHandle] ?? 0n) === 1n, finalizeHash };
}

export async function defaultFlow(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  borrower: Address;
  zama: BoundZama;
}): Promise<{ defaulted: boolean; requestHash: Hex }> {
  const { api, walletClient, address, borrower, zama } = args;
  api.setStep("sign", { status: "running" });
  const requestHash = await writePool({
    walletClient,
    account: address,
    functionName: "requestDefault",
    args: [borrower],
  });
  api.setStep("sign", { status: "done", txHash: requestHash });

  api.setStep("mine", { status: "running" });
  await publicClient.waitForTransactionReceipt({ hash: requestHash });
  api.setStep("mine", { status: "done", txHash: requestHash });

  const fin = await decryptAndFinalizeDefault({ api, walletClient, borrower, zama });
  return { defaulted: fin.defaulted, requestHash };
}

export async function finishDefaultFlow(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  borrower: Address;
  zama: BoundZama;
}): Promise<{ defaulted: boolean }> {
  const fin = await decryptAndFinalizeDefault({
    api: args.api,
    walletClient: args.walletClient,
    borrower: args.borrower,
    zama: args.zama,
  });
  return { defaulted: fin.defaulted };
}
