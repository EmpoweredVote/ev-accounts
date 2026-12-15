-- 1956_la_2026_transition_contact_repair.sql
--
-- Point four newly-seated Los Angeles officials at their OFFICIAL pages. Three carried their
-- CAMPAIGN sites; one carried the contact details of a seat she no longer holds.
--
-- 🔴 THE ONE THAT IS ACTIVELY WRONG, NOT MERELY STALE. Nithya Raman took office as MAYOR on
--    2026-12-14 (migration 1955 and the LA roster). Her row still carried `https://cd4.lacity.gov/`
--    and `contactcd4@lacity.org` — the office of COUNCIL DISTRICT 4, which she VACATED to become
--    Mayor and which essentials itself now serves as `is_vacant = true, vacant_since 2026-12-14`.
--    So the site was routing anyone looking for the Mayor of Los Angeles to a seat we simultaneously
--    told them was empty. That is a wrong answer, not a gap.
--
-- ⚖ THE EMAIL IS DROPPED, NOT REPLACED. `contactcd4@lacity.org` belongs to CD4, so it cannot stay on
--   the Mayor. mayor.lacity.gov publishes NO email address — it takes contact through a form — so
--   there is nothing to put in its place. `web_form_url` is the column for that, and it is filled
--   instead. An invented or guessed mayoral address would be worse than none.
--
-- ⚖ THE OTHER THREE ARE CAMPAIGN SITES, AND THEY ARE ALL STILL LIVE. This is NOT a dead-link repair.
--   Each was fetched 2026-12-15 and returned a real page with a real title, not a parked domain.
--   They are simply the wrong KIND of URL now that these three hold office.
--
-- 🔴 MARISSA ROY (City Attorney) IS DELIBERATELY LEFT ALONE, and this is the finding worth keeping.
--    She also carries a campaign site (marissaroy.com), but the LA City Attorney has no official
--    page I could verify:
--      lacityattorney.org   HTTP 200 — and the body is EIGHTEEN BYTES reading "lacityattorney.org".
--                                     A parked placeholder that answers 200.
--      attorney.lacity.gov  does not resolve.
--      ca.lacity.gov        does not resolve.
--    ⚠ Swapping a live campaign site for a parked domain would be a REGRESSION dressed as a fix.
--    ▶ Her row stays as it is until a real official page is found and FETCHED.
--
-- RECORD BASIS — every replacement URL below was fetched 2026-12-15 (UTC) and its <title> read:
--   https://mayor.lacity.gov/          "Home | Mayor Nithya Raman"
--   https://mayor.lacity.gov/contact   "Contact | Mayor Nithya Raman"
--   https://controller.lacity.gov/     "LA City Controller — Kenneth Mejia, CPA"
--   https://cd3.lacity.gov/            "Home | CD3"
--   https://cd9.lacity.gov/            "Home | CD9"
-- 🔑 mayor.lacity.gov naming Raman is also an INDEPENDENT confirmation of the 2026-12-14 handover —
--    the city's own site, not our data, and not the source 1955 was written from.
--
-- 🔴 ALREADY APPLIED, BY HAND. The `db migration` workflow is inert (disabled; and GitHub blocks its
--    `pull_request_target` trigger on public repos). Applied as `postgres` over
--    mcp__supabase-local__execute_sql. Verified on ROW COUNTS and on the served payload.
--
-- ⚠ NOT IDEMPOTENT. P1 asserts the four OLD urls are still in place, so a second apply aborts.
--   That abort is the guard working, not a defect.
--
-- @incumbency-decision: no-effect — this migration writes only essentials.politicians.urls,
--   .email_addresses and .web_form_url. It does not touch essentials.office_terms at all, so no
--   term date moves and no cached race_candidates.is_incumbent answer can change.
--
-- Rollback:
--   BEGIN;
--   UPDATE essentials.politicians SET urls = ARRAY['https://cd4.lacity.gov/'],
--          email_addresses = ARRAY['contactcd4@lacity.org'], web_form_url = ''
--    WHERE id = '26dbe16a-9dff-42c0-939f-5b5e529063ca';
--   UPDATE essentials.politicians SET urls = ARRAY['https://www.mejiaforcontroller.com']
--    WHERE id = '590fd6ec-3194-43af-97fc-25490490c565';
--   UPDATE essentials.politicians SET urls = ARRAY['https://www.barriforthevalley.com']
--    WHERE id = '2cea762f-17c0-42a4-a83f-678a2941c8c9';
--   UPDATE essentials.politicians SET urls = ARRAY['https://www.ugarteforla.com']
--    WHERE id = 'a25fea2b-2328-42d7-bb78-5b134a469af1';
--   COMMIT;

BEGIN;

