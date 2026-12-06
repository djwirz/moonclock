"""Sun and moon calculations for moonclock (spec 6.2, ADR 0002).

Pure Python, no imports except `math`, so the same file runs under CPython and
under MicroPython built with single-precision floats.

Time is kept as whole days and whole seconds, never as one float. An instant is
(day, sec): `day` counts UTC days since 2000-01-01, `sec` is seconds into that
UTC day. Angles that grow large (mean longitudes and anomalies) are advanced in
exact integer nanodegrees and reduced to 0..360 before they become floats, so a
single-precision float only ever holds a small number.

Accuracy is a low-order series: a few minutes at most for sunrise and sunset
at mid latitudes, and a fraction of a degree for the moon's phase angle. The
tests state what was measured.
"""

import math

SECONDS_PER_DAY = 86400
# J2000.0 is 2000-01-01 12:00 UTC, so day 0, sec 43200.
_J2000_OFFSET = 43200
_SECONDS_PER_CENTURY = 36525 * SECONDS_PER_DAY
_NANO = 1000000000
_FULL_TURN = 360 * _NANO

# Phase names reported by `sun_rise_set`.
NORMAL = "normal"
POLAR_DAY = "polar_day"
POLAR_NIGHT = "polar_night"


def days_from_civil(year: int, month: int, day: int) -> int:
    """Days since 2000-01-01 for a proleptic Gregorian date."""
    y = year - 1 if month <= 2 else year
    era = y // 400
    yoe = y - era * 400
    mp = (month + 9) % 12
    doy = (153 * mp + 2) // 5 + day - 1
    doe = yoe * 365 + yoe // 4 - yoe // 100 + doy
    # 719468 is the day number of 1970-01-01 in this scheme; 10957 days from
    # 1970-01-01 to 2000-01-01.
    return era * 146097 + doe - 719468 - 10957


