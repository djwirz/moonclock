"""Motor drivers and their index sensors (ADR 0005, ADR 0006).

What a driver offers the program: `steps_per_turn`, `step(count)` and `index()`.
Nothing else. The program never reads a position from a motor, because a real
stepper has none.

The simulated driver also holds the physical position, so the page can draw it,
and has fault hooks a real one would not: `knock`, `lose`, `kill_sensor`. It has
no torque, backlash, noise, or sensor bounce.
"""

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
