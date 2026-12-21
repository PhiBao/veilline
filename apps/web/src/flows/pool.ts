import type { Address, Hex, WalletClient } from "viem";
import { publicClient } from "../chain/clients.ts";
import { readAccount, writePool } from "../chain/contracts.ts";
import { readIsOperator, setOperator } from "../chain/token.ts";
import { POOL_ADDRESS } from "../config.ts";
import type { FlowApi, StepDef } from "../hooks/useAction.ts";
import type { BoundZama } from "../hooks/useZama.ts";

export const DEPOSIT_STEPS: StepDef[] = [
  { id: "approve", label: "Approving pool (expires in 30 min)" },
  { id: "encrypt", label: "Encrypting amount" },
  { id: "sign", label: "Confirm in wallet" },
  { id: "mine", label: "Confirming on chain" },
  { id: "decrypt", label: "Decrypting your deposit" },
];

export const WITHDRAW_STEPS: StepDef[] = [
  { id: "encrypt", label: "Encrypting amount" },
  { id: "sign", label: "Confirm in wallet" },
  { id: "mine", label: "Confirming on chain" },
  { id: "decrypt", label: "Decrypting received amount" },
];

async function ensureOperator(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
}): Promise<void> {
  const { api, walletClient, address } = args;
  api.setStep("approve", { status: "running" });
  const approved = await readIsOperator(address, POOL_ADDRESS);
  if (!approved) {
    const hash = await setOperator(walletClient, address, POOL_ADDRESS, 1800);
    api.setStep("approve", { status: "done", txHash: hash });
  } else {
    api.setStep("approve", { status: "done", detail: "already approved" });
  }
}

export async function depositFlow(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  zama: BoundZama;
  amount: bigint;
}): Promise<{ hash: Hex; before: bigint; after: bigint }> {
  const { api, walletClient, address, zama, amount } = args;
  await ensureOperator({ api, walletClient, address });

  api.setStep("encrypt", { status: "running" });
  const beforeView = await readAccount(address);
  const beforeDec = await zama.userDecrypt([
    { encryptedValue: beforeView.deposit, contractAddress: POOL_ADDRESS },
  ]);
  const before = beforeDec[beforeView.deposit] ?? 0n;
  const enc = await zama.encryptAmount(amount, POOL_ADDRESS);
  api.setStep("encrypt", { status: "done" });

  api.setStep("sign", { status: "running" });
  const hash = await writePool({
    walletClient,
    account: address,
    functionName: "deposit",
    args: [enc.handle, enc.inputProof],
  });
  api.setStep("sign", { status: "done", txHash: hash });

  api.setStep("mine", { status: "running" });
  await publicClient.waitForTransactionReceipt({ hash });
  api.setStep("mine", { status: "done", txHash: hash });

  api.setStep("decrypt", { status: "running" });
  const afterView = await readAccount(address);
  const afterDec = await zama.userDecrypt([
    { encryptedValue: afterView.deposit, contractAddress: POOL_ADDRESS },
  ]);
  api.setStep("decrypt", { status: "done" });
  return { hash, before, after: afterDec[afterView.deposit] ?? 0n };
}

export async function withdrawFlow(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  zama: BoundZama;
  amount: bigint;
}): Promise<{ hash: Hex; received: bigint; depositAfter: bigint }> {
  const { api, walletClient, address, zama, amount } = args;
  api.setStep("encrypt", { status: "running" });
  const enc = await zama.encryptAmount(amount, POOL_ADDRESS);
  api.setStep("encrypt", { status: "done" });

  api.setStep("sign", { status: "running" });
  const hash = await writePool({
    walletClient,
    account: address,
    functionName: "withdraw",
    args: [enc.handle, enc.inputProof],
  });
  api.setStep("sign", { status: "done", txHash: hash });

  api.setStep("mine", { status: "running" });
  await publicClient.waitForTransactionReceipt({ hash });
  api.setStep("mine", { status: "done", txHash: hash });

  api.setStep("decrypt", { status: "running" });
  const view = await readAccount(address);
  const dec = await zama.userDecrypt([
    { encryptedValue: view.lastWithdrawn, contractAddress: POOL_ADDRESS },
    { encryptedValue: view.deposit, contractAddress: POOL_ADDRESS },
  ]);
  api.setStep("decrypt", { status: "done" });
  return {
    hash,
    received: dec[view.lastWithdrawn] ?? 0n,
    depositAfter: dec[view.deposit] ?? 0n,
  };
}
