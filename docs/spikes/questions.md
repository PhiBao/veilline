# Workshop questions (H1 — Zama BNB workshop, 2026-12-22 10:00 UTC)

Bring to https://luma.com/zama-bnb-workshop. Spike answers already verified on chain 97
(`docs/spikes/01-bsc-fhevm-lifecycle.md`) are marked ✅ — ask for confirmation/best practice.

1. ✅ cUSDCMock wrap/operator/silent-zero: USDCMock.mint is public; wrap works; `setOperator(address,uint48)` 2-arg; `isOperator` returns single bool; oversized `confidentialTransferFrom` returns 0 handle without revert. Confirm this is the intended testnet UX for Lend/Borrow flows.
2. ✅ ebool public decrypt: SDK 3.9.2 `decryptPublicValues` returns `abi.encode(bool)`; on-chain `FHE.checkSignatures` accepts it; tampered cleartexts revert. Confirm no planned encoding change before Jan 15.
3. HCU headroom on BSC testnet: is there a way to read HCULimit (per-tx/depth/block) for chain 97, and any BSC-specific caps vs Sepolia? Our heaviest txs do ~10 scalar ops.
4. Relayer stability/support: shared testnet relayer (`relayer.testnet.zama.org`) rate limits / SLA during judging week? Any recommended RPC for BSC testnet reads under load?
5. Feedback on framing: encrypted credit bureau (behavioral score → limit, no collateral/liquidation) vs prior Polaris (PL Genesis) and GhostLend (S3). Any positioning/technical guidance so Zama judges read differentiation correctly?
6. Mainnet-readiness expectations for Season 6: any checklist beyond verified contracts + docs (e.g., HCULimit contract handling, abuse/Sybil expectations)?
7. Season 6 bonus pool: confirm same-GitHub-account matching for prior-season (S5) submitters; no extra application needed.
