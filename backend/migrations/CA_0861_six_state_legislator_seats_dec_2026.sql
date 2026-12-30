-- CA_0861 — six state legislator seats that differ from the chambers' own rosters (issue 2987): NC Senate 4, ND House 10,
-- TX Senate 14, TX Senate 22 with TX House 96 (one move), WA House 16 Position 2.
--
-- APPLIED to production 2026-12-30. The template incumbency guard (incumbency_before) was added to the file after that run; it was then run in a
--   rolled-back rehearsal from the restored old values, and passed. The applied text had V5, which asks the same of these seats.
--
-- SOURCES, all read 2026-12-30
--   NC S4   ncleg.gov/Members/MemberList/S: "Buck Newton (R) (Resigned 12/16/26) District 4". Carolina Journal: resigned Dec. 16,
--           Utilities Commission seat effective Dec. 17. No appointee is listed. Last day 2026-12-16 (as CA_0557 reads the same print).
--   ND H10  ndlegis.gov/biography/jared-hendrix: "Deceased December 13, 2026". The district party named Caleb Collado on
--           2026-12-28 (KFGO, Prairie Public), but the Legislature does not list him and no start date is published: NOT seated here.
--   TX S14  senate.texas.gov/member.php?d=14: "This Senate seat is currently vacant." It prints no date. The date is Eckhardt's own post
--           of 2026-12-07 (x.com/SarahEckhardtTX/status/2130073893872529419: "Today, I notified the governor of my resignation from the
--           Texas Senate, effective immediately"); The Texan reports the same Monday. Last day 2026-12-07.
--   TX S22  senate.texas.gov/member.php?d=22: David Cook, "House Member, 2021 - 2026; Senate Member: 2026 - present", "First elected
--           to the Senate in a 2026 special election"; press item 12/07/2026 "Oath of Office Ceremony for Senator David L. Cook"
--           (videoplayer.php?vid=22910). First day 2026-12-07.
--   TX H96  house.texas.gov/members/96 names no member. No separate House end date is published, so the House term ends the day
--           before the Senate oath (2026-12-06), how_ended 'unknown'. That end date is inferred from the oath.
--   WA H16  leg.wa.gov/legislators lists Colin Hastings and Mark Klicker, not Rude; the Legislature's member service
--           (wslwebservices.leg.wa.gov SponsorService, 2027-28) lists Hastings, id 36588. Dates are press: Rude resigned Oct. 31
--           (Washington State Standard, connellwa.com); four county commissions appointed Hastings on Tuesday 2026-12-01 and a
--           superior court judge swore him in after the vote (Yakima Herald / Tri-City Herald, connellwa.com, NBC Right Now).
--
-- WA: RUDE'S 2027 TERM IS DELETED. CC_0488 seated him from 2027-01-11 because he won on 2026-11-03, but he resigned on Oct. 31 to take
--   another job and does not serve it. Commissioners plan to reappoint Hastings on 2027-01-12, and the 2027-28 member list already has him,
--   so his term is left open. ▶ Re-read the roster after 2027-01-12. Rude's race row said is_incumbent true; he was not in office on
--   election day, so it becomes false. His 'won' result stays: it is true.
-- ▶ NC S4's winner takes office 2027-01-01 and TX winners 2027-01-12; neither is seated here. Clear is_vacant when they are.
--
-- OLD VALUES (read 2026-12-30)
--   offices: the four vacated and WA had is_vacant false, vacant_since NULL. TX S22 (ddd89781) had is_vacant true, vacant_since 2026-05-27.
--   terms: Newton 3ce7b282, Hendrix a0739adb, Eckhardt d0c80f5a, Cook e3a60a00: term_end NULL, how_ended NULL.
--     Rude 560846ed: term_end 2027-01-10, how_ended 'term_expired'.
--   deleted row: 8655882b-2f52-4834-a0a4-1cfd351eb4e5, office d596a066-252e-4d53-a052-32400895a15d, politician a2960d00-9348-4a98-82b9-2cf2320669b6,
--     term_start 2027-01-11 (day), term_end NULL, how_started 'elected', source as CC_0488 writes it.
--   race_candidates 691653a7-2a48-41c0-b414-ebf4e89c51d5: is_incumbent true.
--   politicians a2960d00 (Rude): email_addresses {skyler.rude@leg.wa.gov}, his legislative address.
-- ROLLBACK: put those back, strip the ' | vacated: …CA_0861' / ' | closed CA_0861…' suffixes, delete the two terms and the
--   contact and politician rows whose source ends 'CA_0861'.
--
-- @incumbency-decision: gated — closes five terms, deletes Rude's 2027 term and opens Cook's and Hastings's; Rude's race row is corrected to false, and the guard and V5 allow no contradiction after
-- @profile-decision: follow-up — Colin Hastings (photo); his office phone and email are written here. David Cook keeps his photo

BEGIN;

CREATE TEMP TABLE pa_out (office_id uuid PRIMARY KEY, dt text, geo text, term_id uuid, pid uuid, who text, old_end date,
  last_day date, how text, src text) ON COMMIT DROP;
INSERT INTO pa_out VALUES
 ('a7b52e62-d7ec-4abd-af72-b4a4451e2e0f','STATE_UPPER','37004','3ce7b282-072e-4f97-9967-bc7d2914d9b5','9ce52d3c-b1d6-4ff5-9054-33aa14bc441e','Buck Newton',NULL,'2026-12-16','resigned',
  'https://www.ncleg.gov/Members/MemberList/S, read 2026-12-30: "Buck Newton (R) (Resigned 12/16/26) District 4". CA_0861'),
 ('4e450942-35a0-4ea0-b5ba-47df321fa76c','STATE_LOWER','38010','a0739adb-a0ed-4dfd-8a74-f3d5a5eae59c','19c2c004-7d7c-4150-b27d-77fe80efead2','Jared Hendrix',NULL,'2026-12-13','died',
  'https://ndlegis.gov/biography/jared-hendrix, read 2026-12-30: "Deceased December 13, 2026". CA_0861'),
 ('55def416-585e-4bfd-9ff0-b8c863d26852','STATE_UPPER','48014','d0c80f5a-8f69-4dde-b826-66fe33f42bc9','2775a1c4-d7e5-45ce-9633-f1ad137c546a','Sarah Eckhardt',NULL,'2026-12-07','resigned',
  'https://senate.texas.gov/member.php?d=14, read 2026-12-30: "This Senate seat is currently vacant." Date: her post of 2026-12-07, https://x.com/SarahEckhardtTX/status/2130073893872529419, "effective immediately". CA_0861'),
 ('caa3ff4f-1532-4e3a-9640-e39d39a54171','STATE_LOWER','48096','e3a60a00-0311-49a6-9f73-97e719b24324','5249613b-40df-4458-830d-cdbb121961dc','David Cook',NULL,'2026-12-06','unknown',
  'https://house.texas.gov/members/96, read 2026-12-30, names no member; he took the Senate District 22 oath on 2026-12-07 (https://senate.texas.gov/member.php?d=22). End date is the day before that oath; the House publishes none. CA_0861'),
 ('d596a066-252e-4d53-a052-32400895a15d','STATE_LOWER','53016','560846ed-73be-4f12-9c5b-2b5a761d55e7','a2960d00-9348-4a98-82b9-2cf2320669b6','Skyler Rude','2027-01-10','2026-10-31','resigned',
  'https://leg.wa.gov/legislators/, read 2026-12-30, no longer lists him; resigned Oct. 31 (https://washingtonstatestandard.com/2026/09/29/wa-state-lawmaker-to-resign-3-days-before-the-election/). CA_0861');

CREATE TEMP TABLE pa_in (office_id uuid PRIMARY KEY, pid uuid, who text, start date, how text, src text) ON COMMIT DROP;
INSERT INTO pa_in VALUES
 ('ddd89781-d31c-442a-bd51-8aaebf178006','5249613b-40df-4458-830d-cdbb121961dc','David Cook','2026-12-07','elected',
  'https://senate.texas.gov/member.php?d=22, read 2026-12-30: "Senate Member: 2026 - present", "First elected to the Senate in a 2026 special election"; press item 12/07/2026 "Oath of Office Ceremony for Senator David L. Cook". CA_0861'),
 ('d596a066-252e-4d53-a052-32400895a15d','e33f7c0b-4d0c-4a52-9f0a-5b1b7a6c2d16','Colin Hastings','2026-12-01','appointed',
  'https://leg.wa.gov/legislators/ and wslwebservices.leg.wa.gov SponsorService 2027-28 (id 36588), read 2026-12-30, list him for District 16; appointed and sworn 2026-12-01 (https://www.connellwa.com/colin-hastings-appointed-16th-legislative-district/; Yakima Herald, 2026-12-02). CA_0861');

CREATE TEMP TABLE pa_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) terms,
       (SELECT count(*) FROM essentials.offices WHERE is_vacant) flagged,
       (SELECT count(*) FROM essentials.offices_missing_terms) missing;
