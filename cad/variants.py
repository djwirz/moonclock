"""Designs to compare on the model page: the same parts at different sizes.

All placeholder millimetres. "current" is the default `Dimensions`; the model
page and the STEP download start from it. Nothing here has been chosen.
"""

from dataclasses import replace

from cad.dimensions import Dimensions

_BASE = Dimensions()

VARIANTS = {
    "current": ("Current", _BASE),
    # A smaller moon over the same dial, the gap to the dial scaled with it.
    "small": (
        "Smaller moon",
        replace(_BASE, moon_diameter=150.0, moon_to_dial=_BASE.moon_to_dial * 150.0 / 210.0),
    ),
    # About half the globe inside the case: the case front just clears the shaft
    # under the globe's centre, and a deeper case holds the back of the globe.
    "sunk": ("Sunk into the case", replace(
        _BASE,
        globe_sink=_BASE.moon_radius + _BASE.globe_standoff - (_BASE.shaft_diameter / 2 + 2.0),
        case_depth=120.0,
    )),
}
