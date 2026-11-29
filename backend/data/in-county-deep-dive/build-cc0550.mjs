// build-cc0550.mjs — assemble CC_0550 from cc0550-movers.json, the Kraus split, and the incumbency-guard template.
// Run from backend/: node data/in-county-deep-dive/build-cc0550.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const T = readFileSync('migrations/_templates/office_terms_incumbency_guard.sql', 'utf8').split('\n');
const block = (a, b) => T.slice(T.findIndex((l) => l.includes(a)), T.findIndex((l) => l.includes(b)) + 1).join('\n');
const strip = (s) => s.replace(/my_plan/g, 'cc0550_plan').replace(/\s+-- ⚠ REPLACE with your plan table/g, '');
const A = strip(block('▼▼ BLOCK A', '▲▲ END OF BLOCK A')).replace(/-- @incumbency-decision: gated — REPLACE THIS[^\n]*/,
  '-- @incumbency-decision: gated — closes nine open office_terms at 2026-12-31 (holders who take another county office on 2027-01-01) and moves one term (Dearborn surveyor) to a new person row');
const B = strip(block('▼▼ BLOCK B', '▲▲ END OF BLOCK B'));
if (/REPLACE|my_plan/.test(A + B)) throw new Error('template placeholders left in');

const M = JSON.parse(readFileSync('data/in-county-deep-dive/cc0550-movers.json', 'utf8'));
if (M.length !== 9 || M.some((m) => m.term_end || m.how_ended || !m.newt)) throw new Error('movers.json is not the 9 open terms measured');
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const SR = '3a358925-e831-5070-8bde-b83746ff7f30';     // Dennis Kraus Sr., Dearborn council D4 (to 2026-12-31)
const JR = '8493e61c-d100-5d08-b879-589ad78d70c4';     // NEW: Dennis A. Kraus Jr., Dearborn surveyor (the id the fixed generator now derives)
const SURV = '9ca119cb-7c2a-481c-bbd2-204f6dc3823d';   // the surveyor term, now on SR
const NOTE = 'term closed 2026-12-31: takes a different county office on 2027-01-01 (Ind. Const. art. 2 §9 bars holding two lucrative offices) (CC_0550)';

const list = M.map((m) => `--   ${m.full_name.padEnd(22)} ${m.county.padEnd(17)} ${m.title.padEnd(24)} -> ${m.newt}   (term ${m.tid})`).join('\n');
const vals = M.map((m) => `    (${q(m.tid)}, ${q(m.pid)}, ${q(m.full_name)}, ${q(m.title)}, ${q(m.geo_id)})`).join(',\n');

