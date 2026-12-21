import { veillinePoolAbi } from "@veilline/contracts/abi/VeillinePool";
import type { Address, Hex, WalletClient } from "viem";
import { POOL_ADDRESS } from "../config.ts";
import { publicClient } from "./clients.ts";

export interface AccountView {
  opened: boolean;
  repaidCount: number;
  defaultCount: number;
  loanActive: boolean;
  repayPending: boolean;
  defaultPending: boolean;
  dueDate: bigint;
  drawTime: bigint;
  repaySubmittedAt: bigint;
  score: Hex;
  creditLimit: Hex;
  deposit: Hex;
  debt: Hex;
  principal: Hex;
  lastWithdrawn: Hex;
  pendingClosedBit: Hex;
  pendingDefaultBit: Hex;
}

export interface PoolCounters {
  totalLoans: bigint;
  totalRepaid: bigint;
  totalDefaults: bigint;
  totalDeposits: bigint;
  totalWithdrawals: bigint;
}

export interface Activity {
  account: Address;
  kind: number;
  timestamp: bigint;
}

export async function readAccount(address: Address): Promise<AccountView> {
  return publicClient.readContract({
    address: POOL_ADDRESS,
    abi: veillinePoolAbi,
    functionName: "getAccount",
    args: [address],
  }) as Promise<AccountView>;
}

export async function readPoolCounters(): Promise<PoolCounters> {
  return publicClient.readContract({
    address: POOL_ADDRESS,
    abi: veillinePoolAbi,
    functionName: "getPoolCounters",
  }) as Promise<PoolCounters>;
}

export async function readRecentActivity(): Promise<Activity[]> {
  return publicClient.readContract({
    address: POOL_ADDRESS,
    abi: veillinePoolAbi,
    functionName: "getRecentActivity",
  }) as Promise<Activity[]>;
}

export async function waitForTx(walletClient: WalletClient, hash: Hex) {
  void walletClient;
  return publicClient.waitForTransactionReceipt({ hash });
}

export interface PoolWriteArgs {
  walletClient: WalletClient;
  account: Address;
  functionName: string;
  args?: readonly unknown[];
}

export async function writePool({
  walletClient,
  account,
  functionName,
  args = [],
}: PoolWriteArgs): Promise<Hex> {
  const hash = await walletClient.writeContract({
    account,
    address: POOL_ADDRESS,
    abi: veillinePoolAbi,
    functionName,
    args,
  } as never);
  return hash as Hex;
}
