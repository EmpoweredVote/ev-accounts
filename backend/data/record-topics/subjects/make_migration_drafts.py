"""Write the two migration drafts for design §9b from subject-list.json.

Usage (from the repo root): python3 backend/data/record-topics/subjects/make_migration_drafts.py

The drafts carry {{SLOT_A}} / {{SLOT_B}} placeholders because the slot must come from the allocator
(`npm run steward --prefix backend -- slot CA --purpose ...`), which needs a production connection. Each draft refuses
to run while its placeholder is unreplaced. See migration-drafts/README.md.
"""
import json
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / "migration-drafts"
lst = json.loads((HERE / "subject-list.json").read_text())


def q(s):
    return "NULL" if s is None else "'" + str(s).replace("'", "''") + "'"


seed = ",\n    ".join(
    f"({q(s['key'])}, {q(s['label'])}, {q(s['category'])}, {q(s['include'])}, {q(s.get('not_this'))}, {q(s['origin'])})"
    for s in lst["subjects"]
)
n_total = len(lst["subjects"])
n_carried = sum(s["origin"] == "codebook-v2-topic" for s in lst["subjects"])

ACCESS = """DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['record_subjects', 'compass_topic_subjects', 'bill_subject_tags', 'bill_question_links'] LOOP
    EXECUTE format('ALTER TABLE essentials.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON essentials.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON essentials.%I TO service_role', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON essentials.%I TO ev_api', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON essentials.%I', t || '_service', t);
    EXECUTE format('CREATE POLICY %I ON essentials.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t || '_service', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON essentials.%I', t || '_api', t);
    EXECUTE format('CREATE POLICY %I ON essentials.%I FOR ALL TO ev_api USING (true) WITH CHECK (true)', t || '_api', t);
  END LOOP;
END $$;"""

