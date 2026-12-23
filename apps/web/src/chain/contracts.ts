import { veillinePoolV2Abi } from "@veilline/contracts/abi/VeillinePoolV2";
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
  merchantPending: boolean;
  eligibilityPending: boolean;
  nextDrawAt: bigint;
  pendingInvoiceId: bigint;
  lastEligibilityPassed: boolean;
  lastEligibilityAt: bigint;
  eligibilityChecks: number;
  pendingMerchantBit: Hex;
  pendingEligibilityBit: Hex;
}

export interface InvoiceView {
  merchant: Address;
  borrower: Address;
  amount: bigint;
  requiredScore: number;
  /** 0 Open · 1 Paid · 2 Failed · 3 Processing */
  status: number;
  bitHandle: Hex;
  createdAt: bigint;
  settledAt: bigint;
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
    abi: veillinePoolV2Abi,
    functionName: "getAccount",
    args: [address],
  }) as Promise<AccountView>;
}

export async function readPoolCounters(): Promise<PoolCounters> {
  return publicClient.readContract({
    address: POOL_ADDRESS,
    abi: veillinePoolV2Abi,
    functionName: "getPoolCounters",
  }) as Promise<PoolCounters>;
}

export async function readRecentActivity(): Promise<Activity[]> {
  return publicClient.readContract({
    address: POOL_ADDRESS,
    abi: veillinePoolV2Abi,
    functionName: "getRecentActivity",
  }) as Promise<Activity[]>;
}

export async function readInvoice(invoiceId: bigint): Promise<InvoiceView> {
  return publicClient.readContract({
    address: POOL_ADDRESS,
    abi: veillinePoolV2Abi,
    functionName: "getInvoice",
    args: [invoiceId],
  }) as Promise<InvoiceView>;
}

export async function readInvoiceCount(): Promise<bigint> {
  return publicClient.readContract({
    address: POOL_ADDRESS,
    abi: veillinePoolV2Abi,
    functionName: "getInvoiceCount",
  }) as Promise<bigint>;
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
    abi: veillinePoolV2Abi,
    functionName,
    args,
  } as never);
  return hash as Hex;
}
