import { useCallback, useEffect, useState } from "react";
import { Link } from "wouter";
import { formatUsdc6, shortAddress } from "../chain/clients.ts";
import { type InvoiceView, readInvoice } from "../chain/contracts.ts";
import { DEMO_INVOICE_GROUPS } from "../config.ts";
import { MERCHANT_STEPS, payInvoiceFlow } from "../flows/merchant.ts";
import { useAccountData } from "../hooks/useAccountData.ts";
import { useAction } from "../hooks/useAction.ts";
import { useWallet } from "../hooks/useWallet.tsx";
import { bindZama } from "../hooks/useZama.ts";
import Button from "../ui/Button.tsx";
import Notice from "../ui/Notice.tsx";
import PrivacyReceipt, { type PrivacyReceiptData } from "../ui/PrivacyReceipt.tsx";
import TxSteps from "../ui/TxSteps.tsx";

const ALL_IDS = DEMO_INVOICE_GROUPS.flatMap((g) => [...g.invoiceIds]);

export default function Shop() {
  const wallet = useWallet();
  const account = useAccountData(wallet.address);
  const data = account.data;
  const action = useAction();
  const [invoices, setInvoices] = useState<Map<number, InvoiceView>>(new Map());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PrivacyReceiptData | null>(null);
  const [busyProduct, setBusyProduct] = useState<string | null>(null);

  const refreshInvoices = useCallback(async () => {
    try {
      const entries = await Promise.all(
        ALL_IDS.map(async (id) => [id, await readInvoice(BigInt(id))] as const),
      );
      setInvoices(new Map(entries));
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshInvoices();
  }, [refreshInvoices]);

  const pay = async (product: string, invoiceId: number, inv: InvoiceView) => {
    if (!wallet.walletClient || !wallet.address) return;
    setNotice(null);
    setReceipt(null);
    setBusyProduct(product);
    const result = await action.run(MERCHANT_STEPS, (api) =>
      payInvoiceFlow({
        api,
        walletClient: wallet.walletClient as never,
        address: wallet.address as never,
        zama: bindZama(wallet.walletClient, wallet.address),
        invoiceId: BigInt(invoiceId),
      }),
    );
    setBusyProduct(null);
    if (!result) return;
    const when = `${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`;
    if (result.paid) {
      setNotice(
        `Paid privately. ${formatUsdc6(inv.amount)} cUSDC reached the merchant — your score, limit, and debt stayed sealed. Repay from My line.`,
      );
      setReceipt({
        title: "Merchant paid privately",
        when,
        publicRows: [
          ["Product", product],
          ["Listed price", `${formatUsdc6(inv.amount)} cUSDC`],
          ["Merchant", shortAddress(inv.merchant)],
          ["Result", "Paid"],
        ],
        sealedLabels: [
          "Your credit score",
          "Your credit limit",
          "Your debt (now includes this purchase)",
        ],
        txHash: result.finalizeHash,
      });
    } else {
      setNotice(
        "Not eligible — nothing was paid. The only fact revealed was this one eligibility bit.",
      );
      setReceipt({
        title: "Not eligible — nothing paid",
        when,
        publicRows: [
          ["Product", product],
          ["Listed price", `${formatUsdc6(inv.amount)} cUSDC`],
          ["Result", "Not eligible (only this bit was revealed)"],
        ],
        sealedLabels: ["Your credit score", "Your credit limit", "Your existing debt"],
        txHash: result.finalizeHash,
      });
    }
    await refreshInvoices();
    await account.refresh();
  };

  const blockedReason = (): string | null => {
    if (!wallet.isConnected) return "Connect your wallet to pay privately.";
    if (wallet.isWrongNetwork) return "Switch to BSC Testnet (97) first.";
    if (!data?.opened) return "Open your credit file on My line first.";
    if (data.merchantPending) return "Finish the pending merchant check first.";
    if (data.loanActive) return "Repay your current loan first — one credit line at a time.";
    return null;
  };
  const blocked = blockedReason();

  return (
    <div>
      <div className="page-head">
        <p className="eyebrow">Spend privately · Demo merchant on BSC testnet</p>
        <h1>Buy now, reveal nothing.</h1>
        <p className="lede">
          Pay a merchant from your encrypted credit line. The contract evaluates your sealed score
          and limit, pays the merchant in confidential cUSDC, and reveals exactly one bit: whether
          you qualified.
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
      {wallet.error ? (
        <div className="banner-stack">
          <Notice kind="error">
            <span>{wallet.error.message}</span>
          </Notice>
        </div>
      ) : null}
      {notice ? (
        <div className="banner-stack">
          <Notice kind="info">
            <span>{notice}</span>
          </Notice>
        </div>
      ) : null}
      {action.error ? (
        <div className="banner-stack">
          <Notice kind="error">
            <span>{action.error.message}</span>
          </Notice>
        </div>
      ) : null}

      {action.steps.length > 0 ? (
        <div className="banner-stack">
          <TxSteps steps={action.steps} isRunning={action.isRunning} />
        </div>
      ) : null}

      {receipt ? (
        <div className="banner-stack">
          <PrivacyReceipt receipt={receipt} onDismiss={() => setReceipt(null)} />
        </div>
      ) : null}

      {loading ? <p className="field-help">Loading demo shop invoices from BSC testnet…</p> : null}
      {loadError ? (
        <p className="field-help">
          Could not load shop invoices right now.{" "}
          <button type="button" className="inline-action" onClick={() => void refreshInvoices()}>
            Retry
          </button>
        </p>
      ) : null}

      <div className="shop-grid">
        {DEMO_INVOICE_GROUPS.map((group) => {
          const copies: { id: number; inv: InvoiceView }[] = [];
          for (const id of group.invoiceIds) {
            const inv = invoices.get(id);
            if (inv) copies.push({ id, inv });
          }
          const available = copies.filter((c) => c.inv.status === 0 && c.inv.amount > 0n);
          const first = copies[0]?.inv;
          const target = available[0];
          const amount = first && first.amount > 0n ? first.amount : undefined;
          const requiredScore = first?.requiredScore;
          const busy = busyProduct === group.product;
          return (
            <article key={group.product} className="shop-card panel">
              <p className="shop-tile" aria-hidden="true">
                {group.product
                  .split(" ")
                  .map((w) => w[0])
                  .join("")}
              </p>
              <h2>{group.product}</h2>
              <p className="field-help">{group.blurb}</p>
              <p className="shop-price">
                {amount !== undefined ? `${formatUsdc6(amount)} cUSDC` : "—"}
                <span className="shop-req">
                  {" "}
                  · needs {requiredScore !== undefined ? `${requiredScore} pts` : "—"} credit
                </span>
              </p>
              <p className="mono muted">
                {available.length} of {group.invoiceIds.length} demo copies available
              </p>
              {!wallet.isConnected ? (
                <Button
                  block
                  onClick={() => {
                    void wallet.connect().catch(() => undefined);
                  }}
                >
                  Connect wallet to pay privately
                </Button>
              ) : (
                <Button
                  block
                  disabled={blocked !== null || target === undefined || action.isRunning}
                  onClick={() => target && void pay(group.product, target.id, target.inv)}
                >
                  {busy
                    ? "Paying privately…"
                    : target === undefined
                      ? "Sold out (demo copies)"
                      : "Pay privately"}
                </Button>
              )}
              {wallet.isConnected && blocked ? <p className="field-help">{blocked}</p> : null}
              {wallet.isConnected && !data?.opened && !blocked ? (
                <p className="field-help">
                  <Link href="/">Open your file first →</Link>
                </p>
              ) : null}
            </article>
          );
        })}
      </div>

      <section className="panel shop-compare" aria-labelledby="compare-heading">
        <h2 id="compare-heading">Who learns what</h2>
        <div className="compare-grid">
          <div>
            <p className="label">You</p>
            <p>Your score, limit, and debt — in My view only.</p>
          </div>
          <div>
            <p className="label">The merchant</p>
            <p>“Paid” or “not eligible”, and the listed price. Never your file.</p>
          </div>
          <div>
            <p className="label">Everyone else</p>
            <p>Ciphertext handles and public activity kinds. No amounts, no score.</p>
          </div>
        </div>
        <p className="field-help">
          Honest limit: listed prices are public storefront terms, and a “paid” verdict still tells
          the merchant you met their bar. Your underlying file stays sealed.
        </p>
      </section>
    </div>
  );
}
