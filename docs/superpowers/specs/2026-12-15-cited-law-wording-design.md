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
     **No-law rule** (2026-12-16, under Chris's standing instruction of that day: "Go with your recommendations
     without waiting for my yes; test them and keep them consistent"): when the no-session rule fails, edition N
     alone is proof when every law ENACTED between N's cut-off and `bill_date` (a bill whose first approval,
     became-law, chapter-number or override action falls in the window; a filing, a vote, a veto or the paperwork
     of a law approved before the cut-off makes no law) has its official text on file and names neither the section
     nor its chapter. A wording change needs an enacted law that cites the section, so this rules out every change
     the no-session rule guarded against, and no more. A dataset copy dated before `bill_date` still covers the
     window when a LegiScan master list taken after `bill_date` shows no bill of that session with a later action.
     FL-H-6025-2025 and FL-S-952-2025 (s. 870.044): the laws enacted 2024-06-28..2025-02-20 are 2025C SB 2 and SB 4,
     neither names it; session 2059's master list (1,902 bills, taken 2026-12-16) shows no action after its copy.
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
cited_law.py locate               → located records, and collector jobs for citations no store record, pattern or dead end covers
wave.py <collector jobs>          → only if locate wrote jobs
cited_law.py prove                → always: store records and dead ends
  (repeat locate, the wave and prove until locate writes no jobs, two rounds at most)
