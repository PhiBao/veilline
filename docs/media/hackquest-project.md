# HackQuest project — veilline (submitted 2026-12-23)

- Project page: https://www.hackquest.io/projects/veilline (project id `50384dc8-478b-4ef5-b4ee-c47cc3ae6fcb`)
- Hackathon: BNB Privacy Hackathon (`84351643-c453-409b-a5f6-3fcc035cfaa8`), submission window Dec 15 2026 – Jan 15 2027
- Status: **submitted** (`isSubmit: true`, `submission.state: submitted`; MCP `get_hackathon_status` confirmed)
- Prize track checkbox: `Zama — Confidential Onchain Finance` only
- Custom Track: `Zama`
- Registration: Kiter (team leader)

## Profile fields

| Field                  | Value                                                                                                          |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| Name                   | veilline                                                                                                       |
| Tagline                | Borrow with no collateral from an encrypted credit file, and pay merchants without showing your score or debt. |
| Tracks (categories)    | DeFi                                                                                                           |
| Tech stack             | Solidity, React, Web3                                                                                          |
| Ecosystem              | BNB Chain                                                                                                      |
| Wallet address         | `0xDbFe5c4d0256D2459bB216caB905999Ca41bE349`                                                                   |
| Logo URL               | https://veilline.vercel.app/logo.png                                                                           |
| Repo URL (open source) | https://github.com/PhiBao/veilline                                                                             |
| MVP link (live app)    | https://veilline.vercel.app                                                                                    |
| X link                 | https://x.com/0xKiter                                                                                          |
| Video demo             | https://youtu.be/mfMyPC43BNw                                                                                   |
| Video pitch            | https://youtu.be/41XgCtoQjF4                                                                                   |
| Project images         | 4 × 1280×720: My view, Observer sealed, demo shop, merchant privacy receipt                                    |

Note on the HackQuest MCP field mapping: `demoUrl` maps to HackQuest's `demoVideo` slot and `videoUrl`
maps to `pitchVideo`; the live app URL goes in the web form's MVP link (`projectLinks.mvpLink`). The
description renders as plain text (not markdown), so final copy is plain prose.

## Submission form (official site, logged-in browser)

| Field                                      | Value                                            |
| ------------------------------------------ | ------------------------------------------------ |
| Codebase URL                               | https://github.com/PhiBao/veilline               |
| App website URL                            | https://veilline.vercel.app                      |
| URL of your X post introducing the product | https://x.com/0xKiter/status/2135668386269192341 |
| Video pitch URL                            | https://youtu.be/41XgCtoQjF4                     |
| Custom Track                               | Zama                                             |

The HackQuest MCP `submit_project` tool returns `requires_more_info` for these four application
fields and tells the caller to use the official website, so the form was submitted in the logged-in
browser and verified afterwards through the MCP.

## Judge-only deployment details (saved in profile)

- Ecosystem: BNB Smart Chain; network: Testnet
- Details box: chainId 97, VeillinePoolV2 `0xba3d68460d1ebbfa7e236aca1a7cd0bfe398b436`, deploy tx
  `0x4296dc53237c3c56fbb56016a455473a0d9dd65b7aeec5990e112667a7faf455`, cUSDCMock
  `0xbD875FBC6048461f703691793049Da082CeF9e78`, app/code/explorer/Sourcify/proof/video links

## Posted description (plain text, as submitted)

veilline is a credit bureau you can use without handing over your financial life. Your repayment history builds a credit score and a credit line that stay encrypted on BNB Smart Chain, and only your own wallet can read them.

Borrowing today asks for one of two things: lock up more collateral than you borrow, or hand over payslips, statements and a credit report. veilline lets the contract do the underwriting on encrypted data instead.

Open a file and the contract creates an encrypted score and a 100 cUSDC starter line, with no collateral and nothing to liquidate. Draw cUSDC up to your sealed limit. Repay on time and the contract adds to your score and lifts your limit: 100, 250, 600, then 1,500 cUSDC. Switch the lens and Observer view shows sealed bars and ciphertext handles while My view asks your wallet to decrypt the numbers. Lenders and everyone else stay on the sealed side.

At the demo shop, the contract checks your sealed score and limit, pays the merchant in confidential cUSDC, and reveals one signed bit: eligible. The shop never sees your score, limit or debt. A service can also ask whether you meet a threshold, like 300 points and a 400 cUSDC line. Only you can start that check, so nobody can repeat questions and map your file.

Score, credit limit, debt, deposit and balances are FHE ciphertexts computed with Zama Protocol on BNB Smart Chain testnet. Only a few KMS-signed yes or no bits ever leave ciphertext: whether a loan closed, whether it defaulted, whether a merchant payment was eligible, and a passport verdict you start yourself. Each bit is verified onchain before any state changes.

One Solidity contract (VeillinePoolV2) holds all state. No backend, no database, no keeper. The browser encrypts inputs and decrypts only for the owner's wallet under an EIP-712 permit. Finalizing a repayment, a default or a merchant payment is permissionless once the KMS signs the bit. 36 contract tests and 24 browser tests pass.

Live at https://veilline.vercel.app. Contract VeillinePoolV2: 0xba3d68460d1ebbfa7e236aca1a7cd0bfe398b436, verified on BscScan and Sourcify. Code: https://github.com/PhiBao/veilline. Demo video (2:07, recorded on the live app with a real testnet checkout): https://youtu.be/mfMyPC43BNw. Pitch video (2:44): https://youtu.be/41XgCtoQjF4. Proof log with transaction hashes: docs/proof.md in the repo.

This is a testnet prototype. The tokens have no value, the pool is small, and the code is not audited. Someone patient can still create fresh wallets to farm reputation, so a real launch needs personhood checks and a first-loss reserve. That is the next thing to build.

Built for the BNB Privacy Hackathon, Zama track. The repo's Provenance section also discloses the founder's earlier Zama Season 2 project (PhiBao/cipher) and lists what veilline changes.

## Related product updates (same pass)

- Logo and lockup rendered as vector on the app's own fonts: `docs/media/brand/` (served at `/logo.png` and `/logo-wide.png`).
- Screenshots captured from production with the demo test wallet: `docs/media/screenshots/` + 1280×720 gallery crops.
- Demo shop restocked with 3 new Desk Lamp invoices (ids 10–12) so a fresh borrower at 100 pts / 250 limit can always check out; `apps/web/src/config.ts` points at them.
