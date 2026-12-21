import { Link, Route, Switch } from "wouter";
import { LensProvider } from "./hooks/useLens.tsx";
import { WalletProvider } from "./hooks/useWallet.tsx";
import Line from "./routes/Line.tsx";
import AppShell from "./ui/AppShell.tsx";

function Placeholder({ title, body }: { title: string; body: string }) {
  return (
    <div className="placeholder-hero">
      <p className="eyebrow">BNB Smart Chain Testnet · Zama FHEVM</p>
      <h1>{title}</h1>
      <p>{body}</p>
      <p>
        <Link href="/">Return to My line</Link>
      </p>
    </div>
  );
}

export default function App() {
  return (
    <WalletProvider>
      <LensProvider>
        <AppShell>
          <Switch>
            <Route path="/" component={Line} />
            <Route path="/pool">
              <Placeholder
                title="Fund the pool. See only your own position."
                body="Pool funding arrives next. Lenders earn the 1% flat origination fee and never see a borrower's file."
              />
            </Route>
            <Route path="/how">
              <Placeholder
                title="What stays sealed. Who can read it. Try it."
                body="The full privacy boundary, live ACL check, and proof links arrive with the finished app."
              />
            </Route>
            <Route>
              <Placeholder
                title="This page is sealed."
                body="The page you asked for is not part of this ledger."
              />
            </Route>
          </Switch>
        </AppShell>
      </LensProvider>
    </WalletProvider>
  );
}
