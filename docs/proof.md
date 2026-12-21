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
