-- CC_0625 — District of Columbia city offices: two at-large Council seats that are wrong today, and the five seats that
-- change hands on 2027-01-02 (Mayor, Council Ward 1, Council at-large, State Board of Education Wards 5 and 6).
--
-- NOT YET APPLIED. ▶ APPLY BEFORE 2027-01-02 UTC (4pm Pacific on 2027-01-01). P1 refuses it later.
--
-- ▶▶ BEFORE APPLYING, read https://dccouncil.gov/councilmembers/ for Robert White's old at-large seat.
--    Read 2026-12-28, it listed Jamal Holtz. The DC Democratic State Committee chose Corey Shaw Jr. on 2026-12-17 to
--    follow Holtz, who had said they would resign on 2026-12-18 (hillrag.com, 2026-12-08); 51st.news on 2026-12-23 said
--    Shaw "will soon become" a member. No source gives a day for Shaw's oath. The body's own list outranks the press, so
--    this file seats Holtz. If the list names Shaw, get the oath date and add Shaw's term. No gate here can see this.
--
-- ─── WRONG TODAY ────────────────────────────────────────────────────────────────────────────────────────────────
--   Crawford's seat (Kenyan McDuffie's): Elissa Silverman won the 2026-06-16 special election and was sworn in on
--     2026-07-17 (dccouncil.gov/elissa-silverman-to-be-sworn-in-as-at-large-councilmember/). Re-elected 2026-11-03, so
--     Silverman's term stays open and nothing about that seat changes in January.
--   White's seat: Robert C. White, Jr. resigned on 2026-11-02 (wjla.com and DC News Now, that day), to be eligible for
--     Delegate under 2 U.S.C. § 25a(b)(3). Last day 2026-11-02, so the seat was empty 2026-11-03 to 2026-11-08. Holtz
--     was sworn in on 2026-11-09 (dccouncil.gov/jamal-holtz-to-be-sworn-in-as-at-large-councilmember/; hillrag.com).
--     seat_officeholder would close White at 2026-11-08, publishing six days White did not serve, so White's term is
--     closed first, explicitly. A special election fills the seat on 2027-04-06.
--
-- ─── 2027-01-02 ─────────────────────────────────────────────────────────────────────────────────────────────────
--   Results: DC Board of Elections, "General Election 2026 - Certified Results"
--   (electionresults.dcboe.org/election_results/2026-General-Election), read 2026-12-28. AP marks the same winners
--   certified. Start date: D.C. Code § 1-204.21(b) (Mayor) and § 1-204.01 (Council), noon on January 2nd;
--   § 38-2651 (State Board of Education), 12:01 p.m. on January 2.
--   Re-elected, so left alone: Mendelson, Schwalb, Silverman, Frumin, Parker, Allen, Strauss, Ben Williams, Goulet.
--   We hold no office row for the U.S. (shadow) Representative; none is added here.
--
-- 🔴 WARD 4 IS NOT IN THIS FILE. Lewis George leaves it on becoming Mayor. Ending that term here would make the seat
--   DISAPPEAR from address search on 2027-01-02 (the CC_0590 trap: a closed term with no is_vacant flag), and setting the
--   flag today would mark a held seat empty. CC_0626 does both at once, on or after the date. Until it runs, Lewis George
--   shows in both seats.
--
-- ─── OLD VALUES THIS FILE OVERWRITES ────────────────────────────────────────────────────────────────────────────
--   The seven terms pinned in cc0625_seat (holder_term_id) each had term_start NULL, term_end NULL, how_ended NULL.
--   Starts stay NULL: nobody's tenure is dated here.
--   ROLLBACK: delete the seven office_terms rows whose source ends 'CC_0625'; set term_end and how_ended to NULL on the
--   seven pinned terms; delete the six politicians rows whose source ends 'CC_0625'.
--
-- @incumbency-decision: no-effect — we hold no DC races, and nobody whose term changes here has a race_candidates row (P5)
-- @profile-decision: follow-up — six new people have a name and a source only; photos and contacts wait for the Council's
-- and the State Board's own pages after 2027-01-02

BEGIN;

