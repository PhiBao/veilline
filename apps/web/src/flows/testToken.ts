import type { Address, WalletClient } from "viem";
import {
  approveWrap,
  decryptCusdcBalance,
  mintUsdc,
  readUsdcAllowance,
  wrapCusdc,
} from "../chain/token.ts";
import type { FlowApi, StepDef } from "../hooks/useAction.ts";

export const TEST_TOKEN_STEPS: StepDef[] = [
  { id: "mint", label: "Minting USDCMock" },
  { id: "approve", label: "Approving wrap" },
  { id: "wrap", label: "Wrapping to cUSDC" },
  { id: "decrypt", label: "Decrypting cUSDC balance" },
];

/** Pure: approval tx is needed only when allowance does not cover the amount. */
export function needsApproval(allowance: bigint, amount: bigint): boolean {
  return allowance < amount;
}

export async function testTokenFlow(args: {
  api: FlowApi;
  walletClient: WalletClient;
  address: Address;
  amount: bigint;
}): Promise<{ balance: bigint }> {
  const { api, walletClient, address, amount } = args;

  api.setStep("mint", { status: "running" });
  const mintHash = await mintUsdc(walletClient, address, amount);
  api.setStep("mint", { status: "done", txHash: mintHash });

  api.setStep("approve", { status: "running" });
  const allowance = await readUsdcAllowance(address);
  if (needsApproval(allowance, amount)) {
    const approveHash = await approveWrap(walletClient, address, amount);
    api.setStep("approve", { status: "done", txHash: approveHash });
  } else {
    api.setStep("approve", { status: "done", detail: "already approved" });
  }

  api.setStep("wrap", { status: "running" });
  const wrapHash = await wrapCusdc(walletClient, address, amount);
  api.setStep("wrap", { status: "done", txHash: wrapHash });

  api.setStep("decrypt", { status: "running" });
  const balance = await decryptCusdcBalance(walletClient, address);
  api.setStep("decrypt", { status: "done" });
  return { balance };
}
