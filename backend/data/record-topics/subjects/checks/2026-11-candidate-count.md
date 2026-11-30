# Candidate count per (politician, topic) — plan §0.1

Date: 2026-11-30. Read-only, production. Plan: `docs/superpowers/plans/2026-11-30-record-subjects.md` §0.1.
Design: `docs/superpowers/specs/2026-11-29-record-topic-tags-design.md` §9b.

**Question.** When stance research looks up one politician on one Compass topic, how many candidate items does it
get? A candidate is an item (bill, resolution or council item) the politician voted on or sponsored that carries the
topic's published tag in `essentials.bill_topic_tags`, or a published `category_id` row for one of the topic's
categories (the category Other box).

**Pass mark (set in advance):** median total at most 40 per (politician, topic).

## Verdict

| Level | Pairs | Median total | 75th pct | 90th pct | Max | Verdict |
|---|---:|---:|---:|---:|---:|---|
| **All levels together** | 960 | **34.5** | 138 | 677 | 2,278 | **PASS** (but see below: it is a blend of a large fail and two passes) |
| **Federal** | 230 | **600** | 879 | 1,350 | 2,278 | **FAIL** |
| **State** | 470 | **33** | 61 | 104 | 247 | **PASS as measured — expected FAIL once state tagging finishes** |
| **City** | 260 | **7** | 21 | 33 | 58 | **PASS** |

Three things decide how to read this.

1. **Federal is category-only today, as expected.** Federal bills carry category Other-box rows from the CRS
   subject map and almost never a topic tag: only 5 of the 230 federal pairs had any topic-tagged item. So every
   federal candidate list is "everything this member touched in the category", median 600. Federal fails by a
   factor of 15, and will keep failing until the federal subject mapping (§4 of the plan) puts subjects on bills.
2. **State is measured on about 29% of the record.** Only Indiana's items are fully classified. For the other nine
   states in the sample, 27–31% of each legislator's items have a `bill_record_class` row (the rest are still in
   the paused queue). Scaling each person's counts by items ÷ classified gives a projected state median of
   **about 80** (projection only: it assumes the unclassified items look like the classified ones). Matt Pierce,
   the one fully classified state legislator, already has a median of **42**, just over the mark.
3. **The Other box, not the topic tag, makes the count.** The median number of topic-tagged items per pair is
   0 (federal), 1 (state) and 0 (city). The median Other-box-only count is 600, 31 and 7. Every topic in a category
   gets the whole of that category's Other box, so in the top ten Steny Hoyer has the same 2,042 items for five
   different democracy topics.

**Consequence for the plan:** §7 needs the pre-filter step the plan names for a fail. Federal needs it now. State
will need it once tagging resumes. City does not.

## Who was sampled

Twenty current officeholders, chosen for many recorded votes. Seats read through `essentials.office_current_holder`
joined from the politician side with `DISTINCT ON (p.id)`, restricted to people with
`politician_occupancy_evidence.is_placeholder_occupancy = false` (see `backend/migrations/CLAUDE.md`). Ten state
legislators from nine states. Bloomington is the only city with council items in the record (all 572 confirmed roll
calls and all council sponsorships are `place:1805860`), so the five city members are all Bloomington.

Topics per level: `inform.compass_topic_roles` with `role_scope` = `federal`, `state` or `local` (the table has
`role_scope`, not `applies_*` columns), intersected with the 60 topics in `backend/data/record-topics/codebook.json`.
That gives 46 federal, 47 state and 52 local topics. Each topic's Other boxes are its `categories` in the codebook.