const sql = `-- CC_0550_in_county_moving_holders_and_kraus_split.sql
-- CC_0550: two repairs to the Indiana county seeding (CC_0537–CC_0547), found while reviewing CC_0549.
--
-- 1. NINE HOLDERS WHO MOVE OFFICE ON 2027-01-01. Each holds a county office today on an open-ended term (elected
--    2024, term running into 2028) and won a DIFFERENT county office on 2026-11-03, seated from 2027-01-01 by the
--    seeding. With no end on the first term, from 2027-01-01 each person shows as holding both offices. The Indiana
--    Constitution, art. 2 §9, bars holding two lucrative offices at once, so the first term cannot run past
--    2026-12-31. Each pair was matched by the seeding on the same name in the same county (holder of one county office
--    and 2026 winner of another).
${list}
--    WHAT: term_end = 2026-12-31, how_ended = 'resigned' (the CA_0397 precedent for the art. 2 §9 case; the
--    office_terms CHECK has no "vacated by taking another office" value), and a note appended to source.
--    NOT USED: essentials.vacate_office. It sets offices.is_vacant = true at once, which today would mark nine seats
--    vacant that are still held — the is_vacant trap in backend/migrations/CLAUDE.md. 🔴 JANUARY FOLLOW-UP: on or
--    after 2027-01-01 flag the nine seats vacant (vacant_since 2027-01-01), or seat whoever the party caucus chooses;
--    an unflagged seat with no current holder drops out of some read paths (see CLAUDE.md, CC_0296).
--
-- 2. DEARBORN — TWO MEN, ONE ROW. CC_0543 put the surveyor term (${SURV}) on ${SR} 'Dennis Kraus Sr.', the
--    council D4 member. The surveyor is his son: the county staff directory (dearborncounty.org/egov/apps/staff/
--    directory.egov, read 2026-11-28, quoted in CC_0543 and counties/18029-dearborn.json) reads "Kraus Jr., Dennis A.
--    Dearborn County Surveyor", and the council page names "Dennis Kraus Sr." for District 4. The generator stripped
--    generational suffixes before comparing names; fixed in gen-migration.mjs in this change (two different suffixes
--    are two people; the main name's suffix rules over its alternates). A scan of all 1,767 seeded people for a row
--    mixing Jr. and Sr. finds this one only.
--    WHAT: create ${JR} 'Dennis A. Kraus Jr.' and repoint the surveyor term to it; remove 'Dennis Kraus, Jr'
--    from the Sr. row's alternate_names.
--
-- 🔴 OVERWRITTEN VALUES (measured 2026-11-29): the nine terms above had term_end NULL and how_ended NULL; their
--    source keeps its text and gains ' | ${NOTE}'. office_terms ${SURV}.politician_id was ${SR}.
--    ${SR}.alternate_names was {'Dennis A Kraus','Dennis Kraus','Dennis Kraus, Jr'}.
BEGIN;

CREATE TEMP TABLE cc0550_movers ON COMMIT DROP AS
SELECT v.tid::uuid AS term_id, v.pid::uuid AS politician_id, v.name, v.title, v.geo FROM (VALUES
${vals}
) AS v(tid, pid, name, title, geo);

DO $$
DECLARE n int; bad text;
BEGIN
  SELECT string_agg(m.name || ' / ' || m.title, ', ') INTO bad
    FROM cc0550_movers m
    LEFT JOIN essentials.office_terms t ON t.id = m.term_id AND t.politician_id = m.politician_id
         AND t.term_end IS NULL AND t.how_ended IS NULL AND (t.term_start IS NULL OR t.term_start < DATE '2027-01-01')
    LEFT JOIN essentials.offices o ON o.id = t.office_id AND o.title = m.title
    LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
    LEFT JOIN essentials.governments g ON g.id = ch.government_id AND g.state = 'IN' AND g.geo_id = m.geo
    LEFT JOIN essentials.politicians p ON p.id = m.politician_id AND p.full_name = m.name
   WHERE g.id IS NULL OR p.id IS NULL;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0550 pre: not the open term measured for: %', bad; END IF;
  -- each mover must hold exactly one OTHER term, starting 2027-01-01, in a different office of the same county
  SELECT string_agg(m.name, ', ') INTO bad FROM cc0550_movers m
   WHERE (SELECT count(*) FROM essentials.office_terms t2 JOIN essentials.offices o2 ON o2.id = t2.office_id
           JOIN essentials.chambers c2 ON c2.id = o2.chamber_id JOIN essentials.governments g2 ON g2.id = c2.government_id
           WHERE t2.politician_id = m.politician_id AND t2.id <> m.term_id AND t2.term_start = DATE '2027-01-01'
             AND g2.state = 'IN' AND g2.geo_id = m.geo) <> 1
      OR (SELECT count(*) FROM essentials.office_terms t3 WHERE t3.politician_id = m.politician_id) <> 2;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0550 pre: expected exactly one 2027 term in the same county and two terms in all, for: %', bad; END IF;

  SELECT count(*) INTO n FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id JOIN essentials.governments g ON g.id = ch.government_id
   WHERE t.id = '${SURV}' AND t.politician_id = '${SR}' AND o.title = 'Surveyor' AND g.state = 'IN' AND g.geo_id = '18029';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0550 pre: the Dearborn surveyor term is not on the Kraus Sr. row'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '${SR}' AND full_name = 'Dennis Kraus Sr.'
     AND alternate_names = ARRAY['Dennis A Kraus','Dennis Kraus','Dennis Kraus, Jr']::text[];
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0550 pre: Kraus Sr. row or its alternate_names changed since measured'; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '${JR}';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0550 pre: the Kraus Jr. row already exists'; END IF;
END $$;

CREATE TEMP TABLE cc0550_plan ON COMMIT DROP AS
SELECT politician_id FROM cc0550_movers UNION SELECT '${SR}'::uuid;

-- A DIFFERENT person: the son (Jr., surveyor), not the father (Sr., council D4). The duplicate-name trigger strips the
-- suffix, so it reads them as one name.
SET LOCAL essentials.allow_duplicate_name = 'on';
INSERT INTO essentials.politicians (id, full_name, first_name, last_name, alternate_names, is_active, source)
VALUES ('${JR}', 'Dennis A. Kraus Jr.', 'Dennis', 'Kraus', ARRAY['Dennis Kraus, Jr', 'Dennis Kraus Jr.']::text[], true,
        'dearborncounty.org staff directory (read 2026-11-28): "Kraus Jr., Dennis A. Dearborn County Surveyor" — the son of council D4 member Dennis Kraus Sr. (CC_0550, Dearborn County IN)');

${A}

UPDATE essentials.office_terms t
   SET term_end = DATE '2026-12-31', how_ended = 'resigned', source = t.source || ' | ${NOTE}'
  FROM cc0550_movers m
 WHERE t.id = m.term_id AND t.term_end IS NULL;

UPDATE essentials.office_terms SET politician_id = '${JR}' WHERE id = '${SURV}' AND politician_id = '${SR}';

${B}

UPDATE essentials.politicians SET alternate_names = array_remove(alternate_names, 'Dennis Kraus, Jr') WHERE id = '${SR}';

DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM essentials.office_terms t JOIN cc0550_movers m ON m.term_id = t.id
   WHERE t.term_end = DATE '2026-12-31' AND t.how_ended = 'resigned' AND t.source LIKE '%(CC_0550)';
  IF n <> 9 THEN RAISE EXCEPTION 'CC_0550 post: % of 9 terms closed', n; END IF;
  -- on 2027-01-01 every mover holds exactly one office, and it is the new one
  SELECT string_agg(m.name, ', ') INTO bad FROM cc0550_movers m
   WHERE (SELECT count(*) FROM essentials.office_terms t WHERE t.politician_id = m.politician_id
            AND (t.term_start IS NULL OR t.term_start <= DATE '2027-01-01')
            AND (t.term_end IS NULL OR t.term_end >= DATE '2027-01-01')) <> 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0550 post: still holding two offices on 2027-01-01: %', bad; END IF;
  -- and today each still holds the old one (nothing vacated early)
  SELECT string_agg(m.name, ', ') INTO bad FROM cc0550_movers m
    LEFT JOIN essentials.office_terms t ON t.id = m.term_id
   WHERE NOT (t.term_start IS NULL OR t.term_start <= CURRENT_DATE) OR t.term_end < CURRENT_DATE;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0550 post: term no longer current today for: %', bad; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.office_terms t ON t.office_id = o.id JOIN cc0550_movers m ON m.term_id = t.id
   WHERE o.is_vacant;
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0550 post: % of the nine seats are flagged vacant while still held', n; END IF;

  SELECT count(*) INTO n FROM essentials.office_terms WHERE id = '${SURV}' AND politician_id = '${JR}';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0550 post: surveyor term not on the Kraus Jr. row'; END IF;
  SELECT count(*) INTO n FROM essentials.office_terms WHERE politician_id = '${SR}';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0550 post: Kraus Sr. holds % terms, expected his council term only', n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '${SR}' AND 'Dennis Kraus, Jr' = ANY (alternate_names);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0550 post: Kraus Sr. still carries the Jr. alternate name'; END IF;
  RAISE NOTICE 'CC_0550 OK: 9 terms close 2026-12-31 (each mover holds one office on 2027-01-01, all still held today); Kraus Jr. split from Kraus Sr.';
END $$;

COMMIT;
`;
writeFileSync('migrations/CC_0550_in_county_moving_holders_and_kraus_split.sql', sql);
console.log('wrote migrations/CC_0550_in_county_moving_holders_and_kraus_split.sql');
