import { describe, expect, it } from "vitest";
import { needsApproval, TEST_TOKEN_STEPS } from "../src/flows/testToken.ts";

describe("test token flow helpers", () => {
  it("needs approval only when allowance is short", () => {
    expect(needsApproval(0n, 100n)).toBe(true);
    expect(needsApproval(99n, 100n)).toBe(true);
    expect(needsApproval(100n, 100n)).toBe(false);
    expect(needsApproval(200n, 100n)).toBe(false);
  });

  it("exposes mint/approve/wrap/decrypt steps in order", () => {
    expect(TEST_TOKEN_STEPS.map((s) => s.id)).toEqual(["mint", "approve", "wrap", "decrypt"]);
  });
});
