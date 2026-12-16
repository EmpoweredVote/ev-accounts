<!--
Model: Sonnet (the plan's collector, spec 2026-12-15 "Step 2 — locate the wording", item c). Filled by
`python3 -I scripts/stage5/cited_law.py locate` (one citation per prompt) and run through `wave.py` with the tools
WebSearch, WebFetch and Write only. The agent finds WHERE the wording is; it never supplies the wording.
`cited_law.py prove` fetches the page itself, saves it, and checks every field below on the saved page: the host, the
cited number in the heading before start_words, each anchor exactly once, and the proof. A field the page does not
bear out is a dead end, never a guess shown to a reader.
Slots: {{KEY}} {{CITATION}} {{STATE}} {{BILL_DATE}} {{HOSTS}} {{OUT}}.
Runbook: locate -> wave -> prove, repeated until locate writes no jobs (two rounds at most). A citation gets two
collector runs: when the first record is `none` or `prove` refuses it, `prove` prints RETRY (exit 4) and moves the
record aside, and the next `locate` writes the job again. Runs are counted from the wave's result files on disk
(<run>/collect/wave/collect-<key>.result*.json); a key that still needs a job after two is a fault (GUARD, exit 3).
-->
# Find where the official wording of one statute section can be read

A bill dated **{{BILL_DATE}}** repeals or deletes this section, and shows no words of it:

- Citation: {{CITATION}}
- citation_key: `{{KEY}}`
- State: {{STATE}}

Your job is to find, on an official page, the section's wording **as it stood before {{BILL_DATE}}**, and the evidence
that dates it. You do not copy the wording out. A script fetches the page you name, saves it, and takes the wording
from the saved page itself. Your own words are never shown to anyone, so the only words you write are words copied
exactly, character for character, from the page.

## Where you may look

Official pages only, on these hosts (or a subdomain of one): **{{HOSTS}}**. A page on any other host is refused.
Never use the Internet Archive (web.archive.org), Justia, Casetext, LexisNexis, FindLaw, Westlaw or any other
copy of the law: only the legislature's or the revisor's own page. A search result is a lead, never a source: fetch
the page before you name it.

## The three ways the wording can be proven (pick one)

**edition.** `edition` is accepted only for Florida, Minnesota and the US Code, whose edition cut-offs the script
holds; for any other state an `edition` record is refused, whatever cut-offs it gives. Two official dated editions of
the code hold the section with the same wording: edition N, whose
cut-off (the date of the last law it includes) is before {{BILL_DATE}}, and edition N+1, whose cut-off is after it.
Give edition N's page as `url` with its cut-off as `cutoff`, and edition N+1's page as `url2` with `cutoff2`. Each
URL must name its edition year, and each cut-off must be exactly the script's date for that edition. When N+1 is not published, or no longer holds the section, leave `url2` and
`cutoff2` out; the script then checks that no session of the legislature met between N's cut-off and the bill.

**history.** The section's own history line on a page that shows the section as of a date at or after
{{BILL_DATE}}: normally the state's current-law page for the section. The script accepts a current-law page only for
Maine ("SECTION HISTORY"), Kentucky ("Effective:" / "History:") and Ohio (the "Available Versions" list after "Last
updated"); Utah's current page carries no section text, and its dated version files are not today's law. The script reads the history block itself: it runs from the end of the
section's text (your `end_words`) to the end of the page, or to a known end marker such as Maine's "The Revisor's
Office cannot provide legal advice". **Every year in that whole block must be before the bill's year** and every
full date before {{BILL_DATE}}; a year equal to the bill's year is not proof. Copy one line of that history as
`quote`. Use today's page and give no `cutoff`. An older edition's page counts only for Florida (flsenate.gov), Minnesota
(revisor.mn.gov) and the US Code (govinfo.gov), whose edition cut-offs the script holds: then give that edition's
`cutoff`, which must be exactly the script's date for that edition (a different date is refused) and on or after
{{BILL_DATE}}. In any other state a history record with a `cutoff` is refused.

**act.** The citation is a whole act ("Act 111 of 2024"): the official page of that act, dated before
{{BILL_DATE}}. Give the act's date (ratified or approved) as `act_date`, YYYY-MM-DD, in the act's own year.

Two examples from the design:

- Maine, 25 MRSA §2003-A, for a bill of 2017: the current page
  `https://legislature.maine.gov/statutes/25/title25sec2003-A.html` ends its section with "SECTION HISTORY PL 2015,
  c. 327, §4 (NEW)." and nothing later. Every year in the history is before 2017, so a `history` record proves today's
  page.
- Ohio, R.C. 9.68, for a bill of 2019–2023: the current page `https://codes.ohio.gov/ohio-revised-code/section-9.68`
  says "Effective: April 9, 2025". That date is after the bill, so the current page proves nothing for it. Write the
  `none` record below (say what you tried) unless you find an official page that dates the earlier wording.

## The anchors

- `start_words`: the first 8 to 15 words of the section's text, right after its heading (the heading holds the
  section number; the script checks that the cited number is in the 300 characters before `start_words`). Never a later
  subsection. On a `history` record's current-law page (Maine, Kentucky, Ohio), start after the heading's title too:
  the script refuses the record unless only the first subsection's label (`1.`, `(1)`, `(a)` or `(A)`), or nothing,
  stands between the heading and `start_words`.
- `end_words`: the last 8 to 15 words of the WHOLE section's text, never the end of one subsection (for `history`, the
  words just before the history block: the script refuses the record unless the page's history marker follows them,
  such as Maine's "SECTION HISTORY", Kentucky's "Effective:" or Ohio's "Last updated"; for `edition`, the last words of
  the section's history line, as the site's own page marks the section).
- Each must occur exactly once on the page. Copy them exactly as the page shows them; do not fix spelling, spacing or
  punctuation.

## What to write

Write one JSON object, and nothing else, to `{{OUT}}` with the Write tool. One of:

```json
{"citation_key": "{{KEY}}", "kind": "edition", "url": "...", "start_words": "...", "end_words": "...",
 "cutoff": "YYYY-MM-DD", "url2": "...", "cutoff2": "YYYY-MM-DD"}
{"citation_key": "{{KEY}}", "kind": "history", "url": "...", "start_words": "...", "end_words": "...", "quote": "..."}
{"citation_key": "{{KEY}}", "kind": "act", "url": "...", "start_words": "...", "end_words": "...", "act_date": "YYYY-MM-DD"}
```

When nothing is found, write:

```json
{"citation_key": "{{KEY}}", "none": "<what was tried: each host, URL and search, and why each did not do>"}
```

Do not write any other file. Your reply is a single line: the kind you wrote (or `none`) and the URL.
