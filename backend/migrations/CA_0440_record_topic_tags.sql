-- Migration CA_0440_record_topic_tags: where a bill's Compass topics come from, and the tags the record page serves
--
-- WHY: the Essentials record page (/politician/:id/record) filters a politician's bills, votes and council items by
--   Compass topic. Today only federal bills carry anything, as raw CRS labels in legislative_bills.topic_tags, and
--   no route returns Compass topics. Design: docs/superpowers/specs/2026-11-29-record-topic-tags-design.md
--   (approved 2026-11-29 by Chris Andrews, with the codebook-based human check of §7).
-- WHAT (five tables, one view, all in essentials):
--   bill_source_subjects  what the source said, verbatim: LegiScan subjects, CRS policy area, CRS legislative
--                         subjects. Replaced per bill when the source changes.
--   record_subject_map    the curated mapping from a source subject to a Compass topic, a Compass category,
--                         'none' or 'ceremonial'. This file seeds the 34 CRS policy areas (hand-mapped, confirmed).
--   bill_record_class     one row per classified bill: ceremonial or not, how, and the input_hash that makes
--                         re-runs touch only bills whose inputs changed. No row = never classified (API: null).
--                         status held = classified but not yet shown (API: null, never []); published = shown.
--                         Model classifications stay held until the blind gold check passes (design §7).
--   bill_topic_tags       the derived tags the API serves. method subject_map | model | manual; status
--                         published | held | suppressed. Re-derivation never touches method = 'manual'.
--   bill_topic_queue      bills whose inputs may have changed; loaders add, the record-topics job drains.
--   record_subjects_unmapped (view) source subjects with no mapping, by bill count, for curation.
-- NOT a stance: a tag says what a bill is ABOUT. It must never be read as evidence for a Compass chair.
-- No party data anywhere (antipartisan rule).
-- ACCESS: none of these is readable by anon or authenticated. The API reads them as ev_api. On essentials the
--   default privileges grant anon/authenticated SELECT on every new table, so this file REVOKEs them explicitly
--   and enables RLS with policies only for service_role and ev_api.
-- OVERWRITES: nothing. legislative_bills.topic_tags is left as it is; its federal values are copied into
--   bill_source_subjects by the backfill script, not by this file.
-- Slot: CA_0440, reserved by the owner. Not applied by this commit. Idempotent.

BEGIN;

