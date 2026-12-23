# veilline

> The credit bureau nobody can read — your repayment history stays encrypted, grows your borrowing limit inside the contract, and becomes a private credit passport you can spend at checkout, while lenders and merchants only ever learn that you qualified.

Testnet prototype on BNB Smart Chain testnet. Not audited; not a licensed lender, credit bureau, or financial advisor. cUSDC has no value. Not affiliated with or endorsed by Zama or BNB Chain.

- **Live app:** https://veilline.vercel.app
- **Contract:** [`VeillinePoolV2`](https://testnet.bscscan.com/address/0xba3d68460d1ebbfa7e236aca1a7cd0bfe398b436) on BNB Smart Chain testnet (97) — successor to the still-deployed V1 `VeillinePool` (`0x29C0…07fB`), kept as the auditable predecessor

## Try it in 60 seconds

1. Open the app, connect an injected wallet, and switch to **BNB Smart Chain Testnet (97)** (one click from the banner). Click **Get test cUSDC** to mint + wrap test tokens.
2. Stay in **Observer** view: the credit file shows only ciphertext bars and handles. Switch to **My view**, sign once, and watch only your numbers un-redact.
3. **Open your file → Draw 100 cUSDC → Repay 101** and watch your limit step up to 250 — still invisible to everyone else. Verify any hash on the explorer: amounts never appear.
4. **Spend it:** open **Spend**, pay a demo merchant from your line (after building 300 pts), and read the privacy receipt — the merchant learns “paid”, never your score.

## Proof

- Deploy tx: <https://testnet.bscscan.com/tx/0x498c3ef8f247bc22376634e9904f290b6e2f5ed262f317695ef8c3ab1b738004>
- Verified source: [Sourcify](https://sourcify.dev/server/repo-ui/97/0xba3d68460d1ebbfa7e236aca1a7cd0bfe398b436) + BscScan verified for V2 (deploy tx [`0x4296…f455`](https://testnet.bscscan.com/tx/0x4296dc53237c3c56fbb56016a455473a0d9dd65b7aeec5990e112667a7faf455))
- Full proof log (deployment, T02 spike txs, external-run slots): [`docs/proof.md`](docs/proof.md) · machine-readable: [`docs/proof.json`](docs/proof.json)
- Re-verify independently: `pnpm --filter @veilline/contracts verify:proof`
- Design review + screenshots: [`docs/design-review.md`](docs/design-review.md)

## Product

**What it is.** veilline is an encrypted credit bureau on BNB Chain. A borrower’s repayment behavior updates an encrypted score and credit limit inside a single FHEVM contract; loans are drawn and repaid in confidential cUSDC with no collateral and no liquidation. Lenders fund the pool, earn origination fees (1% starter · 0.75% established), and never see any borrower’s file. In V2 the file is also a **spendable passport**: borrowers pay merchants from their line and prove eligibility to third parties, with only a one-bit KMS verdict ever revealed.

**Who it is for.** A repeat BSC DeFi borrower with no spare collateral — e.g., a 29-year-old remote trader/creator in Southeast Asia who borrows weekly, keeps income in stablecoins, and today must over-lock ~$150 to borrow $100 while wallet-watching bots see the position. Secondary user: a cUSDC holder funding the pool for fees without seeing anyone’s finances.

**Problem.** DeFi credit is overcollateralized-only, and public positions are liquidatable by anyone watching. Onchain reputation is either public and graphable or absent. Workarounds — overcollateralized loops, custodial CeFi credit, or no credit — all leak data or lock capital.

**Value proposition.** A 100 cUSDC starter line with zero collateral; on-time repayments earn principal-weighted encrypted points (100 cUSDC earns the full 100) and step the limit up (100 → 250 → 600 → 1,500 cUSDC); score, limit, debt, and deposit decrypt only in the owner’s wallet; a missed term is settled by a one-bit KMS check that resets the file privately. Your passport then unlocks merchant checkout and borrower-consented eligibility verdicts — reputation you can spend without exposing it.

**Why now.** Zama Protocol went live on BNB Smart Chain testnet on 2026-12-15 with official ERC-7984 cUSDCMock, and Zama’s own confidential-lending builder call describes exactly this primitive (encrypted credit score → uncollateralized borrowing → default decryption rights). FHE now lets a contract maintain and enforce that state on ciphertext — previously it required public execution or a trusted custodian.

**Key product insight.** Reputation as encrypted state: the contract observes repayment events itself, so underwriting needs no self-reported data, no trusted bureau, and no offchain risk agent — and no lender ever reads the file.

### How it works

![State machine: an encrypted credit file moves from Open file through Active loan and Repay pending to Repaid and a higher limit, with a default path through Default pending to Defaulted](docs/diagrams/how-it-works.png)

_Open file → draw with no collateral → repay on time → score +100 and the limit steps up. A missed term moves to the default check; only the two KMS-attested bits (`closed`, `defaulted`) ever leave ciphertext._

## User Experience

- **Primary workflow:** Connect → Open your file → Draw (encrypted amount, testnet term) → Repay full (operator approval → repay tx → KMS closure bit → finalize) → limit steps up. Overdue loans: anyone can run the one-bit default check.
- **Activation moment:** First draw un-redacts “Your line” in My view — only your wallet can read it.
- **Signature interaction:** The **Privacy Lens** (Observer ↔ My view). Observer shows real ciphertext handles and public counters; My view asks your wallet for a permit and resolves only your numbers. The tier ladder marker is sealed in Observer view and positioned by your real score in My view.
- **Differentiation:** Nothing to learn about encrypted state — every wait is narrated (encrypting → confirm → mined → KMS bit → finalizing → decrypting), failures never show fake numbers, and `/how` proves the boundary live (including a real ACL refusal when you try to read someone else’s handle).

## Innovation

**What is genuinely novel.** A credit file computed, updated, and enforced entirely on encrypted data: score, limit, debt, and deposit never leave ciphertext except KMS-attested booleans: the two core settlement bits (loan closed? defaulted?) plus borrower-initiated verdicts (merchant eligible? passport qualified?) that only exist because the borrower asked for the check. Branchless encrypted clamping means even a failed draw cannot binary-search a borrower’s limit from revert reasons.

**What technology enables it.** Zama FHEVM on BNB Smart Chain testnet: encrypted types (`euint32/euint64/ebool`), ACL-scoped user decryption, KMS public decryption of exactly two bits, and the official ERC-7984 cUSDCMock. Remove FHE and the product becomes either a public credit registry or a custodied bureau — the core promise breaks.

**Why it is not a thin wrapper.** The contract is a deterministic credit state machine (tiers, weighted points, encrypted-selected fees, two-phase repay/default finality, merchant invoice settlement, passport verdicts, pool loss accounting), not a token transfer with a privacy flag. Lending logic, ACL hygiene, async KMS state machines, and silent-zero handling are all custom-built and tested.

### What happens on one repayment

![Sequence diagram: owner requests repayment, the app submits an encrypted transaction to VeillinePool, the pool pulls cUSDCMock, KMS reveals only the closed bit, and the owner receives a new private limit](docs/diagrams/repayment-sequence.png)

_The amount and debt are encrypted in the browser and never appear onchain. The only public fact from this repayment is the single `closed` bit signed by KMS; the new limit decrypts only in the owner’s wallet._

## Hackathon Relevance

- **Track:** Zama — Confidential Onchain Finance (BNB Privacy Hackathon, HackQuest). This is our only track claim (HackQuest allows one track selection).
- **Bonus pool note:** Zama Season 6 also offers a bonus pool for prior-season submitters who win with a Zama-integrated project (same GitHub account, no extra application) — recorded as fact only; we claim the Zama track regardless.

### Sponsor integration map (Zama Protocol — every integration is load-bearing)

| Integration                                                       | Job in the product                                                                                                                                                                   | Where                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ZamaBscConfig` (FHEVM 0.14.9, chain 97)                          | Routes ACL/executor/KMS host contracts on BSC testnet                                                                                                                                | [`VeillinePoolV2.sol:5`](packages/contracts/contracts/VeillinePoolV2.sol#L5), [`:9`](packages/contracts/contracts/VeillinePoolV2.sol#L9)                                                                                                                                                                            |
| Encrypted inputs (`FHE.fromExternal`)                             | Every amount enters encrypted (deposit/withdraw/draw/repay)                                                                                                                          | [`VeillinePoolV2.sol:174`](packages/contracts/contracts/VeillinePoolV2.sol#L174) (deposit/withdraw/draw/repay)                                                                                                                                                                                                      |
| Encrypted compute (`ge/min/select/mul/div` scalars)               | Limit/tier math, branchless clamps, principal-weighted points, encrypted-selected 1%/0.75% preferred fee, merchant eligibility (`score ≥ required ∧ limit ≥ amount+fee ∧ liquidity`) | [`CreditRules.sol`](packages/contracts/contracts/lib/CreditRules.sol), `_fee`/`_limitFor` in VeillinePool                                                                                                                                                                                                           |
| KMS public decryption (2 core + 2 borrower-consented call sites)  | `closed` bit on repay; `defaulted` bit on default check; merchant `eligible` bit; passport verdict bit — the latter two only at borrower initiation                                  | [`VeillinePoolV2.sol:261`](packages/contracts/contracts/VeillinePoolV2.sol#L261), [`:320`](packages/contracts/contracts/VeillinePoolV2.sol#L320), [`:447`](packages/contracts/contracts/VeillinePoolV2.sol#L447), [`:501`](packages/contracts/contracts/VeillinePoolV2.sol#L501); all verified by `checkSignatures` |
| ERC-7984 pull/push (`allowTransient` + actual-transferred handle) | Silent-zero-safe confidential transfers with official cUSDCMock                                                                                                                      | [`VeillinePoolV2.sol:634`](packages/contracts/contracts/VeillinePoolV2.sol#L634) (`_pull`/`_push`, reused for merchant payouts)                                                                                                                                                                                     |
| Browser SDK (`@zama-fhe/sdk`, `bscTestnet` + `web()`)             | Client encryption, permit user-decryption, public decryption                                                                                                                         | [`chain/zama.ts`](apps/web/src/chain/zama.ts) (`encryptAmount`:50, `userDecrypt`:69, `publicDecrypt`:96, `ensurePermits`:41)                                                                                                                                                                                        |

### How we address each Zama judging criterion

| Criterion                                                          | Evidence                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Use case — confidentiality unlocks something new; breaks if public | Private behavioral credit file with zero collateral; public version would expose score/limit/debt to targeting and liquidators. See [/how boundary table](docs/privacy-model.md).                                                                   |
| Confidentiality design — what stays encrypted, who decrypts        | `docs/privacy-model.md` + live `/how` ACL refusal demo; exactly two KMS bits ever leave ciphertext.                                                                                                                                                 |
| Functionality — end-to-end on BSC testnet                          | Live `VeillinePoolV2` + T02 spike txs + 36 contract tests (draw/repay/tiers/default, weighted points, preferred fee, cooldown, merchant checkout, eligibility verdicts, incl. tamper/replay/cross-account) + external-run slots in `docs/proof.md`. |
| UX — encrypted state feels simple                                  | Privacy Lens, narrated TxSteps, plain error copy, test-cUSDC helper, wrong-network recovery.                                                                                                                                                        |
| Mainnet readiness — clean, tested, documented                      | Verified source (Sourcify), `docs/security.md` threat model, HCU/size report, deterministic constants, no backend, small single-contract scope.                                                                                                     |

## Provenance

- **Built during the hackathon:** everything in this repo — `VeillinePool.sol` + `VeillinePoolV2.sol`, constants, deploy/export/verify scripts, Hardhat tests, spike, web app (all flows, Privacy Lens, passport dashboard, `/shop` merchant checkout, `/how`, activity), docs and diagrams. Fresh repo, per-task commit history from minute one.
- **Reused libraries (pinned):** `@fhevm/solidity 0.14.9`, `@fhevm/hardhat-plugin-v3`, Hardhat 3, `@zama-fhe/sdk 3.9.2`, `@nomicfoundation/hardhat-ignition` + `-verify`, viem, Vite/React/wouter, fontsource fonts. No OpenZeppelin confidential-contracts dependency (minimal ERC-7984 interface instead; avoids a peer-version mismatch). No prior-project code reused (0 shared file hashes with prior repos); prior Zama FHEVM experience informed design only (Season 5 `noescape` and the `cipher` project below).
- **AI tools:** AI coding assistants were used for discovery, planning, and implementation assistance throughout; all code was executed and verified in this environment (live testnet txs, test suites, browser render checks).
- **Prior work by this founder (disclosed): [`PhiBao/cipher`](https://github.com/PhiBao/cipher)** — a Zama Developer Program Season 2 (Mainnet) Builder Track project (Apr–May 2026, Sepolia): FHE credit scoring from user-submitted encrypted metrics (tx count/volume/wallet age) with a self-reported `revealTier()` its own README flags as bypassable, ETH micro-loans, and a Next.js/Scaffold-ETH frontend. veilline shares no code with it and exists to fix its trust hole:

  |                     | `cipher` (2026, Sepolia)                               | veilline (this hackathon, BSC testnet)                                            |
  | ------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------- |
  | Score inputs        | User submits & encrypts own metrics (self-reported)    | **Protocol-observed repayments only** — nothing to lie about                      |
  | Tier/access         | User self-reports tier via `revealTier()` (bypassable) | **No self-reported tier** — encrypted limit enforced by branchless clamps         |
  | What becomes public | Score/tier decryptable + public loan amounts (ETH)     | **Only two KMS bits** (`closed`, `defaulted`); amounts always ERC-7984 ciphertext |
  | Stack               | Foundry + Scaffold-ETH/Next.js/RainbowKit, ETH         | Hardhat 3/FHEVM 0.14.9 + Vite/React/viem, official cUSDCMock, no backend          |

- **Other prior art (disclosed, differentiated):** Polaris — Private Credit for Web3 (Zama PL Genesis winner; encrypted reputation BNPL/merchant credit, localhost prototype), GhostLend (Zama S3; collateralized confidential lending/leverage with liquidation bit), CreditGraph (public ZK credit score, Arbitrum), and Zama’s Feb-2025 confidential-lending builder call (encrypted credit scores → uncollateralized borrowing). veilline differs as a bureau-only deterministic encrypted state machine on BSC testnet: no collateral, no liquidation, no merchant rail, no public score — only two booleans ever leave ciphertext.

## Architecture

No backend (see `docs/privacy-model.md` for the boundary and [Diagrams](#diagrams) below). The browser talks directly to BSC testnet RPC (viem, publicnode + BSC fallback) and to the Zama shared testnet relayer via the SDK `web()` transport; the single `VeillinePoolV2` contract holds all state on-chain; default/repay finalization is permissionless from any wallet. Static hosting only.

![Architecture: browser SPA with owner wallet, veilline app and Zama SDK talks over RPC and HTTPS to VeillinePool, cUSDCMock and Zama host contracts on BSC testnet, plus the Zama testnet relayer; no backend](docs/diagrams/system-architecture.png)

_Everything runs in the browser, the single `VeillinePool` contract, the official cUSDCMock token and Zama’s host contracts/relayer. There is no backend, database, indexer or keeper._

Key files: [`VeillinePoolV2.sol`](packages/contracts/contracts/VeillinePoolV2.sol) (V1: [`VeillinePool.sol`](packages/contracts/contracts/VeillinePool.sol)) · [`CreditRules.sol`](packages/contracts/contracts/lib/CreditRules.sol) · [`chain/zama.ts`](apps/web/src/chain/zama.ts) · flows in [`apps/web/src/flows/`](apps/web/src/flows/) · routes in [`apps/web/src/routes/`](apps/web/src/routes/).

One correction from the T02 spike: FHEVM 0.14.9 division is encrypted ÷ plaintext scalar only, so fees use scalar mul/div (`packages/contracts/contracts/VeillinePoolV2.sol`, `_fee` — including the encrypted 0.75% preferred-rate selection). Semantics unchanged.

## Running

Prerequisites: Node ≥ 22.23.4, pnpm 11.29.1 (see `package.json`).

```bash
pnpm install
cp .env.example .env   # set BSC_TESTNET_PRIVATE_KEY (testnet deployer) — never commit .env
```

| Task                         | Command                                               |
| ---------------------------- | ----------------------------------------------------- |
| Compile contracts            | `pnpm --filter @veilline/contracts compile`           |
| Contract tests (27)          | `pnpm --filter @veilline/contracts test`              |
| T02 live spike (re-runnable) | `pnpm --filter @veilline/contracts spike:bsc`         |
| Deploy to BSC testnet        | `pnpm --filter @veilline/contracts deploy:bscTestnet` |
| Export ABIs/addresses        | `pnpm --filter @veilline/contracts export-abi`        |
| Verify proof on-chain        | `pnpm --filter @veilline/contracts verify:proof`      |
| Web dev server               | `pnpm --filter @veilline/web dev`                     |
| Web build                    | `pnpm --filter @veilline/web build`                   |
| Web unit tests               | `pnpm --filter @veilline/web test`                    |
| Web e2e (Playwright)         | `pnpm --filter @veilline/web e2e`                     |

Environment variables (names only in `.env.example`): `BSC_TESTNET_RPC_URL`, `BSC_TESTNET_RPC_FALLBACK_URL`, `BSC_TESTNET_PRIVATE_KEY` (or legacy `PRIVATE_KEY`, deploy only), `ETHERSCAN_API_KEY` (verification only), `VITE_BSC_TESTNET_RPC_URL`, `VITE_BSC_TESTNET_RPC_FALLBACK_URL`. Contract addresses come from generated `packages/contracts/abi/addresses.ts`, not env.

## Demo

Deployed app: https://veilline.vercel.app (Vercel production, verified logged-out render + e2e). Judge path (self-serve, ~4 minutes): connect + switch network → toggle Observer/My view → Get test cUSDC → Open file → Draw → Repay (watch KMS bit + tier step) → **Spend**: pay a demo merchant from your line and read the privacy receipt → `/how` ACL refusal → explorer beside the app (ciphertext only). Required setup: BSC testnet wallet with tBNB gas + test cUSDC from the in-app helper. Try first: the Privacy Lens toggle on My line.

## Media

- **HackQuest submission (submitted 2026-12-23, Zama track):** [project page](https://www.hackquest.io/projects/veilline) · copy, links and gallery notes in [`docs/media/hackquest-project.md`](docs/media/hackquest-project.md)
- Demo video (2:07, recorded on the live app with a real testnet checkout): [YouTube](https://youtu.be/mfMyPC43BNw) · [`docs/media/veilline-demo.mp4`](docs/media/veilline-demo.mp4) · [`script`](docs/media/demo-video-script.md) · subtitles [`veilline-demo.srt`](docs/media/veilline-demo.srt)
- Pitch (9 slides): [YouTube](https://youtu.be/41XgCtoQjF4) · [`docs/media/veilline-pitch.mp4`](docs/media/veilline-pitch.mp4) (recorded 2:44 cut) · short-cut speaker notes (~1:50) in [`docs/media/pitch-speaker-notes.md`](docs/media/pitch-speaker-notes.md) and the deck's `notes` export · deck source `~/open-slide/slides/veilline-pitch/index.tsx`
- X post: [@0xKiter](https://x.com/0xKiter/status/2135668386269192341) · draft in [`docs/media/x-post.md`](docs/media/x-post.md)
- Brand: [`docs/media/brand/veilline-logo.png`](docs/media/brand/veilline-logo.png) (1024 square, served at `/logo.png`) · [`veilline-lockup.png`](docs/media/brand/veilline-lockup.png)
- Screenshots: [`docs/media/screenshots/`](docs/media/screenshots/) (landing, My view, Observer sealed, merchant receipt, shop, `/how` boundary, pool) and 1280×720 gallery crops in [`gallery/`](docs/media/screenshots/gallery/)

Both videos come from the open-video-demo / open-slide toolkits; the demo video's purchase is a real
BNB Smart Chain testnet transaction from the demo wallet (tx hashes in the script doc).

## Verification

| Claim                                                    | Status                                                                                                                                                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pool deployed + verified on BSC testnet                  | ✅ Live V2 (`0xba3d…b436`, Sourcify + BscScan verified; V1 `0x29C0…07fB` retained; see proof log)                                                                                           |
| Encrypted inputs, ops, user decryption                   | ✅ Live in T02 spike (chain 97 txs in `docs/proof.md`)                                                                                                                                      |
| Operator pull/push + silent-zero safety                  | ✅ Live in T02 spike                                                                                                                                                                        |
| KMS one-bit public decryption + on-chain signature check | ✅ Live in T02 spike; tampered proofs revert in tests                                                                                                                                       |
| Draw/repay/tiers/default state machine                   | ✅ 36 Hardhat cleartext-FHEVM tests (V1 27 + V2 weighted points/preferred fee/cooldown/merchant/eligibility)                                                                                |
| Browser flows (open/draw/repay/shop/eligibility/fund)    | ✅ Real Chrome + MetaMask extension pass on production (auto-switch 0x1→0x61, 3 repay cycles → 300/600, merchant paid 400, eligibility verified, final 400 pts/600; ACL refusal); e2e 24/24 |
| External non-team runs                                   | ⏳ Slots in `docs/proof.md` pending founder-recruited testers (H5/H6) — not claimed until hashes verify                                                                                     |
| Mocked/simulated behavior                                | TestCusdc exists only in Hardhat tests; Playwright stubs only the wallet provider for UI-state tests (reads are live RPC). No demo mode, no seeded histories.                               |

## Security and Reliability

![Access matrix: observer, lender and KMS see sealed handles for score, limit, debt, deposits and balances; the owner reads only their own; the contract computes encrypted; only closed and defaulted bits are public and KMS signs them](docs/diagrams/privacy-boundary.png)

_Who can read what — the full boundary table is also in [`docs/privacy-model.md`](docs/privacy-model.md) and rendered live at `/how`._

See [`docs/security.md`](docs/security.md) (threat model, ACL checklist, size) and [`docs/privacy-model.md`](docs/privacy-model.md) (boundary). Headlines: no encrypted-condition reverts (no probing side-channel); four public-decryption sites (two core + two borrower-initiated); finalizers verify KMS signatures and clear pending flags (replay-safe); short-lived operator approvals; pending holds survive reloads and can be finished by anyone.

Deployed size: 17,484 bytes (< 24KB; V1 was 12,314). HCU headroom and live gas anchors: [`docs/spikes/02-hcu-report.md`](docs/spikes/02-hcu-report.md).

## Limitations and Roadmap

- **Sybil / default farming** (main limitation): anonymous wallets can build a file and abandon debt. Testnet limits are small and valueless; mainnet needs a personhood/identity gate (e.g., BNB BABT or World ID), risk-capped pools, a first-loss reserve, and slower time-weighted score accrual.
- Testnet terms (60s–7d), 1% starter / 0.75% established fee (no interest curve), single asset, pool losses socialized with early-withdrawer advantage, public metadata (addresses, loan existence, due dates, settlement bits). V2 mitigations — principal-weighted points, preferred pricing, 60s draw cooldown — slow farming but do not solve Sybil resistance.
- No audit; prototype only.

Roadmap: identity-gated limits, risk-priced pools with reserves, multi-asset confidential pools, third-party merchant/integrator adoption of the passport eligibility primitive, mainnet when Zama Protocol launches on BSC mainnet.

## Diagrams

Diagrams are built with the [diagram-design](https://github.com/cathrynlavery/diagram-design) skill in the veilline brand skin. Each has a self-contained HTML source (the source of truth), plus exported PNG and SVG:

- [`docs/diagrams/how-it-works.html`](docs/diagrams/how-it-works.html) — state machine: how a file becomes a credit line.
- [`docs/diagrams/repayment-sequence.html`](docs/diagrams/repayment-sequence.html) — sequence: one repayment, end to end.
- [`docs/diagrams/privacy-boundary.html`](docs/diagrams/privacy-boundary.html) — access matrix: who can read what.
- [`docs/diagrams/system-architecture.html`](docs/diagrams/system-architecture.html) — architecture: what runs where.

See [`docs/diagrams/README.md`](docs/diagrams/README.md) for regeneration commands and design assumptions.
