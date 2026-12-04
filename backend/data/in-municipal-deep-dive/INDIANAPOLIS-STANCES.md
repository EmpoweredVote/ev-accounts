# Indianapolis stances — the record source, and the plan to finish

**Written 2026-12-03, after `CC_0586`/`CC_0587` merged (#1744).** Read this with
[`places/18097-indianapolis.json`](places/18097-indianapolis.json), which holds the per-place
reading, and `PROGRAM.md` for the programme's method.

Status: the batch is open at `backend/data/stance-research/2026-12-03-indianapolis/` with
**3 rows the gate rejected and 57 blanks**. This file exists so the next session does not have to
rediscover why, or find the record source again.

---

## Where it stopped, and why

`stance-gate` rejected all three scored Hogsett rows with **`record-no-instrument`**: record
evidence must name a bill, act, ordinance or recorded vote, and news coverage names the programme
("Streets to Home Indy") and the dollar figure but never the ordinance. The rows were left flagged
rather than edited, because editing a row to clear a gate finding is the thing the gate exists to
stop.

That is now fixed as a sourcing problem: **Indianapolis publishes its whole council record over a
public JSON API, no key.**

---

## 🟢 The council proposal API — verified working 2026-12-03

`indy.gov` is a JS shell over a workflow app. The app's form definition lives at
`/api/v1/workflow/{workflow_id}`, where the id comes from the `workflow_id` attribute on
`<div id="app">` in the page HTML. For the proposal search:

```
workflow_id = 89e1109f-eb67-4e0c-9cb9-40a51bb85c9d
  from https://www.indy.gov/workflow/city-county-council-proposals
```

That document names three endpoints. **All three are GET and need no key.**

| endpoint | params | gives |
|---|---|---|
| `/api/v1/indy_find_proposals` | `year`, `proposal_number`, `ordinance_number`, `proposal_type`, `councillor`, `committee`, `initiator`, `keywords` | the search; returns full records, not stubs |
| `/api/v1/indy_proposal_details` | `id` | one proposal |
| `/api/v1/indy_proposal_document` | `id`, `name`, `type`, `content_type` | the PDF itself |

🔴 **`councillor` is a SPONSOR search by last name, and it is the high-value query.** One call per
councillor per year returns every proposal they sponsored — 20 to 30 rows for a working member.

A record, in full (real response, trimmed):

```json
{
  "id": 19218,
  "proposal_number": 273,
  "ordinance_number": 11,
  "proposal_type": "Fiscal Ordinance",
  "introduced": "2025-08-11",
  "status": "Cancelled Business",
  "committee_name": "Administration and Finance Committee",
  "initiator": "Office of Finance and Management",
  "digest": "approves an additional appropriation totaling $20,000,000 in the 2025 ...",
  "sponsors": "Councilor Nielsen\nCouncilor Boots\nCouncilor Lewis\nCouncilor Osili",
  "action_list": [
    { "action_date": "2025-10-06", "action_description": "Adopted 24-0-1", "action_type": "Council" }
  ],
  "document_list": [
    { "id": 19218, "name": "PROP25-273", "type": 1, "content_type": "application/pdf",
      "content_link": "/api/v1/indy_proposal_document?id=19218&name=PROP25-273&type=1&content_type=application%2Fpdf" }
  ]
}
```

This single record carries everything the gate wants: the **instrument**
(`Fiscal Ordinance No. 11, 2025`, `Proposal No. 273, 2025`), the **recorded vote with its tally**,
the **sponsors by name**, and the **PDF** to quote verbatim from.

---

## 🔴🔴 The finding that changes the plan: the council votes unanimously

Measured over two sponsor searches (Nielsen 2025, Boots 2026, 50 proposals):

```
Adopted 25-0 · Adopted 24-0 · Adopted 22-0 · Adopted UVV (unanimous voice vote) · Adpoted 25-0 [sic]
```

Rule **C46** (spec §4.12): a cited vote needs **10% or more of the votes against**, or it is not a
position. The small-body exception is for bodies of **10 or fewer** voting members; the
City-County Council has **25**, so it does not apply.

▶ **So almost no Indianapolis council vote is chair evidence.** Do not build the plan on roll
calls. Build it on **sponsorship** (C37: sponsorship evidences the bill *as filed*, not as amended
or enrolled), with the digest and the PDF as the cited text.

⚠ Two parsing traps in `action_description`, both real: the typo **"Adpoted"**, and **"UVV"** for a
unanimous voice vote, which has no numbers at all. Any tally parser must tolerate both and must
never read "Adopted" with no numbers as a contested vote.

⚠ A proposal's `status` can be `Cancelled Business` — introduced, then dropped. Read `status` and
`action_list` before treating a sponsorship as a live position.

---

## 🔴🔴 Measured 2026-12-03 over the whole corpus: most "sponsorship" is not a position

The index is built (`backend/scripts/indy-council-record.mjs`, cache in the batch's
`record-cache/`). Over **1,194 distinct proposals, 2024–2026**, sponsorship splits like this:

| class | count | can it seat a chair? |
|---|---|---|
| `administrative-rezoning` | **414** | 🔴 **No.** |
| `initiated-ceremonial` | 56 | 🔴 No. |
| `co-sponsored` | ~600 | ⚠ Weak on its own. |
| `initiated-substantive` | ~34 | 🟢 Yes — this is what C37 is about. |
| `contested-vote` (clears C46) | **22** | 🟢 Yes. |

Three findings behind that table, each of which would have produced confabulated stances:

- 🔴🔴 **A solo-sponsored `Rezoning Ordinance` initiated by the Metropolitan Development
  Commission is district housekeeping, not a position.** The district's councillor is attached to
  every parcel in their district **as a matter of procedure**. This is the whole reason Maggie
  Lewis shows 433 "sponsorships" (290 of them rezonings) and Vop Osili 245 (123 rezonings).
  Reading those as a housing or land-use stance would invent a position nobody took.
- 🔴 **Most councillor-initiated proposals are courtesy resolutions** — "recognizes March as
  Women's History Month", "congratulates the Bears Girls Basketball Team". 56 of the 90
  councillor-initiated items. A courtesy resolution is not a chair on any compass topic.
- 🔴 **Every Fiscal Ordinance carries the same four-name finance block**
  (`Nielsen · Boots · Lewis · Osili`), by committee role, not by choice. A name in that block is
  not evidence that the member holds the position.

▶ **So the usable record evidence is 0 to 11 items per member**, and six members have **none**:
Nick Roberts, Shaila Mulholland, Jaclyn Fries, Josh Masquelier, Paul Annee, Michael Dilk. For
them the record is closed — a blank with that reason is finished research, not a gap, and the
only other route is their own words (the indy.gov biographies).

The index carries `evidence_class` per row, so research reads the classified list, never the raw
sponsor count. 🔴 **Never quote a member's raw proposal total as a measure of their record.**

## 🔴🔴 Two Browns sat at once — the API cannot tell them apart

The doc previously read as though Ali Brown had already left. She had not: **Ali Brown sat as
Councilor, District 10 until 2026-09-10**, alongside **Jesse Brown (District 13)**, so they
overlap across the whole 2024–2026 window. `sponsors` carries only the surname, and one real
proposal's sponsor block is literally `"Councilor Brown\nCouncilor Delaney\nCouncilor Brown"`.

Two disambiguators, in order of cost:

1. 🟢 **`initiator` carries the FULL name** — `"Councilor Ali Brown"`, `"Councilor J. Brown"`. Free,
   already in the search response, and it settles every proposal a Brown *initiated* — which is
   the only Brown sponsorship that is strong evidence anyway.
2. The **PDF cover sheet** names the sponsor with an initial (`SPONSOR: Councilor A. Brown`) and
   the initiator in full (`Initiated by: Councilor Ali Brown`). Needed only for co-sponsorships.

🔴 The index labels every Brown row `initiator-confirmed`, `shared-surname-other-initiator` or
`shared-surname-unresolved`. **It never guesses.** Jesse Brown's run must resolve his unresolved
rows from the PDFs before any of them is cited.

⚠ The PDF cover sheet is the bill **as filed** and can name **fewer sponsors than the API**, which
carries co-sponsors added later. C37 is about the bill as filed, so the PDF wins.

⚠ Also measured: the predecessor in District 11 was **Crista Lee Wells** (left 2026-10-31) and in
District 10 **Ali Brown**; neither surname collides with a sitting member other than Brown.

---

## The plan to finish

The scope, re-measured from the bundle (never from a `compass_topic_roles` count):
**34 politicians × 60 local topics = 2,040 rows.** 24 of the 60 are own-words-only at local level
(no lever) and can be seated only from the person's own statements; 36 carry a real lever.

Operator decisions already taken, 2026-12-03:
- Scope is **Mayor + 25 council + 8 row officers**, in district order, Mayor first.
- **Stances only, no quotes.** The on-the-record checkout is not on this machine, so the canonical
  quote rules cannot be read, and the skill says to stop rather than use remembered ones. Every
  quote field stays blank.

**Step 1 — build a sponsorship index, once. ✅ DONE 2026-12-03.**
```bash
node backend/scripts/indy-council-record.mjs --self-test     # tally parser, 15 cases
node backend/scripts/indy-council-record.mjs \
  --roster backend/data/stance-research/2026-12-03-indianapolis/record-cache/roster.json \
  --out    backend/data/stance-research/2026-12-03-indianapolis/record-cache \
  --years  2024,2025,2026            # add --from-cache to re-classify without re-fetching
```
78 API calls, 1,801 sponsor rows, 1,194 distinct proposals, cached under `record-cache/raw/` with
the classified result in `record-cache/sponsorship-index.json`. Research reads that file.
- 🔴 `year` is **required**. Omitting it returns **zero rows under a clean HTTP 200**.
- The script runs three positive controls before it indexes anything (a surname nobody holds must
  return 0 rows; two real surnames must return different id sets; every row must name the queried
  surname) and exits 1 if any fails. The tally parser has its own 15-case self-test, watched
  failing on a tamper before it was trusted.
- ⚠ Match on the DB's `last_name`, and check the hit: `sponsors` is free text
  (`"Councilor Nielsen"`). See the two-Browns section above — the index labels, never guesses.

**Step 2 — re-research the three rejected Hogsett rows. ✅ DONE 2026-12-03. `record-no-instrument`
is gone (high=0), but NOT the way this plan expected.**

🔴🔴 **The council API does not unblock the Mayor. There is no instrument to cite.** Measured:

- All **38** proposals initiated by the Office of the Mayor, 2024–2026, are **personnel
  appointments** (plus one technical amendment on the definition of confidential employees). None
  of them touches any of the three topics.
- The **only** homelessness instrument in three years is **Fiscal Ordinance No. 11, 2025**
  (Proposal No. 273, 2025, adopted 24-0-1). It is initiated by the Office of Finance and
  Management, sponsored by the four-name finance block, **does not name the Mayor**, and its
  $20,000,000 covers "homelessness initiatives and the design of public infrastructure
  improvements" — not the $2.7m Streets to Home allocation the news describes. Citing it for
  Hogsett would be a one-way inference.
- 🔴 **Its PDF is a scan from a RICOH MP 6503 copier with no text layer** — `pdftotext` yields
  zero bytes. A scanned proposal cannot carry a verbatim snippet, so it cannot be a cited source
  under the evidence contract at all. Check for a text layer before planning to quote a PDF.

▶ So the three rows were re-researched from scratch, not patched. The honest evidence is
**`statement`** — Hogsett's own words presenting his budget — and the rows now rest on passages
fetched with `curl` and verified present:

| topic | value | why |
|---|---|---|
| `homelessness-response` | **2** | His own 2026 budget address names a $2.7m city allocation already spent on phase one and a further $10m in the same package, while most departments were cut ~4%. New money to expand housing and services. |
| `public-safety-approach` | **3** | Public safety exempted from the cuts, police sustained above $355m, 100 officers hired — with community-led mental health teams and MCAT sustained beside them, and the 2023 clinician-led team answering mental-health calls without an officer. Police remain the main responder; crisis teams are added alongside. |
| `homelessness` | **blank** | Closed research, not a gap. The administration houses everyone at a camp before closing it and uses no citations or criminal penalties, but then closes the area permanently to camping. Chairs 2 and 3 both fit and nothing separates them. No Hogsett words on the enforcement question exist in the sources examined. |

⚠ **Changing `evidence_type` from `record` to `statement` is only legitimate as the result of
re-research, never as a way to clear the finding** (SKILL.md rule 4). The record was searched
first, exhaustively and with controls; the type changed because the evidence changed.

🔴 **The gate was then positive-controlled**: flipping one row back to `record` on a copy of the
batch re-raised `record-no-instrument` (high=1). The clean result is a clean batch, not a check
that stopped firing.

**Step 3 and Step 4 — ✅ THE WHOLE BATCH IS RESEARCHED (2026-12-03).**
**34 people × 60 topics = 2,040 rows. Gate `high=0`.** Integrity checked: exactly one row per
`(full_name, topic_key)`, no empty reasoning, every scored row carries an `evidence_type`, and no
reasoning names a party.

▶ **NEXT STEP IS STEP 4a, not more research** — `verify:quotes` is a no-op here (no quotes), then
`verify-stance-research --dir … ` as a dry run, then `--apply` with an editor id to queue the rows.
🔴 Nothing has been pushed to the database. ⚠ The verifier fetches every cited source; two of the
four seats cite WFYI pages and one cites a **PDF**, which `verificationFetch` does extract — but
only because that PDF has a text layer.

The per-person loop, if a row ever has to be redone:
```bash
node backend/scripts/indy-person-rows.mjs  --batch <batch> --person "<full_name>" \
     --seated <seated.json> --out <rows.json>
node backend/scripts/stance-csv-upsert.mjs --dir   <batch> --rows <rows.json>
cd backend && npx tsx scripts/stance-gate.ts --dir data/stance-research/2026-12-03-indianapolis
```
🔴 Copy `full_name` **exactly** as `politicians.json` spells it — the generator refuses anything else.
🔴 For a member whose surname is shared, the generator **refuses to run** without a hand-written
`record_clause`; that guard exists because the index counts both Browns under one name.

## 🔴🔴 The 29 judges — PROBED 2026-12-04, and the answer is DO NOT RUN THE WAVE

The batch covered 34 of the 64 Indianapolis offices. The missing block is **28 Marion Superior
Court judges plus 1 Circuit Court judge**, and 8 of the 60 topics are judicial questions written
for exactly those people. That looked like the obvious next wave. **It is not.**

**1. They do not campaign, so nothing makes them state a position.** Our own data says it
(`faces_retention_vote = true`, `is_appointed_position = true`, `partisan_type = nonpartisan` on
all 28), and the Indiana Judicial Branch confirms it: Marion Superior Court judges are appointed
and then stand for **retention** — approval or rejection, **no opponent**. HEA 1033, signed
2026-03-04, added IC 33-33-49-13.8: the Marion County Judicial Selection Committee now interviews
each judge, votes on their suitability, and only those found suitable reach the retention ballot.
No opponent means no contest, no campaign and no candidate questionnaire.

**2. The ethics rule discourages the very statements the compass needs.** Indiana Code of Judicial
Conduct **Rule 4.1(A)(13)** bars pledges, promises or commitments on issues likely to come before
the court. Comment [15] does permit "statements or announcements of personal views", so it is not
a total bar — but the commentary warns in terms that **questionnaire responses may themselves be
read as prohibited commitments**, which is why judicial questionnaires are avoided.

**3. The one systematic source is explicitly biographical.** `indyjudges.org` (Indianapolis Bar
Association) carries 26 judge profiles of 1,500–3,500 characters. Every one is headed "Biography
and photo courtesy of Judge X" and is pure career history. 🔴 Its roster is **a different vintage
from ours** — it lists Gaither, Kendrick, McMath, Melton and Sheward, who hold no seat in our
data, and omits Davis, Klineman, Rogers, Ayers, Gary Miller, Rothenberg and Dietrick.
- ⚠ **Fetch it WITHOUT `curl --compressed`.** With that flag it returns **HTTP 200 and zero
  bytes**; without it, 157 KB. The same flag silently emptied chipindy.org and axios.com.

**4. The positive control found nothing.** The two judges most likely to have spoken — David
Certo (long-serving, Veterans Court, chaired the IMPD Citizens Police Complaint Board) and the one
elected Circuit judge — returned no statement of approach. Certo's searches return **Florida's**
Marion County.

▶ **The one lead worth keeping:** the MCJSC **public interviews**. Judges answer questions about
their approach on the record, in public, and the committee publishes a schedule and press
releases. If a transcript or recording exists, that is the only source that could seat a judicial
chair. Start there, not with a 29-person wave.

### 🔴🔴 The 28 "Marion Superior Court Judge" offices are RETENTION BALLOT QUESTIONS, not seats

Measured 2026-12-04 while trying to correct the Superior Court roster. **The correction was not
made, because the thing that needs fixing is not what it looked like.**

Each of our 28 offices carries its own `districts` row, and those rows are not districts:

```
label: "Marion County Superior Court Judge (Retain Osborn?)"
label: "Marion County Superior Court Judge (Retain Gary Miller?)"
label: "Marion County Superior Court Judge (Retain Klineman?)"   … and 25 more
district_type JUDICIAL · retention true · num_officials 0 · 0 races on every office
offices.normalized_position_name = 'State Trial Court Judge - Retention'
```

▶ **We modelled a retention ballot as a court roster.** One pseudo-district per judge, named after
that judge, with the judge seated into it as an officeholder
(`is_placeholder_occupancy = false`, so they DO show to voters as sitting judges).

That explains the count. The court has **35 sitting judges** by the Indiana Judicial Branch's own
directory — Civil 10, Criminal 19, Family Law 6 — and we hold 28, because 28 is however many stood
for retention in whichever year this was imported.

🟢 **Contained:** 33 offices carry a `(Retain …)` pseudo-district, **all of them in Indiana**, 28 of
them Marion. This is not a national pattern.

**Three of our 28 are not judges at all.** `Cynthia J Ayers`, `James B Osborn` and `Gary L Miller`
appear **nowhere in the entire 47-page Indiana court directory** — not moved courts, off the bench.
They are currently shown to voters as sitting Marion Superior Court judges.

**Ten sitting judges are missing from us entirely:** Blaiklock, Broadwell, Freese (Pro Tem),
Gaither, Gardner, Kendrick, McMath, Melton, Sheward, Snyder.

🔴 **Why this was not simply fixed, and what the decision is.** Seating the ten the same way means
creating ten more `(Retain X?)` pseudo-districts — propagating the ballot artifact as though it
were a seat. The real fix is a modelling decision: Marion Superior Court judges are elected
**county-wide**, so the court is one chamber of 35 seats with no per-judge district. Closing the
three departures is also not free: the directory publishes **no dates at all**, and the rules
forbid writing a vacancy span with an unknown start, so vacating them would leave three
meaningless `(Retain X?)` offices flagged vacant in the vacancy queue.

▶ **Recommended:** re-seed Marion Superior Court as one chamber of 35 county-wide seats, retire the
28 retention pseudo-districts, and seat all 35 with `term_start` NULL /
`start_precision => 'unknown'` (honest — the court publishes no dates). That is a seeding wave with
its own slot, not a one-file correction.

#### Reading that directory, if you pick this up

- 🟢 Source: `https://www.in.gov/dA/73fb234765/court-directory.pdf` — "Directory of Courts & Clerks
  in Indiana", Indiana Judicial Branch. Real text layer. Marion County is pages 28–30.
- 🔴🔴 **Use `pdftotext -raw`, NOT `-layout`.** The page is two-column, and `-layout` puts both
  columns on one physical line — a Civil Division judge beside a Criminal Division magistrate. A
  whitespace-split of those lines mis-filed the Family Law judges under a small-claims heading and
  merged two judges onto one line. `-raw` emits each column's block whole, heading first. This
  build of `pdftotext` (xpdf 4.00) supports neither `-bbox` nor the crop flags.
- 🔴 **Magistrates are not judges** and are listed in the same blocks. Match `Hon. … , Judge` only.
- 🔴 **The official directory has typos.** `Hon. Marc T. Rothenberg. Judge` uses a **period** where
  the comma belongs — a strict `, Judge` pattern reads it as a heading and mis-files the two judges
  after it. It also prints `Patiricia McMath`. ⚠ So it is authoritative for WHO, not for spelling:
  it writes `Gaughen` where both our data and indyjudges.org write `Gaughan`. **Do not "correct"
  our spellings to match it.**
- ⚠ Our `Angela Davis` is almost certainly the directory's `Angela Dow-Davis` (the only Angela in
  Marion Superior), but that is an inference, not a check.

