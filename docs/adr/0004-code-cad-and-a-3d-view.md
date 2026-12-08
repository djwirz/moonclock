# ADR-0004: Shapes as code, and a 3D view beside the front view

- Status: accepted
- Date: 2026-12-08

## Context
Version one is a front view. The open question has become what the object is: its depth, what sits inside it and what could be made. ADR 0003 said to revisit a 3D view when viewing angle or depth became the open question. The project should also stay something that can be shown by a link.

## Options considered
1. **Hand CAD** (Onshape, Fusion, Shapr3D): the most direct way to files for making; does not connect to the page or its code, and free plans limit export or privacy.
2. **Code CAD (build123d) feeding a web 3D view:** one source for dimensions, changes reviewed in pull requests, STEP for CAD programs and glTF for the page; fine shaping and shop drawings are harder.
3. **Shapes built straight in a web 3D library:** quick to look good; the shapes are no use for making.
4. **Blender:** the best pictures; not a source of dimensioned parts.

## Decision
The geometry is Python in `cad/`, built with build123d and exported to glTF and STEP. A separate page shows it with Three.js. This replaces only ADR 0003's choice against a 3D engine; the front view and its swappable renderers stay.

## Why
The same shapes serve the page and the files for making, and the work can be shown by a link.

## Consequences
- Building the site needs a CAD kernel (a large Python install) and Python 3.11 to 3.14.
- Two pinned dependencies more: build123d and Three.js, served from this site.
- The 3D view shows form, fit and movement. It is not evidence about light, strength, printing or motors.
- Generated model files are not committed.
