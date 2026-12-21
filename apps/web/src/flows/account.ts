import type { Address, Hex, WalletClient } from "viem";
import { publicClient } from "../chain/clients.ts";
import { readAccount, writePool } from "../chain/contracts.ts";
import { POOL_ADDRESS } from "../config.ts";
import type { FlowApi, StepDef } from "../hooks/useAction.ts";
import type { BoundZama } from "../hooks/useZama.ts";

export const OPEN_STEPS: StepDef[] = [
  { id: "sign", label: "Confirm in wallet" },
  { id: "mine", label: "Confirming on chain" },
  { id: "decrypt", label: "Decrypting your line" },
];

export async function openAccountFlow(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  zama: BoundZama;
}): Promise<{ hash: Hex }> {
  const { api, walletClient, address, zama } = args;
  api.setStep("sign", { status: "running" });
  const hash = await writePool({
    walletClient,
    account: address,
    functionName: "openAccount",
    args: [],
  });
  api.setStep("sign", { status: "done", txHash: hash });
  api.setStep("mine", { status: "running" });
  await publicClient.waitForTransactionReceipt({ hash });
  api.setStep("mine", { status: "done", txHash: hash });
  api.setStep("decrypt", { status: "running" });
  const view = await readAccount(address);
  await zama.userDecrypt([
    { encryptedValue: view.score, contractAddress: POOL_ADDRESS },
    { encryptedValue: view.creditLimit, contractAddress: POOL_ADDRESS },
  ]);
  api.setStep("decrypt", { status: "done" });
  return { hash };
}
