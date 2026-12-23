import type { Address } from "viem";
import { formatUsdc6, shortAddress } from "../chain/clients.ts";
import Button from "./Button.tsx";

export function tierName(score: number): string {
  if (score >= 600) return "Premium";
  if (score >= 300) return "Established";
  if (score >= 100) return "Building";
  return "Starter";
}

export default function PassportCard({
  mode,
  address,
  score,
  limit,
  loading,
  eligibilityChecks,
  lastEligibilityPassed,
  eligibilityPending,
  onVerify,
  verifying,
}: {
  mode: "observer" | "mine";
  address: Address | null;
  score?: number;
  limit?: bigint;
  loading?: boolean;
  eligibilityChecks: number;
  lastEligibilityPassed: boolean;
  eligibilityPending: boolean;
  onVerify?: () => void;
  verifying?: boolean;
}) {
  // Observer always sees sealed bars. In My view the last decrypted values stay on screen while a
  // refresh is in flight; "Decrypting…" only shows before anything has been decrypted.
  const sealedBar = (wide: boolean) => (
    <span className="passport-sealed">
      <span
        className={wide ? "passport-bar passport-bar-wide" : "passport-bar"}
        aria-hidden="true"
      />
      <span className="passport-sealed-note">Sealed</span>
    </span>
  );
  return (
    <section className="passport" aria-labelledby="passport-heading">
      <div className="passport-top">
        <span className="passport-brand">veilline</span>
        <span className="passport-chip">◈ Private passport</span>
      </div>
      <h2 id="passport-heading" className="passport-title">
        Credit passport
      </h2>
      <p className="passport-holder">
        {address ? shortAddress(address) : "—"} · BNB Smart Chain Testnet
      </p>

      <div className="passport-figures">
        <div>
          <span className="passport-figure-label">Credit score</span>
          {mode === "observer" ? (
            sealedBar(true)
          ) : score !== undefined ? (
            <span className="passport-figure">{score} pts</span>
          ) : loading ? (
            <span className="passport-figure decrypt-loading">Decrypting…</span>
          ) : (
            sealedBar(true)
          )}
        </div>
        <div>
          <span className="passport-figure-label">Credit line</span>
          {mode === "observer" ? (
            sealedBar(true)
          ) : limit !== undefined ? (
            <span className="passport-figure">{formatUsdc6(limit)} cUSDC</span>
          ) : loading ? (
            <span className="passport-figure decrypt-loading">Decrypting…</span>
          ) : (
            sealedBar(true)
          )}
        </div>
        <div>
          <span className="passport-figure-label">Tier</span>
          {mode === "observer" ? (
            sealedBar(false)
          ) : score !== undefined ? (
            <span className="passport-figure passport-tier">{tierName(score)}</span>
          ) : loading ? (
            <span className="passport-figure decrypt-loading">Decrypting…</span>
          ) : (
            sealedBar(false)
          )}
        </div>
      </div>

      <div className="passport-foot">
        {mode === "mine" && onVerify ? (
          <Button
            className="passport-verify"
            onClick={onVerify}
            disabled={verifying || eligibilityPending}
          >
            {verifying ? "Checking…" : "Verify eligibility · 300 pts / 400 cUSDC"}
          </Button>
        ) : (
          <span className="passport-foot-note">
            Mer­chants can verify eligibility without reading this file.
          </span>
        )}
        {mode === "mine" && eligibilityChecks > 0 ? (
          <span className="passport-verdict">
            {lastEligibilityPassed ? "✓ Last verdict: eligible" : "Last verdict: not yet eligible"}
            {" · "}
            {eligibilityChecks} check{eligibilityChecks === 1 ? "" : "s"} on file
          </span>
        ) : null}
      </div>
    </section>
  );
}
