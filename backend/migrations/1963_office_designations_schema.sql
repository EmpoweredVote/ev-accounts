-- 1963_office_designations_schema.sql
--
-- Dated windows for rotating council designations: essentials.office_designations, and the log of the nightly
-- sweep that will read it. SCHEMA ONLY. No row is written, no title changes, and nothing is scheduled here.
--
-- THE PROBLEM. Migration 1863's rule appends a rotating designation in parentheses to the seat title
-- (`Council Member (Mayor)`). That is plain text in a column, so it never expires. Measured 2026-12-27:
-- 35 such titles across 20 governments, 0 with an end date.
--
-- WHY base_title IS STORED AND NEVER INFERRED. 1,233 office titles contain a parenthetical (re-measured
-- 2026-12-28) and most of those are seat identities: `(At-Large 9)`, `(District 3)`. Stripping parentheses
-- with a regular expression would destroy them. The title to go back to is therefore a column, and neither
-- half may contain a parenthesis, so a composed title can always be taken apart again.
-- ⚠ CONSEQUENCE: a seat whose own title has a parenthetical cannot carry a designation. It fails loudly here.
--
-- WHY government_id IS ON THE ROW. "One Mayor per government at a time" is an exclusion constraint, and those
-- cannot look through offices -> chambers -> governments. The copy is kept honest by a trigger.
--
-- RLS ON, NO POLICIES: the house precedent (CC_0511). The API pool (`ev_api`) and the pg_cron jobs (`postgres`)
-- both carry BYPASSRLS, and nothing reads these tables through PostgREST.
--
-- office_designation_sweeps COLUMN NAMES ARE FIXED: backend/src/lib/jobHealth.ts (ASSERT_RESULT_TABLES) selects
-- `ran_at` and `ok` and orders by `id`.
--
-- PRE-IMAGE, measured 2026-12-28 as `postgres` (server CURRENT_DATE 2026-12-28): neither table exists;
-- btree_gist already installed in schema `extensions`.
--
-- Design: docs/superpowers/specs/2026-12-27-rotating-designation-expiry-design.md, section 7.1.
-- Verify: backend/scripts/verify-office-designations-schema.sql
--
-- ROLLBACK (only while office_designations is empty):
--   DROP TABLE essentials.office_designations; DROP TABLE essentials.office_designation_sweeps;
--   DROP FUNCTION essentials.office_designations_check_government();
--
-- No @incumbency-decision line: this file does not write essentials.office_terms.

BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

CREATE TABLE essentials.office_designations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  office_id      uuid NOT NULL REFERENCES essentials.offices(id) ON DELETE CASCADE,
  government_id  uuid NOT NULL REFERENCES essentials.governments(id),
  politician_id  uuid NULL REFERENCES essentials.politicians(id),
  designation    text NOT NULL,
  base_title     text NOT NULL,
  effective_from date NOT NULL,
  expires_after  date NOT NULL,
  expiry_basis   text NOT NULL,
  holdover       boolean NOT NULL DEFAULT false,
  source         text NOT NULL,
  notes          text NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_designations_window_ck CHECK (expires_after >= effective_from),
  CONSTRAINT office_designations_no_parens_ck CHECK (designation !~ '[()]' AND base_title !~ '[()]'),
  CONSTRAINT office_designations_expiry_basis_ck CHECK (expiry_basis IN ('sourced', 'projected')),
  -- One seat cannot carry two designations at once. Inclusive at both ends, like office_terms_no_overlap,
  -- so a window ending 12-12 and one starting 12-13 abut and are allowed: that is a handover.
  CONSTRAINT office_designations_no_overlap EXCLUDE USING gist
    (office_id WITH =, daterange(effective_from, expires_after, '[]') WITH &&),
  CONSTRAINT office_designations_one_per_govt EXCLUDE USING gist
    (government_id WITH =, designation WITH =, daterange(effective_from, expires_after, '[]') WITH &&)
);

COMMENT ON TABLE essentials.office_designations IS
  'Dated windows for rotating council designations (Mayor, Vice Mayor). sweep_office_designations() writes offices.title from these rows. Keep expired rows: the weekly review reads them.';
COMMENT ON COLUMN essentials.office_designations.base_title IS
  'The exact seat title to go back to when the window closes. Stored, never inferred.';
COMMENT ON COLUMN essentials.office_designations.expires_after IS
  'Last day the designation is shown (UTC). The day after, the title goes back to base_title.';
COMMENT ON COLUMN essentials.office_designations.expiry_basis IS
  'sourced = the body publishes the date or the rule. projected = we worked it out from past practice.';
COMMENT ON COLUMN essentials.office_designations.holdover IS
  'The body''s rule says the holder serves until a successor is chosen, so the title stays up past expires_after (90 days at most).';

CREATE TABLE essentials.office_designation_sweeps (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ran_at    timestamptz NOT NULL DEFAULT clock_timestamp(),
  ok        boolean NOT NULL,
  applied   integer NOT NULL DEFAULT 0,
  expired   integer NOT NULL DEFAULT 0,
  unchanged integer NOT NULL DEFAULT 0,
  conflicts integer NOT NULL DEFAULT 0,
  detail    text NULL
);

COMMENT ON TABLE essentials.office_designation_sweeps IS
  'One row per run of sweep_office_designations(), including runs that change nothing. jobHealth.ts reads id, ran_at and ok.';

ALTER TABLE essentials.office_designations       ENABLE ROW LEVEL SECURITY;
ALTER TABLE essentials.office_designation_sweeps ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION essentials.office_designations_check_government()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'essentials', 'pg_catalog'
AS $function$
DECLARE v_gov uuid;
BEGIN
  SELECT c.government_id INTO v_gov
    FROM essentials.offices o JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE o.id = NEW.office_id;
  IF v_gov IS DISTINCT FROM NEW.government_id THEN
    RAISE EXCEPTION 'office_designations: office % belongs to government %, not %.',
      NEW.office_id, coalesce(v_gov::text, '(none)'), NEW.government_id
      USING CONSTRAINT = 'office_designations_govt_matches_office';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION essentials.office_designations_check_government() FROM PUBLIC;

CREATE TRIGGER office_designations_govt_matches_office_tg
  BEFORE INSERT OR UPDATE ON essentials.office_designations
  FOR EACH ROW EXECUTE FUNCTION essentials.office_designations_check_government();

COMMIT;
