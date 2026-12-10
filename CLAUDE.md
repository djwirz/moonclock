# moonclock: instructions for Claude

A for-fun project: an astronomical wall clock with a glowing moon, built first as a browser simulator and iterated until one design is worth making by hand. Use they/them for Dan.

## Status
Slices 1 (core), 2 (skeleton page), 3 (moon), 4 (dial) and 5 (time travel) done: version one is complete. Code CAD and the 3D view are kept (ADR 0004). Hardware modules, slices 1 (simulated motors, ADR 0005, spec §9.1), 2 (index sensors and homing, ADR 0006), 3 (zone and summer time, ADR 0007) and 4 (light sensor and LED, ADR 0008) done; the planned module slices are finished. Size and depth: three designs to compare on the model page (`cad/variants.py`), not chosen. Designs waiting: `docs/iterations.md`.

## What matters
- The moon's light in a dark room is the point. The clock is a bonus.
- Get one version working, then iterate. Reuse the parts that survive.
- Dan will bend a design to what can be built; look for the elegant fit.

## How we work
- Pull requests only; never push to `main`. Merged PRs are the project's record.
- Spec first, then one thin end-to-end slice per PR. Start each slice in plan mode.
- Every decision that would be expensive to reverse gets an ADR in `docs/adr/` (format: ADR 0001). Don't decide silently in code.
- ADRs are written as `Accepted` in the PR that adds them; merging is the acceptance. Never rewrite a merged ADR's decision: add a new ADR that supersedes it.
- When the spec and the code disagree, stop and ask; update the spec in the same PR if the decision changes.
- A new design idea goes in `docs/iterations.md`, not into the slice in hand.
- Built with Claude Code in the open: note real AI mistakes in PR descriptions.

## Keep these apart
Astronomical correctness, optics, mechanics, industrial design and software architecture are separate questions. A simulator that looks right proves nothing about optics or mechanics. Hardware named anywhere is a candidate; no bill of materials until a proof of concept needs one.

## Constraints
- **Never commit a home location**, in code, fixtures, screenshots, URLs or PR text. The sample location is Greenwich (51.48, 0.00, `Europe/London`).
- The simulator sends nothing anywhere: a location entered by a viewer stays in their browser.
- Python for the astronomy core, runnable under MicroPython with single-precision floats (ADR 0002).
- Free tiers only for hosting.
- Never employer code, data or names beyond what's public.
- Numbers in docs: honest estimates in words, never false precision.