def civil_from_days(days: int) -> tuple[int, int, int]:
    """Inverse of `days_from_civil`: (year, month, day)."""
    z = days + 10957 + 719468
    era = z // 146097
    doe = z - era * 146097
    yoe = (doe - doe // 1460 + doe // 36524 - doe // 146096) // 365
    y = yoe + era * 400
    doy = doe - (365 * yoe + yoe // 4 - yoe // 100)
    mp = (5 * doy + 2) // 153
    d = doy - (153 * mp + 2) // 5 + 1
    m = mp + 3 if mp < 10 else mp - 9
    return (y + 1 if m <= 2 else y, m, d)


def _seconds_since_j2000(day: int, sec: int) -> int:
    return day * SECONDS_PER_DAY + sec - _J2000_OFFSET


def _angle(base_nano: int, rate_nano_per_century: int, t_sec: int) -> float:
    """base + rate * T in degrees, reduced to 0..360, exact in integers.

    Both arguments are integers in nanodegrees (a float literal would be
    rounded to single precision on the board).
    """
    nano = base_nano + (rate_nano_per_century * t_sec) // _SECONDS_PER_CENTURY
    return (nano % _FULL_TURN) / _NANO


def _sun_position(t_sec: int) -> tuple[float, float]:
    """Return (declination_rad, equation_of_time_seconds) at t_sec since J2000."""
    t = t_sec / _SECONDS_PER_CENTURY  # centuries; small, safe in single precision
    l0 = _angle(280466460000, 36000769830000, t_sec)
    m = math.radians(_angle(357529110000, 35999050290000, t_sec))
    centre = (
        (1.914602 - 0.004817 * t) * math.sin(m)
        + 0.019993 * math.sin(2 * m)
        + 0.000289 * math.sin(3 * m)
    )
    true_lon = math.radians(l0 + centre - 0.00569)
    eps = math.radians(23.439291 - 0.0130042 * t)
    sin_dec = math.sin(eps) * math.sin(true_lon)
    dec = math.asin(sin_dec)
    ra = math.atan2(math.cos(eps) * math.sin(true_lon), math.cos(true_lon))
    # Equation of time: mean longitude minus right ascension, wrapped to +-180.
    diff = l0 - math.degrees(ra)
    diff = (diff + 180.0) % 360.0 - 180.0
    return dec, diff * 240.0  # one degree of hour angle is 240 s


def _hour_angle_deg(lat_rad: float, dec_rad: float) -> tuple[str, float]:
    """Hour angle of the sun's centre at 90.833 deg zenith, or a sentinel.

    Returns (kind, degrees). Standard refraction and solar radius.
    """
    cos_h = (math.cos(math.radians(90.833)) - math.sin(lat_rad) * math.sin(dec_rad)) / (
        math.cos(lat_rad) * math.cos(dec_rad)
    )
    if cos_h <= -1.0:
        return POLAR_DAY, 180.0
    if cos_h >= 1.0:
        return POLAR_NIGHT, 0.0
    return NORMAL, math.degrees(math.acos(cos_h))


def sun_rise_set(
    day: int, lat: float, lon: float
) -> tuple[str, int | None, int | None]:
    """Sunrise and sunset for one local civil date.

    `day` is the day number of the local civil date (see `days_from_civil`),
    `lat` and `lon` are degrees, east positive. Returns (kind, rise, set):
    `kind` is NORMAL, POLAR_DAY or POLAR_NIGHT, and `rise` and `set` are
    seconds after 00:00 UTC of `day` (they can be negative or past 86400 far
    from Greenwich), or None when `kind` is not NORMAL. Time zones are the
    caller's job.
    """
    lat_rad = math.radians(lat)
    noon = _J2000_OFFSET - int(round(lon * 240.0))  # UTC seconds of mean solar noon
    rise = set_ = noon
    kind = NORMAL
    # Two refinements: evaluate the sun where the event happens, not at noon.
    for _ in range(3):
        dec, eot = _sun_position(_seconds_since_j2000(day, rise))
        kind, h_rise = _hour_angle_deg(lat_rad, dec)
        if kind != NORMAL:
            return kind, None, None
        rise = noon - int(round(eot)) - int(round(h_rise * 240.0))
        dec, eot = _sun_position(_seconds_since_j2000(day, set_))
        kind, h_set = _hour_angle_deg(lat_rad, dec)
        if kind != NORMAL:
            return kind, None, None
        set_ = noon - int(round(eot)) + int(round(h_set * 240.0))
    return NORMAL, rise, set_


def moon_phase(day: int, sec: int) -> tuple[float, float]:
    """Moon's phase angle and lit fraction at a UTC instant.

    Returns (angle_deg, lit): `angle_deg` is 0 at new moon, 90 at first
    quarter, 180 at full, 270 at last quarter (so 0..180 is waxing), and
    `lit` is the illuminated fraction 0..1 of the disc. The angle is the
    moon's elongation from the sun with its largest periodic corrections
    (after Meeus, Astronomical Algorithms, ch. 48).
    """
    t_sec = _seconds_since_j2000(day, sec)
    d = _angle(297850192100, 445267111403400, t_sec)
    m = math.radians(_angle(357529109200, 35999050290900, t_sec))
    mp = math.radians(_angle(134963396400, 477198867505500, t_sec))
    d_rad = math.radians(d)
    corr = (
        6.289 * math.sin(mp)
        - 2.100 * math.sin(m)
        + 1.274 * math.sin(2 * d_rad - mp)
        + 0.658 * math.sin(2 * d_rad)
        + 0.214 * math.sin(2 * mp)
        + 0.110 * math.sin(d_rad)
    )
    angle = (d + corr) % 360.0
    lit = (1.0 - math.cos(math.radians(angle))) / 2.0
    return angle, lit


def clock_state(
    day: int, sec: int, lat: float, lon: float, utc_offset: int
) -> dict[str, object]:
    """Everything a dial and moon renderer need at a UTC instant.

    `utc_offset` is the civil offset from UTC in seconds, supplied by the page
    (daylight saving included). Angles are degrees clockwise from the top of a
    24-hour dial with noon at the top, midnight at the bottom.
    Returns a dict: hand, kind, sunrise, sunset (None when `kind` is not
    NORMAL), phase_angle, lit.
    """
    local = day * SECONDS_PER_DAY + sec + utc_offset
    local_day, local_sec = divmod(local, SECONDS_PER_DAY)
    kind, rise, set_ = sun_rise_set(local_day, lat, lon)
    phase, lit = moon_phase(day, sec)
    return {
        "hand": _dial_angle(local_sec),
        "kind": kind,
        "sunrise": None if rise is None else _dial_angle(rise + utc_offset),
        "sunset": None if set_ is None else _dial_angle(set_ + utc_offset),
        "phase_angle": phase,
        "lit": lit,
    }


def _dial_angle(local_seconds: int) -> float:
    return ((local_seconds - 43200) % SECONDS_PER_DAY) * 360.0 / SECONDS_PER_DAY
