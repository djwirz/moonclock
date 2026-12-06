# moonclock

A wall piece for a dark room: a miniature moon that glows with the current phase, above a 24-hour dial whose two rim marks show local sunrise and sunset. It begins as a simulator in the browser, and may become a physical clock.

**Status:** slices 1 and 2 of 5 built: the astronomy core in [moonclock_core/](moonclock_core/) and a skeleton page in [site/](site/) that runs it in the browser (once GitHub Pages is on, at https://djwirz.github.io/moonclock/). Build and test the page with `tools/build_site.sh && node tests/site_smoke.mjs`; the moon and dial are still plain drawings. Design: [docs/spec.md](docs/spec.md) and [docs/adr/](docs/adr/). Designs waiting their turn: [docs/iterations.md](docs/iterations.md). Where the idea came from: [docs/handoff.md](docs/handoff.md).
