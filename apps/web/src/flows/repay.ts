import type { Address, Hex, WalletClient } from "viem";
import { publicClient } from "../chain/clients.ts";
import { readAccount, writePool } from "../chain/contracts.ts";
import { readIsOperator, setOperator } from "../chain/token.ts";
import { POOL_ADDRESS } from "../config.ts";
import type { FlowApi, StepDef } from "../hooks/useAction.ts";
import type { BoundZama } from "../hooks/useZama.ts";

export const REPAY_STEPS: StepDef[] = [
  { id: "approve", label: "Approving pool (expires in 30 min)" },
  { id: "encrypt", label: "Encrypting amount" },
  { id: "sign", label: "Confirm in wallet" },
  { id: "mine", label: "Confirming repayment" },
  { id: "decryptBit", label: "Decrypting closure bit (KMS)" },
  { id: "finalize", label: "Finalizing" },
  { id: "decrypt", label: "Decrypting your line" },
];

export const FINISH_REPAY_STEPS: StepDef[] = [
  { id: "decryptBit", label: "Decrypting closure bit (KMS)" },
  { id: "finalize", label: "Finalizing" },
  { id: "decrypt", label: "Decrypting your line" },
];

async function decryptAndFinalize(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  zama: BoundZama;
}): Promise<{ closed: boolean; debtAfter: bigint; finalizeHash: Hex }> {
  const { api, walletClient, address, zama } = args;
  api.setStep("decryptBit", { status: "running" });
  const pending = await readAccount(address);
  if (!pending.repayPending || pending.pendingClosedBit === "0x" + "0".repeat(64)) {
    throw new Error("No pending repayment check to finish.");
  }
  const bitHandle = pending.pendingClosedBit;
  const pub = await zama.publicDecrypt([bitHandle]);
  api.setStep("decryptBit", { status: "done" });

  api.setStep("finalize", { status: "running" });
  const finalizeHash = await writePool({
    walletClient,
    account: address,
    functionName: "finalizeRepay",
    args: [address, pub.abiEncodedClearValues, pub.decryptionProof],
  });
  await publicClient.waitForTransactionReceipt({ hash: finalizeHash });
  api.setStep("finalize", { status: "done", txHash: finalizeHash });

  api.setStep("decrypt", { status: "running" });
  const view = await readAccount(address);
  const dec = await zama.userDecrypt([
    { encryptedValue: view.debt, contractAddress: POOL_ADDRESS },
  ]);
  api.setStep("decrypt", { status: "done" });
  return {
    closed: (pub.clearValues[bitHandle] ?? 0n) === 1n,
    debtAfter: dec[view.debt] ?? 0n,
    finalizeHash,
  };
}

export async function repayFlow(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  zama: BoundZama;
  amount: bigint;
}): Promise<{ hash: Hex; closed: boolean; debtAfter: bigint }> {
  const { api, walletClient, address, zama, amount } = args;

  api.setStep("approve", { status: "running" });
  const approved = await readIsOperator(address, POOL_ADDRESS);
  if (!approved) {
    const approveHash = await setOperator(walletClient, address, POOL_ADDRESS, 1800);
    api.setStep("approve", { status: "done", txHash: approveHash });
  } else {
    api.setStep("approve", { status: "done", detail: "already approved" });
  }

  api.setStep("encrypt", { status: "running" });
  const enc = await zama.encryptAmount(amount, POOL_ADDRESS);
  api.setStep("encrypt", { status: "done" });

  api.setStep("sign", { status: "running" });
  const hash = await writePool({
    walletClient,
    account: address,
    functionName: "repay",
    args: [enc.handle, enc.inputProof],
  });
  api.setStep("sign", { status: "done", txHash: hash });

  api.setStep("mine", { status: "running" });
  await publicClient.waitForTransactionReceipt({ hash });
  api.setStep("mine", { status: "done", txHash: hash });

  const fin = await decryptAndFinalize({ api, walletClient, address, zama });
  return { hash, closed: fin.closed, debtAfter: fin.debtAfter };
}

export async function finishRepayFlow(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  zama: BoundZama;
}): Promise<{ closed: boolean; debtAfter: bigint }> {
  const fin = await decryptAndFinalize(args);
  return { closed: fin.closed, debtAfter: fin.debtAfter };
}
