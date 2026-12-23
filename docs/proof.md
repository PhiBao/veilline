# Proof log — veilline

Verify everything below yourself: `pnpm --filter @veilline/contracts verify:proof` reads chain 97 state and every recorded run hash.

## Deployment (live)

| Item                    | Value                                                                                                                                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract                | `VeillinePool` `0x29C03D59d17c2132dB2fA0CCfbd03c218E2C07fB`                                                                                                                                                                         |
| Network                 | BNB Smart Chain testnet (chainId 97)                                                                                                                                                                                                |
| Deploy tx               | `0x498c3ef8f247bc22376634e9904f290b6e2f5ed262f317695ef8c3ab1b738004`                                                                                                                                                                |
| Explorer                | https://testnet.bscscan.com/address/0x29C03D59d17c2132dB2fA0CCfbd03c218E2C07fB                                                                                                                                                      |
| Verified source         | Sourcify Exact Match: https://sourcify.dev/server/repo-ui/97/0x29C03D59d17c2132dB2fA0CCfbd03c218E2C07fB (BscScan verification submitted 2026-12-21, GUID `f6ddgjsyduynwr3ctvutmqjpzrb9eiurerg1ayu9red4qvt5nf`, pending their queue) |
| Asset                   | Official cUSDCMock `0xbD875FBC6048461f703691793049Da082CeF9e78` (ERC-7984, underlying USDCMock `0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc`)                                                                                        |
| Machine-readable record | `packages/contracts/deployments/bscTestnet.json`, `docs/proof.json`                                                                                                                                                                 |

## T02 spike evidence (team-run, chain 97 — proves primitives, not user runs)

SpikeVault `0xbce84a6c7bec94bfd5b71cb6014090b073a94b82`; full table in `docs/spikes/01-bsc-fhevm-lifecycle.md`.

- Wrap 500 cUSDC: `0x6eba7ee8f232b58506cf2a6652b42e7915eb22d4b820dbf9cad0a2b72e793ab7`
- Encrypted compute + user decrypt (250→257/2/50/250/1): `0x01fe4d9b7d238a1feeb8300bccf4e14c859fb2b99478ffffceb1ab95dc8a4417`
- Operator deposit 200 received exact: `0x017d62acc852127d82dffa12d788dbe2da7fad14c621c7eee2bc4cb7788a2db5`
- Silent-zero oversized pull (received 0, no revert): `0x09db03810b1ecf7a8d28b349e1f8a2a005d2e81393e02ec18d41fb393a6e1aca`
- KMS one-bit public decrypt + `checkSignatures` finalize: `0xd737a0257c187453a7062cc7ea7d5ca3cde9d9a6794cebdaa54782b7844a0eac`

## Founder bootstrap live run (team accounts — proves the product contract)

Full tx list: [`docs/proof-bootstrap.json`](proof-bootstrap.json) (script: `packages/contracts/scripts/live-run.ts`, run 2026-12-21/22).

- Lender seeded 10,000 cUSDC total (two 5,000 deposits; first landed via a gas-bumped replacement `0x9b4a529e…` after a 0-gas-price mempool stall — recorded honestly).
- Borrower A `0xA63B…698`: open → draw 100 → repay 101 → finalize (score 100, limit 250 verified by owner decrypt) → draw 250 (principal/debt decrypt-verified).
- Borrower B `0x42c6…72E0`: 60s draw left unpaid → anyone `requestDefault` → KMS bit → `finalizeDefault` (score 0, limit 25, debt 0 decrypt-verified).
- Lender withdrew 500 (received decrypt-verified). Counters after bootstrap: loans 3 · repaid 1 · defaults 1 · deposits 2 · withdrawals 1; activity populated.

## Browser production run (team burner — proves the live app)

Production `https://veilline.vercel.app` driven in Chromium with a real signer bridge (Playwright `exposeFunction` → viem account; no stubbed transactions). Account `0x3a43…5681` completed mint/wrap → open → draw 100 → repay 101 → KMS finalize across three cycles, ending at **score 300 · limit 600.00 cUSDC · loans repaid 3** (final-cycle txs in `docs/proof.json` `browserProductionRun`; final screen in rehearsal notes). This run found and fixed two production bugs: CSP missing SDK hosts (preset RPC, MPC key bucket, Sepolia key-verification RPC, `data:`) and a success notice that unmounted with its panel (now a page banner).

These are team-run proofs of the deployed product contract and app. They are **not** external-user runs; the slots below remain the required external proof.

## V2 bootstrap live run (team accounts — VeillinePoolV2 `0xba3d…b436`)

Full tx list: [`docs/proof-v2-bootstrap.json`](proof-v2-bootstrap.json) (script: `packages/contracts/scripts/live-run-v2.ts`, run 2026-12-23; deploy tx `0x4296…f455`, Sourcify + BscScan verified).