CREATE TEMP TABLE cc0625_person (id uuid PRIMARY KEY, external_id bigint, full_name text, first_name text, last_name text, src text) ON COMMIT DROP;
INSERT INTO cc0625_person VALUES
  ('5a592129-771f-4aa1-928a-a732de1287a3', -600031, 'Elissa Silverman',  'Elissa', 'Silverman', 'dccouncil.gov/councilmembers/, read 2026-12-28. CC_0625'),
  ('e97b48f3-7e4c-47ca-9073-9ace0f83b38c', -600032, 'Jamal Holtz',       'Jamal',  'Holtz',     'dccouncil.gov/councilmembers/, read 2026-12-28. CC_0625'),
  ('ccfd87f2-a8a2-4ab7-a196-a0667f32e872', -600033, 'Aparna Raj',        'Aparna', 'Raj',       'DC Board of Elections certified results, 2026-11-03, read 2026-12-28. CC_0625'),
  ('fc8a5442-a611-4c6c-afc4-1b3728d3634b', -600034, 'Oye Owolewa',       'Oye',    'Owolewa',   'DC Board of Elections certified results, 2026-11-03, read 2026-12-28. CC_0625'),
  ('a3416400-7143-4e29-a382-0707ff22d932', -600035, 'Lynn Jennings',     'Lynn',   'Jennings',  'DC Board of Elections certified results, 2026-11-03, read 2026-12-28. CC_0625'),
  ('0cbfbf3c-d784-4d9c-abda-4dfcc6fb4c11', -600036, 'Amber A. Williams', 'Amber',  'Williams',  'DC Board of Elections certified results, 2026-11-03, read 2026-12-28. CC_0625');

CREATE TEMP TABLE cc0625_seat (
  office_id uuid PRIMARY KEY, title text, holder_term_id uuid, holder_id uuid, holder text,
  last_day date, how_ended text, new_id uuid, new_name text, new_start date, how_started text, src text
) ON COMMIT DROP;
INSERT INTO cc0625_seat VALUES
  ('41302724-5f99-44e0-93fc-463175e239ee', 'Council Member (At-Large)', 'c5f2f346-8ab3-4165-8847-7fcd81bd49f6',
   '0719a80b-0d23-4492-b125-f51be48c0cf7', 'Doni Crawford', '2026-07-16', 'defeated',
   '5a592129-771f-4aa1-928a-a732de1287a3', 'Elissa Silverman', '2026-07-17', 'elected',
   'Won the 2026-06-16 special election; sworn in 2026-07-17 (dccouncil.gov notice of 2026-07-15). CC_0625'),
  ('8f6caeee-9517-406c-8a03-5a677c6d6d2c', 'Council Member (At-Large)', 'ba4514b3-d188-4a2e-80a5-6750b10be0e7',
   '934c4013-9631-475d-8749-67dc942a3111', 'Robert C. White, Jr.', '2026-11-02', 'resigned',
   'e97b48f3-7e4c-47ca-9073-9ace0f83b38c', 'Jamal Holtz', '2026-11-09', 'appointed',
   'Appointed by the DC Democratic State Committee; sworn in 2026-11-09 (dccouncil.gov notice of 2026-11-06). CC_0625'),
  ('57545b33-b060-4aa3-ae02-86ce61282eee', 'Mayor', '20b8487a-6b13-4fbf-a20c-412c162458a7',
   'f0711297-5348-4f50-b8fa-10cebafe410c', 'Muriel Bowser', '2027-01-01', 'term_expired',
   '5744694e-1e6b-4aee-a029-6fb0f01b4aac', 'Janeese Lewis George', '2027-01-02', 'elected',
   'Elected 2026-11-03, DC Board of Elections certified results; term begins 2027-01-02 (D.C. Code § 1-204.21(b)). CC_0625'),
  ('049a7089-b8b7-48ef-abb4-50d86940963b', 'Council Member (Ward 1)', '7e7e0fad-dfa4-4309-bb16-c2d0a114f089',
   '90f6856a-3328-43ec-8b7f-c57f4eb2e6fb', 'Brianne K. Nadeau', '2027-01-01', 'term_expired',
   'ccfd87f2-a8a2-4ab7-a196-a0667f32e872', 'Aparna Raj', '2027-01-02', 'elected',
   'Elected 2026-11-03, DC Board of Elections certified results; term begins 2027-01-02 (D.C. Code § 1-204.01). CC_0625'),
  ('f2159471-8bd3-4d98-9f69-cf943d38da44', 'Council Member (At-Large)', 'd7475eea-b9c8-4980-8ccf-3d6410a12daf',
   '846e83a4-ba11-4241-904e-f011108ca7c3', 'Anita Bonds', '2027-01-01', 'term_expired',
   'fc8a5442-a611-4c6c-afc4-1b3728d3634b', 'Oye Owolewa', '2027-01-02', 'elected',
   'Elected 2026-11-03, DC Board of Elections certified results; term begins 2027-01-02 (D.C. Code § 1-204.01). CC_0625'),
  ('0678a40c-9f4c-4a1d-8058-1c8b236c85cf', 'SBOE Member (Ward 5)', '8f7738f5-deae-4c07-8556-3d6f2576d2f7',
   '43cf9678-cb25-4963-aa52-82e1fb54f2e4', 'Robert Henderson', '2027-01-01', 'term_expired',
   'a3416400-7143-4e29-a382-0707ff22d932', 'Lynn Jennings', '2027-01-02', 'elected',
   'Elected 2026-11-03, DC Board of Elections certified results; term begins 2027-01-02 (D.C. Code § 38-2651). CC_0625'),
  ('2336d6d6-12e8-4126-b9ef-e47374373722', 'SBOE Member (Ward 6)', '20028fe9-2b3c-48c9-9c2b-83678d1726e7',
   '0a03981a-1b37-4596-bab8-1579316ab851', 'Brandon Best', '2027-01-01', 'term_expired',
   '0cbfbf3c-d784-4d9c-abda-4dfcc6fb4c11', 'Amber A. Williams', '2027-01-02', 'elected',
   'Elected 2026-11-03, DC Board of Elections certified results; term begins 2027-01-02 (D.C. Code § 38-2651). CC_0625');

