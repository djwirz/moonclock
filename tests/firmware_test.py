"""Tests for the clock's program, under CPython and MicroPython.

    python3 tests/firmware_test.py
    micropython tests/firmware_test.py        (from the repository root)

The program never reads a motor's position. These tests read it (`angle()`,
`position`) only to check where the parts really are.
"""

import sys

sys.path.insert(0, ".")

from firmware import (
    config,  # noqa: E402
    zone,  # noqa: E402
)
from firmware.controller import FAULT, HOMED, Axis, Controller  # noqa: E402
from firmware.drivers import SimLed, SimLightSensor, SimStepper, sim_motors  # noqa: E402
from firmware.light import Light  # noqa: E402
from moonclock_core import days_from_civil  # noqa: E402

SPT = config.STEPS_PER_TURN
STEP_DEG = 360.0 / SPT
DAY = days_from_civil(2026, 6, 1)
HOME_LIMIT_STEPS = int(config.HOMING_LIMIT_TURNS * SPT)


def near(a, b, tol=STEP_DEG):
    return abs((a - b + 180.0) % 360.0 - 180.0) <= tol


def homed_axis(start=0, index_steps=0):
    """An axis that has found home, from a motor that started at `start`."""
    motor = SimStepper(SPT, start, index_start=index_steps)
    axis = Axis(motor, index_steps)
    for _ in range(200):
        axis.run(100)
        if axis.state == HOMED:
            axis.aim(index_steps * STEP_DEG)
            return axis
    raise AssertionError("did not home from %d" % start)


def new_clock(lat, lon, motors=None):
    """A clock set to UTC with no summer time, so a test can choose its own offset."""
    return Controller(lat, lon, motors, (0, "none"))


def settle(clock, day, sec, offset):
    """Tick for long enough that every motor arrives."""
    clock.set_zone((offset, "none"))
    for _ in range(60):
        out = clock.tick(day, sec, 1000)
    assert out["phase"] == "running", out
    assert all(m["state"] == "there" for m in out["motors"].values()), out
    return out


def test_homes_from_anywhere():
    starts = list(range(0, SPT, 97)) + [0, 1, 39, 40, 41, SPT - 1]  # inside and around the window
    for start in starts:
        motor = SimStepper(SPT, start)
        axis = Axis(motor, 0)
        taken = 0
        ticks = 0
        while axis.state != HOMED:
            before = motor.position
            axis.run(100)
            taken += (motor.position - before) % SPT
            ticks += 1
            assert ticks <= 110, ("took too long", start)  # about eleven seconds
        assert axis.position == 0 and motor.position == 0, (start, axis.position, motor.position)
        assert taken <= HOME_LIMIT_STEPS, (start, taken)


def test_homing_goes_forward_only():
    for start in (5, 1000, 3000):
        motor = SimStepper(SPT, start)
        axis = Axis(motor, 0)
        last = start
        for _ in range(100):
            axis.run(50)
            gone = (motor.position - last) % SPT
            assert gone < SPT // 2, "stepped backwards"
            last = motor.position


def test_speed_limit():
    axis = homed_axis()
    axis.aim(180.0)
    axis.run(1000)
    # A half turn is a tie, so either way round is fine.
    fast = config.MAX_STEPS_PER_SECOND
    assert axis.position in (fast, SPT - fast), axis.position
    # Short ticks add up to the same speed: nothing is lost to rounding.
    axis = homed_axis()
    axis.aim(90.0)
    for _ in range(1000):
        axis.run(1)
    assert axis.position == 500, axis.position


def test_idle_saves_no_burst():
    axis = homed_axis()
    for _ in range(100):
        axis.run(1000)
    axis.aim(90.0)
    axis.run(10)
    assert axis.position == 5, axis.position


def test_shortest_way():
    for start, angle, sign in ((10, 350.0, -1), (4000, 10.0, 1), (0, 179.0, 1), (0, 181.0, -1)):
        axis = homed_axis()
        axis.position = start  # set the belief directly, to test the choice of direction
        axis.aim(angle)
        assert (axis.remaining() > 0) == (sign > 0), (start, angle, axis.remaining())


