"""Motor drivers. A driver only steps and counts; the controller decides.

A board's driver offers the same `steps_per_turn`, `position` and `step`.
The simulated one has no torque, missed steps or backlash, and starts at a
known position (finding that position is not written yet).
"""


class SimStepper:
    def __init__(self, steps_per_turn: int, position: int = 0) -> None:
        self.steps_per_turn = steps_per_turn
        self.position = position % steps_per_turn

    def step(self, count: int) -> None:
        """Move whole steps; positive is clockwise as the controller counts."""
        self.position = (self.position + count) % self.steps_per_turn

    def angle(self) -> float:
        return self.position * 360.0 / self.steps_per_turn
