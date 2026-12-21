// T02 spike: BSC testnet FHEVM lifecycle against official cUSDCMock.
// Run: pnpm --filter @veilline/contracts spike:bsc
// Loads deployer key from repo-root .env (BSC_TESTNET_PRIVATE_KEY || PRIVATE_KEY).
// Never prints key material.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ZamaSDK } from "@zama-fhe/sdk";
import { bscTestnet } from "@zama-fhe/sdk/chains";
import { node } from "@zama-fhe/sdk/node";
import { createConfig } from "@zama-fhe/sdk/viem";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  encodeAbiParameters,
  encodeFunctionData,
  type Hex,
  http,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

const CUSDC = "0xbD875FBC6048461f703691793049Da082CeF9e78" as const;
const USDCMOCK = "0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc" as const;
const ZERO32 = "0x0000000000000000000000000000000000000000000000000000000000000000" as Hex;

const usdcAbi = [
  {
    type: "function",
    name: "mint",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
] as const;

const cusdcAbi = [
  {
    type: "function",
    name: "wrap",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "underlying",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
  {
    type: "function",
    name: "confidentialBalanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "setOperator",
    stateMutability: "nonpayable",
    inputs: [
      { name: "operator", type: "address" },
      { name: "until", type: "uint48" },
    ],
    outputs: [],
  },
] as const;

const spikeAbi = [
  {
    type: "function",
    name: "store",
    stateMutability: "nonpayable",
    inputs: [
      { name: "amount", type: "bytes32" },
      { name: "proof", type: "bytes" },
    ],
    outputs: [],
  },
  { type: "function", name: "compute", stateMutability: "nonpayable", inputs: [], outputs: [] },
  {
    type: "function",
    name: "getValue",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getSum",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getFee",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getMin",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getSel",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getGe",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getReceived",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  { type: "function", name: "requestBit", stateMutability: "nonpayable", inputs: [], outputs: [] },
  {
    type: "function",
    name: "finalizeBit",
    stateMutability: "nonpayable",
    inputs: [
      { name: "cleartexts", type: "bytes" },
      { name: "proof", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "bitResult",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "bitFinalized",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "deposit",
    stateMutability: "nonpayable",
    inputs: [
      { name: "amount", type: "bytes32" },
      { name: "proof", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "withdrawAll",
    stateMutability: "nonpayable",
    inputs: [{ name: "to", type: "address" }],
    outputs: [],
  },
] as const;

function loadEnv(): Record<string, string> {
  const here = dirname(fileURLToPath(import.meta.url)); // packages/contracts/scripts
  const candidates = [
    join(here, "../../../.env"), // repo root
    join(here, "../../.env"),
    join(process.cwd(), ".env"),
    join(process.cwd(), "../../.env"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) {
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
  }
  return {};
}

function assertEq(label: string, actual: unknown, expected: unknown): void {
  if (String(actual) !== String(expected)) {
    throw new Error(`ASSERT FAIL ${label}: got ${String(actual)} expected ${String(expected)}`);
  }
  console.log(`  ok ${label} = ${String(actual)}`);
}

function toBig(v: unknown): bigint {
  if (typeof v === "boolean") return v ? 1n : 0n;
  if (typeof v === "bigint") return v;
  if (typeof v === "number" || typeof v === "string") return BigInt(v);
  throw new Error(`unexpected clear value: ${String(v)}`);
}

function findArtifact(): { abi: never; bytecode: Hex } {
  const here = dirname(fileURLToPath(import.meta.url));
  const roots = [join(here, "../artifacts"), join(process.cwd(), "artifacts")];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    // Hardhat 3: artifacts/contracts/spike/SpikeVault.sol/SpikeVault.json
    const direct = join(root, "contracts/spike/SpikeVault.sol/SpikeVault.json");
    const paths = existsSync(direct) ? [direct] : [];
    const queue = [root];
    while (queue.length) {
      const dir = queue.pop() as string;
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) queue.push(p);
        else if (e.name === "SpikeVault.json") paths.push(p);
      }
    }
    for (const p of paths) {
      const j = JSON.parse(readFileSync(p, "utf8")) as { abi: never; bytecode?: string };
      const bc = j.bytecode;
      if (bc && bc !== "0x") return { abi: j.abi, bytecode: bc as Hex };
    }
  }
  throw new Error(
    "SpikeVault artifact not found — run `pnpm --filter @veilline/contracts compile` first",
  );
}

async function main(): Promise<void> {
  const env = loadEnv();
  const pkRaw =
    env.BSC_TESTNET_PRIVATE_KEY ||
    env.PRIVATE_KEY ||
    process.env.BSC_TESTNET_PRIVATE_KEY ||
    process.env.PRIVATE_KEY;
  if (!pkRaw)
    throw new Error(
      "No deployer key: set BSC_TESTNET_PRIVATE_KEY or PRIVATE_KEY in repo-root .env",
    );
  const account = privateKeyToAccount((pkRaw.startsWith("0x") ? pkRaw : `0x${pkRaw}`) as Hex);
  const rpc =
    env.BSC_TESTNET_RPC_URL ||
    process.env.BSC_TESTNET_RPC_URL ||
    "https://bsc-testnet-rpc.publicnode.com";

  const chain = defineChain({
    id: 97,
    name: "BNB Smart Chain Testnet",
    nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
    rpcUrls: { default: { http: [rpc] } },
    blockExplorers: { default: { name: "BscScan", url: "https://testnet.bscscan.com" } },
    testnet: true,
  });

  const publicClient = createPublicClient({ chain, transport: http(rpc) });
  const walletClient = createWalletClient({ account, chain, transport: http(rpc) });

  const sdk = new ZamaSDK(
    createConfig({
      chains: [bscTestnet],
      publicClient: publicClient as never,
      walletClient: walletClient as never,
      relayers: { [bscTestnet.id]: node() },
    }),
  );

  const txs: Record<string, string> = {};
  const gas: Record<string, string> = {};
  const logTx = async (label: string, hash: Hex): Promise<void> => {
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error(`${label} tx reverted: ${hash}`);
    txs[label] = hash;
    gas[label] = receipt.gasUsed.toString();
    console.log(`  ${label}: ${hash} gas=${receipt.gasUsed.toString()}`);
  };

  const write = async (
    label: string,
    args: { address: Hex; abi: never; functionName: string; args?: readonly unknown[] },
  ): Promise<Hex> => {
    const hash = await walletClient.writeContract({
      account,
      address: args.address,
      abi: args.abi,
      functionName: args.functionName,
      args: args.args,
    } as never);
    await logTx(label, hash as Hex);
    return hash as Hex;
  };

  const read = async (args: {
    address: Hex;
    abi: never;
    functionName: string;
    args?: readonly unknown[];
  }) =>
    publicClient.readContract({
      address: args.address,
      abi: args.abi,
      functionName: args.functionName,
      args: args.args,
    } as never);

  const userDecrypt = async (pairs: { encryptedValue: Hex; contractAddress: Hex }[]) => {
    await sdk.permits.grantPermit(pairs.map((p) => p.contractAddress));
    const res = await sdk.decryption.decryptValues(pairs as never);
    return res as unknown as Record<string, unknown>;
  };

  console.log(`[spike] deployer ${account.address} chain=97 rpc=${rpc}`);
  console.log(`[spike] relayer=${bscTestnet.relayerUrl}`);

  // --- Probe cUSDCMock metadata + isOperator shape (raw call) ---
  const underlying = (await read({
    address: CUSDC,
    abi: cusdcAbi as never,
    functionName: "underlying",
  })) as string;
  console.log(`[token] underlying=${underlying} expected=${USDCMOCK}`);
  assertEq("underlying==USDCMock", underlying.toLowerCase(), USDCMOCK.toLowerCase());
  const cDec = (await read({
    address: CUSDC,
    abi: cusdcAbi as never,
    functionName: "decimals",
  })) as number;
  assertEq("cUSDCMock decimals", cDec, 6);

  const probeOperator = async (
    holder: string,
    spender: string,
  ): Promise<{ raw: string; words: number; firstBool: boolean }> => {
    const data = encodeFunctionData({
      abi: [
        {
          type: "function",
          name: "isOperator",
          stateMutability: "view",
          inputs: [
            { name: "holder", type: "address" },
            { name: "spender", type: "address" },
          ],
          outputs: [{ name: "", type: "bool" }],
        },
      ] as const,
      functionName: "isOperator",
      args: [holder as Hex, spender as Hex],
    });
    const callRes = await publicClient.call({ to: CUSDC, data });
    const raw = ((callRes as { data?: Hex }).data ?? (callRes as unknown as Hex)) as Hex;
    const hex = raw.slice(2);
    return {
      raw,
      words: hex.length / 64,
      firstBool: BigInt(`0x${hex.slice(0, 64) || "0"}`) !== 0n,
    };
  };

  // --- Step 1: USDCMock mint -> approve -> wrap ---
  console.log("[step1] mint/approve/wrap");
  const balBeforeCusdcHandle = (await read({
    address: CUSDC,
    abi: cusdcAbi as never,
    functionName: "confidentialBalanceOf",
    args: [account.address],
  })) as Hex;
  let balBefore = 0n;
  if (balBeforeCusdcHandle !== ZERO32) {
    const d = await userDecrypt([{ encryptedValue: balBeforeCusdcHandle, contractAddress: CUSDC }]);
    balBefore = toBig(d[balBeforeCusdcHandle]);
  }
  console.log(`  cUSDC balance before: ${balBefore.toString()}`);

  await write("usdc-mint", {
    address: USDCMOCK,
    abi: usdcAbi as never,
    functionName: "mint",
    args: [account.address, 1_000_000_000n],
  });
  const allowance = (await read({
    address: USDCMOCK,
    abi: usdcAbi as never,
    functionName: "allowance",
    args: [account.address, CUSDC],
  })) as bigint;
  if (allowance < 500_000_000n) {
    await write("usdc-approve", {
      address: USDCMOCK,
      abi: usdcAbi as never,
      functionName: "approve",
      args: [CUSDC, 1_000_000_000n],
    });
  }
  await write("cusdc-wrap-500", {
    address: CUSDC,
    abi: cusdcAbi as never,
    functionName: "wrap",
    args: [account.address, 500_000_000n],
  });
  const balAfterWrapHandle = (await read({
    address: CUSDC,
    abi: cusdcAbi as never,
    functionName: "confidentialBalanceOf",
    args: [account.address],
  })) as Hex;
  const dAfterWrap = await userDecrypt([
    { encryptedValue: balAfterWrapHandle, contractAddress: CUSDC },
  ]);
  const balAfterWrap = toBig(dAfterWrap[balAfterWrapHandle]);
  assertEq("cUSDC balance after wrap (delta)", balAfterWrap - balBefore, 500_000_000n);

  // --- Step 2: deploy SpikeVault ---
  console.log("[step2] deploy SpikeVault");
  const artifact = findArtifact();
  const deployHash = await walletClient.deployContract({
    account,
    abi: artifact.abi,
    bytecode: artifact.bytecode,
    args: [CUSDC],
  });
  await logTx("spike-deploy", deployHash);
  const spikeReceipt = await publicClient.getTransactionReceipt({ hash: deployHash });
  const spike = spikeReceipt.contractAddress as Hex;
  if (!spike) throw new Error("SpikeVault deploy: no contract address");
  console.log(`  SpikeVault=${spike}`);

  // --- Step 3: encrypted input -> FHE ops -> user decrypt ---
  console.log("[step3] store/compute/decrypt");
  await sdk.permits.grantPermit([spike]);
  const enc250 = await sdk.encrypt({
    values: [{ value: 250n, type: "euint64" }],
    contractAddress: spike,
    userAddress: account.address,
  });
  await write("spike-store", {
    address: spike,
    abi: spikeAbi as never,
    functionName: "store",
    args: [enc250.encryptedValues[0], enc250.inputProof],
  });
  await write("spike-compute", {
    address: spike,
    abi: spikeAbi as never,
    functionName: "compute",
    args: [],
  });

  const handles = {
    value: (await read({
      address: spike,
      abi: spikeAbi as never,
      functionName: "getValue",
    })) as Hex,
    sum: (await read({ address: spike, abi: spikeAbi as never, functionName: "getSum" })) as Hex,
    fee: (await read({ address: spike, abi: spikeAbi as never, functionName: "getFee" })) as Hex,
    min: (await read({ address: spike, abi: spikeAbi as never, functionName: "getMin" })) as Hex,
    sel: (await read({ address: spike, abi: spikeAbi as never, functionName: "getSel" })) as Hex,
    ge: (await read({ address: spike, abi: spikeAbi as never, functionName: "getGe" })) as Hex,
  };
  const dec = await userDecrypt([
    { encryptedValue: handles.value, contractAddress: spike },
    { encryptedValue: handles.sum, contractAddress: spike },
    { encryptedValue: handles.fee, contractAddress: spike },
    { encryptedValue: handles.min, contractAddress: spike },
    { encryptedValue: handles.sel, contractAddress: spike },
    { encryptedValue: handles.ge, contractAddress: spike },
  ]);
  assertEq("value", toBig(dec[handles.value]), 250n);
  assertEq("sum(+7)", toBig(dec[handles.sum]), 257n);
  assertEq("fee(250*1%)", toBig(dec[handles.fee]), 2n);
  assertEq("min(250,50)", toBig(dec[handles.min]), 50n);
  assertEq("sel(ge?250:0)", toBig(dec[handles.sel]), 250n);
  assertEq("ge(250>=100)", toBig(dec[handles.ge]), 1n);

  // --- Step 4: operator pull/push + silent zero ---
  console.log("[step4] operator deposit/withdraw + silent-zero");
  const probeBefore = await probeOperator(account.address, spike);
  console.log(
    `  isOperator raw words=${probeBefore.words} firstBool=${probeBefore.firstBool} raw=${probeBefore.raw.slice(0, 66)}`,
  );
  if (!probeBefore.firstBool) {
    const until = BigInt(Math.floor(Date.now() / 1000) + 1800);
    await write("cusdc-setOperator", {
      address: CUSDC,
      abi: cusdcAbi as never,
      functionName: "setOperator",
      args: [spike, until],
    });
  }

  const enc200 = await sdk.encrypt({
    values: [{ value: 200_000_000n, type: "euint64" }],
    contractAddress: spike,
    userAddress: account.address,
  });
  await write("spike-deposit-200", {
    address: spike,
    abi: spikeAbi as never,
    functionName: "deposit",
    args: [enc200.encryptedValues[0], enc200.inputProof],
  });
  const recv1 = (await read({
    address: spike,
    abi: spikeAbi as never,
    functionName: "getReceived",
  })) as Hex;
  const dRecv1 = await userDecrypt([{ encryptedValue: recv1, contractAddress: spike }]);
  assertEq("received after deposit 200", toBig(dRecv1[recv1]), 200_000_000n);

  await write("spike-withdrawAll", {
    address: spike,
    abi: spikeAbi as never,
    functionName: "withdrawAll",
    args: [account.address],
  });
  const balAfterWithdrawHandle = (await read({
    address: CUSDC,
    abi: cusdcAbi as never,
    functionName: "confidentialBalanceOf",
    args: [account.address],
  })) as Hex;
  const dBal2 = await userDecrypt([
    { encryptedValue: balAfterWithdrawHandle, contractAddress: CUSDC },
  ]);
  assertEq(
    "cUSDC balance after withdrawAll (back to after-wrap)",
    toBig(dBal2[balAfterWithdrawHandle]),
    balAfterWrap,
  );

  const encHuge = await sdk.encrypt({
    values: [{ value: 999_000_000_000n, type: "euint64" }],
    contractAddress: spike,
    userAddress: account.address,
  });
  await write("spike-deposit-huge-silentzero", {
    address: spike,
    abi: spikeAbi as never,
    functionName: "deposit",
    args: [encHuge.encryptedValues[0], encHuge.inputProof],
  });
  const recv2 = (await read({
    address: spike,
    abi: spikeAbi as never,
    functionName: "getReceived",
  })) as Hex;
  const dRecv2 = await userDecrypt([{ encryptedValue: recv2, contractAddress: spike }]);
  assertEq("received after huge deposit (silent zero)", toBig(dRecv2[recv2]), 0n);

  // --- Step 5: public decrypt ebool + checkSignatures ---
  console.log("[step5] public decrypt ebool");
  await write("spike-requestBit", {
    address: spike,
    abi: spikeAbi as never,
    functionName: "requestBit",
    args: [],
  });
  const pub = await sdk.decryption.decryptPublicValues([handles.ge]);
  const clearGe = toBig(
    (pub as unknown as { clearValues: Record<string, unknown> }).clearValues[handles.ge],
  );
  assertEq("public ge clear", clearGe, 1n);
  const abiEncoded = (pub as unknown as { abiEncodedClearValues: Hex }).abiEncodedClearValues;
  const proof = (pub as unknown as { decryptionProof: Hex }).decryptionProof;
  console.log(`  abiEncoded=${abiEncoded} proofLen=${proof.length}`);

  // Tamper check: wrong cleartext with real proof must revert.
  const wrongClear = encodeAbiParameters([{ type: "bool" }], [false]);
  let tamperReverted = false;
  try {
    const h = await walletClient.writeContract({
      account,
      address: spike,
      abi: spikeAbi,
      functionName: "finalizeBit",
      args: [wrongClear, proof],
    } as never);
    const r = await publicClient.waitForTransactionReceipt({ hash: h });
    tamperReverted = r.status !== "success";
    console.log(`  tamper finalize tx ${h} status=${r.status} (reverted=${tamperReverted})`);
  } catch (e) {
    tamperReverted = true;
    console.log(`  tamper finalize threw (reverted): ${(e as Error).message.slice(0, 200)}`);
  }
  if (!tamperReverted) throw new Error("ASSERT FAIL tamper finalize should have reverted");
  console.log("  ok tamper finalize reverted");

  await write("spike-finalizeBit", {
    address: spike,
    abi: spikeAbi as never,
    functionName: "finalizeBit",
    args: [abiEncoded, proof],
  });
  const bitResult = (await read({
    address: spike,
    abi: spikeAbi as never,
    functionName: "bitResult",
  })) as boolean;
  const bitFinalized = (await read({
    address: spike,
    abi: spikeAbi as never,
    functionName: "bitFinalized",
  })) as boolean;
  assertEq("bitResult", bitResult, true);
  assertEq("bitFinalized", bitFinalized, true);

  console.log("[spike] ALL PASS");
  console.log(
    JSON.stringify(
      { spike, txs, gas, relayer: bscTestnet.relayerUrl, cusdc: CUSDC, deployer: account.address },
      null,
      2,
    ),
  );
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("[spike] FAIL:", e instanceof Error ? (e.stack ?? e.message) : e);
    process.exit(1);
  });
