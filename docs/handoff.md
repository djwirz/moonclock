# Handoff

Where the project started. Kept as written; the spec and ADRs say what has changed since. All hardware and mechanisms here are candidates: nothing is built or bought.

## Workshop of 2026-09-24

- Minimalist physical wall clock, like an astronomical instrument or furniture, not a smart-home device; no digital displays or exposed electronics; no routine manual adjustment.
- Core functions: analog hands for local time; two physical rim indicators for local sunrise and sunset that move through the year; a miniature physical moon lit to show the phase continuously, waxing and waning. The physical moon effect is central.
- Starting design: round wooden face about 12 to 16 inches, 2 to 3 inches deep. Optional daylight arc; optional ambient light sensor.
- Candidates: Pico 2 W, DS3231, independent quartz movement, steppers or servo/linkage (independent or coupled, undecided), LEDs; moving concealed light source around a stationary moon is an unvalidated hypothesis. Sunrise, sunset and phase are calculated locally from date, time and configured location; offline operation with NTP when available.
- Order, with no deadlines: 2D browser simulator (any date and location), Shapr3D concept, moon proof of concept, marker proof of concept, integration.
- Open: moon geometry, placement, material, viewing angle; marker actuation and 24-hour mapping; dimensions, materials, noise, calibration, homing, power, power-loss recovery, time zone and DST, configuration, firmware, algorithms.
- Guidance: keep astronomical correctness, optics, mechanics, industrial design and software architecture distinct; compare alternatives; no premature bill of materials.
- Available: 3D printers, and a carpenter friend with a shop.

## Points raised afterwards (reasoning, untested at the time)

- On a 12-hour dial, sunrise and sunset markers nearly coincide around the equinoxes.
- A full moon needs light from about the viewer's side, so compare a rotating half-dark sphere with a moving light.
- A plain quartz movement will not follow DST while markers would jump.
- Suggested software shape: one Python astronomy core, tested against a published reference, run in the browser and later on the Pico; check the Pico's float precision.

## Dan, planning on 2026-11-30

- The lighting is the coolest part: a dark room where the moon makes a striking visual. The clock is a bonus.
- The dial sits on its own below the moon, as the other half of the piece.
- A 24-hour dial can make sense. Try a few designs, with working clocks, and land on one; that is part of the fun of starting digital.
- Get one working, then iterate until there is a version that feels like it has to be built.
