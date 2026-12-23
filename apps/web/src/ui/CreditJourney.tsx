const TIERS = [
  { limitLabel: "100 cUSDC", thresholdLabel: "Start", score: 0 },
  { limitLabel: "250 cUSDC", thresholdLabel: "100 pts", score: 100 },
  { limitLabel: "600 cUSDC", thresholdLabel: "300 pts", score: 300 },
  { limitLabel: "1,500 cUSDC", thresholdLabel: "600 pts", score: 600 },
] as const;

export default function CreditJourney({
  mode,
  score,
}: {
  mode: "observer" | "mine";
  score?: number;
}) {
  if (mode === "observer" || score === undefined) {
    return (
      <div className="journey" role="img" aria-label="Credit journey, sealed in Observer view">
        <p className="label">Credit journey</p>
        <div className="journey-track">
          <span className="journey-line" aria-hidden="true" />
          {TIERS.map((t) => (
            <span key={t.limitLabel} className="journey-node journey-sealed">
              <span className="journey-dot" aria-hidden="true" />
              <span className="journey-limit">{t.limitLabel}</span>
              <span className="journey-threshold">Sealed marker</span>
            </span>
          ))}
        </div>
        <p className="tier-sealed">Marker sealed — switch to My view to see your tier.</p>
      </div>
    );
  }

  let current = 0;
  TIERS.forEach((t, i) => {
    if (score >= t.score) current = i;
  });
  const progress = (current / (TIERS.length - 1)) * 100;

  return (
    <div className="journey" role="img" aria-label="Your credit journey">
      <p className="label">Credit journey</p>
      <div className="journey-track">
        <span className="journey-line" aria-hidden="true" />
        <span className="journey-progress" style={{ width: `${progress}%` }} aria-hidden="true" />
        {TIERS.map((t, i) => (
          <span
            key={t.limitLabel}
            className={`journey-node${i === current ? " journey-current" : ""}${
              i < current ? " journey-done" : ""
            }`}
          >
            <span className="journey-dot" aria-hidden="true" />
            <span className="journey-limit">{t.limitLabel}</span>
            <span className="journey-threshold">{t.thresholdLabel}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
