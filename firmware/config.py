"""Figures the program needs about its motors.

Assumptions for the simulation, in the range of a small geared stepper. No part
has been chosen, and nothing here has been measured.
"""

STEPS_PER_TURN = 4096
MAX_STEPS_PER_SECOND = 500  # a half turn takes about four seconds

MOTORS = ("shade", "hand", "sunrise", "sunset")

# Where the two marks wait when the sun does not rise or set: either side of the
# bottom of the dial (degrees clockwise from the top). A placeholder choice.
PARK_SUNRISE = 185.0
PARK_SUNSET = 175.0
