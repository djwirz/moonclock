"""Figures the program needs about its motors.

Assumptions for the simulation, in the range of a small geared stepper. No part
has been chosen, and nothing here has been measured.
"""

STEPS_PER_TURN = 4096
MAX_STEPS_PER_SECOND = 500  # a half turn takes about four seconds

MOTORS = ("shade", "hand", "sunrise", "sunset")

# Where the clock is, for local time: (standard offset from UTC in seconds, summer-time rule).
DEFAULT_ZONE = (0, "eu")  # Greenwich

# Each motor has an index sensor: it reads true over a short run of positions, and
# the angle where it first turns true (going forward) is known. A sensor type is not
# chosen; these are design figures for the simulation.
INDEX_ANGLE = {"shade": 0.0, "hand": 0.0, "sunrise": 270.0, "sunset": 90.0}
INDEX_WINDOW_STEPS = 40
HOMING_STEPS_PER_SECOND = 400  # slower than running; a worst case takes about ten seconds
HOMING_LIMIT_TURNS = 1.25  # no sensor edge in this far means a fault

# Where the simulated parts happen to be at first power-up. The program does not know.
START_STEPS = {"shade": 700, "hand": 3100, "sunrise": 1500, "sunset": 2600}

# The moon's light. A sensor reads the room (0 to 1023, roughly logarithmic in light);
# the LED fades between a floor and full by duty cycle. All figures are guesses.
LIGHT_FLOOR = 0.15  # the dimmest the moon goes, as a duty cycle
LIGHT_FULL_AT = 600  # sensor reading at which the moon is full (about 60 lux, a lit room)
LIGHT_SMOOTHING_MS = 3000  # a shadow over the sensor shorter than this hardly shows
LIGHT_SLEW_PER_SECOND = 0.25  # the fastest the duty may change: a full fade takes four seconds

# Where the two marks wait when the sun does not rise or set: either side of the
# bottom of the dial (degrees clockwise from the top). A placeholder choice.
PARK_SUNRISE = 185.0
PARK_SUNSET = 175.0
