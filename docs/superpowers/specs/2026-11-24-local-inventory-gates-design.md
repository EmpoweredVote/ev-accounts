# Local track for `season-topic-prep` — the inventory stage and its gates (design)

**Date:** 2026-11-24 · **Owner:** Chris Andrews · **Status:** rulings and bars agreed in conversation
2026-11-24; document awaiting the owner's approval. Nothing built, nothing written to the database.
**Builds on:** [`2026-11-24-local-stance-research-design.md`](2026-11-24-local-stance-research-design.md)
(the 26-city panel and its five phases) and the three-city pilot
(`.planning/todos/2026-11-24-local-inventory-first-three-cities-report.md`, handoff
`.planning/todos/2026-11-24-local-process-handoff.md`).
**Adds to:** `.claude/skills/season-topic-prep/` (SKILL.md, RULINGS.md, STAGE5.md, ADVERSARIAL-CHECK.md).

## Intent

The pilot showed that three councils publish every member's vote in a form a program can read. It also
showed that every number it produced rests on a judgment with one reader and no gate: the topic tag, the
`item_kind`, "text read" that was really a title, Yes voters worked out from a roster nobody checked, and
feeds that list final votes only.

The owner's ask (2026-11-24): before any PR or more cities, "build in more audits and checks … something to
mirror what we're doing with the state/federal topics like gun-policy; a process that we feel confident in."

This design adds a **local track inside `season-topic-prep`**: an inventory stage ("Stage L") that runs once
per city, passes a fixed set of gates with pass marks set before each run, and only then feeds the existing
Stages 0–5 for a local topic.

## Goals

- A city's inventory file is either **trusted** (every gate passed, hashes recorded) or it is not used.
- Every judgment the pilot made alone gets a second, independent reading with a pass mark set beforehand.
- The local rulings are written once in RULINGS.md and applied, not re-argued per city.
- Stages 0–5 need no second design: a trusted inventory is the local census.

## Non-goals

- Re-running the pilot harvest, inventorying more cities, opening a PR, any database write. The three
  pilot cities are put **through the gates** as the first use of the built tools. Their existing items are
  kept and re-checked. A **top-up collection** is allowed for what the gates need and the pilot lacks
  (owner, 2026-11-24): amendment and veto-override votes, sponsors of statement resolutions, the meeting
  calendar, official rosters by date, full texts, and minutes for the hand-read meetings. Nothing already
  held is collected again.
- Vetting a topic. Which topic goes first is still the owner's decision.
- Voter-facing display, including whether a pattern is shown under a blank spoke.
- Gating news coverage. Coverage rows stay **leads** in Stage L. A quote becomes evidence only at Stage 5,
  through the existing quote check and the own-words hold.

## Anti-goals

- A pass mark chosen after seeing the result, or a sample adjusted until it passes.
- A blended agreement figure. Most items are "no topic", so a blend reads high whatever the on-topic tags
  are like.
- A gate that has never been seen failing (CLAUDE.md, "Verification rules").
- Inventory files, the tagging codebook's worked cases or trust files reaching a blind drafter.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A** | **A new `LOCAL.md` in the skill (as Stage 5 has `STAGE5.md`), a short pointer section in SKILL.md, local rulings in RULINGS.md** | One place for rulings; SKILL.md stays readable; Stage 0 gains one refusal rule |
| B | A separate `local-inventory` skill that writes to the source store | Clean split, but rulings and gates live in two skills and drift |
| C | Write the stage into SKILL.md | SKILL.md is already long; the per-city gates would bury the per-topic stages |

**Chosen: A** (owner, 2026-11-24, "Yes, write it"). The owner had already fixed the outer shape in the
handoff: an addition to `season-topic-prep`, not a separate system.

## Local rulings (ruled 2026-11-24, Chris Andrews)

Each goes into RULINGS.md under a new heading **"Local rulings"**, in that file's usual form (ruling, date
and source, scope). Scope of all of them: city councils and mayors, on topics where the city holds a lever.

