-- CC_0647 — Missouri State Auditor, re-elected 2026-11-03: new term from 2027-01-11.
--
-- NOT YET APPLIED. ▶ APPLY BEFORE 2027-01-11 UTC (4pm Pacific on January 10). P1 refuses it from that day on.
-- One seat; the holder and the winner are the same person, so no name on screen changes, today or on the day.
--
-- WINNER: the result recorded for the 2026-11-03 general election; "called", not certified.
-- DATE: fixed by law. RSMo 29.015, read 2026-12-30, names the second Monday in January, which is 2027-01-11. An earlier working
--   note said chapter 29 names no day; it missed this section. Control: the same rule gives 2023-01-09, the start already
--   recorded for the current term from a news report of that day's oath.
--
-- NOT HERE, STILL WITHOUT AN OFFICIAL DAY (both re-elected; searched 2026-12-30):
--   OREGON GOVERNOR: ORS 176.010 starts the term when the Speaker publishes the returns before both houses. The Legislature's
--     2027 calendar shows "Org. Days Swearing In" on January 11 and does not name the Governor. On 2023-01-09 the House Journal
--     records the canvass and the oath in a joint session on that same organizational day, so January 11 is expected, not sourced:
--     https://www.oregonlegislature.gov/secretary-of-senate/Documents/2027%20Session%20Calendar.pdf
--   MARYLAND ATTORNEY GENERAL: Const. art. V § 1 starts the term at qualification. The General Assembly's 2027 dates list and the
--     Attorney General's news page name no oath day.
--
-- OLD VALUES: term 7f112e45-8173-418a-934e-3e6b67a6553c had term_end NULL and how_ended NULL (P2).
-- ROLLBACK: delete the office_terms row whose source ends 'CC_0647'; set term_end and how_ended NULL on that term; delete the
--   office_swearing_in row whose notes = 'CC_0647'.
--
-- @profile-decision: no-newcomer — the winner is already the holder
-- @incumbency-decision: no-effect — the election day 2026-11-03 stays covered by the same term, which closes on 2027-01-10; the
-- new term starts after the election

BEGIN;

CREATE TEMP TABLE cc0647_rule (k text PRIMARY KEY, term_start date, isodow int, basis text, authority text, src text) ON COMMIT DROP;
INSERT INTO cc0647_rule VALUES
  ('mo', DATE '2027-01-11', 1, 'statute', 'RSMo 29.015: "The state auditor shall hold office for a term of four years beginning at 12:00 noon on the second Monday in January next after his or her election and until a successor is elected and qualified"', 'https://revisor.mo.gov/main/OneSection.aspx?section=29.015');

CREATE TEMP TABLE cc0647_plan (k text, office_id uuid PRIMARY KEY, title text, old_term_id uuid, old_start date,
  person_id uuid UNIQUE, person text, race_id uuid) ON COMMIT DROP;
INSERT INTO cc0647_plan VALUES
  ('mo', '05be6416-ce09-4428-bf5a-9f7d43969adf', 'State Auditor', '7f112e45-8173-418a-934e-3e6b67a6553c', '2023-01-09',
   '07c45d17-2e7c-4e9f-833e-b4da59042139', 'Scott Fitzpatrick', '034ddb3f-570d-4d0a-9ca3-0f61dd59432e');

CREATE TEMP TABLE cc0647_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) AS terms,
       (SELECT count(*) FROM essentials.office_swearing_in) AS dates,
       (SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text))
          FROM essentials.office_current_holder) AS holders_md5,
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                              || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t WHERE t.id NOT IN (SELECT old_term_id FROM cc0647_plan)) AS other_terms_md5;

