-- CA_0736 — Monroe County IN: attach the seated Polk Township Trustee office to its own chamber.
-- Created 2026-12-11 with Chris Andrews. Steward slot CA_0736. Follow-up to CA_0497 (seated 2026-12-05).
--
-- WHY
--   The nightly `chamber-less orphans` check (scripts/check-chamberless-orphans.mjs) has failed on master every night
--   since 2026-12-06 with exactly one offender:
--       Scott E Smith — Polk Township Trustee
--         government Polk Township, Indiana, US (1810560984) · district Monroe County: Polk Township Trustee [LOCAL_EXEC]
--   CA_0497 seated Smith on office 11be4cdb, the race office CA_0471 had moved onto the seated district. That office
--   carries chamber_id NULL, so the landing-page browse join (governments -> chambers -> offices, all INNER) drops him.
--   Address search still finds him. Perry's trustee is not affected: CA_0497 seated Gordon on 6dd8a7fd, which already
--   sits in the Perry trustee chamber.
--
-- THE FIX, AND THE CHAMBER IT USES
--   Polk Township, Indiana, US (government e3ba2dfe-c71f-46bc-947f-8217083e6de7, geo_id 1810560984) already has a
--   chamber for this seat: e8f213d2-e10c-43cc-8181-555e63ad330c 'Monroe County: Polk Township Trustee' (external_id
--   73227). Measured on prod 2026-12-11, that chamber holds NO office. Its Perry twin c06e5253 'Monroe County: Perry
--   Township Trustee' holds the seated Perry trustee office 6dd8a7fd. So this sets one column on one row.
--
-- OLD VALUE (overwritten here)
--   essentials.offices 11be4cdb-141e-4675-a78e-8fecf45d9416 'Polk Township Trustee': chamber_id = NULL.
--
-- DELIBERATELY NOT TOUCHED
--   The other chamber-less race offices on these two townships are unseated, so the check reports them as LATENT and
--   does not fail on them: a8c9cc56 'Perry Township Trustee', 54cfb4f6 'Perry Township Board', 564b4272 'Polk Township
--   Board'. Each sits beside a seated office of the same title that already has a chamber, so they are likely
--   duplicates of a seat rather than seats missing a chamber. Deciding that is a merge question, not this fix.
--
-- No people, terms, districts or offices are created or deleted. No office_terms row is written, so no incumbency
-- guard applies. Idempotent: the UPDATE is guarded on chamber_id IS NULL. Ends with a post-verify gate.

BEGIN;

-- ─── Pre-check: the ids carry the expected names and shapes ─────────────────────
DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n
    FROM essentials.chambers ch
    JOIN essentials.governments g ON g.id = ch.government_id
   WHERE ch.id = 'e8f213d2-e10c-43cc-8181-555e63ad330c'
     AND ch.name = 'Monroe County: Polk Township Trustee'
     AND g.id = 'e3ba2dfe-c71f-46bc-947f-8217083e6de7'
     AND g.name = 'Polk Township, Indiana, US'
     AND g.geo_id = '1810560984';
  IF n <> 1 THEN
    RAISE EXCEPTION 'CA_0736 pre: chamber e8f213d2 is not the Polk Township Trustee chamber of government 1810560984';
  END IF;

  SELECT count(*) INTO n
    FROM essentials.offices o
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE o.id = '11be4cdb-141e-4675-a78e-8fecf45d9416'
     AND o.title = 'Polk Township Trustee'
     AND d.geo_id = '1810560984'
     AND d.district_type = 'LOCAL_EXEC'
     AND (o.chamber_id IS NULL OR o.chamber_id = 'e8f213d2-e10c-43cc-8181-555e63ad330c');
  IF n <> 1 THEN
    RAISE EXCEPTION 'CA_0736 pre: office 11be4cdb is not the Polk Township Trustee office on 1810560984, or already sits in another chamber';
  END IF;

  -- The chamber must hold no OTHER office: a single-holder trustee seat has one office.
  SELECT count(*) INTO n
    FROM essentials.offices
   WHERE chamber_id = 'e8f213d2-e10c-43cc-8181-555e63ad330c'
     AND id <> '11be4cdb-141e-4675-a78e-8fecf45d9416';
  IF n <> 0 THEN
    RAISE EXCEPTION 'CA_0736 pre: chamber e8f213d2 already holds % other office(s); stop and read them', n;
  END IF;
END $$;

-- ─── The fix ──────────────────────────────────────────────────────────────────
UPDATE essentials.offices
   SET chamber_id = 'e8f213d2-e10c-43cc-8181-555e63ad330c'
 WHERE id = '11be4cdb-141e-4675-a78e-8fecf45d9416'
   AND chamber_id IS NULL;

-- ─── Post-verify ──────────────────────────────────────────────────────────────
DO $$
DECLARE
  n int;
  holder text;
BEGIN
  -- The browse join now reaches Smith through government 1810560984.
  SELECT p.full_name INTO holder
    FROM essentials.governments g
    JOIN essentials.chambers ch ON ch.government_id = g.id
    JOIN essentials.offices o ON o.chamber_id = ch.id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE g.geo_id = '1810560984'
     AND o.id = '11be4cdb-141e-4675-a78e-8fecf45d9416';
  IF holder IS DISTINCT FROM 'Scott E Smith' THEN
    RAISE EXCEPTION 'CA_0736 post: browse join on 1810560984 resolves % on the trustee office, expected Scott E Smith', holder;
  END IF;

  -- No seated office on either township is left without a chamber.
  SELECT count(*) INTO n
    FROM essentials.offices o
    JOIN essentials.districts d ON d.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
   WHERE o.chamber_id IS NULL
     AND d.geo_id IN ('1810560984', '1810559112')
     AND och.politician_id IS NOT NULL;
  IF n <> 0 THEN
    RAISE EXCEPTION 'CA_0736 post: % seated office(s) on Polk/Perry townships still carry no chamber', n;
  END IF;

  -- The chamber holds exactly this one office.
  SELECT count(*) INTO n FROM essentials.offices WHERE chamber_id = 'e8f213d2-e10c-43cc-8181-555e63ad330c';
  IF n <> 1 THEN
    RAISE EXCEPTION 'CA_0736 post: chamber e8f213d2 holds % offices, expected 1', n;
  END IF;
END $$;

COMMIT;
