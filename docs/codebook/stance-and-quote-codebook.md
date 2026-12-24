# Empowered Vote — Stance & Quote Codebook

**Version:** 0.7 (DRAFT, 2026-12-24). It carries rulings Q1–Q9 (design spec §9.1) and the record
fields (confirm-basis spec). The annex
readings and examples are not yet ruled on. Every label records `codebook_version`.
**Clarified 2026-09-26 (still 0.3 — no new variable, the validator got more permissive):** the
record fields are required per instrument group, not per passage (V3 "Record fields", Part E), and V3
carries a worked two-passage vote example.
**Updated 2026-09-27 (0.3 → 0.3.1 — a new rule coders must apply, amendment-markup spec §5):** text
inside a `[deleted: …]` fence is removed from the law; it is never the provision, and a coder never
quotes it as `provision_quote` (V3 "Record fields").
**Updated 2026-09-27 (0.3.1 → 0.4 — V5 ruling, option B, Chris Andrews):** a record from **either
chamber of the same legislature** counts for the current seat (a senator's votes and bills from their
House years). A record from another level of government (a city council, a county, Congress) is still
valid for that office only. See V5.
**Clarified 2026-09-30 (still 0.4 — no new variable or value; two existing rules spelled out):** V4.2
"Silence is not a clause" and "Ruling out the other rungs is not evidence", with register rows H13 and
H14. Both restate V4 `direction-only` and the CLAUDE.md tiebreaker rule; the version stays 0.4 so
existing gold keeps counting. The two gold items that prompted them are not named here, so they stay
certifiable: their coder labels were written before these lines existed.
**Clarified 2026-10-01 (still 0.4 — no new variable or value; rulings by Chris Andrews):** V5 says
how a judge's lower-court record is coded (`pre-seating`, with one lever-match exception), and the
Maloy / `same-sex-marriage` example now reads the RFMA on its operative section (recognition → rung 2;
its religious section is a savings clause). The version stays 0.4 so existing labels and gold keep
counting; no gold item turns on either line.
**Clarified 2026-10-02 (still 0.4 — no new variable or value):** V3 "A record reported only by news is
not a record", with register row H15. It restates the V3 rule that a record needs the instrument and
the person's action on it, for the case where the only source of that action is a reporter's sentence.
The items that prompted it are not named here, for the same reason as H13 and H14.
**Clarified 2026-10-02 (still 0.4 — no new variable or value; ruling by Chris Andrews):** V4 "A study
directive that states its goal", with register row H16. It decides which existing blank reason a
`study-directive` row takes; it changes no chair. The item that prompted it is not named here.
**Clarified 2026-10-02 (still 0.4 — no new variable or value; ruling by Chris Andrews):** V4.2 "The rung's
object is a clause", with register row H17 and its `climate-change` example. The items that prompted it
are not named here.
**Clarified 2026-10-06 (still 0.4 — no new coded variable; ruling by Chris Andrews):** V6 "Evidence
tier". A chair may still rest on one source, but every published chair carries a tier — `single-source`
or `corroborated` — that code computes from `rests_on`. Coders code exactly as before.
**Updated 2026-10-06 (still 0.4 — ruling by Chris Andrews, option B "positions without a lever"):**
scope now decides **which evidence counts**, not whether a chair can exist. Every level is asked every
topic unless an exclusion is named; at a level with no lever, only the person's own words can seat a
chair (V2 "No-lever level"). `scope-unavailable` narrows to the named exclusions (V6). Code computes
the row's evidence basis, never the coder. The version stays 0.4: no recorded gold turns on the change
(the two `scope-unavailable` gold rows are `excluded_from_cert`), and own-words rows form their own
stratum with no gold yet. Memo: `.planning/todos/2026-10-06-positions-without-a-lever.md` (workspace
root).
**Updated 2026-10-14 (0.4 → 0.5 — three rules that change coding results; rulings by Chris Andrews):**
(1) V3 "Amendments": an amendment the person wrote, sponsored or co-sponsored is a record of its own
text, failed or adopted, in the same way as a bill. (2) V4.1 "The single-subject test": a bill is
`multi-subject` when any operative part would be evidence for a different compass topic of the season
being coded. (3) V4.2 "Joint evidence" (E2): two or more independent sources may together seat a rung
that no one of them meets in full; a passage that meets some of the rung's clauses takes the new V4
value `clause-shaped` and names the clause in the new field `clause` (Part E). Labels and gold coded
under 0.4 stay 0.4. 0.5 rows go to review until a small gold round on E2 cases covers them under
certification eb2f791a. Rulings: `docs/superpowers/specs/2026-10-07-season3-ladder-evaluation.md`
(E2 row of the evidence-rules table; "EGI decision record — 2026-10-14", items 6 and 7) and
`docs/superpowers/specs/2026-10-07-season3-design.md` §3.2.
**Updated 2026-10-15 (0.5 → 0.6 — one rule that changes coding results; direction agreed by Chris
Andrews, wording not yet ruled):** V4.1 "Small bodies". On a body of 10 or fewer voting members the
tally no longer decides `near-unanimous`: one No there is already 10% or more, so the 0.5 rule
refused every unanimous vote, whatever the reason for the unanimity. A vote on such a body can carry
a chair only if it was its own action item (not a consent agenda or an en bloc vote) and the provision
the chair rests on is the body's own choice (not a duty a higher law imposes). Bodies of 11 or more
keep the 10% rule. Labels and gold coded under 0.5 stay 0.5. 0.6 rows go to review until a small gold
round on board votes covers them under certification eb2f791a. Prompted by the `education-library-books`
Season 3 Stage 3 test (2026-10-14/15), where every 5-0 school-board vote was refused.
**Clarified 2026-10-19 (still 0.6 — a topic-scoped reading, no new variable or value; ruling by Chris
Andrews 2026-10-19, R1):** V4.1 "The single-subject test" gains one topic-scoped reading for
`education-equity-programs`: a separate operative part makes a bill multi-subject only when it acts outside
K-12 schools. It applies to the Season 3 revision 2 of that topic only (CA_0314). No label or gold row on this
topic exists under any version, so no recorded result changes. Decision record:
`.planning/research/s3-pilot-equity-programs/stage3/results.md` (rulings R1–R5; workspace root).
**Clarified 2026-10-21 (still 0.6 — a topic-scoped reading, no new variable or value; rulings by Chris
Andrews 2026-10-21, D3, C-Q4, DC1):** `voting-rights` gains three topic-scoped readings of its rung 3/4 line.
D3: a sworn-statement path open to any voter with a reasonable impediment keeps a law at rung 3 even when it
also states a cure; sworn statements only for named exemptions leave it at rung 4. C-Q4: on the mail branch, a
statement limited to people never issued any listed ID number is a named exemption. DC1: a mail-ballot
request-ID rule whose failure still lets the ballot be sent and counted on documents that are not the requested
ID does not meet rung 4. They apply to the Season 3 revision 4 of that topic only (CA_0318). The [real]
`voting-rights` examples below (Kennedy / SAVE Act under V1 and V6, Durazo / SB 1174 under V2) were coded
against the Season 1 ladder; under Season 2 and this revision a proof-of-citizenship law is rung 5. Decision
record: `.planning/research/s3-prep-voting-rights/stage3/results.md` and `stage4/` (workspace root).
**Clarified 2026-10-22 (still 0.6 — no new variable or value; ruling by Chris Andrews 2026-10-22, from the
season-topic-prep fixes, finding #50):** D3 is no longer topic-scoped. Wherever a Season annex carries the
furthest-act line, it applies only among acts that bind: a record that also states an escape open to **any**
person sits on the escape's rung, even when it states a stricter act such as a cure (V4.2 "An escape open to
everyone"). C-Q4 and DC1 stay topic-scoped to `voting-rights`. Three annexes carry the furthest-act line (the
Season 3 `education-library-books`, `education-equity-programs` and `voting-rights`); only `voting-rights` has a
rung that turns on an escape, and D3 already applied there, so no recorded label changes.
**Clarified 2026-10-27 (still 0.6 — a topic-scoped reading, no new variable or value; rulings by Chris
Andrews 2026-10-27, H-P1, H-Q3, H-Q4, DH1–DH3):** on `voting-rights` (Season 3 revision 5, CA_0334, text
unchanged), a photo-ID requirement whose own text states no sworn-statement path open to any voter sits at rung 4,
with or without a cure; exceptions left to later law with none named are no escape; an accepted-ID list is read on
the bill's printed text. A person with a stated-escape record at 3 and a silent photo-ID record at 4 sits at 3. Read
it in the Season 3 annex ("Draft H lines") and RULINGS.md "Topic-scoped readings". None of the 57 Season 3 rows
moves. Decision record: `.planning/research/s3-prep-voting-rights/stage3-h/results.md` (workspace root).
**Superseded 2026-12-22 for Season 3 revision 7 (CA_0782):** a photo-ID requirement that says nothing about voters
without ID now sits at rung 3; rung 4 needs a stated hold on the ballot. Read `voting-rights.r7-photo-id-fallback-not-stated`
and `voting-rights.r7-hold-stated`.
**Clarified 2026-10-30 (still 0.6 — a topic-scoped reading, no new variable or value; rulings by Chris
Andrews 2026-10-29/30, Q5, J7, D4):** `gun-policy` gains three topic-scoped readings. Q5: a federal bill that bars
states from requiring a carry permit is on-question under V2 (it states the carry rule) and sits at rung 5, despite
H12. J7: a self-defense part (no duty to retreat, a justifiable-homicide line) is not `judicial-criminal-justice`
evidence under V4.1. D4: a background-check notice to immigration enforcement is not `deportation` evidence under
V4.1. They apply to the Season 3 revision 4 of that topic only (CA_0338). No label or gold row on this topic's
Season 3 revision exists, so no recorded result changes. Decision record:
`.planning/research/s3-prep-gun-policy/stage3/results.md` and `stage4/` (workspace root).
**Clarified 2026-11-24 (still 0.6 — ruling LR1 by Chris Andrews 2026-11-24; version kept by his decision of
2026-11-26; Chris Cantrell's confirmation owed, stance programme standard §4.12):** V4.1 "Small bodies"
now applies to **any city council**, whatever its size, as well as to bodies of 10 or fewer voting
members. On a city council of 11 or more the tally no longer decides `near-unanimous`: a vote counts if it
was the council's own action item (not consent, not en bloc) and the provision is the council's own choice
(not a duty a higher law imposes); a unanimous vote counts. Other bodies of 11 or more keep the 10% rule.
No label or gold row on a city council of 11 or more members exists, so no recorded result changes and the
version stays 0.6. Rows on city-council votes go to review until a small gold round on city-council votes
covers them under certification eb2f791a. Ruling: `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`
("Local rulings", LR1) and `.claude/skills/season-topic-prep/RULINGS.md` ("Local rulings").
**Clarified 2026-12-06 (still 0.6 — LR1 confirmed by Chris Cantrell and widened by Chris Andrews,
2026-12-06):** "Small bodies" now applies to **every local body**, whatever its size: city, town and village
councils, county boards and councils, school boards, township boards and any other elected body below the
state. Only state legislatures, Congress and statewide bodies of 11 or more keep the 10% rule. The hold on
local seats that rest on a vote with under 10% No is lifted. No gold row was ever rejected as
`near-unanimous` at any level (read-only check, 2026-12-06), so no recorded result changes and the version
stays 0.6. Rows on local votes still go to review until a small gold round covers them.
**Design:** [`docs/superpowers/specs/2026-09-25-stance-quote-codebook-reliability-design.md`](../superpowers/specs/2026-09-25-stance-quote-codebook-reliability-design.md).
**Governs:** the three stance coders, the blind human reviewer, and quote tiering. Where this file
and a skill or prompt disagree, this file wins; fix the other one.
**Authorities it consolidates:** CLAUDE.md "Compass chairs are five distinct stances"; stance-program
spec (2026-09-23) §3, §4, §10; `research-stances` SKILL.md hard rules; `on-the-record`
`docs/quote-curation/PRINCIPLES.md`, `audit-quotes/CHECKS.md` §4, `CASEBOOK.md`.
**Updated 2026-12-24 (0.6 → 0.7 — V5 rewritten; ruling by Chris Andrews):** evidence comes from a person's
**whole life**: any earlier office at any level of government, any campaign, any job. The newest evidence that
speaks to the question comes first, because it most likely shows where the person stands now. This replaces two
older rules: a record from another level of government was valid for that office only (V5, 2026-09-27), and an
older statement counted only inside its election cycle (Q4). A judge's lower-court record keeps its own rule
(2026-10-01). Labels and gold coded under 0.6 stay 0.6. Ruling: `coding.whole-career` in the rulings store.

> Examples marked **[real]** are taken from rows in `inform.stance_research_review` (Season 1, June
> 2026). The code shown is what this codebook *would* assign. It is not what was published. Several
> of those rows were published under older rules; Season 2 research re-codes them.

---

## Part 0 — Frame

### 0.1 Units

- **Unit of analysis:** one *row* = (politician, office, topic, season). The coders code only the
  season's **served** ladder revision.
- **Unit of coding:** one *source passage*, meaning one snapshot excerpt, identified by `snapshot_id`.
- **Quote unit:** one *candidate quote*, a verbatim span inside a snapshot.

### 0.2 What a coder sees, and what it does not see

- **It sees:** this codebook, the topic annex, the served ladder text (all five rungs), the
  politician's name, office, jurisdiction and term dates, and the snapshot passages.
- **It does not see:** the collector's opinion, any other coder's label, the chair currently
  published, the party, or anything about the "usual" position of people like this one.
- **Party is never evidence.** A coder that uses party, caucus or "voted with the majority" as a basis
  for anything is wrong on that item (§A6 bad example 2).

### 0.3 Decision order (fixed)

Code the source passages first, one at a time. Then code the row.

```
per passage:  V1 attribution → V2 relevance → V3 evidence class → V4 shape → V5 time
              (a disqualifying value at any step ends that passage: it cannot support a chair)
per row:      V6 chair, using only passages that survived V1–V5
per quote:    V7 tier → V8 quotable
```

### 0.4 Principles that override everything below

1. **A blank is a correct answer.** An honest BLANK scores the same as a correct chair. A wrong chair
   is the only failure that reaches voters.
2. **Five chairs, not a polarity scale.** Each rung is a distinct stance. Evidence of *direction*
   (for/against) does not choose between the rungs on one side.
3. **"The least extreme rung the evidence supports" is a tiebreaker, not evidence.** If you are about
   to use it, the row is not evidenced: code BLANK `direction-only`.
4. **Never assume polarity.** Read the rung text. Rung 1 is not always "most government". The annex
   marks inverted and off-axis topics.
5. **Scope decides the evidence, per rung (ruling 2026-10-06, option B).** A record needs a lever: a
   rung that no officeholder at this level can act on cannot be evidenced at this level by a record.
   It can still be evidenced by the person's own words (V2 "No-lever level"). A voter may want to
   know a mayor's view on abortion even though she cannot change the law.
6. **Convergent error is not corroboration.** Two news stories that repeat one press release are one
   source.

---

## Part A — Stance variables

### V1 Attribution — *is this passage this person's own act or own words?*

| Value | Definition |
|---|---|
| `own-words` | First person, or a direct quotation of the person, attributed in the text. |
| `own-act` | A recorded act of the person: sponsorship, a vote, a veto, a signed filing, an adopted motion. |
| `third-party-characterization` | Someone else describing the person ("a champion of…", "has long supported…"). |
| `namesake-unclear` | It cannot be established that this is the same person *in this office*. |

**Rules**
- Only `own-words` and `own-act` can support a chair.
- Who published it decides, not the grammar (ruled 2026-12-23, `stage5.person-run-sites`). A campaign site, an
  official office page or a press release from the person's own office that says "Jane will fight for…" is
  `own-words`: the person put their name to it. Prefer the first-person version when there is one. A voter-guide
  profile, a party, caucus or group page, a list or an encyclopedia is `third-party-characterization`.
- A news article's paraphrase is characterization. The article's quotation marks around the person's
  words are `own-words`.
- The office and jurisdiction in the passage must match the seat. If they do not, or are absent and
  the name is common → `namesake-unclear`.

**Good.** A senate press release quoting the president of the senate in his own words on the veto
override he led. → `own-words` + `own-act`.

**Hard [real].** J. Stuart Adams / `school-vouchers`. The basis says Adams "was a champion of the Utah
Fits All Scholarship Program (HB215, 2023)", and quotes him in 2024 saying "educational choice is a
right, not a privilege."
- "Champion" is a `third-party-characterization`, so it supports nothing on its own.
- The quotation is `own-words` and can go forward to V2.
- The fix is to find his own act on HB215 (floor vote, sponsorship) in the legislature's record.

**Hard.** A candidate's questionnaire answer published by a newspaper. → `own-words`: the paper is the
channel, the words are the candidate's. The same answer summarized by the paper → characterization.

**Bad [real].** Mike Kennedy / `voting-rights`. The only source is a Wikipedia article about the SAVE
Act. An encyclopedia page about a bill is not the person's act; at most it points to the roll call.
→ `third-party-characterization`, tagged `pointer` in the snapshot.

---

### V2 Relevance — *does the passage speak to this ladder's question, at this level?*

| Value | Definition |
|---|---|
| `on-question` | It addresses the thing the rungs differ on. |
| `adjacent` | Same policy area, but not the dimension the rungs separate. |
| `off` | A different question, or the right question for a different office the person also holds. |

**Rules**
- Test against the **rung text**, not the topic label. `voting-rights` Season 1 is an identification
  ladder, so a passage about mail ballots is `adjacent`.
- `adjacent` passages can never support a chair.
- **Preemption (ruling Q10, 2026-09-26).** A law that forbids another level of government to act
  decides *which level* may set the rule, not *what* the rule is → `adjacent`, unless a rung is itself
  about which level decides.
  - **Refined 2026-09-26:** when the state law removes the very limits a rung names (a rung that says
    "cut the zoning limits that block building", and a law that voids local zoning limits statewide),
    it is `on-question` but only `direction-only`. One deregulation law cannot show that the person
    wants *nothing more* ("rely on the market", "at most") — that is an unproven magnitude → BLANK.

- **No-lever level (ruling 2026-10-06, Chris Andrews, option B).** Read the annex line "Levels that
  hold a lever" for the rung. If the seat's level is not listed there, the level holds no lever on
  that rung, and **only the person's own words** (V3 `statement-answer` or `statement-other`) can
  support it. The prompt also says so per topic ("Evidence basis at this seat's level: OWN WORDS
  ONLY") when no rung of the topic has a lever at that level.
  - An act of this office on such a rung cannot enact it. A vote or bill at this level is coded on
    what its text does, against the rung's clauses; a law on a neighbouring matter is `adjacent`, as
    anywhere else (no example is given here: the item that prompted this rule is to be re-labelled
    blind). A resolution that only urges another level to act is V4 `rhetorical`, unless its text
    states every clause of one rung.
    _owed:_ whether a member's vote for a resolution that states every clause of a rung counts as
    their own words (statement class) or stays a record that cannot seat a chair at a no-lever level.
    Until ruled: code it `statement-other` and let the row go to review.
  - A record from an **earlier office whose level held the lever** counts like any other record (V5, ruling
    2026-12-24): a mayor's vote as a state legislator can seat the chair. It is not an act of this office, so the
    reasoning names the office held then.
  - **A local record supports, never seats (ruling 2026-10-22, Chris Andrews, Stage 5 ruling 1).** At
    a local level, an ordinance or resolution the person voted for or sponsored that shows which way
    they lean on the question may be cited **beside** their own words, as joint evidence (V4.2). It
    never seats a chair alone: with no own words on the question, the row is BLANK. A local law that
    only decides which level may set a rule stays `adjacent` (H12). No version bump.
  - The whole-life rule (V5, 2026-12-24) applies here too.
  - **Not** this rule: a level the topic is not asked at all (no `compass_topic_roles` row, or a
    named exclusion). That row is not coded; V6 `scope-unavailable`.

**Good.** `trans-athletes`: a vote to override a veto of a bill that restricts girls' school sports
teams by sex at birth. The rungs differ exactly on that. → `on-question`.

**Hard [real].** Blake Moore / `childcare`. The evidence is co-sponsorship of a $2,000 newborn tax
credit and an expanded child tax credit. Season 1 rung 4 is "reducing regulations on childcare
providers… with limited subsidies reserved for the lowest-income families."
- A general child tax credit is not a childcare-provider or childcare-subsidy measure. → `adjacent`.
- It cannot establish rung 4, whose operative clause is deregulation of providers. → Row: BLANK
  `no-evidence` unless another source exists.

**Hard [real].** Maria Elena Durazo / `voting-rights` / SB 1174 (2023-2024). She voted Aye on a bill
whose operative section reads "A local government shall not enact or enforce any charter provision,
ordinance, or regulation requiring a person to present identification for the purpose of voting".
The ladder asks *what* identification the government should require (rung 1: "Require no
identification to vote …").
- The bill decides *which level of government* may set an ID rule. It leaves the state's own rule
  as it is, and it says nothing about what that rule should be. A legislator can oppose a local
  patchwork and still favour a state photo-ID law. → `adjacent`.
- A preemption bill is `on-question` only when a rung is itself about which level decides.
- 2026-09-25/26: three coders read it as rung 1, twice. Each time, the page mechanics (vote page,
  bill text, a divided 30–8 tally) were correct, so CONFIRM cannot catch this reading. Only V2 can.

**Bad [real].** Blake Moore / `data-centers`. The quote supports one local data-centre project "with
environmental safeguards". It says nothing about permitting speed, energy-demand transparency or rate
impacts, which are the clauses that separate rungs 3, 4 and 5. It is `on-question` only in the sense
of the topic label. On the rungs → `adjacent`. Coding it as rung 4 ("streamlined permitting") is an
unevidenced chair.

---

### V3 Evidence class — *what kind of evidence is it?*

| Value | Definition |
|---|---|
| `record` | An instrument **plus** the person's action on it: authored, prime-sponsored, co-sponsored, voted yes/no, vetoed, signed into law, filed (a lawsuit, an amicus brief), signed an official letter. The instrument must be named (bill number, ordinance number, docket, case, dated letter). |
| `statement-answer` | The person's own words **given in answer to this question**: a questionnaire (including one a group published with the candidate's answers), a moderated debate answer to the question, a first-person issue page on their own site, a signed pledge. |
| `statement-other` | The person's own words matched to the question afterwards: news quotes, interviews, speeches, social posts. |
| `not-evidence` | Scorecard grades, percentages and endorsements; quizzes; voter-guide summaries not in the person's words; encyclopedia or aggregator pages; advocacy-group profiles. |

**Rules**
- A record needs a named instrument. "Voted against clean energy mandates" with no instrument →
  `not-evidence` until the roll call is found. Emit `needs_source` for it.
- **A record reported only by news is not a record (H15).** "She authored Senate Bill 285" or "he
  voted against it", written by a reporter, is the reporter's account of a record, not the record. Code
  that passage by what it is: the person's own quoted words in it are `statement-other`; the
  reporter's account of the act is context for those words, not a `record` passage, and it cannot
  carry `record_kind`. Find the record itself (the bill page, the roll call) and code that instead;
  emit `needs_source` for it. CONFIRM cannot check a record on a news page, because no source profile
  reads records from one.
- **Scorecards (Q9, ruled).**
  - A grade, a percentage or an endorsement is `not-evidence`, and it is not corroboration either.
    A scorecard is another organization's choice of *which* votes count, with hidden weights, and it
    often brings back the party signal.
  - The scorecard **page** is a `pointer`. Follow it to the roll calls it lists, and code each one as
    a record on its own.
- **Pledges (Q8, ruled): `statement-answer`.**
  - The text is the group's, and the person agreed to it, which is how a questionnaire works.
  - It does **not** outrank the person's later words, because it is not a record.
  - An old pledge counts unless something newer conflicts (V5, 2026-12-24); one signed three campaigns ago → review.
- **Lawsuits, amicus briefs, signed official letters (Q8, ruled): `record`.** The **legal claim or the
  letter's demand itself** must match the rung clause in V4. A procedural claim (standing, authority,
  a deadline) proves nothing about the policy.
- **Amendments (0.5; ruling 2026-10-14, Chris Andrews; all topics).** An amendment the person wrote,
  sponsored or co-sponsored is a `record` of the **amendment's own text**, failed or adopted, in the
  same way as a bill. A co-sponsorship can seat a chair by itself, as for a bill (E1).
  - `record_kind` is `author` or `sponsor`. V4 reads the amendment's operative text, not the bill it
    amends.
  - Name the amendment as its own instrument, inside the bill's session: `HB 1608 Senate Amendment #11
    (2023)`. Its record fields (`actor_quote`, `provision_quote`) come from the page that prints the
    amendment.
  - A failed amendment is still the person's act on its text. It shows what they proposed. It says
    nothing about how they stood on the bill.
  - Authoring an amendment does not make the person a sponsor of the bill. Sponsoring the bill does not
    make them the author of an amendment adopted into it: the bill as filed is what they sponsored
    (V4.1, C37).
  - A **vote** on an amendment stays under the V4.1 vote ladder (first row), whoever wrote it.
  - [real] Yoder's IN HB 1608 Senate Amendment #11 (2023), "a student may withdraw the request", is
    evidence of its text. On `education-gender-identity` it fits no rung of the served ladder, so it
    seats nothing there.
- **Classifying `statement-answer` vs `statement-other`: was there a question?** If the person was
  answering *this* question (a questionnaire item, a moderator's question, their own issue page
  heading), it is an answer. If a curator later decided that the words speak to the question, it is
  `statement-other`. When unsure → `statement-other`.
- When `record` and a statement conflict, the record wins, and the row is coded
  `record-vs-statement-conflict` if the conflict decides the chair.
- **Record fields (0.3).**
  - `record_kind` is one of `vote` / `sponsor` / `author` / `other-act`. Every `record` passage
    carries it — the bill-text page of a vote is `vote` too.
  - `actor_quote` is the words, verbatim, showing this person acted: the Aye/No list segment that
    contains the surname, or the author/sponsor line. If two members on the page share the surname,
    or the surname is a common one (Adams, Walker, Smith …), include the initial or first name (for
    example `Walker G`, or `Watson, R.`).
  - `tally_quote` is the vote count text, verbatim (for example `Ayes Count 29 Noes Count 8`).
  - **They are required per record, not per page (ruling 2026-09-26).** All `record` passages on one
    `instrument` are one record. At least one of them carries `actor_quote`; for a vote, at least one
    carries `tally_quote`. Put each fact on the page that prints it: `actor_quote` and `tally_quote`
    on the vote page, `provision_quote` on the page that prints the provision (usually the bill
    text). A page that does not print a fact carries `null` for it — never copy a fact onto a page
    that does not show it.
  - **An amending bill's page keeps deleted text fenced as `[deleted: …]` (amendment-markup spec
    2026-09-27 §2).** That text is removed from the law — it is never the provision, and never
    quoted as `provision_quote`. A bill's effect is the added text plus the unchanged text.
- `instrument` names the bill and the session (for example `SB 1174 (2023-2024)`); every page of
  one record must name the same instrument.

**Worked example — a vote is two passages.** The vote page names the voter and the count but not
the provision; the bill text prints the provision but names no voter. Both are in `rests_on`.

| field | vote page (`billVotesClient`, SB 1174) | bill text (`billNavClient`, SB 1174) |
|---|---|---|
| `v3_class` / `record_kind` | `record` / `vote` | `record` / `vote` |
| `instrument` | `SB 1174 (2023-2024)` | `SB 1174 (2023-2024)` |
| `actor_quote` | `Ayes Archuleta, Ashby, … Dodd, Durazo` | `null` |
| `tally_quote` | `Ayes Count 30 Noes Count 8` | `null` |
| `provision_quote` | `null` | `A local government shall not enact or enforce any charter provision, …` |

**Good.** "H.R. 8035, Ukraine Security Supplemental Appropriations Act, 2024 — Yea", from the Clerk's
roll call. → `record`.

**Hard [real].** Blake Moore / `taxes`: the ATR Taxpayer Protection Pledge. → `statement-answer`
(Q8). The pledge commits against *any* net tax increase. It can therefore evidence a "no tax increases" rung, but
it cannot choose between rungs that differ on *which* cuts.

**Bad [real].** Blake Moore / `climate-change`: "scored 0% from the League of Conservation Voters" +
the LCV scorecard page. → `not-evidence`. The same row's own quote ("if there needs to be some type of
tax incentive to make sure that they can be on the grid") leans *toward* subsidy, not toward S1 rung 4
("let market forces drive"). A coder that leans on the scorecard reaches the opposite reading from the
person's own words.

**Bad [real].** Blake Moore / `civil-rights`: an advocacy group's lawmaker profile and a
legislator-directory page. → both `not-evidence`.

---

### V4 Shape — *what can this passage prove?*

This variable is the core of the codebook. The stance-program pass-1 measurement is the reason:
*shape*, not type, predicted which chairs survived audit (authored bill 67%, co-authored 40%, bare vote
0%, statement alone 0%).

| Value | Definition | Can support a chair? |
|---|---|---|
| `chair-shaped` | The operative content matches **every clause** of one rung and excludes the adjacent rungs. | yes |
| `clause-shaped` | (0.5) The operative content meets **some, not all,** of the clauses of one rung, positively, and meets no clause of another rung on the same side. The passage names the clause it meets in `clause`. | only jointly (V4.2 "Joint evidence") |
| `direction-only` | It shows for/against but does not separate the rungs on that side. | no |
| `multi-subject` | A vote on a bill with an operative part that would be evidence for **a different compass topic** (V4.1 "The single-subject test"). Omnibus, budget, appropriations and reconciliation bills almost always are. | only via the vote ladder |
| `procedural` | Cloture, rule, table, recommit, previous question, adjournment. | no |
| `study-directive` | It orders a study, task force or report. | no |
| `near-unanimous` | Fewer than 10% of the members voting Yes or No voted against (clarified 2026-11-03: a share of votes cast, not of all seats; every gate so far was computed this way). (0.6) On a body of 10 or fewer voting members, or (clarified 2026-11-24 and 2026-12-06, LR1) any local body, the tally does not decide: a vote adopted on a consent agenda or en bloc, or a vote whose provision is a duty a higher law imposes, is `near-unanimous` (V4.1 "Small bodies"). | no, alone |
| `rhetorical` | Real and attributed, but it names no policy clause ("hateful and divisive"). | no |
| `off-axis` | It speaks to the topic along a dimension the ladder does not order. | no |

#### V4.1 The vote ladder (ruling 2026-09-25)

A vote does not mean support for every clause of a bill.

| Vote | Can prove |
|---|---|
| Amendment / motion to strike / divided question on **the specific provision** | a chair |
| Final passage of a **single-subject** bill whose operative section matches the rung | a chair |
| Final passage of a **multi-subject** bill | direction at most. It proves a chair **only** if the person's own statement ties their vote to *that provision* (an explanation of vote, a floor speech). |
| **No** on a multi-subject bill | nothing. They may have objected to any part. |
| Procedural | nothing about the policy |

- A coder citing a vote must fill `provision_quote`: the operative text it relies on, verbatim from a
  snapshot. The gate rejects the label if the text is not in the snapshot.
- **The operative section governs, not the recital or the short title** (C38, C51).
- **The single-subject test (0.5; ruling 2026-10-14, Chris Andrews).** A bill is **multi-subject**
  when **any** operative part of it would be evidence for a **different compass topic**. Otherwise it
  is single-subject, however long it is.
  - "Different compass topic" means a topic served in the season being coded (the `--season` the
    batch runs against). A bill can change class between seasons when a topic is added or retired.
  - "Would be evidence" means the part would be V2 `on-question` for that other topic. It does not
    have to seat a chair there.
  - Count every operative part, not only the main one. A recital, a short title or a savings clause is
    not an operative part.
  - This replaces the 0.4 wording "many unrelated parts". Two parts are enough.
  - [real] **IN HEA 1608 (2023) → multi-subject.** Beside its parental-notice provision
    (`education-gender-identity`), it bans human-sexuality instruction in grades K–3, which is
    `education-curriculum` evidence. A Yea on final passage shows a side on EGI and no chair:
    `direction-only` (H18).
  - [real] **CA AB 1955 (2024) → single-subject.** Ed Code 217 (resources for parents of LGBTQ
    pupils), 220.1 (no retaliation against staff) and 220.3/220.5 (disclosure) all fall inside
    `education-gender-identity`. No part is evidence for another topic.
  - **Topic-scoped reading: `education-equity-programs` (ruling 2026-10-19, Chris Andrews; Season 3
    revision 2).** For this topic only, one operative part that is evidence for both this topic and a
    broader topic (`civil-rights`) does not make the bill multi-subject. A separate operative part makes it
    multi-subject **only when it acts outside K-12 schools**: colleges' or state agencies' own operations,
    or other employers. Parts of a school equity instrument on racial-harassment reporting, hiring or
    Title VI compliance, and preparation or licensure standards for K-12 staff, stay inside the topic.
    Whether this reading extends to other topics is not ruled; everywhere else, apply the test as written.
    - [real] **WA ESSB 5044 (2021) → single-subject.** Beside the duty on districts to train staff in
      equity, it sets standards for the preparation of K-12 educators. Both act on K-12 schools, so the
      bill stays inside `education-equity-programs`.
    - A ban on equity offices that also covers public colleges or state agencies → **multi-subject**: the
      college or agency part is `civil-rights` evidence and acts outside K-12 schools.
- **A study directive that states its goal (H16, ruling 2026-10-02).** A vote for a study does not say
  what the person hopes it finds, so a study directive is never a chair. Which blank it gives depends
  on the bill's own text:
  - The text states no outcome ("study X and report") → the row is BLANK `no-evidence`.
  - The text states the outcome it seeks — findings that endorse a side ("the Legislature endorses a
    health care system with unified financing, such as a single-payer health care system"), or a
    study ordered "with the objective of creating" a named policy → BLANK `direction-only`, on that
    side. It applies to anyone who acted on the bill, because the stated goal is in the text they
    voted for; it is clearest for the author.
  - This does not let a recital carry a chair: the operative section still governs what the bill
    does, and the stated goal shows only a side.
- **Sponsorship evidences the bill as filed** (C37). If the bill was amended out of shape, code the
  version the person acted on.
- A vote whose `tally_quote` shows fewer than 10% No is `near-unanimous` and cannot carry the chair
  alone; a claimed vote with no vote page (for example a bill that died in committee) is not a vote.
  On a body of 10 or fewer voting members, or any local body, "Small bodies" below replaces the
  tally test.
- **Small bodies (0.6; direction agreed 2026-10-15, Chris Andrews; wording not yet ruled. Extended to
  any city council, still 0.6: ruling LR1, 2026-11-24, Chris Andrews; confirmed by Chris Cantrell and widened
  to every local body, 2026-12-06).**
  On a body of **10 or fewer voting members, or any local body** (every city, town, county, township and
  school board below the state, whatever its size), the tally does not decide `near-unanimous`. On a small
  body one No is already 10% or more, so the tally test would refuse every unanimous vote, and a local body
  can be unanimous by real agreement; a local body of any size takes the same test (LR1). A vote there, unanimous or not,
  can carry a chair only if both hold:
  1. **A real choice.** The vote was on its own motion or roll call, as an action item. A vote that
     adopted the item with others on a consent agenda, or en bloc, is `near-unanimous`: it cannot
     carry the chair alone. When the minutes are not in the sources, say so in `needs_source` and code
     the vote as `near-unanimous`.
  2. **The body's own provision.** The operative text the chair rests on is not a duty that a higher
     law imposes. If the text says the duty comes from that law ("pursuant to Florida law", "as
     required by F.S. 1006.28"), or the topic annex names it as a state mandate, the vote shows
     compliance, not a choice: that provision is `direction-only`. Other provisions of the same
     policy that go beyond the law are coded on their own.
  - Bodies of **11 or more** members above the local level (state legislatures, Congress, statewide
    bodies) keep the 10% rule unchanged. At 11 members one No is 9%, so the tally can again show a split.
  - Nothing else changes: the vote ladder, the single-subject test and `superseded-by-later` apply as
    before.
  - Each topic annex lists, per state, the higher-law duties that boards carry out, so a coder never
    relies on outside knowledge for test 2.

#### V4.2 Clause completeness

- **Compound rungs need every clause evidenced** (stance-program §4.2). Rung 3 of `social-security`,
  "small adjustments to **both** benefits **and** taxes", needs evidence on both.
- **Broader than the instrument** (stance-program R3): an ADU-only bill cannot evidence "upzone broadly
  to allow multifamily by right". Seat the narrower rung if one exists; otherwise BLANK.
- **Silence is not a clause** (gold round 5, 2026-09-30). When a rung's clause is a limit or its
  absence ("at every stage, with no time limit", "without exceptions"), the instrument must *say* it.
  A text that declares a right and names no limit has not said "no limit"; it has said nothing about
  limits, and other law may still set them. → `direction-only`.
- **Ruling out the other rungs is not evidence for the one left** (gold round 5, 2026-09-30). "Not
  rung 1 (nothing is required), not rung 3 (the law changes), so rung 2" establishes only a side. The
  remaining rung still needs its own clauses matched — a repeal that *permits* a programme does not
  "strengthen enforcement". This is the same fault as reaching for "the least extreme option the
  reasoning supports" (CLAUDE.md): a tiebreaker, not evidence. → `direction-only`, or
  `compound-partial` when the rung is compound and one clause is met.
- **The rung's object is a clause (H17, ruling 2026-10-02).** A rung says *what* the government acts on,
  not only *how*. A mandate with a firm deadline matches the mechanism of `climate-change` rung 1,
  "Require a shift to **clean energy** through mandates and firm deadlines", only when the thing it
  mandates is clean energy.
  - A renewable-procurement standard with dated targets ("44 percent by December 31, 2024 … 60 percent
    by December 31, 2030" of retail sales from eligible renewable resources) → rung 1, `chair-shaped`.
  - A greenhouse-gas emissions limit ("reduced to at least 40 percent below … no later than December
    31, 2030"), or a declared net-zero policy that names carbon capture and removal as paths, names no
    energy source; it can be met in other ways → BLANK `direction-only` (the pro-action side).
  - The same test applies on every ladder: match the rung's object, not only its verb.
- **An escape open to everyone (ruling 2026-10-22; generalises `voting-rights` D3).** Where a Season annex
  carries the furthest-act line (a record that states the acts of two neighbouring rungs sits on its furthest
  act), that line applies only among acts that **bind**. If the record also states an escape that lets **any**
  person avoid the requirement (for any reason, or for a reasonable impediment), the record sits on the
  escape's rung, even when it also states a stricter act such as a cure. An escape limited to **named
  exemptions** is not an escape here: the stricter act decides. The escape must be stated in the text, like any
  clause (silence is not an escape).
  - Photo ID at the polls, **or** a sworn statement of a reasonable impediment that lets the ballot count,
    **and** a provisional ballot cured by showing ID within six days → the sworn-statement rung, not the
    cure rung (`voting-rights` D3).
  - The same law with the sworn statement limited to voters with a religious objection or a disaster → the
    stricter rung.
- **Joint evidence (0.5; E2, Season 3 rulebook, ruled 2026-10-08).** Two or more sources may together
  seat a compound rung that no one of them meets in full. All six conditions must hold:
  1. Each passage is the person's own act or own words and passes V1, V2, V3 and V5 as for a chair. A
     vote also passes the V4.1 vote ladder.
  2. Each clause of the rung is met **positively** by at least one passage, coded `clause-shaped` (or
     `chair-shaped`), with a verbatim `provision_quote` and the clause in `clause`. Ruling out another
     rung meets no clause (above).
  3. No passage meets a clause of a different rung on the same side. Otherwise → BLANK
     `adjacent-chairs`.
  4. No passage contradicts another. Otherwise → V5 `superseded-by-later`, or BLANK
     `record-vs-statement-conflict`.
  5. `rests_on` lists every passage used, from **at least two independent sources** (V6
     "Independent"). The reasoning maps each source to the clause it meets.
  6. The tier is always `single-source`. Code computes it: a `clause-shaped` passage never counts
     toward `corroborated`.
  - If a clause stays unmet, the row is still BLANK `compound-partial`.
  - A rung with one clause cannot be met jointly. A passage that meets its one clause is
    `chair-shaped`.
  - The spec's worked example (gold round 19) is not named here, for the same reason as H13–H17.

**Good (calibration A1).** A prime-sponsored bill that *is* "a moratorium on new data centres until the
utility commission reports". Rung 1 is a moratorium. → `chair-shaped`.

**Good [real].** J. Stuart Adams / `trans-athletes`. He led the 2022 Senate vote to override the
governor's veto of HB11, a single-subject bill barring transgender girls from girls' school teams.
S1 rung 4: "require transgender athletes to compete only on teams matching their biological sex
assigned at birth."
- The instrument's operative content is rung 4.
- Rung 5 (a total ban from all sport) is excluded by the bill's own text.
- → `chair-shaped`. (Check under V5: the act is in-term.)

**Hard [real].** Blake Moore / `ukraine-support`. Yea on H.R. 8035, a Ukraine-specific supplemental
appropriation, plus his statement that it is "squarely in our national interest".
- The bill is single-subject enough (Ukraine aid) → `chair-shaped` for *continuing aid*.
- 0.5: apply the single-subject test first. Check whether any operative part (for example money to
  replenish U.S. stocks) is evidence for another served topic, such as `defense-spending`. If one is,
  the bill is `multi-subject`.
- The rung-2 vs rung-1 boundary is "current levels" vs "increase". The coder must check that the
  supplemental's size and the rung's magnitude line up.
- If the annex does not settle whether a supplemental is "current level", code BLANK
  `direction-only`. **This is the example to rule on for the annex.**

**Hard [real].** Burgess Owens / `redistricting`: a filed federal lawsuit arguing the Elections Clause
gives map-drawing "exclusively to state legislatures". → `record` (Q8), and the claim in the
complaint is itself the position (a substantive claim, not a procedural one). It is `chair-shaped` if rung 5 says "legislature alone draws the
maps". The coder quotes the complaint's claim as `provision_quote`.

**Bad [real] — the omnibus trap.** Mike Kennedy / `school-vouchers`, published as rung 5 (universal
vouchers). The basis is a Yea on the One Big Beautiful Bill Act (July 2025), a reconciliation bill
covering taxes, Medicaid, immigration enforcement and more, one part of which created federal
tax-credit scholarships.
- → `multi-subject`. His vote proves nothing about the scholarship clause on its own.
- A tax-credit scholarship is also not "funding follows the student to any school". → `adjacent`
  on V2 as well.
- The row needs his own words tying the vote to that clause, **and** a rung that matches the clause.
  Otherwise → BLANK.

**Bad [real].** Blake Moore / `medicare/aid` and `healthcare`: the same OBBBA vote used as the basis
for two further rungs. → `multi-subject`, both times. The statements in those rows ("sound policy",
defending work requirements) are about work requirements, a narrower clause than either rung. →
`adjacent`.

**Bad (calibration R1).** No on a rebate deal the member disliked. It rules out one end and names no
chair. → `direction-only`.

**Bad (calibration R6).** "Morally wrong… hateful and divisive." It is verbatim and attributed. →
`rhetorical`.

---

### V5 Time — *does it describe the person's position now, in this role?*

| Value | Definition |
|---|---|
| `in-term` | **The evidence counts.** An act or the person's own words from any time in their life: this office, an earlier office at any level of government, a campaign, or a job before politics (ruling 2026-12-24). The name of the value is older than the rule; it does not mean "this term". |
| `pre-seating` | **Judges only:** a record from a lower court (see the rule below). For everyone else this value is no longer used. |
| `superseded-by-later` | A later passage from the same person, on the same question, conflicts with this one. |
| `undated` | No date can be established. |

**Rules**
- **Whole life, newest first (ruling 2026-12-24, Chris Andrews).** "earlier positions is fine but we prioritize
  their most recent actions/words. the point of this research is to find evidence of their actions/opinions on
  these topics across their life, but prioritize the most recent that likely show how they currently are on that
  topic." (spelling corrected). In practice:
  1. **Read everything, newest first.** Never drop a passage, and never leave a person blank, because it comes
     from another office, another level of government or an earlier year. A state vote counts for a member of
     Congress, a legislator's vote for a governor.
  2. **When two passages conflict, the newer one governs.** The older one is `superseded-by-later`. They
     conflict only when the newer one acts on the **same thing in the other direction**, takes the older one back,
     or when the person says their view changed. Landing on another rung is not a conflict by itself.
  3. **Newer evidence that names no rung does not erase older evidence that does.** A 2025 vote on a
     neighbouring matter leaves a 2019 vote for a named limit standing. The older act then seats the chair.
  4. **A newer, milder act does not cancel a stronger one.** With no conflict, the furthest-act rule decides. A
     person who backed a full ban and later voted for a partial one has not shown a change of mind. The same holds
     when the newer act sits on the middle rung: on `gun-policy`, a rung 5 vote and a newer rung 3 vote give rung 5
     (Chris Andrews, 2026-12-24). Acts on both sides of the middle, with no conflict, stay BLANK `adjacent-chairs`.
     A topic ruling that names a pair of acts (the gun-policy licence rule, for rungs 3 and 4) still applies. The
     reasoning names both acts and their years.
  5. **Every other test still applies** to an older act: attribution, shape, the vote ladder (V4.1), the
     near-unanimous and multi-subject gates, and proof that the person held that office on that date. A local
     ordinance or resolution still supports and never seats alone (V2).
  6. **Say when and where.** The reasoning gives the year, and the office held then when it is not the current
     one ("as a state senator in 2019").
- **Code still sends some of these rows to a person.** CONFIRM flags `record-before-term`,
  `prior-service-unverified` and `statement-out-of-cycle`. They mean "check the date, the office and that
  nothing newer conflicts", not "this does not count".
  - **[real]** John Kavanagh / `school-vouchers`: co-sponsored and voted for AZ HB 2853 (2022) in the
    House; a State Senator since 2023. → `in-term`; code the act on its content.
  - **A judge's record on a lower court** (ruling 2026-10-01) is `pre-seating`: a trial court and
    an appellate court are different offices with different levers. It counts for the current seat
    only when the rung's lever is the same at both courts — an opinion that shows the judge's method
    of interpretation, or the judge's own sealing or access practice — and the coder names that lever
    in the note.
  - **Candidates too.** A candidate is coded on their whole life in the same way. Earlier legislative service
    comes from `essentials.legislative_service` (CA_0296); CONFIRM checks it.
- `superseded-by-later` passages are coded but cannot support the chair. The newest evidence governs.
- A person's position change is not an error. The closed season keeps the old chair.
- `undated` statements cannot support a chair. `undated` records are looked up (the instrument has a
  date).

**Hard [real].** Blake Moore / `redistricting`: co-chair of the Better Boundaries campaign in 2017,
before he was elected in 2020. Campaign work is not a vote, so this is not a pre-seating vote. But it
is 9 years old, and the source is Wikipedia (V3 `not-evidence`). Find his own recent words; the 2017
role alone → review.

**Hard [real].** Celeste Maloy / `same-sex-marriage`: in a 2023 candidate debate she said she "would
have voted yes" on the Respect for Marriage Act. → `own-words`, `statement-answer` (an answer to a moderator's question in a debate; if the only source is an article paraphrasing it, `statement-other`), pre-seating by
construction (she was a candidate). A hypothetical vote on a named instrument is a strong statement:
the instrument's **operative** content is the position. The RFMA's operative section is marriage
recognition; its religious section saves protections that already exist, so it does not show that she
insists on a carve-out (V4.1: the operative section governs). → Season 2 rung 2, "the same benefits
and protections as any other marriage", unless her own words stress the religious exemption (ruling
2026-10-01). It is `in-term` for the campaign that seated her. Note: the served ladder changed between
Seasons 1 and 2, and her Season 2 value differs. Re-code it against the served S2 rung text; do not
carry the S1 reading forward.

---

### V6 Chair — *which rung does the surviving evidence establish?* (row level)

**Values:** `1`–`5`, or `BLANK` with exactly one reason:

| BLANK reason | Use when |
|---|---|
| `no-evidence` | No passage survived V1–V5. |
| `direction-only` | The surviving passages separate the sides but not the rungs on one side. |
| `adjacent-chairs` | Surviving passages establish two different rungs (stance-program R4). |
| `compound-partial` | The best rung is compound and only some of its clauses are evidenced. |
| `record-vs-statement-conflict` | The record and the statement point to different rungs, and the record is not itself chair-shaped. |
| `scope-unavailable` | This level is **not asked** this topic or rung: a named exclusion (no `compass_topic_roles` row for the level, or the annex rules the office out). Normally dropped before coding. Since 2026-10-06 the lack of a lever alone is **not** this reason: own words can still seat the chair (V2 "No-lever level"). |

**Rules**
- **`rests_on`** lists the snapshot IDs whose passages establish the chair. At least one is required
  for a numeric chair. Each must be `chair-shaped`, or `clause-shaped` under joint evidence (V4.2).
- **Reasoning:** 1–3 sentences that name the instrument or quote the words, and that cite the rung by
  its **text**, not by its number.
- **One instrument can establish chairs across a whole body** (calibration A4) — but only after a
  cohort pass shows the members are not being separated by language that separates nobody.
- **Party inference is a bad code** wherever it appears.
- **Evidence tier (ruling 2026-10-06, Chris Andrews; option C).** One chair-shaped source is enough to
  seat a chair, but the voter sees how much evidence stands behind it. The tier is **computed by code
  from the row's `rests_on`, never coded**:
  - `corroborated` — at least two **independent** sources in `rests_on`, each of which on its own
    supports the chair (its passage is `chair-shaped` for that rung, or, for a vote, passes the V4.1
    vote ladder for it).
  - `single-source` — anything else that seats a chair.
  - **Independent** means a different instrument (record passages on one instrument are one source —
    the instrument group of V3), or a different occasion of the person's own words. Two reports of one
    statement, or news repeating one press release, are one source (principle 6).
  - **Two statements on one day (ruling 2026-10-06, Chris Andrews).** A date is not an occasion: a
    debate answer and a questionnaire on the same day are two occasions. Two same-day statements count
    as two sources only if (1) both are the person's own words on a first-party page, not news or a
    pointer; (2) they are on different snapshots; and (3) their texts do not overlap — one page does
    not reprint the other's words. News on that day adds no source.
  - _owed:_ whether the person's own explanation of a vote counts as a second source for that same
    vote, or as the same act. Until ruled, it is the same act (one source).
  - A tier never upgrades a blank: two `direction-only` sources are still BLANK `direction-only`.
  - A `clause-shaped` passage is not a source for the tier: it does not support the chair on its own.
    A chair on joint evidence (V4.2) is `single-source`.
- **Evidence basis (ruling 2026-10-06, Chris Andrews; option B).** Computed by code, never coded, from
  `compass_topic_roles.evidence_basis` for the topic at the seat's level (CA_0302): `record` (the
  level holds a lever) or `own-words` (it holds none). It is not shown to voters: they see the sources
  (the evidence chain). It splits the reliability strata — a certification measured on `record` rows
  never covers `own-words` rows — and an own-words chair goes to review until its own stratum is
  certified. A chair from own words is compared with the voter's view like any other chair.

**Good (calibration A3).** A council appointee's vacancy-application packet, published by the city,
answers the ladder's question in his own words. It matches one rung clause for clause. → that rung.

**Hard [real].** Celeste Maloy / `social-security`. Her 2024 voter-guide answer supported "gradually
raising the retirement age"; in 2026 she said "everything's on the table", including lifting the cap.
- The first statement is benefit-side only.
- The second is `rhetorical`: "on the table" is not a position.
- S1 rung 3 ("small adjustments to **both** benefits **and** taxes") is compound.
- → BLANK `compound-partial`. Rung 4 is not established either: "raise the retirement age" is
  one clause of rung 4, and "reduce benefits for higher earners" is unevidenced.

**Hard [real].** Burgess Owens / `social-security`: co-sponsored the Social Security Fairness Act
(repealed WEP/GPO, a benefit expansion for a specific group) and said lawmakers "must be willing to
reform" the program.
- The Act increases benefits for one group and has no tax side.
- Rung 3 is compound (benefits and taxes); rung 2 is "increase benefits modestly **while** raising
  taxes on higher earners".
- → BLANK `compound-partial`.

**Bad [real] — party inference.** Celeste Maloy / `trans-athletes`. Basis: "voted with the Republican
caucus on this party-line vote. She has not expressed any dissent." Neither cited source is the roll
call.
- → Every passage fails V1 (no own act in the snapshot), and the reasoning uses the caucus as evidence.
- → BLANK `no-evidence`. The right fix: fetch the Clerk's roll call for H.R. 28 (2025), which is
  single-subject and `chair-shaped` for rung 4. It would then be a good example.

**Bad [real].** Mike Kennedy / `voting-rights`. The SAVE Act requires documentary proof of citizenship
to *register*. S1 rung 4 is "require photo ID for **voting** and regularly update voter rolls". Proof
of citizenship at registration is a different clause. → V2 `adjacent`, V6 BLANK `no-evidence` (or the
annex adds a rung that names it).

---

## Part B — Quote variables

These variables apply to every **candidate quote** the collector surfaces, for Read & Rank and for the
"Why this position?" citation.

### V7 Tier — *what does the quote commit the speaker to?*

The vocabulary is the on-the-record evidence program's.

| Value | Definition |
|---|---|
| `lever` | It names a means that passes **both** T1 and T2, below. |
| `direction` | A contestable lean whose means fails T2 ("remove regulations", "be tougher on…"). |
| `none` | A shared goal, a diagnosis, a record or accomplishment, a complaint, biography, a slogan. |

**The lever tests (Q5, ruled 2026-09-25).** Name the goal the quote serves, then apply:

- **T1, the opponent test:** could a candidate *who holds the same goal* reasonably choose a different
  means? If not, the "means" is the shared goal phrased as an action → `none`.
- **T2, the accountability test:** could a voter later check whether the person *did it*? If not, the
  means is too vague to hold anyone to → `direction`.

A quote is `lever` only if it passes both. When the lever names a specific instrument (a law, a rule,
a program, an agency action, a waiver, a budget line), also set `v7_flag = "lever-named"`. That tag
is useful for display and for chair evidence; it is not required for rankability.

This settles the disagreement between PRINCIPLES.md:139 ("build shelters" is a lever) and the
decomposition spec (broad actions are not instruments):
- "Build shelters" passes T1 (an opponent can prefer housing first) and T2 (shelter beds can be
  counted) → `lever`.
- "Build more housing", where every candidate says it, fails T1 → `none`.
- "Triple housing construction" fails T1 (a target on a shared goal) unless the passage names how →
  `none`.

T1 is relative to the question and the race, not to the words. The coder uses the other candidates'
passages when the collector supplies them; otherwise it sets `v7_flag = "lever-unclear"`.

**Graded examples [real, `essentials.quotes`, Steve Hilton unless noted]**

| # | Quote (short) | T1 | T2 | Code |
|---|---|---|---|---|
| 1 | "repeal the low-carbon fuel standard… change the refinery regulations" | yes | yes | `lever`, `lever-named` |
| 2 | "a waiver from the Medicaid IMD rule that stops any institution with more than 16 beds…" | yes | yes | `lever`, `lever-named` |
| 3 | "instructing the California Department of Geologic and Energy Management to… issue permits" | yes | yes | `lever`, `lever-named` |
| 4 | "it is illegal to live and camp on the streets. We need to enforce the law… drug treatment… cannot be a choice" | yes (vs Becerra's "Housing First approaches… paired… with treatment") | yes | `lever` |
| 5 | "If a community doesn't want a data center, there shouldn't be someone forcing that data center in there" | yes (vs state siting authority) | only if the passage says how (e.g., a local veto) | `direction` as quoted |
| 6 | "We could get that back by removing regulations" (AI) | yes | no — which regulations? | `direction` |
| 7 | "Government's role is to facilitate rather than provide…" (childcare) | yes | no | `direction` |
| 8 | "common sense on climate change, not ideology" | — | — | `none` |

⚠ **Two currently selected Read & Rank quotes code as not rankable** under this rule:
- climate-change: #8;
- economic-development: "California's policy regime should be unequivocally on the side of job- and
  wealth-creators" → `direction`.

A quote re-audit should review them. This codebook does not change them.

**Good (lever).** "We must build much more housing. That includes… deed-restricted affordable,
market-rate, social housing, and shelters." (PRINCIPLES.md). The second sentence names the means, so
keep both sentences in the quote.

**Hard [real, tier_gold_v1].** "I actually really believe in shelter and shelter is an urgent
response. We've tripled the number of shelter beds…" The labeler wrote: "a mix of record and beliefs.
I'm saying lever, but I'm not sure." Under the test: "shelter as the urgent response" is a means an
opponent (housing-first) rejects → `lever`. The "tripled beds" clause is record → it does not add to
the tier.

**Hard [real, tier_gold_v1].** "I've… created the first real performance data… on our homelessness
system." The labeler hesitated between direction and lever. Under the test: "manage by performance
data" is a means few would reject → `direction`.

**Bad → none [real, tier_gold_v1].** "We only have a third of the shelter that we need…" A diagnosis.
The labeler: "more complaining" than proposing. → `none`.

### V8 Quotable — *may this quote be shown?*

`yes`, or one or more reason codes. The codes are the `audit-quotes` check IDs, so the two systems
share one vocabulary.

| Code | Meaning (full rule in `audit-quotes/CHECKS.md` §4) |
|---|---|
| `not-forward` | Record or retrospective, not what they would do. |
| `is-attack` | Attacks a person rather than a policy or office. |
| `off-question` | Does not answer the ranking question (not the topic label). |
| `misleading-verbatim` | Word-for-word, but the cut changes the meaning in context. |
| `source-not-an-answer` | Curator-extracted from a passage that was not an answer to this question. |
| `deid-dishonest` | The blind version changes the position, or hides a load-bearing identity. |
| `non-differentiating-goal` | V7 = `none` because of a shared goal. Flag for a human; do not gate. |

**Rules**
- The quote must be verbatim in its snapshot. That is a code check, not a coder judgment.
- Trimming follows `publish-quotes/EDITORIAL.md`: marked cuts `…`, inserts `[ ]`, no reordering, no
  cut of a load-bearing qualifier.
- A quote can be quotable for the "Why this position?" citation and still not rankable in Read & Rank.
  Rankable needs V7 = `lever` (and a certified quote stratum before any auto-promotion).

---

## Part C — Per-topic annex (template + one example)

One file per open-season topic: `docs/codebook/annex/<topic_key>.md`. Written against the **served**
revision. A new revision gets a new annex version.

**Template**

```
# <topic_key> — served revision <id> (Season N)
Orientation: standard | inverted | off-axis — one sentence why.
Levels with a lever: federal / state / local / school — records and own words count here
Asked at: every level unless excluded (compass_topic_roles); a level asked but not listed above is own words only
Synonyms: statute or program names the state uses for this topic (e.g. "Medical Assistance Program" for Medicaid in Maryland)
Per rung:
  <n>. "<rung text>"
     Operative clauses: [a] … [b] …
     Establishing evidence looks like: …
     Levels that hold a lever: …
     Known chair-shaped instruments: …
     Commonly confused with rung <m> because …
Hard cases: …
```

**Example:** [`annex/school-vouchers.md`](annex/school-vouchers.md).

---

## Part D — Hard-case register

Every row where the coders split, or where a person's blind answer differed from their final one,
adds an entry here: situation → code → rule → gold item ID. Items listed here are
`excluded_from_cert` (leakage).

| # | Situation | Code | Rule | Source |
|---|---|---|---|---|
| H1 | Yea on a reconciliation bill that contains the clause | V4 `multi-subject` | V4.1 | [real] Kennedy / school-vouchers |
| H2 | Party-line vote given as the only basis, and no roll call in the sources | V1 fail; BLANK `no-evidence` | 0.2, V6 | [real] Maloy / trans-athletes |
| H3 | Scorecard beside a quote that points the other way | V3 `not-evidence` | V3 | [real] Moore / climate-change |
| H4 | A hypothetical vote on a named bill, said as a candidate | `statement-answer`, the instrument is the content | V5 | [real] Maloy / same-sex-marriage |
| H5 | A compound rung with one side evidenced | BLANK `compound-partial` | V4.2 | [real] Owens, Maloy / social-security |
| H6 | A child tax credit coded on a childcare-provider rung | V2 `adjacent` | V2 | [real] Moore / childcare |
| H7 | A filed lawsuit as the position | `record`; the substantive claim must match the rung (Q8) | V3 | [real] Owens / redistricting |
| H8 | A signed pledge | `statement-answer` (Q8), limited shape | V3 | [real] Moore / taxes |
| H9 | "Shelter is the urgent response" + a record | V7 `lever` | V7 T1+T2 | [real] tier_gold_v1 |
| H10 | "Remove regulations" with none named | V7 `direction` (fails T2) | V7 T2 | [real] Hilton / ai-regulation |
| H11 | Local-control principle without a mechanism | V7 `direction` | V7 T2 | [real] Hilton / data-centers |
| H12 | A bill that forbids another level of government to act (preemption) coded as the rule itself | V2 `adjacent` | V2 | [real] Durazo / voting-rights (SB 1174) |
| H13 | A declared right with no stated limit coded as the "no limit" rung | V4 `direction-only` | V4.2 "Silence is not a clause" | gold round 5 (item withheld; coded before this entry) |
| H14 | A chair reached by excluding every other rung, with the remaining rung's clause unmatched | BLANK `direction-only` / `compound-partial` | V4.2 "Ruling out the other rungs" | gold round 5 (item withheld; coded before this entry) |
| H15 | A news sentence that reports the person's vote or authorship, coded as a `record` | the quoted words → `statement-other`; the reported act → context only, `needs_source` | V3 "A record reported only by news" | gold round 14 (items withheld; coded before this entry) |
| H16 | A study directive whose findings or stated objective endorse a side, coded `no-evidence` | BLANK `direction-only` (a study with no stated outcome stays `no-evidence`) | V4.1 "A study directive that states its goal" | gold round 15 (item withheld; coded before this entry) |
| H17 | An emissions limit coded as `climate-change` rung 1 ("a shift to clean energy") | BLANK `direction-only`; a renewable-procurement standard with dates stays rung 1 | V4.2 "The rung's object is a clause" | gold round 17 (items withheld; coded before this entry) |
| H18 | A Yea on a bill with another operative part that is evidence for a different topic (IN HEA 1608: K–3 human-sexuality instruction beside parental notice) | V4 `multi-subject` → BLANK `direction-only` | V4.1 "The single-subject test" | [real] EGI decision record 2026-10-14, Q3 (four Indiana rung-4 rows) |

---

## Part E — Coder output schema (`labels/coder-N.json`)

```json
{
  "codebook_version": "0.6",
  "coder_slot": 1,
  "rows": [
    {
      "politician_id": "uuid",
      "office_id": "uuid",
      "topic_id": "uuid",
      "served_revision_id": "uuid",
      "passages": [
        {
          "snapshot_id": "uuid",
          "v1_attribution": "own-words | own-act | third-party-characterization | namesake-unclear",
          "v2_relevance": "on-question | adjacent | off",
          "v3_class": "record | statement-answer | statement-other | not-evidence",
          "date": "YYYY-MM-DD | YYYY-MM | YYYY | null",
          "v4_shape": "chair-shaped | clause-shaped | direction-only | multi-subject | procedural | study-directive | near-unanimous | rhetorical | off-axis",
          "v5_time": "in-term | pre-seating | superseded-by-later | undated",
          "instrument": "H.R. 8035 (118th) | null",
          "provision_quote": "verbatim operative text from this snapshot | null",
          "note": "≤ 1 sentence",
          "record_kind": "vote | sponsor | author | other-act | null",
          "actor_quote": "verbatim span showing this person acted | null",
          "tally_quote": "verbatim vote count text | null",
          "clause": "the rung clause this passage meets, in the rung's words — clause-shaped only | null"
        }
      ],
      "v6_value": 4,
      "v6_blank_reason": null,
      "rests_on": ["snapshot uuid"],
      "reasoning": "1–3 sentences; names the instrument or quotes the words; cites the rung by its text",
      "needs_source": ["e.g. Clerk roll call, H.R. 28 (119th), final passage"],
      "quotes": [
        {
          "snapshot_id": "uuid",
          "text": "verbatim span",
          "v7_tier": "lever | direction | none",
          "v7_flag": "lever-named | lever-unclear | null",
          "v8_quotable": true,
          "v8_codes": []
        }
      ]
    }
  ]
}
```

**Invariants (code-checked):**
- `v6_value` is null **iff** `v6_blank_reason` is set.
- A numeric `v6_value` requires `rests_on` to have at least one entry, and every entry must be a
  passage whose V1–V5 values all allow a chair (`chair-shaped`, or `clause-shaped` under joint
  evidence).
- (0.5) A `clause-shaped` passage requires a non-empty `clause` and `provision_quote`; any other
  passage leaves `clause` null. If `rests_on` cites a `clause-shaped` passage, it must span at least
  two sources: one per instrument for a record, one per snapshot otherwise.
- Every `provision_quote` and every quote `text` is verbatim in its snapshot.
- Every value is from the lists above.
- A `record` passage (`v3_class = "record"`) requires `record_kind`. Per instrument group (all
  `record` passages of the row on one `instrument`), at least one passage carries a non-empty
  `actor_quote`, and a group that is a `vote` has at least one non-empty `tally_quote` (ruling
  2026-09-26). `actor_quote` and `tally_quote`, when present, are verbatim in their snapshot.
