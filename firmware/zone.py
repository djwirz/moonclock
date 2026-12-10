"""Local time offset from a stored zone setting (ADR 0007).

A zone is `(standard, rule)`: the standard offset from UTC in seconds, and the
name of a summer-time rule, `none`, `eu` or `us`. Summer time adds an hour.
Only whole-second integer arithmetic on the `(day, sec)` instant is used, so it
runs the same under CPython and single-float MicroPython.

Not covered: southern-hemisphere rules, any zone whose rules changed in the
years it is used, and anything outside 2000 to 2099.
"""

from moonclock_core.astro import civil_from_days, days_from_civil

DAY = 86400
HOUR = 3600
RULES = ("none", "eu", "us")


def _weekday(day: int) -> int:
    """0 is Monday. 2000-01-01, day 0, was a Saturday."""
    return (day + 5) % 7


def _last_sunday(year: int, month: int) -> int:
    """Day number of the last Sunday of a 31-day month."""
    last = days_from_civil(year, month, 31)
    return last - (_weekday(last) - 6) % 7


def _nth_sunday(year: int, month: int, n: int) -> int:
    first = days_from_civil(year, month, 1)
    return first + (6 - _weekday(first)) % 7 + 7 * (n - 1)


def summer_span(year: int, standard: int, rule: str):
    """(start, end) of summer time as UTC seconds since 2000-01-01, or None."""
    if rule == "eu":  # last Sunday of March to last Sunday of October, 01:00 UTC
        return (
            _last_sunday(year, 3) * DAY + HOUR,
            _last_sunday(year, 10) * DAY + HOUR,
        )
    if rule == "us":  # second Sunday of March to first Sunday of November, 02:00 local
        return (
            _nth_sunday(year, 3, 2) * DAY + 2 * HOUR - standard,
            _nth_sunday(year, 11, 1) * DAY + 2 * HOUR - (standard + HOUR),
        )
    return None


def offset(day: int, sec: int, zone) -> int:
    """Seconds to add to UTC to get local time at the UTC instant (day, sec)."""
    standard, rule = zone
    span = summer_span(civil_from_days(day)[0], standard, rule)
    if span is None:
        return standard
    now = day * DAY + sec
    return standard + HOUR if span[0] <= now < span[1] else standard