A = f"""-- Migration {{{{SLOT_A}}}}_record_subjects: the subject list, the Compass-topic mapping, subject tags and question links
--
-- WHY: items were tagged with Compass topic keys (CA_0440), and Compass topics change every season, so tags went stale
--   and every change meant re-reading items. Ruling 2026-11-30 (Chris Andrews), design §9b of
--   docs/superpowers/specs/2026-11-29-record-topic-tags-design.md, evidence in
--   docs/superpowers/specs/2026-11-30-record-tagging-evaluation.md: items carry SUBJECTS from our own list, which only
--   grows; Compass topics POINT AT subjects; stance research judges candidate items against the question and caches
--   the judgement per topic version. Plan: docs/superpowers/plans/2026-11-30-record-subjects.md §2a.
-- WHAT (all in essentials):
--   record_subjects         the list: {n_total} rows from backend/data/record-topics/subjects/subject-list.json
--                           ({n_carried} carried from codebook v2 under the same keys, {n_total - n_carried} new). A trigger
--                           refuses DELETE, TRUNCATE and any change of key or category: a subject is only ever added or
--                           has its wording clarified, so a tag on an item never goes stale.
--   compass_topic_subjects  which subjects each Compass topic points at. Seeded 1:1 for the carried subjects, plus
--                           voting-rights -> election-administration (measured in the evaluation, test 3).
--   bill_subject_tags       an item's subjects; a category_id row is that category's Other box. method subject_map |
--                           model | manual | carried. Filled by {{{{SLOT_B}}}} (carry-over) and the record-topics job.
--   bill_question_links     stance research's cache: does a vote on this item bear on topic T at version V. NOT a
--                           stance and never evidence for a chair (spec §10, risk 3).
--   record_subject_map      gains target_kind 'subject' and a subject_key column, so a source term maps to a subject.
-- CHANGES TO CA_0440 OBJECTS (no data overwritten): record_subject_map's target_kind CHECK is replaced by one that also
--   allows 'subject'; its unique index record_subject_map_target_uq is replaced by record_subject_map_target_uq2,
--   which adds subject_key (the old index would let only one 'subject' row exist per source term). Old definitions:
--     CHECK (target_kind IN ('topic', 'category', 'none', 'ceremonial'))
--     UNIQUE (source, subject, target_kind, coalesce(topic_id, category_id, '00000000-0000-0000-0000-000000000000'))
-- NOT a stance: a subject says what an item is ABOUT. No party data anywhere (antipartisan rule).
-- ACCESS: none of these is readable by anon or authenticated. On essentials the default privileges grant
--   anon/authenticated SELECT on every new table, so this file REVOKEs them and enables RLS with policies only for
--   service_role and ev_api (same block as CA_0440). The post-verify proves its own privilege check can fail.
-- APPLY WITH {{{{SLOT_B}}}} IN THE SAME SESSION: once this exists, the API reads subjects, and until {{{{SLOT_B}}}} copies
--   the existing tags every item reads as classified with no subjects.
-- Slot: {{{{SLOT_A}}}}, reserved from the allocator by the owner. Idempotent.

BEGIN;

DO $$ BEGIN
  IF '{{{{SLOT_A}}}}' LIKE '{{{{%' THEN RAISE EXCEPTION 'replace {{{{SLOT_A}}}} with the reserved slot before running'; END IF;
END $$;

CREATE TABLE IF NOT EXISTS essentials.record_subjects (
  key          text PRIMARY KEY CHECK (key ~ '^[a-z0-9][a-z0-9/-]*$'),
  label        text NOT NULL CHECK (length(btrim(label)) > 0),
  category_id  uuid NOT NULL REFERENCES inform.compass_categories(id),
  include      text NOT NULL CHECK (length(btrim(include)) > 0),
  not_this     text,
  origin       text NOT NULL,
  list_version text NOT NULL,
  added_at     timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION essentials.record_subjects_only_grow() RETURNS trigger
LANGUAGE plpgsql AS $f$
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
    RAISE EXCEPTION 'record_subjects only grows: a subject is never removed (design §9b)';
  END IF;
  IF NEW.key IS DISTINCT FROM OLD.key OR NEW.category_id IS DISTINCT FROM OLD.category_id THEN
    RAISE EXCEPTION 'record_subjects: a subject keeps its key and category for good (design §9b); add a new subject instead';
  END IF;
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS record_subjects_only_grow ON essentials.record_subjects;
CREATE TRIGGER record_subjects_only_grow BEFORE UPDATE OR DELETE ON essentials.record_subjects
  FOR EACH ROW EXECUTE FUNCTION essentials.record_subjects_only_grow();
DROP TRIGGER IF EXISTS record_subjects_no_truncate ON essentials.record_subjects;
CREATE TRIGGER record_subjects_no_truncate BEFORE TRUNCATE ON essentials.record_subjects
  FOR EACH STATEMENT EXECUTE FUNCTION essentials.record_subjects_only_grow();

CREATE TABLE IF NOT EXISTS essentials.compass_topic_subjects (
  topic_id    uuid NOT NULL REFERENCES inform.compass_topics(id),
  subject_key text NOT NULL REFERENCES essentials.record_subjects(key),
  note        text,
  created_by  text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (topic_id, subject_key)
);
CREATE INDEX IF NOT EXISTS compass_topic_subjects_subject_idx ON essentials.compass_topic_subjects (subject_key);

CREATE TABLE IF NOT EXISTS essentials.bill_subject_tags (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id     uuid NOT NULL REFERENCES essentials.legislative_bills(id) ON DELETE CASCADE,
  subject_key text REFERENCES essentials.record_subjects(key),
  category_id uuid REFERENCES inform.compass_categories(id),
  method      text NOT NULL CHECK (method IN ('subject_map', 'model', 'manual', 'carried')),
  basis       text,
  status      text NOT NULL CHECK (status IN ('published', 'held', 'suppressed')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK ((subject_key IS NULL) <> (category_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS bill_subject_tags_bill_tag_uq
  ON essentials.bill_subject_tags (bill_id, coalesce(subject_key, category_id::text));
CREATE INDEX IF NOT EXISTS bill_subject_tags_subject_idx ON essentials.bill_subject_tags (subject_key) WHERE subject_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS bill_subject_tags_other_idx ON essentials.bill_subject_tags (category_id) WHERE category_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS essentials.bill_question_links (
  bill_id       uuid NOT NULL REFERENCES essentials.legislative_bills(id) ON DELETE CASCADE,
  topic_id      uuid NOT NULL REFERENCES inform.compass_topics(id),
  topic_version int  NOT NULL CHECK (topic_version >= 1),
  verdict       text NOT NULL CHECK (verdict IN ('speaks', 'does_not')),
  reason        text NOT NULL CHECK (length(btrim(reason)) > 0),
  method        text NOT NULL CHECK (method IN ('model', 'manual')),
  model         text,
  judged_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bill_id, topic_id, topic_version)
);
CREATE INDEX IF NOT EXISTS bill_question_links_topic_idx ON essentials.bill_question_links (topic_id, topic_version);

COMMENT ON TABLE essentials.record_subjects IS
  'What legislative items can be ABOUT (design §9b). Only grows: a trigger refuses removal and any change of key or category. {{{{SLOT_A}}}}.';
COMMENT ON TABLE essentials.bill_subject_tags IS
  'Subjects an item is ABOUT, for the record page and for finding stance-research candidates. Not a stance and never evidence for a Compass chair. {{{{SLOT_A}}}}.';
COMMENT ON TABLE essentials.bill_question_links IS
  'Whether a vote on an item bears on a Compass question at one topic version: a lead for stance research, never itself evidence for a chair; the researcher reads and cites the item. {{{{SLOT_A}}}}.';

-- record_subject_map: allow a subject target.
ALTER TABLE essentials.record_subject_map ADD COLUMN IF NOT EXISTS subject_key text REFERENCES essentials.record_subjects(key);
DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'essentials.record_subject_map'::regclass AND contype = 'c'
              AND pg_get_constraintdef(oid) LIKE '%target_kind = ANY%' AND pg_get_constraintdef(oid) NOT LIKE '%subject''%' LOOP
    EXECUTE format('ALTER TABLE essentials.record_subject_map DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE essentials.record_subject_map DROP CONSTRAINT IF EXISTS record_subject_map_target_kind_v2;
ALTER TABLE essentials.record_subject_map ADD CONSTRAINT record_subject_map_target_kind_v2
  CHECK (target_kind IN ('topic', 'category', 'none', 'ceremonial', 'subject'));
ALTER TABLE essentials.record_subject_map DROP CONSTRAINT IF EXISTS record_subject_map_subject_key_ck;
ALTER TABLE essentials.record_subject_map ADD CONSTRAINT record_subject_map_subject_key_ck
  CHECK ((target_kind = 'subject') = (subject_key IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS record_subject_map_target_uq2
  ON essentials.record_subject_map (source, subject, target_kind,
      coalesce(topic_id, category_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(subject_key, ''));
DROP INDEX IF EXISTS essentials.record_subject_map_target_uq;

{ACCESS}

-- Seed: the subject list ({lst['version']}).
INSERT INTO essentials.record_subjects (key, label, category_id, include, not_this, origin, list_version)
SELECT v.key, v.label, (SELECT id FROM inform.compass_categories WHERE title = v.category),
       v.include, v.not_this, v.origin, {q(lst['version'])}
  FROM (VALUES
    {seed}
  ) AS v(key, label, category, include, not_this, origin)
ON CONFLICT (key) DO NOTHING;

-- Seed: each carried subject is pointed at by the Compass topic of the same key; voting-rights also points at
-- election-administration (evaluation test 3: 96 -> 98 of 100 cited bills found).
INSERT INTO essentials.compass_topic_subjects (topic_id, subject_key, note, created_by)
SELECT t.id, s.key, 'carried: the subject keeps the topic''s key (design §9b)', '{{{{SLOT_A}}}}'
  FROM inform.compass_topics t
  JOIN essentials.record_subjects s ON s.key = t.topic_key AND s.origin = 'codebook-v2-topic'
ON CONFLICT DO NOTHING;
INSERT INTO essentials.compass_topic_subjects (topic_id, subject_key, note, created_by)
SELECT t.id, 'election-administration', 'evaluation 2026-11-30, test 3', '{{{{SLOT_A}}}}'
  FROM inform.compass_topics t WHERE t.topic_key = 'voting-rights'
ON CONFLICT DO NOTHING;

-- Post-verify.
DO $$
DECLARE n int; t text; ok boolean;
BEGIN
  -- Control: the privilege check below must be able to fail. A table made here without the access block is readable
  -- by anon through the schema's default privileges; if the check cannot see that, it is blind.
  -- The control table is made inside a sub-block that always ends in an exception, so it is rolled back with no DROP
  -- (scripts/apply-migration-file.mjs refuses a file that drops a real table).
  ok := false;
  BEGIN
    CREATE TABLE essentials.record_subjects_access_control (x int);
    IF NOT has_table_privilege('anon', 'essentials.record_subjects_access_control', 'SELECT') THEN
      RAISE EXCEPTION 'control: anon cannot read a table made without the access block, so the check below proves nothing here';
    END IF;
    RAISE EXCEPTION 'control_rollback';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'control_rollback' THEN RAISE; END IF;
    ok := true;
  END;
  IF NOT ok THEN RAISE EXCEPTION 'control did not run'; END IF;
  IF to_regclass('essentials.record_subjects_access_control') IS NOT NULL THEN
    RAISE EXCEPTION 'control: the control table outlived its sub-block';
  END IF;

  FOREACH t IN ARRAY ARRAY['record_subjects', 'compass_topic_subjects', 'bill_subject_tags', 'bill_question_links'] LOOP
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

  SELECT count(*) INTO n FROM essentials.record_subjects;
  IF n <> {n_total} THEN RAISE EXCEPTION 'expected {n_total} subjects, found %', n; END IF;
  SELECT count(*) INTO n FROM essentials.record_subjects WHERE origin = 'codebook-v2-topic';
  IF n <> {n_carried} THEN RAISE EXCEPTION 'expected {n_carried} carried subjects, found %', n; END IF;
  -- Every carried subject names a live Compass topic, and is pointed at by it.
  SELECT count(*) INTO n FROM essentials.record_subjects s
   WHERE s.origin = 'codebook-v2-topic'
     AND NOT EXISTS (SELECT 1 FROM essentials.compass_topic_subjects m
                       JOIN inform.compass_topics t ON t.id = m.topic_id
                      WHERE m.subject_key = s.key AND t.topic_key = s.key);
  IF n <> 0 THEN RAISE EXCEPTION '% carried subjects have no Compass topic of the same key pointing at them', n; END IF;
  SELECT count(*) INTO n FROM essentials.compass_topic_subjects;
  IF n <> {n_carried + 1} THEN RAISE EXCEPTION 'expected {n_carried + 1} topic-to-subject rows, found %', n; END IF;

  -- Control: the trigger refuses a removal and a re-key (each in a sub-block whose effect is rolled back).
  ok := false;
  BEGIN
    DELETE FROM essentials.record_subjects WHERE key = 'taxes';
  EXCEPTION WHEN raise_exception THEN ok := true;
  END;
  IF NOT ok THEN RAISE EXCEPTION 'control: record_subjects allowed a DELETE'; END IF;
  ok := false;
  BEGIN
    UPDATE essentials.record_subjects SET key = 'taxes-renamed' WHERE key = 'taxes';
  EXCEPTION WHEN raise_exception THEN ok := true;
  END;
  IF NOT ok THEN RAISE EXCEPTION 'control: record_subjects allowed a key change'; END IF;
END $$;

COMMIT;
"""

