-- CA_0793 — Steve Cohen, 2026 candidate for U.S. House, California District 50: campaign site and FEC link.
-- Approved by Chris Andrews, 2026-12-26. Follows CA_0792, which gave this candidate their own record. Running list: DE-253.
--
-- SOURCES, READ 2026-12-26
--   * api.open.fec.gov candidate H6CA50324: COHEN, STEPHEN JAY MR, House, CA, district 50, election year 2026; it had no link here.
--   * api.open.fec.gov committee C00955070: COHEN FOR CONGRESS CA 50, principal committee of H6CA50324, website cohenforcongressca50.com.
--   * https://cohenforcongressca50.com/ : "Steve Cohen for Congress", "California's 50th Congressional District".
--   So the link rests on office, state, district, year and the campaign's own site, not on the name.
-- NOT WRITTEN: phone and email. The campaign site prints neither.
-- CREATES one transparent_motivations.politician_sources row (fec_house / H6CA50324).
-- OVERWRITES (prior value, read 2026-12-26)
--   race_candidates 9e2636fd-fb61-422d-8a07-d588e3877129.website_url = NULL. The mirror trigger copies the new value to politicians.urls (prior NULL).
-- ROLLBACK: delete that politician_sources row; set website_url and politicians.urls of 93e5fadd-cab1-4882-82ba-bca7ba18af03 to NULL.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM essentials.race_candidates WHERE id = '9e2636fd-fb61-422d-8a07-d588e3877129'
       AND politician_id = '93e5fadd-cab1-4882-82ba-bca7ba18af03' AND website_url IS NULL)
  THEN RAISE EXCEPTION 'CA_0793 pre: the race row is not as measured (CA_0792 applied? website already set?)'; END IF;
  IF EXISTS (SELECT 1 FROM transparent_motivations.politician_sources WHERE external_id = 'H6CA50324'
       OR essentials_politician_id = '93e5fadd-cab1-4882-82ba-bca7ba18af03')
  THEN RAISE EXCEPTION 'CA_0793 pre: a finance link already exists for this person or this FEC id'; END IF;
END $$;

UPDATE essentials.race_candidates
   SET website_url = 'https://cohenforcongressca50.com', updated_at = now()
 WHERE id = '9e2636fd-fb61-422d-8a07-d588e3877129';

INSERT INTO transparent_motivations.politician_sources
  (id, essentials_politician_id, source_system, external_id, research_status, source_type, notes, created_at, updated_at)
VALUES (gen_random_uuid(), '93e5fadd-cab1-4882-82ba-bca7ba18af03', 'fec_house', 'H6CA50324', 'confirmed', 'candidate_committee',
  'CA_0793 (2026-12-26): FEC candidate H6CA50324, House CA-50, 2026; principal committee C00955070 lists the campaign site cohenforcongressca50.com.', now(), now());

DO $$
BEGIN
  IF (SELECT count(*) FROM transparent_motivations.politician_sources
       WHERE external_id = 'H6CA50324' AND essentials_politician_id = '93e5fadd-cab1-4882-82ba-bca7ba18af03') <> 1
  THEN RAISE EXCEPTION 'CA_0793 post: finance link missing'; END IF;
  IF NOT EXISTS (SELECT 1 FROM essentials.politicians WHERE id = '93e5fadd-cab1-4882-82ba-bca7ba18af03'
       AND 'https://cohenforcongressca50.com' = ANY(urls))
  THEN RAISE EXCEPTION 'CA_0793 post: the campaign site did not reach the profile'; END IF;
  IF (SELECT urls FROM essentials.politicians WHERE id = '7b2966fb-0b21-4db1-a3ad-f7f2cc69a4bb') IS NOT NULL
  THEN RAISE EXCEPTION 'CA_0793 post: the Tennessee member''s record changed'; END IF;
END $$;

COMMIT;
