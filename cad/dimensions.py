"""Every size of the trial model, in millimetres, in one place.

All of these are placeholder guesses, not a design: change one, run
`tools/build_site.sh`, and reload the model page. The moon against the dial
(0.7) and the gap (a quarter of the dial's radius) start from the front view's
defaults in site/scene.js. Nothing here has been checked for printing, wood or
motors.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Dimensions:
    # Moon: the translucent globe, the half shade inside it, the shaft and light.
    moon_diameter: float = 210.0
    globe_wall: float = 2.4
    shade_gap: float = 4.0  # air between the shade and the inside of the globe
    shade_wall: float = 1.6
    shaft_diameter: float = 12.0  # a tube: the light's post runs up inside it
    shaft_wall: float = 2.0
    post_diameter: float = 6.0
    led_diameter: float = 10.0
    running_gap: float = 0.5  # around things that turn
    # Dial and case.
    dial_diameter: float = 300.0
    dial_thickness: float = 6.0
    moon_to_dial: float = 37.5  # gap between the bottom of the globe and the dial
    case_margin: float = 20.0  # case beyond the dial and the moon
    case_depth: float = 60.0
    case_wall: float = 12.0
    globe_standoff: float = 5.0  # air between the back of the globe and the case
    arm_width: float = 40.0  # the arm that carries the shaft
    arm_thickness: float = 10.0
    # The hand and the two rim marks, in front of the dial.
    hand_width: float = 6.0
    hand_thickness: float = 2.0
    mark_diameter: float = 16.0
    mark_thickness: float = 4.0
    mark_inset: float = 12.0  # from the dial's rim to the centre of a mark

    @property
    def moon_radius(self) -> float:
        return self.moon_diameter / 2

    @property
    def shade_outer(self) -> float:
        return self.moon_radius - self.globe_wall - self.shade_gap

    @property
    def shade_inner(self) -> float:
        return self.shade_outer - self.shade_wall

    @property
    def dial_centre_z(self) -> float:
        """Height of the dial's centre; the globe's centre is zero."""
        return -(self.moon_radius + self.moon_to_dial + self.dial_diameter / 2)

    @property
    def dial_face_y(self) -> float:
        """The front face of the dial (the viewer is toward -y)."""
        return self.moon_radius + self.globe_standoff - self.dial_thickness

    def check(self) -> None:
        """Say plainly why a set of sizes cannot be built."""
        problems = []
        if any(value <= 0 for value in vars(self).values()):
            problems.append("every size must be above zero")
        if self.shaft_diameter / 2 - self.shaft_wall <= self.post_diameter / 2:
            problems.append("the light's post does not fit inside the shaft")
        if self.shade_inner <= self.led_diameter:
            problems.append("the shade is too small to turn around the light")
        if self.moon_to_dial <= self.arm_thickness + 4:
            problems.append("no room for the arm between the globe and the dial")
        if self.arm_width < self.shaft_diameter + 8:
            problems.append("the arm is too narrow for the shaft")
        if self.case_depth <= 2 * self.case_wall:
            problems.append("the case walls fill the whole depth")
        if problems:
            raise ValueError("; ".join(problems))
