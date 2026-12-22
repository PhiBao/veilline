import { ZamaSDK } from "@zama-fhe/sdk";
import { bscTestnet } from "@zama-fhe/sdk/chains";
import { createConfig } from "@zama-fhe/sdk/viem";
import { web } from "@zama-fhe/sdk/web";
import type { Address, Hex, WalletClient } from "viem";
import { RPC_PRIMARY } from "../config.ts";
import { publicClient } from "./clients.ts";
import { isRetryableDecryptError, normalizeClearValue } from "./errors.ts";

const sdkCache = new Map<string, unknown>();

function getSdk(walletClient: WalletClient, address: Address): InstanceType<typeof ZamaSDK> {
  const key = address.toLowerCase();
  const cached = sdkCache.get(key) as InstanceType<typeof ZamaSDK> | undefined;
  if (cached) return cached;
  const sdk = new ZamaSDK(
    createConfig({
      // Override the preset network (bsc-testnet.bnbchain.org) with our CSP-allowed primary RPC:
      // the SDK makes internal reads against chain.network, which production CSP would block.
      chains: [{ ...bscTestnet, network: RPC_PRIMARY }],
      publicClient: publicClient as never,
      walletClient: walletClient as never,
      relayers: { [bscTestnet.id]: web() },
    }),
  );
  sdkCache.set(key, sdk);
  return sdk;
}

async function withRetry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fn();
    } catch (e) {
      lastError = e;
      if (!isRetryableDecryptError(e) || attempt === 2) throw e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(label);
}

export async function ensurePermits(
  walletClient: WalletClient,
  address: Address,
  contracts: readonly Address[],
): Promise<void> {
  const sdk = getSdk(walletClient, address);
  await withRetry("grantPermit", () => sdk.permits.grantPermit([...contracts]));
}

export async function encryptAmount(
  walletClient: WalletClient,
  address: Address,
  value: bigint,
  contractAddress: Address,
): Promise<{ handle: Hex; inputProof: Hex }> {
  const sdk = getSdk(walletClient, address);
  const result = await withRetry("encrypt", () =>
    sdk.encrypt({
      values: [{ value, type: "euint64" }],
      contractAddress,
      userAddress: address,
    }),
  );
  const handle = (result.encryptedValues[0] ?? "") as Hex;
  if (!handle) throw new Error("Encryption returned no handle.");
  return { handle, inputProof: result.inputProof as Hex };
}

export async function userDecrypt(
  walletClient: WalletClient,
  address: Address,
  pairs: readonly { encryptedValue: Hex; contractAddress: Address }[],
): Promise<Record<Hex, bigint>> {
  const sdk = getSdk(walletClient, address);
  const plain = pairs.filter((p) => p.encryptedValue !== (`0x${"0".repeat(64)}` as Hex));
  const out: Record<Hex, bigint> = {};
  for (const p of pairs) {
    if (!plain.includes(p)) out[p.encryptedValue] = 0n;
  }
  if (plain.length === 0) return out;
  await ensurePermits(walletClient, address, [...new Set(plain.map((p) => p.contractAddress))]);
  const result = await withRetry("userDecrypt", () => sdk.decryption.decryptValues(plain as never));
  const record = result as unknown as Record<string, unknown>;
  for (const p of plain) {
    out[p.encryptedValue] = normalizeClearValue(record[p.encryptedValue]);
  }
  return out;
}

export interface PublicDecryptResult {
  clearValues: Record<Hex, bigint>;
  abiEncodedClearValues: Hex;
  decryptionProof: Hex;
}

export async function publicDecrypt(
  walletClient: WalletClient,
  address: Address,
  handles: readonly Hex[],
): Promise<PublicDecryptResult> {
  const sdk = getSdk(walletClient, address);
  const result = (await withRetry("publicDecrypt", () =>
    sdk.decryption.decryptPublicValues([...handles]),
  )) as unknown as {
    clearValues: Record<string, unknown>;
    abiEncodedClearValues: Hex;
    decryptionProof: Hex;
  };
  const clearValues: Record<Hex, bigint> = {};
  for (const h of handles) {
    clearValues[h] = normalizeClearValue(result.clearValues[h]);
  }
  return {
    clearValues,
    abiEncodedClearValues: result.abiEncodedClearValues,
    decryptionProof: result.decryptionProof,
  };
}
