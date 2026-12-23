import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  formatCountdown,
  formatUsdc6,
  parseUsdc6,
  shortAddress,
  shortHandle,
} from "../src/chain/clients.ts";
import {
  classifyError,
  ERROR_COPY,
  isRetryableDecryptError,
  normalizeClearValue,
} from "../src/chain/errors.ts";
import { isUnrecognizedChainError } from "../src/chain/wallet.ts";
import { CREDIT } from "../src/config.ts";

describe("formatUsdc6 / parseUsdc6", () => {
  it("formats with at least two decimals and separators", () => {
    expect(formatUsdc6(0n)).toBe("0.00");
    expect(formatUsdc6(100_000_000n)).toBe("100.00");
    expect(formatUsdc6(1_500_000_000n)).toBe("1,500.00");
    expect(formatUsdc6(25_250_000n)).toBe("25.25");
    expect(formatUsdc6(1n)).toBe("0.000001");
    expect(formatUsdc6(123_456_789n)).toBe("123.456789");
  });

  it("round-trips valid inputs and rejects invalid ones", () => {
    expect(parseUsdc6("1.5")).toBe(1_500_000n);
    expect(parseUsdc6("0.000001")).toBe(1n);
    expect(parseUsdc6("1,234.56")).toBe(1_234_560_000n);
    expect(parseUsdc6("abc")).toBeNull();
    expect(parseUsdc6("")).toBeNull();
    expect(parseUsdc6("-1")).toBeNull();
    expect(parseUsdc6("1.1234567")).toBeNull();
  });
});

describe("short helpers + countdown", () => {
  it("shortens addresses and handles", () => {
    expect(shortAddress("0x1234567890abcdef1234567890abcdef12345678")).toBe("0x1234…5678");
    expect(shortHandle("0x00000000000000000000000000000000000000000000000000000000abcdef01")).toBe(
      "0x0000…ef01",
    );
  });

  it("formats countdowns", () => {
    expect(formatCountdown(90061)).toBe("1d 1h");
    expect(formatCountdown(3661)).toBe("1h 1m");
    expect(formatCountdown(125)).toBe("2m 5s");
    expect(formatCountdown(30)).toBe("30s");
    expect(formatCountdown(0)).toBe("Past due");
    expect(formatCountdown(-5)).toBe("Past due");
  });
});

describe("isUnrecognizedChainError", () => {
  it("accepts code 4902", () => {
    expect(isUnrecognizedChainError(Object.assign(new Error("unknown"), { code: 4902 }))).toBe(
      true,
    );
  });

  it("accepts wrapped -32603 with unrecognized-chain message in data.originalError", () => {
    const err = {
      code: -32603,
      message: 'Unrecognized chain ID "0x61".',
      data: {
        originalError: {
          message: 'Unrecognized chain ID "0x61". Try adding the chain first.',
        },
      },
    };
    expect(isUnrecognizedChainError(err)).toBe(true);
  });

  it("rejects unrelated wallet errors", () => {
    expect(
      isUnrecognizedChainError(Object.assign(new Error("User rejected"), { code: 4001 })),
    ).toBe(false);
    expect(isUnrecognizedChainError(new Error("insufficient funds"))).toBe(false);
  });
});

describe("classifyError (DESIGN §6 copy)", () => {
  it("maps user rejection (4001) to rejected copy", () => {
    const out = classifyError(Object.assign(new Error("user rejected"), { code: 4001 }));
    expect(out.kind).toBe("rejected");
    expect(out.message).toBe(ERROR_COPY.rejected);
  });

  it("maps ACL refusals to owner-only copy, non-retryable", () => {
    const out = classifyError(new Error("User 0xabc is not authorized to decrypt handle 0xdef"));
    expect(out.kind).toBe("acl");
    expect(out.message).toBe(ERROR_COPY.acl);
    expect(out.retryable).toBe(false);
  });

  it("maps relayer timeouts to retryable relayer copy", () => {
    const out = classifyError(new Error("relayer timeout after 500"));
    expect(out.kind).toBe("relayer");
    expect(out.retryable).toBe(true);
  });

  it("retry policy: transient yes, ACL no", () => {
    expect(isRetryableDecryptError(new Error("request failed with 503"))).toBe(true);
    expect(isRetryableDecryptError(new Error("User not entitled to decrypt"))).toBe(false);
    expect(normalizeClearValue(true)).toBe(1n);
    expect(normalizeClearValue(42n)).toBe(42n);
    expect(normalizeClearValue("7")).toBe(7n);
  });
});

describe("web constants mirror CreditRules.sol", () => {
  const sol = readFileSync(
    new URL("../../../packages/contracts/contracts/lib/CreditRules.sol", import.meta.url),
    "utf8",
  );
  const num = (name: string): bigint => {
    const m = sol.match(new RegExp(`${name}\\s*=\\s*([\\d_]+)`));
    if (!m?.[1]) throw new Error(`constant ${name} not found in CreditRules.sol`);
    return BigInt(m[1].replace(/_/g, ""));
  };

  it("matches every mirrored constant", () => {
    expect(BigInt(CREDIT.MIN_TERM)).toBe(num("MIN_TERM"));
    expect(BigInt(CREDIT.GRACE)).toBe(num("GRACE"));
    expect(BigInt(CREDIT.FEE_BPS)).toBe(num("FEE_BPS"));
    expect(CREDIT.STARTER_LIMIT).toBe(num("STARTER_LIMIT"));
    expect(CREDIT.REDUCED_STARTER_LIMIT).toBe(num("REDUCED_STARTER_LIMIT"));
    expect(BigInt(CREDIT.TIER1_SCORE)).toBe(num("TIER1_SCORE"));
    expect(CREDIT.TIER1_LIMIT).toBe(num("TIER1_LIMIT"));
    expect(CREDIT.TIER2_LIMIT).toBe(num("TIER2_LIMIT"));
    expect(CREDIT.TIER3_LIMIT).toBe(num("TIER3_LIMIT"));
    expect(BigInt(CREDIT.SCORE_PER_REPAY)).toBe(num("SCORE_PER_REPAY"));
    expect(CREDIT.MIN_SCORE_PRINCIPAL).toBe(num("MIN_SCORE_PRINCIPAL"));
    expect(BigInt(CREDIT.PREFERRED_FEE_BPS)).toBe(num("PREFERRED_FEE_BPS"));
    expect(BigInt(CREDIT.DRAW_COOLDOWN)).toBe(num("DRAW_COOLDOWN"));
    expect(CREDIT.POINTS_CAP_PRINCIPAL).toBe(num("POINTS_CAP_PRINCIPAL"));
    expect(CREDIT.FACTORY_MAX_INVOICE).toBe(num("FACTORY_MAX_INVOICE"));
  });
});