| # | Ruling | Notes |
|---|---|---|
| LR1 | **One vote rule for every city council, whatever its size.** The codebook's "Small bodies" test applies to all of them: a named vote counts if it was the council's own action item (not consent, not en bloc) and the provision is the council's own choice (not a duty a higher law imposes). The tally does not gate it; a unanimous vote counts. | Replaces the 10%-No rule for city councils of 11 or more. **Chris Cantrell's confirmation is owed**: the 10% rule is §4.12 of his programme standard (`2026-09-23-stance-program-design.md`). Needs a codebook V4.1 change (see "Codebook and standing-rule changes"). |
| LR2 | **`item_kind` decides how a vote counts, not whether.** `policy`: one vote is a record. `project`: counts only inside a pattern (LR3). `step`: never counts (as §4.13, a study directive is not a chair). `statement`: see LR5. | `item_kind` is set from the full text, never from a title. |
| LR3 | **A pattern is a record type that shows a side only.** It is one member's Yes/No votes across `project` items on one topic. It needs **at least 5** votes the member cast (absences do not count toward the 5), and it always prints its count ("14 of 15 Yes"). It never picks a rung alone. It can seat only together with evidence that names the rung: the member's own words or a `policy` record. | The 5 was set before looking at how many members it leaves in. Every vote in a pattern must itself pass LR1 and LR4 and be a confirmed (not worked-out) vote. |
| LR4 | **A consent-agenda or en bloc vote never counts, even with a recorded roll call.** An item pulled off the consent agenda and voted on separately counts. A consent item stays in the inventory as a lead. | |
| LR5 | **A statement resolution is own words for its sponsors and co-sponsors only.** For a member who only voted, the Yes or No shows a side and may support other evidence. | A sponsor's seat on it is an own-words seat and keeps the `statement-evidence` hold until the topic's blind check passes. |
| LR6 | **The vote to adopt the annual budget is tagged `none`**, subject worded "annual budget adoption" in every city. Counted under their own topic when voted separately: a budget amendment with its own vote, a standalone spending ordinance, and the tax-rate or levy ordinance (`taxes`). | A member's own words explaining a budget vote stay usable as own words on that topic. |
| LR7 | **A No vote shows a side only.** | The standing rule (`nay-only`), restated for local. |
| LR8 | **A mayor's record** is a signature, a veto, a proposed ordinance or budget, or an executive order. A signature on an ordinance the council passed unanimously shows a side only. | |
| LR9 | **A council member's vote on the plan commission is a lead, not a record.** Their council vote on the same item is the record. | |

LR7–LR9 were proposed in one message and accepted with the design ("Yes, write it"); LR1–LR6 were each
asked and answered singly.

**Narrowed by LR1:** the Stage 5 ruling "Local records support own words, never seat alone" (2026-10-22)
now applies only where the city holds **no lever** on the topic (`compass_topic_roles.evidence_basis =
own-words`). Where the city holds a lever, a `policy` record that passes LR1 and LR4 can seat, subject to
every existing gate (single-subject, higher-law duty, operative text read, adversarial check).

## Stage L — the inventory stage

Runs **once per city**, topic-blind. Research folder: `<research root>/local-inventory/<city-slug>/`
(unchanged from the pilot). 🔴 Forbidden to topic-prep drafters, with the tagging codebook's worked cases.

### Steps, in order

1. **Claim** the city (`steward claim place:<geoid>`). Ask the owner before touching a Knight city other
   than Saint Paul and Charlotte.
2. **Pre-register.** Write `<city>/prereg.json`: the sample seeds, the stratum quotas, the pass marks below,
   the rule for choosing the hand-read meetings, the codebook version. Hash it (`shasum -a 256`) into
   `<city>/prereg.sha256` **before** any sample is drawn or any second reading starts. The marks are fixed
   in this design; the file exists so a run cannot quietly use others.
3. **Roster by date** (gate G2).
4. **Harvest** every item in the window from the council's own record, with the collector brief.
5. **Tag as leads** from title and summary, by the tagging codebook: subject first, then topic, then note.
6. **Fetch and read full text** for every on-topic item; set `status`, `item_kind` and the deciding quote
   (gate G6).
7. **Confirm own-item** for every on-topic named vote, from the agenda (gate G5).
8. **Run the gates** G1–G8. Any failure: fix the cause, redo the affected step for the **whole** city,
   draw a **new** sample with a new seed (recorded as a new pre-registration, the old one kept).
9. **Write the trust file** (`local:trust`), save sources to the store, 📋 Monday step.

### Two statuses for an item

- **Lead:** tagged from its title or summary. Counts in no record column.
- **Record:** the full ordinance, resolution or motion text was fetched, saved to the source store and
  read; the sentence that puts it on the topic is quoted in the file (`deciding_quote`), with the store
  path. Only a record feeds a census, a test set, a pattern or a seat.

Consent items are always leads (LR4).

### Worked-out Yes votes

Some feeds name only the No and absent members (Bloomington). A Yes worked out as "everyone else on the
roster" is allowed **only** when the roster passed G2 and the numbers close with the printed tally. It is
marked as worked out on the member's vote. It counts in the inventory table, which only orders topics.
🔴 Before such a vote is used as evidence about a person (a census record, a test-set row, a pattern, a
seat), the named roll call is confirmed from the official minutes of that meeting. (Owner, 2026-11-24.)

The confirmation is written to `<city>/confirmations.json` (item id, minutes URL, store path, the names as
printed, date), **not** into the inventory file. The inventory file is frozen once trusted; a confirmation
never makes the trust stale. Readers (the census builder, the pattern count) treat a worked-out vote as
confirmed only when a confirmation row exists and its names agree with the worked-out names. A disagreement
is a G1-class fault: the city's trust is withdrawn until it is explained. *(Author's call.)*

### The gates

A city is trusted only when all eight pass. Each prints its count examined, not only its verdict.