CREATE TEMP TABLE cc0625_holders ON COMMIT DROP AS
SELECT office_id, politician_id FROM essentials.office_current_holder;

CREATE TEMP TABLE cc0625_before ON COMMIT DROP AS
SELECT (SELECT count(*) FROM essentials.office_terms) AS terms,
       (SELECT count(*) FROM essentials.politicians)  AS people,
       (SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                              || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text))
          FROM essentials.office_terms t WHERE t.id NOT IN (SELECT holder_term_id FROM cc0625_seat)) AS other_terms_md5;

DO $cc0625p$
DECLARE n bigint; bad text;
BEGIN
  -- P1 — early enough that the January seats change on the calendar, not inside this transaction.
  IF CURRENT_DATE >= DATE '2027-01-02' THEN
    RAISE EXCEPTION 'CC_0625 P1: today is %. This file had to run before 2027-01-02; read the seats again first.', CURRENT_DATE;
  END IF;

  -- P2 — each seat is the DC office named, unflagged, with one term: the pinned open one, held today by the pinned person.
  SELECT string_agg(s.title || ' / ' || s.holder, '; ') INTO bad
    FROM cc0625_seat s
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.offices o
       JOIN essentials.districts d ON d.id = o.district_id AND lower(d.state) = 'dc'
       JOIN essentials.office_terms t ON t.office_id = o.id AND t.id = s.holder_term_id AND t.politician_id = s.holder_id
                                     AND t.term_start IS NULL AND t.term_end IS NULL
       JOIN essentials.politicians p ON p.id = t.politician_id AND p.full_name = s.holder
       JOIN essentials.office_current_holder h ON h.office_id = o.id AND h.politician_id = s.holder_id
      WHERE o.id = s.office_id AND o.title = s.title AND NOT o.is_vacant
        AND (SELECT count(*) FROM essentials.office_terms t2 WHERE t2.office_id = o.id) = 1);
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0625 P2: not in the state the header records: %', bad;
  END IF;

  -- P3 — the six new people are new: no id, external_id or same first+last name, active or archived.
  SELECT string_agg(p.id || ' ' || p.full_name, '; ') INTO bad
    FROM essentials.politicians p JOIN cc0625_person n2
      ON p.id = n2.id OR p.external_id = n2.external_id
      OR (lower(btrim(p.first_name)) = lower(n2.first_name) AND lower(btrim(p.last_name)) = lower(n2.last_name))
      OR lower(btrim(p.full_name)) = lower(n2.full_name);
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'CC_0625 P3: somebody already carries a new id or name: %', bad;
  END IF;

  -- P4 — Lewis George is the active person who holds Ward 4 and nothing else.
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE p.id = '5744694e-1e6b-4aee-a029-6fb0f01b4aac' AND p.full_name = 'Janeese Lewis George' AND p.is_active
     AND (SELECT array_agg(t.office_id) FROM essentials.office_terms t WHERE t.politician_id = p.id)
         = ARRAY['f7d2c875-5abd-4d9d-82ed-ee73c8083567'::uuid];
  IF n <> 1 THEN
    RAISE EXCEPTION 'CC_0625 P4: Janeese Lewis George does not hold exactly the Ward 4 seat';
  END IF;

  -- P5 — the incumbency decision's premise.
  SELECT count(*) INTO n FROM essentials.race_candidates rc
   WHERE rc.politician_id IN (SELECT holder_id FROM cc0625_seat UNION SELECT new_id FROM cc0625_seat);
  IF n <> 0 THEN
    RAISE EXCEPTION 'CC_0625 P5: % race row(s) now exist for these people; the no-effect incumbency decision needs re-reading', n;
  END IF;