### 🔴 A seat that looks wrong, found while probing — DO NOT FIX FROM THIS NOTE ALONE

We hold **Sheryl Lynch** on `Indiana Circuit Court Judge - 19th Circuit`. The succession appears to
be **Lynch (2015-01-01 → 2021-12-31) → Tiffany Vivo (2022, lost a special election) → Amber
Collins-Gebrehiwet (2023-01-01 → 2029-12-31)**. If that is right, the seat is roughly four years
and two holders stale.

🔴 This is from Ballotpedia, which is a **pointer, not a record** — confirm against the Indiana
Judicial Branch's own roster before writing anything, and follow the occupancy rules in
`backend/migrations/CLAUDE.md` (a dated `office_terms` row, not an edit in place).
⚠ Also note the in.gov release of 2026-09-23: the MCJSC named ten finalists for **two upcoming
judicial openings**, so the judicial roster is moving right now.

### What the whole exercise yielded: 4 seats in 2,040 rows

| person | topic | value | type |
|---|---|---|---|
| Joe Hogsett | `homelessness-response` | 2 | statement |
| Joe Hogsett | `public-safety-approach` | 3 | statement |
| Jesse Brown | `data-centers` | 3 | **record** |
| Ryan Mears | `cannabis-policy` | 3 | statement |

