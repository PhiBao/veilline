import { Link, useRoute } from "wouter";
import Button from "./Button.tsx";
import Wordmark from "./Wordmark.tsx";

export default function Masthead({
  walletLabel = "Connect wallet",
  onConnect,
}: {
  walletLabel?: string;
  onConnect?: () => void;
}) {
  const [isLine] = useRoute("/");
  const [isPool] = useRoute("/pool");
  const [isHow] = useRoute("/how");
  return (
    <header className="masthead">
      <Link href="/">
        <Wordmark />
      </Link>
      <nav className="nav-links" aria-label="Primary">
        <Link href="/" className={isLine ? "active" : undefined}>
          My line
        </Link>
        <Link href="/pool" className={isPool ? "active" : undefined}>
          The pool
        </Link>
        <Link href="/how" className={isHow ? "active" : undefined}>
          How it stays private
        </Link>
      </nav>
      <div className="masthead-right">
        <span className="network-pill">
          <span className="dot" aria-hidden="true" />
          BSC Testnet · 97
        </span>
        <Button onClick={onConnect} disabled={!onConnect}>
          {walletLabel}
        </Button>
      </div>
    </header>
  );
}
