-- CA_0463 — On the Record links clear instead of blocking an account deletion (D40, option A).
--
-- WHAT: six foreign keys from listening.* to auth.users change from ON DELETE NO ACTION to ON DELETE SET NULL.
--   listening.debate_speakers.user_id
--   listening.debates.created_by
--   listening.speaker_performance.user_id
--   listening.topic_proposals.proposed_by
--   listening.transcript_entries.edited_by
--   listening.votes.voter_id
--   Constraint names and definitions are read from pg_constraint at run time (the listening schema is created by
--   the Empowered-Listening app, not by this repo), dropped, and re-added with only the delete rule changed (a definition that is deferrable, NOT VALID or already
--   carries an ON DELETE clause makes the migration stop with an error instead).
--
-- WHY: with NO ACTION, any account that owns one of these rows cannot be deleted. Chris decided to keep the
--   activity and clear the link. Measured on production 2026-12-04: 6 people linked, 5 of them staff; the vote,
--   proposal and speaker-score tables are empty.
--
-- OLD RULE (recorded here because this changes existing behaviour): NO ACTION for all six
--   (pg_constraint.confdeltype = 'a').
--
-- NOT NULL DROPPED: none. Measured 2026-12-04: all six columns were already nullable. The change still drops
--   NOT NULL on any that is not, so the migration is safe if that has changed since.
--
-- NOT CHANGED: staff-owned inform.*, admin_audit_log and role_audit_log links stay as they are (staff cannot
--   self-delete). CA_0462's id_vault.account_delete_blockers names them, so a deletion they would stop is refused
--   before anything is erased.
--
-- CONSEQUENCE FOR READERS: after a deletion, debate_speakers.user_id and debates.created_by can be NULL. Readers in
--   Empowered-Listening must handle NULL (for example show "Deleted member", or the politician link).
--
-- 🔴 DEPLOY ORDER: Apply CA_0462 and CA_0463 BEFORE the code that calls them merges (feat/account-delete-erasure).
--   Both are safe with today's code.
--
-- APPLIED to prod 2026-12-04 with apply-migration-file.mjs (dry run OK first; post-verify passed; read-only checks after: grants, availability, 13 blocking keys left).

-- CHANGE: read each constraint from the catalog (names are not assumed), drop it, re-add it with ON DELETE SET NULL.
DO $$
DECLARE
  r record;
  def text;
BEGIN
  FOR r IN
    SELECT c.oid, c.conname, c.conrelid::regclass AS tbl, a.attname, a.attnotnull, c.confdeltype
      FROM pg_constraint c
      JOIN pg_class cl ON cl.oid = c.conrelid
      JOIN pg_namespace ns ON ns.oid = cl.relnamespace AND ns.nspname = 'listening'
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
     WHERE c.contype = 'f'
       AND c.confrelid = 'auth.users'::regclass
       AND array_length(c.conkey, 1) = 1
       AND (cl.relname, a.attname) IN (
             ('debate_speakers','user_id'), ('debates','created_by'), ('speaker_performance','user_id'),
             ('topic_proposals','proposed_by'), ('transcript_entries','edited_by'), ('votes','voter_id'))
  LOOP
    IF r.confdeltype = 'n' THEN CONTINUE; END IF;  -- idempotent: already SET NULL
    -- Reuse the constraint's own definition (columns, referenced column, match type) and append the new rule.
    -- pg_get_constraintdef omits NO ACTION, so an existing ON DELETE clause here means something unexpected.
    -- A definition ending in DEFERRABLE / INITIALLY / NOT VALID would make the append a syntax error: refuse it.
    def := pg_get_constraintdef(r.oid);
    IF def ~* '(ON DELETE|DEFERRABLE|INITIALLY|NOT VALID)' THEN
      RAISE EXCEPTION 'CA_0463: % on % has an unexpected definition (%); cannot append ON DELETE SET NULL safely',
        r.conname, r.tbl, def;
    END IF;
    def := def || ' ON DELETE SET NULL';
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s', r.tbl, r.conname, def);
    IF r.attnotnull THEN
      EXECUTE format('ALTER TABLE %s ALTER COLUMN %I DROP NOT NULL', r.tbl, r.attname);
      RAISE NOTICE 'CA_0463: dropped NOT NULL on %.%', r.tbl, r.attname;
    END IF;
  END LOOP;
END $$;

DO $$
DECLARE
  n_checked int := 0;
  r record;
BEGIN
  FOR r IN
    SELECT c.conname, c.confdeltype, a.attname, a.attnotnull, cl.relname
      FROM pg_constraint c
      JOIN pg_class cl ON cl.oid = c.conrelid
      JOIN pg_namespace ns ON ns.oid = cl.relnamespace AND ns.nspname = 'listening'
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
     WHERE c.contype = 'f'
       AND c.confrelid = 'auth.users'::regclass
       AND array_length(c.conkey, 1) = 1
       AND (cl.relname, a.attname) IN (
             ('debate_speakers','user_id'), ('debates','created_by'), ('speaker_performance','user_id'),
             ('topic_proposals','proposed_by'), ('transcript_entries','edited_by'), ('votes','voter_id'))
  LOOP
    n_checked := n_checked + 1;
    IF r.confdeltype <> 'n' THEN
      RAISE EXCEPTION 'CA_0463: %.% FK % has rule % (want n = SET NULL)', r.relname, r.attname, r.conname, r.confdeltype;
    END IF;
    IF r.attnotnull THEN
      RAISE EXCEPTION 'CA_0463: %.% is still NOT NULL', r.relname, r.attname;
    END IF;
  END LOOP;
  IF n_checked <> 6 THEN
    RAISE EXCEPTION 'CA_0463: checked % FKs, expected exactly 6', n_checked;
  END IF;
  RAISE NOTICE 'CA_0463 post-verify OK: 6 listening FKs are SET NULL and nullable';
END $$;
