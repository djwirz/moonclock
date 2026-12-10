"""Turns the clock state into motor steps (ADR 0005).

The caller supplies the instant and the UTC offset (a clock chip and a zone
rule on a board; the page in the browser) and how much real time has passed.
Motors move the shortest way round, no faster than their top speed. All
positions are whole steps, so nothing drifts however long it runs.

Angles: hand and marks are degrees clockwise from the top of the 24-hour dial.
The shade is degrees about the globe's vertical axis, zero covering the
viewer's side (new moon).
"""

from firmware import config
from firmware.drivers import SimStepper
from moonclock_core import clock_state


class Axis:
    def __init__(self, motor, max_steps_per_second: int) -> None:
        self.motor = motor
        self.rate = max_steps_per_second
        self.target = motor.position
        self._owed = 0  # thousandths of a step earned but not yet taken

    def aim(self, angle: float) -> None:
        spt = self.motor.steps_per_turn
        self.target = int(round(angle * spt / 360.0)) % spt

    def remaining(self) -> int:
        """Signed steps to the target, the shortest way."""
        spt = self.motor.steps_per_turn
        return (self.target - self.motor.position + spt // 2) % spt - spt // 2

    def run(self, elapsed_ms: int) -> None:
        todo = self.remaining()
        if todo == 0:
            self._owed = 0  # an idle motor saves up no burst for later
            return
        self._owed += self.rate * max(0, elapsed_ms)
        steps = min(self._owed // 1000, abs(todo))
        self._owed -= steps * 1000
        self.motor.step(steps if todo > 0 else -steps)


class Controller:
    def __init__(self, lat: float, lon: float, motors: dict | None = None) -> None:
        motors = motors or {name: SimStepper(config.STEPS_PER_TURN) for name in config.MOTORS}
        self.axes = {
            name: Axis(motors[name], config.MAX_STEPS_PER_SECOND) for name in config.MOTORS
        }
        self.set_location(lat, lon)

    def set_location(self, lat: float, lon: float) -> None:
        self.lat = lat
        self.lon = lon

    def targets(self, state: dict) -> dict:
        """Wanted angle of each motor for a clock state."""
        # South of the equator the moon appears mirrored, so the shade turns the other way.
        sense = 1.0 if self.lat < 0 else -1.0
        rise = state["sunrise"]
        set_ = state["sunset"]
        return {
            "shade": (sense * state["phase_angle"]) % 360.0,
            "hand": state["hand"],
            "sunrise": config.PARK_SUNRISE if rise is None else rise,
            "sunset": config.PARK_SUNSET if set_ is None else set_,
        }

    def tick(self, day: int, sec: int, utc_offset: int, elapsed_ms: int) -> dict:
        state = clock_state(day, sec, self.lat, self.lon, utc_offset)
        wanted = self.targets(state)
        motors = {}
        for name, axis in self.axes.items():
            axis.aim(wanted[name])
            axis.run(elapsed_ms)
            spt = axis.motor.steps_per_turn
            motors[name] = {
                "angle": axis.motor.position * 360.0 / spt,
                "target": axis.target * 360.0 / spt,
                "moving": axis.remaining() != 0,
            }
        return {"motors": motors, "kind": state["kind"], "phase_angle": state["phase_angle"]}
