# ADR-0005: The clock's program is Python modules with swappable drivers

- Status: accepted
- Date: 2026-12-09

## Context
The 3D model needs something to move it, and the questions about a real clock (motors, starting position, power loss, summer time) are questions about its program. ADR 0002 already keeps the astronomy in Python that runs under MicroPython.

## Options considered
1. **Animate the model in the page's JavaScript:** quick; raises none of the real questions and is thrown away later.
2. **Python modules with drivers behind a small interface, run under MicroPython in the browser:** the same program can move to a board; the simulated drivers are far kinder than real ones.
3. **A circuit simulator such as Wokwi:** closer to wiring; does not drive our model, and did not list some candidate parts.

## Decision
The program lives in `firmware/`. A controller turns the clock state into whole motor steps; drivers only step and count. Time and elapsed time are passed in. Each moving thing (shade, hand, sunrise mark, sunset mark) has its own motor.

## Why
The logic is written and tested once. Sunrise and sunset are not symmetric about noon (longitude, the equation of time, summer time), so linking the marks simply could not be exact.

## Consequences
- Tests run the program under CPython and single-precision MicroPython.
- Four motors are assumed; a design that couples or drops one needs a new decision.
- Simulated motors say nothing about torque, missed steps, backlash, noise or wiring.
