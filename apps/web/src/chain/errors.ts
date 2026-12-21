export type AppErrorKind =
  | "no-wallet"
  | "wrong-network"
  | "rejected"
  | "rpc"
  | "relayer"
  | "acl"
  | "no-funds"
  | "too-early"
  | "pending"
  | "invalid-term"
  | "unknown";

export interface ClassifiedError {
  kind: AppErrorKind;
  message: string;
  retryable: boolean;
}

export const ERROR_COPY = {
  noWallet: "This app needs an injected EVM wallet (MetaMask, Binance Wallet, OKX Wallet).",
  rejected: "Transaction rejected in wallet.",
  wrongNetwork: "Switch to BNB Smart Chain Testnet (97) to continue.",
  rpc: "Network busy. Check your connection and retry.",
  relayer: "Decryption is taking longer than usual. Your transaction is safe onchain — retry.",
  acl: "This wallet can't decrypt that handle — only the owner can.",
  noFunds: "No funds moved — check your cUSDC balance.",
  pending: "Finish the pending check first.",
} as const;

function errorCode(e: unknown): number | undefined {
  if (e && typeof e === "object" && "code" in e) {
    const c = (e as { code?: unknown }).code;
    // viem wraps cause errors; also inspect nested cause recursively (depth-limited).
    if (typeof c === "number") return c;
  }
  return undefined;
}

function errorText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}

function nestedCause(e: unknown, depth = 0): unknown {
  if (depth > 3 || !e || typeof e !== "object") return e;
  const cause = (e as { cause?: unknown }).cause;
  return cause ? nestedCause(cause, depth + 1) : e;
}

/** Pure classifier: maps wallet/provider/contract/SDK errors to user copy. */
export function classifyError(input: unknown): ClassifiedError {
  const e = nestedCause(input);
  const code = errorCode(e) ?? errorCode(input);
  const text = errorText(e).toLowerCase();
  if (code === 4001 || text.includes("user rejected") || text.includes("user denied")) {
    return { kind: "rejected", message: ERROR_COPY.rejected, retryable: true };
  }
  if (
    text.includes("not authorized") ||
    text.includes("not entitled") ||
    text.includes("acl") ||
    text.includes("is not allowed") ||
    text.includes("sender not allowed")
  ) {
    return { kind: "acl", message: ERROR_COPY.acl, retryable: false };
  }
  if (
    text.includes("timeout") ||
    text.includes("timed out") ||
    text.includes("relayer") ||
    /\b(404|500|502|503|504)\b/.test(text) ||
    text.includes("network") ||
    text.includes("fetch failed")
  ) {
    return {
      kind:
        text.includes("relayer") || text.includes("timeout") || text.includes("timed out")
          ? "relayer"
          : "rpc",
      message:
        text.includes("relayer") || text.includes("timeout") ? ERROR_COPY.relayer : ERROR_COPY.rpc,
      retryable: true,
    };
  }
  if (text.includes("insufficient funds") || text.includes("exceeds balance")) {
    return { kind: "no-funds", message: ERROR_COPY.noFunds, retryable: false };
  }
  return {
    kind: "unknown",
    message: errorText(e).slice(0, 240) || "Something went wrong. Retry.",
    retryable: true,
  };
}

/** Retry policy for Zama relayer calls: transient failures only, never ACL refusals. */
export function isRetryableDecryptError(e: unknown): boolean {
  const text = errorText(nestedCause(e)).toLowerCase();
  if (text.includes("not entitled") || text.includes("acl") || text.includes("not authorized"))
    return false;
  return (
    text.includes("timeout") ||
    text.includes("timed out") ||
    text.includes("relayer") ||
    text.includes("network") ||
    text.includes("fetch failed") ||
    /\b(404|500|502|503|504)\b/.test(text)
  );
}

export function normalizeClearValue(value: unknown): bigint {
  if (typeof value === "boolean") return value ? 1n : 0n;
  if (typeof value === "bigint") return value;
  if (typeof value === "number" || typeof value === "string") return BigInt(value);
  throw new Error(`missing decrypted value: ${String(value)}`);
}
