# Security — veilline

Testnet prototype. Not audited. This document states the boundary honestly; the README and `/how` page repeat the user-facing version.

## Privacy boundary

Encrypted (ciphertext handles only; decryptable by the ACL-granted owner wallet via the Zama SDK): `score` (euint32), `creditLimit`, `deposit`, `debt`, `principal`, `lastWithdrawn` (euint64), cUSDC balances/transfer amounts (ERC-7984).

Public by design: account addresses, loan existence, term/`dueDate`/`drawTime`, `repaidCount`, `defaultCount`, pool counters (`totalLoans/TotalRepaid/TotalDefaults/totalDeposits/totalWithdrawals`), activity ring (address, kind, timestamp), and KMS-attested booleans over the loan life: `closed` (on repay) and `defaulted` (on default check), plus two borrower-initiated verdict bits in V2 (merchant `eligible`, passport verdict) that only exist when the borrower initiates the check. `FHE.makePubliclyDecryptable` call sites in `VeillinePoolV2.sol` are exactly those four — enforced by grep in tests/CI notes.

Who can decrypt what: the owner (via EIP-712 permit + ACL `FHE.allow`), the pool contract (`FHE.allowThis` computation), the token contract (transient ACL during transfers), and the Zama KMS threshold network (only for the two publicly-decryptable bits, or for ACL-authorized user decryption requests carrying the owner's permit). Lenders, keepers, and public observers cannot decrypt any borrower's file.

## Threats reviewed (T07)

| Threat                                                   | Mitigation                                                                                                                                                                                      | Evidence                                        |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Revert side-channel probing of encrypted balances/limits | No reverts on encrypted conditions; branchless `FHE.min/select/eq/ge` clamps everywhere; only public state (loanActive, term range, pending flags, time) reverts                                | Contract review; smoke + credit tests           |
| Silent-zero ERC-7984 transfers faking success            | Pool always uses the actual-transferred handle returned by the token; UI must decrypt before/after (T16)                                                                                        | T02 live spike; silent-zero tests               |
| Null-handle bricking of coprocessor/KMS                  | Constructor + `_ensureAccount` baseline every stored handle with `FHE.asEuint*(0)` + `allowThis`/`allow`                                                                                        | Contract review; fresh-account tests            |
| Public-decrypt replay / tampering                        | `FHE.checkSignatures(handles, abiEncodedCleartexts, proof)` before any effect; pending flag cleared; replay reverts `NoPending*`; tampered cleartexts revert                                    | Tamper + replay tests (credit/default/security) |
| Cross-account proof swap                                 | Finalizer rebuilds handles from the target account's storage; foreign proof fails `checkSignatures`                                                                                             | Security test                                   |
| Pending-flow races (repay vs default, double finalize)   | `PendingFlow` guards; one active loan; `nonReentrant` on all externals                                                                                                                          | Default/credit tests                            |
| Operator approval abuse                                  | Pool pulls only inside `deposit`/`repay`; UI grants 30-min `setOperator` immediately before pulling; token enforces operator+balance                                                            | T02 live operator flow                          |
| Sybil / default farming                                  | **Known limitation.** Anonymous wallets can build a file and abandon debt. Testnet limits are small and valueless; mainnet requires identity/personhood gate + risk caps + slower score accrual | Stated in README/UI; not claimed solved         |
| Pool loss socialization / early-withdrawer advantage     | Losses reduce `_totalLiquidity`; withdrawals clamp to available liquidity, so early withdrawers can exit ahead of later lenders. Disclosed; no reserve in MVP                                   | Docs; withdraw-clamp tests                      |
| Metadata leakage                                         | Addresses, timing, loan existence, due dates and default bits are public on BSC testnet                                                                                                         | Stated in README/UI                             |
| Score overflow                                           | `euint32` score increments by 100 per eligible repay; wrap would need ~42M repayments per account — theoretical only                                                                            | Note                                            |
| Reentrancy via token hooks                               | Pool uses plain `confidentialTransfer/From` (no AndCall hooks); `nonReentrant` guard                                                                                                            | Contract review                                 |

## ACL hygiene checklist (verified in tests)

- Every stored encrypted handle: `FHE.allowThis`.
- Every user-readable handle: `FHE.allow(handle, owner)` (score, limit, deposit, debt, principal, lastWithdrawn, refund transient-to-user, received handles).
- Token interactions: `FHE.allowTransient(handle, token)` before `toExternal` transfer; returned actual-transferred handle `allowThis` (+ `allow` where user reads it).
- Pending bit handles: `allowThis` + `makePubliclyDecryptable`; masked to `bytes32(0)` in `getAccount` when not pending.

## Contract size

Deployed bytecode **17,484 bytes** (< 24,576 EIP-170 limit) for VeillinePoolV2 (V1 was 12,314). Measured from `artifacts/contracts/VeillinePoolV2.sol/VeillinePoolV2.json`.

## Known limitations

Testnet terms (60s–7d) and valueless cUSDC; flat 1% fee (no interest curve); single asset; no identity/Sybil resistance; no loss reserve; public metadata as above; no audit; single-keeper-free but relayer-dependent finalization (anyone can finalize from the UI; handles persist on-chain).
