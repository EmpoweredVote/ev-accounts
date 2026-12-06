-- CA_0538: web meeting review (phase 1) — review tables, meeting_reviewer role, private bucket.
-- Adds meetings.speaker_reviews and meetings.pending_merges (server-only: RLS on, no policies,
-- anon/authenticated revoked), the public.roles row 'meeting_reviewer' (same tier as
-- staging_reviewer = 'connected'), and the private storage bucket 'meeting-review'.
-- Overwrites nothing. Idempotent.
BEGIN;

CREATE TABLE IF NOT EXISTS meetings.speaker_reviews (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id          uuid NOT NULL REFERENCES meetings.meetings(id) ON DELETE CASCADE,
  label               text NOT NULL,
  status              text NOT NULL DEFAULT 'unreviewed'
                      CHECK (status IN ('unreviewed','proposed','approved')),
  speaker_status      text CHECK (speaker_status IN ('unidentified','non_speaker')),
  display_name        text,
  politician_id       uuid,
  politician_slug     text,
  local_slug          text,
  learn_voice         boolean NOT NULL DEFAULT true,
  accepted_suggestion boolean NOT NULL DEFAULT false,
  proposed_by         text,
  proposed_at         timestamptz,
  approved_by         text,
  approved_at         timestamptz,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, label)
);

CREATE TABLE IF NOT EXISTS meetings.pending_merges (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id   uuid NOT NULL REFERENCES meetings.meetings(id) ON DELETE CASCADE,
  source_label text NOT NULL,
  target_label text NOT NULL,
  similarity   double precision,
  verdict      text NOT NULL,
  proposed_by  text NOT NULL,
  proposed_at  timestamptz NOT NULL DEFAULT now(),
  applied_at   timestamptz,
  CHECK (source_label <> target_label)
);

ALTER TABLE meetings.speaker_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE meetings.pending_merges  ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON meetings.speaker_reviews FROM anon, authenticated;
REVOKE ALL ON meetings.pending_merges  FROM anon, authenticated;

INSERT INTO public.roles (name, slug, required_tier)
SELECT 'Meeting Reviewer', 'meeting_reviewer', required_tier
FROM public.roles WHERE slug = 'staging_reviewer'
  AND NOT EXISTS (SELECT 1 FROM public.roles WHERE slug = 'meeting_reviewer');

INSERT INTO storage.buckets (id, name, public)
VALUES ('meeting-review', 'meeting-review', false)
ON CONFLICT DO NOTHING;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
   WHERE s.nspname = 'meetings' AND c.relname IN ('speaker_reviews','pending_merges')
     AND c.relkind = 'r' AND c.relrowsecurity;
  IF n <> 2 THEN
    RAISE EXCEPTION 'CA_0538: expected 2 review tables with RLS on, found %', n;
  END IF;
  IF (SELECT count(*) FROM public.roles WHERE slug = 'meeting_reviewer') <> 1 THEN
    RAISE EXCEPTION 'CA_0538: meeting_reviewer role missing';
  END IF;
  IF (SELECT count(*) FROM storage.buckets WHERE id = 'meeting-review' AND public = false) <> 1 THEN
    RAISE EXCEPTION 'CA_0538: meeting-review bucket missing or public';
  END IF;
END $$;

COMMIT;