| Person | Seat | Topics | Items | Items with any tag | Median tagged | Median Other-only | Median total | Max total |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Steny Hoyer | US House | 46 | 7,091 | 6,443 | 0 | 673.5 | 673.5 | 2,278 |
| Jim Jordan | US House | 46 | 5,757 | 5,368 | 0 | 600 | 600 | 1,934 |
| Nancy Pelosi | US House | 46 | 4,664 | 4,293 | 0 | 456 | 456 | 1,492 |
| Bernie Sanders | US Senate | 46 | 7,332 | 6,772 | 0 | 841 | 841 | 2,172 |
| Chuck Grassley | US Senate | 46 | 4,602 | 4,356 | 0 | 539 | 539 | 1,350 |
| Matt Pierce | IN House | 47 | 549 | 464 | 2 | 39 | 42 | 116 |
| Mark Pody | TN Senate | 47 | 9,373 | 768 | 2 | 94 | 97 | 196 |
| Shelby Slawson | TX House | 47 | 4,558 | 1,086 | 3 | 89 | 95 | 247 |
| Judith Zaffirini | TX Senate | 47 | 1,842 | 430 | 1 | 39 | 44 | 91 |
| Hildy Angius | AZ Senate | 47 | 1,572 | 440 | 1 | 36 | 40 | 95 |
| Emily Dievendorf | MI House | 47 | 2,519 | 681 | 2 | 43 | 48 | 203 |
| Sam Watford | NC House | 47 | 873 | 215 | 1 | 16 | 18 | 61 |
| Duane Droge | KS House | 47 | 844 | 230 | 1 | 17 | 19 | 66 |
| Jeff Dotseth | MN House | 47 | 650 | 178 | 0 | 9 | 10 | 56 |
| Jennifer Gross | OH House | 47 | 731 | 140 | 0 | 12 | 13 | 34 |
| Isabel Piedmont-Smith | Bloomington council | 52 | 429 | 242 | 0 | 7 | 9 | 58 |
| David R Rollo | Bloomington council | 52 | 414 | 234 | 0 | 7 | 8.5 | 53 |
| Matt Flaherty | Bloomington council | 52 | 411 | 232 | 0 | 7 | 8 | 53 |
| Kate Rosenbarger | Bloomington council | 52 | 411 | 232 | 0 | 8 | 8.5 | 54 |
| Isak Asare | Bloomington council | 52 | 188 | 109 | 0 | 3 | 4 | 30 |

"Items" is every distinct item the person voted on or sponsored; "items with any tag" is how many of those carry any
published topic or category row. An item that is classified as ceremonial or "no topic fits" has no tag row.

Classified share (`bill_record_class`, published) of each person's items, measured for the state sample: Pierce
549/549 (100%), Pody 2,718/9,373 (29%), Slawson 1,305/4,558 (29%), Zaffirini 495/1,842 (27%), Gross 202/731 (28%),
Angius 462/1,572 (29%), Dievendorf 756/2,519 (30%), Watford 268/873 (31%), Droge 252/844 (30%), Dotseth 186/650
(29%). For comparison: Hoyer 7,089/7,091, Piedmont-Smith 429/429.

## The ten largest (politician, topic) totals

All ten are federal and all ten are Other box only.

| # | Person | Level | Topic | Tagged | Other only | Total |
|---:|---|---|---|---:|---:|---:|
| 1 | Steny Hoyer | federal | religious-freedom | 0 | 2,278 | 2,278 |
| 2 | Steny Hoyer | federal | misinformation | 0 | 2,203 | 2,203 |
| 3 | Steny Hoyer | federal | school-vouchers | 0 | 2,198 | 2,198 |
| 4 | Bernie Sanders | federal | social-security | 0 | 2,172 | 2,172 |
| 5 | Bernie Sanders | federal | childcare | 0 | 2,172 | 2,172 |
| 6 | Steny Hoyer | federal | redistricting | 0 | 2,042 | 2,042 |
| 7 | Steny Hoyer | federal | ranked-choice-voting | 0 | 2,042 | 2,042 |
| 8 | Steny Hoyer | federal | campaign-finance | 0 | 2,042 | 2,042 |
| 9 | Steny Hoyer | federal | 2020-election | 0 | 2,042 | 2,042 |
| 10 | Steny Hoyer | federal | voting-rights | 0 | 2,042 | 2,042 |

Largest outside federal: Shelby Slawson / taxes 247 (99 tagged + 148 Other), Slawson / childcare 239, Slawson /
social-security 230; Isabel Piedmont-Smith / taxes 58 (33 + 25), Piedmont-Smith / residential-zoning 55.

Zero totals: 20 pairs, all city, all four school topics (`education-library-books`, `education-school-budget`,
`education-curriculum`, `education-charter-authorization`) for the five council members. Bloomington's council has
no item in the Education Other box or with those tags, which is correct: the city does not run schools.

## Controls

- **Positive control (a tagged item the query must count).** Matt Pierce, `healthcare`. From the tag side, three
  healthcare-tagged Indiana bills he has a vote row on: SB0119 "Certificate of public advantage.", HB1572 "Hearing
  aids and speech-language pathologists.", HB1226 "Medicare supplement insurance." An independently written count
  (starting from `bill_topic_tags.topic_id`, then EXISTS on his votes, sponsorships and cosponsorships) gives **24**,
  the same as the main query's `tagged` for that pair.
