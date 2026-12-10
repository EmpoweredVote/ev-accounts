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

### Furthest act
- **Ruling:** a record that states the acts of two neighbouring rungs sits on the rung of its furthest act. Each
  lower act must still be stated; nothing is inferred from silence. Acts from both sides of the middle in one
  record → BLANK `adjacent-chairs`.
- **Date and source:** 2026-10-15, Chris Andrews, library books Q2
  (`.planning/research/s3-pilot-library-stage3/results.md`); confirmed for equity programs Q5, 2026-10-19
  (`.planning/research/s3-pilot-equity-programs/stage2/drafts.md` §7).
- **Scope:** every topic. Write it as an annex line for each new ladder.

### Furthest act — an escape open to everyone
- **Ruling:** the furthest-act rule applies only among acts that bind. When a record also states an escape that
  lets **any** person avoid the requirement (for any reason, or for a reasonable impediment), the record sits on the
  escape's rung, even when it also states a stricter act such as a cure. An escape limited to named exemptions does
  not count as an escape: the stricter act decides. Worked example: `voting-rights` D3 (a sworn-statement path open
  to any voter keeps a photo-ID law at rung 3, even with a cure).
- **Date and source:** 2026-10-22, Chris Andrews, season-topic-prep fixes (finding #50,
  `.planning/research/s3-prep-voting-rights/skill-test-notes.md`); generalises D3 (2026-10-21).
- **Scope:** every topic. Written into the codebook (header line "Clarified 2026-10-22" and V4.2 "An escape open
  to everyone", still 0.6).

### Small-body rule
- **Ruling:** on a body of 10 or fewer voting members the tally does not decide `near-unanimous`. Such a vote can
  carry a chair only if it was its own action item (not a consent agenda or an en bloc vote) and the provision the
  chair rests on is the body's own choice (not a duty a higher law imposes). Bodies of 11 or more keep the 10%-No
  rule.
- **Date and source:** 2026-10-15, codebook 0.6, V4.1 "Small bodies" (direction agreed by Chris Andrews; wording
  not yet ruled).
- **Scope:** every topic. 0.6 rows go to review until a small gold round on board votes covers them.
- **Local bodies (LR1, 2026-11-24; widened and confirmed 2026-12-06):** the same test now applies to every local
  body (city, town, county, township, school board and any other body below the state), whatever its size; the
  tally does not gate it and a unanimous vote counts. See "Local rulings", LR1.

### Single-subject test
- **Ruling:** a bill is `multi-subject` when any operative part would be evidence for a different compass topic of
  the season being coded. Judge it against the season's served topic list, and record that list's season and the
  codebook version with the verdict.
- **Date and source:** 2026-10-14, codebook 0.5, V4.1 "The single-subject test".
- **Scope:** every topic. Topic-scoped readings of this test are listed below; they are **not general**.

### Higher-law duty vs own choice
- **Ruling:** on a body of **10 or fewer voting members**, a vote that carries out a duty a higher law imposes shows
  compliance, so the provision it rests on is `direction-only` (gate `higher-law-duty`; codebook V4.1 "Small bodies",
  item 2). Bodies of 11 or more keep only the 10%-No rule; this gate does not apply to them. A body's choice made within a higher law is its own choice and can
  seat: a menu duty where the body picks the option (police U1), a duty that applies only once the body has chosen
  (police S1, Virginia SRO memorandum), a resolution citing an executive order or guidance letter that is not a
  statute (equity G4), and a city-chosen provision inside a state condition (homelessness, Oregon
  time-place-manner: the chair counts only where it rests on the city's own hours or places).
- **Date and source:** library books 2026-10-15 (`.planning/research/s3-pilot-library-stage3/results.md`); police
  U1 2026-10-16 and S1 2026-10-19 (`.planning/research/s3-pilot-school-police-stage3-supp/results.md`); equity G4
  2026-10-19 (`.planning/research/s3-census-education-equity-programs-supplement/stage0-supplement.md`);
  homelessness Stage 0a call 1, 2026-10-20 (`.planning/todos/2026-10-20-s3-pilot-homelessness-plan.md`).
  All Chris Andrews.
- **Scope:** every topic. Each topic's annex lists, per state, the standing duties boards carry out.
- **Local bodies (LR1, 2026-11-24; widened and confirmed 2026-12-06):** this gate applies to a local body of any
  size, not only to bodies of 10 or fewer. See "Local rulings", LR1.

### Gating
- **Ruling:** on a body of **10 or fewer voting members**, a vote taken on a consent agenda or en bloc, or not on
  the body's own motion, never seats (gate `consent`), and neither does a provision that carries out a higher-law
  duty (gate `higher-law-duty`). On a body of **11 or more**, only the 10%-No rule applies: a vote with under 10%
  No never seats (gate `near-unanimous`); consent, en bloc and higher-law duty are not gates there (codebook V4.1,
  which wins over this file). Pooled T1 is judged on **ungated rows**: rows no ladder can ever seat (consent
  agenda on a small body, near-unanimous large chamber, off-version sponsor) leave the denominator, as No votes did
  on 2026-10-08. All-rows figures are still reported.
- **Date and source:** Q6, 2026-10-19, Chris Andrews (`.planning/research/s3-pilot-school-police-stage3-supp/results.md`,
  "Rulings, 2026-10-19"); T1 over affirmative records, 2026-10-08
  (`docs/superpowers/specs/2026-10-07-season3-ladder-evaluation.md`).
- **Scope:** every Season 3 topic.
- **Local bodies (LR1, 2026-11-24; widened and confirmed 2026-12-06):** a local body of any size is gated as a body
  of 10 or fewer: a vote taken on a consent agenda or en bloc, or not on the body's own motion, never seats (gate
  `consent`), nor does a provision that carries out a higher-law duty (gate `higher-law-duty`); the 10%-No rule
  does not apply. See "Local rulings", LR1.

### A blank spoke is correct; pause and keep votes
- **Ruling:** a blank spoke is a correct result, not a failure to fix. A vote to pause, keep or restore something,
  when no rung states keeping or restoring, shows a side only: BLANK `direction-only`. Ruling out another rung is
  not evidence for this one (codebook V4.2).
- **Date and source:** CLAUDE.md "Compass chairs are five distinct stances"; equity programs Stage 3, 2026-10-19
  (`.planning/research/s3-pilot-equity-programs/stage3/results.md`, Virginia Beach pause motions).
- **Scope:** every topic.

### A fallback does not erase a stated requirement
- **Ruling:** a fallback printed beside a stated requirement (a records match, an attestation route, an affidavit)
  does not move the record off the requirement's rung, unless the rung itself turns on that fallback (as
  `voting-rights` rungs 3 and 4 do, reading D3).
- **Date and source:** D6, 2026-10-21, Chris Andrews (`.planning/research/s3-prep-voting-rights/stage3/disputes-C.md`; `.planning/research/s3-prep-voting-rights/stage4/README.md`);
  ruled for every topic, against the recommendation to keep it topic-scoped.
- **Scope:** every topic.

### Off-question records
- **Ruling:** `record_kind` describes the person's record **on this ladder's question**. A Yea vote (or any record)
  on a question the ladder no longer asks is `record_kind` = `none`: it stays out of the affirmative-record (T1)
  denominator, and its blank is classed `off-question`.
- **Date and source:** 2026-10-22, Chris Andrews, season-topic-prep fixes (finding #7,
  `.planning/research/s3-prep-voting-rights/skill-test-notes.md`).
- **Scope:** every topic.

### Own words that back your own jurisdiction's current law
- **Ruling:** own words that back the person's own jurisdiction's current law on the topic place them on the rung of
  the furthest act that law states, read from the law in force at the statement's date. Describing the law, or citing
  it only to oppose a new bill, does not count. Where the law in force states no rung act, or states acts from both
  sides of the middle, the record stays `direction-only` / `adjacent-chairs`.
- **Date and source:** Stage 2 Q2, 2026-10-29, Chris Andrews (`.planning/research/s3-prep-gun-policy/stage2/drafts.md`
  §7); the same reading as voting-rights W3-R8 (Stage 5).
- **Scope:** every topic.

### Exposure
- **Ruling:** an instrument the live ladder or its annex names is exposed. Its items stay in the test set and are
  scored apart from T1 and T3.
- **Date and source:** J1, 2026-10-20, Chris Andrews (`.planning/research/s3-prep-voting-rights/stage1/rulings.md`).
- **Scope:** every topic.

### Exposure — a gold-row person drawn into the test set
- **Ruling:** a person with a gold row on the topic (`inform.stance_gold_labels`) who is drawn into the Stage 1 set
  stays in it with status `exposed`, and their items are scored apart from T1 and T3, as an exposed instrument's
  are. The draw pools are never filtered for exposure before the draw; exposure is marked after it.
- **Date and source:** J2, 2026-12-04, Chris Andrews (`.planning/research/s3-prep-abortion/stage1/rulings.md`).
- **Scope:** every Stage 1.

## Census and test-set rulings

### Census
- **Ruling:** companion bills (one bill per chamber, each with its own roll calls) count as two records. The
  identity check is mandatory and comes before any gate result: confirm each person on the official session list or
  minutes for the vote date, never by surname alone.
- **Date and source:** equity programs census supplement, 2026-10-19
  (`.planning/research/s3-census-education-equity-programs-supplement/stage0-supplement.md`, "State identity check").
