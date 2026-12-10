"""Motor drivers and their index sensors (ADR 0005, ADR 0006).

What a driver offers the program: `steps_per_turn`, `step(count)` and `index()`.
Nothing else. The program never reads a position from a motor, because a real
stepper has none.

The simulated driver also holds the physical position, so the page can draw it,
and has fault hooks a real one would not: `knock`, `lose`, `kill_sensor`. It has
no torque, backlash, noise, or sensor bounce.
"""

import math

from firmware import config


class SimStepper:
    def __init__(
        self,
        steps_per_turn: int,
        position: int = 0,
        index_start: int = 0,
        window: int = config.INDEX_WINDOW_STEPS,
    ) -> None:
        self.steps_per_turn = steps_per_turn
        self.position = position % steps_per_turn  # physical; the program cannot read it
        self.index_start = index_start
        self.window = window
        self.sensor_ok = True

    def step(self, count: int) -> None:
        self.position = (self.position + count) % self.steps_per_turn

    def index(self) -> bool:
        """True while the part is within the sensor's window."""
        into = (self.position - self.index_start) % self.steps_per_turn
        return self.sensor_ok and into < self.window

    # What the page draws and what faults do (simulation only).
    def angle(self) -> float:
        return self.position * 360.0 / self.steps_per_turn

    def knock(self, count: int) -> None:
        """The part moves by itself, as when the power is off and it is knocked."""
        self.position = (self.position + count) % self.steps_per_turn

    def lose(self, count: int) -> None:
        """Missed steps: the part ends up behind where the program thinks it is."""
        self.position = (self.position - count) % self.steps_per_turn

    def kill_sensor(self) -> None:
        self.sensor_ok = False


def sim_motors() -> dict:
    """One simulated motor per axis, at the figures in config."""
    spt = config.STEPS_PER_TURN
    return {
        name: SimStepper(
            spt,
            position=config.START_STEPS[name],
            index_start=round(config.INDEX_ANGLE[name] * spt / 360.0) % spt,
        )
        for name in config.MOTORS
    }


class SimLed:
    """The moon's LED, set by duty cycle from 0 (off) to 1 (full)."""

    def __init__(self) -> None:
        self._duty = 0.0

    def set_duty(self, duty: float) -> None:
        self._duty = 0.0 if duty < 0.0 else 1.0 if duty > 1.0 else duty

    def duty(self) -> float:
        """What the page draws; the program never reads it."""
        return self._duty


class SimLightSensor:
    """A room light sensor read as a 10-bit number, 0 to 1023.

    The reading follows the logarithm of the light, as eyes do: 0 in the dark,
    about 340 at 10 lux and full at about 1000 lux and over. Assumed figures, no
    part chosen, and no noise.
    """

    TOP = 1023
    FULL_LUX = 1000.0

    def __init__(self, lux: float = 100.0) -> None:
        self.lux = lux

    def read(self) -> int:
        reading = self.TOP * math.log10(1.0 + max(0.0, self.lux)) / math.log10(1.0 + self.FULL_LUX)
        return int(min(self.TOP, round(reading)))

    def set_room(self, lux: float) -> None:
        """Simulation only: how bright the room is."""
        self.lux = lux
