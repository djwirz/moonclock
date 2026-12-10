# ADR-0008: A light sensor sets the LED's brightness, dimmer in a dark room

- Status: accepted
- Date: 2026-12-10

## Context
The moon's light in a dark room is the point of the project. The spec lists "ambient light dimming the moon" as a nice-to-have, and nothing yet reads the room or sets the LED.

## Options considered
1. **A fixed brightness:** simplest; glaring at night, or too faint by day.
2. **A manual dial:** no sensor; someone must keep adjusting it.
3. **A sensor and a policy:** the program reads the room and sets the LED's duty cycle. It is dimmer as the room gets darker, with a floor, and full in a lit room.

## Decision
Option 3, in the direction Dan chose: dimmer in a dark room. `firmware/light.py` smooths the sensor reading with a slow average, maps it to a duty between a floor (0.15) and full, and limits how fast the duty may change (a full fade takes about four seconds). The LED starts at the floor on every boot, never full, so power-up in the dark does not flash. The shade still sets the phase; the light only sets overall brightness, and nothing in it touches the motors. A power cut leaves the LED dark.

## Why
The moon should read by day and not glare at night, without anyone turning a dial. Smoothing and a slew limit stop a passing shadow or a lamp switching on from making it flicker or jump.

## Consequences
- The sensor reads 0 to 1023, roughly logarithmic in light, topping out near 1000 lux. The floor, the full point and the timings are guesses to be changed by looking at a real moon in a real dark room.
- The direction could be the wrong one for the piece; it is two lines of policy to reverse.
- No LED or sensor is chosen. Nothing here says anything about real brightness, dimming range, flicker or colour.
- The glow in the 3D view is a picture of the setting, not an optical result.
