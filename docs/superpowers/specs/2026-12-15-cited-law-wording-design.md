# Show the bill readers what a repealed section said — design

Date: 2026-12-15. Status: draft for Chris. Branch `feat/stance-cited-law`, stacked on PR #2238
(`feat/stance-bill-readers`). Follows the stance-skills project 2 spec (2026-12-12 §7, the two bill readers).

## Why

Some bills carry no words of their own. Their whole text is a citation: "Section 790.33, Florida Statutes, is
repealed" (FL-H-6009-2020), "Tennessee Code Annotated, Section 39-17-1313, is amended by deleting the section in its
entirety" (TN-SB-1812-2023), "25 MRSA §2003-A: repealed" (ME-LD-598-2017), "Act 111 of 2024 is repealed"
(SC-S-145-2025). Chris answered these at stop 1 because he knew what the section said. The two blind readers cannot,
so they answer `cannot-read`; `settle` then holds the bill for Chris. That is safe, but the readers settle nothing,
and the second calibration (2026-12-12, sample-60b) counted two of its 25 misses here.

The goal: give the readers the wording of the cited section **as it stood before the bill**, taken word for word
from an official source, saved in the source store with its URL, date and checksum, and labelled as not part of the
bill. When that wording cannot be proven, say so; the reader may still answer `cannot-read`.

## Measured on the store (2026-12-15)

Stored operative text of all 2,914 bills in the 21 gun-policy bill tables
(`.planning/research/s3-prep-gun-policy/stage5/bill-table-xx.json`), split into sections, each section tested for a
bare repeal or a delete-in-its-entirety with no new words (script: the session scratchpad `measure.py`; the builder
re-runs it as part of `cited_law.py needs`, below):

- 31 bills are nothing but such sections (FL 13, OH 7, UT 3, TN 2, ME 2, MN 1, OR 1, KY 1, CO 1 staff summary).
- About 15 more have one such section that carries the bill's weight (the TN parking-lot family TN-SB-1812-2023,
  TN-HB-2368-2019, TN-HB-2724-2021, TN-SB-1722-2019; the three SC "Act 111 of 2024 is repealed" bills; KY-HB-124-2022).
  About 55 others have a repeal next to new words that already show the bill's direction.
- No gun-policy bill is flagged today: Chris answered them all at stop 1. The payoff is the third calibration
  (**14 of the 287 gun-policy truth bills** are of this kind: FL ×5, TN ×4, SC ×3, ME ×2, KY, UT) and every later
  topic and season.
- Recurring citations: s. 790.33 and s. 870.044 F.S., R.C. 9.68, TCA 39-17-1313, 25 MRSA §2003-A. Deduplicated, the
  gun-policy needs are a few dozen sections, not hundreds.

## Goals, non-goals, anti-goals

Goals
- A reader of a citation-only bill sees the cited section's wording from before the bill, marked as not the bill.
- Every wording shown is on a saved official page, word for word, with URL, fetch date and SHA-256 in the store.
- Every wording shown is **proven** to be the wording before the bill (Chris, 2026-12-15: option B).
- Runs without Chris. A wording not proven is reported, never guessed.
- Works for the next topic's states without new code for each state.

Non-goals
- Deleting stated words ("is amended by deleting the language ', except as otherwise provided in § 39-17-1313'"):
  the bill shows the words; the readers can read it.
- Amendments that reprint the section: the whole-bill copy already shows them.
- Showing what the law became after the bill, or whether the bill passed.
- Summaries of a section. Only the official wording is shown.

Anti-goals (a failure even if it runs)
- Any wording not found word for word on a saved official page (no summary, no agent's copy, no Justia, Casetext
  or LexisNexis).
- A version that may be later than the bill shown as the wording before it (the Ohio §9.68 trap: today's page says
  "Effective April 9, 2025", so it is not the wording before a 2019–2023 bill).
- A reader quoting the law section as if it were the bill. `settle` already requires the agreed words to be in the
  operative text; that stays.
- A silent skip: a needed citation that was never looked up must stop the prompt run, not pass as "not found".

## Approaches considered

1. **A script per state** that builds the official URL and reads each site's history line. Predictable and free to
   run, but 8–10 adapters now and one more for every new state a topic reaches.