DO $p$
DECLARE bad text;
BEGIN
  -- P1 — early enough that every term changes on the calendar.
  IF CURRENT_DATE >= DATE '2027-01-11' THEN
    RAISE EXCEPTION 'CC_0647 P1: today is %. This file had to run before 2027-01-11; read the seats again first.', CURRENT_DATE;
  END IF;

  -- P2 — each seat is unflagged, held today by the pinned person under the pinned open term, with no other term scheduled.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.person, '; ') INTO bad FROM cc0647_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.offices o
       JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.office_id = o.id AND t.politician_id = s.person_id
        AND t.term_start = s.old_start AND t.term_end IS NULL AND t.how_ended IS NULL
       JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = s.person
       JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = s.person_id
      WHERE o.id = s.office_id AND o.title = s.title AND NOT o.is_vacant)
      OR EXISTS (SELECT 1 FROM essentials.office_next_term nx WHERE nx.office_id = s.office_id);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0647 P2: not in the state this file records: %', bad; END IF;

  -- P3 — the person is still the recorded winner of the pinned race for this same seat.
  SELECT string_agg(s.k || ' ' || s.title || ' / ' || s.person, '; ') INTO bad FROM cc0647_plan s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.race_candidates rc
       JOIN essentials.races r ON r.id = rc.race_id AND r.office_id = s.office_id
       JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
      WHERE rc.race_id = s.race_id AND rc.politician_id = s.person_id AND rc.result = 'won');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0647 P3: not the recorded winner: %', bad; END IF;

  -- P4 — the date is the second Monday of January, as the law names.
  SELECT string_agg(k || ' ' || term_start, '; ') INTO bad FROM cc0647_rule WHERE extract(isodow FROM term_start) <> isodow
      OR extract(month FROM term_start) <> 1 OR extract(day FROM term_start) NOT BETWEEN 8 AND 14;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0647 P4: not the second Monday of January: %', bad; END IF;
END
$p$;

INSERT INTO essentials.office_swearing_in (office_id, election_date, swearing_in_date, basis, authority, source, notes)
SELECT s.office_id, DATE '2026-11-03', r.term_start, r.basis, r.authority, r.src || ' (read 2026-12-30)', 'CC_0647'
  FROM cc0647_plan s JOIN cc0647_rule r USING (k);

SELECT s.k, s.title, essentials.seat_officeholder(
         p_office_id => s.office_id, p_politician_id => s.person_id, p_term_start => r.term_start,
         p_source => 'Elected 2026-11-03 (recorded as called). Term start: ' || r.authority || ' — ' || r.src || ', read 2026-12-30. CC_0647',
         p_how_started => 'elected', p_how_ended_prev => 'term_expired', p_allow_reelection => true)
  FROM cc0647_plan s JOIN cc0647_rule r USING (k);

DO $v$
DECLARE n bigint; m text; b record; bad text;
BEGIN
  SELECT * INTO b FROM cc0647_before;

  -- V1 — through the view a voter's page uses: each winner is active and is next from their date.
  SELECT string_agg(s.k || ' ' || s.title, '; ') INTO bad FROM cc0647_plan s JOIN cc0647_rule r USING (k)
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = s.person_id AND p.is_active)
      OR NOT EXISTS (SELECT 1 FROM essentials.office_next_term nx
                      WHERE nx.office_id = s.office_id AND nx.politician_id = s.person_id AND nx.term_start = r.term_start);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0647 V1: winner not shown as next, or archived: %', bad; END IF;

  -- V2 — each old term ends the day before.
  SELECT count(*) INTO n FROM cc0647_plan s JOIN cc0647_rule r USING (k)
    JOIN essentials.office_terms t ON t.id = s.old_term_id AND t.term_end = r.term_start - 1 AND t.how_ended = 'term_expired';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0647 V2: % of 1 old terms close the day before', n; END IF;

  -- V3 — nobody moved today, nationwide.
  SELECT md5(string_agg(office_id::text || ':' || COALESCE(politician_id::text, '-'), '|' ORDER BY office_id::text)) INTO m FROM essentials.office_current_holder;
  IF m IS DISTINCT FROM b.holders_md5 THEN RAISE EXCEPTION 'CC_0647 V3: the current-holder map changed; this file must move nobody today'; END IF;

  -- V4 — +1 term, +1 date, every other term identical.
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms + 1 THEN RAISE EXCEPTION 'CC_0647 V4: office_terms went % -> %', b.terms, n; END IF;
  SELECT count(*) INTO n FROM essentials.office_swearing_in;
  IF n <> b.dates + 1 THEN RAISE EXCEPTION 'CC_0647 V4: office_swearing_in went % -> %', b.dates, n; END IF;
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                        || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text)) INTO m
    FROM essentials.office_terms t
   WHERE t.id NOT IN (SELECT old_term_id FROM cc0647_plan) AND COALESCE(t.source, '') NOT LIKE '%. CC_0647';
  IF m IS DISTINCT FROM b.other_terms_md5 THEN RAISE EXCEPTION 'CC_0647 V4: a term outside this seat changed'; END IF;

  RAISE NOTICE 'CC_0647 OK: 1 term written; nobody moved today';
END
$v$;

COMMIT;