- **Negative control (the query can say no).** The same healthcare items, checked against Chuck Grassley's votes:
  **0**. A US senator has no vote on an Indiana House bill, and the query does not invent one.
- The zeros above were explained by reading which topics they were, not trusted on their own.

## Queries

Run from `backend/` in a read-only session (`SET default_transaction_read_only = on`). `EXPLAIN` (never `ANALYZE`)
was run on each shape first. Every read of `legislative_votes` uses `idx_leg_vote`, which leads with
`politician_id`, or `idx_leg_bills_sponsor_introduced` / `idx_leg_bill_cosponsors_politician` /
`legislative_sponsorships_politician_idx`. No unfiltered aggregate was run on any big table. The only grouped reads
were on `inform.compass_topic_roles` (133 rows), `legislative_roll_calls` (585 rows),
`legislative_sponsorships` (357 rows), `bill_topic_tags` (209k rows, 31 MB) and `bill_record_class` (234k rows,
34 MB), none of which is on the big-table list.

**Items for one politician ($1).** Council votes reach their item through the roll call.

```sql
SELECT v.bill_id FROM essentials.legislative_votes v WHERE v.politician_id = $1 AND v.bill_id IS NOT NULL
UNION SELECT r.bill_id FROM essentials.legislative_votes v
        JOIN essentials.legislative_roll_calls r ON r.id = v.roll_call_id WHERE v.politician_id = $1
UNION SELECT b.id FROM essentials.legislative_bills b WHERE b.sponsor_id = $1
UNION SELECT c.bill_id FROM essentials.legislative_bill_cosponsors c WHERE c.politician_id = $1
UNION SELECT s.bill_id FROM essentials.legislative_sponsorships s WHERE s.politician_id = $1
```

**Counts per (politician, topic).** `$2` = role scope, `$3` = the codebook's 60 topic ids, `$4`/`$5` = the
codebook's (topic, category) pairs.

```sql
WITH items AS (<items query above>),
tags AS (
  SELECT t.bill_id, t.topic_id, t.category_id
    FROM essentials.bill_topic_tags t
   WHERE t.bill_id IN (SELECT bill_id FROM items) AND t.status = 'published'),
topics AS (
  SELECT r.topic_id FROM inform.compass_topic_roles r
   WHERE r.role_scope = $2 AND r.topic_id = ANY($3::uuid[])),
pairs AS (SELECT * FROM unnest($4::uuid[], $5::uuid[]) AS p(topic_id, category_id)),
a AS (SELECT DISTINCT tp.topic_id, g.bill_id FROM topics tp JOIN tags g ON g.topic_id = tp.topic_id),
b AS (SELECT DISTINCT tp.topic_id, g.bill_id FROM topics tp
        JOIN pairs p ON p.topic_id = tp.topic_id
        JOIN tags g ON g.category_id = p.category_id
      EXCEPT SELECT topic_id, bill_id FROM a)
SELECT tp.topic_id::text,
       (SELECT count(*) FROM a WHERE a.topic_id = tp.topic_id)::int AS tagged,
       (SELECT count(*) FROM b WHERE b.topic_id = tp.topic_id)::int AS other_only,
       (SELECT count(*) FROM items)::int AS items,
       (SELECT count(DISTINCT bill_id) FROM tags)::int AS items_with_any_tag
  FROM topics tp
```

**Sample selection.** Current, evidenced holders in the chosen chambers; five per state by `md5(id)` order plus
Matt Pierce, each with a per-person vote count:

