import { useEffect, useState } from "react";
import { Link } from "wouter";
import { formatCountdown, formatUsdc6, shortAddress } from "../chain/clients.ts";
import type { AccountView } from "../chain/contracts.ts";
import { CREDIT } from "../config.ts";
import { OPEN_STEPS, openAccountFlow } from "../flows/account.ts";
import { ELIGIBILITY_STEPS, requestEligibilityFlow } from "../flows/merchant.ts";
import { FINISH_REPAY_STEPS, finishRepayFlow } from "../flows/repay.ts";
import { useAccountData } from "../hooks/useAccountData.ts";
import { useAction } from "../hooks/useAction.ts";
import { useDecryptedAccount } from "../hooks/useDecryptedAccount.ts";
import { useLens } from "../hooks/useLens.tsx";
import { useWallet } from "../hooks/useWallet.tsx";
import { bindZama } from "../hooks/useZama.ts";
import ActivityStrip from "../ui/ActivityStrip.tsx";
import Button from "../ui/Button.tsx";
import CipherValue from "../ui/CipherValue.tsx";
import CreditJourney from "../ui/CreditJourney.tsx";
import DefaultPanel from "../ui/DefaultPanel.tsx";
import DrawPanel from "../ui/DrawPanel.tsx";
import Notice from "../ui/Notice.tsx";
import Opportunities from "../ui/Opportunities.tsx";
import PassportCard from "../ui/PassportCard.tsx";
import PrivacyReceipt, { type PrivacyReceiptData } from "../ui/PrivacyReceipt.tsx";
import RepayPanel from "../ui/RepayPanel.tsx";
import TestTokenPanel from "../ui/TestTokenPanel.tsx";
import TxSteps from "../ui/TxSteps.tsx";

