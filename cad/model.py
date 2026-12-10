"""The trial model as named parts (ADR 0004), built with build123d.

Axes: x to the right, z up, the viewer on -y. The origin is the centre of the
globe. The exporter turns this into glTF's axes (y up, viewer on +z), the same
sense as the front view in site/moon.js.

The shade is drawn at phase angle 0 (new moon): it covers the viewer's side.
The page turns it about the vertical axis from there (site/model-pose.js).
The hand is drawn at noon and the marks at 06:00 and 18:00 (REST); the page
turns them from there about the dial's centre.
No motor, wiring, fixings or joinery are modelled, and nothing shows how the
hand or marks would be driven.
"""

import math

from build123d import Box, Color, Compound, Cylinder, Location, Sphere

from cad.dimensions import Dimensions

PARTS = ("globe", "shade", "shaft", "led", "case", "dial", "hand", "sunrise_mark", "sunset_mark")
# Dial angle each part is drawn at, degrees clockwise from the top as seen from the front.
REST = {"hand": 0.0, "sunrise_mark": 270.0, "sunset_mark": 90.0}
SHADE_COLLAR_RADIUS = 15.0


def _at(shape, x: float = 0.0, y: float = 0.0, z: float = 0.0):
    return shape.moved(Location((x, y, z)))


def _upright(radius: float, bottom: float, top: float):
    """A cylinder on the vertical axis between two heights."""
    return _at(Cylinder(radius, top - bottom), z=(top + bottom) / 2)


def _globe(d: Dimensions):
    r = d.moon_radius
    shell = Sphere(r) - Sphere(r - d.globe_wall)
    # The opening for the shaft, at the bottom.
    return shell - _upright(d.shaft_diameter / 2 + d.running_gap, -r - 1, 0)


def _shade(d: Dimensions):
    shell = Sphere(d.shade_outer) - Sphere(d.shade_inner)
    big = 2 * d.moon_diameter
    half = shell & _at(Box(big, big / 2, big), y=-big / 4)  # the viewer's half
    # A full ring at the bottom pole, where the shade sits on the shaft.
    ring = shell & _upright(SHADE_COLLAR_RADIUS, -d.shade_outer - 1, 0)
    return (half + ring) - _upright(d.shaft_diameter / 2, -d.moon_radius, 0)


def _arm_top(d: Dimensions) -> float:
    return -d.moon_radius - 4.0


def _shaft(d: Dimensions):
    bottom = _arm_top(d) - d.arm_thickness / 2
    top = -d.shade_inner
    tube = _upright(d.shaft_diameter / 2, bottom, top)
    return tube - _upright(d.shaft_diameter / 2 - d.shaft_wall, bottom - 1, top + 1)


def _led(d: Dimensions):
    post = _upright(d.post_diameter / 2, _arm_top(d) - d.arm_thickness, 0)
    return post + Sphere(d.led_diameter / 2)


def _case(d: Dimensions):
    front = d.case_front_y
    width = max(d.dial_diameter, d.moon_diameter) + 2 * d.case_margin
    top = d.moon_radius + d.case_margin
    bottom = d.dial_centre_z - d.dial_diameter / 2 - d.case_margin
    middle_y = front + d.case_depth / 2
    middle_z = (top + bottom) / 2
    outer = _at(Box(width, d.case_depth, top - bottom), y=middle_y, z=middle_z)
    inner = _at(
        Box(
            width - 2 * d.case_wall,
            d.case_depth - 2 * d.case_wall,
            top - bottom - 2 * d.case_wall,
        ),
        y=middle_y,
        z=middle_z,
    )
    # An arm from the front face to under the globe, bored for shaft and post.
    reach = front + d.shaft_diameter
    arm_top = _arm_top(d)
    arm = _at(
        Box(d.arm_width, reach, d.arm_thickness),
        y=front - reach / 2,
        z=arm_top - d.arm_thickness / 2,
    )
    arm = arm - _upright(
        d.shaft_diameter / 2 + d.running_gap, arm_top - d.arm_thickness / 2, arm_top + 1
    )
    arm = arm - _upright(d.post_diameter / 2, arm_top - d.arm_thickness - 1, arm_top)
    case = outer - inner
    if d.opening_radius:
        # A sunk globe passes through a round opening in the front.
        hole = Cylinder(d.opening_radius, 2 * d.case_wall + 2, rotation=(90, 0, 0))
        case = case - _at(hole, y=front + d.case_wall / 2)
    return case + arm


def _dial(d: Dimensions):
    front = d.case_front_y
    disc = Cylinder(d.dial_diameter / 2, d.dial_thickness, rotation=(90, 0, 0))
    return _at(disc, y=front - d.dial_thickness / 2, z=d.dial_centre_z)


def _hand(d: Dimensions):
    face = d.dial_face_y - d.mark_thickness - 2 * d.running_gap  # in front of the marks
    length = d.dial_diameter / 2 - d.mark_inset
    tail = 2 * d.hand_width
    bar = _at(
        Box(d.hand_width, d.hand_thickness, length + tail),
        y=face - d.hand_thickness / 2,
        z=d.dial_centre_z + (length - tail) / 2,
    )
    hub = Cylinder(d.hand_width * 1.4, d.hand_thickness, rotation=(90, 0, 0))
    return bar + _at(hub, y=face - d.hand_thickness / 2, z=d.dial_centre_z)


def _mark(d: Dimensions, name: str):
    angle = math.radians(REST[name])
    radius = d.dial_diameter / 2 - d.mark_inset
    disc = Cylinder(d.mark_diameter / 2, d.mark_thickness, rotation=(90, 0, 0))
    return _at(
        disc,
        x=radius * math.sin(angle),
        y=d.dial_face_y - d.running_gap - d.mark_thickness / 2,
        z=d.dial_centre_z + radius * math.cos(angle),
    )


_BUILDERS = {
    "globe": (_globe, (0.93, 0.91, 0.84)),
    "shade": (_shade, (0.32, 0.42, 0.62)),
    "shaft": (_shaft, (0.62, 0.64, 0.68)),
    "led": (_led, (1.0, 0.72, 0.25)),
    "case": (_case, (0.55, 0.38, 0.22)),
    "dial": (_dial, (0.30, 0.31, 0.36)),
    "hand": (_hand, (0.92, 0.90, 0.82)),
    "sunrise_mark": (lambda d: _mark(d, "sunrise_mark"), (0.94, 0.60, 0.29)),
    "sunset_mark": (lambda d: _mark(d, "sunset_mark"), (0.71, 0.55, 0.88)),
}


def build_parts(d: Dimensions | None = None) -> dict:
    """The named parts for a set of dimensions."""
    d = d or Dimensions()
    d.check()
    parts = {}
    for name in PARTS:
        builder, colour = _BUILDERS[name]
        shape = Compound(builder(d).solids())
        shape.label = name
        shape.color = Color(*colour)
        parts[name] = shape
    return parts


def assembly(parts: dict) -> Compound:
    return Compound(label="moonclock", children=list(parts.values()))
