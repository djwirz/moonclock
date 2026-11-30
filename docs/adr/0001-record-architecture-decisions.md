# ADR-0001: Record architecture decisions

- Status: accepted
- Date: 2026-11-30

## Context
The project is built in the open with Claude Code, in iterations. Decisions made in chat are lost, and a design dropped without a note gets tried again.

## Options considered
1. **ADRs in the repo**, reviewed in pull requests: found next to the code; a small cost each.
2. **PR descriptions only:** no extra files, but scattered.
3. **One design doc kept current:** one place to read, but the reasons for changes are lost.

## Decision
Every decision that would be expensive to reverse gets a short ADR in `docs/adr/`, numbered in order, in the format of this one.

## Why
The cost is small, and an iterating project changes its mind often enough to need the reasons.

## Consequences
- An ADR is written as accepted in the PR that adds it; merging is the acceptance.
- A merged ADR's decision is not rewritten. A new one supersedes it.
- Trying a design from the iteration list needs no ADR; committing to one for hardware does.
