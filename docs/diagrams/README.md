# README diagrams

Built with the [diagram-design](https://github.com/cathrynlavery/diagram-design) skill, using the veilline brand skin from `docs/DESIGN.md` (custom, unsaved profile — not the skill's shipped default skin): paper `#F3EFE6`, ink `#171512`, muted `#5A5448`, accent forest `#1E4B3A`, external/link gold `#8C6A24`, danger seal `#B83A26`; Fraunces / Public Sans / IBM Plex Mono; `doc-inline` 960×600 presets (the access matrix uses the skill's parametric matrix width, 1084×560).

| Source (HTML, source of truth) | Type                                   | Question it answers                                                        | Exports                                              |
| ------------------------------ | -------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------- |
| `how-it-works.html`            | State machine (lifecycle/guards)       | How does a credit file become a credit line — and what happens on default? | `how-it-works.png`, `how-it-works.svg`               |
| `repayment-sequence.html`      | Sequence (5 lifelines, 10 messages)    | What happens on one repayment, and what actually leaves ciphertext?        | `repayment-sequence.png`, `repayment-sequence.svg`   |
| `privacy-boundary.html`        | DP security matrix (5 roles × 9 items) | Who can read what (observer, owner, lender, contract, KMS)?                | `privacy-boundary.png`, `privacy-boundary.svg`       |
| `system-architecture.html`     | Architecture (3 zones, 7 nodes)        | What runs where, and why is there no backend?                              | `system-architecture.png`, `system-architecture.svg` |

## Regeneration

Run from this directory (`docs/diagrams/`):

```bash
# 1. Self-check every HTML source (accessible SVG contract + single-file safety)
for f in how-it-works repayment-sequence privacy-boundary system-architecture; do
  python3 ~/.opencode/skills/diagram-design/scripts/self_check.py "$f.html"
done

# 2. Export standalone SVGs (skill helper; prefixes defs IDs per slug)
for f in how-it-works repayment-sequence privacy-boundary system-architecture; do
  python3 ~/.opencode/skills/diagram-design/scripts/export_svg.py "$f.html" "$f.svg"
done
# Then replace the default Google Fonts @import in the exported SVG with the veilline
# font import (Fraunces / IBM Plex Mono / Public Sans), XML-escaped (`&amp;`).

# 3. Export PNGs at 2x (diagram only, via the skill's Playwright procedure)
#    — uses Python Playwright (installed) and screenshots the first <svg> element.
```

Assumptions noted beside the deliverable (per skill §3): the skill's style-guide gate was bypassed deliberately because the repo already defines its own brand tokens (`docs/DESIGN.md`); diagrams use those tokens instead of the shipped default palette/fonts. The matrix HTML was generated deterministically from the DP security matrix formulas; its generator was a throwaway build script and is not part of the repo.

## Geometry notes

- Connectors are orthogonal (rounded elbows `r=8`), arrow labels sit on opaque paper masks with 6–10px clearance, and labels stay clear of nodes drawn after them.
- Focal color budget: forest accent on the happy path (`Repaid · tier up`, the `closed` arrow, the final private-limit return) and seal danger only on the terminal default; gold is reserved for external/KMS calls.
