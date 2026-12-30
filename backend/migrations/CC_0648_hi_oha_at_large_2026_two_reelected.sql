-- CC_0648 — Office of Hawaiian Affairs, at-large: Brickwood Galuteria and Keoni Souza, re-elected 2026-11-03: new terms.
--
-- APPLIED TO PRODUCTION BY HAND 2026-12-30 (2 terms, 1 note; read back). ⛔ Do not apply again: P1 refuses it.
-- Two seats; each winner already holds the seat, so no name on screen changes, today or later. "Since" on the profile keeps
--   2022-11-08, because the reader walks back through the same person's unbroken terms.
--
-- WHY CC_0470 LEFT THESE OUT: three winners sat on one race row against four at-large seats, and nothing on file said which
--   three seats were up. That is now answered by the State of Hawaii Office of Elections, "Elected Officials", read 2026-12-30:
--   its "Next Election" column says Keli'i Akina 2028; Ikaika Anderson, Brickwood Galuteria and Keoni Souza 2030.
--   So Akina's seat was not up. Anderson took John Waihee IV's seat, already recorded by CA_0858 and not touched here. Galuteria
--   and Souza keep their own. At-large seats carry no number, so "own seat" is our row, not a legal distinction.
--   https://elections.hawaii.gov/resources/elected-officials/
-- WINNERS: recorded as "called"; the same state page lists all three as holders through 2030.
-- DATE: fixed by law. HRS § 13D-5: the four-year term begins "on the day of the general election at which they are elected", so
--   2026-11-03. Same date and same shape as CC_0470 (Lindsey, Akaka). The oath ceremony of 2026-12-14 does not start the term.
--
-- NOT CHANGED: Anderson's start stays 2026-11-04, month precision; CA_0858 explains why. Akina's term stays open.
--
-- OLD VALUES: terms 237513d7-5d1c-44a7-96cc-528fed4e54e7 (Galuteria) and 21417ab9-47c2-4d9d-8383-599a0a43a614 (Souza) had
--   term_end NULL and how_ended NULL (P1). The office_swearing_in row of office 513b3cf7 has notes beginning "Written by CC_0469."
--   that call the race "NOT SEATABLE"; this file appends one sentence and removes nothing.
-- ROLLBACK: delete the two office_terms rows whose source ends 'CC_0648'; set term_end and how_ended NULL on the two terms above;
--   cut that notes value at ' | CC_0648'.
--
-- @profile-decision: no-newcomer — both winners already hold their seats
-- @incumbency-decision: no-effect — election day stays covered for both people: the old term closes 2026-11-02 and the same
-- person's new term starts 2026-11-03. V3 measures it.

BEGIN;

CREATE TEMP TABLE cc0648_plan (office_id uuid PRIMARY KEY, old_term_id uuid, person_id uuid UNIQUE, person text) ON COMMIT DROP;
INSERT INTO cc0648_plan VALUES
  ('0e586e28-66b2-4a63-a8b3-4f3f394274e3', '237513d7-5d1c-44a7-96cc-528fed4e54e7', '11e54ca2-ac74-4c4c-b9ea-3b68bb89f5d2', 'Brickwood Galuteria'),
  ('513b3cf7-0ca2-4049-b451-2c8db208222c', '21417ab9-47c2-4d9d-8383-599a0a43a614', 'afc76a94-a5f5-407b-a5fe-783c63886b2b', 'Keoni Souza');

CREATE TEMP TABLE cc0648_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) AS terms,
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder) AS holders_md5,
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                              || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t WHERE t.id NOT IN (SELECT old_term_id FROM cc0648_plan)) AS other_terms_md5;

DO $p$
DECLARE bad text; n bigint;
BEGIN
  -- P1 — each seat is an unflagged at-large seat, held by the pinned person under the pinned open term, and by no later term.
  SELECT string_agg(s.person, '; ') INTO bad FROM cc0648_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.offices o
       JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.office_id = o.id AND t.politician_id = s.person_id
        AND t.term_start = DATE '2022-11-08' AND t.term_end IS NULL AND t.how_ended IS NULL
       JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = s.person AND p.is_active
       JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = s.person_id
      WHERE o.id = s.office_id AND o.title = 'Office of Hawaiian Affairs At-large Trustee' AND NOT o.is_vacant)
      OR (SELECT count(*) FROM essentials.office_terms t WHERE t.office_id = s.office_id) <> 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0648 P1: not in the state this file records: %', bad; END IF;

  -- P2 — the pinned race still has exactly these two people and Ikaika Anderson as winners.
  SELECT string_agg(rc.full_name, ', ' ORDER BY rc.full_name) INTO bad FROM essentials.race_candidates rc
   WHERE rc.race_id = 'f477ea73-5a28-46a6-b0bb-f8dcbb89e494' AND rc.result = 'won';
  IF bad IS DISTINCT FROM 'Brickwood Galuteria, Ikaika Anderson, Keoni Souza' THEN
    RAISE EXCEPTION 'CC_0648 P2: the recorded winners are now: %', bad; END IF;
  SELECT count(*) INTO n FROM cc0648_plan s JOIN essentials.race_candidates rc
      ON rc.race_id = 'f477ea73-5a28-46a6-b0bb-f8dcbb89e494' AND rc.politician_id = s.person_id AND rc.result = 'won';
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0648 P2: % of 2 people are recorded winners', n; END IF;

  -- P3 — the third winner sits on a third at-large seat, so the three winners fill three different seats.
  SELECT count(*) INTO n FROM essentials.office_current_holder h
   WHERE h.office_id = 'ef6389c9-dd17-4de2-afcb-b5bd52a82556' AND h.politician_id = 'd4973bb3-5fff-42d3-ac8a-ed8e2097116e';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0648 P3: Ikaika Anderson is not the holder of the third seat'; END IF;

  -- P4 — the date on file for this race is the statute date.
  SELECT count(*) INTO n FROM essentials.office_swearing_in si
   WHERE si.office_id = '513b3cf7-0ca2-4049-b451-2c8db208222c' AND si.election_date = DATE '2026-11-03'
     AND si.swearing_in_date = DATE '2026-11-03' AND si.basis = 'statute';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0648 P4: the statute date 2026-11-03 is not on file for this race'; END IF;
