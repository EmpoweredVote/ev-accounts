# Source store

What the season-topic-prep skill finds while it works, saved so the next stage (or the next runner) does not search again. Plain JSON, committed with each stage's PR. Schemas live in `backend/scripts/lib/sourceStore.ts`; check the files with `npm run source-store --prefix backend -- validate`.

Large saved copies (PDFs, page captures) are not committed. They stay in the runner's research folder (`~/Documents/GitHub/.planning/research/` by default) and are referenced here by path and SHA-256.

## Layout

- `instruments/<scope-dir>/<instrument-id>.json` — one bill, ordinance, policy or resolution. Official URL(s), version (as-filed, enrolled, adopted, other), operative text, single-subject verdict per served topic list (with season and codebook version), higher-law duty note, and every vote: date, body, motion, kind (action-item, consent, en-bloc, roll-call), tally, and per-member yea/nay/absent/abstain/recused with politician ids where matched. A vote may carry a `note` for a caveat such as an inferred count.
- `people/<politician-id>.json` — sources found for one person (own words and records), the topic keys each covers, whether each was useful, and term dates found with their precision.
- `jurisdictions/<scope-dir>.json` — portals and how to fetch them (works, blocked, needs-browser), roster and session-list sources, and standing higher-law duties per topic.
- `findings/<politician-id>.json` — Stage 5 findings for one person: each own-words passage (exact) or act on a record, with its URL, date, a plain note, subject tags in plain words, the topic keys it bears on, and provenance; plus every search made for them (topic, season, subjects, places, how many found), kept even when it found nothing. A finding's `id` is the SHA-256 of its kind, URL and passage (or instrument and act), so the same thing is stored once. `set_aside` holds findings taken out of use, each with the reason; no tool reads them, and a merge does not bring one back unless a person saved the page that proves it (`hand-saved`).
- `law/<scope-dir>/<citation_key>.json` — wording of a statute section a bill cites, proven for a date window: one file per citation key (`fl:790.33` → `fl-790.33.json`), with its versions (`as_of`, optional `covers_until`, the wording, the official URL, a proof of kind `edition`, `history` or `act` with `proof.from` for the first two of those kinds that need it, and provenance with a required saved copy) and the instrument ids that cite it (`cited_by`). Wording is capped at 12,000 characters per section and 60,000 for a whole act.
- `dead-ends.jsonl` — one JSON object per line: what was searched and found nothing, or was blocked, with date and who searched.

## Ids

- Politician ids are the politician UUIDs.
- Jurisdiction scopes use the steward form: `federal`, `state:wa`, `county:53033`, `place:5363000`, plus `school:<7-digit geoid>` for a school district. The directory name replaces `:` with `-` (`state-wa`, `school-5103840`).
- School districts use `school:<7-digit district geoid>`: the geoid `essentials.districts` holds for the school district row (state FIPS + 5-digit district code), e.g. `school:5103840` Virginia Beach City Public Schools, `school:1800630` Monroe County Community School Corporation. A district is not a place, so it never uses `place:`. Consolidated city-counties use the geoid essentials stores (Nashville is `county:47037`).
- Instrument ids are jurisdiction prefix, instrument, year: `WA-ESSB-5044-2021`.

## Provenance

Every instrument, person source, jurisdiction portal and saved copy records who fetched it (`fetched_by`), when (`fetched_at`, ISO), how (`method`: webfetch, curl, browser, ocr, api, hand-saved, unrecorded when an imported source never recorded one), and the SHA-256 of any saved copy. A saved copy's `path` is relative to the runner's research root (for example `s3-pilot-equity-programs/stage1/raw/vb/040825M.pdf`), so the store reads the same on every machine. Hand-saved sources keep the existing rule: source and method on the first line, with Chris's OK.

## Merge rules (re-running a stage)

- Instruments: votes are unioned by (date, body, motion). Every other field comes from whichever copy has the newer `provenance.fetched_at`. `single_subject` entries are unioned by (season, codebook, topic_list_hash).
- People: sources are unioned by URL (newer `fetched_at` wins); terms by (office, start).
- Jurisdictions: portals by URL (newer `checked_at` wins), rosters by URL, duties by (topic key, duty).
- Findings: findings by `id` (newer `fetched_at` wins); searches by (topic key, season, `at`).
- Law: versions are unioned by (URL, saved-copy SHA-256), the newer `fetched_at` winning a clash; `cited_by` is unioned as a set.
- Dead ends are append-only.