CREATE TEMP TABLE pa_holders ON COMMIT DROP AS
SELECT office_id, politician_id FROM essentials.office_current_holder WHERE politician_id IS NOT NULL;

DO $p$
DECLARE n int;
BEGIN
  -- P1: the five seats, unflagged, each held today by the person named, under the pinned term.
  SELECT count(*) INTO n FROM pa_out x
    JOIN essentials.offices o ON o.id = x.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.districts d ON d.id = o.district_id AND d.district_type = x.dt AND d.geo_id = x.geo
    JOIN essentials.office_terms t ON t.id = x.term_id AND t.office_id = o.id AND t.politician_id = x.pid AND t.term_end IS NOT DISTINCT FROM x.old_end
    JOIN essentials.politicians p ON p.id = x.pid AND p.full_name = x.who
    JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = x.pid;
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0861 P1: % of 5 outgoing seats are as the header records', n; END IF;
  -- P2: TX S22 is the flagged, empty seat with Birdwell's closed term alone.
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id AND d.district_type = 'STATE_UPPER' AND d.geo_id = '48022'
   WHERE o.id = 'ddd89781-d31c-442a-bd51-8aaebf178006' AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = '2026-05-27'
     AND (SELECT array_agg(t.term_end) FROM essentials.office_terms t WHERE t.office_id = o.id) = ARRAY[DATE '2026-05-26'];
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0861 P2: TX Senate 22 is not the vacant seat the header records'; END IF;
  -- P3: Rude's 2027 term and his one race row; none of the other four outgoing people has a race for the seat they leave.
  SELECT count(*) INTO n FROM essentials.office_terms WHERE id = '8655882b-2f52-4834-a0a4-1cfd351eb4e5' AND office_id = 'd596a066-252e-4d53-a052-32400895a15d'
     AND politician_id = 'a2960d00-9348-4a98-82b9-2cf2320669b6' AND term_start = '2027-01-11' AND term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0861 P3a: Rude''s 2027 term is not as the header records'; END IF;
  SELECT count(*) INTO n FROM essentials.race_candidates rc JOIN essentials.races r ON r.id = rc.race_id JOIN pa_out x ON x.pid = rc.politician_id AND x.office_id = r.office_id;
  IF n <> 1 OR NOT EXISTS (SELECT 1 FROM essentials.race_candidates WHERE id = '691653a7-2a48-41c0-b414-ebf4e89c51d5' AND is_incumbent AND politician_id = 'a2960d00-9348-4a98-82b9-2cf2320669b6')
    THEN RAISE EXCEPTION 'CA_0861 P3b: race rows for these seats are not Rude''s one (found %)', n; END IF;
  -- P4: Hastings is new.
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = 'e33f7c0b-4d0c-4a52-9f0a-5b1b7a6c2d16' OR (lower(last_name) = 'hastings' AND lower(first_name) LIKE 'col%');
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0861 P4: a Colin Hastings row already exists'; END IF;
END $p$;

