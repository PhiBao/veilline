# T02 — BSC testnet FHEVM lifecycle spike

Date: 2026-12-21 · Chain: BNB Smart Chain testnet (97) · Script: `packages/contracts/scripts/spike.ts` (`pnpm --filter @veilline/contracts spike:bsc`) · Contract: `contracts/spike/SpikeVault.sol`

**Result: PASS** on all six unknowns (with one API correction, below). Real chain-97 transactions, real Zama relayer/KMS, official cUSDCMock. No mocks.

## Correction found (applies to VeillinePool)

- `FHE.div(euint64, euint64)` does not exist in `@fhevm/solidity 0.14.9`. Division is **encrypted ÷ plaintext scalar only**: `FHE.div(euint64, uint64)` (FHE.sol:5464). There is no ciphertext÷ciphertext.
- Fee math in `VeillinePool` must therefore be scalar: `FHE.div(FHE.mul(amount, uint64(FEE_BPS)), uint64(BPS))` (floor). Same semantics as planned. (This is the same constraint GhostLend documents.)

## Results per unknown

| #   | Unknown                                    | Result                                                                                                                                                                                                                                                                                                                                   | Evidence                                                                                             |
| --- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 1   | USDCMock faucet + wrap                     | **PASS** — `USDCMock.mint(address,uint256)` is public; `approve(cUSDCMock)` then `cUSDCMock.wrap(self, 500e6)` credits 500.00 cUSDC, decryptable balance delta verified.                                                                                                                                                                 | mint `0xc89ff99a…0c13fc`, wrap `0x6eba7ee8…2e793ab7`                                                 |
| 2   | `setOperator` / `isOperator` shape         | **PASS** — deployed cUSDCMock is OZ 0.5.3-style: `setOperator(address,uint48)` (2-arg) works; `isOperator(address,address)` returns a **single bool word** (raw call = 1 word), not a tuple. Frontend ABI uses `(bool)`.                                                                                                                 | setOperator `0x90bdf6e7…6891e8738a`, gas 51210                                                       |
| 3   | Encrypted input → FHE ops → user decrypt   | **PASS** — `store(250)` then `compute()` (add/ge/select/min/mul/div-scalar); SDK `decryptValues` returned value 250, sum 257, fee 2, min 50, sel 250, ge 1.                                                                                                                                                                              | store `0x3e097c96…083e60`, compute `0x01fe4d9b…c8a4417`                                              |
| 4   | Operator pull / push / silent-zero         | **PASS** — `confidentialTransferFrom` via `allowTransient`+`toExternal` pulled exactly 200.00 cUSDC (`received` handle decrypts to 200000000); `confidentialTransfer` push returned funds (balance back to post-wrap value); oversized pull (999,000 cUSDC) returned **received = 0** with no revert.                                    | deposit `0x017d62ac…7788a2db5`, withdraw `0xa3fd9309…6a044b20b88`, huge/silent-zero `0x09db0381…aca` |
| 5   | Public decrypt `ebool` + `checkSignatures` | **PASS** — `makePubliclyDecryptable(_ge)`, SDK `decryptPublicValues` returned `abiEncodedClearValues = abi.encode(bool)` (`0x…0001`) + proof; `finalizeBit` accepted it on-chain (`bitResult=true`). Tampered cleartext (`false` + real proof) **reverted** before the real finalize. euint64 0/1 fallback not needed.                   | requestBit `0x3996a1e6…02714936e9df`, finalize `0xd737a025…c4cd20b0ba`                               |
| 6   | Relayer host + limits/headroom             | **PASS** — `bscTestnet` preset relayer `https://relayer.testnet.zama.org` (no API key), gateway chain 10901. Gas per op is small (below). HCU is not directly readable on-chain; per-tx op counts are tiny (compute = 5 scalar ops), consistent with the 20M tx / 5M depth caps. Local cleartext HCU measurement deferred to T07 report. | gas: store 289711, compute 514128, deposit 619201, requestBit 101816, finalize 380058                |

SpikeVault (this run): `0xbce84a6c7bec94bfd5b71cb6014090b073a94b82` · deploy `0x66ccbdc7…d20b0ba`
Deployer: `0xDbFe5c4d0256D2459bB216caB905999Ca41bE349` · cUSDCMock `0xbD875FBC6048461f703691793049Da082CeF9e78` (underlying verified = USDCMock `0xf468…24dc`, decimals 6)

Explorer (replace chain-97 blockscout/browsing as available): `https://testnet.bscscan.com/tx/<hash>`.

## Notes for downstream tasks

- `isOperator` ABI: single `bool`. `setOperator(address,uint48)`.
- `_fee`: scalar mul/div only. FHE `mul(euint64,euint64)` exists but scalar overloads are cheaper; use scalars.
- `FHE.toBytes32(ebool/euint64)`, `FHE.toExternal`, `FHE.makePubliclyDecryptable(ebool)`, `FHE.ge(euint64,euint64)`, `FHE.checkSignatures(bytes32[], bytes, bytes)` all verified in 0.14.9.
- SDK (Node `node()` + `web()` shape): `sdk.encrypt({values:[{value,type:"euint64"}],contractAddress,userAddress})`, `sdk.permits.grantPermit([...])`, `sdk.decryption.decryptValues([{encryptedValue,contractAddress}])`, `sdk.decryption.decryptPublicValues([handle])` → `{clearValues, abiEncodedClearValues, decryptionProof}`.
- Publicnode RPC worked for all reads/writes. Fallback BSC RPC retained in config.
- First partial run (steps 1–3) deployed `SpikeVault 0x6ea10fc453d18484ef2469908b1d2379b5ab180a`; canonical PASS run above redeployed fresh.

## Verdict

**Proceed to T03.** No fallback needed. Remaining risk is ordinary implementation risk (ACL hygiene, HCU on larger pool functions), handled in T04–T07 tests.
