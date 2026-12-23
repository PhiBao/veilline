import { useState } from "react";
import { Link } from "wouter";
import { formatUsdc6, shortAddress } from "../chain/clients.ts";
import type { PoolCounters } from "../chain/contracts.ts";
import { useAccountData } from "../hooks/useAccountData.ts";
import { useDecryptedAccount } from "../hooks/useDecryptedAccount.ts";
import { useLens } from "../hooks/useLens.tsx";
import { usePool } from "../hooks/usePool.ts";
import { useWallet } from "../hooks/useWallet.tsx";
import ActivityStrip from "../ui/ActivityStrip.tsx";
import Button from "../ui/Button.tsx";
import CipherValue from "../ui/CipherValue.tsx";
import Notice from "../ui/Notice.tsx";
import PoolPanel from "../ui/PoolPanel.tsx";
import TestTokenPanel from "../ui/TestTokenPanel.tsx";

function CounterRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="ledger-row">
      <span className="ledger-label">{label}</span>
      <span className="ledger-value mono">{value}</span>
    </div>
  );
}

function PoolRecord({ counters }: { counters: PoolCounters | null }) {
  return (
    <section className="panel" aria-labelledby="pool-record-heading">
      <h2 id="pool-record-heading">Pool record</h2>
      <div className="ledger">
        <CounterRow label="Loans" value={counters ? String(counters.totalLoans) : "—"} />
        <CounterRow label="Repaid" value={counters ? String(counters.totalRepaid) : "—"} />
        <CounterRow label="Defaults" value={counters ? String(counters.totalDefaults) : "—"} />
        <CounterRow label="Deposits" value={counters ? String(counters.totalDeposits) : "—"} />
        <CounterRow
          label="Withdrawals"
          value={counters ? String(counters.totalWithdrawals) : "—"}
        />
        <CounterRow label="Fee" value="1% · 0.75% established" />
      </div>
      <div className="risk-box">
        <p>
          Testnet prototype. Defaults reduce pool liquidity; early withdrawals can leave later
          lenders with the loss. cUSDC has no value. Not a licensed lender.
        </p>
      </div>
      <p>
        <Link href="/how">How it stays private →</Link>
      </p>
    </section>
  );
}

export default function Pool() {
  const wallet = useWallet();
  const { lens } = useLens();
  const pool = usePool();
  const account = useAccountData(wallet.address);
  const decrypted = useDecryptedAccount({
    walletClient: wallet.walletClient,
    address: wallet.address,
    data: account.data,
    enabled: lens === "mine" && wallet.isConnected,
  });
  const [showTestToken, setShowTestToken] = useState(false);

  const refreshAll = async () => {
    await account.refresh();
    await pool.refresh();
  };

  return (
    <div>
      <div className="page-head">
        <p className="eyebrow">BNB Smart Chain Testnet · Zama FHEVM</p>
        <h1>Fund the pool. See only your own position.</h1>
        <p className="lede">
          Lenders earn origination fees (1% starter · 0.75% established). You never see a borrower’s
          score, limit, debt, or file.
        </p>
      </div>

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

      <div className="pool-grid">
        <div className="pool-main">
          <section className="panel" aria-labelledby="position-heading">
            <h2 id="position-heading">Your position</h2>
            {!wallet.isConnected ? (
              <div>
                <p>
                  Connect a wallet to fund the pool. Your deposit stays sealed — only your wallet
                  can read it.
                </p>
                <Button
                  onClick={() => {
                    void wallet.connect().catch(() => undefined);
                  }}
                >
                  Connect wallet
                </Button>
              </div>
            ) : account.data?.opened ? (
              <>
                <p className="mono muted">{shortAddress(wallet.address ?? "")}</p>
                {lens === "mine" && decrypted.permitState === "prompting" ? (
                  <Notice kind="info">
                    <span>Sign once to let this wallet decrypt your position.</span>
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
                  <div className="ledger-row">
                    <span className="ledger-label">Deposit</span>
                    <span className="ledger-value">
                      <CipherValue
                        mode={lens}
                        handle={account.data.deposit}
                        typeLabel="euint64"
                        loading={decrypted.loading}
                        valueText={
                          decrypted.values
                            ? `${formatUsdc6(decrypted.values.deposit)} cUSDC`
                            : undefined
                        }
                      />
                    </span>
                  </div>
                  <div className="ledger-row">
                    <span className="ledger-label">Last withdrawal</span>
                    <span className="ledger-value">
                      <CipherValue
                        mode={lens}
                        handle={account.data.lastWithdrawn}
                        typeLabel="euint64"
                        loading={decrypted.loading}
                        valueText={
                          decrypted.values
                            ? `${formatUsdc6(decrypted.values.lastWithdrawn)} cUSDC`
                            : undefined
                        }
                      />
                    </span>
                  </div>
                </div>
                <p className="field-help" aria-live="polite">
                  {lens === "observer"
                    ? "Sealed values are ciphertext handles. Switch to My view to read your position."
                    : "Only your wallet can read this."}
                  {lens === "mine" && decrypted.updating && decrypted.values ? (
                    <span className="decrypt-updating"> Updating…</span>
                  ) : null}
                </p>
              </>
            ) : (
              <p>Funding the pool opens your file automatically. Your deposit stays sealed.</p>
            )}
          </section>

          {wallet.isConnected ? (
            <>
              <PoolPanel
                walletClient={wallet.walletClient}
                address={wallet.address}
                onDone={refreshAll}
              />
              <div>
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
            </>
          ) : null}
        </div>

        <PoolRecord counters={pool.counters} />
      </div>

      <ActivityStrip />
    </div>
  );
}