function fmtDateTime(sec: bigint): string {
  if (sec === 0n) return "—";
  return `${new Date(Number(sec) * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function LedgerRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="ledger-row">
      <span className="ledger-label">{label}</span>
      <span className="ledger-value">{children}</span>
    </div>
  );
}

/** Self-contained second ticker so an active loan's countdown doesn't re-render the whole page. */
function DueCell({ dueDate, active }: { dueDate: bigint; active: boolean }) {
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, [active]);
  if (!active) return <span>—</span>;
  return (
    <span>
      {fmtDateTime(dueDate)}
      <span className="due-countdown"> · {formatCountdown(Number(dueDate) - nowSec)}</span>
    </span>
  );
}

export default function Line() {
  const wallet = useWallet();
  const { lens } = useLens();
  const account = useAccountData(wallet.address);
  const data: AccountView | null = account.data;
  const decrypted = useDecryptedAccount({
    walletClient: wallet.walletClient,
    address: wallet.address,
    data,
    enabled: lens === "mine" && wallet.isConnected,
  });
  const openAction = useAction();
  const finishAction = useAction();
  const [showTestToken, setShowTestToken] = useState(false);
  const [banner, setBanner] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(
    null,
  );
  const eligibilityAction = useAction();
  const [receipt, setReceipt] = useState<PrivacyReceiptData | null>(null);

  // Refresh the on-chain view only; when ciphertext handles change the decrypt hook updates the
  // plaintext in place (keeping the previous numbers on screen instead of flashing).
  const refreshAll = async () => {
    await account.refresh();
  };

  // ---------- Disconnected landing (State A) ----------
  if (!wallet.isConnected) {
    return (
      <div className="landing-grid">
        <div>
          <p className="eyebrow">BNB Smart Chain Testnet · Zama FHEVM</p>
          <h1>The credit bureau nobody can read.</h1>
          <p className="lede">
            Your repayment history stays encrypted, grows your borrowing limit inside the contract,
            and becomes a private credit passport — draw uncollateralized cUSDC, prove eligibility,
            and pay merchants while lenders and shops only ever learn that you qualified.
          </p>
          <div className="hero-actions">
            <Button
              onClick={() => {
                void wallet.connect().catch(() => undefined);
              }}
            >
              Connect wallet
            </Button>
            <Link href="/how">How it stays private →</Link>
          </div>
          {wallet.error ? (
            <Notice kind="error">
              <span>{wallet.error.message}</span>
            </Notice>
          ) : null}
          <ol className="steps-editorial">
            <li>
              <span className="step-num">01</span> Open your file
            </li>
            <li>
              <span className="step-num">02</span> Draw with no collateral
            </li>
            <li>
              <span className="step-num">03</span> Repay on time — your limit steps up, privately.
            </li>
            <li>
              <span className="step-num">04</span>{" "}
              <Link href="/shop">Spend privately at the demo shop</Link>
            </li>
          </ol>
        </div>
        <aside aria-label="Sealed credit passport specimen">
          <PassportCard
            mode="observer"
            address={null}
            eligibilityChecks={0}
            lastEligibilityPassed={false}
            eligibilityPending={false}
          />
          <p className="field-help">
            Sealed specimen. Observer view — this is all anyone else sees.
          </p>
        </aside>
      </div>
    );
  }

  const isObserver = lens === "observer";

  const openFile = async () => {
    if (!wallet.walletClient || !wallet.address) return;
    const result = await openAction.run(OPEN_STEPS, (api) =>
      openAccountFlow({
        api,
        walletClient: wallet.walletClient as never,
        address: wallet.address as never,
        zama: bindZama(wallet.walletClient, wallet.address),
      }),
    );
    if (result) await refreshAll();
  };

  const panelNotice = (kind: "success" | "error" | "info", text: string) => {
    setBanner({ kind, text });
    if (kind === "success") {
      setReceipt({
        title: text.split(".")[0] ?? text,
        when: `${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
        publicRows: [
          ["Wallet", shortAddress(wallet.address ?? "")],
          ["Network", "BSC Testnet · 97"],
          ["Closure bit", "Published by KMS"],
        ],
        sealedLabels: [
          "Repayment amount",
          "Updated score",
          "Updated credit limit",
          "Remaining debt",
        ],
      });
    }
  };

  const verifyEligibility = async () => {
    if (!wallet.walletClient || !wallet.address) return;
    const result = await eligibilityAction.run(ELIGIBILITY_STEPS, (api) =>
      requestEligibilityFlow({
        api,
        walletClient: wallet.walletClient as never,
        address: wallet.address as never,
        zama: bindZama(wallet.walletClient, wallet.address),
        minScore: 300,
        minLimit: 400_000_000n,
      }),
    );
    if (result) {
      setReceipt({
        title: result.passed ? "Eligibility verified" : "Eligibility check complete",
        when: `${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
        publicRows: [
          ["Verdict", result.passed ? "Eligible (≥300 pts · ≥400 cUSDC)" : "Not yet eligible"],
          ["Network", "BSC Testnet · 97"],
        ],
        sealedLabels: ["Your credit score", "Your credit limit", "Your debt"],
        txHash: result.finalizeHash,
      });
      await refreshAll();
    }
  };

  const finishRepay = async () => {
    if (!wallet.walletClient || !wallet.address) return;
    const result = await finishAction.run(FINISH_REPAY_STEPS, (api) =>
      finishRepayFlow({
        api,
        walletClient: wallet.walletClient as never,
        address: wallet.address as never,
        zama: bindZama(wallet.walletClient, wallet.address),
      }),
    );
    if (result) await refreshAll();
  };

  return (
    <div>
      {wallet.isWrongNetwork ? (
        <div className="banner-stack">
          <Notice kind="error">
            <span>
              You’re on the wrong network. veilline runs on BNB Smart Chain Testnet (97).{" "}
              <button
                type="button"
                className="inline-action"
                onClick={() => void wallet.switchNetwork().catch(() => undefined)}
              >
                Switch network
              </button>
            </span>
          </Notice>
        </div>
      ) : null}
      {wallet.error ? (
        <div className="banner-stack">
          <Notice kind="error">
            <span>{wallet.error.message}</span>
          </Notice>
        </div>
      ) : null}

      {banner ? (
        <div className="banner-stack">
          <Notice kind={banner.kind}>
            <span>
              {banner.text}{" "}
              <button type="button" className="inline-action" onClick={() => setBanner(null)}>
                Dismiss
              </button>
            </span>
          </Notice>
        </div>
      ) : null}

      {data?.opened ? (
        <>
          <div className="dash-grid">
            <PassportCard
              mode={lens}
              address={wallet.address}
              score={decrypted.values?.score}
              limit={decrypted.values?.creditLimit}
              loading={decrypted.loading}
              eligibilityChecks={data.eligibilityChecks}
              lastEligibilityPassed={data.lastEligibilityPassed}
              eligibilityPending={data.eligibilityPending}
              onVerify={() => void verifyEligibility()}
              verifying={eligibilityAction.isRunning}
            />
            <aside className="panel dash-facts" aria-label="Credit facts">
              <h2>At a glance</h2>
              <div className="ledger">
                <LedgerRow label="Owed">
                  <CipherValue
                    mode={lens}
                    handle={data.debt}
                    typeLabel="euint64"
                    loading={decrypted.loading}
                    valueText={
                      decrypted.values ? `${formatUsdc6(decrypted.values.debt)} cUSDC` : undefined
                    }
                  />
                </LedgerRow>
                <LedgerRow label="Passport checks">{String(data.eligibilityChecks)}</LedgerRow>
                {data.nextDrawAt > 0n &&
                data.nextDrawAt * 1000n > BigInt(Date.now()) &&
                !data.loanActive ? (
                  <LedgerRow label="Next draw">{fmtDateTime(data.nextDrawAt)} (cooldown)</LedgerRow>
                ) : null}
              </div>
              <p className="field-help">
                Points scale with principal (100 cUSDC earns the full 100). Established borrowers
                (100+ pts) draw at a 0.75% fee, selected on ciphertext.
              </p>
              {eligibilityAction.steps.length > 0 ? (
                <TxSteps steps={eligibilityAction.steps} isRunning={eligibilityAction.isRunning} />
              ) : null}
              {eligibilityAction.error ? (
                <Notice kind="error">
                  <span>{eligibilityAction.error.message}</span>
                </Notice>
              ) : null}
            </aside>
          </div>
          <Opportunities score={decrypted.values?.score} />
          {receipt ? (
            <div className="banner-stack">
              <PrivacyReceipt receipt={receipt} onDismiss={() => setReceipt(null)} />
            </div>
          ) : null}
        </>
      ) : null}

      <div className="line-grid">
        <section className="panel" aria-labelledby="file-heading">
          <h2 id="file-heading">Credit file</h2>
          <p className="mono muted">{shortAddress(wallet.address ?? "")}</p>

          {!data?.opened ? (
            <div>
              <p>
                You have no file yet. Opening one creates your encrypted score and starter limit —
                no collateral, no public numbers.
              </p>
              <TxSteps steps={openAction.steps} isRunning={openAction.isRunning} />
              {openAction.error ? (
                <Notice kind="error">
                  <span>{openAction.error.message}</span>
                </Notice>
              ) : null}
              <Button
                block
                onClick={() => void openFile()}
                disabled={openAction.isRunning || !wallet.walletClient || wallet.isWrongNetwork}
              >
                {openAction.isRunning ? "Working…" : "Open your file"}
              </Button>
            </div>
          ) : (
            <>
              {lens === "mine" && decrypted.permitState === "prompting" ? (
                <Notice kind="info">
                  <span>Sign once to let this wallet decrypt your file.</span>
                </Notice>
              ) : null}
              {lens === "mine" && decrypted.error ? (
                <Notice kind="error">
                  <span>
                    {decrypted.error.message}{" "}
                    <button
                      type="button"
                      className="inline-action"
                      onClick={() => void decrypted.refresh()}
                    >
                      Retry
                    </button>
                  </span>
                </Notice>
              ) : null}

              <div className="ledger">
                <LedgerRow label="Score">
                  <CipherValue
                    mode={lens}
                    handle={data.score}
                    typeLabel="euint32"
                    loading={decrypted.loading}
                    valueText={decrypted.values ? `${decrypted.values.score} pts` : undefined}
                    big
                  />
                </LedgerRow>
                <LedgerRow label="Limit">
                  <CipherValue
                    mode={lens}
                    handle={data.creditLimit}
                    typeLabel="euint64"
                    loading={decrypted.loading}
                    valueText={
                      decrypted.values
                        ? `${formatUsdc6(decrypted.values.creditLimit)} cUSDC`
                        : undefined
                    }
                  />
                </LedgerRow>
                <LedgerRow label="Owed">
                  <CipherValue
                    mode={lens}
                    handle={data.debt}
                    typeLabel="euint64"
                    loading={decrypted.loading}
                    valueText={
                      decrypted.values ? `${formatUsdc6(decrypted.values.debt)} cUSDC` : undefined
                    }
                  />
                </LedgerRow>
                <LedgerRow label="Due">
                  <DueCell dueDate={data.dueDate} active={data.loanActive} />
                </LedgerRow>
                <LedgerRow label="Deposit">
                  <CipherValue
                    mode={lens}
                    handle={data.deposit}
                    typeLabel="euint64"
                    loading={decrypted.loading}
                    valueText={
                      decrypted.values
                        ? `${formatUsdc6(decrypted.values.deposit)} cUSDC`
                        : undefined
                    }
                  />
                </LedgerRow>
                <LedgerRow label="Loans repaid">{String(data.repaidCount)}</LedgerRow>
                <LedgerRow label="Defaults">{String(data.defaultCount)}</LedgerRow>
              </div>
              <p className="field-help" aria-live="polite">
                {isObserver
                  ? "Sealed values are ciphertext handles. Only the owner’s wallet can decrypt them."
                  : "Only your wallet can read this."}
                {!isObserver && decrypted.updating && decrypted.values ? (
                  <span className="decrypt-updating"> Updating…</span>
                ) : null}
              </p>
              <CreditJourney mode={lens} score={decrypted.values?.score} />
              <p className="mono muted">
                Starter limit {formatUsdc6(CREDIT.STARTER_LIMIT)} cUSDC · fee 1% (0.75% at 100+ pts)
                · grace {CREDIT.GRACE}s · {CREDIT.DRAW_COOLDOWN}s draw cooldown
              </p>
            </>
          )}
        </section>

        <aside className="actions-col" id="actions">
          {data?.opened ? (
            data.repayPending ? (
              <section className="panel" aria-labelledby="resume-heading">
                <h2 id="resume-heading">Finish the check</h2>
                <p>A repayment check is waiting for its KMS proof. Finish it here.</p>
                <TxSteps steps={finishAction.steps} isRunning={finishAction.isRunning} />
                {finishAction.error ? (
                  <Notice kind="error">
                    <span>{finishAction.error.message}</span>
                  </Notice>
                ) : null}
                <Button
                  block
                  onClick={() => void finishRepay()}
                  disabled={finishAction.isRunning || !wallet.walletClient}
                >
                  {finishAction.isRunning ? "Working…" : "Finish check"}
                </Button>
              </section>
            ) : data.defaultPending ? (
              <DefaultPanel
                walletClient={wallet.walletClient}
                address={wallet.address}
                borrower={wallet.address as never}
                accountView={data}
                onDone={refreshAll}
              />
            ) : (
              <>
                <DefaultPanel
                  walletClient={wallet.walletClient}
                  address={wallet.address}
                  borrower={wallet.address as never}
                  accountView={data}
                  onDone={refreshAll}
                />
                {data.loanActive ? (
                  <RepayPanel
                    walletClient={wallet.walletClient}
                    address={wallet.address}
                    accountView={data}
                    decryptedDebt={decrypted.values?.debt}
                    isObserver={isObserver}
                    onDone={refreshAll}
                    onNotice={panelNotice}
                  />
                ) : (
                  <DrawPanel
                    walletClient={wallet.walletClient}
                    address={wallet.address}
                    accountView={data}
                    decryptedLimit={decrypted.values?.creditLimit}
                    isObserver={isObserver}
                    onDone={refreshAll}
                    onNotice={panelNotice}
                  />
                )}
              </>
            )
          ) : (
            <section className="panel" aria-label="Get started">
              <h2>How borrowing works</h2>
              <p>
                Draw with no collateral. The contract enforces your encrypted limit privately; repay
                on-chain to step it up.
              </p>
              <p>
                <Link href="/how">How it stays private →</Link>
              </p>
            </section>
          )}
          {null}
        </aside>
      </div>

      {wallet.address ? (
        <div className="test-token-toggle">
          <button
            type="button"
            className="inline-action"
            onClick={() => setShowTestToken((s) => !s)}
          >
            {showTestToken ? "Hide test cUSDC helper" : "Get test cUSDC"}
          </button>
          {showTestToken ? (
            <TestTokenPanel
              walletClient={wallet.walletClient}
              address={wallet.address}
              onDone={refreshAll}
            />
          ) : null}
        </div>
      ) : null}

      <ActivityStrip />
    </div>
  );
}
