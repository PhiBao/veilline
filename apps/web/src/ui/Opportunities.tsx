import { Link } from "wouter";

export default function Opportunities({ score }: { score?: number }) {
  const preferred = score !== undefined && score >= 100;
  return (
    <section aria-labelledby="opportunities-heading" className="opportunities">
      <h2 id="opportunities-heading" className="label" style={{ textTransform: "uppercase" }}>
        Your opportunities
      </h2>
      <div className="opp-grid">
        <article className="opp-card">
          <p className="opp-status opp-open">Available</p>
          <h3>Everyday credit</h3>
          <p>Draw against your encrypted line, 100 → 1,500 cUSDC as you repay on time.</p>
          <a className="btn btn-secondary btn-small" href="#actions">
            Draw or repay
          </a>
        </article>
        <article className="opp-card">
          <p className="opp-status opp-open">Available</p>
          <h3>Merchant checkout</h3>
          <p>Pay a merchant from your credit line. They learn “eligible” — never your file.</p>
          <Link className="btn btn-small" href="/shop">
            Spend privately
          </Link>
        </article>
        <article className="opp-card">
          <p className={`opp-status ${preferred ? "opp-open" : "opp-locked"}`}>
            {preferred ? "Active" : "Locked"}
          </p>
          <h3>Preferred pricing</h3>
          <p>
            {preferred
              ? "Your draws price at the encrypted-preferred 0.75% fee."
              : "Reach 100 pts to unlock the 0.75% preferred fee (standard is 1%)."}
          </p>
          {score === undefined ? <p className="field-help">Switch to My view to check.</p> : null}
        </article>
      </div>
    </section>
  );
}
