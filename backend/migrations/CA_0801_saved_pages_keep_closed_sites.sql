-- Migration CA_0801_saved_pages_keep_closed_sites: the store also keeps pages of sites that bar us, and VOTE411 pages
--
-- WHY: Chris Andrews, 2026-12-27, after CA_0799 was applied: "I think we should save all the pages we downloaded to the mac
--   including the ones that bar bots and the vote411 pages".
-- WHAT: drops the two CHECKs of CA_0799 that refused them, and adds one that keeps them out of use: such a page is stored with
--   usable = false, unless a person saved it or it was opened with the runner (list = 'hand'). The search shows usable pages only.
--   Keeping a copy is not a licence to fetch more: the save command still refuses to open these sites.
-- OLD RULES (CA_0799), for a rollback:
--   saved_pages_no_barred_site CHECK (list = 'hand' OR robots !~* '^bars')
--   saved_pages_no_vote411     CHECK (address !~* 'vote411' AND coalesce(final_address, '') !~* 'vote411')
-- No row changes (the table was empty). Idempotent. Slot: CA_0801, reserved 2026-12-27 through the steward allocator.

BEGIN;

ALTER TABLE essentials.saved_pages DROP CONSTRAINT IF EXISTS saved_pages_no_barred_site;
ALTER TABLE essentials.saved_pages DROP CONSTRAINT IF EXISTS saved_pages_no_vote411;
ALTER TABLE essentials.saved_pages DROP CONSTRAINT IF EXISTS saved_pages_closed_not_usable;
ALTER TABLE essentials.saved_pages ADD CONSTRAINT saved_pages_closed_not_usable CHECK (
  list = 'hand' OR NOT usable
  OR (robots !~* '^bars' AND address !~* 'vote411' AND coalesce(final_address, '') !~* 'vote411'));

DO $$
DECLARE
  k constant text := repeat('0', 63) || '1';
  c record;
  said text;
BEGIN
  INSERT INTO essentials.saved_page_files (sha256, byte_size, file_type, storage_path, body_text) VALUES (k, 1, 'text', 'control', 'x');
  FOR c IN SELECT * FROM (VALUES
    ('an open page in use',      'https://x.org/a',       'allowed',             'scan', true,  NULL),
    ('barred, kept',             'https://x.org/b',       'bars Claude by name', 'scan', false, NULL),
    ('barred, in use',           'https://x.org/c',       'bars Claude by name', 'scan', true,  'refused'),
    ('barred, by hand, in use',  'https://x.org/d',       'bars Claude by name', 'hand', true,  NULL),
    ('VOTE411, kept',            'https://a.vote411.org/x', 'allowed',           'scan', false, NULL),
    ('VOTE411, in use',          'https://a.vote411.org/y', 'allowed',           'scan', true,  'refused')
  ) v(name, address, robots, list, usable, want) LOOP
    said := NULL;
    BEGIN
      INSERT INTO essentials.saved_pages (address, address_key, saved_on, file_sha256, text_key, state, robots, usable, list, how)
      VALUES (c.address, 'control', DATE '2026-12-27', k, repeat('0', 16), 'text', c.robots, c.usable, c.list, 'CA_0801 control');
    EXCEPTION WHEN check_violation THEN said := 'refused';
    END;
    IF said IS DISTINCT FROM c.want THEN
      RAISE EXCEPTION 'CA_0801: control "%" was %, expected %', c.name, coalesce(said, 'accepted'), coalesce(c.want, 'accepted');
    END IF;
  END LOOP;
  DELETE FROM essentials.saved_pages WHERE file_sha256 = k;
  DELETE FROM essentials.saved_page_files WHERE sha256 = k;
  IF EXISTS (SELECT 1 FROM essentials.saved_page_files WHERE sha256 = k) THEN RAISE EXCEPTION 'CA_0801: the control row is still there'; END IF;
END $$;

COMMIT;