END
$cc0625p$;

INSERT INTO essentials.politicians (id, external_id, full_name, first_name, last_name, is_active, source)
SELECT id, external_id, full_name, first_name, last_name, true, src FROM cc0625_person;

-- Every predecessor is closed on its own last day first, so seat_officeholder finds nobody to close and only inserts.
UPDATE essentials.office_terms t
   SET term_end = s.last_day, how_ended = s.how_ended
  FROM cc0625_seat s
 WHERE t.id = s.holder_term_id;

SELECT s.title, s.new_name, essentials.seat_officeholder(
         p_office_id => s.office_id, p_politician_id => s.new_id, p_term_start => s.new_start,
         p_source => s.src, p_how_started => s.how_started)
  FROM cc0625_seat s;

DO $cc0625v$
DECLARE n bigint; m text; bad text; b record;
BEGIN
  SELECT * INTO b FROM cc0625_before;

  -- V1 — both terms on every seat are exactly the ones planned, and the new holder carries the planned name.
  SELECT string_agg(s.title || ' / ' || s.new_name, '; ') INTO bad
    FROM cc0625_seat s
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t
                      WHERE t.id = s.holder_term_id AND t.term_start IS NULL AND t.term_end = s.last_day AND t.how_ended = s.how_ended)
      OR NOT EXISTS (SELECT 1 FROM essentials.office_terms t JOIN essentials.politicians p ON p.id = t.politician_id
                      WHERE t.office_id = s.office_id AND t.politician_id = s.new_id AND t.term_start = s.new_start
                        AND t.term_end IS NULL AND p.full_name = s.new_name AND p.is_active);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'CC_0625 V1: wrong terms on: %', bad; END IF;

  -- V2 — today, exactly two offices nationwide changed holder: Crawford -> Silverman and White -> Holtz.
  SELECT string_agg(COALESCE(p.full_name, 'NOBODY'), ', ' ORDER BY p.full_name) INTO m
    FROM (SELECT office_id, politician_id FROM essentials.office_current_holder
          EXCEPT SELECT office_id, politician_id FROM cc0625_holders) x
    LEFT JOIN essentials.politicians p ON p.id = x.politician_id;
  IF m IS DISTINCT FROM 'Elissa Silverman, Jamal Holtz' THEN
    RAISE EXCEPTION 'CC_0625 V2: today''s new holders are [%], expected Elissa Silverman, Jamal Holtz', m;
  END IF;

  -- V3 — on 2027-01-02 every seat here answers with the planned person.
  SELECT count(*) INTO n FROM cc0625_seat s
    JOIN essentials.office_terms t ON t.office_id = s.office_id AND t.politician_id = s.new_id
     AND daterange(t.term_start, t.term_end, '[]') @> DATE '2027-01-02';
  IF n <> 7 THEN RAISE EXCEPTION 'CC_0625 V3: % of 7 seats answer with the new holder on 2027-01-02', n; END IF;

  -- V4 — nothing else moved: +7 terms, +6 people, every other term identical (Ward 4 included).
  SELECT count(*) INTO n FROM essentials.office_terms;
  IF n <> b.terms + 7 THEN RAISE EXCEPTION 'CC_0625 V4: office_terms went % -> %', b.terms, n; END IF;
  SELECT count(*) INTO n FROM essentials.politicians;
  IF n <> b.people + 6 THEN RAISE EXCEPTION 'CC_0625 V4: politicians went % -> %', b.people, n; END IF;
  SELECT md5(string_agg(t.id::text || ':' || COALESCE(t.politician_id::text, '-') || ':' || COALESCE(t.term_start::text, '-')
                        || ':' || COALESCE(t.term_end::text, '-'), '|' ORDER BY t.id::text)) INTO m
    FROM essentials.office_terms t
   WHERE t.id NOT IN (SELECT holder_term_id FROM cc0625_seat)
     AND NOT EXISTS (SELECT 1 FROM cc0625_seat s WHERE s.office_id = t.office_id AND s.new_id = t.politician_id);
  IF m IS DISTINCT FROM b.other_terms_md5 THEN RAISE EXCEPTION 'CC_0625 V4: a term outside these seven seats changed'; END IF;

  RAISE NOTICE 'CC_0625 OK: Silverman and Holtz seated now; Lewis George, Raj, Owolewa, Jennings and Williams from 2027-01-02. CC_0626 (Ward 4) is due that day.';
END
$cc0625v$;

COMMIT;
