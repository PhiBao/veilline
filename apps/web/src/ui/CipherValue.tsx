import { shortHandle } from "../chain/clients.ts";

export function CipherChip({
  handle,
  typeLabel,
  barWidth = 96,
}: {
  handle: string;
  typeLabel: string;
  barWidth?: number;
}) {
  return (
    <span className="cipher-chip">
      <span className="cipher-bar" style={{ width: barWidth }} aria-hidden="true" />
      <span className="mono">
        {typeLabel} · {shortHandle(handle)}
      </span>
      <button
        type="button"
        className="cipher-copy"
        aria-label="Copy handle"
        onClick={() => {
          void navigator.clipboard?.writeText(handle).catch(() => undefined);
        }}
      >
        copy
      </button>
    </span>
  );
}

export default function CipherValue({
  mode,
  handle,
  typeLabel,
  valueText,
  loading,
  big,
}: {
  mode: "observer" | "mine";
  handle: string;
  typeLabel: string;
  valueText?: string;
  loading?: boolean;
  big?: boolean;
}) {
  if (mode === "observer") {
    return <CipherChip handle={handle} typeLabel={typeLabel} barWidth={big ? 140 : 96} />;
  }
  // Keep showing the last known plaintext while a refresh is in flight; "Decrypting…" is only for
  // the first read when there is nothing to show yet.
  if (valueText !== undefined)
    return <span className={big ? "decrypted-big" : "decrypted-value"}>{valueText}</span>;
  if (loading) return <span className="decrypt-loading">Decrypting…</span>;
  return <CipherChip handle={handle} typeLabel={typeLabel} barWidth={big ? 140 : 96} />;
}