- **Scope:** every census.

### Census — what one record is
- **Ruling:** one record per instrument per chamber: its final vote (final passage, concurrence or conference
  report; where a veto was overridden, the override vote; where a veto override failed, the chamber's last passage or
  concurrence vote). A recorded floor-amendment vote that is itself a provision
  of the topic is its own record. Procedural votes and earlier readings do not count.
- **Date and source:** 2026-10-22, Chris Andrews, season-topic-prep fixes (finding #26, a law with nine roll calls;
  `.planning/research/s3-prep-voting-rights/skill-test-notes.md`).
  Failed override: J6, 2026-10-29, Chris Andrews (`.planning/research/s3-prep-gun-policy/stage1/rulings.md`; VA SB 2
  2024 Senate).
- **Scope:** every census.

### Census — votes come from data first
- **Ruling:** a census takes each roll call and its voters' ids from data we already hold (the LegiScan and Open
  States datasets on disk, the Stage 5 ID maps, the state and federal APIs) before any collector fetches a vote.
  Collectors read the operative text, and the official record for each roll call, which every ID link is
  cross-checked against (a positive-controlled check; the official tally wins where the two differ). Only a law
  with no roll call in the data goes by printed names and official member lists.
- **Date and source:** "Method — hybrid census", 2026-12-04, Chris Andrews
  (`.planning/research/s3-prep-abortion/stage0/census.md` § 1 and § Rulings).
- **Scope:** every census.

### Census — private funding of election offices
- **Ruling:** a ban on private funding of election offices is not campaign-finance evidence. It does not make a
  bill multi-subject while `campaign-finance` is served.
- **Date and source:** census Q1, 2026-10-20, Chris Andrews (`.planning/research/s3-prep-voting-rights/stage0/census.md`).
- **Scope:** every census.

### Census — a record needs its operative text
- **Ruling:** a record counts toward the census gate only once its operative text (or amendment text) has been
  read. A title or summary is a lead, not a record.
- **Date and source:** 2026-10-21, Chris Andrews, from the KY HB 574 HFA 3 correction
  (`.planning/research/s3-prep-voting-rights/stage0/census.md`; `.planning/research/s3-prep-voting-rights/stage4/README.md`).
- **Scope:** every census.

### Census — a law's own penalty is not a second subject
- **Ruling:** a penalty for breaking the bill's own rule is part of that rule and is not a second subject. A separate
  sentence change for another crime makes the bill multi-subject while `judicial-criminal-justice` is served.
- **Date and source:** census Q1, 2026-10-29, Chris Andrews (`.planning/research/s3-prep-gun-policy/stage0/census.md`).
- **Scope:** every census.

### Census — a tax break that serves only the bill's own subject is not a second subject
- **Ruling:** a tax preference limited to the bill's own on-topic object (a property-tax exemption for community
  solar, a sales-tax preference for clean-energy equipment, a property-tax floor for nuclear plants) is not `taxes`
  evidence. The `taxes` question asks how government balances total taxes against spending; a narrow preference that
  only serves another topic's object is that topic's funding mechanism. The bill stays single-subject. A general rate
  change, or a tax change for another subject, still makes it multi-subject while `taxes` is served.
- **Date and source:** census Q1, 2026-12-03, Chris Andrews (`.planning/research/s3-prep-climate-change/stage0/census.md`).
- **Scope:** every census.

### Census — a coverage mandate on every insurer is a second subject; a separate vote on one provision may count
- **Ruling:** a part that makes every insurer (or a public health plan) cover a service, such as contraception, is
  `healthcare` evidence and makes the bill multi-subject while `healthcare` is served. A separate recorded vote on
  one of the bill's on-topic provisions (an amendment vote) may still count as its own record, once its text is read.
- **Date and source:** census Q3, 2026-12-04, Chris Andrews (`.planning/research/s3-prep-abortion/stage0/census.md`;
  SC S.474 §5, §11).
- **Scope:** every census.

### Census — burning or moving fossil fuel is not producing it
- **Ruling:** a part on fossil-fuel power plants or gas utilities (coal-plant retirement or operating limits, a bar on
  new fossil generating plants, gas pipeline siting, gas-utility planning) is not `fossil-fuels` evidence: that
  question is about production (drilling, leasing, output). It does not make a bill multi-subject while
  `fossil-fuels` is served. A production part (leasing, drilling permits, output) still does.
- **Date and source:** census Q2, 2026-12-03, Chris Andrews (`.planning/research/s3-prep-climate-change/stage0/census.md`);
  rules the fossil-fuels annex line "Use, transport and export … are not production → `adjacent`" at the same time.
- **Scope:** every census.

### Stage 1 sampling
- **Ruling:** one coder row per board member. Absent = no row; an abstention = a row. For state laws: the prime
  sponsors plus a seeded draw of 2 Yea and 2 Nay per chamber per law, from identity-checked rows on each chamber's
  final-passage roll call; the seed and the draw script are hashed before the draw runs. Records only (own words go
  in a separate set). Overlap with another topic's test set is allowed and flagged, checked by politician id.
- **Date and source:** equity programs Stage 1, D1–D7, 2026-10-19, Chris Andrews
  (`.planning/research/s3-pilot-equity-programs/stage1/FROZEN.md`).
- **Scope:** every Stage 1.

### Stage 1 sampling — extensions
- **Ruling:** federal acts are sampled like state laws. A recorded floor-amendment vote that is itself a provision
  of the topic is its own record (2 Yea + 2 Nay). Where a veto was overridden, the override vote is the enacting
  roll call. Existing Season rows the census reaches with a counted Yea form a whole second stratum (Nay-only rows
  are left out). Where no single prime sponsor is printed, the first-named author is the sponsor item, and there is
  none when the page is ambiguous (co-authors stay in the store). A sponsor now at a different level gets no item
  for that record. Roll calls on bills that died after one chamber or were vetoed stay in.
- **Date and source:** voting-rights Stage 1, J2–J5, J7, J9, J10, 2026-10-20/21, Chris Andrews
  (`.planning/research/s3-prep-voting-rights/stage1/rulings.md`).
- **Scope:** every Stage 1.

### Stage 1 sampling — draw pools hold roster people only
- **Ruling:** a Stage 1 draw pool holds only voters on the roster the census matched against. A voter the census
  linked by ID who is not on that roster (now in another office, out of office, or an id missing from
  `essentials.politicians`) cannot be drawn, and stays counted in the census.
- **Date and source:** J1, 2026-12-04, Chris Andrews (`.planning/research/s3-prep-abortion/stage1/rulings.md`;
  15 such voters on the abortion census).
- **Scope:** every Stage 1.

## Process rulings

### Stage 5 runs only as slim sessions
- **Ruling:** every Stage 5 run (Sessions A and B, federal, re-code rounds, finishes) runs as `leg.py` slim sessions;
  a desktop-app session never runs `run_setup.py`, `run_state.py` or `run_recipe.py`. The desk runs in a terminal,
  started from the lines `desk.py slim` prints, with the size guard (`research-cost/context_cap_hook.py`: warn at
  150,000 tokens, end the turn at 200,000) wired by `--settings` on that line only, never `.claude/settings.json`.
  The app stays the place for tool fixes and reviews. Replaces "may run as slim sessions" (runner, 2026-11-13); takes
  effect once the two pilot faults are fixed (a leg's own state branch; `close_state.py` reading `leg-A.json`).
- **Date and source:** 2026-12-03, Chris Andrews, on
  `docs/superpowers/specs/2026-12-03-stage5-token-cost-design.md` §9 (a desktop step cost about three slim steps).
- **Scope:** Stage 5, every topic.

### Revisions are applied without expert review
- **Ruling:** T4 (blind operator labels) is replaced by the adversarial check. Revisions are applied once every
  dispute is ruled; every seated row that rests on a bill or ordinance is queued for future expert review in
  `stage3/expert-queue.json`, and the revision's rationale says so. Old T4 items on the Blind Gold Desk (`t4lib`,
  `t4pol`, `t4eq`) are retired from the gate and stay available as optional expert-queue items.
- **Date and source:** 2026-10-20, Chris Andrews (`docs/superpowers/specs/2026-10-20-season-topic-prep-skill-design.md`
  §5.6, §10); library books (CA_0310) and equity programs (CA_0314) were applied with T4 open.
- **Scope:** every topic from Season 3 on.

### Validators get the default readings
- **Ruling:** blind validators at Stage 3 code from the codebook, the ladder, its annex lines, the frozen texts **and
  the pre-registered default readings**. The readings were fixed before any label, so giving them is not leakage.
- **Date and source:** 2026-10-22, Chris Andrews, season-topic-prep fixes (finding #44: all four voting-rights
  validation misses came from leaving one reading out; `.planning/research/s3-prep-voting-rights/skill-test-notes.md`).
- **Scope:** every topic.

### A third draft after Stage 3
- **Ruling:** a third draft may be written after Stage 3 from the Stage 3 lesson by kind, and tested on the same
  frozen set. It is flagged as not fully blind.
- **Date and source:** C1, 2026-10-21, Chris Andrews (`.planning/research/s3-prep-voting-rights/stage2/c-lesson.md`, `.planning/research/s3-prep-voting-rights/stage2/drafts-c.md`).
- **Scope:** every topic.