def test_arrives_and_matches_the_core():
    motors = sim_motors()
    clock = new_clock(51.48, 0.0, motors)
    out = settle(clock, DAY, 12 * 3600, 0)
    m = out["motors"]
    assert near(m["hand"]["believed"], 0.0), m["hand"]
    assert 180 < m["sunrise"]["believed"] < 360 and 0 < m["sunset"]["believed"] < 180
    assert near(m["shade"]["believed"], -out["phase_angle"])
    for name in config.MOTORS:  # and the parts really are there
        assert near(motors[name].angle(), m[name]["target"]), name


def test_summer_time_moves_hand_and_marks_together():
    clock = new_clock(51.48, 0.0)
    before = settle(clock, DAY, 12 * 3600, 0)["motors"]
    after = settle(clock, DAY, 12 * 3600, 3600)["motors"]
    for name in ("hand", "sunrise", "sunset"):
        moved = (after[name]["believed"] - before[name]["believed"]) % 360.0
        assert abs(moved - 15.0) < 0.3, (name, moved)
    assert near(after["shade"]["believed"], before["shade"]["believed"])  # the moon ignores zones


def test_polar_days_park_the_marks():
    clock = new_clock(69.65, 18.96)
    for month, kind in ((12, "polar_night"), (6, "polar_day")):
        out = settle(clock, days_from_civil(2026, month, 21), 43200, 3600)
        assert out["kind"] == kind
        assert near(out["motors"]["sunrise"]["believed"], config.PARK_SUNRISE)
        assert near(out["motors"]["sunset"]["believed"], config.PARK_SUNSET)


def test_southern_shade_turns_the_other_way():
    north = settle(new_clock(33.9, 151.2), DAY, 43200, 36000)
    south = settle(new_clock(-33.9, 151.2), DAY, 43200, 36000)
    assert near(south["motors"]["shade"]["believed"], south["phase_angle"])
    assert near(north["motors"]["shade"]["believed"], -north["phase_angle"])


