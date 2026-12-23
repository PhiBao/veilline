import { useState } from "react";
import { Link } from "wouter";
import { explorerAddressUrl, explorerTxUrl, shortAddress, shortHandle } from "../chain/clients.ts";
import { readAccount, readRecentActivity } from "../chain/contracts.ts";
import { classifyError } from "../chain/errors.ts";
import { CHAIN, POOL_ADDRESS, PROOF } from "../config.ts";
import { useWallet } from "../hooks/useWallet.tsx";
import { bindZama } from "../hooks/useZama.ts";
import Button from "../ui/Button.tsx";
import Notice from "../ui/Notice.tsx";

const DEPLOY_TX = PROOF.deployTx;
const SPIKE_FINALIZE_TX = PROOF.spikeFinalizeTx;
const SOURCIFY_URL = PROOF.sourcify;

type Cell = "sealed" | "public" | "owner" | "contract" | "kms";

const BOUNDARY: {
  item: string;
  observer: Cell;
  wallet: Cell;
  lender: Cell;
  contract: Cell;
  kms: Cell;
}[] = [
  {
    item: "Score",
    observer: "sealed",
    wallet: "owner",
    lender: "sealed",
    contract: "contract",
    kms: "sealed",
  },
  {
    item: "Credit limit",
    observer: "sealed",
    wallet: "owner",
    lender: "sealed",
    contract: "contract",
    kms: "sealed",
  },
  {
    item: "Debt & principal",
    observer: "sealed",
    wallet: "owner",
    lender: "sealed",
    contract: "contract",
    kms: "sealed",
  },
  {
    item: "Deposit & withdrawals",
    observer: "sealed",
    wallet: "owner",
    lender: "owner",
    contract: "contract",
    kms: "sealed",
  },
  {
    item: "cUSDC balances & amounts",
    observer: "sealed",
    wallet: "owner",
    lender: "owner",
    contract: "contract",
    kms: "sealed",
  },
  {
    item: "Loan exists · due date · term",
    observer: "public",
    wallet: "public",
    lender: "public",
    contract: "public",
    kms: "public",
  },
  {
    item: "“Closed” bit (on repay)",
    observer: "public",
    wallet: "public",
    lender: "public",
    contract: "public",
    kms: "kms",
  },
  {
    item: "“Defaulted” bit (on check)",
    observer: "public",
    wallet: "public",
    lender: "public",
    contract: "public",
    kms: "kms",
  },
  {
    item: "Counters & activity",
    observer: "public",
    wallet: "public",
    lender: "public",
    contract: "public",
    kms: "public",
  },
  {
    item: "Token from / to addresses",
    observer: "public",
    wallet: "public",
    lender: "public",
    contract: "public",
    kms: "public",
  },
];

function CellText({ cell }: { cell: Cell }) {
  if (cell === "sealed") {
    return (
      <span className="cipher-chip cipher-chip-mini">
        <span className="cipher-bar" style={{ width: 36 }} aria-hidden="true" />
        <span className="mono">sealed</span>
      </span>
    );
  }
  if (cell === "owner") return <span>reads own only</span>;
  if (cell === "contract") return <span>computes encrypted</span>;
  if (cell === "kms") return <span>threshold-signs bit</span>;
  return <span>public</span>;
}

