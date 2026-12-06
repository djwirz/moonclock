# moonclock

A wall piece for a dark room: a miniature moon that glows with the current phase, above a 24-hour dial whose two rim marks show local sunrise and sunset. It begins as a simulator in the browser, and may become a physical clock.

**Status:** version one is built (all 5 slices): the astronomy core in [moonclock_core/](moonclock_core/), a page in [site/](site/) that runs it in the browser, a glowing moon drawn from a half-shade mechanism, a 24-hour dial lit by that moon in one dark scene, and time travel: play a day, a month or a year, or step and drag through time (live at https://djwirz.github.io/moonclock/). Playback is off when your device asks for less motion; stepping still works. Build and test the page with `tools/build_site.sh && node tests/site_smoke.mjs`. Moon surface map: NASA's Scientific Visualization Studio, CGI Moon Kit (SVS 4720), from Lunar Reconnaissance Orbiter data; NASA does not endorse this project. Test the moon, dial, playback and the recording encoder with `node tests/moon_test.mjs`, `node tests/dial_test.mjs`, `node tests/playback_test.mjs` and `node tests/gif_test.mjs`. Design: [docs/spec.md](docs/spec.md) and [docs/adr/](docs/adr/). Designs waiting their turn: [docs/iterations.md](docs/iterations.md). Where the idea came from: [docs/handoff.md](docs/handoff.md).

![One lunar month at Greenwich in the simulator: the moon waxes and wanes above the 24-hour dial, whose hand turns and whose sunrise and sunset marks drift.](docs/moonclock.gif)

The recording shows a screen drawing of the two mechanisms, not a lit object in a dark room; it is a low-fidelity GIF (24 frames, one lunar month at Greenwich in about 1.5 MB), made by stepping the live page and encoding the frames with `tools/gif.mjs`.
