import { describe, expect, it } from "vitest";
import type { AccountView } from "../src/chain/contracts.ts";
import { validateDefaultEligible } from "../src/flows/default.ts";

const ZERO = `0x${"0".repeat(64)}` as AccountView["score"];

function view(over: Partial<AccountView>): AccountView {
  return {
    opened: true,
    repaidCount: 0,
    defaultCount: 0,
    loanActive: true,
    repayPending: false,
    defaultPending: false,
    dueDate: 1000n,
    drawTime: 940n,
    repaySubmittedAt: 0n,
    score: ZERO,
    creditLimit: ZERO,
    deposit: ZERO,
    debt: ZERO,
    principal: ZERO,
    lastWithdrawn: ZERO,
    pendingClosedBit: ZERO,
    pendingDefaultBit: ZERO,
    merchantPending: false,
    eligibilityPending: false,
    nextDrawAt: 0n,
    pendingInvoiceId: 0n,
    lastEligibilityPassed: false,
    lastEligibilityAt: 0n,
    eligibilityChecks: 0,
    pendingMerchantBit: ZERO,
    pendingEligibilityBit: ZERO,
    ...over,
  };
}

describe("validateDefaultEligible", () => {
  it("rejects unopened and loan-free views", () => {
    expect(validateDefaultEligible(null, 5000).eligible).toBe(false);
    expect(validateDefaultEligible(view({ opened: false }), 5000).eligible).toBe(false);
    expect(validateDefaultEligible(view({ loanActive: false }), 5000).eligible).toBe(false);
  });

  it("rejects pending flows", () => {
    expect(validateDefaultEligible(view({ repayPending: true }), 5000).eligible).toBe(false);
    expect(validateDefaultEligible(view({ defaultPending: true }), 5000).eligible).toBe(false);
  });

  it("boundary: due+grace is too early, one second later is eligible", () => {
    // dueDate=1000, GRACE=60 -> eligible only when now > 1060
    expect(validateDefaultEligible(view({}), 1000).eligible).toBe(false);
    expect(validateDefaultEligible(view({}), 1060).eligible).toBe(false);
    expect(validateDefaultEligible(view({}), 1061).eligible).toBe(true);
  });
});
