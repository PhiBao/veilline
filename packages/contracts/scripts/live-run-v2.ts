// Founder bootstrap live run on VeillinePoolV2 (BSC testnet): weighted points, preferred fee,
// draw cooldown, merchant checkout, passport eligibility, default path.
// Team-generated burner accounts (valueless test tokens) — NOT external-user proof.
// Run: pnpm --filter @veilline/contracts live-run:v2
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
import { veillinePoolV2Abi } from "../abi/VeillinePoolV2.ts";

const POOL = addresses.veillinePoolV2 as Hex;
const CUSDC = addresses.cusdcMock as Hex;
const USDCMOCK = addresses.usdcMock as Hex;
const ZERO32 = `0x${"0".repeat(64)}` as Hex;
const C = 1_000_000n;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
    abi: veillinePoolV2Abi,
    functionName: "getAccount",
    args: [addr],
  }) as Promise<any>;
const readInvoice = (id: bigint) =>
  publicClient.readContract({
    address: POOL,
    abi: veillinePoolV2Abi,
    functionName: "getInvoice",
    args: [id],
  }) as Promise<any>;
const readCount = () =>
  publicClient.readContract({
    address: POOL,
    abi: veillinePoolV2Abi,
    functionName: "getInvoiceCount",
  }) as Promise<bigint>;
const tokenBalanceOf = (addr: Address) =>
  publicClient.readContract({
    address: CUSDC,
    abi: cusdcAbi,
    functionName: "confidentialBalanceOf",
    args: [addr],
  }) as Promise<Hex>;

