# moonclock: spec (draft)

Follows the kit's artifact spec, then adds the design and the slice plan.

## 1. One line
A browser simulator of a wall piece with a glowing moon and a 24-hour sun dial, for deciding whether to build the real one.

## 2. Skills it proves
None targeted. This is for fun.

## 3. Problem and users
- Who: Dan first; anyone who follows the portfolio link second.
- Today: the idea exists as notes. There is no way to see it, or to compare designs.
- Why it matters: seeing it work in a dark room is how Dan decides what, if anything, to build.

## 4. Scope

**Must have (version one)**
- A front view in a dark room: the moon above, the dial below, as two parts of one piece.
- A moon that glows with the phase for the chosen date, waxing and waning, with its light on the wall around it. It is the centre of the work.
- A 24-hour dial with one hand and two rim marks for local sunrise and sunset.
- Any date, time and location; playback that runs through a day, a month and a year.
- Astronomy tested against a published reference.
- Hosted at a public address.

**Nice to have**
- Daylight arc between the two marks.
- A lit-room view that shows wood and form.
- Simulated ambient light dimming the moon.

**Non-goals, on purpose**
- Firmware, hardware, a bill of materials or CAD in version one.
- Moonrise and moonset, eclipses, planets.
- The tilt of the moon's terminator in the sky. The south of the equator mirrors the moon; nothing finer.
- A 3D engine or a free camera (ADR 0003).
- Accounts, a server, analytics.

## 5. Success
- Dan watches it in a dark room and either wants to build it or can say what to change.
- Sunrise and sunset agree with the reference within a couple of minutes at mid latitudes, and the lit fraction of the moon within a couple of percentage points. Slice 1 measured against the US Naval Observatory (rounded to the minute): sunrise and sunset within about half a minute at the sites tested, and the moon's phase angle within about 0.4 degrees, which keeps the lit fraction well inside two percentage points at quarters and new and full moon. Only those instants were checked, since the reference gives phase times, not a continuous lit fraction.

**Constraints:** no deadline; free hosting; no personal data, and never a home location; the only data is astronomy and published reference values.

## 6. Design

### 6.1 The piece (starting design, not a hardware decision)
**Moon.** A fixed translucent globe with the lunar surface in its thickness, as in a lithophane. A light at the centre, and inside the globe an opaque half shade that turns once per lunar month. The surface markings stay still while the shadow moves across them. With an ideal point source the boundary is a true great circle, so crescent and gibbous come out the right shape. A real LED, shaft and shell will soften and mark it, and only a physical test can say how much. New moon is dark; whether to keep a faint glow then is open.

**Dial.** One revolution a day, noon at the top, midnight at the bottom, so sunrise sits on the left and sunset on the right. Marks move along the rim through the year. Greenwich ranges widely between summer and winter; high latitudes have days with no sunrise or sunset, which the simulator must show without breaking.

**Why not 12 hours first.** Sunrise and sunset share a position on a 12-hour dial whenever day length is twelve hours, in March and again in September, and sit close for weeks around it. Two physical marks on one track would collide. The 12-hour layouts that cope are in [iterations](iterations.md).

### 6.2 Software (ADRs 0002 and 0003)

    date, time, location
        -> astronomy core (Python)
        -> clock state: hand angle, sunrise and sunset angles or "none", moon phase angle
        -> dial renderer + moon renderer (each swappable)

- The core is pure: no clock reads, no network, no time-zone database. It takes UTC instants.
- Time zones and daylight saving are the page's job, using the browser's own zone data. The dial shows civil time, and the hand and marks shift together.
- A moon renderer draws what a named mechanism would produce, not an ideal picture of the moon, so designs can be compared fairly.

### 6.3 Location
Greenwich by default. A viewer may type a latitude, longitude and time zone, kept only in their browser. No geolocation prompt, and no location in the address bar.

## 7. Quality plan
- **Tests:** the core against committed reference values across several latitudes (both hemispheres, one polar), dates in several years, and the days around equinoxes, solstices and new and full moons. Run under CPython and under MicroPython built with single-precision floats.
- **Reference:** candidates are the US Naval Observatory's data services for rise, set and phase times, and JPL Horizons for lit fraction. Verify access and terms in slice 1.
- **End to end:** the hosted page loads, computes a known date and shows the expected state.
- **Evals:** none; no AI features.
- **Observability:** errors shown on the page and in the console. Nothing is collected from viewers.
- **Accessibility and performance:** the state is also available as text; controls work from the keyboard and on a phone; playback respects reduced motion; first load is quick on a phone.
- **Security:** static files, no secrets. Pinned versions of anything loaded from elsewhere.
- **CI/CD:** lint, types and tests on every PR; merges to `main` publish the site.

**Depth target:** current rung 0, target 3 (engineered), as far as a static site has things to engineer.

## 8. Slice plan
The build order. Each slice is one PR.

