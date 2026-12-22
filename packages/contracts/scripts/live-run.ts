// Founder bootstrap live run on the real VeillinePool (BSC testnet).
// Team-generated burner accounts (testnet, valueless) — NOT external users.
// Run: pnpm --filter @veilline/contracts live-run
// Loads deployer key from repo-root .env. Never prints key material.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ZamaSDK } from "@zama-fhe/sdk";
import { bscTestnet } from "@zama-fhe/sdk/chains";
import { node } from "@zama-fhe/sdk/node";
import { createConfig } from "@zama-fhe/sdk/viem";
import {
  type Address,
  createPublicClient,
  createWalletClient,
  defineChain,
  type Hex,
  http,
  parseEther,
  parseGwei,
  type WalletClient,
} from "viem";
import { generatePrivateKey, type PrivateKeyAccount, privateKeyToAccount } from "viem/accounts";
import { addresses } from "../abi/addresses.ts";
import { cusdcAbi, usdcMockAbi } from "../abi/Cusdc.ts";
import { veillinePoolAbi } from "../abi/VeillinePool.ts";

const POOL = addresses.veillinePool as Hex;
const CUSDC = addresses.cusdcMock as Hex;
const USDCMOCK = addresses.usdcMock as Hex;
const ZERO32 = `0x${"0".repeat(64)}` as Hex;

function loadEnv(): Record<string, string> {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const p of [
    join(here, "../../../.env"),
    join(here, "../../.env"),
    join(process.cwd(), ".env"),
  ]) {
    if (!existsSync(p)) continue;
    const out: Record<string, string> = {};
    for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith("#") || !t.includes("=")) continue;
      const i = t.indexOf("=");
      out[t.slice(0, i).trim()] = t
        .slice(i + 1)
        .trim()
        .replace(/^"|"$/g, "");
    }
    return out;
  }
  return {};
}

const env = loadEnv();
const pkRaw = env.BSC_TESTNET_PRIVATE_KEY || env.PRIVATE_KEY;
if (!pkRaw) throw new Error("no deployer key in repo-root .env");
const deployer = privateKeyToAccount((pkRaw.startsWith("0x") ? pkRaw : `0x${pkRaw}`) as Hex);
const rpc = env.BSC_TESTNET_RPC_URL || "https://bsc-testnet-rpc.publicnode.com";
const chain = defineChain({
  id: 97,
  name: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: { default: { http: [rpc] } },
  testnet: true,
});
const publicClient = createPublicClient({ chain, transport: http(rpc) });
const walletFor = (acct: PrivateKeyAccount): WalletClient =>
  createWalletClient({ account: acct, chain, transport: http(rpc) }) as WalletClient;

const sdkCache = new Map<string, InstanceType<typeof ZamaSDK>>();
function sdkFor(acct: PrivateKeyAccount): InstanceType<typeof ZamaSDK> {
  const key = acct.address.toLowerCase();
  const hit = sdkCache.get(key);
  if (hit) return hit;
  const sdk = new ZamaSDK(
    createConfig({
      chains: [bscTestnet],
      publicClient: publicClient as never,
      walletClient: walletFor(acct) as never,
      relayers: { [bscTestnet.id]: node() },
    }),
  );
  sdkCache.set(key, sdk);
  return sdk;
}

