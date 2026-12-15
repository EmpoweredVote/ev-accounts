# season-topic-prep — Stage 1 frozen test set and Stage 2 blind drafts

> Reference file for `/season-topic-prep` (the card is `../SKILL.md`). Read it when Stage 1 or Stage 2 starts.
> Moved here word for word from the old single-file SKILL.md (2026-12-03); rules unchanged. Links are relative to the skill folder, so they start with `../`.

## Stage 1 — frozen test set (Wording path)

1. Draw the test set by the standing sampling rules in [RULINGS.md](../RULINGS.md). Write the draw script and its
   seed, hash them in `stage1/draw-prereg.txt`, and only then run the draw.
2. Collect operative text and prime sponsors with [templates/BRIEF-stage1.md](../templates/BRIEF-stage1.md).
   **Save every source to the store.**
3. List exposed items (gold rows used to write any ladder, items named in drafts or memory notes) in
   `stage1/EXCLUDE.txt`.
4. Freeze: SHA-256 of every file in `stage1/FROZEN.md` (`shasum -a 256`), with counts by level and act, and the
   judgment calls you made. **Generate the counts table and the overlap line from the files** (a small script);
   never type them, because FROZEN.md is itself hashed and a wrong count can then only be fixed in a supplement.
   From here, nothing is edited; a later item goes in a labelled supplement.
5. 🛑 A judgment call not in the store: a proposal. An overrule reissues the set as v1b. 📋 Monday step.

## Stage 2 — blind drafts

1. Start the blind drafter as a **subagent** with [templates/drafter-prompt.md](../templates/drafter-prompt.md). It
   writes `stage2/drafts.md`: the control (live revision, copied), then two drafts that differ in one place only,
   each rung checked against L1–L10 and T6, with annex lines, evidence-by-level tables, a named risk list and open
   questions with recommendations, and the axis name and the two poles (`axis`, `pole_1`, `pole_5`). Fill
   `{{ALLOWED_SEARCH_ROOTS}}` alongside `{{FORBIDDEN_PATHS}}`, and `{{DRAFTER_SCRATCH}}` with
   `<research folder>/stage2/tools/` (create it first; it holds nothing named). 🔴 The forbidden list also holds
   `.claude/skills/season-topic-prep/RULINGS.md`, `.claude/skills/season-topic-prep/rulings/`, `rulings-local/`,
   `one-person-cases.*` and every file in `.claude/skills/season-topic-prep/sheets/` except `drafter.md` and
   `drafter-rulebook.md` (RULINGS.md without the rulings that name an instrument; the drafter reads it instead):
   those name the instruments the drafter must not see. `--cwd` on the blindness check only
   affects how relative paths resolve and does not make a pathless search safe.
2. When it finishes, run the blindness check on its transcript
   (`~/.claude/projects/<project-key>/<session-id>/subagents/agent-<agentId>.jsonl`), with every forbidden path from
   the prompt as a `--forbid`, and `--out <absolute path>/stage2/blindness-check.txt`. Exit 0 = PASS. Exit 1 = a
   forbidden read: **the draft is void**; delete it and start a fresh drafter. Exit 3 = no evidence: find the right
   transcript; a draft with no PASS is not used. Exit 2 = fix the flags and re-run.
3. 🛑 Each open question in `drafts.md`: a ladder proposal on the list. Answers go in its "Rulings" section. 📋 Monday step.
