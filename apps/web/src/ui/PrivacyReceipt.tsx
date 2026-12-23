export interface PrivacyReceiptData {
  title: string;
  when: string;
  publicRows: readonly (readonly [string, string])[];
  sealedLabels: readonly string[];
  txHash?: string;
}

export default function PrivacyReceipt({
  receipt,
  onDismiss,
}: {
  receipt: PrivacyReceiptData;
  onDismiss?: () => void;
}) {
  return (
    <section className="receipt" aria-labelledby="receipt-heading">
      <div className="receipt-head">
        <h2 id="receipt-heading">{receipt.title}</h2>
        <span className="receipt-stamp">Privacy receipt</span>
      </div>
      <p className="receipt-when">{receipt.when}</p>
      <div className="receipt-cols">
        <div>
          <p className="label">Public — anyone can see</p>
          <dl className="receipt-dl">
            {receipt.publicRows.map(([k, v]) => (
              <div key={k} className="receipt-row">
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <p className="label">Confidential — sealed onchain</p>
          <ul className="receipt-sealed">
            {receipt.sealedLabels.map((label) => (
              <li key={label}>
                <span className="receipt-bar" aria-hidden="true" /> {label}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="receipt-foot">
        {receipt.txHash ? (
          <a
            className="mono"
            href={`https://testnet.bscscan.com/tx/${receipt.txHash}`}
            target="_blank"
            rel="noreferrer"
          >
            Inspect transaction ↗
          </a>
        ) : null}
        {onDismiss ? (
          <button type="button" className="inline-action" onClick={onDismiss}>
            Dismiss receipt
          </button>
        ) : null}
      </div>
    </section>
  );
}