const txs: Record<string, string> = {};
async function wait(tx: Hex): Promise<void> {
  // BSC testnet baseFee is currently 0; viem legacy estimates can yield gasPrice 0 (never mined).
  // All writes below set gasPrice explicitly (0.1 gwei). Receipt waits are generous for coprocessor latency.
  const r = await publicClient.waitForTransactionReceipt({
    hash: tx,
    timeout: 300_000,
    pollingInterval: 2000,
  });
  if (r.status !== "success") throw new Error(`tx reverted: ${tx}`);
}
async function write(args: {
  label: string;
  wc: WalletClient;
  acct: PrivateKeyAccount;
  address: Hex;
  abi: never;
  functionName: string;
  fnArgs?: readonly unknown[];
}): Promise<Hex> {
  const hash = (await args.wc.writeContract({
    account: args.acct,
    address: args.address,
    abi: args.abi,
    functionName: args.functionName,
    args: args.fnArgs ?? [],
    gasPrice: parseGwei("0.1"),
  } as never)) as Hex;
  await wait(hash);
  txs[args.label] = hash;
  console.log(`  ${args.label}: ${hash}`);
  return hash;
}
async function encryptFor(acct: PrivateKeyAccount, value: bigint, contract: Hex) {
  const sdk = sdkFor(acct);
  const res = await sdk.encrypt({
    values: [{ value, type: "euint64" }],
    contractAddress: contract,
    userAddress: acct.address,
  });
  return { handle: res.encryptedValues[0] as Hex, proof: res.inputProof as Hex };
}
async function decryptFor(
  acct: PrivateKeyAccount,
  pairs: { h: Hex; c: Hex }[],
): Promise<Record<string, bigint>> {
  const sdk = sdkFor(acct);
  await sdk.permits.grantPermit([...new Set(pairs.map((p) => p.c))]);
  const nonZero = pairs.filter((p) => p.h !== ZERO32);
  const out: Record<string, bigint> = {};
  for (const p of pairs) if (p.h === ZERO32) out[p.h] = 0n;
  if (nonZero.length) {
    const dec = (await sdk.decryption.decryptValues(
      nonZero.map((p) => ({ encryptedValue: p.h, contractAddress: p.c })),
    )) as unknown as Record<string, unknown>;
    for (const p of nonZero) {
      const v = dec[p.h];
      out[p.h] = typeof v === "boolean" ? (v ? 1n : 0n) : BigInt(v as bigint);
    }
  }
  return out;
}
async function publicDecrypt(acct: PrivateKeyAccount, handle: Hex) {
  const sdk = sdkFor(acct);
  return sdk.decryption.decryptPublicValues([handle]) as unknown as Promise<{
    clearValues: Record<string, unknown>;
    abiEncodedClearValues: Hex;
    decryptionProof: Hex;
  }>;
}
const readAccount = (addr: Address) =>
  publicClient.readContract({
    address: POOL,
    abi: veillinePoolAbi,
    functionName: "getAccount",
    args: [addr],
  }) as Promise<any>;
async function setOperatorIfNeeded(acct: PrivateKeyAccount): Promise<void> {
  const isOp = (await publicClient.readContract({
    address: CUSDC,
    abi: cusdcAbi,
    functionName: "isOperator",
    args: [acct.address, POOL],
  })) as boolean;
  if (!isOp) {
    const until = BigInt(Math.floor(Date.now() / 1000) + 1800);
    await write({
      label: `operator-${acct.address.slice(2, 6)}`,
      wc: walletFor(acct),
      acct,
      address: CUSDC,
      abi: cusdcAbi as never,
      functionName: "setOperator",
      fnArgs: [POOL, until],
    });
  }
}
async function mintWrap(acct: PrivateKeyAccount, amount: bigint, tag: string): Promise<void> {
  await write({
    label: `${tag}-mint`,
    wc: walletFor(deployer),
    acct: deployer,
    address: USDCMOCK,
    abi: usdcMockAbi as never,
    functionName: "mint",
    fnArgs: [acct.address, amount],
  });
  await write({
    label: `${tag}-approve`,
    wc: walletFor(acct),
    acct,
    address: USDCMOCK,
    abi: usdcMockAbi as never,
    functionName: "approve",
    fnArgs: [CUSDC, amount],
  });
  await write({
    label: `${tag}-wrap`,
    wc: walletFor(acct),
    acct,
    address: CUSDC,
    abi: cusdcAbi as never,
    functionName: "wrap",
    fnArgs: [acct.address, amount],
  });
}
function assertEq(label: string, actual: unknown, expected: unknown): void {
  if (String(actual) !== String(expected))
    throw new Error(`ASSERT ${label}: got ${actual} want ${expected}`);
  console.log(`  ok ${label} = ${actual}`);
}

