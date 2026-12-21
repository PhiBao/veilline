# Design review (T16 polish pass 1 + T22 final — updated at T16)

Screenshots in `docs/design-review/` (headless Chromium, production preview build):
`home-desktop.png`, `pool-desktop.png`, `home-mobile.png`, `pool-mobile.png`, `how-mobile.png`.
Connected-wallet states (My view values, draw/repay steps) use the same tokens/components and are
type-checked + unit-tested; they require an injected wallet, so they are verified in the founder
session (see `docs/spikes/03-walking-skeleton.md`) rather than screenshots here.

## Anti-slop checklist (DESIGN.md §7)

| #   | Rule                                                       | Verdict                                                                                                                             |
| --- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1   | No purple/teal gradients, glass, neon, confetti/emoji      | ✅ Bone paper + ink/forest/seal/gold only; no gradients except none; no emoji                                                       |
| 2   | No bento grids or repeating rounded cards                  | ✅ Ledger sheets with hairline/double rules; radius 0–2px only                                                                      |
| 3   | No fake numbers in Observer view (real handles/bars only)  | ✅ Observer shows real ciphertext handles; landing specimen is explicitly labelled "Sealed specimen" with handle chips, no balances |
| 4   | No stock illustrations / generic icons / icon-only buttons | ✅ Mark is bespoke SVG (tier rules + cipher bar); copy buttons have text + aria-labels                                              |
| 5   | One accent system (forest/seal/gold)                       | ✅ All states use the three accents from tokens                                                                                     |
| 6   | Intentional with fonts loaded + motion disabled            | ✅ Fraunces/Public Sans/IBM Plex Mono bundled; reduced-motion media query zeroes transitions; layout holds without animation        |
| 7   | Plain copy, no hype/exclamations                           | ✅ Calm editorial copy throughout                                                                                                   |
| 8   | No framework-default focus/scrollbars/buttons              | ✅ Custom tokens on buttons/inputs/chips; visible 2px focus outlines                                                                |
| 9   | No dead links; disabled actions explain why                | ✅ Disabled reasons in copy (Observer Max hint, wrong-network banner, pending notices); footer/contract links live                  |
| 10  | No layout shift on decrypt                                 | ✅ Cipher bars reserve width; values swap into reserved rows                                                                        |

## Issues found in pass 1 screenshots and fixed

1. **Mobile masthead wordmark clipped / connect button awkward** — first row was squeezed by wrapped flex rows. Fixed: masthead top/bottom padding + row-gap on mobile, right cluster full-width, connect button stretches. Re-shot `home-mobile.png` confirms.
2. **Pool counter labels wrapped** ("WITHDRAW CALLS", "LOANS OPENED" two lines) — shortened to single-word labels (Loans/Repaid/Defaults/Deposits/Withdrawals). Re-shot `pool-desktop.png`.
3. **Boundary table on mobile** — correctly scrolls horizontally inside its bordered container (by design); first columns remain legible. No change.

## T22 final review (2026-12-21)

- **Lint:** `pnpm lint` exits 0 (Biome schema-version infos only). Fixes applied in T22: template literals, SVG `<title>`s, semantic term chips (aria-pressed), Privacy Lens without invalid role-group suppression, TierLadder `role="img"` containers, test-dir `noExplicitAny` override, CSS specificity suppression with justification.
- **Tests:** contracts 27/27 (Hardhat FHEVM cleartext), web unit 15/15 (Vitest), Playwright e2e 14/14 (desktop + mobile projects: disconnected, wrong-network switch, observer/my-view stubbed-wallet states, reduced motion, live pool counters).
- **Dependency audit:** `pnpm audit` clean after workspace overrides (`ws` ^8.23.0, `zod` ^4.6.6 — both transitive via viem/Zama SDK).
- **Secret scan:** no `.env` tracked; no key-shaped strings in tracked files or the built bundle; no `dangerouslySetInnerHTML`; no third-party scripts (fonts bundled, CSP in `vercel.json`).
- **Bundle:** Vite chunk-size warning accepted (Zama SDK is large; splitting the SDK behind dynamic import was judged riskier than the warning at this stage — noted, not hidden).
- **Connected-state screenshots:** still pending an injected-wallet session (mocking signing for screenshots would misrepresent the core flow). Disconnected/pool/how states are screenshot-verified above.

### Finalist-bar self-check (AGENTS §23, honest)

| Axis         | Score   | Basis                                                                                                                    |
| ------------ | ------- | ------------------------------------------------------------------------------------------------------------------------ |
| Technicality | 8       | Live FHEVM state machine, KMS two-bit finality, 27 adversarial tests, HCU/size report                                    |
| Practicality | 7       | End-to-end on-chain proven incl. spike; browser wallet-signed pass + external runs pending founder/testers               |
| Originality  | 7       | Bureau-only encrypted state machine; capped by Polaris prior art (disclosed)                                             |
| UI/UX        | 8       | Screenshot-verified editorial system, Privacy Lens, narrated steps, e2e states                                           |
| WOW          | 8       | Privacy Lens un-redaction + limit stepping privately on live testnet                                                     |
| Demo         | 7       | Async judging: self-serve path + proof links verified; live walkthrough pending wallet session                           |
| Presentation | 8       | README/docs/diagrams/proof log complete                                                                                  |
| **Average**  | **7.6** | Below the 8+ top-10 bar mainly on practicality/demo (pending human wallet runs, H5) — named gap for Gate 3, not inflated |

## Remaining polish notes (for T22 final review)

- JS bundle >500kB warning (Zama SDK WASM/relayer code) — accepted in T22 (see above); revisit only if load performance becomes a judging issue.
- Connected-state screenshots (My view revealed values) to capture during founder wallet session and append here.
- OG image (1200×630) landed in T21; favicon PNGs + SVG present.
