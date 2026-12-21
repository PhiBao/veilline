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

## Remaining polish notes (for T22 final review)

- JS bundle >500kB warning (Zama SDK WASM/relayer code) — consider manual chunks / dynamic import for the SDK adapter in T22 if time allows; functionality unaffected.
- Connected-state screenshots (My view revealed values) to capture during founder wallet session and append here.
- OG image (1200×630) lands in T21; favicon SVG already present from T09.
