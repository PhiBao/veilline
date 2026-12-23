# veilline pitch — speaker notes (short cut)

How this differs from the demo: the demo video (2:07) shows the product working screen by screen.
This pitch does not re-walk the product. It makes the case around it: the problem, the insight,
what changed, the proof, the honest limit. Spoken length: **about 1 minute 50 seconds** (277 words).
Slides: 9.

The deck lives in `~/open-slide/slides/veilline-pitch/index.tsx` and the same text is stored in its
`notes` export, so presenter view shows it beside the timer. Run it with
`cd ~/open-slide && npm run dev`, open `/s/veilline-pitch`, press `F` for fullscreen play mode,
arrow keys to move.

> Note on the recorded file: `docs/media/veilline-pitch.mp4` (2:44) is the earlier cut narrated
> from the first, longer notes. These shorter notes are the current deck notes; the video was not
> re-recorded.

---

## 1. Cover — "veilline / The credit bureau nobody can read."

On screen: wordmark, tagline, sealed passport card.

Say:

> veilline is a credit bureau that never reads your file. You build a credit score by repaying, and spend it without exposing your finances.

## 2. The problem — "Borrowing asks you to show everything, or lock up more than you need."

On screen: two cards (overcollateralized DeFi; lender with payslips and statements).

Say:

> DeFi cannot lend without collateral because everything is public. A normal lender solves that by collecting your payslips, statements and a credit report. Either way, you pay for credit with your capital or your privacy.

## 3. The product — "Borrow with no collateral. Build credit while it stays sealed."

On screen: four steps and the tier ladder.

Say:

> veilline moves the underwriting inside an encrypted contract. It sees your repayments, updates a score and a limit on ciphertext, and enforces the limit without ever opening it. A missed payment is settled by one signed bit.

## 4. The moment — "Same file. Two views."

On screen: Observer panel (sealed bars, ciphertext handles) next to My view (300 pts, 600.00 cUSDC, Established).

Say:

> One wallet signature opens the file for its owner. Everyone else, including the lender, still sees ciphertext. That is the promise on one screen, and the demo walks through it.

## 5. Spend it privately — "Buy now, reveal nothing."

On screen: checkout steps and the privacy receipt line.

Say:

> Credit matters when you can spend it. At checkout the merchant is paid from the line and learns one bit: eligible. Not your score, your limit or your debt. The demo shows a real purchase on testnet.

## 6. The passport — "A passport that answers questions, not data."

On screen: a service asks "Does this person have 300+ points and a 400 cUSDC line?"; the contract answers "Eligible. One signed bit."

Say:

> The same trick answers yes or no for any service, like whether you meet a credit threshold. Only you can start a check, so nobody can probe the file by repeating questions.

## 7. Proof — "Real money moved. Real numbers stayed hidden."

On screen: 400 pts after 4 real repayments, 400 cUSDC paid to a demo merchant, 36 + 24 tests, 2 bits ever public; contract and links.

Say:

> It is live on BNB Smart Chain testnet: verified contract, thirty-six contract tests and twenty-four browser tests, and a real wallet run that repaid four loans, reached four hundred points and paid a merchant four hundred cUSDC.

## 8. Limits — "A testnet prototype with one unsolved problem."

On screen: Working today vs Still ahead.

Say:

> It is still a testnet prototype. Not audited, a small pool, and fresh wallets can farm reputation, so a real launch needs personhood checks. That is what I would build next.

## 9. Close — "Prove you're good for it. Keep your life to yourself."

On screen: closing statement, live link, repo.

Say:

> veilline makes credit private by default. Try it at veilline dot vercel dot app.

---

## Delivery notes

- The demo carries the screen tour. In the pitch, point to it once at slide 4 and once at slide 5; do not describe every panel.
- If you have only 60 seconds: slides 1, 2, 3, 7, 9. That is the problem, the idea, the proof, the ask.
- Numbers to keep exact: 300 pts / 600 cUSDC / Established in the demo run; 400 pts after 4 repayments; 400 cUSDC paid to the merchant; 36 contract tests + 24 browser tests.
- Do not claim an audit, mainnet, or real-money value. Tokens are testnet tokens.
- If asked "what stops farming fresh wallets?": nothing yet on a testnet; it needs personhood checks and a first-loss reserve (slide 8).
