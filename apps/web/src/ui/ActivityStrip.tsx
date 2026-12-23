import { useCallback, useEffect, useState } from "react";
import { explorerAddressUrl, shortAddress } from "../chain/clients.ts";
import { type Activity, readRecentActivity } from "../chain/contracts.ts";

const KIND_LABELS: Record<number, string> = {
  1: "Deposited",
  2: "Withdrawn",
  3: "Loan opened",
  4: "Loan repaid",
  5: "Repay partial",
  6: "Default check requested",
  7: "Default check cleared",
  8: "Loan defaulted",
  9: "Merchant paid",
  10: "Merchant not eligible",
  11: "Eligibility checked",
};

function timeLabel(sec: bigint): string {
  return new Date(Number(sec) * 1000).toISOString().slice(11, 16);
}

export default function ActivityStrip({ limit = 8 }: { limit?: number }) {
  const [items, setItems] = useState<Activity[]>([]);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setItems(await readRecentActivity());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(t);
  }, [refresh]);

  return (
    <section className="activity-strip" aria-labelledby="activity-heading">
      <h2 id="activity-heading" className="label" style={{ textTransform: "uppercase" }}>
        Public activity
      </h2>
      {failed ? (
        <p className="field-help">Could not load public activity right now.</p>
      ) : items.length === 0 ? (
        <p className="field-help">No public activity yet — the ledger is blank.</p>
      ) : (
        <ol className="activity-list">
          {items.slice(0, limit).map((a, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: ring-buffer events have no stable unique id; list is a sliding window
            <li key={`${a.timestamp}-${a.account}-${i}`} className="activity-row">
              <span className="mono muted">{timeLabel(a.timestamp)}</span>
              <a
                href={explorerAddressUrl(a.account)}
                target="_blank"
                rel="noreferrer"
                className="mono"
              >
                {shortAddress(a.account)}
              </a>
              <span>{KIND_LABELS[a.kind] ?? `Event ${a.kind}`}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
