-- Migration CA_0776_bill_text_store: one shared store of bill texts (documents, fetch claims, refused addresses)
--
-- WHY: every research topic downloaded the bill texts it needed into its own folder on one Mac, so the next topic went
--   back to the state sites for the same bill. Chris Andrews, 2026-12-22: "Ideally the skill would only download the
--   text once". Plan: .planning/todos/2026-12-22-shared-bill-text-store-PLAN.md.
-- WHAT
--   1. essentials.bill_text_documents: one row per (bill, address, fingerprint). The original bytes live in the private
--      bucket `bill-texts` (CA_0777) at storage_path. Never overwritten: a changed file at the same address is a new
--      row, and the older row points at it (superseded_by). At most one row per bill and address is current.
--      Follows CA_0426 (local_record_source_documents).
--   2. essentials.bill_text_claims: who is fetching a bill now. A claim is a short lease, so a run that dies does not
--      block the bill for ever. (LegiScan datasets keep their own permanent claim, CA_0753; nothing here replaces it.)
--   3. essentials.bill_text_refusals: addresses that refused us, with the date and the reason, so no later topic tries
--      them again. retry_allowed_by is set by a person, for one more try.
-- IDENTITY: scope + session years + special session + kind + number (bill_key, generated). Not number + year: Hawaii
--   carries a bill over (HI SB 166 of 2023 and 2024 is one bill), and Texas SB 13 of 2023 is a library bill in the
--   regular session and another bill in a special one. special = '' for a regular session, else the session's own
--   number ('1', '2', ...).
-- MARKS: marks_status has three answers. 'unknown' is never read as "no changes"; 'no-changes' needs marks_note, the
--   evidence that the document itself was checked.
-- PRIVATE: service role and the postgres login only. The default privileges of this schema give anon and authenticated
--   SELECT, and ev_api arwd, on every new table, so all three are revoked here. ev_api is revoked on purpose: no API
--   route or Render job reads these tables (voters get a link to the state's page, never our copy).
-- Creates only; overwrites no value. Idempotent. Slot: CA_0776, reserved 2026-12-22 through the steward allocator.
--
-- ROLLBACK: DROP FUNCTION essentials.bill_text_release(text, uuid);
--   DROP FUNCTION essentials.bill_text_claim(text, text, interval);
--   DROP TABLE essentials.bill_text_refusals, essentials.bill_text_claims, essentials.bill_text_documents;

BEGIN;

CREATE TABLE IF NOT EXISTS essentials.bill_text_documents (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope               text NOT NULL CHECK (scope ~ '^(federal|state:[a-z]{2}|county:\d{5}|place:\d{7}|school:\d{7})$'),
  session_start       integer NOT NULL CHECK (session_start BETWEEN 1900 AND 2100),
  session_end         integer NOT NULL,
  special             text NOT NULL DEFAULT '' CHECK (special ~ '^[0-9A-Z]{0,4}$'),
  bill_kind           text NOT NULL CHECK (bill_kind ~ '^[A-Z]{1,12}$'),
  bill_number         text NOT NULL CHECK (bill_number ~ '^[1-9A-Z][0-9A-Z.-]*$'),
  bill_key            text NOT NULL GENERATED ALWAYS AS
                        (scope || '/' || session_start::text || '-' || session_end::text || '/' || special || '/' || bill_kind || '/' || bill_number) STORED,
  title               text NOT NULL CHECK (length(title) > 0),
  legislative_bill_id uuid REFERENCES essentials.legislative_bills(id) ON DELETE SET NULL,
  version_name        text NOT NULL CHECK (length(version_name) > 0),
  version_date        date,
  source_url          text NOT NULL CHECK (source_url ~ '^https?://'),
  -- Whose copy the bytes are: the state's own site or API, Congress's bulk data, or LegiScan's copy of the state document.
  obtained_from       text NOT NULL CHECK (obtained_from IN ('state-site', 'state-api', 'federal-bulk', 'legiscan-copy')),
  method              text NOT NULL,
  -- How this file was matched to this bill (for example "LegiScan text_hash", or the content check's own evidence).
  identity_evidence   text NOT NULL CHECK (length(identity_evidence) > 0),
  fetched_at          timestamptz NOT NULL,
  sha256              text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  byte_size           integer NOT NULL CHECK (byte_size > 0),
  file_type           text NOT NULL CHECK (file_type IN ('pdf', 'html', 'xml', 'txt')),
  storage_path        text NOT NULL,
  marks_status        text NOT NULL DEFAULT 'unknown' CHECK (marks_status IN ('marks', 'no-changes', 'unknown')),
  marks_struck        integer,
  marks_added         integer,
  marks_note          text,
  -- Text made from the original; it can be remade. text_tool names the tool and its version.
  text_tool           text,
  plain_path          text,
  marked_path         text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  superseded_by       uuid REFERENCES essentials.bill_text_documents(id) DEFERRABLE INITIALLY DEFERRED,
  CHECK (session_end BETWEEN session_start AND session_start + 3),
  CHECK (superseded_by IS DISTINCT FROM id),
  CHECK (marks_status <> 'marks' OR (coalesce(marks_struck, 0) + coalesce(marks_added, 0) > 0 AND marked_path IS NOT NULL)),
  CHECK (marks_status <> 'no-changes' OR marks_note IS NOT NULL),
  UNIQUE (bill_key, source_url, sha256)
);

CREATE UNIQUE INDEX IF NOT EXISTS bill_text_documents_one_current
  ON essentials.bill_text_documents (bill_key, source_url) WHERE superseded_by IS NULL;
CREATE INDEX IF NOT EXISTS bill_text_documents_sha256 ON essentials.bill_text_documents (sha256);
CREATE INDEX IF NOT EXISTS bill_text_documents_legislative_bill
  ON essentials.bill_text_documents (legislative_bill_id) WHERE legislative_bill_id IS NOT NULL;

COMMENT ON TABLE essentials.bill_text_documents IS
  'Saved originals of bill texts, one row per bill, address and fingerprint (CA_0776). Bytes: private bucket bill-texts. '
  'Never overwritten; a changed file is a new row. marks_status unknown never means "no changes".';

CREATE TABLE IF NOT EXISTS essentials.bill_text_claims (
  bill_key    text PRIMARY KEY,
  token       uuid NOT NULL,
  claimed_by  text NOT NULL CHECK (length(claimed_by) BETWEEN 1 AND 200),
  claimed_at  timestamptz NOT NULL,
  expires_at  timestamptz NOT NULL
);

COMMENT ON TABLE essentials.bill_text_claims IS
  'Who is fetching a bill text now (CA_0776). A short lease taken by essentials.bill_text_claim before any request.';

CREATE TABLE IF NOT EXISTS essentials.bill_text_refusals (
  source_url        text PRIMARY KEY CHECK (source_url ~ '^https?://'),
  bill_key          text,
  kind              text NOT NULL CHECK (kind IN ('blocked', 'robots', 'not-found', 'paywalled', 'wrong-document', 'error-page')),
  reason            text NOT NULL CHECK (length(reason) > 0),
  refused_by        text NOT NULL,
  first_refused_at  timestamptz NOT NULL DEFAULT now(),
  last_refused_at   timestamptz NOT NULL DEFAULT now(),
  -- A person may allow one more try; the next attempt clears it.
  retry_allowed_by  text
);

COMMENT ON TABLE essentials.bill_text_refusals IS
  'Addresses that refused us or served something that is not the bill (CA_0776). Not tried again unless a person sets retry_allowed_by.';

-- Permission to fetch one bill: the caller's token, or NULL when another run holds it. Atomic: the second of two
-- callers waits on the row, then sees a live lease and gets NULL.
CREATE OR REPLACE FUNCTION essentials.bill_text_claim(p_bill_key text, p_by text, p_lease interval DEFAULT interval '10 minutes')
RETURNS uuid
LANGUAGE sql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
  INSERT INTO essentials.bill_text_claims AS c (bill_key, token, claimed_by, claimed_at, expires_at)
  VALUES (p_bill_key, gen_random_uuid(), p_by, clock_timestamp(), clock_timestamp() + p_lease)
  ON CONFLICT (bill_key) DO UPDATE
    SET token = excluded.token, claimed_by = excluded.claimed_by,
        claimed_at = excluded.claimed_at, expires_at = excluded.expires_at
    WHERE c.expires_at <= clock_timestamp()
  RETURNING token;
$$;

-- Give a claim back. Only the holder's token releases it.
CREATE OR REPLACE FUNCTION essentials.bill_text_release(p_bill_key text, p_token uuid)
RETURNS boolean
LANGUAGE sql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH d AS (DELETE FROM essentials.bill_text_claims WHERE bill_key = p_bill_key AND token = p_token RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM d);
$$;

ALTER TABLE essentials.bill_text_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE essentials.bill_text_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE essentials.bill_text_refusals ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON essentials.bill_text_documents, essentials.bill_text_claims, essentials.bill_text_refusals
  FROM PUBLIC, anon, authenticated, ev_api;
GRANT SELECT, INSERT, UPDATE ON essentials.bill_text_documents TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON essentials.bill_text_claims, essentials.bill_text_refusals TO service_role;

REVOKE ALL ON FUNCTION essentials.bill_text_claim(text, text, interval) FROM PUBLIC, anon, authenticated, ev_api;
REVOKE ALL ON FUNCTION essentials.bill_text_release(text, uuid) FROM PUBLIC, anon, authenticated, ev_api;
GRANT EXECUTE ON FUNCTION essentials.bill_text_claim(text, text, interval) TO service_role;
GRANT EXECUTE ON FUNCTION essentials.bill_text_release(text, uuid) TO service_role;

DROP POLICY IF EXISTS bill_text_documents_service ON essentials.bill_text_documents;
CREATE POLICY bill_text_documents_service ON essentials.bill_text_documents FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS bill_text_claims_service ON essentials.bill_text_claims;
CREATE POLICY bill_text_claims_service ON essentials.bill_text_claims FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS bill_text_refusals_service ON essentials.bill_text_refusals;
CREATE POLICY bill_text_refusals_service ON essentials.bill_text_refusals FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Post-verify: privacy, then the claim gate with its positive and negative controls. The control row is removed.
DO $$
DECLARE
  t text;
  r text;
  k constant text := 'state:zz/1900-1900//HB/CA0776-CONTROL';
  first_token uuid;
  second_token uuid;
  third_token uuid;
BEGIN
  FOREACH t IN ARRAY ARRAY['bill_text_documents', 'bill_text_claims', 'bill_text_refusals'] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('essentials.' || t)::regclass) THEN
      RAISE EXCEPTION 'CA_0776: RLS is off on %', t;
    END IF;
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'ev_api'] LOOP
      IF has_table_privilege(r, 'essentials.' || t, 'SELECT, INSERT, UPDATE, DELETE') THEN
        RAISE EXCEPTION 'CA_0776: % still has a privilege on %', r, t;
      END IF;
    END LOOP;
  END LOOP;

  first_token := essentials.bill_text_claim(k, 'CA_0776 control');
  IF first_token IS NULL THEN RAISE EXCEPTION 'CA_0776: a free bill could not be claimed'; END IF;
  second_token := essentials.bill_text_claim(k, 'CA_0776 control 2');
  IF second_token IS NOT NULL THEN RAISE EXCEPTION 'CA_0776: a claimed bill was claimed twice'; END IF;
  IF essentials.bill_text_release(k, gen_random_uuid()) THEN RAISE EXCEPTION 'CA_0776: a stranger released a claim'; END IF;
  UPDATE essentials.bill_text_claims SET expires_at = clock_timestamp() - interval '1 second' WHERE bill_key = k;
  third_token := essentials.bill_text_claim(k, 'CA_0776 control 3');
  IF third_token IS NULL THEN RAISE EXCEPTION 'CA_0776: an expired claim still blocks'; END IF;
  IF NOT essentials.bill_text_release(k, third_token) THEN RAISE EXCEPTION 'CA_0776: the holder could not release'; END IF;
  IF EXISTS (SELECT 1 FROM essentials.bill_text_claims WHERE bill_key = k) THEN
    RAISE EXCEPTION 'CA_0776: the control row is still there';
  END IF;
END $$;

COMMIT;
