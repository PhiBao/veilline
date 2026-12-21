import { useEffect, useState } from "react";
import type { Address, WalletClient } from "viem";
import { shortAddress } from "../chain/clients.ts";
import type { AccountView } from "../chain/contracts.ts";
import {
  DEFAULT_STEPS,
  defaultFlow,
  FINISH_DEFAULT_STEPS,
  finishDefaultFlow,
  validateDefaultEligible,
} from "../flows/default.ts";
import { useAction } from "../hooks/useAction.ts";
import { bindZama } from "../hooks/useZama.ts";
import Button from "./Button.tsx";
import Notice from "./Notice.tsx";
import TxSteps from "./TxSteps.tsx";

export default function DefaultPanel({
  walletClient,
  address,
  borrower,
  accountView,
  onDone,
}: {
  walletClient: WalletClient | null;
  address: Address | null;
  borrower: Address;
  accountView: AccountView;
  onDone: () => void | Promise<void>;
}) {
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [resultNotice, setResultNotice] = useState<string | null>(null);
  const action = useAction();

  useEffect(() => {
    if (!accountView.loanActive) return;
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, [accountView.loanActive]);

  const eligibility = validateDefaultEligible(accountView, nowSec);
  const isPending = accountView.defaultPending;
  const isOwn = Boolean(address && borrower.toLowerCase() === address.toLowerCase());
  const disabled = !walletClient || !address || action.isRunning;

  if (!isPending && !eligibility.eligible) return null;

  const runCheck = async () => {
    if (!walletClient || !address) return;
    setResultNotice(null);
    const result = await action.run(DEFAULT_STEPS, (api) =>
      defaultFlow({ api, walletClient, address, borrower, zama: bindZama(walletClient, address) }),
    );
    if (result) {
      setResultNotice(
        result.defaulted
          ? "Default finalized. One public bit was revealed; the file was reset privately."
          : "Checked: no default (loan had no outstanding debt).",
      );
      await onDone();
    }
  };

  const runFinish = async () => {
    if (!walletClient || !address) return;
    setResultNotice(null);
    const result = await action.run(FINISH_DEFAULT_STEPS, (api) =>
      finishDefaultFlow({
        api,
        walletClient,
        address,
        borrower,
        zama: bindZama(walletClient, address),
      }),
    );
    if (result) {
      setResultNotice(
        result.defaulted
          ? "Default finalized. One public bit was revealed; the file was reset privately."
          : "Checked: no default (loan had no outstanding debt).",
      );
      await onDone();
    }
  };

  return (
    <section className="panel panel-seal" aria-labelledby="default-heading">
      <h2 id="default-heading">{isPending ? "Finish the check" : "Past due"}</h2>
      {isPending ? (
        <p>A default check is waiting for its KMS proof. Finish it here.</p>
      ) : (
        <p>
          {isOwn
            ? "This loan is past due. Anyone can check it — the contract reveals one bit: defaulted or not."
            : `Checking ${shortAddress(borrower)}’s expired loan. The contract reveals one bit: defaulted or not.`}
        </p>
      )}
      <TxSteps steps={action.steps} isRunning={action.isRunning} />
      {action.error ? (
        <Notice kind="error">
          <span>{action.error.message}</span>
        </Notice>
      ) : null}
      {resultNotice ? (
        <Notice kind="success">
          <span>{resultNotice}</span>
        </Notice>
      ) : null}
      {isPending ? (
        <Button block variant="seal" disabled={disabled} onClick={() => void runFinish()}>
          {action.isRunning ? "Working…" : "Finish check"}
        </Button>
      ) : (
        <Button block variant="seal" disabled={disabled} onClick={() => void runCheck()}>
          {action.isRunning ? "Working…" : "Check default"}
        </Button>
      )}
    </section>
  );
}
