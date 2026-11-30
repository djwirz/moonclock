# ADR-0002: One Python astronomy core, run by MicroPython in the browser and later on the clock

- Status: accepted
- Date: 2026-11-30

## Context
The simulator and a future clock must agree on sunrise, sunset and moon phase. The candidate board is a Raspberry Pi Pico 2 W, and Dan wants Python where it fits.

MicroPython's source (checked 2026-11-30) builds the rp2 port with single-precision floats by default and the webassembly port with double. A single-precision float holding a Julian date can only step in quarter days; holding days since 2000, in steps of more than a minute. So code can pass in the browser and be wrong on the board.

## Options considered
1. **Python core under MicroPython in the browser:** one source, the same language subset as the board; a smaller download than full CPython. Needs care over precision, and the browser alone will not catch it.
2. **Python core under Pyodide:** full CPython in the browser; a much larger download, and a language the board does not run.
3. **JavaScript for the simulator, port later:** easiest page; two implementations to keep in step.
4. **Tables computed on a computer and loaded on the board:** no precision problem; ties the clock to one location and a span of years.

## Decision
One dependency-free Python core that runs unchanged under CPython and MicroPython, keeps time as whole days and a fraction (or whole seconds) rather than one float, and is tested in CI under single precision.

## Why
It keeps one implementation and brings the board's hardest constraint into the first slice, at the cost of writing more careful arithmetic.

## Consequences
- No NumPy, `datetime` conveniences or astronomy libraries in the core.
- CI needs a single-precision MicroPython build; how to make one is to be verified in slice 1.
- Load time of the browser build is unmeasured. If it or the single-precision accuracy fails, revisit options 2 or 4.
- A board that is not MicroPython would reopen this.
