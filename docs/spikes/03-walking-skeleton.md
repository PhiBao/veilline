# Walking skeleton checkpoint (T11, 2026-12-21)

## What is verified

- App builds (`vite build`), type-checks (`tsc --noEmit` clean), unit tests pass (9/9 web).
- Production preview served locally and rendered in headless Chromium (1280px): masthead (nav, Privacy Lens, BSC Testnet pill, Connect wallet), hero, sealed specimen chips, editorial steps, footer disclaimer all render with no runtime errors. Screenshot inspected during build.
- The exact on-chain path the UI drives was proved live in T02 (wrap → encrypt → ops → user decrypt → operator pull/push → silent-zero → KMS bit finalize) and at contract level by 27 Hardhat tests including draw/repay/tier-up and default collapse.
- UI flow machines (`src/flows/*`) call the same contract functions with the same argument shapes as the proved spike/tests; pending-resume reads `pendingClosedBit` from `getAccount` and never re-sends the first tx.

## What still needs a human wallet session

- A browser walkthrough with an injected wallet (MetaMask/Binance/OKX) signing: connect → switch/add BSC testnet → open file → draw → repay → limit step. This environment has no injected wallet, so it cannot be completed headlessly without stubbing signing (which the build rules forbid for the core claim).
- Next step for founder: open the deployed/preview app with the funded deployer wallet (`0xDbFe…E349`, 0.6 tBNB + test cUSDC from T02) or any fresh BSC-testnet wallet via the in-app test-token helper (T14), and run the flow once. Record tx hashes here and in `docs/proof.md` (T18) with external testers.
- Pool liquidity note: the deployed pool starts empty; the first UI walkthrough needs a lender deposit (Pool page, T12) or the deployer funds via the same UI once T12 lands.

## Status

Walking skeleton **code-complete and render-verified**; live wallet-signed pass pending founder session (not faked).
