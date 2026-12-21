import { Link, Route, Switch } from "wouter";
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
    <AppShell>
      <Switch>
        <Route path="/">
          <div className="placeholder-hero">
            <p className="eyebrow">BNB Smart Chain Testnet · Zama FHEVM</p>
            <h1>The credit bureau nobody can read.</h1>
            <p>
              Your repayment history stays encrypted, grows your borrowing limit inside the
              contract, and unlocks uncollateralized cUSDC lines while lenders only see that you
              qualified.
            </p>
            <p>
              <Link href="/how">How it stays private →</Link>
            </p>
          </div>
        </Route>
        <Route path="/pool">
          <Placeholder
            title="Fund the pool. See only your own position."
            body="Pool funding arrives with the borrower flow. Lenders earn the 1% flat origination fee and never see a borrower's file."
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
  );
}
