import { Link, Route, Switch } from "wouter";
import { LensProvider } from "./hooks/useLens.tsx";
import { WalletProvider } from "./hooks/useWallet.tsx";
import How from "./routes/How.tsx";
import Line from "./routes/Line.tsx";
import Pool from "./routes/Pool.tsx";
import Shop from "./routes/Shop.tsx";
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
            <Route path="/pool" component={Pool} />
            <Route path="/shop" component={Shop} />
            <Route path="/how" component={How} />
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
