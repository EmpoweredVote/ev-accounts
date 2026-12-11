---
id: process.stage5-slim-sessions
title: Stage 5 runs only as slim sessions
question: How must a Stage 5 run be started?
kind: process
section: process-rulings
order: 1
scope:
  topics: all
roles:
  - desk
names_instruments: false
names_people: false
status: active
ruled:
  date: 2026-12-03
  by: Chris Andrews
  source: 2026-12-03, Chris Andrews, on `docs/superpowers/specs/2026-12-03-stage5-token-cost-design.md` §9 (a desktop step cost about three slim steps).
---
- **Ruling:** every Stage 5 run (Sessions A and B, federal, re-code rounds, finishes) runs as `leg.py` slim sessions;
  a desktop-app session never runs `run_setup.py`, `run_state.py` or `run_recipe.py`. The desk runs in a terminal,
  started from the lines `desk.py slim` prints, with the size guard (`research-cost/context_cap_hook.py`: warn at
  150,000 tokens, end the turn at 200,000) wired by `--settings` on that line only, never `.claude/settings.json`.
  The app stays the place for tool fixes and reviews. Replaces "may run as slim sessions" (runner, 2026-11-13); takes
  effect once the two pilot faults are fixed (a leg's own state branch; `close_state.py` reading `leg-A.json`).
- **Date and source:** 2026-12-03, Chris Andrews, on
  `docs/superpowers/specs/2026-12-03-stage5-token-cost-design.md` §9 (a desktop step cost about three slim steps).
- **Scope:** Stage 5, every topic.

