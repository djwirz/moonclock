"""Glue between the page, moonclock_core and the clock's program. Runs under MicroPython."""

import json

from firmware import zone
from firmware.controller import Controller
from firmware.drivers import sim_motors
from moonclock_core import clock_state

# The simulated parts exist whether or not the program is running. The program
# (the controller) is what a power cut throws away.
_motors = sim_motors()
_clock = None
_place = (0.0, 0.0)
_zone = (0, "eu")


def state(day, sec, lat, lon, offset):
    st = clock_state(int(day), int(sec), float(lat), float(lon), int(offset))
    return json.dumps(st)


def configure(lat, lon):
    """Move the clock to another place. If it is running, motor beliefs are kept."""
    global _place
    _place = (float(lat), float(lon))
    if _clock is not None:
        _clock.set_location(*_place)


def set_zone(standard, rule):
    """The zone setting: standard offset in seconds and a rule (none, eu, us)."""
    global _zone
    _zone = (int(standard), str(rule))
    if _clock is not None:
        _clock.set_zone(_zone)


def zone_offsets(standard, rule, instants_json):
    """The program's offsets at the given instants (seconds since 2000-01-01), for tests."""
    setting = (int(standard), str(rule))
    instants = json.loads(instants_json)
    return json.dumps([zone.offset(t // 86400, t % 86400, setting) for t in instants])


def power(on):
    """Cut the power (the program forgets everything) or restore it (it starts again)."""
    global _clock
    _clock = Controller(_place[0], _place[1], _motors, _zone) if on else None


def fault(kind, name, count=0):
    """Simulation-only faults on the physical parts: knock, lose, kill_sensor."""
    motor = _motors[name]
    if kind == "knock":
        motor.knock(int(count))
    elif kind == "lose":
        motor.lose(int(count))
    elif kind == "kill_sensor":
        motor.kill_sensor()


def tick(day, sec, elapsed_ms):
    angles = {name: m.angle() for name, m in _motors.items()}
    if _clock is None:
        return json.dumps({"powered": False, "angles": angles})
    report = _clock.tick(int(day), int(sec), int(elapsed_ms))
    report["powered"] = True
    report["angles"] = {name: m.angle() for name, m in _motors.items()}
    return json.dumps(report)
