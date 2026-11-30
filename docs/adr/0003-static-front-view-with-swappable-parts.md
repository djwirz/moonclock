# ADR-0003: A static front-view simulator with swappable moon and dial

- Status: accepted
- Date: 2026-11-30

## Context
The point is to try several designs and keep what works. The moon's light matters most. The site should be free to host and safe to link from a portfolio.

## Options considered
1. **Front view, drawn by our own code**, the moon computed pixel by pixel (canvas or a small shader): full control over how light behaves; no free camera.
2. **A 3D engine scene:** viewing angles and materials come cheaply; a heavy dependency, and its realism can be mistaken for evidence about optics.
3. **Flat vector drawing only:** quick; cannot show glow, which is the point.

## Decision
A static site with no server, a front view, and a shared clock state that any dial renderer and any moon renderer can consume.

## Why
Designs can be swapped without touching the astronomy, and effort goes into the light. The cost is that viewing angle cannot be explored yet.

## Consequences
- Hosting on GitHub Pages, published from `main`.
- Each moon renderer states which mechanism it models and what it idealises.
- The simulator is not an optics test. Diffusion, bleed and edge sharpness need a physical proof of concept.
- Revisit a 3D view when viewing angle or depth becomes the open question.