- Lender/merchant seeded 10,000 cUSDC; created 9 demo shop invoices (lamp 150 cUSDC/100 pts ×3, keyboard 250/100 ×3, headphones 400/300 ×3).
- Borrower A `0x2872…96e9`: three draw/repay cycles proving V2 economics — cycle 1 at the 1% fee (101 debt), cycles 2–3 at the encrypted-preferred 0.75% fee (100.75 debt) with 60s draw cooldowns waited out — reaching score 300/limit 600 (decrypt-verified each step).
- Borrower A paid the headphones invoice from the credit line (`0x034c…be5c7` → KMS bit → finalize `0xc0a0…a3c3dd`): merchant balance delta decrypt-verified at exactly +400 cUSDC; borrower debt 403 decrypt-verified; repaid in full → score 400.
- Passport eligibility: negative verdict (600 pts/1,500) recorded false, then positive (300/400) recorded true (`0x1e6b…ca6`); `eligibilityChecks=2` on file.
- Borrower B defaulted via the one-bit check → score 0/limit 25 (decrypt-verified). Lender withdrew 500 (verified). Counters: loans 5 · repaid 4 · defaults 1 · deposits 1 · withdrawals 1; activity 16.
- The live app now targets V2; V1 remains deployed as the auditable predecessor.

These remain team-run proofs, **not** external-user runs; the slots below are still the required external proof.

## Real-wallet browser pass (Chrome + MetaMask extension, V2)

Driven via browse MCP in the founder's own Chrome with the MetaMask extension — no signer bridge, no stubbed provider. Wallet `0x86e9…636c` (testnet tokens only); full tx list in `docs/proof.json` → `realWalletBrowserPass`.

- Auto network switch: wallet sat on chain `0x1`, loaded the app → switched to `0x61` with **0 clicks** and no wrong-network banner.
- Mint + wrap 800 cUSDC via the in-app helper (3 MetaMask txs), decrypted balance shown.
- Opened file → decrypted `0 pts / 100 cUSDC / Starter` (permit signed).
- Cycle 1: draw 100 → repay 101 (1% fee) → KMS closed bit → `100 pts / 250`. Cycle 2: draw 100 → debt `100.75` (encrypted-preferred 0.75% fee) → repay → `200 pts`. Cycle 3: draw 100 → repay 100.75 → **`300 pts / 600 limit / Established`**. Cooldowns observed and enforced between draws.
- Passport eligibility: request `300 pts ∧ 400 cUSDC` → KMS bit `true` → recorded (`checks=1`), receipt *Eligibility verified*.
- Merchant checkout: paid **Studio Headphones 400 cUSDC** (invoice 8) → KMS bit `eligible` → merchant paid (receipt; copies 2→1), debt `403.00`, then repaid 403 → **`400 pts / 600 limit / owed 0.00 / loans repaid 4`**.
- Observer lens: sealed bars + ciphertext handles only; no plaintext leaks. `/how` ACL refusal confirmed live (`not entitled` from the relayer for lender `0xDbFe…E349`'s handle).
- UI flash fix verified live: 26s poll window sampled 51× — 0 `Decrypting…`, 0 `Updating…`, values steady.

Wallet confirmations were approved interactively by the user (MetaMask popups); this is a founder-wallet team run, still **not** an external-user run.

## External real-input runs (required proof — PENDING)

Status: **not yet recorded.** This section must contain runs by non-team wallets, each with tx hashes appended to `docs/proof.json` (`runs[]`) and re-verified with `pnpm --filter @veilline/contracts verify:proof`. Until then, do not treat team/spike evidence as user proof.

| Slot         | Who                 | Required actions                                                                              | Tx hashes | Decrypted values (with consent) | Feedback |
| ------------ | ------------------- | --------------------------------------------------------------------------------------------- | --------- | ------------------------------- | -------- |
| Borrower 1   | External (non-team) | open → draw → repay on time → limit steps up                                                  | pending   | pending                         | pending  |
| Borrower 2   | External (non-team) | open → draw → repay on time → limit steps up                                                  | pending   | pending                         | pending  |
| Lender 1     | External (non-team) | fund pool → withdraw                                                                          | pending   | pending                         | pending  |
| Default demo | External volunteer  | 60s-term draw left unpaid → anyone pokes/finalizes default → borrower decrypts collapsed file | pending   | pending                         | pending  |

Recruitment: H5 (founder outreach via BNB Chain Discord, Zama Telegram/office hours, personal networks). Consent + decrypted values + quotes: H6. See `docs/spikes/questions.md` for workshop (2026-12-22) questions.

## What a judge can check without trusting us

1. Contract source is verified (Sourcify link above) and matches this repo (`VeillinePool.sol`).
2. Explorer shows only ciphertext handles for amounts; exactly two one-bit KMS facts per loan lifecycle (`LoanRepaid`/`LoanDefaulted` events + counters).
3. `/how` page runs a live ACL refusal: your wallet attempting to decrypt another account’s handle gets the relayer’s real refusal.
4. `pnpm --filter @veilline/contracts verify:proof` re-reads pool state and every recorded run hash.