### Stage 3: the voter-placement test (T7)
- **Ruling:** Stage 3 adds a voter-placement test for every topic. Separate agents play ordinary voters: each reads only
  one ladder's question, guidance and rungs, plus a list of first-person views in a seeded order, and picks the rung
  that view would choose, or none. The views and their target rungs (or "none fits") are pre-registered with the other
  Stage 3 rules. The score is the share of placements on target, reported beside T1–T6 for the control and every
  draft. It measures what the record tests cannot: whether a voter can find their own view.
- **Date and source:** 2026-10-26, Chris Andrews (`voting-rights`, `.planning/research/s3-prep-voting-rights/stage3-fg/`:
  three voters per ladder, ten views; revision 4 placed 19/30, Draft F 25/30).
- **Scope:** every topic, from 2026-10-26.

### Stage 4: a draft that replaces an approved, unpublished revision
- **Ruling:** when the winning draft replaces a revision that was approved but never published (for example, pinned in
  a draft season that has not opened), the new revision is measured from the current published revision (its change
  class, version and rung map), and the approved one is rejected in the same migration. Draft-season rows that cite
  the approved revision are carried to the new one in that migration when Stage 3 shows none moves, or withdrawn,
  by the runner's ruling.
- **Date and source:** 2026-10-26, Chris Andrews (`voting-rights` revision 5, CA_0334, replacing revision 4).
- **Scope:** every topic.

## Stage 5 rulings

### A sponsorship of a near-unanimous bill is gated like the vote
- **Ruling:** a sponsorship of a bill whose every counted final floor vote is near-unanimous (codebook V4.1) is gated
  like the vote: it cannot seat anyone. A sponsorship of a bill with no floor vote on file is not gated. A gated act
  (vote or sponsorship) never makes a record two-sided.
- **Date and source:** 2026-11-03, Chris Andrews, gun-policy Stage 5 Session C
  (`.planning/research/s3-prep-gun-policy/stage5/README.md`, SESSION C). First cases: VA HB 101 (2026, 99-0),
  IN HB 1651 (2019, 93-1).
- **Scope:** every topic.

### Local records support own words, never seat alone
- **Ruling:** a local ordinance or resolution that shows which way a local official leans may serve as supporting
  evidence beside that person's own words on the topic. It never seats anyone alone. A local law that only decides
  which level may set a rule stays `adjacent` (codebook V2).
- **Date and source:** 2026-10-22, Chris Andrews, Stage 5 ruling 1
  (`docs/superpowers/specs/2026-10-22-season-topic-prep-stage5-code-everyone-design.md` §5).
- **Scope:** every topic with local officials in scope.
- **Narrowed by LR1 (2026-11-24):** this ruling now applies only where the city holds **no lever** on the topic
  (`compass_topic_roles.evidence_basis = own-words`). Where the city holds a lever, a `policy` record that passes LR1
  and LR4 can seat, subject to every existing gate (single-subject, higher-law duty, operative text read, adversarial
  check). See "Local rulings", LR1.

### Shown quotes need no human hold
- **Ruling:** a person's own words shown to voters as "own words, not on the scale" go live without human review,
  once the AI quote check confirms the passage is on its source page word for word, is the person's own words
  (codebook V1), and is on the topic. A failed check keeps it off the page.
- **Date and source:** 2026-10-22, Chris Andrews, Stage 5 ruling 2a (design §9).
- **Scope:** every topic.

### Own-words seats: the hold ends after a blind check
- **Ruling:** a seat placed on own words alone keeps the `statement-evidence` human hold until a blind gold sample
  of own-words seats on that topic agrees with the coder at the Stage 3 validation bar (≥ 95%). When it passes, the
  hold is retired for that topic, and CLAUDE.md's "separate reliability stratum" rule is updated in the same PR.
- **Date and source:** 2026-10-22, Chris Andrews, Stage 5 ruling 2b (design §9).
- **Scope:** every topic, decided per topic.
- **Retired for `voting-rights`** (2026-10-31, Chris Andrews: "Run 4 confirmation"): blind check run 4 agreed on
  35 of 35 own-words seats; the pass mark (34 of 35) was set before the draw, with the setup unchanged from run 3.
  Runs 2 (69%) and 3 (89.5%) failed; their misses led to setup fixes (bill texts named only in words, rulings given
  without names) and ruling W3-R24, so run 4 confirms repeatability on the same seats rather than testing new ones.
  Record: the local planning folder `s3-prep-voting-rights/stage5/blind-check/` (runs 2 to 4).
- **Retired for `gun-policy`** (2026-11-04, Chris Andrews: "Approve"): blind check run 1 agreed on 24 of 24
  own-words seats (every one in the codes: 20 written and pending review, 4 held or moved); the pass mark (23 of 24)
  was set before the draw. Six blind Opus coders used the Stage 5 coder brief (revision 5) with their output sent
  elsewhere. Two blind codes reached the same rung on a joint basis (a vote as support); agreement counts the rung.
  Record: the local planning folder `s3-prep-gun-policy/stage5/blind-check/`. Other topics keep the hold.

### A vote on the record carries a joint seat
- **Ruling:** a seat that rests on the person's own words together with a legislative record (a vote, sponsorship
  or other act on an instrument, not a local record) is record evidence. It goes through the record gate and does
  not take the `statement-evidence` hold. Only a seat on own words alone, or own words with a local record, keeps
  the hold until the topic's blind check passes.
- **Date and source:** 2026-10-23, Chris Andrews, Stage 5 Phase B review (`backend/scripts/lib/stage5Write.ts`
  `planBatch`: `evidence_type = record` when any cited finding is a non-local record).
- **Scope:** every topic.

### The Stage 5 early-check bar
- **Ruling:** the early check stops the run and asks whether to fix the rungs when "doesn't fit" is more than 1 in 5
  of the people with any on-topic evidence, **or** any single theme from the theme pass holds more than 1 in 10 of
  them. Doesn't-fit cases whose only record is a No vote (`nay-only`) or a gated vote (`gate`) are counted and
  reported apart, and left out of both sides of both bars: no rung change can seat them.
- **Date and source:** 2026-10-22, Chris Andrews, Stage 5 ruling 3 (design §6); the No-vote and gated cases ruled
  apart the same day, after the `voting-rights` pilot (`.planning/research/s3-prep-voting-rights/stage5/`).
- **Scope:** every topic.

### The early check may run on a seeded sample
- **Ruling:** when a unit is large, the early check may run on a seeded random sample of it (the seed and the draw
  recorded before the draw). The rest of the unit is researched after the check passes; nothing found is wasted.
- **Date and source:** 2026-10-22, Chris Andrews, `voting-rights` run: 300 of 1,452 federal people, plus every
  state legislator in IN, NC and MA.
- **Scope:** every topic.

### A Candidate Connection survey answer is the candidate's own words
- **Ruling:** a candidate's own answer to Ballotpedia's Candidate Connection survey counts as their own words and
  may seat them, even when it is their only source. Every other Ballotpedia page (editorial bio, measure page)
  still cannot seat anyone alone. The source must link the survey section (`#Campaign_themes`) and the quoted
  words must sit inside that section (`backend/scripts/lib/candidate-connection.mjs`). The verifier cannot open
  Ballotpedia, so such a seat always goes to a person for review; the batch keeps a saved copy of the section
  (`survey-sections.json`) for the gate.