🔴🔴 **That is the finding, not a failure of the pass**, and it is the number to quote if anyone
asks what Indianapolis is worth. Everything else is a blank whose reason names the instruments
that were read and says why each stops short. **An empty compass is honest; a confabulated one is
a lie about a real person.**

⚠ **The eight county row officers are mostly out of scope by office, and the reasons say so by
office rather than uniformly** — the Assessor values property, the Recorder keeps land records,
the Surveyor keeps survey records and regulated drains, and so on. Two exceptions worth knowing:
the **Circuit Court Clerk administers elections**, so she genuinely holds a lever on
`voting-rights` and `ranked-choice-voting` (blank only because no statement of her own was found),
and the **Prosecutor has real charging discretion**, which is where the fourth seat came from.

🔴🔴 **That is the finding, not a failure of the pass.** The council's instruments sit at a
different grain from the compass ladders. The recurring reasons, each settled once and reused only
where the instrument belongs:

- **Vision Zero** (Proposal No. 224, 2024, 22-3, ten sponsors) sets a safety goal and a task force
  to write a plan. A plan-development directive is a refusal, not a chair (C47).
- **A whole-budget sponsorship** covers every service at once and takes no position on any one.
- **Municipal-corporation budgets** (IndyGo, the Library) are an annual duty, not a priority.
- **A confirmation vote** is a judgement about the person appointed.
- **A provision a higher law imposes** is direction-only — Osili's price-preference ordinance
  incorporates IC 5-22-15-20.9 rather than choosing it.