2. **An agent locates, a script proves** (chosen by Chris, 2026-12-15). A Sonnet collector finds the URL of the
   dated wording and of the dating evidence. A script fetches the page itself, saves it, and checks on the saved
   page that the cited number is there, that the date proves the wording is from before the bill, and that the
   wording is word for word on the page. The agent's own words are never used. Works in any state; costs one agent
   run per new citation. Fixed URL patterns for the states with dated editions (Florida, Minnesota, Oregon, US Code)
   skip the agent.
3. **A person types the URLs into a list**, the script does the rest. Cheapest to build; needs a person, against the
   goal of running without Chris.

## The design

### Step 1 — find what each bill cites: `cited_law.py needs`

New script `backend/scripts/stage5/cited_law.py` (Python, `python3 -I`, same house style as `bill_readers.py`).

`needs --profile <json> --table <bill-table-xx.json> [--bills <ids> | --flagged | --truth <tsv>]` splits each bill's
stored operative text into sections and finds the ones that **remove a cited unit with no replacement words**:
"is repealed", ": repealed", "is hereby repealed", "amended by deleting the (section|subsection X|subdivision X|
chapter) in its entirety", "Act N of YYYY is repealed". For each it writes one need:

```
bill  scope  citation_key  unit  kind  bill_date
FL-H-6009-2020  state:fl  fl:790.33  section  repeal  2019-08-16
TN-SB-1812-2023 state:tn  tn:39-17-1313  section  delete-entire  2024-01-23
TN-SB-1812-2023 state:tn  tn:39-17-1366  subsection (h)  delete-entire  2024-01-23
SC-S-145-2025   state:sc  sc:act-111-2024  act  repeal  2024-12-11
```

