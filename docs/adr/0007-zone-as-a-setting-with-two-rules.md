# ADR-0007: The zone is a setting with two summer-time rules

- Status: accepted
- Date: 2026-12-10

## Context
The page gets the UTC offset from the browser's zone data. A board has none, and the offset changes with summer time. The hand and both marks are drawn in local time, so a wrong offset puts them all wrong (spec section 10).

## Options considered
1. **A table of clock changes, updated over Wi-Fi:** exact and follows law changes; needs a network and a source, neither chosen.
2. **A setting the owner changes twice a year:** nothing to build; the clock is wrong until they remember.
3. **A stored zone: a standard offset and one of a few summer-time rules, worked out in the program:** small; right for the places it covers; wrong anywhere else.

## Decision
A zone is `(standard offset in seconds, rule)`, with rule `none`, `eu` (last Sunday of March to last Sunday of October, at 01:00 UTC) or `us` (second Sunday of March to first Sunday of November, at 02:00 local). Summer time adds an hour. `firmware/zone.py` works the offset out from the UTC instant in whole integers. The controller does this itself; callers no longer pass an offset. On the page, `site/zones.js` maps the zones it knows to a setting, and any other zone is given the browser's offset, which the page says.

## Why
It is the smallest thing that is right for the places most likely to matter, and it can be tested exactly against the browser's own data.

## Consequences
- Southern-hemisphere rules, half-hour or unusual rules, and any zone whose law changes need new firmware or a new rule.
- Years outside 2000 to 2099 are not handled.
- `tests/zone_test.mjs` checks every listed zone against the browser from 2026 to 2040, at noon each day and every half hour around the clock changes; a wrong table entry fails it. It cannot check a government's future change.
- The time itself is still given by the page; a real clock chip is not chosen.