- **A curfew** is a prevention rule aimed at young people; it answers neither public-safety scale.
- ⚠ The temptation to watch for: McCormick's and Mowery's committees investigating the mayoral
  administration look like the accountability scale, but that question is about **police** conduct
  and these are harassment and personal conduct. Seating them there would tell a voter something
  about those two that is not what they did.

⚠ **Roughly 56% of usable proposal PDFs are scans with no text layer**, so they cannot carry a
verbatim snippet and cannot be cited at all. Check for a text layer before planning to quote one.

### Rules that will bite on this specific body

- 🔴 **Verbatim snippets must come from the real bytes.** WebFetch fabricates quotations
  (CLAUDE.md). Fetch with `curl` and read the text, or read the proposal PDF. Every cited page
  needs a **25-word contiguous verbatim** snippet in `evidence.csv`.
- 🔴 **One row per `(full_name, topic_key)`.** A re-research REPLACES that pair's rows in both CSVs.
- 🔴 **Two adjacent chairs fitting means no value.** A blank with a reason is closed research.
  "The least extreme chair the evidence allows" is a tiebreaker, not evidence.
- ⚠ **Own-words chairs are a separate reliability stratum** and stay in review unless the topic has
  passed its own blind check (passed so far: `voting-rights`, `gun-policy`).
- ⚠ Nothing auto-publishes. `verify-stance-research --apply` queues every row for human review
  (`review-all-mode`) unless `--auto-push` is passed, which is a per-run operator decision.

### Already ruled out — do not retry

- **Legistar.** Indianapolis is not a client; `webapi.legistar.com` returns
  "LegistarConnectionString setting is not set up" for `indianapolis`, `indy`, `indianapolis-in`.
- **On the Record.** `OTR_SOURCES=0` for Indianapolis, so the tier-1 transcript source does not
  exist here and this is web- and record-sourced throughout.
- **Scraping indy.gov HTML.** Every agency URL serves a ~1.5 KB JS shell with a clean HTTP 200 and
  no content. Use the GraphCMS endpoint (roster, councillor bios) or the workflow API (proposals).

### Useful, already measured

- All 25 councillors have official **biographies of 1,000–3,000 characters** in the indy.gov
  GraphCMS `person` records — a citable statement source for own-words topics.
- The batch bundle is already built and valid at
  `backend/data/stance-research/2026-12-03-indianapolis/` (Season 2, 34 people, 60 topics).
  🔴 If the season's pin or served revision has moved since, `verify-stance-research` refuses the
  batch — rebuild the bundle and re-research those topics rather than forcing it.
