import { addresses } from "@veilline/contracts/abi/addresses";

/** Mirrors packages/contracts/contracts/lib/CreditRules.sol (asserted in tests). */
export const CREDIT = {
  MIN_TERM: 60,
  MAX_TERM: 604800,
  GRACE: 60,
  FEE_BPS: 100,
  BPS: 10000,
  STARTER_LIMIT: 100_000_000n,
  REDUCED_STARTER_LIMIT: 25_000_000n,
  TIER1_SCORE: 100,
  TIER1_LIMIT: 250_000_000n,
  TIER2_SCORE: 300,
  TIER2_LIMIT: 600_000_000n,
  TIER3_SCORE: 600,
  TIER3_LIMIT: 1_500_000_000n,
  SCORE_PER_REPAY: 100,
  MIN_SCORE_PRINCIPAL: 10_000_000n,
  ACTIVITY_CAP: 20,
  PREFERRED_FEE_BPS: 75,
  DRAW_COOLDOWN: 60,
  POINTS_CAP_PRINCIPAL: 100_000_000n,
  FACTORY_MAX_INVOICE: 1_500_000_000n,
} as const;

export const TERM_OPTIONS = [
  { seconds: 60, label: "60s" },
  { seconds: 3600, label: "1h" },
  { seconds: 86400, label: "1d" },
  { seconds: 604800, label: "7d" },
] as const;

export const CHAIN = {
  id: 97,
  name: "BNB Smart Chain Testnet",
  hexId: "0x61",
  explorer: "https://testnet.bscscan.com",
} as const;

export { addresses };

/** Live pool: V2 (passport eligibility + merchant checkout). V1 stays deployed and documented. */
export const POOL_ADDRESS = addresses.veillinePoolV2 as `0x${string}`;
export const POOL_V1_ADDRESS = addresses.veillinePool as `0x${string}`;

/** Demo merchant (founder wallet) that seeded the /shop invoices via live-run-v2. */
export const DEMO_MERCHANT = "0xDbFe5c4d0256D2459bB216caB905999Ca41bE349" as `0x${string}`;

/** Demo shop catalogue. Invoice ids/amounts/statuses are read from chain 97 at runtime. */
export const DEMO_INVOICE_GROUPS = [
  {
    product: "Desk Lamp",
    blurb: "Warm task light for late-night builds.",
    // 1-3 sold in the live demo runs; 10-12 are the restock so a fresh borrower can always buy one.
    invoiceIds: [10, 11, 12],
  },
  {
    product: "Field Keyboard",
    blurb: "Low-profile mechanical keyboard.",
    invoiceIds: [4, 5, 6],
  },
  {
    product: "Studio Headphones",
    blurb: "Over-ear studio cans, sealed pricing on final debt.",
    invoiceIds: [7, 8, 9],
  },
] as const;
export const CUSDC_ADDRESS = addresses.cusdcMock as `0x${string}`;
export const USDCMOCK_ADDRESS = addresses.usdcMock as `0x${string}`;

/** Live proof anchors (deploy + T02 spike). External runs land in docs/proof.json (T18). */
export const PROOF = {
  deployTx: "0x4296dc53237c3c56fbb56016a455473a0d9dd65b7aeec5990e112667a7faf455", // VeillinePoolV2
  spikeFinalizeTx: "0xd737a0257c187453a7062cc7ea7d5ca3cde9d9a6794cebdaa54782b7844a0eac",
  sourcify: `https://sourcify.dev/server/repo-ui/97/${POOL_ADDRESS}`,
} as const;

export const RPC_PRIMARY =
  import.meta.env.VITE_BSC_TESTNET_RPC_URL || "https://bsc-testnet-rpc.publicnode.com";
export const RPC_FALLBACK =
  import.meta.env.VITE_BSC_TESTNET_RPC_FALLBACK_URL ||
  "https://data-seed-prebsc-1-s1.bnbchain.org:8545";
