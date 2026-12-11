# Standing rulebook — season topic prep

Rulings that apply across topics. Read this file before every stage. A ruling here is applied, not re-argued.
Read the parts your stage needs, not the whole file: SKILL.md "Before every stage" lists them, and a Stage 5
coder's brief lists its own.
The codebook (`docs/codebook/stance-and-quote-codebook.md`) still governs: where this file and the codebook
disagree, the codebook wins and this file is fixed.

Each entry gives the ruling, its date, its source and its scope. Sources under `.planning/` are in the workspace
root (`~/Documents/GitHub/.planning/`, local to Chris Andrews' machine); the ruling text here is enough to apply
them without opening the source.

## The ladder rulebook, as ruled (L1–L10)

The ruled table is in `docs/superpowers/specs/2026-10-07-season3-ladder-evaluation.md`, "Rulebook rulings" (Chris
Andrews, 2026-10-08). Quote it, not the design spec's proposal (`2026-10-07-season3-design.md` §2), where they differ.
Two differences that have misled runners: **L10 is five rungs always in Season 3, with no fewer-rung exception**
(a topic that cannot reach five kinds of act on one axis is re-axed or retired), and **E1 needs no second source**:
a co-sponsorship seats a chair by itself (design spec §3.1 proposed a second source; not adopted).

## Coding rulings

<!-- entries: coding-rulings -->
## Census and test-set rulings

<!-- entries: census-and-test-set-rulings -->
## Process rulings

<!-- entries: process-rulings -->
## Stage 5 rulings

<!-- entries: stage-5-rulings -->
## Local rulings

Rulings for city councils and mayors, used by Stage L ([LOCAL.md](LOCAL.md)) and by Stages 0–5 on a local topic.
LR1–LR6 were each asked and answered singly; LR7–LR9 were proposed in one message and accepted with the design
("Yes, write it"). The design records all nine:
`docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`, "Local rulings". LR10–LR16 came later
(2026-11-25 and 2026-11-26) and are recorded in the tagging codebook 1.1 to 1.7.

<!-- entries: local-rulings -->
## Topic-scoped readings

These change how a general rule reads for **one topic only**. They are not general. Do not apply them to another
topic; if a topic seems to need the same reading, ask for a ruling and point to the entry here.

<!-- entries: topic-scoped-readings -->
## How to add a ruling

1. A ruling enters this file only when the runner made it, it is dated, and it applies beyond one topic. A reading
   for one topic goes in that topic's Season annex (`docs/codebook/annex/season3/<topic>.md`); if it narrows a
   general rule, also list it under "Topic-scoped readings" above.
2. Propose the line in the same PR as the revision or stage that produced it. Say in the PR which section it joins.
3. Write it as the entries above: **Ruling** (plain words, one rule), **Date and source** (date, who ruled, the file
   that records it), **Scope** (every topic, every census, or one topic).
4. If a new ruling changes or replaces an older one, edit the older entry and say what replaced it and when. Do
   not leave two entries that disagree.
5. If it changes coding results, the codebook needs a line too (and maybe a version bump). Ask; the codebook wins.
