/**
 * upload.mjs — upload out/<key>.jpg for every row of sources.json as politician_photos/<politician id>-headshot.jpg.
 * NEW objects only (x-upsert false), then download each PUBLIC copy and require it byte-identical.
 * Run with: node --env-file=<backend/.env> upload.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC = 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos';
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: KEY } = process.env;
if (!SUPABASE_URL || !KEY) { console.error('storage settings missing'); process.exit(2); }
const sha = (b) => createHash('sha256').update(b).digest('hex');
const out = [];
for (const r of JSON.parse(readFileSync(join(HERE, 'sources.json'), 'utf8'))) {
  const body = readFileSync(join(HERE, 'out', `${r.key}.jpg`)), name = `${r.id}-headshot.jpg`;
  if (sha(body) !== r.sha256) { console.log('LOCAL FILE CHANGED', r.name); continue; }
  const up = await fetch(`${SUPABASE_URL}/storage/v1/object/politician_photos/${name}`, {
    method: 'POST', body,
    headers: { Authorization: `Bearer ${KEY}`, apikey: KEY, 'Content-Type': 'image/jpeg', 'x-upsert': 'false', 'Cache-Control': 'max-age=31536000' },
  });
  const text = await up.text();
  if (!up.ok && !/already exists|Duplicate/i.test(text)) { console.log('UPLOAD FAILED', r.name, up.status, text.slice(0, 160)); continue; }
  const got = Buffer.from(await (await fetch(`${PUBLIC}/${name}?v=${Date.now()}`)).arrayBuffer());
  const verified = sha(got) === r.sha256;
  if (!up.ok || !verified) console.log(up.ok ? 'PUBLIC COPY DIFFERS' : verified ? 'EXISTED, identical' : 'EXISTED, DIFFERENT BYTES', r.name);
  out.push({ id: r.id, name: r.name, url: `${PUBLIC}/${name}`, sha256: r.sha256, verified });
}
writeFileSync(join(HERE, 'uploaded.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`uploaded and verified ${out.filter((r) => r.verified).length} of 24`);
if (out.filter((r) => r.verified).length !== 24) process.exit(1);
