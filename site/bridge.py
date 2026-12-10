"""Glue between the page, moonclock_core and the clock's program. Runs under MicroPython."""

import json

from firmware.controller import Controller
from firmware.drivers import sim_motors
from moonclock_core import clock_state

# The simulated parts exist whether or not the program is running. The program
# (the controller) is what a power cut throws away.
_motors = sim_motors()
_clock = None
_place = (0.0, 0.0)


def state(day, sec, lat, lon, offset):
    st = clock_state(int(day), int(sec), float(lat), float(lon), int(offset))
    return json.dumps(st)


def configure(lat, lon):
    """Move the clock to another place. If it is running, motor beliefs are kept."""
    global _place
    _place = (float(lat), float(lon))
    if _clock is not None:
        _clock.set_location(*_place)


def power(on):
    """Cut the power (the program forgets everything) or restore it (it starts again)."""
    global _clock
    _clock = Controller(_place[0], _place[1], _motors) if on else None


def fault(kind, name, count=0):
    """Simulation-only faults on the physical parts: knock, lose, kill_sensor."""
    motor = _motors[name]
    if kind == "knock":
        motor.knock(int(count))
    elif kind == "lose":
        motor.lose(int(count))
    elif kind == "kill_sensor":
        motor.kill_sensor()


def tick(day, sec, offset, elapsed_ms):
    angles = {name: m.angle() for name, m in _motors.items()}
    if _clock is None:
        return json.dumps({"powered": False, "angles": angles})
    report = _clock.tick(int(day), int(sec), int(offset), int(elapsed_ms))
    report["powered"] = True
    report["angles"] = {name: m.angle() for name, m in _motors.items()}
    return json.dumps(report)
