import { useEffect, useState } from "react";
import type { Address, WalletClient } from "viem";
import { formatCountdown, formatUsdc6, parseUsdc6 } from "../chain/clients.ts";
import type { AccountView } from "../chain/contracts.ts";
import { CREDIT, TERM_OPTIONS } from "../config.ts";
import { DRAW_STEPS, drawFlow } from "../flows/draw.ts";
import { useAction } from "../hooks/useAction.ts";
import { bindZama } from "../hooks/useZama.ts";
import Button from "./Button.tsx";
import Notice from "./Notice.tsx";
import TxSteps from "./TxSteps.tsx";

export default function DrawPanel({
  walletClient,
  address,
  accountView,
  decryptedLimit,
  isObserver,
  onDone,
  onNotice,
}: {
  walletClient: WalletClient | null;
  address: Address | null;
  accountView: AccountView;
  decryptedLimit?: bigint;
  isObserver: boolean;
  onDone: () => void | Promise<void>;
  onNotice?: (kind: "success" | "error" | "info", text: string) => void;
}) {
  const [amountStr, setAmountStr] = useState("");
  const [term, setTerm] = useState<number>(3600);
  const [localError, setLocalError] = useState<string | null>(null);
  const [zeroDebtNotice, setZeroDebtNotice] = useState(false);
  const action = useAction();

  // Tick the cooldown locally so the button unlocks the moment it expires instead of
  // waiting for the next 20s account poll.
  const [nowMs, setNowMs] = useState(() => Date.now());
  const cooldownLeft = Math.max(0, Math.ceil(Number(accountView.nextDrawAt) - nowMs / 1000));
  const cooldownActive = cooldownLeft > 0;
  useEffect(() => {
    if (!cooldownActive) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [cooldownActive]);

  const parsed = parseUsdc6(amountStr);
  const fee = parsed !== null ? (parsed * BigInt(CREDIT.FEE_BPS)) / BigInt(CREDIT.BPS) : null;
  const overLimit = parsed !== null && decryptedLimit !== undefined && parsed > decryptedLimit;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setZeroDebtNotice(false);
    if (!walletClient || !address) return;
    if (parsed === null || parsed <= 0n) {
      setLocalError("Enter an amount above zero.");
      return;
    }
    if (cooldownActive) {
      setLocalError("Draw cooldown is still running after your last loan — try again shortly.");
      return;
    }
    const amount = parsed;
    const result = await action.run(DRAW_STEPS, (api) =>
      drawFlow({
        api,
        walletClient,
        address,
        zama: bindZama(walletClient, address),
        amount,
        termSeconds: term,
      }),
    );
    if (result) {
      if (result.debt === 0n) {
        setZeroDebtNotice(true);
        onNotice?.("error", "Nothing was drawn — the pool has no available liquidity right now.");
      }
      await onDone();
    }
  };

  const fillMax = () => {
    if (decryptedLimit === undefined) return;
    setAmountStr(formatUsdc6(decryptedLimit).replace(/,/g, ""));
  };

  return (
    <section className="panel" aria-labelledby="draw-heading">
      <h2 id="draw-heading">Draw</h2>
      <form onSubmit={(e) => void submit(e)}>
        <label className="field-label" htmlFor="draw-amount">
          Amount
        </label>
        <div className="amount-row">
          <input
            id="draw-amount"
            className="amount-input"
            inputMode="decimal"
            placeholder="0.00"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            aria-describedby="draw-help"
          />
          <span className="amount-suffix">cUSDC</span>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={fillMax}
            disabled={isObserver || decryptedLimit === undefined}
            title={isObserver ? "Switch to My view to see your limit" : undefined}
          >
            Max
          </button>
        </div>
        <p id="draw-help" className="field-help">
          {isObserver
            ? "Switch to My view to see your limit."
            : overLimit
              ? "The contract will clamp to your limit."
              : "Encrypted before it leaves your browser."}
        </p>

        <span className="field-label" id="term-label">
          Term (testnet)
        </span>
        <div className="term-chips">
          {TERM_OPTIONS.map((t) => (
            <button
              key={t.seconds}
              type="button"
              aria-pressed={term === t.seconds}
              className={term === t.seconds ? "term-chip term-chip-active" : "term-chip"}
              onClick={() => setTerm(t.seconds)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <p className="field-help">Testnet terms; 60s grace after due date.</p>

        <p className="fee-line">
          Fee: 1% starter · 0.75% established (100+ pts), added to debt
          {fee !== null ? ` — ${formatUsdc6(fee)} cUSDC at starter rate on this amount` : ""}
        </p>
        {cooldownActive ? (
          <Notice kind="info">
            <span>
              Next draw unlocks in {formatCountdown(cooldownLeft)} — the contract spaces draws by{" "}
              {CREDIT.DRAW_COOLDOWN}s after a closed loan.
            </span>
          </Notice>
        ) : null}

        {localError ? (
          <Notice kind="error">
            <span>{localError}</span>
          </Notice>
        ) : null}
        {zeroDebtNotice ? (
          <Notice kind="error">
            <span>Nothing was drawn — the pool has no available liquidity right now.</span>
          </Notice>
        ) : null}
        {action.error ? (
          <Notice kind="error">
            <span>{action.error.message}</span>
          </Notice>
        ) : null}

        <TxSteps steps={action.steps} isRunning={action.isRunning} />
        <Button
          type="submit"
          block
          disabled={action.isRunning || !walletClient || !address || cooldownActive}
        >
          {action.isRunning ? "Working…" : "Draw privately"}
        </Button>
      </form>
    </section>
  );
}
