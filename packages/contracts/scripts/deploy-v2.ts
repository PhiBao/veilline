// Deploy VeillinePoolV2 (passport + merchant checkout + hardened economics) to BSC testnet.
// Writes packages/contracts/deployments/bsc-testnet-v2.json. Never prints key material.
// Run: pnpm --filter @veilline/contracts deploy:v2
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  type Hex,
  http,
  parseGwei,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { addresses } from "../abi/addresses.ts";

const here = dirname(fileURLToPath(import.meta.url));
const pkg = join(here, "..");

function loadEnv(): Record<string, string> {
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
if (!pkRaw)
  throw new Error("no deployer key in repo-root .env (BSC_TESTNET_PRIVATE_KEY/PRIVATE_KEY)");
const deployer = privateKeyToAccount((pkRaw.startsWith("0x") ? pkRaw : `0x${pkRaw}`) as Hex);
const rpc = env.BSC_TESTNET_RPC_URL || "https://bsc-testnet-rpc.publicnode.com";
const chain = defineChain({
  id: 97,
  name: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: { default: { http: [rpc] } },
  testnet: true,
});

const artifactPath = join(pkg, "artifacts/contracts/VeillinePoolV2.sol/VeillinePoolV2.json");
if (!existsSync(artifactPath)) throw new Error("V2 artifact missing — run compile first");
const artifact = JSON.parse(readFileSync(artifactPath, "utf8")) as { abi: never; bytecode: Hex };

async function main(): Promise<void> {
  const publicClient = createPublicClient({ chain, transport: http(rpc) });
  const wallet = createWalletClient({ account: deployer, chain, transport: http(rpc) });
  const bal = await publicClient.getBalance({ address: deployer.address });
  console.log(`[deploy-v2] deployer=${deployer.address} balance=${bal.toString()} wei`);
  if (bal < 10_000_000_000_000n) throw new Error("deployer tBNB balance too low to deploy");

  const hash = await wallet.deployContract({
    abi: artifact.abi,
    bytecode: artifact.bytecode,
    args: [addresses.cusdcMock],
    gasPrice: parseGwei("0.1"),
  });
  console.log(`[deploy-v2] deploy tx: ${hash}`);
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 300_000 });
  if (receipt.status !== "success" || !receipt.contractAddress) {
    throw new Error(`deploy failed: ${hash} status=${receipt.status}`);
  }
  const pool = receipt.contractAddress;
  const code = await publicClient.getCode({ address: pool });
  if (!code || code === "0x") throw new Error("no code at deployed address");
  console.log(`[deploy-v2] VeillinePoolV2=${pool}`);

  mkdirSync(join(pkg, "deployments"), { recursive: true });
  const out = {
    chainId: 97,
    chain: "BNB Smart Chain testnet",
    explorer: "https://testnet.bscscan.com",
    veillinePoolV2: pool,
    deployTx: hash,
    cusdcMock: addresses.cusdcMock,
    version:
      "v2 (passport eligibility + merchant checkout + weighted points/preferred fee/cooldown)",
    predecessor: addresses.veillinePool,
  };
  writeFileSync(join(pkg, "deployments/bsc-testnet-v2.json"), `${JSON.stringify(out, null, 2)}\n`);
  console.log("[deploy-v2] wrote deployments/bsc-testnet-v2.json");
}

await main();
