"""Tests for moonclock_core, runnable under CPython and MicroPython.

    python3 tests/run_tests.py
    micropython tests/run_tests.py        (from the repository root)

Plain asserts and no test framework, because MicroPython has none. The
reference values are in tests/reference.json (US Naval Observatory).
"""

import json
import sys

sys.path.insert(0, ".")

from moonclock_core import (  # noqa: E402
    NORMAL,
    POLAR_DAY,
    POLAR_NIGHT,
    civil_from_days,
    clock_state,
    days_from_civil,
    moon_phase,
    sun_rise_set,
)

# Tolerances, in seconds and degrees. The references are rounded to the
# minute, so a perfect core would still differ by up to 30 s.
RISE_SET_TOLERANCE_S = 90
PHASE_ANGLE_TOLERANCE_DEG = 0.5
LIT_TOLERANCE = 0.01

_ANGLE_OF = {"New Moon": 0, "First Quarter": 90, "Full Moon": 180, "Last Quarter": 270}
_LIT_OF = {"New Moon": 0.0, "First Quarter": 0.5, "Full Moon": 1.0, "Last Quarter": 0.5}


def _load():
    with open("tests/reference.json") as f:
        return json.load(f)


def _wrap(delta):
    return (delta + 180.0) % 360.0 - 180.0


def test_calendar():
    assert days_from_civil(2000, 1, 1) == 0
    assert days_from_civil(1970, 1, 1) == -10957
    assert days_from_civil(2000, 3, 1) == 60  # 2000 is a leap year
    assert days_from_civil(2100, 3, 1) - days_from_civil(2100, 2, 28) == 1  # 2100 is not
    for n in (-40000, -1, 0, 1, 59, 60, 9836, 40000):
        y, m, d = civil_from_days(n)
        assert days_from_civil(y, m, d) == n, n
    assert civil_from_days(9836) == (2026, 12, 6)


def test_rise_set(ref):
    worst = 0
    checked = 0
    for r in ref["rise_set"]:
        y, m, d = (int(x) for x in r["date"].split("-"))
        day = days_from_civil(y, m, d)
        kind, rise, set_ = sun_rise_set(day, r["lat"], r["lon"])
        if r["rise_local"] is None:
            assert kind in (POLAR_DAY, POLAR_NIGHT), (r["site"], r["date"], kind)
            assert rise is None and set_ is None
            keys = " ".join(r["raw_sun_keys"])
            expected = POLAR_DAY if "above the Horizon" in keys else POLAR_NIGHT
            assert kind == expected, (r["site"], r["date"], kind)
            continue
        assert kind == NORMAL, (r["site"], r["date"], kind)
        offset = r["tz"] * 3600
        # Compare in local clock time, wrapped so a day boundary is no problem.
        err_rise = _wrap_secs(rise + offset - r["rise_local"])
        err_set = _wrap_secs(set_ + offset - r["set_local"])
        worst = max(worst, abs(err_rise), abs(err_set))
        assert abs(err_rise) <= RISE_SET_TOLERANCE_S, (r["site"], r["date"], "rise", err_rise)
        assert abs(err_set) <= RISE_SET_TOLERANCE_S, (r["site"], r["date"], "set", err_set)
        checked += 1
    assert checked >= 40
    print("  rise/set: %d checked, worst error %d s" % (checked, worst))


def _wrap_secs(delta):
    return (delta + 43200) % 86400 - 43200


def test_phases(ref):
    worst_angle = 0.0
    worst_lit = 0.0
    for p in ref["phases"]:
        day = days_from_civil(p["year"], p["month"], p["day"])
        angle, lit = moon_phase(day, p["utc_seconds"])
        err = abs(_wrap(angle - _ANGLE_OF[p["phase"]]))
        lit_err = abs(lit - _LIT_OF[p["phase"]])
        worst_angle = max(worst_angle, err)
        worst_lit = max(worst_lit, lit_err)
        assert err <= PHASE_ANGLE_TOLERANCE_DEG, (p, angle)
        assert lit_err <= LIT_TOLERANCE, (p, lit)
    print("  phases: %d checked, worst angle %.3f deg, worst lit %.4f"
          % (len(ref["phases"]), worst_angle, worst_lit))


def test_waxing_direction():
    # One week after new moon (2026-12-09) the moon is waxing: angle 0..180.
    day = days_from_civil(2026, 12, 13)
    angle, lit = moon_phase(day, 43200)
    assert 0 < angle < 180 and 0.1 < lit < 0.5, (angle, lit)
    day = days_from_civil(2026, 12, 31)  # a week after full moon: waning
    angle, lit = moon_phase(day, 43200)
    assert 180 < angle < 360, angle


def test_clock_state():
    day = days_from_civil(2026, 12, 6)
    st = clock_state(day, 12 * 3600, 51.48, 0.0, 0)
    assert st["hand"] == 0.0  # noon at the top
    st = clock_state(day, 0, 51.48, 0.0, 0)
    assert abs(st["hand"] - 180.0) < 1e-6  # midnight at the bottom
    assert st["kind"] == NORMAL
    # Sunrise is on the left (angle 180..360), sunset on the right (0..180).
    assert 180 < st["sunrise"] < 360 and 0 < st["sunset"] < 180
    # A civil offset moves the hand and both marks together.
    shifted = clock_state(day, 0, 51.48, 0.0, 3600)
    assert abs(shifted["hand"] - 195.0) < 1e-6
    assert abs(_wrap(shifted["sunrise"] - st["sunrise"]) - 15.0) < 0.2
    # Polar night: no marks, and nothing breaks.
    polar = clock_state(day, 0, 69.65, 18.96, 3600)
    assert polar["kind"] == POLAR_NIGHT
    assert polar["sunrise"] is None and polar["sunset"] is None


def test_extremes_do_not_break():
    day = days_from_civil(2026, 6, 21)
    for lat in (-90, -66.6, 0, 66.6, 90):
        for lon in (-180, -90, 0, 90, 180):
            kind, rise, set_ = sun_rise_set(day, lat, lon)
            assert kind in (NORMAL, POLAR_DAY, POLAR_NIGHT)
            assert (rise is None) == (kind != NORMAL)


def main():
    ref = _load()
    tests = [
        ("calendar", test_calendar, False),
        ("rise and set", test_rise_set, True),
        ("phases", test_phases, True),
        ("waxing direction", test_waxing_direction, False),
        ("clock state", test_clock_state, False),
        ("extremes", test_extremes_do_not_break, False),
    ]
    for name, fn, wants_ref in tests:
        print("test", name)
        fn(ref) if wants_ref else fn()
    print("all passed")


main()