```sql
WITH h AS (
  SELECT DISTINCT ON (p.id) p.id, p.full_name, g.state, g.type, ch.name_formal ch
  FROM essentials.office_current_holder och
  JOIN essentials.politicians p ON p.id = och.politician_id
  JOIN essentials.politician_occupancy_evidence e ON e.politician_id = p.id AND e.is_placeholder_occupancy = false
  JOIN essentials.offices o ON o.id = och.office_id
  JOIN essentials.chambers ch ON ch.id = o.chamber_id
  JOIN essentials.governments g ON g.id = ch.government_id
  WHERE (g.type = 'STATE' AND g.state IN ('IN','TX','MI','OH','MN','AZ','NC','UT','TN','KS')
         AND (ch.name_formal ILIKE '%house%' OR ch.name_formal ILIKE '%senate%' OR ch.name_formal ILIKE '%assembly%'))
     OR (g.type = 'City' AND ch.name_formal = 'Bloomington Common Council')
     OR p.full_name IN ('Chuck Grassley','Bernie Sanders','Nancy Pelosi','Jim Jordan',
                        'Alexandria Ocasio-Cortez','Steny Hoyer','Mitch McConnell')
  ORDER BY p.id
), pick AS (
  SELECT * FROM (SELECT h.*, row_number() OVER (PARTITION BY state, type ORDER BY md5(id::text)) rn FROM h) x
  WHERE type <> 'STATE' OR rn <= 5 OR full_name = 'Matt Pierce'
)
SELECT pick.full_name, pick.state, pick.type, pick.ch, pick.id,
  (SELECT count(*) FROM essentials.legislative_votes v WHERE v.politician_id = pick.id) votes
FROM pick ORDER BY type, state, votes DESC
```

Rob Bishop (Utah House, 11,971 votes) was left out: that is far more than a state term allows and looks like the
former congressman's federal votes on the same row. Worth a separate look; not part of this check.

**Resolved 2026-11-30: the row is correct.** Politician `9c3974cb-355e-49ce-8633-c4450e27e4a8` is the former US
Representative Rob Bishop (Bioguide `B001250`, Utah 1st district 2003–2021), now in Utah House District 6. A person
confirmed it by hand against the Utah House member page and his congressional biography. There is one row and no
merge. Production, read-only, filtered by `politician_id`:

| Vote source | Bill source / jurisdiction | Rows | Vote dates |
|---|---|---:|---|
| `house-clerk` | `congress` / `federal` | 9,906 (331 with no bill: procedural votes) | 2003-01-07 to 2016-12-08 |
| `legiscan` | `congress` / `federal` | 2,065 | 2017-01-03 to 2020-12-28 |

None is a Utah vote. The Utah roster loader (`load-ut-state-legislators.ts`) created the row on 2026-05-22.
`CA_0358` set the Bioguide id and `CA_0359` linked LegiScan person 9243 (the federal record), both on purpose, so the
federal vote loaders attached his House votes.

What this means for the record work: **a person's record is not one level.** A former member of Congress who now
holds a state or local seat carries their federal votes on the same row (`CA_0358` covers 59 such people), and a
candidate list built from all of a person's items would offer 2003–2020 US House votes as their Utah House record.
`candidate-record-items.ts` should select items by the level of the bill (`legislative_bills.jurisdiction`) and,
where it matters, the vote date, not by the person alone.

Separate gap, not part of this check: Bishop has **no Utah votes**, and neither do 33 of the other 74 current Utah
House members (41 of 75 have a `legiscan-state-people` link in `legislative_politician_id_map`). The Utah state
LegiScan import should be checked for why they were not linked.

**Classification coverage per person** (the same items query, then
`LEFT JOIN essentials.bill_record_class k ON k.bill_id = items.bill_id AND k.status = 'published'`, counting
`k.bill_id` and `k.ceremonial`). **Controls** as described above, each filtered by one `politician_id` or one
`topic_id`.

## Disk reads (`extensions.pg_stat_statements`)

| Query | Calls | `shared_blks_read` | `shared_blks_hit` | `temp_blks_written` |
|---|---:|---:|---:|---:|
| Counts per (politician, topic) | 20 | 65,312 | 250,529 | 0 |
| Classification coverage | 7 + 5 | 19,353 | 120,865 | 0 |
| Sample selection | 1 | 18,573 | 187,343 | 0 |
| `EXPLAIN`s and controls | 5 | 53 | 2,732 | 0 |
| **Total** | | **≈103,300 (≈ 800 MB)** | | **0** |

The main count read about 3,300 blocks (≈ 26 MB) per politician from disk. The plan shows where most of it likely
comes from (not measured separately): the council arm of the items query joins votes to roll calls on
`roll_call_id`, which is not in `idx_leg_vote`, so Postgres fetches every vote row of the person from the table
(a bitmap heap scan), not just the index. When `candidate-record-items.ts` is built, it
should run that arm only for council members (or drive it from `legislative_roll_calls`, 585 rows), so a federal or
state lookup stays index-only.