- Citation grammars per state are a small table in the script (FL "s. 790.33, F.S." / "Section 790.33, Florida
  Statutes"; TN "Tennessee Code Annotated, Section 39-17-1313"; ME "25 MRSA §2003-A"; OH "section 9.68 of the
  Revised Code"; MN "Minnesota Statutes 2020, section 624.712"; OR "ORS 166.377"; KY "KRS 237.115"; UT "Section
  53-5-703"; SC "Section 16-23-420" and "Act N of YYYY"; WA RCW; CA codes; US "U.S.C."). A section that removes
  something but whose citation no grammar parses is printed as `UNPARSED <bill> <section text>`, never dropped.
- `citation_key` is `<state>:<code section>` (or `<state>:act-<n>-<year>`), normalised, so the same section cited
  by ten bills is looked up once. A deleted subsection keys to its section; the unit is kept for the label.
- `bill_date` is the date of the bill version whose text the readers get (the introduced date for an as-filed
  text). It must come from a structured field (LegiScan dataset `texts[].date`, Open States version date), never from
  provenance prose. No date: the need is printed `NO DATE` and cannot be proven (step 3 refuses it).
- Following the verification rules, `needs --audit` prints every section scanned with hit or miss, so the detector
  can be checked against the measured 31 + ~15 above, and the builder plants a positive control (a fixture bill with
  each grammar's form, watched failing first).

### Step 2 — locate the wording

For each `citation_key` with no proven version on file and no dead end (step 4), in this order:

a. **Our own store.** An "Act N of YYYY" need first looks for the instrument that became that act (SC Act 111 of
   2024 is SC-H-3594-2024) with an enrolled saved copy. The enrolled act is by definition the wording before a later
   bill that repeals it.
b. **Fixed patterns, dated editions.** Florida `flsenate.gov/Laws/Statutes/<year>/<section>`, Minnesota
   `revisor.mn.gov/statutes/<year>/cite/<section>` (MN bills name the edition: "Minnesota Statutes 2020"), Oregon's
   ORS archive editions, US Code release points (`uscode.house.gov`). The edition picked is the latest one published
   before `bill_date`.
c. **A Sonnet collector** (the `source-collector` agent, through `wave.py`) for everything else. Its prompt gives the
   citation, the state, `bill_date`, the allowed hosts and the three proof kinds below. It writes JSON only:
   `{citation_key, url, proof: {kind, url, quote}, start_words, end_words}` — where to look and which words open and
   close the section on that page. It never supplies the wording.

### Step 3 — prove and save: `cited_law.py prove`

The script, not the agent, does all of this, and refuses on any failure:

1. **Host check.** The URL is on the state's allowed official hosts (a closed list in the script: the legislature's
   and revisor's own domains, e.g. `flsenate.gov`, `leg.state.fl.us`, `revisor.mn.gov`, `oregonlegislature.gov`,
   `le.utah.gov`, `legislature.maine.gov`, `codes.ohio.gov`, `legislature.ohio.gov`, `apps.legislature.ky.gov`,
   `capitol.tn.gov`, `sos.tn.gov`, `scstatehouse.gov`, `app.leg.wa.gov`, `leginfo.legislature.ca.gov`,
   `uscode.house.gov`, `govinfo.gov`). Anything else is refused.
2. **Fetch and save.** Fetch with the full browser header set (CC_0424); judge the response by its content, never
   by status (a WAF page can be a 200). Save the raw page under
   `<research root>/cited-law/raw/<scope-dir>/<citation_key>@<proof-date>.<ext>`, SHA-256 it.
3. **Wording.** `start_words` and `end_words` must each occur once on the saved page's text, in that order; the
   wording is the page's own text from the first to the last, inclusive. The cited section number must appear within
   the 300 characters before `start_words` (the section heading). The wording is cut at 12,000 characters, said so.
4. **Proof that it is the wording before the bill.** Exactly one of:
   - `edition` (builder-check call, 2026-12-15): **two** official editions that bracket `bill_date` and hold the
     same wording. An edition counts from its cut-off, the date of the last law it includes (a per-site constant: a
     Florida "2019 Florida Statutes" includes the laws of the 2019 regular session), never from the year it names.
     Edition N's cut-off is before `bill_date`, edition N+1's is after it, and the section's text is identical in
     both after normalisation: nothing changed across the bill's date. The wording shown is edition N's. When N+1 is
     not out yet, or the two differ, `edition` is not proof; the `history` kind may still prove it, otherwise a
     dead end. An older edition alone proves only that the words were law once, which option B does not accept.
     **No-session rule** (Chris, 2026-12-15, for repeal bills that passed and so remove their own section from
     edition N+1): edition N alone is proof when no session of the legislature, regular or special, did any
     business between N's cut-off and `bill_date`. Measured from the LegiScan datasets on disk, conservatively: a
     session counts as having met in the window when any bill of that session has any action dated inside it
     (pre-filing counts too, so the rule refuses more often than strictly needed, never less). A state with no
     dataset on disk for the window: not proof.
   - `history`: the section's own history line on the saved page (Maine "SECTION HISTORY", Ohio "Effective: …",
     Utah's effective date, Kentucky's "History:"), on a page showing the section as of a date at or after
     `bill_date` (the current page; an older edition's history is silent about later changes). `proof.quote` must be
     on the page; every date or year in it must
     be before `bill_date`. A year equal to the bill's year is not proof (the change could fall after the bill).
     Maine §2003-A, history "PL 2015, c. 327 (NEW)" and nothing later, proves today's page for LD 598 (2017) and
     LD 1049 (2025). Ohio §9.68, "Effective: April 9, 2025", proves nothing for a 2019–2023 bill.
   - `act`: the cited act itself (Act N of YYYY), ratified before `bill_date`.
   - (`acts` was approved, then dropped after the coverage check, Chris 2026-12-15: see "Limits and what we tried".)
5. **Store.** A proven version is written to the store (below) with the same helpers' merge rules; the page's text is
   committed, the raw page is not.

Each proof kind gets a positive control, watched failing first: anchors not on the page, a cited number not in the
heading, an edition after the bill, a history year equal to or after the bill, a host off the list, a tampered
checksum. Each control asserts its tamper applied before it counts.

### Step 4 — the store

A new store file kind, schema in `backend/scripts/lib/sourceStore.ts` (zod), checked by `source-store validate`:

`backend/data/source-store/law/<scope-dir>/<citation_key>.json`

```json
{
  "citation_key": "fl:790.33",
  "scope": "state:fl",
  "citation": "s. 790.33, Florida Statutes",
  "versions": [
    {
      "as_of": "2019-08-16",
      "proof": {"kind": "edition", "detail": "2019 and 2020 Florida Statutes, same wording", "url": "https://www.flsenate.gov/Laws/Statutes/2019/790.33"},
      "text": "790.33 Field of regulation of firearms and ammunition preempted.— (1) PREEMPTION.— …",
      "url": "https://www.flsenate.gov/Laws/Statutes/2019/790.33",
      "provenance": {"fetched_by": "cited_law.py prove (located by: pattern)", "fetched_at": "…", "method": "curl",
                     "saved_copy": {"path": "cited-law/raw/state-fl/fl-790.33@2019.html", "sha256": "…"}}
    }
  ],
  "cited_by": ["FL-H-6009-2020", "FL-S-1532-2019"]
}
```

- Versions merge by (url, sha256); `cited_by` is a union. A version is reused for any later bill whose `bill_date` is
  after `as_of` and for which the same proof still holds (an edition before that bill; a history with no date at or
  after it).
- A citation that could not be proven gets one `dead-ends.jsonl` line (result `nothing`, or `blocked`), with the
  reason, so the next run does not pay for the same search. A dead end older than one season is retried.

### Step 5 — what the reader is told

`bill_readers.py prompts` gets one new slot, `{{CITED}}`, after "The whole bill":

```
### The law this bill repeals or deletes (NOT part of the bill)

This is the wording of each cited section as it stood before this bill, from the official source. It is not the
bill's text: never quote it as your sentence.

- s. 790.33, Florida Statutes — the 2019 edition, before this bill (introduced 2019-08-16).
  Source: https://www.flsenate.gov/Laws/Statutes/2019/790.33
  ```text
  790.33 Field of regulation of firearms and ammunition preempted.— …
  ```
- TCA 39-17-1366, subsection (h) — not found: no wording proven to be from before this bill is on file. If the bill
  cannot be read without it, answer cannot-read.
```

- The wording goes through the same person scrub as every other part of the prompt, and the blindness checks run
  over it.
- The "What to answer" text adds: the law section shows what the bill removes; the answer is about what a Yes on
  the bill supports; the quote still comes from the bill.
- Every need of a flagged bill is looked up, also a repeal next to new words (builder-check call: lookups are per
  citation and cached in the store, and a conforming repeal costs one lookup once; a third "not needed" state would
  be a judgment the script cannot make).
- `prompts` **refuses** (exit 2, nothing written) when a flagged bill has a need with neither a proven version nor a
  dead end: the lookup step was skipped. A bill with no needs gets `(none)` and the prompt is unchanged.
- Size: the section block is cut at 30,000 characters in all, said so; the 400,000-byte prompt limit stays.

### Where it runs

Card A of `season-topic-prep` Stage 5, between A5 (`bill_table.py settle`) and the reader prompts:

```
cited_law.py needs --flagged      → the needs list, and the citations with nothing on file
wave.py <collector jobs>          → only for citations no store record, pattern or dead end covers
cited_law.py prove                → store records and dead ends
bill_readers.py prompts           → prompts with {{CITED}}
```

The same steps run for the third calibration, on the truth bills (`needs --truth`).

**Spend (Chris, 2026-12-15).** The lookup is part of the skill, not a one-off: it runs whenever held bills cite
sections nobody has looked up, and it spends without asking. There is no money cap. The only limit catches a bug:
a run may make at most two collector runs per citation it set out to find (one try and one retry), counted from the
`needs` list at the start. Going past it stops the step with a fault that names the citation, and nothing more is
spent. A normal run can never reach it, since every citation gets its two tries.

## Left to the builder

- The exact grammars, from the measured texts; the audit printout and the planted control.
- The structured source of `bill_date` for each store origin (LegiScan, Open States, hand-read).
- Extracting text from each site's HTML (and PDF, through `pdftotext`) cleanly enough that anchors match: one
  text-normalisation function used both for the anchors and the page.
- The collector prompt template, in `templates/`, in the house style.
- Tests (`backend/scripts/stage5/test_cited_law.py` beside the existing ones) and the skill's card text.

## Decisions (Chris, 2026-12-15)

- Option B: show only wording proven to be from before the bill.
- Approach 2: an agent locates, a script proves.
- Ohio and Tennessee: first in this build through an `acts` proof kind; dropped after the coverage check showed it
  cannot work for either (Chris, 2026-12-15). Their bills get "not found"; see "Limits and what we tried".
- Whole acts (Act N of YYYY) are cut at 60,000 characters, not 12,000: Act 111 of 2024 is about 40,000.
- Spend: built into the skill, no yes per run, no money cap; only the runaway guard above.

## Calls made in the design (Chris to check)

- `edition` needs a bracket: two editions either side of the bill with identical wording. An older edition alone
  is not proof, except under the no-session rule (Chris, 2026-12-15).
- Every cited section of a held bill is looked up, also a repeal next to new words.
- Only official hosts (closed list per state); Internet Archive copies are not used.
- Deleting stated words is out of scope (the bill shows them).
- A dead end is retried after one season.

## Limits and what we tried

Kept so this work can be picked up again, or the gaps closed another way. Each entry: what does not work, what was
tried, the evidence, and ideas not yet tried. Add to it whenever a run meets a new limit; per-citation failures are
also in `dead-ends.jsonl` with their reason.

**Coverage check, 2026-12-15** (by hand, on the citations behind the 14 gun-policy truth bills, before building):
8 provable (FL-H-6095-2022, FL-S-1528-2022, FL-H-1615-2024; ME-LD-598-2017, ME-LD-1049-2025; SC-H-5561-2023,
SC-S-1338-2023, SC-S-145-2025), KY-HB-529-2020 likely, UT-SB-14-2025 unclear, 6 not (FL ×2 2025, TN ×4).

### Tennessee: no proven wording is possible today
- The code (TCA) is published online only through LexisNexis, which is banned as a source (not state-hosted).
- Tennessee acts amend by instruction ("is amended by deleting … and substituting …"); they never reprint the old
  wording, so no pair of official acts can show the wording before a bill. This is why the `acts` proof was dropped.
- Not tried: the official printed Tennessee Code volumes or supplements (if a state library scans them); the
  Tennessee Code Commission's own publications; asking the Office of Legal Services; accepting LexisNexis's
  wording for Tennessee only, by Chris's ruling.

### Ohio: the old wording of an amended section is not readable from the official acts
- codes.ohio.gov shows only the current version (R.C. 9.68: "Effective: April 9, 2025"), so it proves nothing
  for an earlier bill.
- Ohio acts reprint whole sections with marks, but: the enrolled HTML of SB 58 (135th GA,
  `search-prod.lis.state.oh.us/api/v2/general_assembly_135/legislation/sb58/05_EN/html/`) marks 51 added
  passages (underline) and **no** struck words; the PDF draws strike-through as graphics that `pdftotext` drops.
  So the wording before SB 58 cannot be rebuilt from text alone.
- Not tried: rendering the PDF pages to images and finding the strike lines (a page-image reader, which the
  verification rules already name as an independent control); older Ohio Revised Code editions in state library
  archives.

### Florida: a repeal bill that passed removes its own section from the next edition
- s. 870.044 is identical in the 2020–2024 editions (history ends "ch. 2006-100") and absent from the 2025 and
  2026 editions: FL-H-6025-2025 passed (House 86–28, 2025-04-16; Senate 32–5, 2025-04-23) and repealed it. The
  edition bracket cannot close for any passed repeal.
- The `flsenate.gov` page of a section that is gone loads with HTTP 200 and the edition's index, not an error:
  judge it by content (Review Focus 1 of the plan).
- Fix: the no-session rule (step 3), Chris 2026-12-15. The two 2025 bills may still fail it if the January
  2025 special session falls in their window; that is the correct answer under option B.
- **The no-session rule as built refuses Florida in the weeks after every cut-off** (`_cited_proof.sessions_active`
  over the gun-policy LegiScan datasets, 2026-12-15). Florida's post-session paperwork is dated after the June 30
  cut-off: window 2019-06-30..2019-08-16, session 1602 (2019 Regular) has 29 actions inside, 2019-07-01 to
  2019-07-08 (28 `Chapter No. 2019-…`, 1 `Approved by Governor`); window 2024-06-30..2025-01-14, session 2059 (2024
  Regular) has 47 (28 `Chapter No.`, 18 veto messages, 1 line-item veto message, 2024-07-01 to 2024-07-10) and
  session 2135 (2025 Regular) 287 pre-filing actions (167 `Filed`). So the rule, which counts any action, cannot
  prove FL-H-6025-2025 or any Florida bill dated after early July. This is the spec's conservative reading ("any
  action ... pre-filing counts too"), kept as built. Ideas not tried (each needs Chris's ruling): ignore
  chapter-number, approval and veto actions of a session whose laws edition N already includes; or move the
  edition's cut-off to the date of its last chapter law.
- **A dataset copy must be shown to be dated on or after `bill_date`** (fix round 1, I3). What records it on disk
  (gun-policy `ds`, 2026-12-15): every LegiScan folder's `<session>/hash.md5` equals the `_lists` entry's
  `dataset_hash` (259 of the 260 folders with a `.legiscan.json`; the other is marked `partial`; that entry's `dataset_date` is the build date of the
  copy); `.legiscan.json` `downloaded_at` is null in 257 of 260 ("seeded 2026-11-13 from the saved dataset list");
  `_downloads.log` has 3 lines (UT ×2, OR). So the date used is `dataset_date`. A closed session's last build can be
  older than a later bill: FL session 2059 (2024 Regular) is dated 2024-12-22, so the window 2024-06-30..2025-01-14
  is refused for that reason too. Not tried: treating a `sine_die` session whose last action is before its
  `dataset_date` as complete for any later window (needs a ruling).

### Utah: older versions are not plain pages
- `le.utah.gov/xcode/...` loads its sections and their dated versions through scripts; plain fetches return the
  page shell. Not tried: the site's own version-history data source behind `code.js`, or a browser fetch.

### Kentucky
- KRS section pages carry a "History" line, which should make the `history` proof work; the page for KRS 237.115
  was not found by hand in the check (the site's ids are not the section numbers). Left to the collector.

### `bill_date`: the Open States conversions on disk carry no text dates
- `cited_law.py needs` over the 21 gun-policy tables (2026-12-15, first run) printed `NO DATE` for 33 of the 120
  bills with a need, 13 of them on the measured list (OH ×7, ME ×2, UT ×2, OR-HB-3693-2025, TN-SB-2628-2022).
- 30 of the 33 have a dataset file, but it is one of our Open States conversions (folders `<XX>-9000xx`: OH, ME,
  MN, MS, ND, NV, OR, UT 2017–2024), and their `texts[].date` is empty: 3,471 of the 97,556 conversion files carry
  any text date. Their `history[]` does hold a dated "Introduced" action (OH SB 78, 135th GA: 2023-03-01).
- 3 have ids made by the Stage 0 collectors, not by `bill_skeletons.py`, so no dataset file maps to them:
  FL-HB-543-2023 (the dataset's is FL-H-543-2023), SC-H-3594-2024 (SC-H-3594-2023) and TN-SB-2628-2022
  (TN-SB-2628-2021, `year_start` of the 112th GA).
- **Closed (controller ruling R6, 2026-12-15):** a dataset bill with exactly one text and no text date takes the
  earliest `history[].date` (the introduced date of an as-filed text; printed `DATE <bill> <date>
  history-first-action`). Re-run: 26 bills dated this way, 9 of them measured (ME-LD-598-2017, OH ×7,
  OR-HB-3693-2025); `NO DATE` fell from 33 to 7.
- **Still open (7):** a conversion bill with two or more texts and no text date (which text the readers got is not
  known): ME-LD-1049-2025, UT-SB-15-2024, UT-SB-165-2023, MS-HB-912-2023; and the 3 Stage 0 ids above. 4 of the 7
  are measured (ME-LD-1049-2025, UT ×2, TN-SB-2628-2022). Not tried: building the `--dates` TSV from Open States
  version dates (the spec's second structured source); an id alias table for the 3 Stage 0 ids.

### Things that are out of scope, not limits
- Deleting stated words (the bill shows them); amendments that reprint the section (the whole-bill copy shows them).
- Internet Archive copies of official pages were considered and not used (Chris, option B; and the Ohio §9.68 page
  had no archived copy under its current address).
