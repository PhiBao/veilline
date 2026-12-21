import type { ReactNode } from "react";
import { CHAIN, POOL_ADDRESS } from "../config.ts";
import Disclaimer from "./Disclaimer.tsx";
import Masthead from "./Masthead.tsx";

export default function AppShell({
  children,
  walletLabel,
  onConnect,
}: {
  children: ReactNode;
  walletLabel?: string;
  onConnect?: () => void;
}) {
  return (
    <>
      <Masthead walletLabel={walletLabel} onConnect={onConnect} />
      <main className="sheet">{children}</main>
      <footer className="footer">
        <Disclaimer />
        <div className="footer-links">
          <a href={`${CHAIN.explorer}/address/${POOL_ADDRESS}`} target="_blank" rel="noreferrer">
            Contract
          </a>
          <a href="/how">How it stays private</a>
        </div>
      </footer>
    </>
  );
}
