# Research brief: write one county roster file per Indiana county

You are confirming WHO HOLDS each elected county office TODAY in a list of Indiana counties, from each county's
own website, and writing one JSON file per county. You do NOT touch the database, git, or migrations. Another
session reviews your files, generates migrations and applies them.

Work from `C:\ev-accounts-in-council\backend\data\in-county-deep-dive` (cd there; run node from there).

## The tools

- `node show.mjs <fips>` — the seat list for a county and who WON each seat at the last election (2022 or 2024), plus
  the Nov 2026 winner (who takes over 2027-01-01). This is the EXPECTATION, not the answer.
- `node page-text.mjs <url> [--grep regex] [--links]` — fetch a page with browser headers and print its visible text
  (status line first). `--links` also prints `LINK text -> href` lines (filter them with --grep).
- `node check-pages.mjs <fips> <url>... [--follow regex]` — fetches the pages (and same-site links matching --follow)
  and prints, per seat, where the expected winner's name appears and the line naming them. `✗ MISSING` = research it.
  It misses nicknames (Bob/Robert) and "Last, First" directory formats — grep for the surname yourself.
- Headless Chrome for pages that render in the browser:
  `"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --no-first-run --user-data-dir="<a temp dir>" --virtual-time-budget=20000 --dump-dom "<url>" > out.html`
- Prosecutors for EVERY county: `node page-text.mjs https://www.in.gov/ipac/find-your-prosecutor/` lists
  "<N> Judicial Circuit ( <County> County) / Prosecutor: <name>". Use it as the prosecutor source (src "prosecutor").

## Rules (each cost a real error before)

1. 🔴 **Never take a name from WebFetch or a search-engine summary.** It invents names. Every name must come from a page
   you fetched with page-text.mjs / check-pages.mjs / Chrome, and you must quote the line.
2. A name on a page is not enough: the page must say the person HOLDS that seat now (a roster, a member list, an
   office page naming the officeholder). A news item or a past board does not count.
3. The council member's DISTRICT matters. Take it from the county page if it says; otherwise it is the district they
   won in show.mjs. If the county page puts a person in a different district than the election did, say so in "quote".
4. If the holder today is NOT the person show.mjs says won the seat (resigned, moved to another office, died), set
   `"how": "appointed"` (Indiana fills vacancies by party caucus) and a `"quote"` with the evidence: the line naming the
   new holder and, if you can see it, why the winner left. Do not guess a date; only if the county page STATES the term
   start ("Caucused Term January 1, 2025-…") add `"start": "YYYY-MM-DD", "start_quote": "<the exact text>"`.
5. If you cannot find a county page naming the holder of a seat after a real try (office page, staff directory,
   council/commissioner page, the office's own separate site, Chrome), do NOT guess. Leave that county unwritten and
   report it as BLOCKED with what you tried — or, if only one or two officers are unnamed and the person won the seat
   in 2022/2024 AND was re-elected in 2026 (same name in both columns of show.mjs), you may seat them with
   `"src": "elections"` and a `sources.elections` entry that says plainly "NOT NAMED on any county page read <date>;
   seated on the election record alone: the 2022 winner, re-elected 2026-11-03". Use this sparingly.
6. A site that returns a 403 / Cloudflare "Attention Required" page to page-text AND to Chrome is BLOCKED. Note it.
   You may try `https://web.archive.org/cdx/search/cdx?url=<host>/*&output=txt&from=2026&filter=statuscode:200&collapse=urlkey&fl=timestamp,original`
   for 2026 snapshots of the county's own pages (cite the snapshot URL and date); older than 2026 does not count.
7. Use the person's name as the COUNTY writes it for "holder", and put other spellings (the ballot form from
   show.mjs, nicknames) in "alt".

## The file

Write `counties/<fips>-<lowercase county name, spaces as hyphens>.json`. Exact shape (see `counties/18063-hendricks.json`
and `counties/18163-vanderburgh.json` for real examples — copy their style):

```json
{
  "fips": "18063", "county": "Hendricks", "read": "2026-11-28", "website": "https://www.co.hendricks.in.us",
  "sources": { "<key>": "<url or page>: \"<quoted text naming people>\"", ... },
  "seats": [
    { "kind": "commissioner", "district": "1", "holder": "Bob Gentry", "alt": ["Robert L. Gentry"], "src": "<key>" },
    { "kind": "council", "district": "At Large", "holder": "...", "src": "..." },   // exactly three At Large rows
    { "kind": "auditor", "holder": "...", "src": "office", "quote": "structureid=25: \"Ann Stark\"" },
    ...
  ]
}
```

- `kind` is one of: commissioner, council, auditor, clerk, recorder, treasurer, sheriff, coroner, surveyor, assessor,
  prosecutor. `district` (commissioner and council only) must be EXACTLY the district string show.mjs prints
  ("1", "2", "At Large", "Northern", …). Officers have no district.
- One row per seat show.mjs lists (three rows for "council At Large"). No extra seats.
- `"county"` is the county name as show.mjs prints it.
- Every `src` names a key in `sources`; per-seat `quote` holds the exact line when the source key is generic.
- `"read"` is today's date, 2026-11-28.

## Report back

For each county: WRITTEN (file name; and any seat that is `how: appointed` or `src: elections`, one line each) or
BLOCKED (the exact reason and what you tried). Keep the report short. Do not summarise the files' contents.

## Addendum (2026-11-28, after the first pass) — partial files for blocked counties

Two new rules let a county that was blocked on one or a few offices be written now:

8. **Two-source rule.** A holder no county page names MAY be seated if BOTH (a) they won the seat at its last election
   (show.mjs) AND (b) an independent statewide list names them now: the Indiana Sheriffs' Association list, the State
   Coroners Training Board list, the Indiana courts directory, or IPAC. Use a source key like `"coroners_board"` whose text
   starts "NOT NAMED on any county page read 2026-11-28; seated because the seat's <year> winner is named by <list>: ...".
   A list that names someone who did NOT win the seat is not enough (the coroners' list is known to lag).
9. **Omit.** A seat whose holder you cannot establish by any rule is left out, not guessed:
   `"omit": [ { "kind": "coroner", "why": "<what you tried; who the page/list names if anyone>" } ]` at the top level
   (add `"district"` for a commissioner or council seat). Do NOT write a row for it in "seats". Everything else in the
   county must still be confirmed. If the commissioners or council cannot be confirmed at all, the county stays BLOCKED.
   If you know who took a seat but not WHICH district (two new council members, unknown seats), omit those seats.