| Gate | What must be true | Pass mark |
|---|---|---|
| **G1 Shape** | `validate.ts` passes, with the new rules: every voter is on the roster on the vote date; a `record` has a deciding quote and a store path; an `item_kind` only on a `record`; a `statement` record lists its sponsors or says why they could not be found; a worked-out vote is marked. | 0 errors |
| **G2 Roster** | Every member in the window has a start and an end date (or "sitting"), with mid-term changes (resignation, appointment, death). Each date rests on an official source: the city's member page, the election certification, or the appointing resolution, saved in the store's `jurisdictions/`. | every date sourced; 0 voters off-roster |
| **G3 Known votes** | At least **two** votes held from a separate source (On the Record, minutes read by hand, a news report) are written to `<city>/known-votes.json` and compared with the file name for name **by the tool**, not by eye. At least **one is a split vote**: a unanimous vote cannot show that two names were swapped. A G5(b) hand-read meeting may supply them, since minutes are a separate source from the feed. | 2 of 2, 1 split |
| **G4 Planted faults** | In a copy of the file, plant three faults **one at a time**, each built so only its own check can catch it: (1) change one tally and leave the members alone → the tally-against-members check; (2) add a name not on the roster and adjust the tally to stay consistent → the roster check; (3) swap two members' votes on the split known vote (tally unchanged, both on the roster) → the known-vote comparison. Each time: assert the fault is present in the copy, run the checks, see them fail, and record **which check fired**. Then run the clean file and see it pass. | 3 of 3 caught, each by the check named |
| **G5 Nothing missing** | (a) Every meeting on the city's own calendar in the window is in the file, or listed as a gap with its reason. (b) **Two meetings read by hand** from the official minutes: one drawn by the pre-registered seed, and the meeting with the most No votes (ties: the earliest). Every action item, amendment vote and veto override in those minutes is in the file with the same vote. (c) Every on-topic `ACTION_ITEM_NAMED` item is confirmed as its own agenda item from the agenda. | (a) all meetings accounted for; (b) 0 misses; (c) all confirmed |
| **G6 Full text** | Every on-topic item is a `record`, or stays a lead with the reason its text could not be read (a gap, never a zero). | every on-topic item resolved |
| **G7 Hidden content** | Draw **30** "no topic" items that had their own vote (seeded; all of them if fewer). Fetch and read the full text of each. | at most **1** is on a topic |
| **G8 Second reader** | See below. | 95% / 90% / 90% |

**On a G5(b) miss:** find the cause, fix the collector, re-harvest, and read a **different** meeting (new
seed). A re-read of the same meeting proves only that one hole was patched.

**On a G7 fail:** titles are not good enough in this city. Find which kind of item hides its content (for
example rezonings whose use is not in the title), read the full text of **every** item of that kind, re-tag,
and draw a new 30.

**Why G3 and G4 are both needed:** G3 shows the file can be right. G4 shows the checks can say it is wrong.
Fault 2 cannot be caught today, because `validate.ts` does not know the roster; G1's roster rule is what
makes it catchable. ⚠ Two names swapped on a vote that is **not** a known vote are caught by nothing but
G5(b)'s hand-read meetings; that limit is stated in the trust file, not hidden.

