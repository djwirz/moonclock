"""Glue between the page, moonclock_core and the clock's program. Runs under MicroPython."""

import json

from firmware.controller import Controller
from moonclock_core import clock_state

_clock = None


def state(day, sec, lat, lon, offset):
    st = clock_state(int(day), int(sec), float(lat), float(lon), int(offset))
    return json.dumps(st)


def configure(lat, lon):
    """Start the clock's program, or move it: motor positions are kept."""
    global _clock
    if _clock is None:
        _clock = Controller(float(lat), float(lon))
    else:
        _clock.set_location(float(lat), float(lon))


def tick(day, sec, offset, elapsed_ms):
    return json.dumps(_clock.tick(int(day), int(sec), int(offset), int(elapsed_ms)))