-- The people whose terms this file writes, and what their race rows said before (the template's incumbency guard).
CREATE TEMP TABLE pa_people ON COMMIT DROP AS SELECT pid AS politician_id FROM pa_out UNION SELECT pid FROM pa_in;
CREATE TEMP TABLE incumbency_before ON COMMIT DROP AS
SELECT rc.id              AS race_candidate_id,
       rc.politician_id,
       rc.is_incumbent    AS stored,
       EXISTS (SELECT 1 FROM essentials.office_terms t
                 JOIN essentials.offices o2 ON o2.id = t.office_id
                WHERE t.politician_id = rc.politician_id
                  AND (t.office_id = r.office_id
                       OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                  AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                  AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
              )            AS expected
  FROM essentials.race_candidates rc
  JOIN essentials.races     r  ON r.id  = rc.race_id
  JOIN essentials.offices   ro ON ro.id = r.office_id
  JOIN essentials.elections e  ON e.id  = r.election_id
 WHERE e.election_date >= CURRENT_DATE - INTERVAL '1 year'
   AND rc.politician_id IS NOT NULL
   AND rc.politician_id IN (SELECT politician_id FROM pa_people);

-- WA: the term that will not be served, the race flag, and the outgoing member's legislative email.
DELETE FROM essentials.office_terms WHERE id = '8655882b-2f52-4834-a0a4-1cfd351eb4e5';
UPDATE essentials.race_candidates SET is_incumbent = false WHERE id = '691653a7-2a48-41c0-b414-ebf4e89c51d5';
UPDATE essentials.politicians SET email_addresses = NULL WHERE id = 'a2960d00-9348-4a98-82b9-2cf2320669b6';
UPDATE essentials.office_terms t SET term_end = x.last_day, how_ended = x.how, source = t.source || ' | closed CA_0861: ' || x.src
  FROM pa_out x WHERE t.id = x.term_id AND x.geo = '53016';

-- The four seats left empty. vacate_office takes the first empty day.
SELECT x.who, essentials.vacate_office(x.office_id, x.last_day + 1, x.src, x.how) FROM pa_out x WHERE x.geo <> '53016' ORDER BY x.geo;

INSERT INTO essentials.politicians (id, full_name, first_name, last_name, is_active, source, data_source)
SELECT pid, who, 'Colin', 'Hastings', true, src, 'manual' FROM pa_in WHERE who = 'Colin Hastings';
INSERT INTO essentials.politician_contacts (politician_id, source, email, phone, contact_type)
SELECT pid, 'wslwebservices.leg.wa.gov SponsorService 2027-28, read 2026-12-30. CA_0861', 'Colin.Hastings@leg.wa.gov', '(360) 786-7828', 'office'
  FROM pa_in WHERE who = 'Colin Hastings';

SELECT i.who, essentials.seat_officeholder(i.office_id, i.pid, i.start, i.src, i.how) FROM pa_in i ORDER BY i.who;
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id = 'ddd89781-d31c-442a-bd51-8aaebf178006';

DO $$
DECLARE
  v_planned  int;
  v_scoped   int;
  v_people   int;
  v_created  int;
  v_repaired int;
  v_detail   text;
BEGIN
  SELECT count(*) INTO v_planned FROM pa_people;
  SELECT count(DISTINCT politician_id), count(*) INTO v_people, v_scoped FROM incumbency_before;

  -- 🔴 AN EMPTY SCOPE PASSES EVERYTHING BELOW VACUOUSLY, AND IT HAS TWO OPPOSITE CAUSES. Either
  -- nobody you touched has run recently — the common, correct case — or your plan table is not the
  -- one the scope subquery reads, in which case this gate is switched off and looks identical.
  -- Counting the PLAN separately is what tells them apart: "4 planned, 0 with a race" is the first,
  -- "0 planned" is the second. Reading `incumbency_before` alone cannot distinguish them, which is
  -- how an earlier draft of this template reported a deliberately mis-pointed plan as fine.
  IF v_planned = 0 THEN
    RAISE EXCEPTION 'incumbency guard: the plan table is EMPTY, so this gate asserted nothing. '
      'Point it at the politicians whose office_terms rows this migration writes.';
  END IF;
  RAISE NOTICE 'incumbency guard: % person/people planned, % with a race row in the last year (% row(s))',
    v_planned, v_people, v_scoped;

  WITH after_state AS (
    SELECT rc.id              AS race_candidate_id,
           rc.is_incumbent    AS stored,
           EXISTS (SELECT 1 FROM essentials.office_terms t
                     JOIN essentials.offices o2 ON o2.id = t.office_id
                    WHERE t.politician_id = rc.politician_id
                      AND (t.office_id = r.office_id
                           OR (r.seats > 1 AND ro.chamber_id IS NOT NULL AND o2.chamber_id = ro.chamber_id))
                      AND (t.term_start IS NULL OR t.term_start <= e.election_date)
                      AND (t.term_end   IS NULL OR t.term_end   >= e.election_date)
                  )            AS expected
      FROM essentials.race_candidates rc
      JOIN essentials.races     r  ON r.id  = rc.race_id
      JOIN essentials.offices   ro ON ro.id = r.office_id
      JOIN essentials.elections e  ON e.id  = r.election_id
     WHERE rc.id IN (SELECT race_candidate_id FROM incumbency_before)
  ),
  cmp AS (
    SELECT b.race_candidate_id,
           b.politician_id,
           a.stored,
           a.expected,
           (b.stored IS DISTINCT FROM b.expected) AS drifted_before,
           (a.stored IS DISTINCT FROM a.expected) AS drifted_after
      FROM incumbency_before b
      JOIN after_state a USING (race_candidate_id)
  )
  SELECT count(*) FILTER (WHERE NOT c.drifted_before AND c.drifted_after),
         count(*) FILTER (WHERE c.drifted_before AND NOT c.drifted_after),
         string_agg(
           format('    %s — race_candidate %s says is_incumbent=%s, office_terms now say %s',
                  coalesce(p.full_name, '(unnamed)'), c.race_candidate_id, c.stored, c.expected),
           E'\n' ORDER BY coalesce(p.full_name, ''))
           FILTER (WHERE NOT c.drifted_before AND c.drifted_after)
    INTO v_created, v_repaired, v_detail
    FROM cmp c
    LEFT JOIN essentials.politicians p ON p.id = c.politician_id;

  IF v_repaired > 0 THEN
    RAISE NOTICE 'incumbency guard: % race row(s) that drifted BEFORE this migration now agree with office_terms', v_repaired;
  END IF;

  IF v_created > 0 THEN
    RAISE EXCEPTION E'incumbency guard: % race row(s) agreed with essentials.office_terms before this migration and contradict it now.\n%\n\nThis is what `check:incumbency` will say on the NEXT push to master, under somebody else''s name. Settle it here.\n  • Newcomer — the date is right and the race row is wrong. Set race_candidates.is_incumbent = false IN THIS MIGRATION.\n  • Re-elected — the race row is right and the DATE is wrong: you have written their latest term''s start as the start of their whole tenure. Leave term_start NULL, or write the real first term.\nThe two look identical from the predicate. Read the person. See CC_0396''s header for the worked split of seven such rows.',
      v_created, coalesce(v_detail, '    (no detail)');
  END IF;
END $$;

DO $v$
DECLARE n int; m text; b record;
BEGIN
  SELECT * INTO b FROM pa_before;
  -- V1: every closed term ends on its planned day for its planned reason.
  SELECT count(*) INTO n FROM pa_out x JOIN essentials.office_terms t ON t.id = x.term_id AND t.term_end = x.last_day AND t.how_ended = x.how AND t.source LIKE '%CA_0861';
  IF n <> 5 THEN RAISE EXCEPTION 'CA_0861 V1: % of 5 terms closed as planned', n; END IF;
  -- V2: four seats empty and flagged from the next day; two seats held by the right person, unflagged.
  SELECT count(*) INTO n FROM pa_out x JOIN essentials.offices o ON o.id = x.office_id AND o.is_vacant AND (o.vacant_since AT TIME ZONE 'UTC')::date = x.last_day + 1
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder h WHERE h.office_id = o.id AND h.politician_id IS NOT NULL);
  IF n <> 4 THEN RAISE EXCEPTION 'CA_0861 V2a: % of 4 seats are empty and flagged', n; END IF;
  SELECT count(*) INTO n FROM pa_in i JOIN essentials.offices o ON o.id = i.office_id AND NOT o.is_vacant AND o.vacant_since IS NULL
    JOIN essentials.office_current_holder h ON h.office_id = i.office_id AND h.politician_id = i.pid AND h.term_start = i.start;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0861 V2b: % of 2 seats are held by the new member', n; END IF;
  -- V3: no other seat in the country changed holder.
  SELECT string_agg(DISTINCT z.office_id::text, ', ') INTO m FROM (
    (SELECT office_id, politician_id FROM pa_holders EXCEPT SELECT office_id, politician_id FROM essentials.office_current_holder)
    UNION ALL
    (SELECT office_id, politician_id FROM essentials.office_current_holder WHERE politician_id IS NOT NULL EXCEPT SELECT office_id, politician_id FROM pa_holders)) z
   WHERE z.office_id NOT IN (SELECT office_id FROM pa_out UNION SELECT office_id FROM pa_in);
  IF m IS NOT NULL THEN RAISE EXCEPTION 'CA_0861 V3: other seats changed holder: %', m; END IF;
  -- V4: totals. Terms +2 -1; flags +4 -1; no office lost its last term row.
  SELECT count(*) INTO n FROM essentials.office_terms;            IF n <> b.terms + 1   THEN RAISE EXCEPTION 'CA_0861 V4 terms: % -> %', b.terms, n; END IF;
  SELECT count(*) INTO n FROM essentials.offices WHERE is_vacant; IF n <> b.flagged + 3 THEN RAISE EXCEPTION 'CA_0861 V4 flags: % -> %', b.flagged, n; END IF;
  SELECT count(*) INTO n FROM essentials.offices_missing_terms;   IF n <> b.missing     THEN RAISE EXCEPTION 'CA_0861 V4 drift: % -> %', b.missing, n; END IF;
  -- V5: no race row for a touched seat contradicts who held it on election day.
  SELECT count(*) INTO n FROM essentials.race_candidates rc JOIN essentials.races r ON r.id = rc.race_id JOIN essentials.elections e ON e.id = r.election_id
   WHERE r.office_id IN (SELECT office_id FROM pa_out UNION SELECT office_id FROM pa_in) AND rc.politician_id IS NOT NULL
     AND rc.is_incumbent IS DISTINCT FROM EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = r.office_id AND t.politician_id = rc.politician_id
           AND (t.term_start IS NULL OR t.term_start <= e.election_date) AND (t.term_end IS NULL OR t.term_end >= e.election_date));
  IF n <> 0 THEN RAISE EXCEPTION 'CA_0861 V5: % race row(s) contradict the terms', n; END IF;
  -- V6: Eckhardt's Comptroller term from 2027-01-01 is untouched.
  SELECT count(*) INTO n FROM essentials.office_terms WHERE id = 'ac5c81c4-b19f-45cc-b468-64d4d41d95d0' AND term_start = '2027-01-01' AND term_end IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0861 V6: Eckhardt''s Comptroller term changed'; END IF;
  RAISE NOTICE 'CA_0861 OK: NC S4, ND H10, TX S14, TX H96 vacant; TX S22 David Cook; WA H16-2 Colin Hastings';
END $v$;

COMMIT;
