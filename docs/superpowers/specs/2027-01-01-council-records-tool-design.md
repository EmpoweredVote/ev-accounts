# One council-records tool: design

Approved 2027-01-01.

## Why

Research sessions look up council, county and school-board votes for every topic. Until now each session worked it out
again from notes spread over several guides and about ten one-off scripts. Different sessions opened the same pages, and a
refused site or a data service that ends in 2023 was sometimes read as "nothing found".

## Goals

- One command for every place: `npm run council -- "Duluth, MN" --words "tenant" --from 2025-01-01 --to 2025-12-31`.
  The tool knows which record system the place uses.
- One small reader per record *system*, not per city.
- It looks in our own store first, and keeps what it opens.
- It always says which of these is true, never a bare "nothing":

| Outcome | Meaning | Exit |
|---|---|---|
| `FOUND` | at least one record | 0 |
| `NO MATCH` | searched, the period is covered, nothing has the words | 0 |
| `RECORDS DO NOT GO THAT FAR` | the system does not cover the period asked for | 0 |
| `CLOSED TO US` | the site bars our tools; prints the exact page for a person to open | 3 |
| `COULD NOT CHECK` | the site is down, or there is no reader for it yet; prints the page | 4 |
| `PLACE UNKNOWN` | not on the place list, or not known where it keeps records | 2 |

- Research skills call it; the scattered recipes are replaced.

## Non-goals

- No copy of whole councils, no weekly job (the local-record job does that for enabled places).
- No stance, no rung, no judgment of a vote. It finds and prints records.
- Nothing a voter sees changes.

## Never

- Work around a refusal. robots.txt is read first. A browser name is used on `<city>.legistar.com` and
  `webapi.legistar.com` only (`page_store.name_for`); `legistar1.com` is never fetched. BoardDocs goes only through its approved script.
- Call a closed, unread or down site "no match".
- Match a place by a name alone: "Columbus", "Fresno" and "Washington County" each name several governments.
  The namesakes found on 2027-01-01 (12 wrong pairs in an older list) are test cases.

## Approaches

1. **A new command beside `npm run page`, in Python (chosen).** The polite fetcher, robots reading and page store are
   Python. The readers use them directly.
2. Extend `local-record:documents`. Rejected: that command promises it never goes to the web, and guides rely on it.
3. Copy every council into our database weekly. Rejected: hundreds of places, and most topics need a few records from each.

## Parts

- `backend/data/council-places.json`: one line per government: official place number, name, state, website, and each record
  system with its address and how the match was confirmed. 706 governments; about 200 have only their own website and about
  230 are not known yet. Edited by hand from now on.
- `backend/scripts/council/places.py`: finds one place from "Name, ST" or its number. A name without "County" never
  matches a county. Two matches: it lists both and stops.
- `backend/scripts/council/systems.py`: for each system, whether our tools may open it, why not, and its reader.
- `backend/scripts/council/ask.py`: the only way a reader reaches the web: the polite fetcher, plus a local copy of data-service
  answers (searches 7 days, other answers 90 days) so that the next topic does not ask again.
- `backend/scripts/council/<system>.py`: one reader each, with one function, `search(system, query, ask)`. It returns the records in one
  shared shape (`minutes.py` opens the files for systems that only list meetings), the first and last date the system covers, and what the search did not read (Legistar: titles only).
- `backend/scripts/council/council.py`: the command. Own store, then each system, then the outcome; saves the public pages
  through `npm run page`.

A record holds: file number, title, status, dates, body, sponsors, actions (date, body, result, mover, seconder, tally,
names by vote), papers, and the address a person can read and we can cite. Names worked out from a list of who was present are marked as worked out.

When several systems answer: any record gives `FOUND`. Otherwise an unchecked system outranks a closed one, a closed one
outranks a short one, and only when every system was searched is it `NO MATCH`.

## Order

1. Place list, Legistar, skills. 2. CivicPlus Agenda Center. 3. OnBase Agenda Online. 4. eSCRIBE. 5. BoardDocs.
CivicClerk, PrimeGov, Granicus, Diligent, CivicWeb, Municode, BoardBook, Destiny and Simbli are closed to our tools: the page to open is printed.

## Left to the builder

Names of helper functions, print layout, page sizes, pauses (not under 2 seconds per host).
