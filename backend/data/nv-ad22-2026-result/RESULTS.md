# Nevada State Assembly District 22 — 2026 general election result

Recorded by `CC_0568` (2026-12-01). Machine-readable extracts of all three sources are in
`evidence.json` beside this file.

## The answer

**Shenea Booth (DEM) won. Melissa Hardy (REP) lost.** One seat, two candidates, no write-in line.

## Why this was owed

`CC_0417` seeded both candidates of this race from AP's Nevada ballot. `CC_0467` then seated 41 of
the 42 Assembly districts on 2026-11-04 and **skipped this one**, because its winner selection reads
AP's `winner == "X"` flag and **no candidate in this race carries one**. The race sat with
`result IS NULL` on both rows for four weeks while production published the losing incumbent as the
sitting member. `CC_0567` corrected the occupancy on 2026-12-01 from the Legislature's own roster;
this migration closes the hole that caused it.

🔴 **The fault was never a bad join or a missing row. It was a race AP declined to call, flowing
through a pipeline that had no branch for "called nothing".** A seat whose result is NULL is
invisible to a winner-driven seating wave, and nothing errors.

## What each source actually says

### AP — never called it

`interactives.apelections.org/.../races/NV/`, race `20261103NV35`, read 2026-12-01:

| field | value |
|---|---|
| `raceCallStatus` | **`Too Early to Call`** |
| `tabulationStatus` | `Gathering Certified Results` |
| `isCertified` | `false` |
| `eevp` | 98.63 |
| `lastUpdated` | 2026-11-11T17:27:23Z |
| Booth (172822) | 17,273 — 50.11% — **no `winner` flag** |
| Hardy (132528) | 17,196 — 49.89% — **no `winner` flag** |

Margin **77 votes**. AP's two candidates sum to 34,469, which equals its own
`parameters.vote.total`, so there is no aggregate write-in line in AP's denominator here and the
published percentages re-derive exactly (17273/34469 = 50.1116%).

⚠ **This race is the counter-example to "AP calls it, we record it".** AP had 98.63% of the expected
vote in and still would not call a 77-vote margin.

### Nevada Secretary of State — vote totals, but an Unofficial release

`silverstateelection.nv.gov`, content-addressed feed, election
`2a6d1aef-f8eb-424f-9130-ac9bdc2cced5`, release `28b25907…`, **sequence 90, generated
2026-11-13T23:36:19Z** — the canvass deadline day (NRS 293.387, tenth day after the election). The
feed has not moved since.

| choice | votes |
|---|---|
| Booth, Shenea | **17,393** |
| Hardy, Melissa | 17,245 |
| contest total | 34,638 |

Margin **148 votes**. 17,393 + 17,245 = 34,638 exactly, so again no write-in line.

🔴 **`lead.status` here is NOT a winner field.** It reads `"Leading"` on **all 372 contests in the
release**, because `election.resultsStatus` is `Unofficial`. It is a property of the release, not a
statement about this contest. Reading it as "Booth is only leading" would be reading a constant.

⚠ The SoS's own *2026 Canvass Information* page still describes only the **June primary** and has no
General Election section at all, so the state publishes no certified statewide canvass document that
I could find.

### Clark County — the document that names a winner

AD 22 lies wholly inside Clark County (`countyCodes: ["03"]`), so the county canvass under
NRS 293.387 is the governing canvass for this seat.

**"Candidates Elected in the 2026 Elections in Clark County, Nevada"**, Clark County Election
Department, linked from the department's own front page.
`sha256 4938d65bde0bb55160f97314e5785fc4648e90826ff88c233e23dde48b8b81c9`, 236,908 bytes, 12 pages.
Its footer carries its generation date: `J:\2026\Cand\Elected-Cands-2026 (jab) **12/1/2026** Clark
County Election Dept.`

> `State Assembly District 22 Booth Shenea DEM 2`

🔴 **Read by coordinate, never by content-stream order** — rows clustered by `y` at 2.0pt tolerance
and read left-to-right by `x`. A first pass at 3.0pt tolerance **split rows and showed District 22
with no name at all**, alongside thirteen other blank districts. That artefact is exactly the shape
of a real finding ("the county has not declared a winner") and was wrong. The blanks were my
clustering, not the document.

## Why `result_certainty = 'certified'` and not `'called'`

The column takes only `called` or `certified`.

- `called` would be **false**. It means a media call, and AP explicitly declined to call this race.
  Recording it would send a later reader looking for a call that does not exist.
- `certified` is what the evidence supports: the county whose canvass governs this seat has
  published, and today regenerated, its list of **candidates elected**, and it names Booth.

⚠ **The one soft edge, named here so nobody has to rediscover it:** the state's results site still
flags its release `Unofficial`, and no statewide certified canvass is published. The claim rests on
the **county** canvass, not a state document. If a state canvass later appears with different
figures, this row's `result_source` is where to correct it.

🔴 **The vote totals in `result_source` are the SoS's 2026-11-13 UNOFFICIAL figures** and are
labelled as such. They are not the certified canvass tally, and the county document carries no
numbers at all — only the name of the winner. Those are two different facts from two different
documents and the citation keeps them apart.

## Three things the county document settles in passing

Recorded here because they were open questions, not because this migration acts on them.

- **AD 3** — `State Assembly District 3 VACANT (appointment will be made) DEM 2`. Confirms
  `CC_0567`, and confirms that **not** seating Natalia Jordan was right: the county still shows the
  appointment as pending.
- **AD 7** — `State Assembly District 7 Miller Cameron "C.H." DEM 2`. Settles the open name-form
  question. Our `Cameron Miller` is the real name; `C.H.` is a nickname the Legislature prints.
  **No rename is owed.**
- **AD 37** — `State Assembly District 37 Backus Shea M. DEM 2`. Shea Backus is still the elected
  member of AD 37. The Senate District 6 cascade has not moved yet; re-check before assuming it has.
