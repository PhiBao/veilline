import { Link, useRoute } from "wouter";
import { shortAddress } from "../chain/clients.ts";
import { useWallet } from "../hooks/useWallet.tsx";
import Button from "./Button.tsx";
import PrivacyLens from "./PrivacyLens.tsx";
import Wordmark from "./Wordmark.tsx";

export default function Masthead() {
  const wallet = useWallet();
  const [isLine] = useRoute("/");
  const [isPool] = useRoute("/pool");
  const [isShop] = useRoute("/shop");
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
        <Link href="/shop" className={isShop ? "active" : undefined}>
          Spend
        </Link>
        <Link href="/how" className={isHow ? "active" : undefined}>
          How it stays private
        </Link>
      </nav>
      <div className="masthead-right">
        <PrivacyLens />
        <span
          className={wallet.isWrongNetwork ? "network-pill network-pill-wrong" : "network-pill"}
          title={
            wallet.isWrongNetwork
              ? "Wrong network — switch to BSC Testnet (97)"
              : "BNB Smart Chain Testnet"
          }
        >
          <span className="dot" aria-hidden="true" />
          BSC Testnet · 97
        </span>
        {wallet.isConnected && wallet.address ? (
          <>
            <span className="mono wallet-chip">{shortAddress(wallet.address)}</span>
            <Button variant="secondary" onClick={wallet.disconnect} title="Disconnect wallet">
              Disconnect
            </Button>
          </>
        ) : (
          <Button
            onClick={() => {
              void wallet.connect().catch(() => undefined);
            }}
          >
            Connect wallet
          </Button>
        )}
      </div>
    </header>
  );
}
