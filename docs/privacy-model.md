# Privacy model — veilline

Who can read what, and what never leaves ciphertext. The same table is rendered live on `/how`.

## Boundary

| Item                          | Observer                  | Owner wallet   | Lender         | Contract           | KMS                 |
| ----------------------------- | ------------------------- | -------------- | -------------- | ------------------ | ------------------- |
| Score (`euint32`)             | sealed handle             | reads own only | sealed         | computes encrypted | sealed              |
| Credit limit (`euint64`)      | sealed handle             | reads own only | sealed         | computes encrypted | sealed              |
| Debt & principal              | sealed handle             | reads own only | sealed         | computes encrypted | sealed              |
| Deposit & withdrawals         | sealed handle             | reads own only | reads own only | computes encrypted | sealed              |
| cUSDC balances & amounts      | sealed handles (ERC-7984) | reads own only | reads own only | transient ACL only | sealed              |
| Loan exists · due date · term | public                    | public         | public         | public             | public              |
| “Closed” bit (on repay)       | public (KMS-signed)       | public         | public         | public             | threshold-signs bit |
| “Defaulted” bit (on check)    | public (KMS-signed)       | public         | public         | public             | threshold-signs bit |
| Counters & activity           | public                    | public         | public         | public             | public              |
| Token from/to addresses       | public (ERC-7984)         | public         | public         | public             | public              |

**Rule:** `FHE.makePubliclyDecryptable` call sites exist only in `VeillinePoolV2.sol` — the core `closed` bit in `repay` and `isDefault` in `requestDefault`, plus two borrower-initiated verdict bits (merchant `eligible` in `payInvoice`, passport verdict in `requestEligibility`). Every bit is verified on-chain with `FHE.checkSignatures` before any state changes. No amount, score, limit, or deposit is ever publicly decrypted; the verdict bits reveal only the boolean the borrower asked the contract to compute.

## Who can decrypt, mechanically

- **Owner:** holds an EIP-712 permit for the pool/token contracts; the SDK (`decryptValues`) asks the relayer with that permit. The contract grants `FHE.allow(handle, owner)` only on the owner’s own handles.
- **Anyone else:** no ACL grant → relayer refuses (try it live on `/how` — the refusal is the relayer’s real error).
- **Contract:** `FHE.allowThis` on every stored handle so it can keep computing; it never sees plaintext.
- **Token contract:** transient ACL (`allowTransient`) only during a transfer.
- **KMS threshold network:** signs user-decryption responses for permit-holders and public-decryption proofs for the settlement/verdict bits. It does not learn plaintext pool state beyond what a permitted decryption request carries.

## Metadata that remains public (stated honestly)

Wallet addresses, transaction timing, loan existence, terms/due dates, repaid/default counts, pool counters, activity (address + kind + timestamp), and the settlement/verdict bits. An observer can tell _that_ someone borrowed, when it is due, and whether it defaulted (plus, for borrower-initiated checks, the single verdict the borrower requested) — never how much, at what limit, or with what score/debt.

## Sybil note

Privacy protects the file; it does not prove personhood. Anonymous identities can farm and abandon files. Testnet value at risk is zero (test tokens); the mainnet roadmap (identity gate, risk caps, reserves, slower accrual) is in the README Limitations.
