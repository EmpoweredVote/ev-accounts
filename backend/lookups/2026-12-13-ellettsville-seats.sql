-- Ellettsville (IN) Town Council: the seats, their holders and terms, and namesakes of every member the minutes
-- name, for onboarding the council's minutes into the local-record job (onboard-jurisdiction step 1).
-- Office ids are the five ward offices CA_0507 put on the town-wide 'Ellettsville' district row
-- (cdd8f0ed-f579-4c5c-b65b-3a4398c6137a); the clerk/treasurer is on its own LOCAL_EXEC row (CA_0470).

-- 1. Every office on the town's district row, office-rooted (one row per seat): chamber, position name, holder.
SELECT o.id AS office_id, o.title, o.district_id, d.label AS district_label, c.slug AS chamber_slug, c.name AS chamber_name,
       o.normalized_position_name, o.is_vacant, o.vacant_since,
       och.politician_id, p.full_name, och.term_start, och.term_end, och.start_precision
  FROM essentials.offices o
  JOIN essentials.districts d ON d.id = o.district_id
  LEFT JOIN essentials.chambers c ON c.id = o.chamber_id
  LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
  LEFT JOIN essentials.politicians p ON p.id = och.politician_id
 WHERE o.district_id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'
 ORDER BY o.title;

-- 2. Every chamber those offices sit in, with every office in it (a chamber can hold the clerk too).
SELECT c.id AS chamber_id, c.slug, c.name, c.official_count, o.id AS office_id, o.title, o.normalized_position_name, o.district_id
  FROM essentials.chambers c
  JOIN essentials.offices o ON o.chamber_id = c.id
 WHERE c.id IN (SELECT chamber_id FROM essentials.offices WHERE district_id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a')
 ORDER BY c.slug, o.title;

-- 3. Every term ever written on the five ward offices, current or not.
SELECT t.office_id, o.title, t.politician_id, p.full_name, t.term_start, t.term_end, t.start_precision
  FROM essentials.office_terms t
  JOIN essentials.offices o ON o.id = t.office_id
  LEFT JOIN essentials.politicians p ON p.id = t.politician_id
 WHERE o.district_id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'
 ORDER BY o.title, t.term_start NULLS FIRST;

-- 4. Namesakes: every politician whose name carries a surname the 2024-2026 minutes print for a member, or one of
--    the 2026 ward winners. A namesake with no seat has its own id (Monroe County: "Martha Hawk").
SELECT p.id, p.full_name, p.first_name, p.last_name, p.is_active, p.source
  FROM essentials.politicians p
 WHERE p.last_name ILIKE ANY (ARRAY['Sager', 'Ellis', 'Oldham', 'Oldam', 'Swafford', 'Samples', 'Henry', 'Ulmet'])
   AND (p.full_name ILIKE ANY (ARRAY['%trevor%', '%william%', '%bill %', '%scott%', '%dan %', '%daniel%', '%pam%', '%andrew%', '%marv%']))
 ORDER BY p.last_name, p.full_name;

-- 5. Races on the ward offices: which office carries each race, and its candidates.
SELECT r.id AS race_id, r.office_id, o.title, r.election_id, rc.politician_id, p.full_name, rc.is_incumbent
  FROM essentials.races r
  JOIN essentials.offices o ON o.id = r.office_id
  LEFT JOIN essentials.race_candidates rc ON rc.race_id = r.id
  LEFT JOIN essentials.politicians p ON p.id = rc.politician_id
 WHERE o.district_id = 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a'
 ORDER BY o.title, r.election_id;
