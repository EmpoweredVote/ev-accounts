BEGIN;

-- =============================================================================
-- CA_0751: written rung decisions per bill, with the explanation a bill page shows
-- =============================================================================
-- Created 2026-12-17. Steward slot CA_0751. Author: Chris Andrews.
--
-- WHY
-- The Stage 5 decision checker sends disputed bills to a panel: two readers, two
-- blind judges, three outside models and one final judge. Chris asked
-- (2026-12-17) that each decision and its plain-English explanation live in the
-- database, so a future bill page can show why a bill sits where it does on a
-- topic's ladder. No bill page exists yet.
--
-- WHAT
-- New table essentials.bill_rung_decisions: one current decision per
-- (topic, bill_key); a later decision supersedes it (status 'superseded',
-- superseded_by). bill_key is the Stage 5 row key (e.g. MS-SB-2059-2019);
-- bill_id links essentials.legislative_bills when resolved (nullable, set later).
--
-- WHO MAY READ
-- Draft rows are admin-only. RLS is enabled with NO policy for anon or
-- authenticated, and their table rights are revoked explicitly (essentials'
-- default privileges have granted them SELECT on new tables before CA_0745).
-- ev_api (bypasses RLS) loads and reads. A public read policy for
-- status = 'published' comes with the bill page, in its own migration.
--
-- OVERWRITES: nothing (new table).
-- =============================================================================

CREATE TABLE IF NOT EXISTS essentials.bill_rung_decisions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id        uuid NOT NULL REFERENCES inform.compass_topics(id),
  bill_key        text NOT NULL CHECK (bill_key ~ '^[A-Z]{2}-[A-Z0-9]+-[A-Z0-9-]+-[0-9]{4}$'),
  bill_id         uuid REFERENCES essentials.legislative_bills(id) ON DELETE SET NULL,
  answer          text NOT NULL CHECK (answer ~ '^(rung [1-9]|no-rung)$'),
  direction       text CHECK (direction IS NULL OR direction IN ('restricting', 'loosening')),
  decisive_clause text NOT NULL,
  explanation     text NOT NULL,
  why_not_others  text,
  rulings         text[] NOT NULL DEFAULT '{}',
  proposed_rule   text,
  confidence      text NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  earlier_answer  text CHECK (earlier_answer IS NULL OR earlier_answer ~ '^(rung [1-9]|no-rung)$'),
  positions       jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(positions) = 'array'),
  method          text NOT NULL CHECK (method IN ('panel', 'checker', 'stop1')),
  status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'superseded')),
  superseded_by   uuid REFERENCES essentials.bill_rung_decisions(id),
  decided_at      timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'superseded') = (superseded_by IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_bill_rung_decisions_current
  ON essentials.bill_rung_decisions (topic_id, bill_key) WHERE status <> 'superseded';
CREATE INDEX IF NOT EXISTS idx_bill_rung_decisions_bill
  ON essentials.bill_rung_decisions (bill_id) WHERE bill_id IS NOT NULL;

ALTER TABLE essentials.bill_rung_decisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON essentials.bill_rung_decisions FROM anon, authenticated;

COMMENT ON TABLE essentials.bill_rung_decisions IS
  'Written rung decisions per (topic, bill_key) with the explanation a bill page shows. Draft rows are admin-only: RLS on, no anon/authenticated policy (CA_0751).';

-- Post-verify: RLS is on, and neither browser role holds any right on the table.
DO $$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'essentials.bill_rung_decisions'::regclass) THEN
    RAISE EXCEPTION 'CA_0751: RLS is not enabled';
  END IF;
  IF has_table_privilege('anon', 'essentials.bill_rung_decisions', 'SELECT')
     OR has_table_privilege('authenticated', 'essentials.bill_rung_decisions', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0751: a browser role can read the table';
  END IF;
END $$;

COMMIT;