export default function How() {
  const wallet = useWallet();
  const [aclBusy, setAclBusy] = useState(false);
  const [aclResult, setAclResult] = useState<{ ok: boolean; text: string; detail?: string } | null>(
    null,
  );

  const tryReadSealed = async () => {
    if (!wallet.walletClient || !wallet.address) return;
    setAclBusy(true);
    setAclResult(null);
    try {
      const activity = await readRecentActivity();
      const others = activity
        .map((a) => a.account)
        .filter((a) => a.toLowerCase() !== wallet.address?.toLowerCase());
      const uniqueOthers = [...new Set(others)];
      let target: { handle: string; owner: string } | null = null;
      for (const owner of uniqueOthers) {
        const view = await readAccount(owner);
        const candidates = [view.debt, view.creditLimit, view.score, view.deposit];
        const found = candidates.find((h) => h !== `0x${"0".repeat(64)}`);
        if (found) {
          target = { handle: found, owner };
          break;
        }
      }
      if (!target) {
        setAclResult({
          ok: false,
          text: "No sealed value from another account is available yet. Once another borrower opens a file, this check will have a target.",
        });
        return;
      }
      const zama = bindZama(wallet.walletClient, wallet.address);
      try {
        const dec = await zama.userDecrypt([
          { encryptedValue: target.handle as never, contractAddress: POOL_ADDRESS },
        ]);
        const value = dec[target.handle as never];
        setAclResult({
          ok: false,
          text: `Unexpected result: this wallet decrypted another account's handle (${shortHandle(target.handle)}) to ${value?.toString() ?? "?"}. This should not happen — please report it.`,
        });
      } catch (e) {
        const classified = classifyError(e);
        const raw =
          e instanceof Error
            ? (e.message.split("\n")[0] ?? classified.message)
            : classified.message;
        setAclResult({
          ok: true,
          text: `Refused — correctly. This wallet cannot decrypt ${shortAddress(target.owner)}’s sealed handle ${shortHandle(target.handle)}.`,
          detail: raw,
        });
      }
    } catch (e) {
      const classified = classifyError(e);
      setAclResult({ ok: false, text: classified.message });
    } finally {
      setAclBusy(false);
    }
  };

  return (
    <div className="how-column">
      <p className="eyebrow">BNB Smart Chain Testnet · Zama FHEVM</p>
      <h1>What stays sealed. Who can read it. Try it.</h1>

      <section aria-labelledby="boundary-heading">
        <h2 id="boundary-heading">Privacy boundary</h2>
        <div className="table-scroll">
          <table className="boundary-table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Observer</th>
                <th scope="col">Your wallet</th>
                <th scope="col">Lender</th>
                <th scope="col">Contract</th>
                <th scope="col">KMS</th>
              </tr>
            </thead>
            <tbody>
              {BOUNDARY.map((row) => (
                <tr key={row.item}>
                  <th scope="row">{row.item}</th>
                  <td>
                    <CellText cell={row.observer} />
                  </td>
                  <td>
                    <CellText cell={row.wallet} />
                  </td>
                  <td>
                    <CellText cell={row.lender} />
                  </td>
                  <td>
                    <CellText cell={row.contract} />
                  </td>
                  <td>
                    <CellText cell={row.kms} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="field-help">
          The core file reveals only two values as public facts with KMS signatures: whether a
          repayment closed a loan, and whether an expired loan defaulted. Two further bits exist in
          V2 — a merchant-eligibility verdict and a passport eligibility verdict — and each is only
          ever produced when the borrower initiates that check. Everything else above stays
          encrypted.
        </p>
      </section>

      <section aria-labelledby="passport-heading">
        <h2 id="passport-heading">Your passport can be spent privately</h2>
        <p>
          Your encrypted file is not just a number you look at — it is a credential other services
          can check without reading it. When you pay a merchant from your credit line, the contract
          evaluates your sealed score and limit, pays the merchant in confidential cUSDC, and
          publishes one KMS-signed bit: eligible, or not. The merchant never sees your score, limit,
          or debt. Try it in the demo shop.
        </p>
        <p>
          The same primitive powers passport verification: you initiate a check (“300 pts and a 400
          cUSDC line?”), the contract answers on ciphertext, and only the verdict bit is recorded.
          Third parties cannot probe your file — checks only run at your initiation, so repeated
          verdicts cannot be used by outsiders to binary-search your score.
        </p>
        <p>
          <Link to="/shop">Open the demo shop →</Link>
        </p>
      </section>

      <section aria-labelledby="acl-heading">
        <h2 id="acl-heading">Try to read a sealed value</h2>
        <p>
          This button asks the Zama relayer to decrypt another account’s handle using your wallet.
          It should be refused. The refusal below is the relayer’s real response — nothing is faked.
        </p>
        {!wallet.isConnected ? (
          <Button
            onClick={() => {
              void wallet.connect().catch(() => undefined);
            }}
          >
            Connect wallet to try
          </Button>
        ) : (
          <Button onClick={() => void tryReadSealed()} disabled={aclBusy || !wallet.walletClient}>
            {aclBusy ? "Asking the relayer…" : "Try to read a sealed value"}
          </Button>
        )}
        {aclResult ? (
          <div style={{ marginTop: 16 }}>
            <Notice kind={aclResult.ok ? "success" : "error"}>
              <span>{aclResult.text}</span>
            </Notice>
            {aclResult.detail ? <p className="mono acl-detail">{aclResult.detail}</p> : null}
          </div>
        ) : null}
      </section>

      <section aria-labelledby="public-heading">
        <h2 id="public-heading">What breaks if the data were public</h2>
        <p>
          A public score, limit, and debt would let competitors, copy-traders, and liquidation
          hunters target a borrower precisely — the same wallet-watching that makes public DeFi
          positions costly to hold. Lenders do not need a borrower’s file to be protected; they need
          the limit enforced honestly, which the contract does on ciphertext.
        </p>
        <p>
          Borrowers would not share repayment behavior at all if every draw announced their
          finances. Privacy is what makes the credit file possible, not a cosmetic layer on top of
          it.
        </p>
      </section>

      <section aria-labelledby="proof-heading">
        <h2 id="proof-heading">Proof links</h2>
        <ul className="proof-list">
          <li>
            <a href={explorerAddressUrl(POOL_ADDRESS)} target="_blank" rel="noreferrer">
              VeillinePool contract ({shortAddress(POOL_ADDRESS)})
            </a>{" "}
            on BSC testnet
          </li>
          <li>
            <a href={explorerTxUrl(DEPLOY_TX as never)} target="_blank" rel="noreferrer">
              Deploy transaction
            </a>
          </li>
          <li>
            <a href={SOURCIFY_URL} target="_blank" rel="noreferrer">
              Verified source on Sourcify
            </a>
          </li>
          <li>
            <a href={explorerTxUrl(SPIKE_FINALIZE_TX as never)} target="_blank" rel="noreferrer">
              T02 spike: KMS one-bit finalize on chain 97
            </a>
          </li>
          <li>
            <Link to="/">Try the Observer / My view lens on My line</Link>
          </li>
        </ul>
        <p className="field-help">
          External borrower, lender, and default runs are recorded in the repo’s proof log as they
          complete. Explorer:{" "}
          <a href={CHAIN.explorer} target="_blank" rel="noreferrer">
            testnet.bscscan.com
          </a>
          .
        </p>
      </section>

      <section aria-labelledby="limits-heading">
        <h2 id="limits-heading">Honest limits &amp; prior art</h2>
        <p>
          <strong>Sybil / default farming is the main limitation.</strong> Anonymous wallets can
          build a file and abandon it; testnet limits here are small and valueless. A mainnet
          version needs a personhood or identity gate, risk-capped pools, and slower score accrual.
          V2 hardens the economics — points scale with principal (a 10 cUSDC loan earns 10 pts, not
          100), established borrowers pay a lower encrypted-selected fee, and a 60s cooldown slows
          repay-and-redraw loops — but none of that solves Sybil resistance on its own. Defaults
          reduce pool liquidity, and early withdrawers can exit ahead of later lenders. Addresses,
          timing, loan existence, due dates, and the two default/closure bits are public metadata.
        </p>
        <p>
          Prior art we build on and differ from: Polaris (Zama PL Genesis winner — encrypted
          reputation credit with a broader BNPL/merchant scope), GhostLend (Zama S3 — collateralized
          confidential lending with liquidation), CreditGraph (public ZK credit score), and Zama’s
          own confidential-lending call for builders. Our founder’s earlier{" "}
          <a href="https://github.com/PhiBao/cipher" target="_blank" rel="noreferrer">
            PhiBao/cipher
          </a>{" "}
          (Zama Season 2, Sepolia) scored users from self-submitted encrypted metrics and a
          self-reported tier — veilline removes both trust holes: the contract only trusts
          repayments it observed itself, computes limits encrypted, and reveals only two KMS bits.
          It shares no code with cipher. veilline is bureau-only: a deterministic encrypted state
          machine with no collateral, no liquidation, no merchant rail, and no public score.
        </p>
        <p>
          Terms here are testnet durations (60s–7d). This is a prototype on BNB Smart Chain testnet
          — not audited, not a licensed lender or credit bureau, and cUSDC has no value.
        </p>
      </section>
    </div>
  );
}
