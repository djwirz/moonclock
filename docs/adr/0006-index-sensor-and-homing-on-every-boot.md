# ADR-0006: An index sensor on each motor, and homing on every boot

- Status: accepted
- Date: 2026-12-10

## Context
ADR 0005's simulated motors let the program read their position. A real stepper has none: after a power cut, a knock or a missed step, the program's count is wrong and it cannot tell.

## Options considered
1. **Keep the simulated cheat:** simple; hides the whole question.
2. **Save the position and trust it after a power cut:** fast start; wrong whenever a part was moved or steps were lost while the power was off.
3. **An index sensor on each motor, and find home on every boot:** a few seconds of turning at each start; the count can be checked again every time a part passes its sensor.

## Decision
Each motor has an index sensor, which reads true over a short run of positions and whose first-true angle going forward is known. The program starts with no idea where anything is. Each axis steps forward off the sensor if it is on it, then forward until it turns true, and takes that angle as its position. Forward only. If no sensor edge appears within a turn and a quarter, that axis stops with a fault and the others carry on. While running, each forward pass of the sensor checks the count; a difference is corrected and counted. The driver interface is `step` and `index`; the program never reads a position.

## Why
Homing is the only start that stays right after anything happened while the power was off. It costs seconds, and a clock is rarely off.

## Consequences
- Time is still assumed correct after a power cut (a clock chip with its own battery); nothing here decides that.
- A lost step is only found when the part next passes its sensor, so a hand can be wrong for up to a day.
- Sensor type, placement and tolerance are not chosen. The simulated sensors are exact, with no noise or bounce.
- Hand and marks share one dial centre, so three independent drives and their sensors there is a mechanical question this does not answer.
