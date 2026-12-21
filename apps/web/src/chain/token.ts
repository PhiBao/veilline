import { cusdcAbi, usdcMockAbi } from "@veilline/contracts/abi/Cusdc";
import type { Address, Hex, WalletClient } from "viem";
import { CUSDC_ADDRESS, USDCMOCK_ADDRESS } from "../config.ts";
import { publicClient } from "./clients.ts";
import { userDecrypt } from "./zama.ts";

async function writeToken(args: {
  walletClient: WalletClient;
  account: Address;
  address: Address;
  abi: never;
  functionName: string;
  fnArgs?: readonly unknown[];
}): Promise<Hex> {
  const hash = await args.walletClient.writeContract({
    account: args.account,
    address: args.address,
    abi: args.abi,
    functionName: args.functionName,
    args: args.fnArgs ?? [],
  } as never);
  await publicClient.waitForTransactionReceipt({ hash: hash as Hex });
  return hash as Hex;
}

export async function mintUsdc(
  walletClient: WalletClient,
  account: Address,
  amount: bigint,
): Promise<Hex> {
  return writeToken({
    walletClient,
    account,
    address: USDCMOCK_ADDRESS,
    abi: usdcMockAbi as never,
    functionName: "mint",
    fnArgs: [account, amount],
  });
}

export async function approveWrap(
  walletClient: WalletClient,
  account: Address,
  amount: bigint,
): Promise<Hex> {
  return writeToken({
    walletClient,
    account,
    address: USDCMOCK_ADDRESS,
    abi: usdcMockAbi as never,
    functionName: "approve",
    fnArgs: [CUSDC_ADDRESS, amount],
  });
}

export async function wrapCusdc(
  walletClient: WalletClient,
  account: Address,
  amount: bigint,
): Promise<Hex> {
  return writeToken({
    walletClient,
    account,
    address: CUSDC_ADDRESS,
    abi: cusdcAbi as never,
    functionName: "wrap",
    fnArgs: [account, amount],
  });
}

export async function readUsdcAllowance(owner: Address): Promise<bigint> {
  return publicClient.readContract({
    address: USDCMOCK_ADDRESS,
    abi: usdcMockAbi,
    functionName: "allowance",
    args: [owner, CUSDC_ADDRESS],
  });
}

export async function readCusdcBalanceHandle(account: Address): Promise<Hex> {
  return publicClient.readContract({
    address: CUSDC_ADDRESS,
    abi: cusdcAbi,
    functionName: "confidentialBalanceOf",
    args: [account],
  }) as Promise<Hex>;
}

export async function decryptCusdcBalance(
  walletClient: WalletClient,
  account: Address,
): Promise<bigint> {
  const handle = await readCusdcBalanceHandle(account);
  const dec = await userDecrypt(walletClient, account, [
    { encryptedValue: handle, contractAddress: CUSDC_ADDRESS },
  ]);
  return dec[handle] ?? 0n;
}

export async function setOperator(
  walletClient: WalletClient,
  account: Address,
  spender: Address,
  seconds = 1800,
): Promise<Hex> {
  const until = BigInt(Math.floor(Date.now() / 1000) + seconds);
  return writeToken({
    walletClient,
    account,
    address: CUSDC_ADDRESS,
    abi: cusdcAbi as never,
    functionName: "setOperator",
    fnArgs: [spender, until],
  });
}

export async function readIsOperator(holder: Address, spender: Address): Promise<boolean> {
  return publicClient.readContract({
    address: CUSDC_ADDRESS,
    abi: cusdcAbi,
    functionName: "isOperator",
    args: [holder, spender],
  }) as Promise<boolean>;
}
