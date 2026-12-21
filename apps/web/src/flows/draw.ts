import type { Address, Hex, WalletClient } from "viem";
import { publicClient } from "../chain/clients.ts";
import { readAccount, writePool } from "../chain/contracts.ts";
import { POOL_ADDRESS } from "../config.ts";
import type { FlowApi, StepDef } from "../hooks/useAction.ts";
import type { BoundZama } from "../hooks/useZama.ts";

export const DRAW_STEPS: StepDef[] = [
  { id: "encrypt", label: "Encrypting amount" },
  { id: "sign", label: "Confirm in wallet" },
  { id: "mine", label: "Confirming on chain" },
  { id: "decrypt", label: "Decrypting your line" },
];

export async function drawFlow(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  zama: BoundZama;
  amount: bigint;
  termSeconds: number;
}): Promise<{ hash: Hex; debt: bigint; principal: bigint }> {
  const { api, walletClient, address, zama, amount, termSeconds } = args;
  api.setStep("encrypt", { status: "running" });
  const enc = await zama.encryptAmount(amount, POOL_ADDRESS);
  api.setStep("encrypt", { status: "done" });

  api.setStep("sign", { status: "running" });
  const hash = await writePool({
    walletClient,
    account: address,
    functionName: "draw",
    args: [enc.handle, enc.inputProof, BigInt(termSeconds)],
  });
  api.setStep("sign", { status: "done", txHash: hash });

  api.setStep("mine", { status: "running" });
  await publicClient.waitForTransactionReceipt({ hash });
  api.setStep("mine", { status: "done", txHash: hash });

  api.setStep("decrypt", { status: "running" });
  const view = await readAccount(address);
  const dec = await zama.userDecrypt([
    { encryptedValue: view.debt, contractAddress: POOL_ADDRESS },
    { encryptedValue: view.principal, contractAddress: POOL_ADDRESS },
  ]);
  api.setStep("decrypt", { status: "done" });
  return { hash, debt: dec[view.debt] ?? 0n, principal: dec[view.principal] ?? 0n };
}
