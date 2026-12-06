#!/usr/bin/env node
/**
 * Does Supabase accept the sign-up redesign's placeholder email (<uuid>@signup-placeholder.invalid)?
 * Phase 5 never tested this. With SIGNUP_REDESIGN on, a refusal makes every new sign-up fail.
 *
 * ⚠ NEVER run this against production. It creates one auth user and deletes it again. It reads ONLY the
 *   STAGING_* variables (not SUPABASE_URL), and refuses if the URL equals SUPABASE_URL from backend/.env.
 *
 *   STAGING_SUPABASE_URL=https://<staging-ref>.supabase.co STAGING_SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/check-placeholder-email.mjs
 *
 * Exit 0 = accepted, read back unchanged, and deleted. Exit 1 = refused (prints Supabase's error code) or the
 * clean-up failed (prints the user id to delete by hand).
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const url = process.env.STAGING_SUPABASE_URL;
const key = process.env.STAGING_SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error('Set STAGING_SUPABASE_URL and STAGING_SUPABASE_SERVICE_ROLE_KEY (staging only).'); process.exit(2); }
if (process.env.SUPABASE_URL && url.replace(/\/+$/, '') === process.env.SUPABASE_URL.replace(/\/+$/, '')) {
  console.error('REFUSED: STAGING_SUPABASE_URL is the same project as SUPABASE_URL (production). Use a different project.');
  process.exit(2);
}

const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
const placeholder = `${randomUUID()}@signup-placeholder.invalid`;

const { data, error } = await supabase.auth.admin.createUser({ email: placeholder, email_confirm: true });
if (error || !data?.user) {
  console.error(`REFUSED by Supabase: code=${error?.code} status=${error?.status} message=${error?.message}`);
  process.exit(1);
}
const id = data.user.id;
let ok = data.user.email === placeholder && Boolean(data.user.email_confirmed_at);
console.log(`createUser accepted. email read back unchanged: ${data.user.email === placeholder}. confirmed: ${Boolean(data.user.email_confirmed_at)}`);
const del = await supabase.auth.admin.deleteUser(id);
if (del.error) { console.error(`clean-up FAILED, delete user ${id} by hand: ${del.error.message}`); process.exit(1); }
console.log('deleted again.');
process.exit(ok ? 0 : 1);
