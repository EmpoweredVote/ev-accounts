-- Migration CA_0442_legislative_committees_full_body: a city's whole council is not one of its members' committees
--
-- WHY: GET /api/essentials/politicians/:id/committees listed Bloomington's "Common Council" as a committee of every
--   council member, and labelled the council's real standing committees "subcommittee" because the 2026-03 OnBoard
--   import (archived EV-Backend repo, phase 58-02, source 'onboard-scrape') made the full council their parent.
--   The Essentials record page then says, under Committees, that a council member sits on the council.
--
-- AUDIT (production, 2026-11-29, every source and jurisdiction; legislative_committees 2,723 rows, memberships 492):
--   A committee row that IS the full legislative body was found in exactly two jurisdictions:
--     bloomington-in  'Common Council'        onboard-scrape  external_id onboard-1    type committee  9 memberships
--     la-county-ca    'Board of Supervisors'  legistar        external_id legistar-76  type board      5 memberships
--   Committees parented on a full body (so mislabelled 'subcommittee'): 3, all Bloomington —
--     'Council Processes Committee' (onboard-77), 'Fiscal Committee' (onboard-81),
--     'Sidewalk/Pedestrian Safety Committee' (onboard-49).
--   State and federal: none. LegiScan, Open States, IGA and congress-legislators rows are real committees; the two
--   Colorado 'Committee of the Whole' rows and every 'Commission'/'Council' match hold 0 memberships, so no
--   politician is shown them. federal subcommittees (184) are real subcommittees of real committees.
--   Left alone on purpose: la-county-ca 'Hearing Board of Supervisors' (legistar-30) is a separate Legistar body with
--   its own 2-member roster, not the full board.
--
-- WHAT:
--   1. New column legislative_committees.is_full_body (boolean, default false). True on the two rows above. Every
--      API read of committees now skips such a row (backend/src/lib/committeeFilters.ts). The membership rows stay:
--      they still record each member's place on the body, and deleting them would lose the officer roles.
--   2. Officer roles held on a full body become rows in legislative_leadership_roles (the /leadership endpoint),
--      titled '<body> <role>', chamber NULL for a local body
--      (the record page prints 'title, chamber', and 'local' adds nothing). Five rows: Common Council President (Isak Nti Asare), Vice President (Sydney Zulich),
--      Parliamentarian (Courtney Daily); Board of Supervisors Chair (Hilda L. Solis), Chair Pro Tem (Holly J. Mitchell).
--      Checked against the bodies' own rosters 2026-11-29: bloomington.in.gov/onboard/committees/1/members and the
--      Legistar API (webapi.legistar.com/v1/LACounty/OfficeRecords, BodyId 76).
--   3. Committees whose parent is a full body: parent_id NULL, type 'committee'.
--   4. A trigger on legislative_committees does step 3 on every future INSERT/UPDATE, so a re-import that names the
--      full council as parent cannot bring the 'subcommittee' label back. The importer itself is archived
--      (EmpoweredVote/EV-Backend) and nothing in this repo writes these sources, so the guard lives in the database,
--      where any future city importer meets it. A re-import's upsert on (external_id, jurisdiction) does not name
--      is_full_body, so the flag survives it.
--
-- OVERWRITTEN VALUES (restore these to undo):
--   essentials.legislative_committee_memberships, committee legistar-76 (8e935466-2ca2-4c34-b2bd-ddaee2cb6c99),
--     politician Holly J. Mitchell: role 'chair' -> 'chair_pro_tem'. Legistar titles her "Chair Pro Tem"; the
--     import had flattened it to 'chair', giving the board two chairs.
--   essentials.legislative_committees (all three: parent_id 'dac05d07-f8ea-4b1e-baaa-803a0585a358', type 'subcommittee'):
--     dd027b21-8449-4370-996d-694e30fac311  Council Processes Committee
--     bd0d7f2d-4bac-4e69-bc18-4ac128d9a882  Fiscal Committee
--     c71d1e1c-0823-4ef1-b891-aceb9deb0896  Sidewalk/Pedestrian Safety Committee
--
-- ⚠ The LA County chair rotates each December. These leadership rows are as current as the membership rows they
--   copy, and no job refreshes either. Re-check the board's officers after its first December meeting.
--
-- ORDER: apply BEFORE deploying the code in the same PR — the committee queries name is_full_body.
-- Slot: CA_0442, reserved through the steward. Not applied by this commit. Idempotent.

