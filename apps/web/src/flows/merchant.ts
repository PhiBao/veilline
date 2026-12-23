import type { Address, Hex, WalletClient } from "viem";
import { publicClient } from "../chain/clients.ts";
import { readAccount, readInvoice, writePool } from "../chain/contracts.ts";
import type { FlowApi, StepDef } from "../hooks/useAction.ts";
import type { BoundZama } from "../hooks/useZama.ts";

export const MERCHANT_STEPS: StepDef[] = [
  { id: "sign", label: "Confirm checkout in wallet" },
  { id: "mine", label: "Evaluating your encrypted credit line" },
  { id: "decryptBit", label: "Decrypting eligibility bit (KMS)" },
  { id: "finalize", label: "Settling merchant payment" },
];

export const ELIGIBILITY_STEPS: StepDef[] = [
  { id: "sign", label: "Request verdict in wallet" },
  { id: "mine", label: "Evaluating on ciphertext" },
  { id: "decryptBit", label: "Decrypting verdict bit (KMS)" },
  { id: "finalize", label: "Recording verdict on your passport" },
];

const ZERO32 = `0x${"0".repeat(64)}` as Hex;

/** Pay a merchant invoice from the encrypted credit line; settle with the one public KMS bit. */
export async function payInvoiceFlow(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  zama: BoundZama;
  invoiceId: bigint;
}): Promise<{ paid: boolean; hash: Hex; finalizeHash: Hex }> {
  const { api, walletClient, address, zama, invoiceId } = args;

  api.setStep("sign", { status: "running" });
  const hash = await writePool({
    walletClient,
    account: address,
    functionName: "payInvoice",
    args: [invoiceId],
  });
  api.setStep("sign", { status: "done", txHash: hash });

  api.setStep("mine", { status: "running" });
  await publicClient.waitForTransactionReceipt({ hash });
  api.setStep("mine", { status: "done", txHash: hash });

  const invoice = await readInvoice(invoiceId);
  if (invoice.status !== 3 || invoice.bitHandle === ZERO32) {
    throw new Error("Merchant check is not pending onchain yet — retry in a moment.");
  }

  api.setStep("decryptBit", { status: "running" });
  const pub = await zama.publicDecrypt([invoice.bitHandle]);
  api.setStep("decryptBit", { status: "done" });

  api.setStep("finalize", { status: "running" });
  const finalizeHash = await writePool({
    walletClient,
    account: address,
    functionName: "finalizeMerchantPayment",
    args: [invoiceId, pub.abiEncodedClearValues, pub.decryptionProof],
  });
  await publicClient.waitForTransactionReceipt({ hash: finalizeHash });
  api.setStep("finalize", { status: "done", txHash: finalizeHash });

  const settled = await readInvoice(invoiceId);
  return { paid: settled.status === 1, hash, finalizeHash };
}

/** Borrower-initiated passport verdict: score >= minScore AND limit >= minLimit, on ciphertext. */
export async function requestEligibilityFlow(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  zama: BoundZama;
  minScore: number;
  minLimit: bigint;
}): Promise<{ passed: boolean; hash: Hex; finalizeHash: Hex }> {
  const { api, walletClient, address, zama, minScore, minLimit } = args;

  api.setStep("sign", { status: "running" });
  const hash = await writePool({
    walletClient,
    account: address,
    functionName: "requestEligibility",
    args: [minScore, minLimit],
  });
  api.setStep("sign", { status: "done", txHash: hash });

  api.setStep("mine", { status: "running" });
  await publicClient.waitForTransactionReceipt({ hash });
  api.setStep("mine", { status: "done", txHash: hash });

  const pending = await readAccount(address);
  if (!pending.eligibilityPending || pending.pendingEligibilityBit === ZERO32) {
    throw new Error("No pending eligibility check onchain yet — retry in a moment.");
  }

  api.setStep("decryptBit", { status: "running" });
  const pub = await zama.publicDecrypt([pending.pendingEligibilityBit]);
  api.setStep("decryptBit", { status: "done" });

  api.setStep("finalize", { status: "running" });
  const finalizeHash = await writePool({
    walletClient,
    account: address,
    functionName: "finalizeEligibility",
    args: [address, pub.abiEncodedClearValues, pub.decryptionProof],
  });
  await publicClient.waitForTransactionReceipt({ hash: finalizeHash });
  api.setStep("finalize", { status: "done", txHash: finalizeHash });

  const settled = await readAccount(address);
  return { passed: settled.lastEligibilityPassed, hash, finalizeHash };
}
