-- CA_0454 — Backfill: one pseudonym row + one vault link for each existing Connect member (D18).
--
-- RULE (D18): the existing Connect members KEEP THEIR NAMES EXACTLY. No rename. Each gets a row in
--   behavior.pseudonyms holding the name already in connect.connected_profiles.display_name, marked
--   'chosen', plus the vault link account -> pseudonym. name_changed_at stays NULL, so each member's first
--   change is free of the 30-day limit (D18, my call). Nothing here overwrites a value, so there is no
--   "old value" to record; the names written are copied unchanged.
--
-- 🔴 TO FILL BEFORE APPLY — HEADER RECORD OF VALUES (backend/migrations/CLAUDE.md): the session that wrote this
--   file may not read production (Phase 5 brief) and the names are free text a member typed, possibly a real
--   name (D18), so they are NOT written into git here. Before applying, the owner reads the rows once and
--   records them in the PR description or a private note:
--       SELECT user_id, display_name FROM connect.connected_profiles WHERE display_name IS NOT NULL;
--   Set v_expected below to the number read. The brief says 12; a dry run on 2026-12-02 counted 13 members with a
--   name. The file is left at 12 ON PURPOSE so it refuses to apply until the owner has looked: the gate failed
--   with "expected 12 ... found 13", and with 13 the rest of the file ran clean in a rolled-back rehearsal.
--
-- The gate REFUSES (writes nothing) if: the row count differs from v_expected; any name is blank or has
--   surrounding spaces (it would not survive the pseudonyms CHECK, and "unchanged" could not be true); two names
--   differ only by letter case (the unique index would force a decision first, D18).
-- Idempotent: members already linked are skipped. Post-verify: every Connect member with a name has a link,
--   and the pseudonym name equals the profile name for all of them.
-- Depends on CA_0449, CA_0450.
BEGIN;

DO $$
DECLARE
  v_expected constant int := 12;   -- 🔴 confirm against the read above before applying
  v_n        int;
  r          record;
  v_ps       uuid;
BEGIN
  SELECT count(*) INTO v_n FROM connect.connected_profiles WHERE display_name IS NOT NULL;
  IF v_n <> v_expected THEN
    RAISE EXCEPTION 'expected % members with a name, found % — stop and re-read', v_expected, v_n;
  END IF;
  IF EXISTS (SELECT 1 FROM connect.connected_profiles
              WHERE display_name IS NOT NULL AND (btrim(display_name) = '' OR display_name <> btrim(display_name))) THEN
    RAISE EXCEPTION 'a member name is blank or has surrounding spaces — decide before writing';
  END IF;
  IF EXISTS (SELECT 1 FROM connect.connected_profiles WHERE display_name IS NOT NULL
              GROUP BY lower(display_name) HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'two member names differ only by letter case — decide before writing (D18)';
  END IF;

  FOR r IN SELECT user_id, display_name FROM connect.connected_profiles
            WHERE display_name IS NOT NULL
              AND id_vault.pseudonym_for_account(user_id) IS NULL
            ORDER BY created_at, user_id LOOP
    INSERT INTO behavior.pseudonyms (display_name, name_source)
    VALUES (r.display_name, 'chosen') RETURNING pseudonym_id INTO v_ps;
    PERFORM id_vault.link_pseudonym(r.user_id, v_ps);
  END LOOP;

  SELECT count(*) INTO v_n
    FROM connect.connected_profiles cp
    JOIN id_vault.pseudonym_links l ON l.account_id = cp.user_id
    JOIN behavior.pseudonyms p ON p.pseudonym_id = l.pseudonym_id
   WHERE cp.display_name IS NOT NULL AND p.display_name = cp.display_name AND p.name_source = 'chosen';
  IF v_n <> v_expected THEN
    RAISE EXCEPTION 'post-verify: % rows with link and unchanged name, expected %', v_n, v_expected;
  END IF;
  RAISE NOTICE 'backfilled: % members, % links, names unchanged', v_n, v_n;
END $$;

COMMIT;
