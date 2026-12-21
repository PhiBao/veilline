import { useState } from "react";
import type { Address, WalletClient } from "viem";
import { formatUsdc6, parseUsdc6 } from "../chain/clients.ts";
import { TEST_TOKEN_STEPS, testTokenFlow } from "../flows/testToken.ts";
import { useAction } from "../hooks/useAction.ts";
import Button from "./Button.tsx";
import Notice from "./Notice.tsx";
import TxSteps from "./TxSteps.tsx";

export default function TestTokenPanel({
  walletClient,
  address,
  onDone,
}: {
  walletClient: WalletClient | null;
  address: Address | null;
  onDone?: () => void | Promise<void>;
}) {
  const [amountStr, setAmountStr] = useState("500");
  const [localError, setLocalError] = useState<string | null>(null);
  const [doneBalance, setDoneBalance] = useState<bigint | null>(null);
  const action = useAction();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setDoneBalance(null);
    if (!walletClient || !address) return;
    const amount = parseUsdc6(amountStr);
    if (amount === null || amount <= 0n) {
      setLocalError("Enter an amount above zero.");
      return;
    }
    const result = await action.run(TEST_TOKEN_STEPS, (api) =>
      testTokenFlow({ api, walletClient, address, amount }),
    );
    if (result) {
      setDoneBalance(result.balance);
      await onDone?.();
    }
  };

  return (
    <section className="panel" aria-labelledby="test-token-heading">
      <h2 id="test-token-heading">Get test cUSDC</h2>
      <p>
        Mint test USDCMock and wrap it into confidential cUSDC on BSC testnet. Test tokens have no
        value. You also need a little tBNB for gas —{" "}
        <a href="https://testnet.bnbchain.org/" target="_blank" rel="noreferrer">
          get tBNB from the BSC testnet faucet
        </a>
        .
      </p>
      <form onSubmit={(e) => void submit(e)}>
        <label className="field-label" htmlFor="test-token-amount">
          Amount
        </label>
        <div className="amount-row">
          <input
            id="test-token-amount"
            className="amount-input"
            inputMode="decimal"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
          />
          <span className="amount-suffix">cUSDC</span>
        </div>
        {localError ? (
          <Notice kind="error">
            <span>{localError}</span>
          </Notice>
        ) : null}
        {doneBalance !== null ? (
          <Notice kind="success">
            <span>
              Your cUSDC balance is now {formatUsdc6(doneBalance)} cUSDC — only your wallet can read
              it.
            </span>
          </Notice>
        ) : null}
        {action.error ? (
          <Notice kind="error">
            <span>{action.error.message}</span>
          </Notice>
        ) : null}
        <TxSteps steps={action.steps} isRunning={action.isRunning} />
        <Button type="submit" block disabled={!walletClient || !address || action.isRunning}>
          {action.isRunning ? "Working…" : "Mint + wrap test cUSDC"}
        </Button>
      </form>
    </section>
  );
}
