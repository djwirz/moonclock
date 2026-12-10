"""The moon's brightness from the room's light (ADR 0008).

Dimmer in a dark room, so the moon is not glaring at night; full in a lit one,
so it still reads. The shade sets the phase; this only sets overall brightness.
Three steps keep it calm: the reading is smoothed, mapped to a duty between a
floor and full, and the duty is only allowed to change so fast.
"""

from firmware import config


class Light:
    def __init__(self, led, sensor) -> None:
        self.led = led
        self.sensor = sensor
        self.reading = sensor.read()
        self.average = float(self.reading)
        self.duty = config.LIGHT_FLOOR  # never start full: a boot in the dark must not flash
        led.set_duty(self.duty)

    def target(self) -> float:
        share = min(1.0, max(0.0, self.average / config.LIGHT_FULL_AT))
        return config.LIGHT_FLOOR + (1.0 - config.LIGHT_FLOOR) * share

    def run(self, elapsed_ms: int) -> None:
        dt = max(0, elapsed_ms)
        self.reading = self.sensor.read()
        self.average += (self.reading - self.average) * min(1.0, dt / config.LIGHT_SMOOTHING_MS)
        step = config.LIGHT_SLEW_PER_SECOND * dt / 1000.0
        aim = self.target()
        if aim > self.duty:
            self.duty = min(aim, self.duty + step)
        else:
            self.duty = max(aim, self.duty - step)
        self.led.set_duty(self.duty)