**Which pass the gates cover.** G5 and G7 apply to the **full pass** only: a deep pass file holds only
subjects the full pass found, so it has no complete meetings and almost no "no topic" items. G1–G4 and G6
apply to both files. G8 draws its on-topic stratum from both and its other strata from the full pass.
*(Author's call.)*

### G8 — the second reader

- **Who:** fresh subagents that never see the first tags. Each gets the tagging codebook and the topic
  questions (never the rungs). The existing `topic:blindness-check` runs on each transcript with the tagged
  files as `--forbid`; a forbidden read voids the run.
- **Two passes, so the worklist never reveals the first tag.** What a reader is handed must not depend on
  what the first reader decided.
  - **Pass 1, titles.** One worklist of up to **100 items per city**, every item with its title and
    summary only, in shuffled order: **40** the first reader put on a topic, **40** "no topic" items that
    had their own vote, **20** consent items. A stratum smaller than its quota is taken whole. The reader
    gives subject and topic (or `none`).
  - **Pass 2, full text.** A different fresh reader gets one shuffled worklist of full texts: the 40
    on-topic items of pass 1 that are records, **mixed with the 30 "no topic" items of G7**, whose texts
    were fetched anyway. It gives topic (or `none`) and, when on a topic, `item_kind`. So G7's texts get an
    independent reading as well as the first reader's.
  - Items that are worked cases in the codebook are **excluded from every draw**: agreement on them is
    copied, not independent.
- **Three figures, per city, never blended:**

  | Figure | Over | Mark |
  |---|---|---|
  | "No topic" kept | pass 1: sampled items the first reader tagged `none` (own-vote and consent strata together) that the second reader also tags `none` | **≥ 95%** |
  | Same topic | pass 2: the on-topic records, given the same `topic_key` from the full text | **≥ 90%** |
  | Same item kind | pass 2: items both readers put on the same topic, given the same `item_kind` | **≥ 90%** |

  Also reported, with no mark of its own: pass 1 agreement on the on-topic stratum (how good titles are as
  leads), and pass 2's reading of the G7 items (a pass 2 "on a topic" where the first reader said `none`
  is a disagreement to settle, and counts toward G7's limit of 1 if upheld).

  The strict mark sits where an error is permanent: an item wrongly dropped is never read again. A wrong
  topic or kind is re-read later (operative text at the census, the adversarial check at Stage 3).
- **Small strata.** A figure over fewer than 20 items cannot pass on a rate (17 of 18 is 94% and one item
  moves it six points). Report the count; the figure passes only when every disagreement in it has been
  ruled by the owner and the tags corrected. *(Builder's call by the author; not asked of the owner.)*
- **Below a mark:** the city is not trusted. Fix the codebook, re-tag the **whole** city, draw a **new**
  sample. Never re-check only the misses.
- **Every disagreement is settled and recorded**, pass or fail: `<city>/second-reader/disagreements.md`,
  one entry each with both readings and the resolution. A hard one becomes a worked case in the codebook
  and, if it needs a judgment, a ruling asked in the skill's "How to ask for a ruling" form.

### The trust file

`local:trust` writes `<city>/TRUST.md` and `<city>/trust.json`: each gate, its mark, the count examined,
the result, the date; the SHA-256 of every file the result rests on (`full.json`, `deep.json`,
`roster.json`, `prereg.json`, the sample draws, the second-reader output, the hand-read notes); the
codebook version; the rulings applied. It refuses to write `trusted: true` unless all eight gates pass.
Any later change to a hashed file makes the trust stale: `local:trust --check` exits non-zero.

## The tagging codebook

`docs/codebook/local-inventory-tagging.md`, versioned. It replaces the pilot's `TAGGING-RULES.md` and is
pasted into the collector and second-reader briefs. It holds the rules already written (subject first; tag
by what the instrument does, not by the department), the definitions of `item_kind`, LR2, LR4 and LR6 as
tagging rules, and **worked cases from the three pilot cities**, each ruled once: the annual budget, the
car-free street, a police labor contract, a grant acceptance, a single rezoning, a statement resolution, a
police equipment purchase, a consent rezoning with no use in its title.

**Versions.** Adding a worked case is a minor version and leaves trusted cities trusted. Changing a rule
is a major version: every trusted city is stale until the item types the change names are re-tagged there
and a new G8 sample passes. The trust file records the version it passed under. *(Author's call.)*

🔴 The worked cases name instruments. The file is on every Stage 2 drafter's forbidden list.

## How Stage L feeds Stages 0–5 (local topics)

SKILL.md gains a short section "Local topics" that points to LOCAL.md and states these differences. The
other steps of Stages 0–5 run as written.

**What is built when.** This design's plan builds Stage L and the link into Stage 0: `census.ts` below
(the trust refusal, inventory records to census rows, confirmed patterns). The Stage 1 pattern stratum is a
draw script written per topic, as every Stage 1 draw is. Any change to `topic:seat-rate` for pattern-only
rows waits for the first local topic and for the owner's answer on the T1 denominator (open decision).

| Stage | Difference for a local topic |
|---|---|
| 0a | As now. Where the topic has no Season 3 local rows, path row 7 applies (census first, for a baseline). |
| 0 | **The census is the trusted cities' `record` items on the topic.** 🔴 Stage 0 refuses a city with no passing, non-stale trust file. The gate pre-screen applies LR1 and LR4 (consent gates at any council size; the tally does not gate), plus higher-law duty and single-subject as now. A worked-out vote must be confirmed from the minutes before it is counted. Patterns are computed here, per member, from `project` records (LR3), and listed apart. |
| 1 | The frozen test set is drawn from that census by the standing board rule (one coder row per member per record; absent = no row), seeded and hashed. Patterns form their own stratum. `EXCLUDE.txt` as now. The `local-inventory/` folder and the tagging codebook are forbidden paths for Stage 2. |
| 2 | Unchanged. |
| 3 | Unchanged bars. A pattern alone can never seat (LR3), so pattern-only rows leave the T1 denominator and are reported apart, as `nay-only` and gated rows are. *(Author's reading of the standing "ungated rows" rule; flagged for the owner.)* A `policy` record is an affirmative record. The adversarial check attacks local seats like any other. |
| 4 | Unchanged. |
| 5 | Pre-fill local officials from the trusted inventories. A sponsor's statement-resolution seat (LR5) and any own-words seat keep the hold until the topic's blind check passes. Every row to review, as now. |

## Codebook and standing-rule changes this needs

These are text changes for the owner to approve in the PR, not decisions the builder makes:

- **Codebook V4.1 "Small bodies"**: extend from "10 or fewer voting members" to "any city council" (LR1),
  as a new codebook version. Rows coded under it go to review until a small gold round covers them, as the
  0.6 note already says for board votes.
- **`backend/scripts/lib/gatePrescreen.ts`**: a way to say a body is a city council, so the size test is
  skipped. With a test that fails first.
- **RULINGS.md**: the "Local rulings" section; a note on "Local records support own words, never seat
  alone" and on "Small-body rule" / "Gating" pointing to LR1.
- **`2026-09-23-stance-program-design.md` §4.12**: untouched here. It is Chris Cantrell's standard; LR1 is
  recorded as an exception for city councils, **confirmation owed**. Until he confirms, no local seat that
  rests on a vote with under 10% No is written. (No seat is written under this design at all.)

## Tools to build or change

All under `backend/scripts/local-inventory/` on branch `feat/local-inventory`, pure functions with tests,
each test watched failing first.

- **`schema.ts` / `validate.ts`**: `status` (lead/record), `deciding_quote`, store path, own-item
  confirmation, worked-out mark on a member's vote; a `--roster` input and the roster rules of G1. Older
  pilot files must still load or be migrated by a small script; the builder chooses.
- **`roster.ts`**: the roster file's shape (member, seat, from, to, source URL, store path) and
  "who sat on date D".
- **`rollup.ts`**: record columns count `record` items only; leads in their own column; patterns by LR3
  (minimum 5, count printed). In the inventory table a pattern is **provisional**: it may include
  worked-out votes and prints how many ("14 of 15 Yes, 12 not yet confirmed"), and the higher-law test has
  not been applied. It becomes usable only at Stage 0, when every vote in it is confirmed and has passed
  LR1; a pattern with any unconfirmed vote is not a record; the three vote-rule columns A/B/C are replaced by the
  ruled rule, with the old columns dropped.
- **`sample.ts`**: seeded stratified draws for G7 and G8, and the seeded meeting for G5; writes the draw
  beside the pre-registration.
- **`agreement.ts`**: the three G8 figures from a first and a second tag file, per stratum, with the
  small-stratum rule and the disagreement list.
- **`plant.ts`**: builds the three G4 fault copies and asserts each fault is present.
- **`census.ts`**: for one topic and a list of cities, refuses any city without a passing, non-stale trust
  file; turns `record` items into the census rows and `gates.tsv` rows Stage 0 uses, applying LR1, LR2 and
  LR4 and reading `confirmations.json`; computes confirmed patterns per member.
- **`known.ts`**: compares `known-votes.json` with the file, name for name (G3, and G4's third fault).
- **`trust.ts`** (`local:trust`): gathers the gate results, hashes the inputs, writes the trust file, and
  `--check`s staleness.
- **Briefs**: update `templates/BRIEF-inventory-local.md` (codebook pasted in, sponsors required for
  statement resolutions, amendment and override votes, meeting calendar); add
  `templates/BRIEF-second-reader-local.md`.
- **`LOCAL.md`**, the SKILL.md pointer section, the RULINGS.md section, the tagging codebook.

npm script names (`local:validate`, `local:trust`, …) are the builder's call.

## Order of work

1. Tools and documents above, on `feat/local-inventory`. No PR until the owner says so.
2. Put the three pilot cities through G1–G8: their existing harvest plus the top-up collection. Expect the first G8 run to fail
   on item kind; that is the codebook improving.
3. One topic end to end on the trusted cities (Stages 0–3 on a frozen local test set). The owner picks it.
4. Only then the other 23 cities.

## Constraints

- No database write, revision row, migration or `--season draft` batch without the owner's explicit yes.
- Work in the `local-inventory` worktree; commit with an explicit pathspec; never in the workspace root.
- Fetching manners per the skill. Public APIs may be read in bulk; meeting portals one item at a time.
- No party names in any output.
- The source store is written as a staging copy under the research folder until a PR is opened.

## Open decisions (owner)

- Chris Cantrell's confirmation of LR1.
- Which topic is vetted first (candidates by record held: housing, economic-development,
  residential-zoning, growth-and-development, transportation-priorities).
- Whether voters see a pattern under a blank spoke.
- When the tools PR opens.
- Pattern-only rows and the T1 denominator (the author's reading above).

## Left to the builder

- Field names, file layout inside a city folder, npm script names.
- How pilot files are brought to the new shape.
- The Monday Story for Stage L (suggested: one Story per city, `S3 local inventory — <city>`, same board
  and group as topic prep, posted with the existing update helper where its fields fit).
- How the hand-read meeting notes are recorded, as long as each minuted item is listed with its match.

## Amendments after the whole-branch review (2026-11-24)

*Author's amendments — owner to confirm.* Each line is a change this fix wave made from the spec as approved.

- **One identity resolver.** `roster.ts` `resolveMember` is the only way a printed name becomes a person: full name
  or alias, then a bare whole surname, then initial and surname, among members seated on the date; two candidates
  or none is an error. Roster rows gain optional `aliases`. A person is the normalised roster `name`
  (`personKey`). Strict validation, known votes (G3), confirmations, the roll-up and the census all use it, so
  `known`, `rollup` and `census` take a roster; records and patterns carry the roster name, the seat and the scope.
- **`worklist2`.** The draw no longer writes the pass-2 worklist. `local:sample worklist2` builds it after
  `hidden.json` exists, mixing the on-topic records with the hidden items. Both worklists are plain arrays; ids
  with no saved text go to `pass2-missing-text.json`, never to a reader, and block.
- **Text files checked and hashed.** The store root is `<city>/store-staging`. Strict validation (`--store`)
  requires each record's text to exist, be non-empty and contain its deciding quote; G7 requires each hidden
  item's text. Each of those texts is hashed in the trust file. A path that leaves the store root is an error.
- **Blindness files required.** `second-reader/blindness-pass1.txt` and `blindness-pass2.txt` are required and
  hashed; G8 fails unless each starts `PASS (N tool calls scanned, …)` with N above 0.
- **G8 reads only what was read.** A `TEXT NOT READ:` row is never agreement and blocks G8; a hidden item pass 2
  did not read blocks G8; a hidden item a second reader puts on a topic is a disagreement until ruled (upheld:
  `on_topic: true` in `hidden.json`, counted by G7).
- **`resolved.json` and `disagreements.md`.** `resolved.json` is `[{ id, ruling: "first-reader-stands",
  ruled_by, date }]`, a record of the owner's rulings. `disagreements.md` is required and hashed whenever there is
  a disagreement, and must name every disagreement's id. A stray, unsigned or undated ruling fails G8.
- **A confirmation that disagrees withdraws the city.** `--check` reads `confirmations.json` (still never hashed)
  and reports a mismatch as a problem; the census refuses the whole city on any mismatch.
- **Codebook and topics pinned.** `local:trust write` and `--check` take `--codebook` (the tagging codebook file):
  the prereg must carry its version and every worked-case id in `excluded_ids`, and a trust file of another major
  version is a problem. `--check` and the census require `--topics`; a topic problem makes trust false; a census
  `--topic` not in the list exits 2.
- **Should-fix tightenings.** G1 checks every item that lists members (not only NAMED) and fails a full and deep
  copy of one id that disagree; G3 counts distinct item ids; G4 also runs on the deep file, which therefore needs
  a split known vote of its own, and its fault marker is the planted value, never the item id; G5(a) fails a file
  date missing from the calendar and a calendar date outside the window; G5(b) requires every own-vote item of a
  hand-read meeting; G6 requires a reason after `text not read:`; `records.tsv` gains `under_10pct_no` for the LR1
  hold; TRUST.md prints each count on its own; dates are local.
- **Left for Stage 5 and the first local topic:** LR8 (`mayor_act` is collected and read nowhere) and LR9 in code
  (no check on `body`).

### Fix wave 2 (2026-11-25)

*Author's amendments — owner to confirm.* Each line changes this spec or an amendment above.

- **Copies compared person by person.** A full and a deep copy of one id are compared by roster person (`personKey`)
  and vote; a name that does not resolve is an error. With no roster, by the exact printed name (trimmed,
  case-folded, spaces collapsed), never by surname.
- **A person is a `person_id` or a full name.** `personKey` is the roster row's optional `person_id`, else the full
  name with every word kept, initials and Jr./Sr./II/III/IV included. Back-to-back rows in one seat whose names
  differ only by a generational suffix are refused until each carries a `person_id`.
- **Aliases match the whole printed string.** An alias matches only the printed name with case, punctuation and
  spacing aside, and never takes part in the surname or initial steps. An alias that is a bare surname another
  member seated at an overlapping time also has is refused.
- **Saved texts must be real.** Each `store_path` and `text_store_path` is checked by its real path under the real
  store root (a link that leaves it is refused). A `deciding_quote` may not be the title or part of it. A record's
  text must hold at least 200 characters beyond the quote and the title (`MIN_TEXT_BEYOND_QUOTE`). One file may
  back several records only when it holds each one's title and each has its own quote. The store-path checks now
  cover `hand-read.json`, `calendar.json` and `confirmations.json` too; hand-read and calendar texts are hashed.
- **Blindness checked by the trust file itself** (replaces "Blindness files required"). `local:trust write` takes
  `--transcript-pass1` and `--transcript-pass2` and runs the blindness library on each, with forbid lists built in
  code from the city folder (pass 1 forbids the whole store). The transcript must also show the reader reading its
  worklist and writing its output under this city folder. `trust.json` records each transcript's SHA-256, the tool
  calls scanned (above 0), the forbid list and the verdict; `--check` trusts that record and does not re-read the
  transcripts. `blindness-pass*.txt` are no longer inputs.
- **What the blindness check cannot stop.** It stops a mistaken or lazy PASS: the wrong transcript, a typed PASS
  line, a forbid list that left something out. It does not stop a runner who fabricates a transcript.
- **Flags in one list.** Each `local:*` CLI checks its arguments against `cliFlags.ts` and exits 2 on an unknown,
  missing, value-less or repeated flag. A test reads every `npm run local:*` line in LOCAL.md, SKILL.md and the
  local briefs against the same list. The G4 command on a city with a deep file now passes `--with`.
- **`local:sample prereg`.** Writes `prereg.json` (fixed marks from the constants; version and worked-case ids from
  the codebook) and `prereg.sha256`, and refuses to overwrite. Writing the file by hand stays valid.
- **`disagreements.md` headings.** Each disagreement needs its own `### <id>` heading with a non-empty line under
  it; a passing mention does not count.
- **Hidden calls ruled by the owner.** A hidden item a second reader puts on a topic is settled only by
  `second-reader/hidden-rulings.json` (`[{ id, ruling: "on-topic" | "not-on-topic", ruled_by, date }]`, hashed);
  `on-topic` also needs `on_topic: true` in `hidden.json`. A `resolved.json` entry for a hidden call is refused.
- **Store file names.** `store-staging/items/<item_id>.txt` and `store-staging/minutes/<YYYY-MM-DD>.txt`, in the
  documents only; the saved-text checks are the enforcement.

### Fix wave 3 (2026-11-25)

*Author's amendments — owner to confirm.* Each line changes this spec or an amendment above.

- **The two copies of an item are one item** (extends "Copies compared person by person"). A full and a deep copy
  of one id must agree in every field a gate, the second reader, the census or a pattern reads, and in each
  member's vote and `derived` mark; each difference is a G1 error naming the id and the field. Only the fields in
  `COPY_PROVENANCE_FIELDS` (`url_item`, `url_minutes`, `names_from`, `notes`, `text_store_path`) may differ. G6
  reads every copy, since `notes` may differ.
- **A `person_id` names one person.** Rows sharing a `person_id` carry one full name, or one row's name is an
  alias of the other; otherwise the roster is refused, naming both rows.
- **An alias never captures another member.** An alias that another member seated at an overlapping time fits by
  any name step (full name, name, bare surname, initial and surname) is refused, naming both. A printed name that
  is one member's alias and fits another seated member by a name step is an error naming both, never the alias.
- **A generational suffix is part of the exact name.** The full-token name is compared first; a printed suffix
  must be the member's own ("Pat Park Jr." is only Jr.); a bare "Pat Park" with Sr. and Jr. seated is an error
  unless the holder's own-name alias settles it; a printed suffix no seated member carries is an error.
- **One real-text rule for every saved text** (extends "Saved texts must be real"). `realTextProblems` in
  `schema.ts`: not empty, holds its quote, at least `MIN_TEXT_BEYOND_QUOTE` characters beyond the quote and the
  title, and the surname of every member the text is cited for. It covers records, hidden-item texts (G7: beyond
  the title), hand-read minutes (each minuted item carries a `quote`), `confirmations.json` rows (a required
  `quote`) and known votes (required `store_path` and `quote`; `local:known` takes `--store`).
- **G2 opens the roster's sources.** Each roster `store_path` must sit in the store by its real path, be non-empty
  and hold the surname of every member it is cited for; roster sources and known-vote texts are hashed, so a later
  edit or deletion reads STALE.
- **G4 on a small deep file** (replaces "which therefore needs a split known vote of its own"). Each fault prefers
  an item the known file does not name; when the only roll call is a known vote it is planted there and counts as
  caught when any gate catches it. Each fault records the gate(s) that caught it and TRUST.md prints them. A deep
  file with no roll call is "G4 not applicable on deep: no roll call"; the full file carries the gate.
- **The pre-registration belongs to this city.** `prereg.city_scope` must equal the city's scope and
  `excluded_ids` must equal the codebook's worked-case ids exactly (no extras).
- **Checked flags.** `--rulings` takes only LR1-LR9 and `--date` only a real YYYY-MM-DD (else exit 2 naming the
  flag); an owner ruling needs a non-blank `ruled_by` and a real date. Every path flag and file argument
  documented as absolute must be absolute (else exit 2, "give an absolute path"); `--strict true` exits 2.
- **Store file names** (replaces the fix-wave-2 line). `items/<item id with ":" replaced by "_">.txt`, so the names
  are legal on Windows; `minutes/<YYYY-MM-DD>.txt`. Still documents only.
- **The blindness check's Bash matching is pinned by tests.** Residual, unchanged: Bash globs and shell variables
  that reach a forbidden file are not detected, and any mention of the worklist path in a Bash command counts as
  reading it.
- **Residual: what the texts cannot show.** The minutes checks show that a text holds the quote and the names; they
  do not check that the quoted result agrees with the inventory's tally (a runner who quotes minutes of the wrong
  meeting with matching names is not caught). The standard is honest mistakes, not fabricated files.

### Fix wave 4 (2026-11-25)

*Author's amendments — owner to confirm.* Each line changes this spec or an amendment above.

- **A hidden item's saved text is that item's text** (extends "One real-text rule"). The shared-file rule applies to
  `hidden.json`: a `store_path` that backs more than one item (two hidden rows, or a hidden row and a record of
  another id) must hold the title of every item it backs, or G7 fails naming the ids.
- **G5(a) reads the saved calendar page** (extends G5(a)). Each `calendar.json` row carries `printed`, the date as
  the page prints it, which must be in the page (whitespace collapsed). The page is read for dates in the common
  printed forms (`January 5, 2026`, `Jan 5, 2026`, `1/5/2026`, `01/05/26`, `2026-01-05`; weekdays ignored); each
  one inside the window must be a `calendar.json` row or listed under `not_meetings: [{ date, reason }]`. TRUST.md
  prints how many dates the reader found in the window; none is a failure. `CalendarSchema` moved to `calendar.ts`.
- **A bare name with an unsuffixed namesake** (extends "A generational suffix is part of the exact name"). With
  "Pat Park" and "Pat Park Jr." (or Sr.) seated together, a bare "Pat Park" is an error naming both unless an
  own-name alias settles it, on either of them.
- **An item's `date` equals the date in its id**, where the id carries one; a mismatch is a G1 error.
- **`local:validate` compares the parsed copies**, field by field as `trust write` does, so key order never reads
  as a difference.
- **A confirmation's `date` is the item's date**; a mismatch is a confirmation mismatch (`--check` problem, census
  unconfirmed).
- **Residual:** the page reader reads only the forms above; a calendar page that prints none of them fails G5 and
  must be re-saved from a list view. Numeric dates are read in US order (month first).

### Fix wave 5 (2026-11-25)

*Author's amendments — owner to confirm.* Each line changes this spec or an amendment above.

- **Every meeting row is read as its date** (replaces "none is a failure" in Fix wave 4). A row's `printed` must be in
  its page and read as exactly the row's date; a `printed` the reader cannot read as a full date is an error naming
  the row. "At least one date found" is gone: every meeting row read, and every in-window date accounted for.
  TRUST.md prints both counts (meetings read of meetings listed; dates read in the window).
- **`year_from`** (new, on a meeting or `not_meetings` row): the heading on the same page that gives year-less dates
  their year. It must be in the page and hold exactly one four-digit year; `printed` must come after it. The reader
  reads year-less "Month D" dates from that heading to the next heading any row cites, with that year.
- **More forms read:** `MM-DD-YYYY`; `&nbsp;` is decoded and whitespace collapsed before reading. Day-month order
  ("6 January 2026") stays unread.
- **More than one saved page:** `calendar.json` takes `pages: [{ id, store_path, label }]` instead of one
  `store_path`; every meeting and `not_meetings` row cites its page by `page`. Each page is checked (inside the
  store, not empty, hashed) and read; every in-window date on any page must be a row; a page no row cites fails.
- **A year after a named date is 19xx or 20xx** outside a year section, so "January 27 1200 Main St" is not dated 1200.
  *(Fix round 1 corrects the residual first stated here: "a year-less date followed by a line starting with a year
  can only add a date, never hide one" was false. "June 23" then "2027 meeting dates …" was read only as 2027-06-23,
  so a missed 2026-06-23 meeting was TRUSTED.)*
- **Fix round 1: inside a year section every month and day takes the section's year, whatever follows it.** A
  four-digit year after it never overrides the section. The dated reader may also read the same text with the
  following year; that only adds a date, which fails G5 naming it. Outside any section the 19xx/20xx rule stands.
  **Residual:** the runner settles such an added date under `not_meetings`, which could hide a real meeting on that
  date (the date-not-meeting limit below).
- **Fix round 1: a year-less date above the first section** of a page that uses `year_from` is an error naming the
  text, unless a meeting or `not_meetings` row on that page has the same month and day. *(Replaced in round 2.)*
- **Fix round 2: a year-less date the reader cannot place** (above the first section, or anywhere on a page with no
  section) is an error naming the text, unless a **meeting row on any page** has that month and day in a year the
  page's headings give or inside the window, or a `not_meetings` row **without `year_from`** has it inside the
  window. A section-ending `not_meetings` row never settles it. **Residual:** a not_meetings row that the runner
  writes for a page's non-meeting text can hide a real meeting on that date (the date-not-meeting limit).
- **Fix round 2: a heading cited only by `not_meetings` rows counts at its last appearance.** When that text repeats
  lower on the page, the runner cites the heading together with its first date (LOCAL.md).
- **Fix round 1: a heading is anchored where it appears nearest above the `printed` text of the rows citing it**
  (a heading cited only by `not_meetings` rows, at its last appearance), so a bar of year tabs does not misplace the
  sections. A row's `printed` must still sit under its own heading.
- **The namesake error** says an own-name alias is right only when the record never prints the other member bare.
- **Accepted limit:** a hidden text that shares its file with nothing is not tied to its item by code; the second
  reader is the check. The owner has been told.
- **Accepted limit:** the page check compares dates, not meetings: two bodies meeting on one day read as one date,
  so a non-meeting listed under `not_meetings` hides a meeting on the same day.

### Fix wave 6 (2026-11-25)

*Author's amendments — owner to confirm.* Each line changes this spec or an amendment above.

- **The seeded hand-read meeting holds a vote** (G5b): it is the first date, in the seeded shuffle of every date other
  than the most-No one, that holds an `ACTION_ITEM_NAMED` or `ACTION_ITEM_TALLY` item; with none, the first date of the
  shuffle, and the draw prints `FALLBACK`. A draw whose pick already held a vote does not move. The prereg literal is
  unchanged; "nothing was read" stays as the backstop.
- **G6 accepts a second reason:** an on-topic lead with `own item not confirmed: <reason>` (text read, agenda not
  found) is resolved, stays a lead and feeds nothing. An on-topic `OTHER` item was already able to be a record (no
  `own_item`, no members); LOCAL.md and the brief now say so.

### Fix wave 7 (2026-11-25)

*Owner decision (Chris Andrews, 2026-11-25).*

- **Pass 2 reads 60 on-topic records**, drawn by seed on their own from every on-topic record of the full and deep files (worked cases excluded; all when fewer; prereg quota `pass2_records: 60`, draw.json `pass2_records`), because at about 28 rows each disagreement moved the figure 3.6 points and Bloomington failed at 25 of 28 while agreeing on 86 of 90 over three runs; the 90% marks stay, and an old-shape prereg or draw is refused by name.
- **The blindness check's write proof also accepts one Bash command naming both this pass's exact worklist path and its exact output path** under the city folder (a script run as `python3 -I <script> <worklist> <output>`), because Bloomington's run-7 pass-1 reader wrote that way and was wrongly called another session's; a command naming only one of them is still no write, and the forbidden-file scan is unchanged. *(Author's fix on the coordinator's instruction — owner to confirm.)*
