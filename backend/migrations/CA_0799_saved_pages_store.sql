-- Migration CA_0799_saved_pages_store: one private store of the web pages saved during research, for every topic
--
-- WHY: the pages behind the Season 3 findings exist only as files on one Mac (about 94,000 list lines, 3 GB). They are the
--   proof when a site changes, and other topics can answer their questions from them. Chris Andrews, 2026-12-27: "store
--   everything in there as a private copy for our research purposes, not to show to others". Design:
--   .planning/todos/2026-12-27-saved-pages-store-DESIGN.md. Follows the bill text store (CA_0776, CA_0777).
-- WHAT
--   1. essentials.saved_page_files: one row per distinct file, by sha256. The bytes live in the private bucket
--      `saved-pages` (CA_0800) at storage_path. body_text is its readable text, for searching. An empty file has no object.
--   2. essentials.saved_pages: one row per saved copy of an address. A row without an address or a date is refused. Two
--      saves of one address on different days are two rows.
-- LEFT OUT, by CHECK, so no script can go around it: a page of a site whose robots.txt bars us, unless a person saved it or
--   it was opened with the runner (list = 'hand'); and VOTE411 pages, until the League of Women Voters agrees in writing.
--   When it does, a migration drops saved_pages_no_vote411 and quotes the permission.
-- SEARCH: people first, through the GIN index, then the words in those people's pages only, by the tool. Never scan body_text
--   of the whole table (Disk IO budget).
-- PRIVATE: service role and the postgres login only. The default privileges of this schema give anon and authenticated
--   SELECT, and ev_api arwd, on every new table, so all three are revoked here. ev_api on purpose: no API route or Render job
--   reads these tables. Voters get the link to the original page, never our copy.
-- Creates only; overwrites no value. Idempotent. Slot: CA_0799, reserved 2026-12-27 through the steward allocator.
--
-- ROLLBACK: DROP TABLE essentials.saved_pages, essentials.saved_page_files;

BEGIN;

CREATE TABLE IF NOT EXISTS essentials.saved_page_files (
  sha256        text PRIMARY KEY CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  byte_size     integer NOT NULL CHECK (byte_size >= 0),
  file_type     text NOT NULL CHECK (file_type IN ('html', 'text', 'json', 'pdf', 'xml', 'other')),
  storage_path  text CHECK (length(storage_path) > 0),
  body_text     text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  -- Set only after the stored bytes were read back and their sha256 compared.
  verified_at   timestamptz,
  CHECK ((byte_size = 0) = (storage_path IS NULL))
);

COMMENT ON TABLE essentials.saved_page_files IS
  'Files of saved research pages, one row per sha256 (CA_0799). Bytes: private bucket saved-pages. Never shown to voters.';

CREATE TABLE IF NOT EXISTS essentials.saved_pages (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  address          text NOT NULL CHECK (address ~ '^https?://[^[:space:]]+$'),
  -- For comparing addresses: no scheme, no www., no #part, no last slash.
  address_key      text NOT NULL CHECK (length(address_key) > 0),
  final_address    text CHECK (final_address ~ '^https?://[^[:space:]]+$'),  -- where it ended; NULL: not recorded
  saved_on         date NOT NULL CHECK (saved_on BETWEEN DATE '2020-01-01' AND DATE '2100-01-01'),
  file_sha256      text NOT NULL REFERENCES essentials.saved_page_files(sha256),   -- the file `find` reads
  original_sha256  text REFERENCES essentials.saved_page_files(sha256),            -- the page as it came, when kept beside its text
  -- Fingerprint of the letters and digits only: the same page text saved twice with other spacing has one text_key.
  text_key         text NOT NULL CHECK (text_key ~ '^[0-9a-f]{16}$'),
  state            text NOT NULL CHECK (state IN ('text', 'thin', 'empty', 'refused', 'gone')),
  robots           text NOT NULL CHECK (length(robots) > 0),
  -- False: kept as a record of the try, never read as a source (robots.txt did not answer, for example).
  usable           boolean NOT NULL,
  list             text NOT NULL CHECK (list IN ('hand', 'scan', 'command', 'record')),
  how              text NOT NULL CHECK (length(how) > 0),
  topics           text[] NOT NULL DEFAULT '{}',
  people           uuid[] NOT NULL DEFAULT '{}',   -- everybody the page was listed for; never proof that it is about them
  local_file       text,                           -- where it lay under .planning/research when it was saved
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (address, file_sha256, saved_on),
  CONSTRAINT saved_pages_no_barred_site CHECK (list = 'hand' OR robots !~* '^bars'),
  CONSTRAINT saved_pages_no_vote411 CHECK (address !~* 'vote411' AND coalesce(final_address, '') !~* 'vote411')
);