1. **Core.** Sunrise, sunset and moon phase in Python, with reference tests, single-precision run and CI.
2. **Skeleton, live.** A static page runs the core under MicroPython in the browser, with date, time and location controls and the state as text and a plain drawing. Published.
3. **The moon.** Dark room, glowing globe, the half-shade mechanism, light on the wall.
4. **The dial.** 24-hour face, hand, rim marks, joined to the moon as one piece.
5. **Time travel.** Playback through day, month and year; phone layout; a recording for the README. Version one is done.

Then iterate from [iterations](iterations.md), one design per PR.

## 9. Version two trial: the object in 3D (ADR 0004)
Version one is built. Dan wants a prototype closer to the real object that stays digital: a case with depth, a moon and light inside it, and later modules that behave like the electronics. This trial tests one way of working before that is planned.

- Shapes are written as code (`cad/`), every size in one file, and exported for a 3D page and as a STEP file.
- The page turns the half shade with the phase, cuts the globe open and pulls the parts apart.
- Out of the trial: electronics modules, hand and rim marks, motor, wiring, joinery, printability and any claim about light.
- It passes if a changed dimension shows up after one command, the shade follows the phase, the STEP file opens in an ordinary CAD program with the parts separate, and Dan likes working this way. If not, the trial is not merged.

These replace two of the version-one non-goals in §4 (CAD, and a 3D engine or free camera). Firmware, hardware and a bill of materials remain out.

**Result:** the trial was merged; this way of working is kept.

### 9.1 The clock's program (ADR 0005)

    instant and UTC offset (time source)
        -> controller (astronomy core -> wanted angles)
        -> four motor drivers: shade, hand, sunrise mark, sunset mark
        -> the 3D model (in the browser) or real motors (later)

Slice 1 has simulated motors, with assumed figures, and the page as the time source. Slice 2 (ADR 0006) takes away the motors' position: each has an index sensor, the program finds home on every power-up, and lost steps are corrected when a part passes its sensor. Slice 3 (ADR 0007) has the program work out the local offset itself from a stored zone, with two summer-time rules. Slice 4 (ADR 0008) adds a light sensor and an LED the program sets by duty cycle: dimmer in a dark room, full in a lit one, with a floor, smoothing and a slew limit. That finishes the module slices planned so far.

## 10. Open questions
- Where do the marks go when the sun does not rise or set? For now they park either side of the bottom of the dial, which does not tell polar day from polar night.
- Must the two marks pass each other? They run on one circle; near polar day sunrise and sunset meet at the bottom, where two real marks would collide.
- Summer time on a board: settled for two rules (ADR 0007). Open: southern-hemisphere and other rules, how the owner picks a zone, and law changes after the firmware is made.
- Does the moon keep a faint glow at new moon? Slice 3 makes it a setting, off by default, so it can be judged by looking.
- Size and depth: three designs are on the model page to compare (cad/variants.py): current (about 275 mm deep), a smaller 150 mm moon (about 215 mm deep) and the globe sunk about halfway into a deeper case (about 233 mm deep). Sinking saves less than it seems, because the turning shade needs a whole sphere's depth inside the case. Not chosen; the choice gets an ADR.
- How big is the moon against the dial, and how far apart are the two parts? Slice 4 draws them as one piece with both as sliders (defaults: moon radius 0.7 of the dial's, a quarter of the dial's radius apart). The defaults are a starting guess, to be judged by looking in a dark room.
- Surface map: settled in slice 3. NASA SVS 4720 (CGI Moon Kit, LRO data), downsampled to a 1024 by 512 greyscale image. NASA's media guidelines say texture maps like this are generally not subject to copyright in the US and ask for NASA to be acknowledged; the page and README do.
- Is one 24-hour hand enough to read, or is a minute display wanted? Slice 4 has one hand, hourly ticks and numerals at 0, 6, 12 and 18, with the time also as text. Slice 5 lets it run (play, step, drag). Not yet judged.
- How fast does playback run on a real phone? Slice 5 renders the moon (about 45 to 55 ms a picture in the desktop browser pane) only when the phase changes by a tenth of a degree, and the dial every frame (well under a millisecond). Frame rate was not measured in a visible window or on a phone, because the pane throttles animation frames when hidden. To be measured by looking and with a timer on a real device.
- Hardware, later: motor-driven hand or a movement (a plain movement ignores daylight saving); how marks are moved; noise; setting time and location.
- Hand and marks share one dial centre. Three independent drives there need concentric shafts or a rim drive, and each needs an index sensor; not worked out.
- Is dimmer-in-the-dark the right way round, and are the floor (0.15), the full point (about 60 lux) and the four-second fade right? These are guesses (ADR 0008), to be judged on a real moon.
- What does the clock do if its time source loses power too? Homing assumes the time is right.
- Which index sensor, and how exact is its angle? The simulation's is exact.
- Does the browser build of MicroPython meet the load-time target? Slice 2: the download is small (about 200 KB of WebAssembly compressed) and the core was ready in about 0.1 s from a local server. Not yet measured over a real network or on a phone; re-check after the first deploy.
