# Demo rehearsal & access check (T24, 2026-12-21)

No video was recorded and no X post was made (founder decisions at Gate 3, H7/H8). This rehearsal covers the
judge self-serve/live path timing and logged-out link checks only.

## Full checks re-run after final formatting

- `pnpm lint` — exit 0 (Biome schema infos only)
- Contracts: 27/27 Hardhat tests pass
- Web unit: 15/15 Vitest pass
- Web e2e: 14/14 Playwright pass (desktop + mobile, incl. stubbed-wallet wrong-network switch)
- `pnpm audit` — no known vulnerabilities (after ws/zod overrides)
- `verify:proof` — ALL PASS (pool bytecode, token(), deploy tx, spike vault; external runs recorded: 0)
- Web build — succeeds (SDK chunk-size warning accepted, see T22)

## Logged-out access check

Local production preview (headless Chromium, no wallet):

- `/` renders heading + specimen + steps. PASS
- `/pool` renders heading; live pool counters load from BSC testnet RPC without a wallet. PASS
- `/how` renders boundary table + connect-to-try. PASS
- `/og.png`, `/favicon.svg` return HTTP 200. PASS

Public proof links (fetched logged-out):

- Sourcify contract page — PASS: "VeillinePool … Exact Match", Runtime 12,314 bytes, deployer/tx match.
- BscScan address page — automated fetch was blocked by the explorer (bot protection); chain state itself was verified directly via RPC (`verify:proof` PASS: bytecode, token(), deploy receipt). Human browsers are unaffected.
- `https://veilline.vercel.app` and GitHub repo URL — not yet live (H4/H2 founder actions); placeholders in submission package. NEEDS-ME.

## Judge path timing (target ≤ 3:00, async-friendly)

| Time      | Beat                                                                    | Status                                                                          |
| --------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 0:00–0:20 | Identity + connect + network pill                                       | Rehearsed (disconnected/stubbed states pass e2e)                                |
| 0:20–0:50 | Observer vs My view + `/how` ACL refusal                                | Observer verified; My-view decrypt needs injected wallet session                |
| 0:50–1:50 | Draw → repay → limit steps up (explorer beside app)                     | Contract path live-proved (T02 + tests); UI wallet pass pending founder session |
| 1:50–2:30 | Default bit: request → KMS → finalize; public event vs private collapse | Contract-proved; UI pending wallet session                                      |
| 2:30–3:00 | Proof links + boundary summary                                          | Verified (Sourcify/RPC/proof log)                                               |

Reliable-path controls already in UI: wrong-network switch banner, test-cUSDC helper, RPC fallback, relayer retries, pending-flow resume after reload, silent-zero notices. None replaces the core claim with a recording or fixture.