def test_no_drift():
    clock = new_clock(51.48, 0.0)
    # Two weeks in ten-minute jumps, with uneven ticks, then compare with a fresh clock.
    for i in range(2016):
        clock.tick(DAY + i // 144, (i % 144) * 600, 7 + i % 13)
    a = settle(clock, DAY + 14, 3600, 0)["motors"]
    b = settle(new_clock(51.48, 0.0), DAY + 14, 3600, 0)["motors"]
    for name in config.MOTORS:
        assert a[name]["believed"] == b[name]["believed"], (name, a[name], b[name])
    # A fortnight of normal running finds nothing to correct.
    assert all(m["slips"] == 0 for m in a.values()), a


def test_power_cut_and_knocked_parts():
    motors = sim_motors()
    first = settle(new_clock(51.48, 0.0, motors), DAY, 36000, 0)
    # The power goes. Parts are knocked while it is off; the program forgets everything.
    for name, knock in (("shade", 900), ("hand", -1100), ("sunrise", 400), ("sunset", -700)):
        motors[name].knock(knock)
    clock = new_clock(51.48, 0.0, motors)
    out = clock.tick(DAY, 36000, 0)
    assert out["phase"] == "homing"
    assert all(m["believed"] is None for m in out["motors"].values())
    after = settle(clock, DAY, 36000, 0)
    for name in config.MOTORS:
        assert near(motors[name].angle(), after["motors"][name]["target"]), name
        assert near(after["motors"][name]["believed"], first["motors"][name]["believed"]), name


def test_lost_steps_are_found_at_the_sensor():
    motors = sim_motors()
    clock = new_clock(51.48, 0.0, motors)
    settle(clock, DAY, 11 * 3600, 0)  # hand at 11:00
    motors["hand"].lose(50)  # the program does not know
    assert not near(motors["hand"].angle(), 330.0)
    out = clock.tick(DAY, 11 * 3600, 1000)
    assert out["motors"]["hand"]["slips"] == 0  # nothing has told it yet
    out = settle(clock, DAY, 12 * 3600 + 1800, 0)  # past noon: the sensor is crossed
    hand = out["motors"]["hand"]
    assert hand["slips"] == 1, hand
    assert near(motors["hand"].angle(), hand["target"]), (motors["hand"].angle(), hand)


def test_dead_sensor_faults_that_axis_only():
    motors = sim_motors()
    motors["hand"].kill_sensor()
    start = motors["hand"].position
    clock = new_clock(51.48, 0.0, motors)
    for _ in range(100):
        out = clock.tick(DAY, 43200, 1000)
    assert out["motors"]["hand"]["state"] == "fault", out["motors"]["hand"]
    assert out["phase"] == "running"
    for name in ("shade", "sunrise", "sunset"):
        assert out["motors"][name]["state"] == "there", name
    assert clock.axes["hand"].state == FAULT
    # It gave up after about a turn and a quarter: no endless turning.
    assert (motors["hand"].position - start) % SPT <= HOME_LIMIT_STEPS % SPT + 1
    before = motors["hand"].position
    clock.tick(DAY, 43200, 5000)
    assert motors["hand"].position == before, "a faulted axis kept moving"


def at(year, month, day, hour=0, minute=0, second=0):
    """A UTC instant as (day, sec)."""
    return days_from_civil(year, month, day), hour * 3600 + minute * 60 + second


def test_zone_known_switches():
    london = (0, "eu")
    # 2026: clocks go forward on 29 March and back on 25 October, at 01:00 UTC.
    assert zone.offset(*at(2026, 3, 29, 0, 59, 59), london) == 0
    assert zone.offset(*at(2026, 3, 29, 1, 0, 0), london) == 3600
    assert zone.offset(*at(2026, 10, 25, 0, 59, 59), london) == 3600
    assert zone.offset(*at(2026, 10, 25, 1, 0, 0), london) == 0
    paris = (3600, "eu")
    assert zone.offset(*at(2026, 3, 29, 1, 0, 0), paris) == 7200
    assert zone.offset(*at(2026, 7, 1), paris) == 7200
    assert zone.offset(*at(2026, 1, 1), paris) == 3600
    # 2026 US: 8 March and 1 November, at 02:00 local.
    ny = (-18000, "us")
    assert zone.offset(*at(2026, 3, 8, 6, 59, 59), ny) == -18000
    assert zone.offset(*at(2026, 3, 8, 7, 0, 0), ny) == -14400
    assert zone.offset(*at(2026, 11, 1, 5, 59, 59), ny) == -14400
    assert zone.offset(*at(2026, 11, 1, 6, 0, 0), ny) == -18000
    assert zone.offset(*at(2028, 3, 26, 1, 0, 0), london) == 3600  # a later year
    assert zone.offset(*at(2026, 7, 1), (19800, "none")) == 19800


def test_zone_only_changes_at_the_switches():
    for standard, rule in ((0, "eu"), (3600, "eu"), (-18000, "us"), (-28800, "us"), (0, "none")):
        last = None
        changes = 0
        for hour in range(0, 24 * 365 * 15, 1):
            day = days_from_civil(2026, 1, 1) + hour // 24
            now = zone.offset(day, (hour % 24) * 3600, (standard, rule))
            if last is not None and now != last:
                changes += 1
                assert abs(now - last) == 3600, (standard, rule, hour)
            last = now
        assert changes == (0 if rule == "none" else 30), (standard, rule, changes)


def test_summer_time_through_the_controller():
    clock = Controller(51.48, 0.0, None, (0, "eu"))
    winter = clock.tick(*at(2026, 1, 15, 12), 0)
    summer = clock.tick(*at(2026, 7, 15, 12), 0)
    assert winter["offset"] == 0 and summer["offset"] == 3600
    clock.set_zone((3600, "eu"))
    assert clock.tick(*at(2026, 7, 15, 12), 0)["offset"] == 7200


def run_light(light, seconds, step_ms=100):
    """Run the light policy for some seconds; returns the duty after each step."""
    out = []
    for _ in range(seconds * 1000 // step_ms):
        light.run(step_ms)
        out.append(light.duty)
    return out


def test_light_dark_and_bright():
    led, sensor = SimLed(), SimLightSensor(0.0)
    light = Light(led, sensor)
    assert light.duty == config.LIGHT_FLOOR  # boots at the floor, never full
    assert led.duty() == config.LIGHT_FLOOR
    run_light(light, 30)
    assert abs(led.duty() - config.LIGHT_FLOOR) < 1e-6  # dark room: the floor
    sensor.set_room(1000.0)
    run_light(light, 30)
    assert abs(led.duty() - 1.0) < 1e-6  # bright room: full
    sensor.set_room(10.0)  # in between
    run_light(light, 30)
    assert config.LIGHT_FLOOR < led.duty() < 1.0, led.duty()


def test_light_stays_within_limits_and_fades():
    led, sensor = SimLed(), SimLightSensor(0.0)
    light = Light(led, sensor)
    last = led.duty()
    max_step = config.LIGHT_SLEW_PER_SECOND * 0.1 + 1e-6  # single floats round a little
    for lux in (0.0, 1000.0, 3.0, 1000000.0, 0.0, 50.0):
        sensor.set_room(lux)
        for duty in run_light(light, 20):
            assert config.LIGHT_FLOOR - 1e-6 <= duty <= 1.0 + 1e-6, duty
            assert abs(duty - last) <= max_step, (duty, last)
            last = duty


def test_light_ignores_a_short_shadow():
    led, sensor = SimLed(), SimLightSensor(1000.0)
    light = Light(led, sensor)
    run_light(light, 30)
    before = led.duty()
    sensor.set_room(0.0)  # a hand passes over the sensor for a second
    run_light(light, 1)
    sensor.set_room(1000.0)
    after = run_light(light, 5)
    assert before - min(after) < 0.1, (before, min(after))


def test_light_does_not_touch_the_motors():
    dark = Controller(51.48, 0.0, None, (0, "none"), None, SimLightSensor(0.0))
    bright_sensor = SimLightSensor(1000.0)
    bright = Controller(51.48, 0.0, None, (0, "none"), None, bright_sensor)
    a = settle(dark, DAY, 12 * 3600, 0)
    b = settle(bright, DAY, 12 * 3600, 0)
    for name in config.MOTORS:
        assert a["motors"][name]["believed"] == b["motors"][name]["believed"], name
    assert b["light"]["duty"] > a["light"]["duty"]
    assert 0 <= a["light"]["reading"] <= 1023


def test_sensor_reading_follows_the_log_of_the_light():
    sensor = SimLightSensor(0.0)
    readings = []
    for lux in (0.0, 1.0, 10.0, 100.0, 1000.0, 100000.0):
        sensor.set_room(lux)
        readings.append(sensor.read())
    assert readings[0] == 0 and readings[-1] == 1023 and readings[-2] == 1023
    assert readings == sorted(readings)
    assert 300 < readings[2] < 400, readings


def main():
    for test in (test_homes_from_anywhere, test_homing_goes_forward_only, test_speed_limit,
                 test_idle_saves_no_burst, test_shortest_way, test_arrives_and_matches_the_core,
                 test_summer_time_moves_hand_and_marks_together, test_polar_days_park_the_marks,
                 test_southern_shade_turns_the_other_way, test_no_drift,
                 test_power_cut_and_knocked_parts, test_lost_steps_are_found_at_the_sensor,
                 test_dead_sensor_faults_that_axis_only, test_zone_known_switches,
                 test_zone_only_changes_at_the_switches, test_summer_time_through_the_controller,
                 test_light_dark_and_bright,
                 test_light_stays_within_limits_and_fades, test_light_ignores_a_short_shadow,
                 test_light_does_not_touch_the_motors,
                 test_sensor_reading_follows_the_log_of_the_light):
        test()
    print("firmware tests passed")


main()