CREATE TABLE IF NOT EXISTS essentials.bill_source_subjects (
  bill_id    uuid NOT NULL REFERENCES essentials.legislative_bills(id) ON DELETE CASCADE,
  source     text NOT NULL CHECK (source IN ('legiscan', 'crs_policy_area', 'crs_subject')),
  subject    text NOT NULL CHECK (length(btrim(subject)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bill_id, source, subject)
);
CREATE INDEX IF NOT EXISTS bill_source_subjects_source_subject_idx
  ON essentials.bill_source_subjects (source, subject);

CREATE TABLE IF NOT EXISTS essentials.record_subject_map (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source      text NOT NULL CHECK (source IN ('legiscan', 'crs_policy_area', 'crs_subject')),
  subject     text NOT NULL,
  target_kind text NOT NULL CHECK (target_kind IN ('topic', 'category', 'none', 'ceremonial')),
  topic_id    uuid REFERENCES inform.compass_topics(id),
  category_id uuid REFERENCES inform.compass_categories(id),
  method      text NOT NULL CHECK (method IN ('manual', 'model')),
  status      text NOT NULL CHECK (status IN ('proposed', 'confirmed', 'rejected')),
  model       text,
  reviewed_by text,
  reviewed_at timestamptz,
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CHECK ((target_kind = 'topic')    = (topic_id IS NOT NULL)),
  CHECK ((target_kind = 'category') = (category_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS record_subject_map_target_uq
  ON essentials.record_subject_map (source, subject, target_kind,
      coalesce(topic_id, category_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE TABLE IF NOT EXISTS essentials.bill_record_class (
  bill_id        uuid PRIMARY KEY REFERENCES essentials.legislative_bills(id) ON DELETE CASCADE,
  ceremonial     boolean NOT NULL,
  method         text NOT NULL CHECK (method IN ('subject_map', 'model', 'manual')),
  model          text,
  prompt_version text,
  input_hash     text NOT NULL,
  status         text NOT NULL DEFAULT 'held' CHECK (status IN ('published', 'held')),
  classified_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS essentials.bill_topic_tags (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id     uuid NOT NULL REFERENCES essentials.legislative_bills(id) ON DELETE CASCADE,
  topic_id    uuid REFERENCES inform.compass_topics(id),
  category_id uuid REFERENCES inform.compass_categories(id),
  method      text NOT NULL CHECK (method IN ('subject_map', 'model', 'manual')),
  confidence  numeric(4, 3) CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  basis       text,
  status      text NOT NULL CHECK (status IN ('published', 'held', 'suppressed')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK ((topic_id IS NULL) <> (category_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS bill_topic_tags_bill_tag_uq
  ON essentials.bill_topic_tags (bill_id, coalesce(topic_id, category_id));
CREATE INDEX IF NOT EXISTS bill_topic_tags_topic_idx
  ON essentials.bill_topic_tags (topic_id) WHERE topic_id IS NOT NULL;

-- Work queue: loaders add a bill when it is new or its title, summary or source subjects changed. The
-- record-topics job drains it; unchanged inputs (same input_hash) are skipped, so a re-queue is cheap.
CREATE TABLE IF NOT EXISTS essentials.bill_topic_queue (
  bill_id   uuid PRIMARY KEY REFERENCES essentials.legislative_bills(id) ON DELETE CASCADE,
  reason    text NOT NULL,
  queued_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE VIEW essentials.record_subjects_unmapped
  WITH (security_invoker = on) AS
SELECT s.source, s.subject, count(*) AS bills
  FROM essentials.bill_source_subjects s
 WHERE NOT EXISTS (
         SELECT 1 FROM essentials.record_subject_map m
          WHERE m.source = s.source AND m.subject = s.subject AND m.status <> 'rejected')
 GROUP BY s.source, s.subject;

COMMENT ON TABLE essentials.bill_topic_tags IS
  'Compass topics a bill is ABOUT, for filtering the record page. Not a stance and never evidence for a Compass chair. CA_0440.';

-- Access: ev_api and service_role only.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['bill_source_subjects', 'record_subject_map', 'bill_record_class', 'bill_topic_tags', 'bill_topic_queue'] LOOP
    EXECUTE format('ALTER TABLE essentials.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON essentials.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON essentials.%I TO service_role', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON essentials.%I TO ev_api', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON essentials.%I', t || '_service', t);
    EXECUTE format('CREATE POLICY %I ON essentials.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t || '_service', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON essentials.%I', t || '_api', t);
    EXECUTE format('CREATE POLICY %I ON essentials.%I FOR ALL TO ev_api USING (true) WITH CHECK (true)', t || '_api', t);
  END LOOP;
END $$;
REVOKE ALL ON essentials.record_subjects_unmapped FROM PUBLIC, anon, authenticated;
GRANT SELECT ON essentials.record_subjects_unmapped TO service_role, ev_api;

-- Seed: the 34 CRS policy areas (a closed list), hand-mapped. A policy area gives a CATEGORY tag at most; topics
-- come from CRS subjects or the model. 'none' = the policy area alone says nothing Compass can use.
INSERT INTO essentials.record_subject_map (source, subject, target_kind, topic_id, category_id, method, status, reviewed_by, reviewed_at, note)
SELECT 'crs_policy_area', v.subject, v.kind,
       (SELECT id FROM inform.compass_topics WHERE topic_key = v.topic_key),
       (SELECT id FROM inform.compass_categories WHERE title = v.category),
       'manual', 'confirmed', 'CA_0440 (design approved by Chris Andrews 2026-11-29)', now(), v.note
  FROM (VALUES
    ('Agriculture and Food',                       'category',   NULL::text, 'Economic Policy and Labor',                          NULL::text),
    ('Animals',                                    'category',   NULL, 'Environment and Climate Policy',                           NULL),
    ('Armed Forces and National Security',         'category',   NULL, 'Foreign Policy and National Security',                     NULL),
    ('Arts, Culture, Religion',                    'none',       NULL, NULL,                                                       'too broad; subjects decide'),
    ('Civil Rights and Liberties, Minority Issues','category',   NULL, 'Civil Rights and Social Policy',                           NULL),
    ('Commemorations',                             'ceremonial', NULL, NULL,                                                       NULL),
    ('Commerce',                                   'category',   NULL, 'Economic Policy and Labor',                                NULL),
    ('Congress',                                   'category',   NULL, 'Governance, Democracy, and Institutional Reform',          NULL),
    ('Crime and Law Enforcement',                  'category',   NULL, 'Public Safety and Law Enforcement',                        NULL),
    ('Economics and Public Finance',               'topic',      'taxes', NULL,                                                    'budgets, appropriations, debt'),
    ('Education',                                  'category',   NULL, 'Education and Schools',                                    NULL),
    ('Emergency Management',                       'category',   NULL, 'Public Safety and Law Enforcement',                        NULL),
    ('Energy',                                     'category',   NULL, 'Environment and Climate Policy',                           NULL),
    ('Environmental Protection',                   'category',   NULL, 'Environment and Climate Policy',                           NULL),
    ('Families',                                   'category',   NULL, 'Healthcare and Social Safety Nets',                        NULL),
    ('Finance and Financial Sector',               'category',   NULL, 'Economic Policy and Labor',                                NULL),
    ('Foreign Trade and International Finance',    'category',   NULL, 'Economic Policy and Labor',                                'tariffs only by subject'),
    ('Government Operations and Politics',         'category',   NULL, 'Governance, Democracy, and Institutional Reform',          NULL),
    ('Health',                                     'category',   NULL, 'Healthcare and Social Safety Nets',                        NULL),
    ('Housing and Community Development',          'category',   NULL, 'Economic Policy and Labor',                                NULL),
    ('Immigration',                                'category',   NULL, 'Civil Rights and Social Policy',                           'immigration topics live in this category'),
    ('International Affairs',                      'category',   NULL, 'Foreign Policy and National Security',                     NULL),
    ('Labor and Employment',                       'category',   NULL, 'Economic Policy and Labor',                                NULL),
    ('Law',                                        'category',   NULL, 'Judicial & Legal',                                         NULL),
    ('Native Americans',                           'category',   NULL, 'Civil Rights and Social Policy',                           NULL),
    ('Private Legislation',                        'none',       NULL, NULL,                                                       'private relief bills'),
    ('Public Lands and Natural Resources',         'category',   NULL, 'Environment and Climate Policy',                           NULL),
    ('Science, Technology, Communications',        'category',   NULL, 'Technology, Data, and Innovation',                         NULL),
    ('Social Sciences and History',                'none',       NULL, NULL,                                                       NULL),
    ('Social Welfare',                             'category',   NULL, 'Healthcare and Social Safety Nets',                        NULL),
    ('Sports and Recreation',                      'none',       NULL, NULL,                                                       NULL),
    ('Taxation',                                   'topic',      'taxes', NULL,                                                    NULL),
    ('Transportation and Public Works',            'none',       NULL, NULL,                                                       'transportation-priorities only by subject or model'),
    ('Water Resources Development',                'category',   NULL, 'Environment and Climate Policy',                           NULL)
  ) AS v(subject, kind, topic_key, category, note)
ON CONFLICT DO NOTHING;

-- Post-verify.
DO $$
DECLARE n int; t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['bill_source_subjects', 'record_subject_map', 'bill_record_class', 'bill_topic_tags', 'bill_topic_queue'] LOOP
    IF to_regclass('essentials.' || t) IS NULL THEN RAISE EXCEPTION '% missing', t; END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('essentials.' || t)::regclass) THEN
      RAISE EXCEPTION '%: RLS is off', t;
    END IF;
    IF has_table_privilege('anon', 'essentials.' || t, 'SELECT')
       OR has_table_privilege('authenticated', 'essentials.' || t, 'SELECT')
       OR has_table_privilege('anon', 'essentials.' || t, 'INSERT')
       OR has_table_privilege('authenticated', 'essentials.' || t, 'INSERT') THEN
      RAISE EXCEPTION '%: anon/authenticated can read or write', t;
    END IF;
    IF NOT has_table_privilege('ev_api', 'essentials.' || t, 'SELECT') THEN
      RAISE EXCEPTION '%: ev_api cannot read', t;
    END IF;
  END LOOP;
  IF has_table_privilege('anon', 'essentials.record_subjects_unmapped', 'SELECT') THEN
    RAISE EXCEPTION 'record_subjects_unmapped readable by anon';
  END IF;

  SELECT count(*) INTO n FROM essentials.record_subject_map WHERE source = 'crs_policy_area' AND status = 'confirmed';
  IF n <> 34 THEN RAISE EXCEPTION 'expected 34 CRS policy-area mappings, found %', n; END IF;
  -- Every topic/category mapping resolved (a typo in a title would leave the id NULL and fail the CHECK above,
  -- but assert the counts so a silent skip cannot pass).
  SELECT count(*) INTO n FROM essentials.record_subject_map
   WHERE source = 'crs_policy_area' AND target_kind = 'category' AND category_id IS NOT NULL;
  IF n <> 26 THEN RAISE EXCEPTION 'expected 26 category mappings, found %', n; END IF;
  SELECT count(*) INTO n FROM essentials.record_subject_map
   WHERE source = 'crs_policy_area' AND target_kind = 'topic' AND topic_id IS NOT NULL;
  IF n <> 2 THEN RAISE EXCEPTION 'expected 2 topic mappings, found %', n; END IF;
END $$;

COMMIT;
