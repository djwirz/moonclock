# Iterations

Designs to try, after one works. Each is a swappable moon or dial in the simulator. Add ideas freely; record what was learned, and keep the parts that survive. Nothing here has been tested physically.

## Starting point (spec §6.1)
Moon above, dial below: fixed translucent globe with a turning half shade inside; 24-hour dial with one hand.

## Moon
| Idea | The appeal | The doubt |
|---|---|---|
| Half shade inside a fixed globe (start) | One moving part, true phase shape, markings stay still | How sharp the edge is; where the shaft and wiring go |
| Whole globe turns, half translucent and half opaque | Simpler optics, crisp edge | The surface markings turn with it |
| Ring or columns of LEDs inside a fixed globe | No moving parts, silent | Steps and bleed instead of a clean edge |
| Light moving around a solid textured moon | Real shadows across the surface, light thrown on the wall | A full moon needs the light on the viewer's side |
| Rotating half-dark ball lit by the room | Very simple | Does not glow, so it misses the point in the dark |

## Dial
| Idea | The appeal | The doubt |
|---|---|---|
| 24-hour, one hand, noon on top (start) | Marks never collide; reads like an instrument | Unfamiliar; coarse minutes |
| 12-hour hands inside a 24-hour sun ring | Reads like a clock | Marks do not line up with the hour hand |
| 12-hour with sunrise and sunset on separate tracks | Familiar, and marks meet the hour hand | Two tracks to build and to read |
| Daylight arc instead of, or with, two marks | Shows day length at a glance | Harder to make physically |

## Whole piece
- Spacing and proportion of the two halves; one board or two objects.
- Wood, finish and how much is visible in the dark.
- Light from the dial itself, or the moon alone.

## What was learned
- Size and depth, on screen only: the depth is set by the globe, because the half shade turns through a whole sphere. Sinking the globe into the case hides its back half but only saves the case's own depth (about 275 to 233 mm); a smaller moon saves the most (about 215 mm). A sunk globe also needs the case front to clear the shaft under it. How light from a sunk globe reaches the wall, and whether 150 mm reads across a room, are for a real dark room.
- Modules slice 4, simulation only: the policy is small, but every figure in it (floor, full point, smoothing time, fade speed) is a taste decision that a screen cannot settle. The hand-over-the-sensor case needed smoothing to stop flicker. Nothing about a real LED, its range or its flicker was learned.
- Modules slice 3, simulation only: two rules (European and US) cover the 20 zones tried and agree with the browser's data over 15 years, including the minute of each change. They say nothing about Sydney, zones that change their rules, or who sets the zone on a real clock. Letting the program own its offset also means a clock chip would need to hold UTC, not local time.
- Modules slice 2, simulation only: homing from any start takes at most about eleven seconds at an assumed 400 steps a second, and a lost step goes unseen until the part passes its sensor (the hand: once a day). Homing forward only avoids the marks closing up, but it is untested on real parts. Three drives sharing one dial centre is the hard mechanical part. No sensor or motor was considered.
- Modules slice 1, simulation only: two marks on one circle need an answer for where they go in polar day and night and how they avoid each other; one motor each is needed because sunrise and sunset are not symmetric about noon. With an assumed half turn in about four seconds, motors keep up with an hour a second and fall behind at a day a second. No real motor has been considered.
- 3D trial, on screen only: a vertical shaft needs an arm and, later, a motor under the globe, where the front view's default gap leaves very little room. A 210 mm globe also stands far out from a flat case; sinking it into the case, or a smaller moon, are choices to look at. Sizes are guesses and no motor, printing or joinery was considered.
- Slice 5, simulator only: playback has to keep the instant, not the date and time fields, or it cannot cross the repeated hour when clocks go back (the fields can only name the first one). Whether one 24-hour hand reads well while time runs, and how the hand, marks and moon feel moving together, is for Dan to judge by looking; nothing physical has been learned about motion, noise or a motor-driven hand.
- Slice 4, simulator only: with the dial lit by the moon's glow, the top of the dial is well lit and the bottom nearly dark, so the hand and the two rim marks need a little light of their own to stay readable (a slider; the default is a guess). This follows from the drawing's lighting model, not from any physical test.
- Slice 3, simulator only: the half-shade moon gets crescent and gibbous shapes right by construction, and its lit area matches the astronomy to within about 0.2% across the cycle. That is geometry. Nothing here has been learned about diffusion, bleed, edge sharpness or how the glow reads on a real wall; those need a physical test.