async function setOperatorIfNeeded(acct: PrivateKeyAccount, tag: string): Promise<void> {
  const isOp = (await publicClient.readContract({
    address: CUSDC,
    abi: cusdcAbi,
    functionName: "isOperator",
    args: [acct.address, POOL],
  })) as boolean;
  if (!isOp) {
    const until = BigInt(Math.floor(Date.now() / 1000) + 3600);
    await write({
      label: `operator-${tag}`,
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
async function fileOf(acct: PrivateKeyAccount) {
  const v = await readAccount(acct.address as Address);
  const d = await decryptFor(acct, [
    { h: v.score, c: POOL },
    { h: v.creditLimit, c: POOL },
    { h: v.debt, c: POOL },
    { h: v.principal, c: POOL },
    { h: v.deposit, c: POOL },
  ]);
  return {
    raw: v,
    score: d[v.score] ?? 0n,
    limit: d[v.creditLimit] ?? 0n,
    debt: d[v.debt] ?? 0n,
    principal: d[v.principal] ?? 0n,
    deposit: d[v.deposit] ?? 0n,
  };
}

async function cycle(
  acct: PrivateKeyAccount,
  n: number,
  drawAmount: bigint,
  repayAmount: bigint,
  expectDebt: bigint,
): Promise<void> {
  const encD = await encryptFor(acct, drawAmount, POOL);
  await write({
    label: `A-cycle${n}-draw`,
    wc: walletFor(acct),
    acct,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "draw",
    fnArgs: [encD.handle, encD.proof, 60],
  });
  const mid = await fileOf(acct);
  assertEq(`cycle${n} debt`, mid.debt, expectDebt);
  const encR = await encryptFor(acct, repayAmount, POOL);
  await write({
    label: `A-cycle${n}-repay`,
    wc: walletFor(acct),
    acct,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "repay",
    fnArgs: [encR.handle, encR.proof],
  });
  const v = await readAccount(acct.address as Address);
  const pub = await publicDecrypt(acct, v.pendingClosedBit);
  assertEq(`cycle${n} closed bit`, String(pub.clearValues[v.pendingClosedBit]), "true");
  await write({
    label: `A-cycle${n}-finalize`,
    wc: walletFor(deployer),
    acct: deployer,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "finalizeRepay",
    fnArgs: [acct.address, pub.abiEncodedClearValues, pub.decryptionProof],
  });
}

async function main(): Promise<void> {
  console.log(`[live-run-v2] pool=${POOL} lender/merchant=${deployer.address}`);
  const A = privateKeyToAccount(generatePrivateKey());
  const B = privateKeyToAccount(generatePrivateKey());
  console.log(`[live-run-v2] borrowerA=${A.address} borrowerB(default)=${B.address}`);

  for (const [tag, b, amt] of [
    ["A", A, "0.02"],
    ["B", B, "0.01"],
  ] as const) {
    const hash = await walletFor(deployer).sendTransaction({
      account: deployer,
      to: b.address,
      value: parseEther(amt),
      gasPrice: parseGwei("0.1"),
    });
    await wait(hash);
    txs[`fund-gas-${tag}`] = hash;
    console.log(`  fund-gas-${tag}: ${hash}`);
  }

  console.log("[1] lender seeds 10,000 cUSDC");
  await mintWrap(deployer, 10_000n * C, "lender");
  await setOperatorIfNeeded(deployer, "lender");
  const depEnc = await encryptFor(deployer, 10_000n * C, POOL);
  await write({
    label: "lender-deposit-10000",
    wc: walletFor(deployer),
    acct: deployer,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "deposit",
    fnArgs: [depEnc.handle, depEnc.proof],
  });
  const lenderFile = await fileOf(deployer);
  assertEq("lender deposit", lenderFile.deposit, 10_000n * C);

  console.log("[2] borrower A opens file, wraps repay funds");
  await mintWrap(A, 2_000n * C, "A");
  await setOperatorIfNeeded(A, "A");
  await write({
    label: "A-open",
    wc: walletFor(A),
    acct: A,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "openAccount",
  });

  console.log("[3] cycle 1: draw 100 (1% fee) repay 101 -> score 100");
  await cycle(A, 1, 100n * C, 101n * C, 101n * C);
  let f = await fileOf(A);
  assertEq("A score after cycle1", f.score, 100n);
  assertEq("A limit after cycle1", f.limit, 250n * C);
  console.log("  waiting out 60s draw cooldown...");
  await sleep(65_000);

  console.log("[4] cycle 2: draw 100 (preferred 0.75%) repay 101 -> score 200");
  await cycle(A, 2, 100n * C, 101n * C, 100_750_000n);
  f = await fileOf(A);
  assertEq("A score after cycle2", f.score, 200n);
  console.log("  waiting out 60s draw cooldown...");
  await sleep(65_000);

  console.log("[5] cycle 3: draw 100 (preferred) repay 101 -> score 300, limit 600");
  await cycle(A, 3, 100n * C, 101n * C, 100_750_000n);
  f = await fileOf(A);
  assertEq("A score after cycle3", f.score, 300n);
  assertEq("A limit after cycle3", f.limit, 600n * C);

  console.log("[6] merchant (deployer) creates demo shop invoices x3 copies each");
  const products: { name: string; amount: bigint; requiredScore: number }[] = [
    { name: "lamp", amount: 150n * C, requiredScore: 100 },
    { name: "keyboard", amount: 250n * C, requiredScore: 100 },
    { name: "headphones", amount: 400n * C, requiredScore: 300 },
  ];
  const invoices: { id: string; product: string; amount: string; requiredScore: number }[] = [];
  for (const p of products) {
    for (let copy = 1; copy <= 3; copy++) {
      await write({
        label: `invoice-${p.name}-${copy}`,
        wc: walletFor(deployer),
        acct: deployer,
        address: POOL,
        abi: veillinePoolV2Abi as never,
        functionName: "createInvoice",
        fnArgs: [p.amount, p.requiredScore],
      });
      const id = await readCount();
      const inv = await readInvoice(id);
      assertEq(`invoice ${id} amount`, inv.amount, p.amount);
      invoices.push({
        id: id.toString(),
        product: p.name,
        amount: p.amount.toString(),
        requiredScore: p.requiredScore,
      });
    }
  }

  console.log("[7] passport eligibility (negative first): 600 pts / 1,500 limit -> false");
  await write({
    label: "A-eligibility-request-false",
    wc: walletFor(A),
    acct: A,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "requestEligibility",
    fnArgs: [600, 1_500n * C],
  });
  {
    const v = await readAccount(A.address as Address);
    const pub = await publicDecrypt(A, v.pendingEligibilityBit);
    assertEq(
      "eligibility bit (600/1500)",
      String(pub.clearValues[v.pendingEligibilityBit]),
      "false",
    );
    await write({
      label: "A-eligibility-finalize-false",
      wc: walletFor(deployer),
      acct: deployer,
      address: POOL,
      abi: veillinePoolV2Abi as never,
      functionName: "finalizeEligibility",
      fnArgs: [A.address, pub.abiEncodedClearValues, pub.decryptionProof],
    });
  }

  console.log("[8] borrower A pays headphones invoice from encrypted credit line");
  console.log("  waiting out 60s draw cooldown...");
  await sleep(65_000);
  const headphones = invoices.find((i) => i.product === "headphones")!;
  const merchantHandleBefore = await tokenBalanceOf(deployer.address as Address);
  const beforeDec = await decryptFor(deployer, [{ h: merchantHandleBefore, c: CUSDC }]);
  const merchantBefore = beforeDec[merchantHandleBefore] ?? 0n;
  await write({
    label: "A-pay-headphones",
    wc: walletFor(A),
    acct: A,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "payInvoice",
    fnArgs: [BigInt(headphones.id)],
  });
  f = await fileOf(A);
  assertEq("A merchant principal", f.principal, 400n * C);
  assertEq("A merchant debt (0.75%)", f.debt, 403n * C);
  {
    const inv = await readInvoice(BigInt(headphones.id));
    const pub = await publicDecrypt(deployer, inv.bitHandle);
    assertEq("merchant eligible bit", String(pub.clearValues[inv.bitHandle]), "true");
    await write({
      label: "A-pay-headphones-finalize",
      wc: walletFor(deployer),
      acct: deployer,
      address: POOL,
      abi: veillinePoolV2Abi as never,
      functionName: "finalizeMerchantPayment",
      fnArgs: [BigInt(headphones.id), pub.abiEncodedClearValues, pub.decryptionProof],
    });
  }
  const merchantHandleAfter = await tokenBalanceOf(deployer.address as Address);
  const afterDec = await decryptFor(deployer, [{ h: merchantHandleAfter, c: CUSDC }]);
  assertEq(
    "merchant received delta",
    (afterDec[merchantHandleAfter] ?? 0n) - merchantBefore,
    400n * C,
  );

  console.log("[9] A repays merchant loan 403 -> score 400");
  const encR = await encryptFor(A, 403n * C, POOL);
  await write({
    label: "A-repay-merchant",
    wc: walletFor(A),
    acct: A,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "repay",
    fnArgs: [encR.handle, encR.proof],
  });
  {
    const v = await readAccount(A.address as Address);
    const pub = await publicDecrypt(A, v.pendingClosedBit);
    await write({
      label: "A-repay-merchant-finalize",
      wc: walletFor(deployer),
      acct: deployer,
      address: POOL,
      abi: veillinePoolV2Abi as never,
      functionName: "finalizeRepay",
      fnArgs: [A.address, pub.abiEncodedClearValues, pub.decryptionProof],
    });
  }
  f = await fileOf(A);
  assertEq("A score after merchant repay", f.score, 400n);
  assertEq("A limit final", f.limit, 600n * C);

  console.log("[10] passport eligibility (positive): 300 pts / 400 limit -> true");
  await write({
    label: "A-eligibility-request-true",
    wc: walletFor(A),
    acct: A,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "requestEligibility",
    fnArgs: [300, 400n * C],
  });
  {
    const v = await readAccount(A.address as Address);
    const pub = await publicDecrypt(A, v.pendingEligibilityBit);
    assertEq("eligibility bit (300/400)", String(pub.clearValues[v.pendingEligibilityBit]), "true");
    await write({
      label: "A-eligibility-finalize-true",
      wc: walletFor(deployer),
      acct: deployer,
      address: POOL,
      abi: veillinePoolV2Abi as never,
      functionName: "finalizeEligibility",
      fnArgs: [A.address, pub.abiEncodedClearValues, pub.decryptionProof],
    });
    const v2 = await readAccount(A.address as Address);
    assertEq("A lastEligibilityPassed", v2.lastEligibilityPassed, true);
    assertEq("A eligibilityChecks", v2.eligibilityChecks, 2);
  }

  console.log("[11] borrower B draws 60s loan, lets it default");
  await write({
    label: "B-open",
    wc: walletFor(B),
    acct: B,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "openAccount",
  });
  const encB = await encryptFor(B, 100n * C, POOL);
  await write({
    label: "B-draw-100",
    wc: walletFor(B),
    acct: B,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "draw",
    fnArgs: [encB.handle, encB.proof, 60],
  });
  console.log("  waiting past term+grace (125s)...");
  await sleep(125_000);
  await write({
    label: "B-request-default",
    wc: walletFor(deployer),
    acct: deployer,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "requestDefault",
    fnArgs: [B.address],
  });
  {
    const v = await readAccount(B.address as Address);
    const pub = await publicDecrypt(deployer, v.pendingDefaultBit);
    assertEq("B defaulted bit", String(pub.clearValues[v.pendingDefaultBit]), "true");
    await write({
      label: "B-finalize-default",
      wc: walletFor(deployer),
      acct: deployer,
      address: POOL,
      abi: veillinePoolV2Abi as never,
      functionName: "finalizeDefault",
      fnArgs: [B.address, pub.abiEncodedClearValues, pub.decryptionProof],
    });
  }
  const bf = await fileOf(B);
  assertEq("B score after default", bf.score, 0n);
  assertEq("B limit after default", bf.limit, 25n * C);

  console.log("[12] lender withdraws 500");
  const encW = await encryptFor(deployer, 500n * C, POOL);
  await write({
    label: "lender-withdraw-500",
    wc: walletFor(deployer),
    acct: deployer,
    address: POOL,
    abi: veillinePoolV2Abi as never,
    functionName: "withdraw",
    fnArgs: [encW.handle, encW.proof],
  });
  {
    const v = await readAccount(deployer.address as Address);
    const dec = await decryptFor(deployer, [{ h: v.lastWithdrawn, c: POOL }]);
    assertEq("lender lastWithdrawn", dec[v.lastWithdrawn] ?? 0n, 500n * C);
  }

  const counters = (await publicClient.readContract({
    address: POOL,
    abi: veillinePoolV2Abi,
    functionName: "getPoolCounters",
  })) as any;
  const activity = (await publicClient.readContract({
    address: POOL,
    abi: veillinePoolV2Abi,
    functionName: "getRecentActivity",
  })) as any[];
  console.log(
    `[live-run-v2] counters loans=${counters.totalLoans} repaid=${counters.totalRepaid} defaults=${counters.totalDefaults} deposits=${counters.totalDeposits} withdrawals=${counters.totalWithdrawals} activity=${activity.length}`,
  );

  const here = dirname(fileURLToPath(import.meta.url));
  const outPath = join(here, "../../../docs/proof-v2-bootstrap.json");
  const out = {
    kind: "founder-bootstrap-team-run-v2",
    note: "Team burner accounts on live VeillinePoolV2 (valueless test tokens). NOT external-user proof. Proves weighted points, preferred fee, cooldown, merchant checkout, passport eligibility, default.",
    pool: POOL,
    lenderMerchant: deployer.address,
    borrowerA: A.address,
    borrowerBDefault: B.address,
    invoices,
    finalStates: {
      borrowerA: {
        score: "400",
        limit: "600.00 cUSDC",
        eligibilityChecks: 2,
        lastEligibilityPassed: true,
      },
      borrowerBDefault: { score: "0", limit: "25.00 cUSDC" },
    },
    counters: Object.fromEntries(Object.entries(counters).map(([k, v]) => [k, String(v)])),
    txs,
  };
  writeFileSync(outPath, `${JSON.stringify(out, null, 2)}\n`);
  console.log(`[live-run-v2] wrote ${outPath}`);
  console.log("[live-run-v2] ALL PASS");
}

await main();
