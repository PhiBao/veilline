// Verify deployed pool + proof txs on BSC testnet.
// Run: pnpm --filter @veilline/contracts verify:proof
// Reads deployments/bscTestnet.json and docs/proof.json (repo root). Exits 1 on any failure.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, defineChain, type Hex, http } from "viem";
import { veillinePoolAbi } from "../abi/VeillinePool.ts";
import { veillinePoolV2Abi } from "../abi/VeillinePoolV2.ts";

const here = dirname(fileURLToPath(import.meta.url)); // packages/contracts/scripts
const pkg = join(here, "..");
const repoRoot = join(pkg, "../..");

const dep = JSON.parse(readFileSync(join(pkg, "deployments/bscTestnet.json"), "utf8")) as {
  chainId: number;
  veillinePool: string;
  deployTx: string | null;
  cusdcMock: string;
};

const chain = defineChain({
  id: 97,
  name: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: { default: { http: ["https://bsc-testnet-rpc.publicnode.com"] } },
  testnet: true,
});
const client = createPublicClient({ chain, transport: http() });

let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
}

const pool = dep.veillinePool as Hex;
const code = await client.getBytecode({ address: pool });
check("pool bytecode exists", Boolean(code && code.length > 2), pool);

const tokenAddr = (await client.readContract({
  address: pool,
  abi: veillinePoolAbi,
  functionName: "token",
})) as string;
check(
  "pool token() == cUSDCMock",
  tokenAddr.toLowerCase() === dep.cusdcMock.toLowerCase(),
  tokenAddr,
);

const counters = (await client.readContract({
  address: pool,
  abi: veillinePoolAbi,
  functionName: "getPoolCounters",
})) as unknown as Record<string, bigint>;
console.log(
  `counters: loans=${counters.totalLoans} repaid=${counters.totalRepaid} defaults=${counters.totalDefaults} deposits=${counters.totalDeposits} withdrawals=${counters.totalWithdrawals}`,
);

const activity = (await client.readContract({
  address: pool,
  abi: veillinePoolAbi,
  functionName: "getRecentActivity",
})) as unknown[];
console.log(`recent activity entries: ${activity.length}`);

if (dep.deployTx) {
  const receipt = await client.getTransactionReceipt({ hash: dep.deployTx as Hex });
  check(
    "deploy tx successful + address matches",
    receipt.status === "success" &&
      (receipt.contractAddress ?? "").toLowerCase() === pool.toLowerCase(),
    dep.deployTx,
  );
} else {
  check("deploy tx recorded", false, "deployTx missing in deployments/bscTestnet.json");
}

// Optional external-run proof entries: docs/proof.json -> runs: [{label, txHash}]
const proofPath = join(repoRoot, "docs/proof.json");
if (existsSync(proofPath)) {
  const proof = JSON.parse(readFileSync(proofPath, "utf8")) as {
    runs?: { label: string; txHash: string }[];
    spike?: { vault?: string };
  };
  const runs = proof.runs ?? [];
  console.log(`external proof runs recorded: ${runs.length}`);
  for (const run of runs) {
    try {
      const r = await client.getTransactionReceipt({ hash: run.txHash as Hex });
      check(`run ${run.label}`, r.status === "success", run.txHash);
    } catch {
      check(`run ${run.label}`, false, `${run.txHash} not found`);
    }
  }
  if (proof.spike?.vault) {
    const spikeCode = await client.getBytecode({ address: proof.spike.vault as Hex });
    check(
      "spike vault bytecode exists",
      Boolean(spikeCode && spikeCode.length > 2),
      proof.spike.vault,
    );
  }
} else {
  console.log("no docs/proof.json found (skipping run checks)");
}

// V2 pool (passport + merchant checkout): bytecode, token wiring, seeded demo invoices.
const v2Path = join(pkg, "deployments/bsc-testnet-v2.json");
if (existsSync(v2Path)) {
  const v2 = JSON.parse(readFileSync(v2Path, "utf8")) as {
    veillinePoolV2: string;
    deployTx?: string;
    cusdcMock: string;
  };
  const v2Pool = v2.veillinePoolV2 as Hex;
  const v2Code = await client.getBytecode({ address: v2Pool });
  check("V2 pool bytecode exists", Boolean(v2Code && v2Code.length > 2), v2.veillinePoolV2);
  const v2Token = (await client.readContract({
    address: v2Pool,
    abi: veillinePoolV2Abi,
    functionName: "token",
  })) as string;
  check(
    "V2 pool token() == cUSDCMock",
    v2Token.toLowerCase() === dep.cusdcMock.toLowerCase(),
    v2Token,
  );
  const invoiceCount = (await client.readContract({
    address: v2Pool,
    abi: veillinePoolV2Abi,
    functionName: "getInvoiceCount",
  })) as bigint;
  check("V2 demo invoices seeded (>=9)", invoiceCount >= 9n, `count=${invoiceCount}`);
  if (v2.deployTx) {
    const receipt = await client.getTransactionReceipt({ hash: v2.deployTx as Hex });
    check(
      "V2 deploy tx successful + address matches",
      receipt.status === "success" &&
        (receipt.contractAddress ?? "").toLowerCase() === v2Pool.toLowerCase(),
      v2.deployTx,
    );
  }
} else {
  console.log("no V2 deployment file (skipping V2 checks)");
}

if (failures > 0) {
  console.error(`verify:proof FAILED with ${failures} failure(s)`);
  process.exit(1);
}
console.log("verify:proof ALL PASS");
