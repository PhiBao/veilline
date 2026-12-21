import { useEffect, useRef, useState } from "react";
import { explorerTxUrl } from "../chain/clients.ts";
import type { StepState } from "../hooks/useAction.ts";

export default function TxSteps({ steps, isRunning }: { steps: StepState[]; isRunning: boolean }) {
  const [, setTick] = useState(0);
  const startedRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    if (!isRunning) return;
    const t = setInterval(() => setTick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, [isRunning]);

  useEffect(() => {
    for (const s of steps) {
      if (s.status === "running" && !startedRef.current.has(s.id)) {
        startedRef.current.set(s.id, Date.now());
      }
      if (s.status === "done" || s.status === "error") {
        // keep record for elapsed display; cleared on new run by key change in panels
      }
    }
  }, [steps]);

  if (steps.length === 0) return null;

  return (
    <ol className="tx-steps" aria-live="polite">
      {steps.map((s) => {
        const started = startedRef.current.get(s.id);
        const elapsed = started ? Math.max(0, Math.floor((Date.now() - started) / 1000)) : 0;
        return (
          <li key={s.id} className={`tx-step tx-step-${s.status}`}>
            <span className="tx-step-mark" aria-hidden="true">
              {s.status === "done"
                ? "✓"
                : s.status === "error"
                  ? "!"
                  : s.status === "running"
                    ? "…"
                    : ""}
            </span>
            <span className="tx-step-label">
              {s.label}
              {s.detail ? <span className="tx-step-detail"> — {s.detail}</span> : null}
            </span>
            {s.status === "running" ? <span className="tx-step-elapsed">{elapsed}s</span> : null}
            {s.txHash ? (
              <a
                href={explorerTxUrl(s.txHash)}
                target="_blank"
                rel="noreferrer"
                className="tx-step-link"
              >
                explorer
              </a>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
