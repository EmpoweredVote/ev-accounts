/**
 * upload.mjs — upload out/<id>-headshot.jpg for every row of cropped.json to politician_photos, as NEW objects
 * only (x-upsert false: our storage overwrites in place at the same URL, so an upsert could silently replace a
 * picture somebody already reviewed). Then re-download each PUBLIC copy and require it byte-identical.
 * Writes uploaded.json. Run from backend/ (reads .env from the CWD).
 *   node data/seed-in-legislature-2026/headshots-2027/upload.mjs [--ids id,id]
 */
import 'dotenv/config';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC = 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos';
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: KEY } = process.env;
if (!SUPABASE_URL || !KEY) { console.error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing — run from backend/'); process.exit(2); }
const only = process.argv.includes('--ids') ? process.argv[process.argv.indexOf('--ids') + 1].split(',') : null;
const cropped = JSON.parse(readFileSync(join(HERE, 'cropped.json'), 'utf8')).map((r) => ({ ...r, id: r.politician_id })).filter((r) => !only || only.includes(r.id));
const prior = existsSync(join(HERE, 'uploaded.json')) ? JSON.parse(readFileSync(join(HERE, 'uploaded.json'), 'utf8')) : [];
const done = Object.fromEntries(prior.map((r) => [r.id, r]));
const sha = (b) => createHash('sha256').update(b).digest('hex');

for (const r of cropped) {
  if (done[r.id]?.verified && done[r.id].sha256 === r.sha256) continue;
  const body = readFileSync(join(HERE, 'out', `${r.id}-headshot.jpg`));
  if (sha(body) !== r.sha256) { console.log('LOCAL FILE CHANGED since crop', r.name); continue; }
  const name = `${r.id}-headshot.jpg`;
  const up = await fetch(`${SUPABASE_URL}/storage/v1/object/politician_photos/${name}`, {
    method: 'POST', body,
    headers: { Authorization: `Bearer ${KEY}`, apikey: KEY, 'Content-Type': 'image/jpeg', 'x-upsert': 'false', 'Cache-Control': 'max-age=31536000' },
  });
  const upText = await up.text();
  if (!up.ok && !/already exists|Duplicate/i.test(upText)) { console.log('UPLOAD FAILED', r.name, up.status, upText.slice(0, 160)); continue; }
  const got = Buffer.from(await (await fetch(`${PUBLIC}/${name}?v=${Date.now()}`)).arrayBuffer());
  const verified = sha(got) === r.sha256;
  if (!up.ok) console.log(verified ? 'EXISTED, identical' : '🔴 EXISTED WITH DIFFERENT BYTES — not wired', r.name);
  done[r.id] = { ...r, url: `${PUBLIC}/${name}`, verified, publicSha: sha(got) };
}
writeFileSync(join(HERE, 'uploaded.json'), JSON.stringify(Object.values(done), null, 1));
const v = Object.values(done);
console.log(`uploaded+verified ${v.filter((r) => r.verified).length} of ${v.length}`);