BEGIN;

ALTER TABLE essentials.legislative_committees
  ADD COLUMN IF NOT EXISTS is_full_body boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN essentials.legislative_committees.is_full_body IS
  'True when this row is the whole legislative body (a city council, a board of supervisors), not a committee of it. '
  'The API never lists it as a committee; officer roles on it live in legislative_leadership_roles (CA_0442).';

-- 1. Mark the two full bodies, by id, asserting each is the row the audit saw.
UPDATE essentials.legislative_committees
   SET is_full_body = true
 WHERE (id = 'dac05d07-f8ea-4b1e-baaa-803a0585a358' AND jurisdiction = 'bloomington-in'
        AND external_id = 'onboard-1' AND name = 'Common Council')
    OR (id = '8e935466-2ca2-4c34-b2bd-ddaee2cb6c99' AND jurisdiction = 'la-county-ca'
        AND external_id = 'legistar-76' AND name = 'Board of Supervisors');

-- Correct Mitchell's role before it is copied (old value in the header).
UPDATE essentials.legislative_committee_memberships m
   SET role = 'chair_pro_tem'
  FROM essentials.politicians p
 WHERE m.committee_id = '8e935466-2ca2-4c34-b2bd-ddaee2cb6c99'
   AND p.id = m.politician_id
   AND p.full_name = 'Holly J. Mitchell'
   AND m.role = 'chair';

-- 2. Officer roles on a full body -> leadership. Idempotent on (politician, title, source).
INSERT INTO essentials.legislative_leadership_roles
  (politician_id, session_id, chamber, title, start_date, end_date, is_current, source)
SELECT m.politician_id,
       m.session_id,
       NULLIF(c.chamber, 'local'),  -- the title names the body; the page prints chamber after it
       c.name || ' ' || initcap(replace(m.role, '_', ' ')),
       NULL, NULL,
       COALESCE(m.is_current, false),
       c.source || ' | CA_0442'
  FROM essentials.legislative_committee_memberships m
  JOIN essentials.legislative_committees c ON c.id = m.committee_id
 WHERE c.is_full_body
   AND COALESCE(m.role, '') NOT IN ('', 'member')
   AND NOT EXISTS (
     SELECT 1 FROM essentials.legislative_leadership_roles l
      WHERE l.politician_id = m.politician_id
        AND l.title = c.name || ' ' || initcap(replace(m.role, '_', ' '))
        AND l.source = c.source || ' | CA_0442');

-- 3. A committee of the full body is a committee, not a subcommittee.
UPDATE essentials.legislative_committees child
   SET parent_id = NULL, type = 'committee'
  FROM essentials.legislative_committees body
 WHERE child.parent_id = body.id
   AND body.is_full_body;

-- 4. Guard: keep step 3 true for every future write.
CREATE OR REPLACE FUNCTION essentials.legislative_committees_detach_from_full_body()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $fn$
BEGIN
  IF NEW.parent_id IS NOT NULL AND EXISTS (
       SELECT 1 FROM essentials.legislative_committees b
        WHERE b.id = NEW.parent_id AND b.is_full_body) THEN
    NEW.parent_id := NULL;
    NEW.type := 'committee';
  END IF;
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION essentials.legislative_committees_detach_from_full_body() IS
  'A committee whose parent is a full legislative body (is_full_body) is stored as a top-level committee (CA_0442).';

