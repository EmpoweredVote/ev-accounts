-- Migration CA_0443_leadership_roles_party_neutral: a party caucus role is shown, the party's name is not
--
-- WHY: GET /api/essentials/politicians/:id/leadership returned two titles that name a party:
--   'House Democratic Caucus Chair' (Pete Aguilar) and 'House Democratic Caucus Vice Chair' (Ted W. Lieu), both
--   source 'congress-legislators', loaded by the archived EV-Backend importer. Empowered Vote is antipartisan: party
--   is stored only where a voter needs it to act (races.primary_party, which primary ballot to request).
--   Ruling 2026-11-29 (Chris Andrews): keep the role, drop the party. Holding a caucus office is a fact about power
--   (agenda, committee assignments); the party's name adds no information about the job.
--
-- AUDIT (production, 2026-11-29): legislative_leadership_roles holds 7 rows. The two above are the only titles that
--   match any party name, 'caucus', 'party', 'majority', 'minority' or 'whip'. The other five are CA_0442's council
--   and board officer roles.
--
-- WHAT:
--   1. role_kind text NOT NULL DEFAULT 'chamber_office', CHECK in ('chamber_office', 'party_caucus').
--      A chamber office is held on the body (Speaker, President, Chair Pro Tem); a party caucus office is held inside
--      one party's caucus or conference.
--   2. public_title text: the title the API shows when it differs from the official one. The official title stays
--      in `title`, so the row can still be checked against its source.
--   3. The two rows above become 'party_caucus', with public titles
--        'Chair of their party''s House caucus' and 'Vice Chair of their party''s House caucus'.
--      Simply cutting the word would give 'House Caucus Chair', which hides that each party has its own caucus.
--   4. CHECK legislative_leadership_roles_shown_title_no_party: the shown title, COALESCE(public_title, title), names
--      no party. A future importer that loads 'House Republican Conference Chair' without a public_title fails at
--      INSERT, loudly, instead of publishing it.
--      CHECK legislative_leadership_roles_party_caucus_public_title: a party_caucus row carries a public_title.
--   The API reads COALESCE(public_title, title) (backend/src/lib/essentialsLegislativeService.ts).
--
-- OVERWRITTEN VALUES: none. Only new columns are written; `title` is untouched.
--
-- ⚠ Known gap, not fixed here: the table holds only these two House caucus roles. It has no Speaker, no floor
--   leaders and no Republican Conference roles, because the old importer loaded a partial set. Showing one party's
--   caucus officers and not the other's is itself uneven; a full load from congress-legislators is a separate task.
--
-- ORDER: apply BEFORE deploying the code in the same PR — the leadership query names public_title.
-- Slot: CA_0443, reserved through the steward. Not applied by this commit. Idempotent.

BEGIN;

ALTER TABLE essentials.legislative_leadership_roles
  ADD COLUMN IF NOT EXISTS role_kind text NOT NULL DEFAULT 'chamber_office',
  ADD COLUMN IF NOT EXISTS public_title text;

ALTER TABLE essentials.legislative_leadership_roles
  DROP CONSTRAINT IF EXISTS legislative_leadership_roles_role_kind_check;
ALTER TABLE essentials.legislative_leadership_roles
  ADD CONSTRAINT legislative_leadership_roles_role_kind_check
  CHECK (role_kind IN ('chamber_office', 'party_caucus'));

COMMENT ON COLUMN essentials.legislative_leadership_roles.role_kind IS
  'chamber_office: held on the body (Speaker, President). party_caucus: held inside one party''s caucus (CA_0443).';
COMMENT ON COLUMN essentials.legislative_leadership_roles.public_title IS
  'Title the API shows when it differs from the official `title`; never names a party (CA_0443).';

-- 3. The two party caucus rows, by id, asserting each is the row the audit saw.
UPDATE essentials.legislative_leadership_roles
   SET role_kind = 'party_caucus',
       public_title = 'Chair of their party''s House caucus'
 WHERE id = 'c3cdedd2-bd27-44d1-ae48-1d9442fb59d7'
   AND title = 'House Democratic Caucus Chair'
   AND source = 'congress-legislators';

UPDATE essentials.legislative_leadership_roles
   SET role_kind = 'party_caucus',
       public_title = 'Vice Chair of their party''s House caucus'
 WHERE id = '4365faa8-8f13-4f6c-8948-046241d9a90f'
   AND title = 'House Democratic Caucus Vice Chair'
   AND source = 'congress-legislators';

-- 4. Guards.
ALTER TABLE essentials.legislative_leadership_roles
  DROP CONSTRAINT IF EXISTS legislative_leadership_roles_party_caucus_public_title;
ALTER TABLE essentials.legislative_leadership_roles
  ADD CONSTRAINT legislative_leadership_roles_party_caucus_public_title
  CHECK (role_kind <> 'party_caucus' OR btrim(coalesce(public_title, '')) <> '');

ALTER TABLE essentials.legislative_leadership_roles
  DROP CONSTRAINT IF EXISTS legislative_leadership_roles_shown_title_no_party;
ALTER TABLE essentials.legislative_leadership_roles
  ADD CONSTRAINT legislative_leadership_roles_shown_title_no_party
  CHECK (COALESCE(public_title, title, '') !~*
    '\m(democrat|democrats|democratic|republican|republicans|gop|dfl|libertarian|green party|working families|conservative party|progressive party|reform party|constitution party)\M');

-- Post-verify.
DO $$
DECLARE
  n_caucus int;
  n_party int;
BEGIN
  SELECT count(*) INTO n_caucus FROM essentials.legislative_leadership_roles
   WHERE role_kind = 'party_caucus'
     AND id IN ('c3cdedd2-bd27-44d1-ae48-1d9442fb59d7', '4365faa8-8f13-4f6c-8948-046241d9a90f')
     AND public_title IN ('Chair of their party''s House caucus', 'Vice Chair of their party''s House caucus');
  IF n_caucus <> 2 THEN
    RAISE EXCEPTION 'CA_0443: expected 2 party caucus rows with public titles, found %', n_caucus;
  END IF;

  -- Official titles are kept.
  IF (SELECT count(*) FROM essentials.legislative_leadership_roles
       WHERE title IN ('House Democratic Caucus Chair', 'House Democratic Caucus Vice Chair')) <> 2 THEN
    RAISE EXCEPTION 'CA_0443: an official title was changed';
  END IF;

  -- No shown title names a party (the CHECK says so too; this counts what it examined).
  SELECT count(*) INTO n_party FROM essentials.legislative_leadership_roles
   WHERE COALESCE(public_title, title, '') ~* '\m(democrat|democratic|republican|gop)\M';
  IF n_party <> 0 THEN
    RAISE EXCEPTION 'CA_0443: % shown title(s) still name a party', n_party;
  END IF;

  -- The guard fires: an unneutralised party title is refused.
  BEGIN
    INSERT INTO essentials.legislative_leadership_roles (politician_id, chamber, title, is_current, source)
    SELECT politician_id, 'house', 'House Republican Conference Chair', true, 'CA_0443 control'
      FROM essentials.legislative_leadership_roles LIMIT 1;
    RAISE EXCEPTION 'CA_0443: party-title guard did not fire';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  RAISE NOTICE 'CA_0443: 2 party caucus rows neutralised, 0 shown titles name a party, guard live';
END $$;

COMMIT;
