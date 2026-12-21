# HCU / gas report (T07)

## Method and honesty note

HCU (Homomorphic Complexity Units) is enforced by the Zama coprocessor per-transaction (20M), depth (5M), and per-block caps, but the live BSC testnet exposes no public HCU-reading API used here, so exact HCU per function cannot be read off-chain. This report bounds cost two ways: (1) live gas + op counts from the T02 spike on chain 97, and (2) per-function FHE op enumeration for `VeillinePool`. Local cleartext tests (27 passing) exercise every function; their gas is EDR-local and not representative of live coprocessor cost, so it is not quoted as HCU.

## Live anchor points (T02 spike, chain 97, real relayer/KMS)

| Spike tx                  | What it did                                                          |                       Gas |
| ------------------------- | -------------------------------------------------------------------- | ------------------------: |
| `store`                   | fromExternal + allow                                                 |                   289,711 |
| `compute`                 | add + mul + div(scalar) + min + ge + select (5-op bundle)            |                   514,128 |
| token deposit path        | fromExternal + transferFrom (ge/select/sub/add inside token) + allow |                   619,201 |
| withdrawAll               | transfer push                                                        |                   391,612 |
| requestBit                | gt-analog ge cost class + makePubliclyDecryptable                    |                   101,816 |
| finalizeBit               | checkSignatures + decode                                             |                   380,058 |
| wrap / setOperator / mint | token admin                                                          | 354,360 / 51,210 / 35,475 |

## Per-function FHE op budget (VeillinePool)

Counting each FHE op once (token-internal ge/select/sub/add counted inside pull/push):

| Function                      | FHE ops (pool-side)                                                         | Class vs spike anchors                       |
| ----------------------------- | --------------------------------------------------------------------------- | -------------------------------------------- |
| `openAccount`                 | 6× asEuint baselines (no binary ops)                                        | ≤ store                                      |
| `deposit`                     | fromExternal + pull(ge,select,sub,add) + 2×add                              | ≈ spike deposit path (~0.6M gas)             |
| `withdraw`                    | fromExternal + 2×min + 2×sub + push(transfer)                               | ≈ spike withdraw path                        |
| `draw`                        | fromExternal + 2×min + mul + div + add + sub + add + push                   | heaviest single tx; ~2 spike-compute bundles |
| `repay`                       | fromExternal + pull + min + sub + sub + min + sub + add + eq + push(refund) | heaviest with draw; still small op count     |
| `finalizeRepay` (on-time)     | checkSignatures + ge + select + add + 3×(ge+select) limitFor                | ≈ spike finalizeBit + small selects          |
| `finalizeRepay` (late/small)  | checkSignatures only (+ baseline reset)                                     | ≈ spike finalizeBit                          |
| `requestDefault`              | gt only                                                                     | ≈ spike requestBit                           |
| `finalizeDefault` (defaulted) | checkSignatures + min + sub                                                 | ≈ spike finalizeBit                          |
| `finalizeDefault` (cleared)   | checkSignatures only                                                        | ≈ spike finalizeBit                          |

Depth: every function is a shallow chain (longest dependent chain is the tier select-chain in `_limitFor`: ge→select→ge→select→ge→select, depth 6) — far below the 5M depth cap. Per-tx op counts are in the low tens at most, vs 20M HCU cap; live gas for analogous bundles was ≤0.65M. **Judgement:** comfortable headroom; if a future live tx ever hits `HCUBlockLimitExceeded`, the remedy is retry-next-block (documented in the Zama HCU guide), and no function needs splitting at MVP scope.

## Contract size

Deployed bytecode: **12,314 bytes** (init 13,479) — under the 24,576-byte EIP-170 limit with ~50% headroom. Measured at T07 from Hardhat artifacts.
