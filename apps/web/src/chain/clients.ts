import { type Address, createPublicClient, defineChain, fallback, type Hex, http } from "viem";
import { CHAIN, RPC_FALLBACK, RPC_PRIMARY } from "../config.ts";

export const bscTestnetChain = defineChain({
  id: CHAIN.id,
  name: CHAIN.name,
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: {
    default: { http: [RPC_PRIMARY] },
    public: { http: [RPC_PRIMARY, RPC_FALLBACK] },
  },
  blockExplorers: {
    default: { name: "BscScan", url: CHAIN.explorer },
  },
  testnet: true,
});

export const publicClient = createPublicClient({
  chain: bscTestnetChain,
  transport: fallback([http(RPC_PRIMARY), http(RPC_FALLBACK)]),
});

export function explorerTxUrl(hash: Hex): string {
  return `${CHAIN.explorer}/tx/${hash}`;
}

export function explorerAddressUrl(address: Address | string): string {
  return `${CHAIN.explorer}/address/${address}`;
}

/** 6-decimal cUSDC formatting: at least 2 decimal places, thousands separators. */
export function formatUsdc6(value: bigint): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / 1_000_000n;
  const frac = (abs % 1_000_000n).toString().padStart(6, "0");
  let fracTrimmed = frac.replace(/0+$/, "");
  if (fracTrimmed.length < 2) fracTrimmed = fracTrimmed.padEnd(2, "0");
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${wholeStr}.${fracTrimmed}`;
}

/** Parse a decimal cUSDC string (max 6 dp) into base units. Null when invalid. */
export function parseUsdc6(input: string): bigint | null {
  const t = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,6})?$/.test(t)) return null;
  const parts = t.split(".");
  const whole = parts[0];
  const frac = parts[1] ?? "";
  if (whole === undefined) return null;
  const fracPadded = frac.padEnd(6, "0");
  try {
    return BigInt(whole) * 1_000_000n + BigInt(fracPadded || "0");
  } catch {
    return null;
  }
}

export function shortAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function shortHandle(handle: string): string {
  if (handle.length <= 14) return handle;
  return `${handle.slice(0, 6)}…${handle.slice(-4)}`;
}

/** Human countdown from a seconds delta. Negative/zero reads "Past due". */
export function formatCountdown(deltaSeconds: number): string {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return "Past due";
  const s = Math.floor(deltaSeconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}
