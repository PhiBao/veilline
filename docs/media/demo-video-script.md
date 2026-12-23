# veilline demo video — script and shot list

Project: `~/open-video-demo/videos/veilline-demo` (open-video-demo toolkit).
Output: `docs/media/veilline-demo.mp4` (+ `docs/media/veilline-demo.srt`).
Voice: en-US-GuyNeural, rate -4%. 1920x1080, 30 fps, burned subtitles.

The recording runs against the live app `https://veilline.vercel.app` with an injected test wallet
(`0x20B2…75Ce`, testnet only) that is already connected. The shop purchase is a real transaction
on BNB Smart Chain testnet (`WALLET_BROADCAST=1`), not a staged success screen.

| #   | id           | screen                                                                                                      | narration                                                                                                                                                                                                                                                                                            |
| --- | ------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `s1_hook`    | title card (paper, forest rail, serif)                                                                      | This is veilline. A credit file that stays sealed while you use it. Your repayments build a score and a credit line. Then you borrow against it, and spend it at a shop. Nobody else can read it. Not even the lender.                                                                               |
| 2   | `s2_sealed`  | live app in Observer view: sealed passport bars, credit file with ciphertext handles                        | Here is the app the way anyone else sees it. The passport shows sealed bars. The credit file is a list of ciphertext handles. There is no score to read, no limit, no balance, and no debt. The numbers live on the public chain, locked in ciphertext.                                              |
| 3   | `s3_unlock`  | click My view, wallet signs, numbers open (300 pts, 600.00 cUSDC, Established)                              | Now switch the lens to My view. Your wallet signs one permit, the decryption service checks the file is yours, and a moment later the numbers open: three hundred points, a six hundred cUSDC credit line, and the Established tier. The contract did that math on ciphertext the whole time.        |
| 4   | `s4_file`    | credit file ledger and credit journey (300 pts, 600.00 cUSDC line, 3 repaid, 0 defaults)                    | Your file is a running record. Three loans repaid, no defaults, and a limit that climbed from a hundred cUSDC to six hundred. Every repayment added to your score, and the contract enforced each limit without ever seeing it.                                                                      |
| 5   | `s5_shop`    | /shop demo checkout: click Pay privately on the 150 cUSDC Desk Lamp; steps run and settle; "Paid privately" | Spending works the same way. Pick a one hundred fifty cUSDC desk lamp in the demo shop. The app sends the purchase to the contract, and the contract checks your sealed score and your sealed limit, then pays the shop in confidential cUSDC. The only thing the shop learns is one word: eligible. |
| 6   | `s6_receipt` | scroll to the privacy receipt and the updated card (copies 3 of 3 -> 2 of 3)                                | And here is the receipt. The price is public because the shop lists it. Your score, your credit limit and your new debt stay sealed. Anyone can see the payment happened. Nobody can see what it cost you in credit.                                                                                 |
| 7   | `s7_close`   | close card (serif): tagline, headline, links                                                                | veilline is live on BNB Smart Chain testnet. Open a file, draw without collateral, repay on time, and pay a merchant without showing your life. Everything is at veilline dot vercel dot app.                                                                                                        |

## What the recording actually did on BSC testnet

Demo wallet `0x20B276a0bfcC2639cC5f1f7583c9B1F3201875Ce` (test-only key, seeded on VeillinePoolV2
with 3 repaid cycles and one eligibility check: 300 pts / 600 cUSDC / repaid 3 / verdict eligible).
The purchase filmed in the final cut paid shop invoice 2 (Desk Lamp, 150 cUSDC + 0.75% preferred fee):

- `MerchantCheckRequested` (invoice 2, payInvoice): `0x68c59ecaec6a86a021f89133cbdcf17369b955301d7dc9e42a47085bf4f2fa21`
- `MerchantPaid` (invoice 2, finalizeMerchantPayment): `0xf65301c61cd213bd90f6f062cb86cff37c6abd2c65c7a80053e25c26af598beb`

The same wallet had already paid invoice 1 in an earlier take (`0x8a37…b8d1ef` / `0x71db…558a`), which
was repaid (`0x462c…bded` / `0xa958…3f97`) before the final re-record so the shop button was enabled again.

## Re-running

```bash
cd ~/open-video-demo
WALLET_BROADCAST=1 ./scripts/run.sh --project veilline-demo
```

`veilline-demo/WALLET_BROADCAST=1` makes the injected wallet broadcast the checkout transaction.
The demo account in `wallets/.env` is seeded with 300 pts / 600 cUSDC / 3 repaid / 1 eligibility
check. If the lamp inventory is used up, reset with `packages/contracts/scripts/live-run-v2.ts`
patterns or pick another invoice id in `apps/web/src/config.ts`.

One fix was needed in the toolkit for this demo: `scripts/wallet_inject.py` now checksums the `to`
address (and access-list entries) before signing, because dapps like veilline pass lowercase
addresses and `eth_account` rejects them.
