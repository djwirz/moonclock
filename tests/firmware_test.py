"""Tests for the clock's program, under CPython and MicroPython.

    python3 tests/firmware_test.py
    micropython tests/firmware_test.py        (from the repository root)
"""

import sys

sys.path.insert(0, ".")

from firmware import config  # noqa: E402
from firmware.controller import Axis, Controller  # noqa: E402
from firmware.drivers import SimStepper  # noqa: E402
from moonclock_core import days_from_civil  # noqa: E402

SPT = config.STEPS_PER_TURN
STEP_DEG = 360.0 / SPT
DAY = days_from_civil(2026, 6, 1)


def near(a, b, tol=STEP_DEG):
    return abs((a - b + 180.0) % 360.0 - 180.0) <= tol


def settle(clock, day, sec, offset):
    """Tick for long enough that every motor arrives."""
    for _ in range(20):
        out = clock.tick(day, sec, offset, 1000)
    assert not any(m["moving"] for m in out["motors"].values()), out
    return out


def test_speed_limit():
    axis = Axis(SimStepper(SPT), config.MAX_STEPS_PER_SECOND)
    axis.aim(180.0)
    axis.run(1000)
    assert abs(axis.motor.position - SPT) % SPT in (500, SPT - 500), axis.motor.position
    # Short ticks add up to the same speed: nothing is lost to rounding.
    axis = Axis(SimStepper(SPT), config.MAX_STEPS_PER_SECOND)
    axis.aim(90.0)
    for _ in range(1000):
        axis.run(1)
    assert axis.motor.position == 500, axis.motor.position


def test_idle_saves_no_burst():
    axis = Axis(SimStepper(SPT), config.MAX_STEPS_PER_SECOND)
    for _ in range(100):
        axis.run(1000)
    axis.aim(90.0)
    axis.run(10)
    assert axis.motor.position == 5, axis.motor.position


def test_shortest_way():
    for start, angle, sign in ((10, 350.0, -1), (4000, 10.0, 1), (0, 179.0, 1), (0, 181.0, -1)):
        axis = Axis(SimStepper(SPT, start), config.MAX_STEPS_PER_SECOND)
        axis.aim(angle)
        assert (axis.remaining() > 0) == (sign > 0), (start, angle, axis.remaining())


def test_arrives_and_matches_the_core():
    clock = Controller(51.48, 0.0)
    out = settle(clock, DAY, 12 * 3600, 0)
    m = out["motors"]
    assert near(m["hand"]["angle"], 0.0), m["hand"]
    assert 180 < m["sunrise"]["angle"] < 360 and 0 < m["sunset"]["angle"] < 180
    assert near(m["shade"]["angle"], -out["phase_angle"])


def test_summer_time_moves_hand_and_marks_together():
    clock = Controller(51.48, 0.0)
    before = settle(clock, DAY, 12 * 3600, 0)["motors"]
    after = settle(clock, DAY, 12 * 3600, 3600)["motors"]
    for name in ("hand", "sunrise", "sunset"):
        moved = (after[name]["angle"] - before[name]["angle"]) % 360.0
        assert abs(moved - 15.0) < 0.3, (name, moved)
    assert near(after["shade"]["angle"], before["shade"]["angle"])  # the moon ignores zones


def test_polar_days_park_the_marks():
    clock = Controller(69.65, 18.96)
    for month, kind in ((12, "polar_night"), (6, "polar_day")):
        out = settle(clock, days_from_civil(2026, month, 21), 43200, 3600)
        assert out["kind"] == kind
        assert near(out["motors"]["sunrise"]["angle"], config.PARK_SUNRISE)
        assert near(out["motors"]["sunset"]["angle"], config.PARK_SUNSET)


def test_southern_shade_turns_the_other_way():
    north = settle(Controller(33.9, 151.2), DAY, 43200, 36000)
    south = settle(Controller(-33.9, 151.2), DAY, 43200, 36000)
    assert near(south["motors"]["shade"]["angle"], south["phase_angle"])
    assert near(north["motors"]["shade"]["angle"], -north["phase_angle"])


def test_no_drift():
    clock = Controller(51.48, 0.0)
    # Two weeks in ten-minute jumps, with uneven ticks, then compare with a fresh clock.
    for i in range(2016):
        clock.tick(DAY + i // 144, (i % 144) * 600, 0, 7 + i % 13)
    a = settle(clock, DAY + 14, 3600, 0)["motors"]
    b = settle(Controller(51.48, 0.0), DAY + 14, 3600, 0)["motors"]
    for name in config.MOTORS:
        assert a[name]["angle"] == b[name]["angle"], (name, a[name], b[name])


def main():
    for test in (test_speed_limit, test_idle_saves_no_burst, test_shortest_way,
                 test_arrives_and_matches_the_core, test_summer_time_moves_hand_and_marks_together,
                 test_polar_days_park_the_marks, test_southern_shade_turns_the_other_way,
                 test_no_drift):
        test()
    print("firmware tests passed")


main()
