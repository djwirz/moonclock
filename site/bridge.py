"""Glue between the page and moonclock_core. Runs under MicroPython in the browser."""

import json

from moonclock_core import clock_state


def state(day, sec, lat, lon, offset):
    st = clock_state(int(day), int(sec), float(lat), float(lon), int(offset))
    return json.dumps(st)