bill_readers.py prompts           → prompts with {{CITED}}
```

The same steps run for the third calibration, on the truth bills (`needs --truth`).

**Spend (Chris, 2026-12-15).** The lookup is part of the skill, not a one-off: it runs whenever held bills cite
sections nobody has looked up, and it spends without asking. There is no money cap. The only limit catches a bug:
a run may make at most two collector runs per citation it set out to find (one try and one retry), counted per
citation of the needs list, from the collector's result files in the run folder. Going past it stops the step with a
fault that names the citation, and nothing more is spent. A normal run can never reach it, since every citation gets
its two tries.

*Wording changed at Chris's request, 2026-12-15:* how the runs are counted, and the steps above (`locate` and the
repeat). The rule itself is unchanged: no money cap, spend without asking, two runs per citation.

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
- **An edition's cut-off is the date of its last law, not June 30** (Task 5, `locate`, 2026-12-15; corrected in its
  fix round 1). flsenate.gov says the statutes are "updated annually after the conclusion of a regular legislative
  session, typically published in July/August", and its Preface says the standing provisions "are combined with the
  laws of a general and permanent nature enacted during the current legislative session". The event that counts is
  the governor's approval (the law's enactment), not the chapter number assigned days later. On a bill page the date
  is the cell before the action: HB 385 (2019) "7/3/2019 • Approved by Governor", then "7/8/2019 • Chapter No.
  2019-169"; HB 7015 (2020) "9/18/2020 • Approved by Governor", then ch. 2020-183 on 9/21. Ch. 2020-183 is in the
  history of s. 119.071 in the **2020** edition. So `EDITION_SITES['fl']` holds the year's latest approval, 2018–2026
  (2018-04-06, 2019-07-03, 2020-09-18, 2021-06-29, 2022-06-10, 2023-06-30, 2024-06-28, 2025-07-02, 2026-06-30).
  Every date is the "Approved by Governor" cell of that bill's own page on flsenate.gov (fix round 2, 2026-12-15:
  19 pages, one request at a time, each 429 waited out); the year's highest-numbered chapter law of the
  pre-publication sessions was fetched too and was approved no later. No year was removed. What remains on LegiScan
  is which bill is the year's last approval: chapter numbers do not follow approval order (ch. 2018-193 was approved
  3/23/2018, ch. 2018-160 on 4/6/2018), so flsenate.gov's pages confirm the dates but not that no later approval
  exists. Not tried: a per-session list of governor actions on flsenate.gov. Other years are not verified (no
  `locate` pattern, and `prove` refuses an edition record for them).
- Re-measured: the no-session window 2019-07-03..2019-08-16 still holds 21 actions, all `Chapter No.` actions of
  2019-07-08 for laws approved by 2019-07-03. So FL-H-6009-2020 still fails the no-session rule on post-approval
  paperwork; the idea "ignore chapter-number actions of laws edition N already holds" (above) would close it.
- A year after 2026 needs its date added from the live site before Florida editions of it are used.
- **A dataset copy must be shown to be dated on or after `bill_date`** (fix round 1, I3). What records it on disk
  (gun-policy `ds`, 2026-12-15): every LegiScan folder's `<session>/hash.md5` equals the `_lists` entry's
  `dataset_hash` (259 of the 260 folders with a `.legiscan.json`; the other is marked `partial`; that entry's `dataset_date` is the build date of the
  copy); `.legiscan.json` `downloaded_at` is null in 257 of 260 ("seeded 2026-11-13 from the saved dataset list");
  `_downloads.log` has 3 lines (UT ×2, OR). So the date used is `dataset_date`. A closed session's last build can be
  older than a later bill: FL session 2059 (2024 Regular) is dated 2024-12-22, so the window 2024-06-30..2025-01-14
  is refused for that reason too. Not tried: treating a `sine_die` session whose last action is before its
  `dataset_date` as complete for any later window (needs a ruling).

### Minnesota: the 2020 edition runs to October
- Each edition's Preface (`revisor.mn.gov/statutes/<year>/document/misc/Preface/`) names the sessions it holds. All
  end by July 31 except 2020: "after the 2020 regular session and the 2020 first, second, third, fourth, and fifth
  special sessions"; the fifth's last chapters were "Signed by the governor October 21, 2020". So the 2020 cut-off is
  2020-10-21, the others July 31 (2017–2026 checked). The 2021 edition also holds the 2020 Seventh Special Session
  (December 2020).

### Oregon: archive editions are listed, not used
- The ORS archive editions are one PDF per chapter, `oregonlegislature.gov/bills_laws/Archive/<year>ors<chapter>.pdf`
  (2017, 2019, 2021, 2023 load; 2025 is the current HTML edition), compiled "after each odd-numbered year regular
  session" and incorporating what passed "in the preceding two years" (ORSarchive.aspx, 2026-12-15).
- They are set in two columns. `page_text` runs `pdftotext -layout`, which interleaves the columns line by line, so a
  section's words are not one run between two anchors (`2023ors166.pdf`, ORS 166.377: each line mixes 166.377 with
  166.382). The wording shown would mix two sections. And whether an odd-year edition holds that year's December
  special session is not settled (the 2021 chapter 90 holds "2020 s.s.3" laws and none of 2021's two special
  sessions). So Oregon's cut-off is left unverified: `locate` sends Oregon to the collector, and `prove` refuses an
  Oregon edition record.
- Not tried: `pdftotext` without `-layout` (reading order) or with `-x/-W` column crops; the current HTML edition's
  bracketed history (`[2021 c.520 §2]`) as a `history` proof, which needs an Oregon `CURRENT_PAGE` form.

### US Code: editions come from govinfo.gov, not uscode.house.gov
- uscode.house.gov "is currently operating in a temporary format" (2026-12-15): `view.xhtml` edition URLs answer 404
  with that notice. The annual editions are on govinfo.gov (also on the federal host list): the link service
  `/link/uscode/<title>/<section>?year=<y>&link-type=html` redirects to the edition's page. Each page carries the
  edition's own `currentthrough:` date (2016 edition: 2017-01-06 ... 2024 edition: 2025-01-06; 18 U.S.C. 922 and
  42 U.S.C. 1983 agree). The 2025 edition is not published (the link service answers 400).
- An edition is current through January of the next year, so its cut-off year is not its edition year. The Task 4
  year check (ruling I2) refused every US edition record until it read the site's own cut-off year (found by the
  live `locate` run; pinned in `cited_proof_edition_cutoff_from_the_site`).

### The collector covers one bill date per citation
- `locate` writes one collector job per citation_key, for the key's earliest `bill_date`, and the collector writes
  one undated record (`<key>.json`). `prove` uses it for every bill of that key. A later bill whose date that record's
  bracket or history does not cover becomes a dead end, and is not looked up again until the dead end is a season
  old. Not tried: one collector job per (key, bill date) when the dates fall in different editions.

### The runaway guard counts runs, not jobs written
- Fix round 1 (I3): a collector run is counted when wave.py's result file for the job is on file
  (`<run>/collect/wave/collect-<key>.result.json`). Re-running `locate` before the wave writes the same job again
  without a count.
- **Superseded by the final review fix wave (I1+I2, 2026-12-15):** the count is the result files on disk
  (`collect-<key>.result.json` plus each `.result.run<n>.json` that `locate` moved aside), read by `locate` and
  `prove` alike; `tries.json` only reports it. The runbook is `locate` -> wave -> `prove`, repeated until `locate`
  writes no jobs (two rounds at most).

### Utah: older versions are not plain pages
- `le.utah.gov/xcode/...` loads its sections and their dated versions through scripts; plain fetches return the
  page shell. Not tried: the site's own version-history data source behind `code.js`, or a browser fetch.

### Kentucky
- KRS section pages carry a "History" line, which should make the `history` proof work. The ids are not the section
  numbers: KRS 237.115 is `apps.legislature.ky.gov/law/statutes/statute.aspx?id=48603` (found 2026-12-15 through the
  chapter 237 list, `chapter.aspx?id=38384`). Left to the collector.
- Each section is a one-page PDF that ends with "Effective:", "History:" and the section's own notes, with no page
  furniture after them, so no `HISTORY_END` marker is needed: the page end closes the history block. But KRS
  237.115's page ends "2026-2028 Budget Reference. See State/Executive Branch Budget, 2026 Ky. Acts ch. 168, Pt. III,
  36 at 2164." That 2026 is in the block, so its `history` proof refuses every bill before 2027, KY-HB-529-2020
  included. The note is kept in the block on purpose: a budget act can suspend a section. Not tried: a ruling on
  whether a budget reference counts as a change to the section's wording.

### South Carolina: step 2a finds no act today
- `locate` reads an act from the store only when its enrolled instrument has a saved copy that matches its sha256.
  SC-H-3594-2024 (Act 111 of 2024) is `enrolled` but has no `saved_copy` (method `webfetch`), so the three "Act 111
  of 2024 is repealed" bills go to the collector.
- The live enrolled page (`scstatehouse.gov/sess125_2023-2024/bills/3594.htm`) heads the act "(A111, R121, H3594) AN
  ACT ...", and "Act No. 111" sits 355 characters before "AN ACT", past the 300-character heading window, so the
  cited number is not found in the heading and `prove` would refuse that page as it stands. `locate` checks this on
  the saved copy and falls to the collector rather than write a record `prove` refuses. Not tried: accepting the
  `A<n>` act designation in the heading test for South Carolina acts.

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

### First live run (gun-policy truth bills, 2026-12-15): limits met
Run folder `.planning/research/cited-law/run-2026-12-15/`, results in `.planning/research/cited-law/RESULTS.md`.

- **LegiScan writes `0000-00-00` for a text with no date** (every Kentucky text: KY-HB-529-2020's one text is
  `{"date": "0000-00-00", "type": "Introduced"}`). `needs` took it as the bill's date, since it matched the date
  pattern and sorts first: all 14 Kentucky bills with a need in `bill-table-ky.json` were dated 0000-00-00, and the
  first audit (Task 2) counted them as dated. Fixed in this run: a date must be a real calendar date
  (`cited_law.real_date`); the one-text rule (R6) then dates them by the first action (KY-HB-529-2020: 2020-02-28,
  "introduced in House"). Check `cited_law_needs_zero_date_is_no_date`, watched failing first.
- **Utah's repeal-date lists are not repeals.** Every Utah need in the 21 tables (6 bills: UT-HB-133-2025,
  UT-HB-326-2024, UT-SB-14-2025, UT-SB-15-2024, UT-SB-165-2023, UT-SB-86-2026) was a line of a 63I-1-2xx "Repeal
  dates" section the bill reprints, such as "Subsection 76-7-313(6), regarding a report provided by the Department of
  Health and Human Services, is repealed July 1, 2027." UT-SB-14-2025 (a truth bill) only drops another line of that
  list (the sunset of 76-10-526.1; introduced PDF, `le.utah.gov/Session/2025/bills/introduced/SB0014.pdf`, lines
  24-29) and keeps this one. The first prove of the run proved 76-7-313's wording and would have shown it to the
  readers as the law the bill repeals. Fixed in this run: a removal verb followed straight by a date is a repeal date
  the bill states, printed `SUNSET <bill> <section>` on stderr, not a need ("is hereby repealed on December 28, 2019",
  OH-HB-319-2019, stays a need). Check `cited_law_needs_a_dated_repeal_is_a_sunset`, watched failing first. So the
  measured "UT 3" citation-only bills above and the truth list's "UT" are not this kind: no Utah bill is.
- **A collector cannot read Kentucky's statute pages.** `apps.legislature.ky.gov/law/statutes/statute.aspx?id=<n>`
  serves each section as a compressed PDF, and the collector's tools (WebSearch, WebFetch, Write) return no text from
  it, so both Kentucky collectors (KRS 237.115, KRS 65.870) wrote `none` without anchors. Not tried: giving the
  collector a PDF text tool, or a Kentucky `locate` pattern (chapter list to section id, anchors from `pdftotext`).
  KRS 237.115 would still meet the 2026 budget-reference limit above.
- **A citation gets one collector try, not two** (closed by the final review fix wave, below). `prove` turns a `none` record, or a record it refuses (Maine 25
  MRSA §2004: the collector's `end_words` occur twice on the page), into a dead end, and `locate` then skips the key
  for 183 days; the located record also stays on file in the run folder. So the second try the guard allows is never
  made, and the guard is never reached. §2004's own history ends "PL 2015, c. 327, §5 (AMD)", so a record with
  unique anchors would very likely prove it for both Maine bills. Not tried: letting `locate` re-run a key whose
  dead end this same run wrote from a collector record, while it has a try left.
- **The guard's count skips keys that no longer need a job** (closed by the final review fix wave, below). `locate` counts a collector run only for a key it
  is about to write a job for; a key whose collector left a record is skipped first (`ON FILE`). After this run's
  wave, `tries.json` still reads 0 for all 12 keys that ran once, and the 12 result files were not moved aside. No
  extra run follows from it here (the jobs file is rewritten empty), but the count is not a record of runs.
- **`bill_date` is the bill's earliest text, not the stored version's.** FL-H-6025-2025's stored text is `enrolled`
  (dated 2025-02-20, its filed date); UT-SB-14-2025's was `enrolled` too. For a citation-only repeal the wording is
  the same in every version, so the earlier date is the stricter test; it would matter for a bill whose versions cite
  different sections.
- **Confirmed as foreseen:** Tennessee (all 5 keys, `none`: no allowed host holds the code); South Carolina Act 111
  of 2024 ("Act No. 111" is 375 characters before "AN ACT" and 6,796 before the collector's `start_words`, "Be it
  enacted"); Florida's two 2025 bills (the 2025 edition lacks s. 870.044, and the dataset copy of session 2059 is
  dated 2024-12-22, before 2025-02-20).
- **ME-LD-1049-2025's date** came from `--dates`: the Open States 2026-11 dump's first action of the bill (2025-03-12,
  classification `receipt`, "Received by the Clerk of the House on March 12, 2025"). The legislature's own as-filed
  PDF (`getPDF.asp?paper=HP0678&item=1&snum=132`) says the same.

### Final review fix wave (2026-12-15): limits met
Second round of the same run folder, after the final whole-branch review's fixes (`final-fix-report.md` in the
plan's working folder): the 21 collector-sourced dead ends of the first round were retired, then `prove` (all 9
collector keys RETRY), `locate` (9 jobs, `run 2 of 2`), the wave (9 Sonnet collectors) and `prove`; a last `locate`
wrote no jobs.

- **An edition proof needs the site's own cut-offs.** A collector's `cutoff`/`cutoff2` is never proof: `edition` is
  refused outside Florida, Minnesota and the US Code (EDITION_SITES), before any page is fetched. The reviewer's
  repro (a Tennessee record with two identical pages and invented cut-offs) was PROVEN before. Check
  `cited_proof_edition_refuses_a_collector_cutoff`.
- **Anchors must span the whole section.** On an edition page the extract must equal the words the site's own
  section pattern marks (heading to history line or source credit; for a history record, heading to where the
  history element starts). On a current-law page the state's history marker must follow `end_words` straight away;
  the markers were read off live pages with curl on 2026-12-15: Maine `SECTION HISTORY` after the last subsection's
  bracketed note (`title25sec2003-A.html`, `title25sec2004.html`), Kentucky `Effective:` (KRS 275.345 `id=49020`,
  KRS 237.115 `id=48603`, KRS 65.870 `id=40556`), Ohio `Last updated` (`section-9.68`, `section-2923.12`).
  **Utah has no marker:** its current-law page (`xcode/Title76/Chapter10/76-10-S500.html`) is a script shell with no
  section text, and a dated version file (`C76-7-S313_2023050320230503.html`) is not today's law (it stays the 2023
  version after a later change), so CURRENT_PAGE now refuses that file form and every Utah history proof is refused.
  Not tried: the version list behind `code.js` (it would date each version). Checks `cited_proof_refuses_a_cut_section`.
- **The served URL is judged.** `fetch` returns curl's final URL; a page served from another edition year than its
  record names is refused, and a current-page history must be served from the current-page form. Found on the live
  run: `scstatehouse.gov` serves `bills/3594.htm` from `bills/3594`, so a URL year is read only when it is a
  plausible year (19xx or 20xx), not a bill number. Check `cited_proof_judges_the_served_url`.
- **Two collector runs per citation, and no silent skip.** `prove` writes a dead end for a collector's record only
  after two runs are on file; before that it prints RETRY and moves the record aside, and a need with no record and
  no run prints NOT LOOKED UP (exit 4; `bill_readers.py prompts` refuses it). Second-round results: Maine 25 MRSA
  §2004 proven (history `PL 1985 ... PL 2015, c. 327, §5 (AMD)`, its new `end_words` end with the last subsection's
  note), so both Maine bills now get both sections. The 5 Tennessee collectors, given the new template, wrote `none`
  in 2 turns without a search (no proof kind is accepted for Tennessee). Kentucky: both collectors again could not
  read the PDF (`none`). South Carolina Act 111: the second record also starts at "Be it enacted" and is refused by
  the heading window, as foreseen. Cost of the round: 9 Sonnet agents, 0.06M weighted units, $0.35 (both rounds:
  21 runs, 0.16M, $1.02).
- **Tennessee "Title 39, Chapter 17, Part 13, is amended by deleting Section 39-17-1313 in its entirety"** (a part
  named before the section) is printed `UNPARSED`, not a need: the Tennessee grammar reads "Tennessee Code
  Annotated, Section n" and "TCA n" only. It is printed, so it is not lost. Not tried: a Tennessee form that names
  the part first.
- **Needs fixes with no change on the truth bills** (re-run over the 21 tables, identical needs and lines): a
  section with a need and a repeal-date citation now also prints `SUNSET`; "Subsection (3) of section 790.33"
  reads as unit `subsection (3)`; Ohio's "That existing sections ... are hereby repealed" (the old text of a section
  the bill amends) is not a need.

### Things that are out of scope, not limits
- Deleting stated words (the bill shows them); amendments that reprint the section (the whole-bill copy shows them).
- Internet Archive copies of official pages were considered and not used (Chris, option B; and the Ohio §9.68 page
  had no archived copy under its current address).
