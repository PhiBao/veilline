# veilline pitch — speaker notes

The deck lives in `~/open-slide/slides/veilline-pitch/index.tsx` (open-slide template).
The same notes are stored in the deck's `notes` export, so presenter view shows them beside the timer.
The recorded pitch video (`docs/media/veilline-pitch.mp4`) narrates these notes verbatim.

Run the deck: `cd ~/open-slide && npm run dev` → open `/s/veilline-pitch`, press `F` for fullscreen play mode, arrows to move.

Slides: 9. Spoken length: about 2 minutes 45 seconds.

---

## 1. Cover — "veilline / The credit bureau nobody can read."

On screen: wordmark, tagline, sealed passport card, links.

Say:

> This is veilline, a credit file that stays sealed while you use it. Your repayments build a score and a credit line inside an encrypted contract. You borrow against it and spend it at checkout. Nobody else can read it, not even the lender.

## 2. The problem — "Borrowing asks you to show everything, or lock up more than you need."

On screen: two cards (overcollateralized DeFi; lender with payslips and statements), then the forest-green line naming veilline.

Say:

> Think about what borrowing costs you today. Onchain you lock up more than you borrow, and anyone can watch your position. With a lender you hand over payslips, statements and a credit report. Both make you show your whole financial life for one answer.

## 3. The product — "Borrow with no collateral. Build credit while it stays sealed."

On screen: four steps (open a file, draw, repay on time, spend and prove) and the tier ladder 100 → 250 → 600 → 1,500 cUSDC.

Say:

> veilline keeps that answer encrypted. You open a file, get a hundred cUSDC starter line, and draw with no collateral. Repay on time and your limit steps up: two fifty, six hundred, fifteen hundred. Nothing to liquidate, because there is no collateral.

## 4. The moment — "Same file. Two views."

On screen: left panel Observer (sealed bars and ciphertext handles), right panel My view (300 pts, 600.00 cUSDC line, Established, owed 0.00).

Say:

> Here is the part that matters. Observer view shows bars and ciphertext handles, the whole public picture. Switch to My view and sign once, and the same file opens for you: three hundred points, a six hundred cUSDC line, Established. The contract did the math without seeing it.

## 5. Spend it privately — "Buy now, reveal nothing."

On screen: four steps of a checkout and the privacy receipt line.

Say:

> Now spend it. Pick a four hundred cUSDC item in the demo shop. The contract checks your sealed score, your sealed limit and the pool funds, then pays the merchant in confidential cUSDC. The shop learns one bit: paid, or not eligible. You get a receipt and repay it from the app.

## 6. The passport — "A passport that answers questions, not data."

On screen: a service asks "Does this person have 300+ points and a 400 cUSDC line?"; the contract answers "Eligible. One signed bit."

Say:

> The same trick proves things without telling them. A service asks: does this person have three hundred points and a four hundred cUSDC line? The contract replies on ciphertext with one signed bit. Only you can start a check, so nobody can repeat questions and map your file.

## 7. Proof — "Real money moved. Real numbers stayed hidden."

On screen: 400 pts after 4 real repayments, 400 cUSDC paid to a demo merchant, 36 + 24 tests, 2 bits ever public; contract address and links.

Say:

> This runs on BNB Smart Chain testnet. In a real browser wallet I repaid four loans, reached four hundred points and a six hundred cUSDC line, then paid a merchant four hundred cUSDC. The contract is verified, thirty-six contract tests and twenty-four browser tests pass, and an outside wallet gets refused by the decryption network.

## 8. Limits — "A testnet prototype with one unsolved problem."

On screen: Working today vs Still ahead.

Say:

> I will be straight about what is not solved. Tokens are testnet only, the pool is small, and the code is not audited. Someone patient can still make fresh wallets, so a real launch needs personhood checks. That is what I would build next. The rest is here, and it works.

## 9. Close — "Prove you're good for it. Keep your life to yourself."

On screen: closing statement, live link, repo.

Say:

> veilline lets you prove you are good for it without showing your life. It is live at veilline dot vercel dot app. Open a file, toggle the lens, and pay a demo merchant yourself. Thank you.

---

## Delivery notes

- Pause after "Same file. Two views." for a beat; slide 4 is the moment the product lands.
- If you are cut short, slides 1, 4, 5, 7, 9 carry the whole pitch in about 80 seconds.
- Numbers to keep exact: 300 pts / 600 cUSDC / Established in the demo run; 400 pts after 4 repayments; 400 cUSDC paid to the merchant; 36 contract tests + 24 browser tests.
- Do not claim an audit, mainnet, or real-money value. The tokens are testnet tokens.
- Useful answer if asked "what stops farming a fresh wallet?": nothing yet on a testnet; that needs personhood checks and a first-loss reserve, which slide 8 says.
