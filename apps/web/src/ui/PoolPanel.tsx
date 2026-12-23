import { useState } from "react";
import type { Address, WalletClient } from "viem";
import { formatUsdc6, parseUsdc6 } from "../chain/clients.ts";
import { DEPOSIT_STEPS, depositFlow, WITHDRAW_STEPS, withdrawFlow } from "../flows/pool.ts";
import { useAction } from "../hooks/useAction.ts";
import { bindZama } from "../hooks/useZama.ts";
import Button from "./Button.tsx";
import Notice from "./Notice.tsx";
import TxSteps from "./TxSteps.tsx";

export default function PoolPanel({
  walletClient,
  address,
  onDone,
}: {
  walletClient: WalletClient | null;
  address: Address | null;
  onDone: () => void | Promise<void>;
}) {
  const [fundStr, setFundStr] = useState("");
  const [withdrawStr, setWithdrawStr] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "error" | "success" | "info"; text: string } | null>(
    null,
  );
  const fundAction = useAction();
  const withdrawAction = useAction();

  const submitFund = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setNotice(null);
    if (!walletClient || !address) return;
    const amount = parseUsdc6(fundStr);
    if (amount === null || amount <= 0n) {
      setLocalError("Enter an amount above zero.");
      return;
    }
    const result = await fundAction.run(DEPOSIT_STEPS, (api) =>
      depositFlow({ api, walletClient, address, zama: bindZama(walletClient, address), amount }),
    );
    if (result) {
      if (result.after === result.before) {
        setNotice({ kind: "error", text: "No funds moved — check your cUSDC balance." });
      } else {
        setNotice({
          kind: "success",
          text: `Deposited ${formatUsdc6(result.after - result.before)} cUSDC. Your deposit is ${formatUsdc6(result.after)} cUSDC — only your wallet can read it.`,
        });
      }
      await onDone();
    }
  };

  const submitWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setNotice(null);
    if (!walletClient || !address) return;
    const amount = parseUsdc6(withdrawStr);
    if (amount === null || amount <= 0n) {
      setLocalError("Enter an amount above zero.");
      return;
    }
    const result = await withdrawAction.run(WITHDRAW_STEPS, (api) =>
      withdrawFlow({ api, walletClient, address, zama: bindZama(walletClient, address), amount }),
    );
    if (result) {
      setNotice({
        kind: result.received < amount ? "info" : "success",
        text:
          result.received < amount
            ? `Requested ${formatUsdc6(amount)} · Received ${formatUsdc6(result.received)} cUSDC. Withdrawals are clamped to your deposit and available pool liquidity.`
            : `Withdrew ${formatUsdc6(result.received)} cUSDC.`,
      });
      await onDone();
    }
  };

  const disabled = !walletClient || !address;

  return (
    <div className="pool-forms">
      <section className="panel" aria-labelledby="fund-heading">
        <h2 id="fund-heading">Fund pool</h2>
        <form onSubmit={(e) => void submitFund(e)}>
          <label className="field-label" htmlFor="fund-amount">
            Amount
          </label>
          <div className="amount-row">
            <input
              id="fund-amount"
              className="amount-input"
              inputMode="decimal"
              placeholder="0.00"
              value={fundStr}
              onChange={(e) => setFundStr(e.target.value)}
            />
            <span className="amount-suffix">cUSDC</span>
          </div>
          <p className="field-help">
            You earn the origination fee on every loan drawn from the pool (1% starter borrowers,
            0.75% established).
          </p>
          <TxSteps steps={fundAction.steps} isRunning={fundAction.isRunning} />
          <Button type="submit" block disabled={disabled || fundAction.isRunning}>
            {fundAction.isRunning ? "Working…" : "Fund privately"}
          </Button>
        </form>
      </section>

      <section className="panel" aria-labelledby="withdraw-heading">
        <h2 id="withdraw-heading">Withdraw</h2>
        <form onSubmit={(e) => void submitWithdraw(e)}>
          <label className="field-label" htmlFor="withdraw-amount">
            Amount
          </label>
          <div className="amount-row">
            <input
              id="withdraw-amount"
              className="amount-input"
              inputMode="decimal"
              placeholder="0.00"
              value={withdrawStr}
              onChange={(e) => setWithdrawStr(e.target.value)}
            />
            <span className="amount-suffix">cUSDC</span>
          </div>
          <p className="field-help">
            Withdrawals are clamped to your deposit and available pool liquidity.
          </p>
          <TxSteps steps={withdrawAction.steps} isRunning={withdrawAction.isRunning} />
          <Button
            type="submit"
            block
            variant="secondary"
            disabled={disabled || withdrawAction.isRunning}
          >
            {withdrawAction.isRunning ? "Working…" : "Withdraw"}
          </Button>
        </form>
      </section>

      {localError ? (
        <Notice kind="error">
          <span>{localError}</span>
        </Notice>
      ) : null}
      {notice ? (
        <Notice kind={notice.kind}>
          <span>{notice.text}</span>
        </Notice>
      ) : null}
      {fundAction.error ? (
        <Notice kind="error">
          <span>{fundAction.error.message}</span>
        </Notice>
      ) : null}
      {withdrawAction.error ? (
        <Notice kind="error">
          <span>{withdrawAction.error.message}</span>
        </Notice>
      ) : null}
    </div>
  );
}