- **Date and source:** 2026-10-07, Chris Andrews (Season 2 pilot); confirmed 2026-10-29, Chris Andrews, voting-rights
  federal-held batch (Christy Peterson); confirmed again 2026-10-30, Chris Andrews, voting-rights W3-R17 ("Ballotpedia
  is fine when it is their own words on their candidate survey"; `.planning/research/s3-prep-voting-rights/stage5/wave3/rulings.md`).
- **Scope:** every topic.

### Ballotpedia is cited only for a Candidate Connection survey answer
- **Ruling:** the survey answer above is the only Ballotpedia page that may be cited, as its `#Campaign_themes`
  link. A bio, election, measure or Ballotpedia News page may lead the coder to a record, but never goes in a
  row's sources or evidence, on any row, blanks included. The stance gate refuses it (`ballotpedia-non-survey`).
- **Date and source:** 2026-11-02, Chris Andrews, after the voting-rights sweep found 10 blank rows citing a
  Ballotpedia bio whose stored snippet was the site header (ev-cto task `verifier-blocked-sources-official-feeds`).
- **Scope:** every topic.

### A small group's joint statement is each signer's own words
- **Ruling:** a statement put out jointly by a small, named group (for example a state's two senators, or two
  committee chairs) counts as each signer's own words (codebook V1). A statement from a whole party or caucus, or a
  letter signed by dozens of members, is a group statement: it is not any one signer's own words. When such a quote
  is shown blinded, "we" becomes "I" (and "our" becomes "my" where it means the signers).
- **Date and source:** 2026-10-29, Chris Andrews, voting-rights W3-R13 ("Joint statements are ok when it's a small
  group of individuals, but not when it's the entire party"; line drawn the same day: a caucus letter is "too
  large"). `.planning/research/s3-prep-voting-rights/stage5/wave3/rulings.md`.
- **Scope:** every topic.

### A "would have voted" statement is off topic
- **Ruling:** a statement that only says how the person would have voted on a bill ("I was absent … I would have
  voted no."), and names nothing the question asks about, fails the quote check's `on_topic` test. This holds even
  when the bill has parts on the question: the words do not say which part the person meant.
- **Date and source:** 2026-10-29, Chris Andrews, voting-rights W3-R14 ("Yes, fail them"; TX House Journal
  statements on SB 1, 2021). `.planning/research/s3-prep-voting-rights/stage5/wave3/rulings.md`.
- **Scope:** every topic (ruled on voting-rights; proposed here as general, 2026-10-30).

### A party word in a source address is fine
- **Ruling:** a source's web address may carry a party word (a caucus site, for example). Only what a reader is shown
  as text, shown quotes and evidence snippets, must be free of party labels ("Party labels never reach a reader"
  below). The source link is where a reader sees the full words. This replaces the practice of leaving such sources
  off.
- **Date and source:** 2026-10-30, Chris Andrews, voting-rights W3-R15 (Ryan Clancy, WI;
  `.planning/research/s3-prep-voting-rights/stage5/write/wi-01-clancy/`).
- **Scope:** every topic.

### A loser's written research stays
- **Ruling:** once a person's Stage 5 research is written to the draft season, it stays even if they lose their race:
  their outcome rows, passages and review rows are never removed. Losing only takes a person out of the next round's
  search and coding ("After the results", STAGE5.md). The record is kept in case they run for another office later.
- **Date and source:** 2026-11-06, Chris Andrews, gun-policy North Carolina ("we aren't going to remove their rows,
  even if they lose"), on batch `nc-01-close`: four legislators in races not yet called (Britt, Reeder, Blust,
  Pickett) were written and approved before the results, on the runner's instruction
  (`.planning/research/s3-prep-gun-policy/stage5/write/nc-01-close/PREVIEW.md`).
- **Scope:** every topic.

### A refresh of an unchanged value is not sent back to review
- **Ruling:** when a re-code keeps a person's stance value but changes the reasoning, sources or evidence, the write
  batch refreshes that row (`refresh` in `verify-stance-research.ts`) without a new review row. The batch's own yes
  (PREVIEW.md, step 13) covers the new wording. The value is never written. The old reasoning, sources and evidence go
  to `<batch>/refresh-undo-<batch>.jsonl` before any write. A row that holds a written position summary
  (`summary_sha256` set, Stage 7b) and a pair with a pending review row are left alone.
- **Date and source:** 2026-12-01, Chris Andrews ("we should allow rewrites of evidence or summaries even if the
  stance itself did not change"; option A chosen over B, a `reasoning-refresh` review row), after the gun-policy
  re-code of 13 stale codes (`.planning/research/s3-prep-gun-policy/stage5/recode-stale-2026-12-01.md`). Built in
  PR #1698; first used on batch `mn-03-stale`.
- **Scope:** every topic.

### OnTheIssues and Wikipedia are never sources
- **Ruling:** OnTheIssues and Wikipedia are finding aids only: use them to find a primary source, then cite that.
  Neither is cited as stance evidence, and neither is listed as an "examined" old source on a blank row. An answer
  from an earlier season that rests only on them has no primary source behind it: a blank that replaces it is
  written as an outcome row with no source and no review row.
- **Date and source:** 2026-10-30, Chris Andrews, voting-rights W3-R16 ("we only use those to find primary sources,
  but it seems that ontheissues tends to not be correct a lot of the time"; Josh Stein, NC,
  `.planning/research/s3-prep-voting-rights/stage5/write/nc-01-stein/`). Codebook V3 already makes encyclopedia and
  aggregator pages `not-evidence`.
- **Scope:** every topic.

### Mapping a blank to a V6 reason
- **Ruling:** when `topic:stage5-write` lists a blank as "not in research.csv" (its detail fits no single codebook
  V6 reason), map it this way: a blank that is off the question, shows no side, or rests only on a gated record
  (an abstention, for example) → `no-evidence`; a blank whose evidence shows a side but not a rung →
  `direction-only`.
- **Date and source:** 2026-10-29, Chris Andrews, voting-rights state batches (header of
  `.planning/research/s3-prep-voting-rights/stage5/write/in-01/hand-rows.md`).
- **Scope:** every topic.

### Party labels never reach a reader; shown quotes bracket them out
- **Ruling:** Empowered Vote is anti-partisan: no reader should get a party as a shortcut for whom to agree with. A
  party label is a party's name or colour used for people or places ("Republicans", "the GOP", "Democratic
  lawmakers", "R-Idaho", "(D-GA)", "red states"); "democratic process" is not one.
  1. A quote shown to voters or to Stage 3 test voters (own-words passages, blinded quotes) replaces each party label
     with a bracketed neutral word ("[some lawmakers]", "Sen. Jim Risch […] wrote"), so the edit is visible and the
     person's point is kept.
  2. An evidence snippet (the verifier's verbatim page text) is never edited: the builder picks a stretch with no
     party label, and drops the snippet when the page has none near the person.
  3. The quote check fails a passage for a party only when the party is its point (a call to back or oppose a
     party); a passage that only mentions one passes once the label is bracketed out.
  The bracket words are a fixed list, so no slanted word can be slipped in; it grows only by ruling: "[…]", "[some
  lawmakers]", "[some officials]", "[some voters]", "[some states]", "[others]". No note explains the brackets: the
  source link under every shown quote is where a reader sees the full words.
- **Built (CA_0337, applied 2026-10-29; PR #1219):** `own_words_passages.shown_text` holds the bracketed text and the
  public profile serves it; `passage` keeps the exact words. The quote checker writes `shown_text`; the writer
  stores it only when `bracketEditProblem` (`backend/src/lib/partyLabels.ts`) finds nothing changed but labels into
  listed words, and the check's `shown_sha256` covers it. `accumulateEvidence` skips a snippet with a label. One
  detector (`namesParty`) serves quotes, notes and snippets, and adds party-state tags ("R-Idaho", "(D-GA)",
  "D-N.Y.") and "Smith (R)"; the stance gate reads those tags and colours too. Stage 3 blinded quotes have no code
  path: whoever builds them brackets labels by hand with the same list.
- **Date and source:** 2026-10-29, Chris Andrews, voting-rights federal-held batch
  (`.planning/research/s3-prep-voting-rights/stage5/write/federal-held/PREVIEW.md`). Replaces "Quotes that name a
  party are never shown" (2026-10-22), which failed every mention and never edited a quote. The same day, 7 draft-season
  snippets that tagged people with a party were deleted (backup in that folder, `party-snippets-backup.json`).
- **Scope:** every topic.

### Position summaries (three rulings, all topics)
- **Ruling 1, our own words with numbered citations:** everyone with saved evidence on a topic gets a short summary
  written in our own words, as part of the placement process: "everyone should get a summary as part of our placement
  process". Every sentence ends in numbered citations, and the tool builds the reference list from the findings' own
  URLs. A summary needs a passing check on its exact text (sha256) before it is written.
- **Ruling 2, no direction marker, no compass effect:** no label, badge or half-filled spoke shows a direction; the
  summary's words carry it: "We haven't built a way to show a direction and I don't think we want to right now."
  A person with no rung keeps an empty spoke, and a summary never counts in a voter's match.
- **Ruling 3, a second opinion until the runner retires it:** no blind check and no human review ("No time to do a
  blind check"). Instead every summary the Claude check passes is also checked by one GPT and one Gemini model
  through OpenCode, and any failed sentence holds the summary. The runner retires the second opinion: "Just until we
  feel confident with the level of quality and accuracy we're getting." The batch's agreement rate is how the runner
  judges that.
  - **Amended 2026-12-01:** the GPT and Gemini checks are replaced by a second Claude check. The runner: "do two
    claude checks instead". Every summary needs two independent Claude checks on its exact text, both passing; any
    failed sentence still holds it. The batch prints how often the two Claude checks agree.
- **Ruling 4, one sentence is enough:** a summary is one to five sentences (the lint floor was two). The runner said
  one piece of evidence is often enough, so a person with one supported finding gets a one-sentence summary rather
  than none.
- **Ruling 5, a summary of the person, not a list of bills:** after reading the first 20 samples the runner said each
  sentence "feels like a summary sentence of a single bill. And it should feel like a summary of the person's stance
  on that topic." So a summary opens, when the findings support one, with a line in **plain direction** (the
  runner's choice over naming the compass position, which would put rung wording back in): no marker, resting on
  every finding the summary cites. Acts follow grouped by what they do, each part with its own markers ("he voted to
  end the license requirement [1, 2] and to honor more licenses [3]"). Bill numbers stay out of the text and live in
  the references. A vote is described as a vote, never as a law, unless a finding shows the bill became law.
- **Date and source:** 2026-11-22, Chris Andrews
  (`docs/superpowers/specs/2026-11-22-position-summaries-and-local-officials-design.md` §2, §5, §6; ruling 5 in
  conversation after sample batch `sample-01`).
- **Scope:** every topic; gun-policy is first. The recipe is STAGE5.md section 7b.
- **Contrast:** the Stage 5 coder and its blind check are unchanged; a summary describes, it never seats.
- **Ruling 6, the opening line says which way they lean, or that the record is mixed:** after sample batch
  `sample-02` (19 of 36 passed; 4 of Claude's 9 fails were opening lines that overstated the record) the runner
  asked that a citizen could "understand quickly how that person would feel about gun policy based on the evidence
  that we have". So every summary of two or more sentences opens with that line (the lint now refuses one without
  it). It names a lean only when the findings that show a position point that way, never counting a gated vote; a
  record that runs both ways is called mixed, with both sides named. A summary does not explain why someone has no
  compass position ("I think that will probably get more confusing"). On bills: "voted for a bill to raise
  penalties" is right whether or not it became law, and needs no note that it did not; only "which raised penalties"
  claims a law. Each bill is described exactly as its finding's title and text show.
- **Date and source:** 2026-11-22, Chris Andrews, in conversation after `sample-02`.
- **Amended the same day after `sample-03`** (Claude passed 20 of 36; 8 of its fails came from two rules written
  too strictly): (a) a doesnt-fit person is not always mixed; whether a record is mixed depends on its findings, not
  the seat. (b) The opening line may sum up in general words ("if it's still accurate that he did vote to loosen
  limits on guns in both chambers, then we should keep that line"); a finding that shows no direction does not block
  it. (c) A bill is never described only by its subject ("We should never say relating to firearms without giving a
  little bit more detail"): say what it does from its text, or leave it out. The writer and checker now see each
  cited bill's stored text, capped, as the coder did. (d) Of a bill with several parts, name the parts about guns;
  the background check system (NICS) counts.
- **Ruling 7, a short bill description may leave things out, if what it says is true:** after `sample-04` (Claude
  passed 21 of 36), 4 fails were descriptions that were true but left out exceptions or other groups the bill also
  covers ("a background check before any firearm sale", when the bill exempts sales to buy-back programs). The runner
  chose "Yes, if still true". A description still fails when it says something the text does not, adds a condition,
  or narrows whom the bill covers in a way that changes its meaning ("government lists" for a bill that bars lists
  kept by anyone).
- **Date and source:** 2026-11-22, Chris Andrews, in conversation after `sample-04`.
- **Ruling 8, readings settled from two answer keys:** the checker gave different verdicts on the same text, so the
  runner was shown every disputed claim with its finding and bill text, twice: 21 claims from `sample-04` and 11 kinds
  of fail from a Nevada trial. Claude proposed a reading for each and the runner accepted them ("Labels are fine";
  "Readings are fine"). The ones that change how a rule is read:
  - **A gated vote beside a sponsorship.** "Co-sponsored and voted for a bill to …" is fine when the vote is gated and
    the sponsorship of the same bill is cited with it: the sponsorship shows the position. A gated vote cited alone is
    still never described by the bill's gun part.
  - **"Sponsored" and "voted" are claims.** "Co-sponsored and voted for bills to …" says both of every bill that
    follows; a bill with only one of the two findings makes it a fail. The lint now refuses the clear cases.
  - **A technical limit on the kind of gun may be left out.** "Semiautomatic rifles" for a bill on semiautomatic
    centerfire rifles, or a rifle described without its caliber limit, is a detail left out under Ruling 7. Who the
    bill covers, what it does, and when or where it applies must still match.
  - **A plain name is not a new fact.** "Concealed-carry permit" for "a permit" under the concealed firearm permit
    section is the everyday name of the same thing.
  - **A claim the evidence does not show is held, even when it is probably true.** The checker uses no outside
    knowledge. The evidence for what a bill does is its stored excerpt and the bill reading's subject lines
    (`subjects.json`), which writer and checker both see; where they differ, the excerpt decides.
  - **Still real errors:** a condition the bill does not have ("during an emergency" when the text adds "or at any
    other time"); a different act ("funding their own" for "accepting a grant"); a bill said to set standards it
    only requires others to meet; a qualifier dropped from a person's own words; an added word of size or degree
    ("large").
  - **Amended 2026-12-01 (voting rights, Utah answer key): a requirement stated bigger than the text is a real error.**
    "Requires ID numbers on mail ballot envelopes" for a bill that asks for "the last four digits" of an ID is a fail:
    how much a voter must give is part of what the bill does. Runner: "Yes, an error". Say "the last four digits of
    an ID number". Leaving out an alternative (a photocopy for a voter with no state ID) is still fine under Ruling 7.
  - **Amended 2026-12-01: what a bill does needs the bill text.** A bill described only from a finding's note, with no
    bill text stored, is a real error, even when the note is probably right. Runner: "No, needs bill text". Cite a
    bill whose text is stored, or say only how the person voted or what they said.
  - **Amended 2026-12-01 (gun policy, Oregon batch `or-01`): explaining a legal term the text does not define is a
    real error.** OR HB 2005 (2023) bans an "undetectable firearm"; "a bill to ban guns that metal detectors cannot
    find" adds a definition the stored text does not show. The checks split on it (10 disagreements and 3 fails of
    78), and 24 of 78 drafts used the phrase, because the writer template gave it as its example. Runner: "Error,
    rewrite 12". Say "undetectable guns". The writer template's example and rule now say so. This is not the
    plain-name reading: a plain name says the same thing in everyday words; an explanation adds what the thing is.
- **Date and source:** 2026-11-22, Chris Andrews, in conversation, on the answer keys in
  `.planning/research/s3-prep-gun-policy/stage5/summaries/consistency-test/key/` and `…/trial-nv/key.html`.
- **Ruling 9, a doesn't-fit summary gets its own blank rows:** the summary design assumed Stage 5 gives every
  `doesnt-fit` person a `value = 0` answer and a `politician_context` row. It does not: in Season 3 gun-policy, 72 of
  828 had them on 2026-12-01 (each made when a review row for a person with an older answer was approved); 756 had
  neither, so their checked summaries had nowhere to go. The summary write now creates both rows for such a person,
  with the summary and its `summary_sha256`, when the database records the same `doesnt-fit` outcome for the season
  and the person has no answer for the topic in any season. A person with an older answer still goes through the
  review queue, and a seated person with no row is still refused: a summary never creates a seat. Runner: "Yes, plan
  that fix".
- **Date and source:** 2026-12-01, Chris Andrews, in conversation after round 5 (`sample-04`), when 6 of its 29
  passed summaries were refused for having no context row.

### A vote to concur in the other chamber's passage is a vote on the bill
- **Ruling:** a floor vote "to Concur" counts as a vote on the bill only when the record says what it concurs in is
  the other chamber's passage to be engrossed (as amended or not). A concurrence in anything else (an indefinite
  postponement, a report, an amendment, a referral) stays a motion and gets no line. A record that does not say what
  came from the other chamber, or says it twice, is refused.
- **Date and source:** 2026-12-01, Chris Andrews, gun-policy Maine me-02-held (LD 652, House roll call 152 of
  2015-06-04, "Came from the Senate, PASSED TO BE ENGROSSED AS AMENDED"); the reader is `meConcurQuestion` in
  `backend/src/lib/stateRollCallEvidence.ts`.
- **Scope:** every topic; written for Maine's Legislative Record, the only reader that reads a concur so far.

## Local rulings

Rulings for city councils and mayors, used by Stage L ([LOCAL.md](LOCAL.md)) and by Stages 0–5 on a local topic.
LR1–LR6 were each asked and answered singly; LR7–LR9 were proposed in one message and accepted with the design
("Yes, write it"). The design records all nine:
`docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`, "Local rulings". LR10–LR16 came later
(2026-11-25 and 2026-11-26) and are recorded in the tagging codebook 1.1 to 1.7.

### LR1 — one vote rule for every local body
- **Ruling:** one vote rule for every local body, whatever its size: city, town and village councils, county
  boards and councils, school boards, township boards and any other elected body below the state. The codebook's
  "Small bodies" test applies to all of them: a named vote counts if it was the body's own action item (not
  consent, not en bloc) and the provision is the body's own choice (not a duty a higher law imposes). The tally
  does not gate it; a unanimous vote counts. It replaces the 10%-No rule for local bodies of 11 or more.
- **Date and source:** 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`
  ("Local rulings"), for city councils. Codebook V4.1 "Small bodies", as a clarification of 0.6 (Chris Andrews,
  2026-11-26).
- **Confirmed and widened 2026-12-06:** Chris Cantrell confirmed it (stance programme standard §4.12, where the
  10% rule lives: `2026-09-23-stance-program-design.md`), agreeing with Chris Andrews that local and county votes
  can be unanimous. Chris Andrews then ruled the scope: every local body below the state, of any size. The hold
  on local seats resting on a vote with under 10% No is lifted. The version stays 0.6: no gold row was ever
  rejected as `near-unanimous` at any level (read-only check, 2026-12-06), so no recorded result changes.
- **Scope:** every local body and its executive (mayor, county executive), on topics where that government holds a
  lever. State legislatures, Congress and statewide bodies keep "Small-body rule" and "Gating" above.
- **Narrows:** "Local records support own words, never seat alone" (Stage 5 rulings) now applies only where the city
  holds **no lever** on the topic (`compass_topic_roles.evidence_basis = own-words`). Where the city holds a lever, a
  `policy` record that passes LR1 and LR4 can seat, subject to every existing gate (single-subject, higher-law duty,
  operative text read, adversarial check).

### LR2 — `item_kind` decides how a vote counts, not whether
- **Ruling:** `item_kind` decides how a vote counts, not whether. `policy`: one vote is a record. `project`: counts
  only inside a pattern (LR3). `step`: never counts (as §4.13, a study directive is not a chair). `statement`: see
  LR5. `item_kind` is set from the full text, never from a title.
- **Date and source:** 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`.
- **Scope:** city councils and mayors, on topics where the city holds a lever.

### LR3 — a pattern shows a side only
- **Ruling:** a pattern is a record type that shows a side only. It is one member's Yes/No votes across `project`
  items on one topic. It needs **at least 5** votes the member cast (absences do not count toward the 5), and it
  always prints its count ("14 of 15 Yes"). It never picks a rung alone. It can seat only together with evidence
  that names the rung: the member's own words or a `policy` record. Every vote in a pattern must itself pass LR1 and
  LR4 and be a confirmed (not worked-out) vote. The 5 was set before looking at how many members it leaves in.
- **Date and source:** 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`.
- **Scope:** city councils and mayors, on topics where the city holds a lever.

### LR4 — consent and en bloc votes never count
- **Ruling:** a consent-agenda or en bloc vote never counts, even with a recorded roll call. An item pulled off the
  consent agenda and voted on separately counts. A consent item stays in the inventory as a lead.
- **Date and source:** 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`.
- **Scope:** city councils and mayors, on topics where the city holds a lever.

### LR5 — a statement resolution is own words for its sponsors only
- **Ruling:** a statement resolution is own words for its sponsors and co-sponsors only. For a member who only
  voted, the Yes or No shows a side and may support other evidence. A sponsor's seat on it is an own-words seat and
  keeps the `statement-evidence` hold until the topic's blind check passes.
- **Date and source:** 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`.
- **Scope:** city councils and mayors, on topics where the city holds a lever.

### LR6 — the annual budget adoption is tagged `none`
- **Ruling:** the vote to adopt the annual budget is tagged `none`, subject worded "annual budget adoption" in every
  city. Counted under their own topic when voted separately: a budget amendment with its own vote, a standalone
  spending ordinance, and the tax-rate or levy ordinance (`taxes`). A member's own words explaining a budget vote
  stay usable as own words on that topic.
- **Clarified 2026-11-25 (Chris Andrews, LR12):** LR6 covers every annual budget the council adopts or reviews as a
  whole, an agency's (a utility's, a transit corporation's) as well as the city's. A separate vote on one funding
  choice counts, tagged by what it funds.
- **Date and source:** 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`.
- **Scope:** city councils and mayors, on topics where the city holds a lever.

### LR7 — a No vote shows a side only
- **Ruling:** a No vote shows a side only. This is the standing rule (`nay-only`), restated for local.
- **Date and source:** 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`;
  proposed with LR8 and LR9 in one message and accepted with the design ("Yes, write it").
- **Scope:** city councils and mayors, on topics where the city holds a lever.

### LR8 — a mayor's record
- **Ruling:** a mayor's record is a signature, a veto, a proposed ordinance or budget, or an executive order. A
  signature on an ordinance the council passed unanimously shows a side only.
- **Date and source:** 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`;
  proposed with LR7 and LR9 in one message and accepted with the design ("Yes, write it").
- **Scope:** city councils and mayors, on topics where the city holds a lever.

### LR9 — a plan commission vote is a lead
- **Ruling:** a council member's vote on the plan commission is a lead, not a record. Their council vote on the same
  item is the record.
- **Date and source:** 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`;
  proposed with LR7 and LR8 in one message and accepted with the design ("Yes, write it").
- **Scope:** city councils and mayors, on topics where the city holds a lever.

### LR10 — procedural votes, motion entries and unread amendments
- **Ruling:** three tagging rules. (1) A procedural vote (a motion to introduce, read by title, refer, send to second
  reading, postpone, continue or table) takes its item's topic, passed or failed, with `item_kind` `step`, so it
  never counts (LR2); an item on no topic gives `none`. (2) Every motion with a recorded roll call or a printed tally
  is its own inventory entry, procedural ones included; a voice vote with no tally and no named votes stays in the
  notes of its item. (3) An amendment or condition whose own text was not read takes its parent's topic as a lead,
  with `text not read: <reason>`, never `none`; once read, it is tagged from its own text.
- **Date and source:** 2026-11-25, Chris Andrews, after Bloomington's run 1 failed G5(b) and G7 on this gap. Recorded
  in the tagging codebook 1.1 (`docs/codebook/local-inventory-tagging.md`, sections 3–5, cases 6.9 and 6.10).
- **Scope:** city councils and mayors; the Stage L inventory and its second readers.

### LR11 — five topic-edge rulings
- **Ruling:** five tagging rules. (1) An annexation ordinance, or an annexation's fiscal-plan resolution, is on
  `growth-and-development`; the fiscal plan is a `step`. (2) Creating, merging, restructuring or renaming a board or
  commission is `none`, unless the instrument itself changes a rule the topic asks about. (3) An amendment or
  condition to an on-topic item keeps the parent's topic, read or unread, unless its own text only corrects a name,
  a title or a number; a condition on one rezoning is part of that decision. (4) A meeting motion that names one item
  (suspend the rules, allow a presentation, limit or extend debate, call the question, discuss, move it on the
  agenda) takes that item's topic as a `step`; a motion about the meeting as a whole is `none`. (5) Tag by what the
  text changes, not its title ("corrections" that change a housing rule are `residential-zoning`), and rules on who
  may receive a city-controlled business permit or incentive are `economic-development`.
- **Date and source:** 2026-11-25, Chris Andrews, after Bloomington's run 2 under codebook 1.1 failed G7 and G8.
  Recorded in the tagging codebook 1.2 (`docs/codebook/local-inventory-tagging.md`, section 3, cases 6.11–6.16).
- **Scope:** city councils and mayors; the Stage L inventory and its second readers.

### LR12 — five more topic-edge rulings
- **Ruling:** five tagging rules. (1) An agency's whole annual budget (a utility's, a transit corporation's) is
  `none`, like the city's (LR6): what a council chooses to fund is a lever, but a whole budget is too broad to say
  which choice a member backed; a separate vote on one funding choice counts, tagged by what it funds. (2) Creating,
  enlarging or removing a conservation or historic district over a residential area is `residential-zoning`.
  (3) Removing or correcting parcels in an economic development or tax-increment area, with no change to what it
  funds or supports, is `none`, with no size test; creating or enlarging one, approving its plan or pledging its
  revenue is `economic-development`. (4) A zoning-code change with an affordability mechanism (incentives, bonuses
  for affordable units, payment in lieu) is `housing`, not `residential-zoning`. (5) A statement for or against a
  project because of its environmental effect is `local-environment`.
- **Date and source:** 2026-11-25, Chris Andrews, after Bloomington's run 3 under codebook 1.2 failed G8 same-topic
  (23 of 27). Recorded in the tagging codebook 1.3 (`docs/codebook/local-inventory-tagging.md`, sections 3 and 5,
  cases 6.17–6.21).
- **Scope:** city councils and mayors; the Stage L inventory and its second readers.

### LR13 — relief procedures, conditions on another topic, and the affordability tie-break
- **Ruling:** three tagging rules. (1) A zoning-code change that only alters how relief or an approval is granted
  (what staff may approve by minor modification, who hears a variance, notice or filing steps) is `none`, adjacent
  `residential-zoning`: it changes procedure, not what may be built. (2) A condition whose own text acts on another
  topic takes that topic, not the parent's (the existing rule, now with a worked case). (3) `housing` needs a
  mechanism that makes or keeps units affordable (an incentive or bonus tied to affordable units, a subsidy, a
  payment in lieu, an affordability requirement); a text that only permits a kind of building or use is
  `residential-zoning`.
- **Date and source:** 2026-11-25, Chris Andrews, after Bloomington's run 6 under codebook 1.3 failed G8 same-topic
  (25 of 28). Recorded in the tagging codebook 1.4 (`docs/codebook/local-inventory-tagging.md`, section 3, cases
  6.22–6.24).
- **Scope:** city councils and mayors; the Stage L inventory and its second readers.

### LR14 — a trade licence is a business-permit rule (for now)
- **Ruling:** a licence the city requires of one trade (the Bloomington towing-licence ordinance) is tagged
  `economic-development`, under the business-permit rule. Ruled "for now": the rule is broad and may be narrowed when
  `economic-development` is vetted.
- **Date and source:** 2026-11-26, Chris Andrews. Two hidden-sample readers had put the ordinance on
  `economic-development`; the first reader and one second reader had said `none`. Recorded in the tagging codebook
  1.5 (`docs/codebook/local-inventory-tagging.md`, section 3, case 6.25).
- **Scope:** city councils; the Stage L inventory. Bloomington was trusted under 1.4 with the towing family tagged
  `none`; its file takes this ruling at its next run, before `economic-development` is vetted there.

### LR15 — a rezoning out of residential zoning is on `residential-zoning`
- **Ruling:** a rezoning of one site is tagged `residential-zoning` when either its current or its proposed zoning
  is residential. Taking land out of residential zoning counts, like adding housing. A rezoning between two
  non-residential districts is `none`.
- **Date and source:** 2026-11-26, Chris Andrews ("yes, as recommended"). Charlotte's practice reading, run before
  pre-registering: the first reader had tagged six such petitions `residential-zoning` and the practice reader `none`.
  Recorded in the tagging codebook 1.6 (`docs/codebook/local-inventory-tagging.md`, section 3, case 6.26).
- **Scope:** city councils; the Stage L inventory. The same message ruled two Charlotte run choices: the window ends
  2026-09-21, where the clerk's posted minutes end (eight later meetings are a top-up owed); and an agenda item with
  no motion and no vote (a briefing, a report) is tagged `none`.

### LR16 — adding a parcel to an existing lease is a routine property transaction
- **Ruling:** an amendment that adds a parcel to an existing lease of city land (Charlotte's stadium lease) is tagged
  `none`, as a routine property transaction, adjacent `economic-development`. A new lease, subsidy or incentive deal
  for a business stays `economic-development`.
- **Date and source:** 2026-11-26, Chris Andrews ("Yes, fix and run"). In Charlotte's first counted run the pass-2
  reader put two motions to defer the amendment on `economic-development`; the first reader and the hidden-text
  checker had said `none`. Recorded in the tagging codebook 1.7 (case 6.27).
- **Scope:** city councils; the Stage L inventory.

### LR17 — minutes that print only the tally can confirm a worked-out vote by closure
- **Ruling:** where the official minutes print who attended, the tally and the minority's names but not the Yes
  names, a worked-out Yes vote is confirmed when the members the minutes show present, minus those the tally line
  names as No or abstaining, equal the printed Ayes exactly. A member shown present but missing from the vote counts
  as absent only when an official record names them out of the room (the tally line, or the signed instrument's
  "out of the room"). The confirmation row says so (`basis: "attendance-closure"`, with the attendance lines and the
  tally), and `local:trust --check` refuses it unless the closure is exact.
- **Date and source:** 2026-12-06, Chris Andrews, housing Stage 0 census Q1
  (`.planning/research/s3-prep-housing/stage0/census.md`). Bloomington's minutes print votes this way, so none of
  its worked-out votes could be confirmed before.
- **Scope:** every local body; the census, the test set, patterns and seats.

### LR18 — adopting a HUD Consolidated Plan or Annual Action Plan is a higher-law duty
- **Ruling:** a council vote adopting the city's HUD Consolidated Plan or Annual Action Plan carries out a federal
  condition for the city's entitlement grants and works like a whole budget, so it is gated `higher-law-duty`
  (list it in `duties.json`). A separate vote on one use of those funds is judged on its own.
- **Date and source:** 2026-12-06, Chris Andrews, housing Stage 0 census Q2 (Charlotte FY2027 Annual Action Plan;
  `.planning/research/s3-prep-housing/stage0/census.md`).
- **Scope:** every local body and every topic.

## Topic-scoped readings

These change how a general rule reads for **one topic only**. They are not general. Do not apply them to another
topic; if a topic seems to need the same reading, ask for a ruling and point to the entry here.

### gun-policy — S4 licence rule, S5 main-subject reading
- **Reading:** S4 — a carry widening that keeps the permit does not conflict with a rung 3 act on who may have a gun or
  how guns are bought or made, or with a rung 3 ban on carrying in named places (polling places, ballot-counting
  places, the Capitol); the record sits at rung 3. It still conflicts with a type ban (rungs 1-2), and a permit repeal
  conflicts with every rung 1-3 act. S5 — a part that creates or changes a gun crime, or only changes a word or
  cross-reference in another law, does not make a firearms bill multi-subject (narrows census Q1 kind 2).
- **Date and source:** 2026-11-03, Chris Andrews, Stage 5 Session C (Season 3 annex S1-S8; CA_0356). **Narrowed
  2026-11-05**, Chris Andrews, Michigan Stage 5 ("Seat them at rung 3"): the 2026-11-03 text said a place ban still
  conflicts; it no longer does. 31 Michigan records moved to rung 3; no record already written for the federal list,
  VA, TX, PA, IN or MA had this shape (`.planning/research/s3-prep-gun-policy/stage5/README.md`, Michigan and
  "Place-ban re-check"). Which carry easings count as rung 4 acts here was narrowed 2026-11-12 (next entry but one,
  "what counts as a rung 4 act").
- **Scope:** the Season 3 revision 5 of `gun-policy` only. Not offered to other topics until a second topic shows the
  same shape (runner, 2026-11-03).

### gun-policy — carry for officers and for one named professional group is out of scope
- **Reading:** a bill that only widens where serving or retired law-enforcement officers may carry (US-HR-354-2024,
  US-HR-2243-2025, IN HB 1391-2020) is out of scope (`adjacent`). So is a bill that only lets **one named
  professional group** carry for its work: NC H 194 (2021, federal judges and US attorneys who hold a permit) and
  NC H 48 (2021, emergency medical staff serving with a police tactical team). **Teachers and other school staff
  carrying on school grounds** are the same case: a candidate's "Yes" to teacher carry, or the school-employee part
  of WI SB 256 (2023). **State officers, lawmakers and their staff carrying at the state capitol** are the same
  case too: IN SB 43 (2017) and the capitol part of IN HB 1084 (2024). A vote or sponsorship on any of these kinds
  neither seats nor blanks anyone and does not make a record two-sided; it is not a rung 4 act. Another part of
  the same bill is read on its own: SB 256's carry-licence fee waiver for teachers is a rung 4 act (annex S2).
- **Date and source:** police carry 2026-10-30, Chris Andrews, Stage 5 coding (`.planning/research/s3-prep-gun-policy/stage5/README.md`,
  "RULINGS (runner, 2026-10-30, during coding)"). Named professional group 2026-11-06, Chris Andrews, North Carolina
  Stage 5 ("No, like police carry"): H 194 alone had seated four people at rung 4 whose every other carry and permit
  vote was a No; under the ruling three became blanks (two nay-only, one wording), one stayed at rung 4 on another bill, and Ball's
  record stopped being two-sided (`write/nc-01/PREVIEW.md`). Teacher and school-staff carry 2026-11-10, Chris
  Andrews, Wisconsin Stage 5 ("Out of scope"): four codes used it, and no outcome changed (`write/wi-01/PREVIEW.md`).
  Capitol carry for state officers and lawmakers 2026-11-12, Chris Andrews, process-efficiency review ("I approve
  your recommendations"; annex R4-1): Indiana was coded on 2026-10-31, before the named-group ruling, and 31
  approved Indiana rung 4 seats rest only on these bills, or on them plus IN HB 1071 (2017), now direction only
  (`.planning/research/process-efficiency-2026-11/RUNG4-DECISION-SHEET.md`, `RUNG4-RULINGS-HANDOVER.md`).
  Until now the police-carry reading lived only in the
  coder script (`make_code_batches.py`).
- **Open:** NC H 47 (2021, elected officials carry on duty) fits the wording but was not named; the NC re-coders read
  it as out of scope and no outcome depends on it.
- **Scope:** the Season 3 revision 5 of `gun-policy` only.

### gun-policy — what counts as a rung 4 act (permit costs, narrow situations, emergencies)
- **Reading:** rung 4 is "Make carrying a gun easier". A law that keeps the carry permit makes it "easier to get"
  only when the applicant must **pay, prove or do less**: a lower fee or a fee waiver, more training courses that
  count, a training waiver (rung 4). A change to how or where the paperwork is handled (applying in any county or at
  the nearest sheriff, a free re-application after an error) and a carry change for one narrow situation (bow
  hunters, protection-order holders, abuse victims) are `direction-only` on the loosening side: they seat no one and
  do not make a record two-sided. A bill that stops a governor or agency from limiting guns in a declared emergency
  is `direction-only` too; a bill that repeals an emergency carry limit already in law (PA HB 1747, 2019) stays
  rung 4. Carry allowed in one more kind of place (a church that shares school grounds) stays rung 4, mirroring the
  rung 3 ban on guns in a named kind of place. Bills for each kind: annex R4-2 to R4-4.
- **Narrows:** the 2026-11-03 Session C reading (annex S2) that rung 4 "also covers a law that keeps the carry permit
  but makes it easier to get". Its phrase "applying online or at a nearer office" is now direction only. The
  2026-11-05 Michigan examples in the annex's S4 narrowing (a free re-application, applying in any county, a pistol
  while bow hunting, emergency carry) now conflict with nothing, so the rung 3 seats they touched stand.
- **Date and source:** 2026-11-12, Chris Andrews, process-efficiency review ("I approve your recommendations"; the
  fee-and-training part confirmed the same day, "Settled as written"), on
  `.planning/research/process-efficiency-2026-11/RUNG4-DECISION-SHEET.md`. Why: in the record-only test, 6 of 58
  people seated at rung 4 on their record alone were corrected by their own words, and their seats rested on these
  small acts. Written into the Season 3 annex (`docs/codebook/annex/season3/gun-policy.md`, R4-1 to R4-4).
- **Scope:** the Season 3 revision 5 of `gun-policy` only.

### gun-policy — R5-L (a ban on gun-owner lists where no registry exists is not rung 5)
- **Reading:** rung 5 says "Repeal laws that require a permit or registration". A law that forbids a government list
  of gun owners, or a registry, where no registration requirement exists (WI SB 466, 2023) repeals nothing, so it is
  not a rung 5 act; it shows the loosening side only (`direction-only`), like annex Q2 and Q4. The rung wording is
  kept. Its merchant-code part stays a dealer business rule (`adjacent`), and a bar on enforcing federal gun rules
  stays under closure C2. Repealing an existing registration requirement is still rung 5 (annex S8).
- **Date and source:** 2026-11-10, Chris Andrews, Wisconsin Stage 5 ("Rule A: keep wording"), on the memo
  `.planning/research/s3-prep-gun-policy/stage5/rung5-registry-ban-memo.md` (theme pass 7, theme 1). It affects 8
  Wisconsin people, who stay blank; Michigan and North Carolina had none. No written row changes. Recorded in the
  Season 3 annex (`docs/codebook/annex/season3/gun-policy.md`, R5-L) and its rung backlog.
- **Scope:** the Season 3 revision 5 of `gun-policy` only.

### gun-policy — R5-AZ (taking an accessory off a ban that excepts only federal registration is rung 5)
- **REVERSED 2026-11-21 and 2026-11-22** by the next entry (suppressors show a side only; short-barrel guns are rung 4
  under revision 6). Kept for the record.
- **Reading:** a state ban whose only exception is federal registration (NFA) works as a registration law. A bill
  that takes an accessory off it — AZ SB 1109 (2023), SB 1014 (2025), SB 1069 (2026), suppressors off A.R.S.
  13-3101's prohibited-weapons list — is "removing a type of firearm or accessory from a registration law", rung 5,
  as TX SB 1596 (2025) was read. A rate-of-fire accessory (bump-fire) still has no rung (annex S3).
- **Date and source:** 2026-11-11, Chris Andrews, Arizona Stage 5 ("ok, rung 5"). 23 of the 25 rung 5 seats
  written in `write/az-01` rest on these bills alone; one person with a rung 3 act stays two-sided (Fernandez).
  Recorded in the Season 3 annex (`docs/codebook/annex/season3/gun-policy.md`, R5-AZ).
- **Scope:** the Season 3 revision 5 of `gun-policy` only.

### gun-policy — revision 6: rung 4 covers buying and having; suppressors show a side only
- **Reading:** rung 4 is reworded to "Make buying, having or carrying a gun easier, such as honoring carry permits
  from other states, ending a waiting period or ending a red-flag law." A bill that removes or cuts back a general
  limit on buying or having a gun (a buyer check, a waiting period, a buying age, a permit to buy, a red-flag law,
  a type ban, a short-barrel gun taken off a state ban) is a rung 4 act. A suppressor-only bill shows the loosening
  side only and seats no one, which reverses R5-AZ. The count / do-not-count list is in the Season 3 annex
  ("Revision 6 lines", R6-1 to R6-10), with the three pattern rulings of 2026-11-21 (local-option place ban = rung 3;
  carry-permit age lowered for adults in general = rung 4; a fee cut or court-forced rewrite does not conflict with
  a type ban).
- **Date and source:** 2026-11-21 and 2026-11-22, Chris Andrews, rung review 2 after Stage 5
  (`.planning/research/s3-prep-gun-policy/stage5/RUNG-REVIEW-2-2026-11-21.md`). Wording: "Make … easier", then
  "C: both examples". Suppressors: "Shows a side only (Recommended)", "Yes, side only". Short-barrel guns: "I do
  think ending a state ban on short-barrel guns counts as rung 4". Applied by CA_0412 (revision 6), which carried
  the 3,337 draft-season rows from revision 5 under "Stage 4: a draft that replaces an approved, unpublished
  revision". Seat check by script in 19 states and a voter-placement check (30/30) before the apply; adversarial
  check of the 72 new rung 4 seats after the re-code (86 attacks, none left open).
- **Scope:** the Season 3 revision 6 of `gun-policy` only.

### education-equity-programs — R1 (single-subject scope)
- **Reading:** a separate operative part makes a bill multi-subject only when it acts **outside K-12 schools**
  (colleges' or state agencies' own operations, other employers). K-12 harassment, hiring and Title VI parts of a
  school equity instrument, and preparation standards for K-12 staff, stay inside the topic.
- **Date and source:** R1, 2026-10-19, Chris Andrews
  (`.planning/research/s3-pilot-equity-programs/stage3/results.md`); written into codebook 0.6, V4.1 "The
  single-subject test" (the "Clarified 2026-10-19" header line, `docs/codebook/stance-and-quote-codebook.md`).
- **Scope:** the Season 3 revision 2 of `education-equity-programs` only (CA_0314).
- **Contrast:** homelessness kept the strict test (2026-10-20): a camping law that also funds shelters is
  multi-subject while `homelessness-response` is served. Bundled laws are counted on their own line so the cost of
  the strict test is visible.

### voting-rights — D3, C-Q4, DC1 (rung 3/4 line)
- **Note (2026-10-22):** D3 is now a general rule ("Furthest act — an escape open to everyone", above). C-Q4 and DC1
  stay topic-scoped.
- **Reading:** D3 — a sworn-statement path open to any voter with a reasonable impediment keeps a law at rung 3 even
  when it also states a cure; sworn statements only for named exemptions leave it at rung 4. C-Q4 — on the mail
  branch, a statement limited to people never issued any listed ID number is a named exemption. DC1 — a mail-ballot
  request-ID rule whose failure still lets the ballot be sent and counted on documents that are not the requested
  ID does not meet rung 4.
- **Date and source:** D3, C-Q4, DC1, 2026-10-21, Chris Andrews (`.planning/research/s3-prep-voting-rights/stage3/disputes.md`,
  `.planning/research/s3-prep-voting-rights/stage3/disputes-C.md`); written into the codebook "Clarified 2026-10-21" header line and the Season 3 annex
  (`docs/codebook/annex/season3/voting-rights.md`, EmpoweredVote/ev-accounts#1096).
- **Scope:** the Season 3 revisions 4 and 5 of `voting-rights` only (CA_0318; CA_0334, which keeps every act of
  revision 4).
- **Contrast:** the standing furthest-act rule (above). A record that states both a rung 3 and a rung 4 act sits at
  rung 4.

### voting-rights — F-Q2 (citizenship documents beside a ballot rule)
- **Reading:** a record that requires a document proving citizenship to register sits on rung 5 whatever ballot rule
  it also states, an exception to the `adjacent-chairs` line ("acts from both sides of the middle") for this topic.
  So a voter's "proved it once, at registration" view and the coder's reading of such a law land on the same rung.
- **Date and source:** F-Q2, 2026-10-26, Chris Andrews (`.planning/research/s3-prep-voting-rights/stage2/drafts-fg.md`
  §7); written into the Season 3 annex (`docs/codebook/annex/season3/voting-rights.md`, CA_0334).
- **Scope:** the Season 3 revision 5 of `voting-rights` only (CA_0334).
- **Contrast:** the standing furthest-act rule, under which acts from both sides of the middle in one record are BLANK
  `adjacent-chairs`.

### voting-rights — H-P1, H-Q3, H-Q4 (fallback not stated → rung 4)
- **Reading:** a photo-ID requirement whose own text states no sworn-statement path open to any voter sits at rung 4,
  with or without a stated cure. Exceptions left to later law with none named ("which may include exceptions") are no
  escape (H-Q3). A bill that sets the accepted-ID list is read on its own printed text; a sworn statement in a section
  it neither prints nor restates is not read in (H-Q4; a cross-reference to another law's challenged-voter procedure
  is not read in either, DH2). A person with a stated-escape record (3) and a silent photo-ID record (4) sits at 3
  whatever the dates (H-P1, reading B); a stated polls escape beside a mail-ballot ID record sits at 4 (DH3). Own
  words rejecting voting without photo ID state the rung 4 act (DH1).
- **Date and source:** H-P1, H-Q3, H-Q4, DH1–DH3, 2026-10-27, Chris Andrews
  (`.planning/research/s3-prep-voting-rights/stage2/drafts-h.md` §7, `.planning/research/s3-prep-voting-rights/stage3-h/results.md`,
  `.planning/research/s3-prep-voting-rights/stage3-h/disputes-H.md`); written into the Season 3 annex
  (`docs/codebook/annex/season3/voting-rights.md`, "Draft H lines").
- **Scope:** the Season 3 revision 5 of `voting-rights` only (CA_0334; the text is unchanged, so no new revision).
- **Contrast:** the codebook rule that the newest evidence governs ("superseded-by-later") still applies where a later
  record states a different rule; H-P1 reads a silent record as not contradicting a stated escape.

### gun-policy — Q5 (a federal bar on state carry permits)
- **Reading:** a federal bill that bars states from requiring a carry permit is on-question and sits on rung 5: it
  states the carry rule, not only which level decides.
- **Date and source:** Q5, 2026-10-29, Chris Andrews (`.planning/research/s3-prep-gun-policy/stage2/drafts.md` §7);
  written into the codebook "Clarified 2026-10-30" header line and the Season 3 annex
  (`docs/codebook/annex/season3/gun-policy.md`).
- **Scope:** the Season 3 revision 4 of `gun-policy` only (CA_0338).
- **Contrast:** codebook V2 / H12: a law that only decides which level may act is `adjacent`.

### gun-policy — J7, D4 (single-subject scope)
- **Reading:** a self-defense part (no duty to retreat, a justifiable-homicide line) is not `judicial-criminal-justice`
  evidence; a background-check notice to immigration enforcement is not `deportation` evidence. Neither makes a gun
  law multi-subject.
- **Date and source:** J7, 2026-10-29 (`.planning/research/s3-prep-gun-policy/stage1/rulings.md`); D4, 2026-10-30
  (`.planning/research/s3-prep-gun-policy/stage3/disputes.md`); Chris Andrews. Written into the codebook "Clarified
  2026-10-30" header line and the Season 3 annex.
- **Scope:** the Season 3 revision 4 of `gun-policy` only (CA_0338).
- **Contrast:** the strict single-subject test (codebook V4.1).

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
