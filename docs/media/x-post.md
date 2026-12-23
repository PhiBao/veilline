# X post draft — veilline

Draft only. Not posted. Founder decision at Gate 3.

## Option A — single post (under 280 characters)

> Your credit file should not be a public record.
>
> veilline is an encrypted credit bureau on BNB Chain testnet. Borrow cUSDC with no collateral, build your limit by repaying, and pay a merchant from your line. The shop learns one bit: eligible. Only your wallet can read the file.
>
> https://veilline.vercel.app

Character count: 315 with the URL counted at 23. Trim to fit if posting as one tweet:

> Your credit file should not be a public record.
>
> veilline is an encrypted credit bureau on BNB Chain testnet. Borrow cUSDC with no collateral, repay to raise your limit, and pay a merchant from your line. The shop learns one bit. Only your wallet reads the file.
>
> https://veilline.vercel.app

Character count: 280. Verify in a counter before posting.

## Option B — thread

1. You should not have to hand over payslips, statements and a credit report to prove you can repay 100 dollars.

veilline is a credit file that stays encrypted. You build it by borrowing and repaying, and only your own wallet can read it.

2. Here is how it works. Open a file and you get a 100 cUSDC credit line. No collateral, nothing to liquidate. Repay on time and your limit steps up: 250, 600, 1,500 cUSDC. Score, limit and debt stay encrypted onchain the whole time.

3. Switch the lens. Observer view is what everyone else sees: sealed bars and ciphertext handles. My view asks your wallet to unlock the numbers. They never become public, not even to the lender.

4. Then spend it. At the demo shop you can pay a merchant from your credit line. The contract checks your sealed score and limit, pays the shop, and tells it one thing: eligible. The shop never sees your score, limit or debt. You get a privacy receipt.

5. The same trick answers questions. Need to show you have 300+ points and a 400 cUSDC line? The contract answers with one signed yes or no, worked out on encrypted data. Only you can start that check, so nobody can probe your file by repeating questions.

6. It runs on BNB Smart Chain testnet with Zama's FHEVM. I ran the whole loop from a real wallet: three draw and repay cycles to 300 points and a 600 cUSDC limit, then a 400 cUSDC merchant payment, ending at 400 points. The contract is verified on BscScan and Sourcify. 36 contract tests, 24 browser tests.

7. What is not solved: testnet tokens, no audit, a small pool, and fresh wallets can still farm reputation without personhood checks. The core idea works today.

Try it: https://veilline.vercel.app
Code: https://github.com/PhiBao/veilline

## Notes before posting

- Attach the demo video (and the pitch video) or quote the thread with it.
- Keep the wording plain. Numbers are from the recorded real-wallet run in `docs/proof.json` (`realWalletBrowserPass`).
- Do not add price talk, token talk, or "audited". The repo says testnet prototype, not audited.
