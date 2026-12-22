import { useEffect, useRef, useState } from "react";
import type { Address, WalletClient } from "viem";
import { formatUsdc6, parseUsdc6 } from "../chain/clients.ts";
import type { AccountView } from "../chain/contracts.ts";
import { REPAY_STEPS, repayFlow } from "../flows/repay.ts";
import { useAction } from "../hooks/useAction.ts";
import { bindZama } from "../hooks/useZama.ts";
import Button from "./Button.tsx";
import Notice from "./Notice.tsx";
import TxSteps from "./TxSteps.tsx";

function plainAmount(value: bigint): string {
  return formatUsdc6(value).replace(/,/g, "");
}

export default function RepayPanel({
  walletClient,
  address,
  accountView,
  decryptedDebt,
  isObserver,
  onDone,
  onNotice,
}: {
  walletClient: WalletClient | null;
  address: Address | null;
  accountView: AccountView;
  decryptedDebt?: bigint;
  isObserver: boolean;
  onDone: () => void | Promise<void>;
  onNotice?: (kind: "success" | "error" | "info", text: string) => void;
}) {
  const [amountStr, setAmountStr] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [resultNotice, setResultNotice] = useState<string | null>(null);
  const dirtyRef = useRef(false);
  const action = useAction();

  useEffect(() => {
    if (!dirtyRef.current && decryptedDebt !== undefined) {
      setAmountStr(plainAmount(decryptedDebt));
    }
  }, [decryptedDebt]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResultNotice(null);
    if (!walletClient || !address) return;
    const parsed = parseUsdc6(amountStr);
    const debtKnownZero = decryptedDebt === 0n;
    if (parsed === null || (parsed <= 0n && !debtKnownZero)) {
      setLocalError(
        debtKnownZero ? "Enter an amount (0 closes an empty loan)." : "Enter an amount above zero.",
      );
      return;
    }
    const amount = parsed;
    const nowSec = BigInt(Math.floor(Date.now() / 1000));
    const onTimeAtSubmit = nowSec <= accountView.dueDate;
    const result = await action.run(REPAY_STEPS, (api) =>
      repayFlow({ api, walletClient, address, zama: bindZama(walletClient, address), amount }),
    );
    if (result) {
      const text = !result.closed
        ? `Partial repayment recorded. You still owe ${formatUsdc6(result.debtAfter)} cUSDC.`
        : onTimeAtSubmit
          ? "Loan closed. Score +100. Your limit steps up privately — switch to My view to read it."
          : "Loan closed. No points added — repayment was submitted after the due date.";
      setResultNotice(text);
      // Panel unmounts when the loan closes; lift the notice to the page banner so it survives refresh.
      onNotice?.("success", text);
      await onDone();
    }
  };

  return (
    <section className="panel" aria-labelledby="repay-heading">
      <h2 id="repay-heading">Repay</h2>
      <form onSubmit={(e) => void submit(e)}>
        <label className="field-label" htmlFor="repay-amount">
          Amount to repay
        </label>
        <div className="amount-row">
          <input
            id="repay-amount"
            className="amount-input"
            inputMode="decimal"
            placeholder={isObserver ? "Amount in cUSDC" : "0.00"}
            value={amountStr}
            onChange={(e) => {
              dirtyRef.current = true;
              setAmountStr(e.target.value);
            }}
          />
          <span className="amount-suffix">cUSDC</span>
        </div>
        <p className="field-help">
          Full repayment earns 100 points if submitted before the due date. Overpayment is refunded
          privately.
        </p>

        {localError ? (
          <Notice kind="error">
            <span>{localError}</span>
          </Notice>
        ) : null}
        {resultNotice ? (
          <Notice kind="success">
            <span>{resultNotice}</span>
          </Notice>
        ) : null}
        {action.error ? (
          <Notice kind="error">
            <span>{action.error.message}</span>
          </Notice>
        ) : null}

        <TxSteps steps={action.steps} isRunning={action.isRunning} />
        <Button type="submit" block disabled={action.isRunning || !walletClient || !address}>
          {action.isRunning ? "Working…" : "Repay privately"}
        </Button>
      </form>
    </section>
  );
}
