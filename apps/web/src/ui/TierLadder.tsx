const TIERS = [
  { limitLabel: "100 cUSDC", thresholdLabel: "Start", score: 0, width: 38 },
  { limitLabel: "250 cUSDC", thresholdLabel: "100 pts", score: 100, width: 58 },
  { limitLabel: "600 cUSDC", thresholdLabel: "300 pts", score: 300, width: 78 },
  { limitLabel: "1,500 cUSDC", thresholdLabel: "600 pts", score: 600, width: 100 },
] as const;

export default function TierLadder({ mode, score }: { mode: "observer" | "mine"; score?: number }) {
  if (mode === "observer") {
    return (
      <div className="tier-ladder" role="img" aria-label="Credit tiers, sealed in Observer view">
        <p className="label">Limit tiers</p>
        {TIERS.map((t) => (
          <div key={t.limitLabel} className="tier-row">
            <span className="tier-rule" style={{ width: `${t.width}%` }} />
            <span className="tier-limit">{t.limitLabel}</span>
            <span className="tier-threshold">{t.thresholdLabel}</span>
          </div>
        ))}
        <p className="tier-sealed">Marker sealed — switch to My view to see your tier.</p>
      </div>
    );
  }

  const s = score ?? 0;
  let current = 0;
  TIERS.forEach((t, i) => {
    if (s >= t.score) current = i;
  });
  const next = TIERS[current + 1];
  let nextText: string;
  if (!next) {
    nextText = "Top tier — 1,500 cUSDC";
  } else {
    const reps = Math.ceil((next.score - s) / 100);
    nextText = `Next: ${reps} more on-time repayment${reps === 1 ? "" : "s"} to ${next.limitLabel}`;
  }

  return (
    <div className="tier-ladder" role="img" aria-label="Your credit tiers">
      <p className="label">Limit tiers</p>
      {TIERS.map((t, i) => (
        <div key={t.limitLabel} className={`tier-row${i === current ? " tier-current" : ""}`}>
          <span className="tier-rule" style={{ width: `${t.width}%` }}>
            {i === current ? <span className="tier-marker" aria-hidden="true" /> : null}
          </span>
          <span className="tier-limit">{t.limitLabel}</span>
          <span className="tier-threshold">{t.thresholdLabel}</span>
        </div>
      ))}
      <p className="tier-next">{nextText}</p>
    </div>
  );
}