async function main(): Promise<void> {
  console.log(`[live-run] pool=${POOL} lender/deployer=${deployer.address}`);
  const burnerA = privateKeyToAccount(generatePrivateKey());
  const burnerB = privateKeyToAccount(generatePrivateKey());
  console.log(`[live-run] borrowerA=${burnerA.address} borrowerB(default)=${burnerB.address}`);

  // Fund burners with gas tBNB.
  for (const [tag, b] of [
    ["A", burnerA],
    ["B", burnerB],
  ] as const) {
    const hash = await walletFor(deployer).sendTransaction({
      account: deployer,
      to: b.address,
      value: parseEther("0.08"),
      gasPrice: parseGwei("0.1"),
    });
    await wait(hash);
    txs[`fund-gas-${tag}`] = hash;
    console.log(`  fund-gas-${tag}: ${hash}`);
  }

  // 1) Lender seeds pool: mint+wrap 5,000, deposit 5,000.
  console.log("[1] lender seeds pool (5,000 cUSDC)");
  await mintWrap(deployer, 5_000_000_000n, "lender");
  await setOperatorIfNeeded(deployer);
  const depEnc = await encryptFor(deployer, 5_000_000_000n, POOL);
  await write({
    label: "lender-deposit-5000",
    wc: walletFor(deployer),
    acct: deployer,
    address: POOL,
    abi: veillinePoolAbi as never,
    functionName: "deposit",
    fnArgs: [depEnc.handle, depEnc.proof],
  });
  const seededView = await readAccount(deployer.address as Address);
  const seededDec = await decryptFor(deployer, [{ h: seededView.deposit, c: POOL }]);
  const seededDeposit = seededDec[seededView.deposit] ?? 0n;
  console.log(`  lender deposit after seed: ${seededDeposit.toString()}`);

  // 2) Borrower A: open, draw 100, repay 101, finalize, tier-up proof, draw 250.
  console.log("[2] borrower A full cycle + draw again at new limit");
  await mintWrap(burnerA, 50_000_000n, "A");
  await write({
    label: "A-open",
    wc: walletFor(burnerA),
    acct: burnerA,
    address: POOL,
    abi: veillinePoolAbi as never,
    functionName: "openAccount",
    fnArgs: [],
  });
  const drawEnc = await encryptFor(burnerA, 100_000_000n, POOL);
  await write({
    label: "A-draw-100",
    wc: walletFor(burnerA),
    acct: burnerA,
    address: POOL,
    abi: veillinePoolAbi as never,
    functionName: "draw",
    fnArgs: [drawEnc.handle, drawEnc.proof, 3600n],
  });
  await setOperatorIfNeeded(burnerA);
  const repayEnc = await encryptFor(burnerA, 101_000_000n, POOL);
  await write({
    label: "A-repay-101",
    wc: walletFor(burnerA),
    acct: burnerA,
    address: POOL,
    abi: veillinePoolAbi as never,
    functionName: "repay",
    fnArgs: [repayEnc.handle, repayEnc.proof],
  });
  const aPending = await readAccount(burnerA.address as Address);
  const closedPub = await publicDecrypt(deployer, aPending.pendingClosedBit);
  await write({
    label: "A-finalizeRepay",
    wc: walletFor(burnerA),
    acct: burnerA,
    address: POOL,
    abi: veillinePoolAbi as never,
    functionName: "finalizeRepay",
    fnArgs: [burnerA.address, closedPub.abiEncodedClearValues, closedPub.decryptionProof],
  });
  const aView = await readAccount(burnerA.address as Address);
  const aDec = await decryptFor(burnerA, [
    { h: aView.score, c: POOL },
    { h: aView.creditLimit, c: POOL },
    { h: aView.debt, c: POOL },
  ]);
  assertEq("A score after repay", aDec[aView.score], 100n);
  assertEq("A limit after repay", aDec[aView.creditLimit], 250_000_000n);
  assertEq("A debt after repay", aDec[aView.debt], 0n);
  const draw2Enc = await encryptFor(burnerA, 250_000_000n, POOL);
  await write({
    label: "A-draw-250",
    wc: walletFor(burnerA),
    acct: burnerA,
    address: POOL,
    abi: veillinePoolAbi as never,
    functionName: "draw",
    fnArgs: [draw2Enc.handle, draw2Enc.proof, 3600n],
  });
  const aView2 = await readAccount(burnerA.address as Address);
  const aDec2 = await decryptFor(burnerA, [
    { h: aView2.principal, c: POOL },
    { h: aView2.debt, c: POOL },
  ]);
  assertEq("A principal draw2", aDec2[aView2.principal], 250_000_000n);
  assertEq("A debt draw2 (+1%)", aDec2[aView2.debt], 252_500_000n);

  // 3) Borrower B: 60s draw left unpaid -> default settled by anyone.
  console.log("[3] borrower B default (60s term, will wait out grace)");
  await mintWrap(burnerB, 10_000_000n, "B");
  await write({
    label: "B-open",
    wc: walletFor(burnerB),
    acct: burnerB,
    address: POOL,
    abi: veillinePoolAbi as never,
    functionName: "openAccount",
    fnArgs: [],
  });
  const bDrawEnc = await encryptFor(burnerB, 100_000_000n, POOL);
  await write({
    label: "B-draw-100-60s",
    wc: walletFor(burnerB),
    acct: burnerB,
    address: POOL,
    abi: veillinePoolAbi as never,
    functionName: "draw",
    fnArgs: [bDrawEnc.handle, bDrawEnc.proof, 60n],
  });
  const bView = await readAccount(burnerB.address as Address);
  const due = Number(bView.dueDate as bigint);
  const waitSec = Math.max(0, due + 70 - Math.floor(Date.now() / 1000));
  console.log(`  waiting ${waitSec}s for due+grace...`);
  await new Promise((r) => setTimeout(r, waitSec * 1000));
  await write({
    label: "B-requestDefault",
    wc: walletFor(deployer),
    acct: deployer,
    address: POOL,
    abi: veillinePoolAbi as never,
    functionName: "requestDefault",
    fnArgs: [burnerB.address],
  });
  const bPending = await readAccount(burnerB.address as Address);
  const defPub = await publicDecrypt(deployer, bPending.pendingDefaultBit);
  await write({
    label: "B-finalizeDefault",
    wc: walletFor(deployer),
    acct: deployer,
    address: POOL,
    abi: veillinePoolAbi as never,
    functionName: "finalizeDefault",
    fnArgs: [burnerB.address, defPub.abiEncodedClearValues, defPub.decryptionProof],
  });
  const bAfter = await readAccount(burnerB.address as Address);
  const bDec = await decryptFor(burnerB, [
    { h: bAfter.score, c: POOL },
    { h: bAfter.creditLimit, c: POOL },
    { h: bAfter.debt, c: POOL },
  ]);
  assertEq("B score after default", bDec[bAfter.score], 0n);
  assertEq("B limit after default", bDec[bAfter.creditLimit], 25_000_000n);
  assertEq("B debt after default", bDec[bAfter.debt], 0n);

  // 4) Lender withdraws 500.
  console.log("[4] lender withdraws 500");
  const wdEnc = await encryptFor(deployer, 500_000_000n, POOL);
  await write({
    label: "lender-withdraw-500",
    wc: walletFor(deployer),
    acct: deployer,
    address: POOL,
    abi: veillinePoolAbi as never,
    functionName: "withdraw",
    fnArgs: [wdEnc.handle, wdEnc.proof],
  });
  const lView = await readAccount(deployer.address as Address);
  const lDec = await decryptFor(deployer, [
    { h: lView.lastWithdrawn, c: POOL },
    { h: lView.deposit, c: POOL },
  ]);
  assertEq("lender received", lDec[lView.lastWithdrawn], 500_000_000n);
  assertEq("lender deposit after (seeded-500)", lDec[lView.deposit], seededDeposit - 500_000_000n);

  const counters = (await publicClient.readContract({
    address: POOL,
    abi: veillinePoolAbi,
    functionName: "getPoolCounters",
  })) as any;
  const activity = (await publicClient.readContract({
    address: POOL,
    abi: veillinePoolAbi,
    functionName: "getRecentActivity",
  })) as any[];
  console.log(
    `counters: loans=${counters.totalLoans} repaid=${counters.totalRepaid} defaults=${counters.totalDefaults} deposits=${counters.totalDeposits} withdrawals=${counters.totalWithdrawals}`,
  );
  console.log(`activity entries: ${activity.length}`);

  const out = {
    kind: "founder-bootstrap-team-run",
    note: "Team-generated burner accounts on BSC testnet (valueless test tokens). Proves the deployed VeillinePool lifecycle; NOT external-user runs. External proof remains in docs/proof.json.",
    pool: POOL,
    lender: deployer.address,
    borrowerA: burnerA.address,
    borrowerB: burnerB.address,
    txs,
    asserts: {
      aScore: 100,
      aLimit: "250000000",
      aSecondPrincipal: "250000000",
      bScore: 0,
      bLimit: "25000000",
    },
    counters: Object.fromEntries(Object.entries(counters).map(([k, v]) => [k, String(v)])),
  };
  const here = dirname(fileURLToPath(import.meta.url));
  const outPath = join(here, "../../../docs/proof-bootstrap.json");
  writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n");
  console.log(`[live-run] wrote ${outPath}`);
  console.log("[live-run] ALL PASS");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("[live-run] FAIL:", e instanceof Error ? (e.stack ?? e.message) : e);
    process.exit(1);
  });
