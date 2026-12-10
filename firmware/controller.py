"""Turns the clock state into motor steps (ADR 0005).

The caller supplies the UTC instant (a clock chip on a board; the page in the
browser) and how much real time has passed. The program works out the local
offset itself from its zone setting (ADR 0007).
Motors move the shortest way round, no faster than their top speed. All
positions are whole steps, so nothing drifts however long it runs. A motor has
no position of its own: each axis homes on its index sensor first (ADR 0006).

Angles: hand and marks are degrees clockwise from the top of the 24-hour dial.
The shade is degrees about the globe's vertical axis, zero covering the
viewer's side (new moon).
"""

from firmware import config, zone
from firmware.drivers import SimLed, SimLightSensor, sim_motors
from firmware.light import Light
from moonclock_core import clock_state

START, CLEAR, SEEK, HOMED, FAULT = "start", "clear", "seek", "homed", "fault"


class Axis:
    """One motor with the program's belief about where it is.

    The belief is unknown until the axis has found its index sensor. Homing
    goes forward only: step off the sensor if on it, then step on until the
    sensor turns true, and take the sensor's known angle as the position.
    After that, each forward pass of the sensor is a check on the count.
    """

    def __init__(self, motor, index_steps: int) -> None:
        self.motor = motor
        self.index_steps = index_steps
        self.state = START
        self.position = 0  # believed, in steps; only meaningful once homed
        self.target = 0
        self.slips = 0  # times the count was found wrong and corrected
        self._owed = 0  # thousandths of a step earned but not yet taken
        self._travelled = 0
        self._seen = False  # what the sensor read last

    def aim(self, angle: float) -> None:
        spt = self.motor.steps_per_turn
        self.target = int(round(angle * spt / 360.0)) % spt

    def remaining(self) -> int:
        """Signed steps to the target, the shortest way (once homed)."""
        spt = self.motor.steps_per_turn
        return (self.target - self.position + spt // 2) % spt - spt // 2

    def homing(self) -> bool:
        return self.state in (START, CLEAR, SEEK)

    def believed_angle(self):
        if self.state != HOMED:
            return None
        return self.position * 360.0 / self.motor.steps_per_turn

    def run(self, elapsed_ms: int) -> None:
        if self.state == FAULT:
            return
        if self.state == START:
            self.state = CLEAR if self.motor.index() else SEEK
            self._travelled = 0
        if self.state == HOMED and self.remaining() == 0:
            self._owed = 0  # an idle motor saves up no burst for later
            return
        rate = config.HOMING_STEPS_PER_SECOND if self.homing() else config.MAX_STEPS_PER_SECOND
        self._owed += rate * max(0, elapsed_ms)
        for _ in range(self._owed // 1000):
            self._owed -= 1000
            if self.state == CLEAR:
                self._home_off_sensor()
            elif self.state == SEEK:
                self._home_onto_sensor()
            elif self.state == HOMED:
                if self.remaining() == 0:
                    self._owed = 0
                    return
                self._run_step()
            else:
                self._owed = 0
                return

    def _limit_reached(self) -> bool:
        return self._travelled > config.HOMING_LIMIT_TURNS * self.motor.steps_per_turn

    def _home_off_sensor(self) -> None:
        self.motor.step(1)
        self._travelled += 1
        if not self.motor.index():
            self.state = SEEK
            self._travelled = 0
        elif self._limit_reached():
            self.state = FAULT  # the sensor never clears

    def _home_onto_sensor(self) -> None:
        self.motor.step(1)
        self._travelled += 1
        if self.motor.index():
            self.position = self.index_steps
            self._seen = True
            self.state = HOMED
        elif self._limit_reached():
            self.state = FAULT  # the sensor never turns on

    def _run_step(self) -> None:
        spt = self.motor.steps_per_turn
        forward = self.remaining() > 0
        self.motor.step(1 if forward else -1)
        self.position = (self.position + (1 if forward else -1)) % spt
        seen = self.motor.index()
        if forward and seen and not self._seen and self.position != self.index_steps:
            # The sensor says where we are. The count had drifted.
            self.slips += 1
            self.position = self.index_steps
        self._seen = seen


class Controller:
    def __init__(
        self,
        lat: float,
        lon: float,
        motors: dict | None = None,
        zone_setting=None,
        led=None,
        sensor=None,
    ) -> None:
        motors = motors or sim_motors()
        self.light = Light(led or SimLed(), sensor or SimLightSensor())
        spt = config.STEPS_PER_TURN
        self.axes = {
            name: Axis(motors[name], round(config.INDEX_ANGLE[name] * spt / 360.0) % spt)
            for name in config.MOTORS
        }
        self.set_location(lat, lon)
        self.set_zone(zone_setting or config.DEFAULT_ZONE)

    def set_zone(self, zone_setting) -> None:
        self.zone = (int(zone_setting[0]), zone_setting[1])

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

    def tick(self, day: int, sec: int, elapsed_ms: int) -> dict:
        utc_offset = zone.offset(day, sec, self.zone)
        state = clock_state(day, sec, self.lat, self.lon, utc_offset)
        wanted = self.targets(state)
        motors = {}
        for name, axis in self.axes.items():
            axis.aim(wanted[name])
            axis.run(elapsed_ms)
            if axis.state == FAULT:
                status = "fault"
            elif axis.homing():
                status = "homing"
            else:
                status = "moving" if axis.remaining() != 0 else "there"
            motors[name] = {
                "believed": axis.believed_angle(),
                "target": axis.target * 360.0 / axis.motor.steps_per_turn,
                "state": status,
                "slips": axis.slips,
            }
        self.light.run(elapsed_ms)
        phase = "homing" if any(a.homing() for a in self.axes.values()) else "running"
        return {
            "motors": motors,
            "phase": phase,
            "offset": utc_offset,
            "light": {"reading": self.light.reading, "duty": self.light.duty},
            "kind": state["kind"],
            "phase_angle": state["phase_angle"],
        }