CREATE INDEX IF NOT EXISTS saved_pages_people ON essentials.saved_pages USING gin (people);
CREATE INDEX IF NOT EXISTS saved_pages_topics ON essentials.saved_pages USING gin (topics);
CREATE INDEX IF NOT EXISTS saved_pages_address_key ON essentials.saved_pages (address_key);
CREATE INDEX IF NOT EXISTS saved_pages_file ON essentials.saved_pages (file_sha256);
CREATE INDEX IF NOT EXISTS saved_pages_original ON essentials.saved_pages (original_sha256) WHERE original_sha256 IS NOT NULL;
CREATE INDEX IF NOT EXISTS saved_pages_nobody ON essentials.saved_pages (id) WHERE usable AND people = '{}'::uuid[];

COMMENT ON TABLE essentials.saved_pages IS
  'Saved copies of web pages read during research, one row per address, file and day (CA_0799). Private: a citation always '
  'links the original address. Tool: backend/scripts/stage5/saved_pages.py.';

ALTER TABLE essentials.saved_page_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE essentials.saved_pages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON essentials.saved_page_files, essentials.saved_pages FROM PUBLIC, anon, authenticated, ev_api;
GRANT SELECT, INSERT, UPDATE ON essentials.saved_page_files, essentials.saved_pages TO service_role;

DROP POLICY IF EXISTS saved_page_files_service ON essentials.saved_page_files;
CREATE POLICY saved_page_files_service ON essentials.saved_page_files FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS saved_pages_service ON essentials.saved_pages;
CREATE POLICY saved_pages_service ON essentials.saved_pages FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Post-verify: privacy, then each refusal, with a row that must go in as the control. Nothing planted stays.
DO $$
DECLARE
  t text;
  r text;
  k constant text := repeat('0', 63) || '1';
  c record;
  said text;
BEGIN
  FOREACH t IN ARRAY ARRAY['saved_page_files', 'saved_pages'] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('essentials.' || t)::regclass) THEN
      RAISE EXCEPTION 'CA_0799: RLS is off on %', t;
    END IF;
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'ev_api'] LOOP
      IF has_table_privilege(r, 'essentials.' || t, 'SELECT, INSERT, UPDATE, DELETE') THEN
        RAISE EXCEPTION 'CA_0799: % still has a privilege on %', r, t;
      END IF;
    END LOOP;
  END LOOP;
  INSERT INTO essentials.saved_page_files (sha256, byte_size, file_type, storage_path, body_text) VALUES (k, 1, 'text', 'control', 'x');
  FOR c IN SELECT * FROM (VALUES
    ('a good row',        'https://x.org/a',       DATE '2026-12-27', 'allowed',             'scan', NULL),
    ('barred, by hand',   'https://x.org/b',       DATE '2026-12-27', 'bars Claude by name', 'hand', NULL),
    ('no address',        NULL,                    DATE '2026-12-27', 'allowed',             'scan', 'not_null_violation'),
    ('not an address',    'x.org/a',               DATE '2026-12-27', 'allowed',             'scan', 'check_violation'),
    ('no date',           'https://x.org/c',       NULL,              'allowed',             'scan', 'not_null_violation'),
    ('a barred site',     'https://x.org/d',       DATE '2026-12-27', 'bars Claude by name', 'scan', 'check_violation'),
    ('VOTE411',           'https://www.vote411.org/x', DATE '2026-12-27', 'allowed',         'hand', 'check_violation')
  ) v(name, address, saved_on, robots, list, want) LOOP
    said := NULL;
    BEGIN
      INSERT INTO essentials.saved_pages (address, address_key, saved_on, file_sha256, text_key, state, robots, usable, list, how)
      VALUES (c.address, 'control', c.saved_on, k, repeat('0', 16), 'text', c.robots, true, c.list, 'CA_0799 control');
    EXCEPTION
      WHEN not_null_violation THEN said := 'not_null_violation';
      WHEN check_violation THEN said := 'check_violation';
    END;
    IF said IS DISTINCT FROM c.want THEN
      RAISE EXCEPTION 'CA_0799: control "%" answered %, expected %', c.name, coalesce(said, 'accepted'), coalesce(c.want, 'accepted');
    END IF;
  END LOOP;
  DELETE FROM essentials.saved_pages WHERE file_sha256 = k;
  DELETE FROM essentials.saved_page_files WHERE sha256 = k;
  IF EXISTS (SELECT 1 FROM essentials.saved_page_files WHERE sha256 = k) THEN RAISE EXCEPTION 'CA_0799: the control row is still there'; END IF;
END $$;

COMMIT;