REVOKE ALL ON FUNCTION essentials.legislative_committees_detach_from_full_body() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_legislative_committees_detach_from_full_body ON essentials.legislative_committees;
CREATE TRIGGER trg_legislative_committees_detach_from_full_body
  BEFORE INSERT OR UPDATE OF parent_id, type ON essentials.legislative_committees
  FOR EACH ROW EXECUTE FUNCTION essentials.legislative_committees_detach_from_full_body();

-- Post-verify.
DO $$
DECLARE
  n_body int;
  n_child int;
  n_lead int;
  n_chair int;
  t_child text;
  t_parent uuid;
BEGIN
  SELECT count(*) INTO n_body FROM essentials.legislative_committees WHERE is_full_body;
  IF n_body <> 2 THEN
    RAISE EXCEPTION 'CA_0442: expected 2 full-body rows, found %', n_body;
  END IF;

  SELECT count(*) INTO n_child
    FROM essentials.legislative_committees c
    JOIN essentials.legislative_committees b ON b.id = c.parent_id
   WHERE b.is_full_body;
  IF n_child <> 0 THEN
    RAISE EXCEPTION 'CA_0442: % committee(s) still parented on a full body', n_child;
  END IF;

  -- The three Bloomington committees by name: each a top-level committee now.
  IF (SELECT count(*) FROM essentials.legislative_committees
       WHERE jurisdiction = 'bloomington-in' AND external_id IN ('onboard-77', 'onboard-81', 'onboard-49')
         AND type = 'committee' AND parent_id IS NULL) <> 3 THEN
    RAISE EXCEPTION 'CA_0442: the three Bloomington committees were not all relabelled';
  END IF;

  -- Exactly the five officer roles, each on the person the bodies' rosters name.
  SELECT count(*) INTO n_lead FROM essentials.legislative_leadership_roles WHERE source LIKE '% | CA_0442';
  IF n_lead <> 5 THEN
    RAISE EXCEPTION 'CA_0442: expected 5 leadership rows, found %', n_lead;
  END IF;
  IF (SELECT count(*) FROM essentials.legislative_leadership_roles l
        JOIN essentials.politicians p ON p.id = l.politician_id
       WHERE l.source LIKE '% | CA_0442'
         AND (p.full_name, l.title) IN (
           ('Isak Asare',            'Common Council President'),
           ('Sydney Zulich',         'Common Council Vice President'),
           ('Courtney Daily',        'Common Council Parliamentarian'),
           ('Hilda L. Solis',        'Board of Supervisors Chair'),
           ('Holly J. Mitchell',     'Board of Supervisors Chair Pro Tem'))) <> 5 THEN
    RAISE EXCEPTION 'CA_0442: a leadership row names the wrong person or title';
  END IF;

  -- One chair on the board, not two.
  SELECT count(*) INTO n_chair FROM essentials.legislative_committee_memberships
   WHERE committee_id = '8e935466-2ca2-4c34-b2bd-ddaee2cb6c99' AND role = 'chair';
  IF n_chair <> 1 THEN
    RAISE EXCEPTION 'CA_0442: Board of Supervisors has % chair(s), expected 1', n_chair;
  END IF;

  -- The trigger fires: re-parenting a committee on the full council is undone in place.
  UPDATE essentials.legislative_committees
     SET parent_id = 'dac05d07-f8ea-4b1e-baaa-803a0585a358', type = 'subcommittee'
   WHERE id = 'bd0d7f2d-4bac-4e69-bc18-4ac128d9a882';
  SELECT type, parent_id INTO t_child, t_parent FROM essentials.legislative_committees
   WHERE id = 'bd0d7f2d-4bac-4e69-bc18-4ac128d9a882';
  IF t_child <> 'committee' OR t_parent IS NOT NULL THEN
    RAISE EXCEPTION 'CA_0442: trigger did not detach a committee from the full body (type %, parent %)', t_child, t_parent;
  END IF;

  RAISE NOTICE 'CA_0442: 2 full bodies, 0 committees parented on one, 5 leadership rows, trigger live';
END $$;

COMMIT;
