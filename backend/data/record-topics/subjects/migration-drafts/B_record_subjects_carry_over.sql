-- Migration {{SLOT_B}}_record_subjects_carry_over: copy today's tags into subject tags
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