B = """-- Migration {{SLOT_B}}_record_subjects_carry_over: copy today's tags into subject tags
--
-- WHY: design §9b keeps every tag already made. A Compass topic tag becomes the subject of the same key (the subject
--   list carries every bill topic of codebook v2 under its key); a category tag becomes that category's Other box.
--   Plan: docs/superpowers/plans/2026-11-30-record-subjects.md §2b. Needs {{SLOT_A}}.
-- WHAT: INSERT into essentials.bill_subject_tags, one row per essentials.bill_topic_tags row. method 'carried'
--   (a 'manual' row stays 'manual', so a manual suppression still blocks that tag for good); status and created_at as
--   they were; basis records where the row came from.
-- OVERWRITES: nothing. bill_topic_tags is left exactly as it is, so the old values stay where they were.
-- SIZE: bill_topic_tags held about 209k rows (31 MB) on 2026-11-30; not a big table under the root CLAUDE.md rule.
-- Re-running is safe: ON CONFLICT DO NOTHING against bill_subject_tags_bill_tag_uq.
-- Slot: {{SLOT_B}}, reserved from the allocator by the owner. Idempotent.

BEGIN;

DO $$ BEGIN
  IF '{{SLOT_B}}' LIKE '{{%' THEN RAISE EXCEPTION 'replace {{SLOT_B}} with the reserved slot before running'; END IF;
  IF to_regclass('essentials.bill_subject_tags') IS NULL THEN RAISE EXCEPTION 'apply {{SLOT_A}} first'; END IF;
END $$;

-- Pre-check: every topic tag must have a subject of the same key. A judge-only topic on a bill would be a bug upstream.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
    FROM essentials.bill_topic_tags t
    JOIN inform.compass_topics ct ON ct.id = t.topic_id
   WHERE NOT EXISTS (SELECT 1 FROM essentials.record_subjects s WHERE s.key = ct.topic_key);
  IF n <> 0 THEN RAISE EXCEPTION '% topic tags have no subject of the same key; read them before carrying over', n; END IF;
END $$;

INSERT INTO essentials.bill_subject_tags (bill_id, subject_key, category_id, method, basis, status, created_at)
SELECT t.bill_id,
       ct.topic_key,
       CASE WHEN t.topic_id IS NULL THEN t.category_id END,
       CASE WHEN t.method = 'manual' THEN 'manual' ELSE 'carried' END,
       left('{{SLOT_B}}: from bill_topic_tags (' || t.method || coalesce(', ' || t.basis, '') || ')', 400),
       t.status,
       t.created_at
  FROM essentials.bill_topic_tags t
  LEFT JOIN inform.compass_topics ct ON ct.id = t.topic_id
ON CONFLICT DO NOTHING;

-- Post-verify: no tag was left behind, and the check can see a missing one.
DO $$
DECLARE n int; total int; ok boolean;
BEGIN
  SELECT count(*) INTO n
    FROM essentials.bill_topic_tags t
    LEFT JOIN inform.compass_topics ct ON ct.id = t.topic_id
   WHERE NOT EXISTS (
           SELECT 1 FROM essentials.bill_subject_tags b
            WHERE b.bill_id = t.bill_id
              AND ((t.topic_id IS NOT NULL AND b.subject_key = ct.topic_key)
                OR (t.topic_id IS NULL AND b.category_id = t.category_id)));
  IF n <> 0 THEN RAISE EXCEPTION '% bill_topic_tags rows have no subject-tag counterpart', n; END IF;

  -- Control: remove one carried row inside a sub-block, see the same check count it, then roll the sub-block back.
  ok := false;
  BEGIN
    DELETE FROM essentials.bill_subject_tags
     WHERE id = (SELECT id FROM essentials.bill_subject_tags WHERE method = 'carried' ORDER BY id LIMIT 1);
    SELECT count(*) INTO n
      FROM essentials.bill_topic_tags t
      LEFT JOIN inform.compass_topics ct ON ct.id = t.topic_id
     WHERE NOT EXISTS (
             SELECT 1 FROM essentials.bill_subject_tags b
              WHERE b.bill_id = t.bill_id
                AND ((t.topic_id IS NOT NULL AND b.subject_key = ct.topic_key)
                  OR (t.topic_id IS NULL AND b.category_id = t.category_id)));
    IF n <> 1 THEN RAISE EXCEPTION 'control: the check counted % missing rows after removing one', n; END IF;
    RAISE EXCEPTION 'control_rollback';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'control_rollback' THEN RAISE; END IF;
    ok := true;
  END;
  IF NOT ok THEN RAISE EXCEPTION 'control did not run'; END IF;

  SELECT count(*) INTO total FROM essentials.bill_topic_tags;
  SELECT count(*) INTO n FROM essentials.bill_subject_tags WHERE method IN ('carried', 'manual');
  IF n < total THEN RAISE EXCEPTION 'carried % subject rows for % topic rows', n, total; END IF;
  RAISE NOTICE 'carried % rows from % bill_topic_tags rows', n, total;
END $$;

COMMIT;
"""

OUT.mkdir(exist_ok=True)
(OUT / "A_record_subjects.sql").write_text(A)
(OUT / "B_record_subjects_carry_over.sql").write_text(B)
print("wrote", OUT / "A_record_subjects.sql", "and", OUT / "B_record_subjects_carry_over.sql", f"({n_total} subjects)")
