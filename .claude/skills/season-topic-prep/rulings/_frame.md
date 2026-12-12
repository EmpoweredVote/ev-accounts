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
a co-sponsorship seats a chair by itself (design spec §3.1 proposed a second source; not adopted). E1 is under
"Coding rulings".

<!-- entries: ladder-rulebook -->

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
## Stage 5 topic coder rulings (from coder sheets)

Rulings Chris Andrews made in one topic's hand-written Stage 5 coder sheet, converted 2026-12-11. Each applies to
that topic only. A Stage 5 coder reads them as lines on the topic's generated `coder-rulings.md`, so the coder
brief does not point here. Rulings that name a person are kept in the local store, not on this page.

<!-- entries: stage5-topic-coder-rulings -->
## Research-stances rulings

Rulings the `research-stances` card cites. Researchers read them in `sheets/researcher.md`, which is generated from
these entries with their full text.

<!-- entries: research-stances-rulings -->
## How to add a ruling

Rulings are files in `rulings/`, one per ruling. This page is built from them. Never edit it by hand.

1. Look the question up first: `npm run rulings --prefix backend -- find "<question>"`. If a ruling settles it, apply
   it and cite its id.
2. If none does, write a proposal: `npm run rulings --prefix backend -- propose …`. It records the question, the
   readings, your recommendation, what you searched and the nearest rulings. Ask Chris.
3. Record his answer with `npm run rulings --prefix backend -- answer <id> --accept|--refuse|--already <ruling-id>
   --by "<Chris Andrews|Chris Cantrell>" --words "<his words>" --section <section>`. An accepted ruling that names no
   person joins the section as the last entry. One that names a person stays in the local root.
4. If the ruling takes effect only with a Season revision, add `--takes-effect-with <revision>`. After the revision is
   applied, run `npm run rulings --prefix backend -- activate --revision <id>`.
5. If a new ruling replaces an older one, set `status: replaced` and `replaced_by` on the older file. Do not leave
   two active rulings that disagree.
6. Run `npm run rulings --prefix backend -- build`, then `npm run check:rulings --prefix backend`. Commit the ruling
   file and this page in the same PR as the revision or stage that produced it.
7. If it changes coding results, the codebook needs a line too (and maybe a version bump). Ask; the codebook wins.
