-- Migration CA_0441_legislative_sponsorships_page_and_synopsis: the PDF page of a sponsor sentence, and an
-- amendment's own Synopsis
--
-- WHY: the Essentials "Authored and co-sponsored" list (essentials PR #270) links each row to the city's PDF and
--   shows what the item does. Two facts are missing to do that from the city's own text:
--   - which page of the document the sponsor sentence is printed on (packets run to 210 pages, so a link to page 1
--     is no proof), and
--   - for an amendment or a reasonable condition, the paragraph the city printed as its Synopsis. (An ordinance's or
--     a resolution's synopsis is already stored: legislative_bills.summary holds the legislation feed's `synopsis`
--     field, written by writeFeed. It needs no column here.)
-- WHAT: two nullable columns on essentials.legislative_sponsorships.
--   document_page integer: the 1-based page of the row's source document (source_document_id's PDF) on which the
--     sentence is printed. NULL when the document is not a PDF (the legislation feed) or the sentence is printed on
--     no page or on more than one.
--   synopsis text: the amendment's or condition's Synopsis paragraph, verbatim (wrapped lines joined, nothing else
--     changed), read from the same source document as the sentence. NULL for an item row (amendment_label NULL: its
--     synopsis is the bill's summary) and whenever the document does not give exactly one such paragraph. Never
--     written by AI.
--   Filled by the loaders from now on (src/lib/localRecord/onboard/locate.ts) and, for rows already stored, by
--   scripts/local-record/sponsorship-locate-backfill.ts (dry run by default).
-- Overwrites nothing: it only adds two empty columns. Existing grants and policies on the table cover them (column
--   privileges follow the table's: anon/authenticated SELECT, ev_api and service_role write).
-- Needs CA_0435 applied first (it creates the table). Must be applied BEFORE the code that reads and writes these
--   columns is deployed: the API's sponsorship query and the loaders' INSERT name them.
-- Slot: CA_0441, reserved through the steward. Not applied by this commit. Idempotent.

ALTER TABLE essentials.legislative_sponsorships ADD COLUMN IF NOT EXISTS document_page integer;
ALTER TABLE essentials.legislative_sponsorships ADD COLUMN IF NOT EXISTS synopsis text;

ALTER TABLE essentials.legislative_sponsorships
  DROP CONSTRAINT IF EXISTS legislative_sponsorships_document_page_check;
ALTER TABLE essentials.legislative_sponsorships
  ADD CONSTRAINT legislative_sponsorships_document_page_check CHECK (document_page IS NULL OR document_page >= 1);

ALTER TABLE essentials.legislative_sponsorships
  DROP CONSTRAINT IF EXISTS legislative_sponsorships_synopsis_check;
ALTER TABLE essentials.legislative_sponsorships
  ADD CONSTRAINT legislative_sponsorships_synopsis_check CHECK (
    synopsis IS NULL OR (amendment_label IS NOT NULL AND btrim(synopsis) <> ''));

COMMENT ON COLUMN essentials.legislative_sponsorships.document_page IS
  '1-based PDF page of source_document_id on which the sponsor sentence is printed; NULL when not a PDF or not on exactly one page (CA_0441).';
COMMENT ON COLUMN essentials.legislative_sponsorships.synopsis IS
  'Amendment or condition Synopsis paragraph, verbatim from source_document_id; NULL for item rows and when not found unambiguously. Never AI-written (CA_0441).';

-- Post-verify: both columns exist with the right types, the checks are in place, and nothing was filled.
DO $$
DECLARE
  filled bigint;
BEGIN
  IF (SELECT data_type FROM information_schema.columns
      WHERE table_schema = 'essentials' AND table_name = 'legislative_sponsorships' AND column_name = 'document_page')
     IS DISTINCT FROM 'integer' THEN
    RAISE EXCEPTION 'legislative_sponsorships.document_page missing or not integer';
  END IF;
  IF (SELECT data_type FROM information_schema.columns
      WHERE table_schema = 'essentials' AND table_name = 'legislative_sponsorships' AND column_name = 'synopsis')
     IS DISTINCT FROM 'text' THEN
    RAISE EXCEPTION 'legislative_sponsorships.synopsis missing or not text';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'essentials.legislative_sponsorships'::regclass
                 AND conname = 'legislative_sponsorships_document_page_check')
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'essentials.legislative_sponsorships'::regclass
                    AND conname = 'legislative_sponsorships_synopsis_check') THEN
    RAISE EXCEPTION 'legislative_sponsorships: a CA_0441 CHECK is missing';
  END IF;
  -- A re-run after the backfill may find filled rows; a first run must not.
  SELECT count(*) INTO filled FROM essentials.legislative_sponsorships
    WHERE document_page IS NOT NULL OR synopsis IS NOT NULL;
  RAISE NOTICE 'CA_0441: % row(s) already carry a page or a synopsis (0 on a first run)', filled;
  IF NOT has_column_privilege('anon', 'essentials.legislative_sponsorships', 'synopsis', 'SELECT') THEN
    RAISE EXCEPTION 'anon cannot read legislative_sponsorships.synopsis';
  END IF;
  IF has_column_privilege('anon', 'essentials.legislative_sponsorships', 'synopsis', 'UPDATE') THEN
    RAISE EXCEPTION 'anon can write legislative_sponsorships.synopsis';
  END IF;
END $$;