DO $$
DECLARE
  p_raman   uuid := '26dbe16a-9dff-42c0-939f-5b5e529063ca';
  p_mejia   uuid := '590fd6ec-3194-43af-97fc-25490490c565';
  p_girvan  uuid := '2cea762f-17c0-42a4-a83f-678a2941c8c9';
  p_ugarte  uuid := 'a25fea2b-2328-42d7-bb78-5b134a469af1';
  o_cd4     uuid := 'e65417cf-03c4-4d6f-886e-3f7cae97e728';
  n int;
BEGIN
  -- P1 — the four people are who this file was written against, and still carry the OLD urls.
  IF (SELECT count(*) FROM essentials.politicians
       WHERE (id, full_name) IN ((p_raman,'Nithya Raman'), (p_mejia,'Kenneth Mejia'),
                                 (p_girvan,'Barri Worth Girvan'), (p_ugarte,'Jose Ugarte'))) <> 4 THEN
    RAISE EXCEPTION '1956 P1: the four politician rows are not what this file was written against';
  END IF;

  IF (SELECT count(*) FROM essentials.politicians
       WHERE (id = p_raman  AND urls = ARRAY['https://cd4.lacity.gov/'])
          OR (id = p_mejia  AND urls = ARRAY['https://www.mejiaforcontroller.com'])
          OR (id = p_girvan AND urls = ARRAY['https://www.barriforthevalley.com'])
          OR (id = p_ugarte AND urls = ARRAY['https://www.ugarteforla.com'])) <> 4 THEN
    RAISE EXCEPTION '1956 P1: the pre-image urls are not intact — someone has already edited these rows';
  END IF;

  -- P2 — the whole justification for moving Raman: she is Mayor, and CD4 is vacant.
  IF NOT EXISTS (SELECT 1 FROM essentials.current_office_holders h
                   JOIN essentials.offices o ON o.id = h.office_id
                  WHERE h.politician_id = p_raman AND o.title = 'Mayor'
                    AND o.representing_city = 'Los Angeles') THEN
    RAISE EXCEPTION '1956 P2: Raman does not currently hold the Los Angeles Mayor office — run 1955 first';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM essentials.offices WHERE id = o_cd4 AND is_vacant IS TRUE) THEN
    RAISE EXCEPTION '1956 P2: CD4 is not recorded as vacant, so moving Raman off its contact details is not yet justified';
  END IF;

  -- ── THE WRITES ────────────────────────────────────────────────────────────────────────────────
  -- Raman: the Mayor's own site; the CD4 email is DROPPED (see the header), and the form takes its place.
  UPDATE essentials.politicians
     SET urls            = ARRAY['https://mayor.lacity.gov/'],
         email_addresses = NULL,
         web_form_url    = 'https://mayor.lacity.gov/contact'
   WHERE id = p_raman;

  UPDATE essentials.politicians SET urls = ARRAY['https://controller.lacity.gov/'] WHERE id = p_mejia;
  UPDATE essentials.politicians SET urls = ARRAY['https://cd3.lacity.gov/']        WHERE id = p_girvan;
  UPDATE essentials.politicians SET urls = ARRAY['https://cd9.lacity.gov/']        WHERE id = p_ugarte;

  -- P3 — POST-IMAGE, read back inside the transaction.
  IF (SELECT count(*) FROM essentials.politicians
       WHERE (id = p_raman  AND urls = ARRAY['https://mayor.lacity.gov/'])
          OR (id = p_mejia  AND urls = ARRAY['https://controller.lacity.gov/'])
          OR (id = p_girvan AND urls = ARRAY['https://cd3.lacity.gov/'])
          OR (id = p_ugarte AND urls = ARRAY['https://cd9.lacity.gov/'])) <> 4 THEN
    RAISE EXCEPTION '1956 P3: the four urls did not land';
  END IF;

  IF EXISTS (SELECT 1 FROM essentials.politicians
              WHERE id = p_raman
                AND (email_addresses IS NOT NULL OR web_form_url <> 'https://mayor.lacity.gov/contact')) THEN
    RAISE EXCEPTION '1956 P3: Raman still carries a CD4 email, or the mayoral form url did not land';
  END IF;

  -- P4 — NOTHING ELSE IN THE CITY STILL POINTS AT cd4.lacity.gov. The seat is vacant; no sitting
  -- official should carry its address. Asserted rather than assumed, because the whole defect was
  -- one person carrying another office's contact details.
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE EXISTS (SELECT 1 FROM essentials.current_office_holders h WHERE h.politician_id = p.id)
     AND (array_to_string(p.urls, ' ') ILIKE '%cd4.lacity.gov%'
          OR array_to_string(p.email_addresses, ' ') ILIKE '%contactcd4@%');
  IF n <> 0 THEN
    RAISE EXCEPTION '1956 P4: % sitting official(s) still carry CD4 contact details', n;
  END IF;

  RAISE NOTICE '1956 OK: Raman -> mayor.lacity.gov (CD4 email dropped); Mejia/Girvan/Ugarte -> official lacity.gov pages; Roy deliberately unchanged';
END $$;

COMMIT;
