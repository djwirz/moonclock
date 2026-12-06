"""Fetch reference values from the US Naval Observatory data service.

Run by hand to regenerate tests/reference.json; the file is committed so tests
never touch the network. Only public sample coordinates are used (never a
home location). Source: https://aa.usno.navy.mil/data/api
"""

import json
import sys
import time
import urllib.request
from datetime import date

BASE = "https://aa.usno.navy.mil/api"

# name, latitude, longitude, whole-hour UTC offset used for the query
SITES = [
    ("Greenwich", 51.48, 0.00, 0),
    ("Sydney", -33.87, 151.21, 10),
    ("Quito", -0.18, -78.47, -5),
    ("Reykjavik", 64.15, -21.94, 0),
    ("Tromso", 69.65, 18.96, 1),
]
DATES = [
    "2024-03-20", "2024-06-21", "2024-09-22", "2024-12-21",
    "2026-01-15", "2026-03-20", "2026-06-21", "2026-09-23", "2026-12-06", "2026-12-21",
    "2030-05-10", "2035-11-02",
]
PHASE_STARTS = ["2000-1-1", "2013-1-1", "2026-1-1", "2038-1-1"]


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=30) as resp:
        data = json.load(resp)
    time.sleep(0.4)
    return data


def hhmm(text):
    h, m = text.split(":")
    return int(h) * 3600 + int(m) * 60


def main(out):
    rise_set = []
    for name, lat, lon, tz in SITES:
        for d in DATES:
            y, m, dd = d.split("-")
            q = f"/rstt/oneday?date={int(y)}-{int(m)}-{int(dd)}&coords={lat},{lon}&tz={tz}"
            data = get(q)["properties"]["data"]
            sun = {e["phen"]: e["time"] for e in data["sundata"]}
            rise_set.append({
                "site": name, "lat": lat, "lon": lon, "tz": tz, "date": d,
                "rise_local": hhmm(sun["Rise"]) if "Rise" in sun else None,
                "set_local": hhmm(sun["Set"]) if "Set" in sun else None,
                "raw_sun_keys": sorted(sun),
            })
    phases = []
    for start in PHASE_STARTS:
        data = get(f"/moon/phases/date?date={start}&nump=48")
        for p in data["phasedata"]:
            phases.append({
                "phase": p["phase"], "year": p["year"], "month": p["month"],
                "day": p["day"], "utc_seconds": hhmm(p["time"]),
            })
    result = {
        "source": "US Naval Observatory, aa.usno.navy.mil/api (rstt/oneday, moon/phases/date)",
        "retrieved": date.today().isoformat(),
        "note": "Times are to the minute, so expect about +-30 s of rounding.",
        "rise_set": rise_set,
        "phases": phases,
    }
    with open(out, "w") as f:
        json.dump(result, f, indent=1)
        f.write("\n")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "tests/reference.json")