END
$p$;

SELECT s.person, essentials.seat_officeholder(
         p_office_id => s.office_id, p_politician_id => s.person_id, p_term_start => DATE '2026-11-03',
         p_source => 'Elected 2026-11-03 (recorded as called); State of Hawaii Office of Elections lists the next election for this holder as 2030 — '
           || 'https://elections.hawaii.gov/resources/elected-officials/, read 2026-12-30. Term start: HRS § 13D-5, "beginning on the day of '
           || 'the general election at which they are elected". Re-elected trustee. CC_0648',
         p_how_started => 'elected', p_how_ended_prev => 'term_expired', p_allow_reelection => true)
  FROM cc0648_plan s;

UPDATE essentials.office_swearing_in
   SET notes = notes || ' | CC_0648: resolved 2026-12-30. The state list of elected officials shows which three seats were up; all three winners are seated.',
       updated_at = now()
 WHERE office_id = '513b3cf7-0ca2-4049-b451-2c8db208222c' AND election_date = DATE '2026-11-03' AND notes NOT LIKE '%| CC_0648%';

DO $v$
DECLARE n bigint; m text; b record;
BEGIN
  SELECT * INTO b FROM cc0648_before;

  -- V1 — each seat: old term closed the day before, new term open, same person.
  SELECT count(*) INTO n FROM cc0648_plan s
    JOIN essentials.office_terms o ON o.id = s.old_term_id AND o.term_end = DATE '2026-11-02' AND o.how_ended = 'term_expired'
    JOIN essentials.office_terms t ON t.office_id = s.office_id AND t.politician_id = s.person_id
     AND t.term_start = DATE '2026-11-03' AND t.term_end IS NULL AND t.source LIKE '%. CC_0648';
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0648 V1: % of 2 seats carry the closed and the new term', n; END IF;

  -- V2 — nobody moved, nationwide, and the race has left the pending list.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text)) INTO m FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN RAISE EXCEPTION 'CC_0648 V2: the current-holder map changed'; END IF;
  SELECT count(*) INTO n FROM essentials.office_pending_winner WHERE race_id = 'f477ea73-5a28-46a6-b0bb-f8dcbb89e494';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0648 V2: the race is still pending'; END IF;

  -- V3 — both are stored as incumbents in the race, and a term of theirs covers election day.
  SELECT count(*) INTO n FROM cc0648_plan s
    JOIN essentials.race_candidates rc ON rc.race_id = 'f477ea73-5a28-46a6-b0bb-f8dcbb89e494' AND rc.politician_id = s.person_id AND rc.is_incumbent
   WHERE EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = s.office_id AND t.politician_id = s.person_id
                    AND (t.term_start IS NULL OR t.term_start <= DATE '2026-11-03') AND (t.term_end IS NULL OR t.term_end >= DATE '2026-11-03'));
  IF n <> 2 THEN RAISE EXCEPTION 'CC_0648 V3: % of 2 incumbents covered on election day', n; END IF;

  -- V4 — +2 terms, every other term identical.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms + 2 THEN RAISE EXCEPTION 'CC_0648 V4: office_terms went % -> %', b.terms, n; END IF;
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                        || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text)) INTO m
    FROM essentials.office_terms t
   WHERE t.id NOT IN (SELECT old_term_id FROM cc0648_plan) AND COALESCE(t.source, '') NOT LIKE '%. CC_0648';
  IF m IS DISTINCT FROM b.other_terms_md5 THEN RAISE EXCEPTION 'CC_0648 V4: a term outside these seats changed'; END IF;

  RAISE NOTICE 'CC_0648 OK: 2 terms written; nobody moved';
END
$v$;

COMMIT;
