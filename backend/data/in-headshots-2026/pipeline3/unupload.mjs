// Delete from PUBLIC storage every object whose person is no longer accepted, and drop them from
// uploaded.json.
//
// 🔴 UPLOADING ALREADY PUBLISHED THEM. politician_photos is a public bucket, so the 11 Greenwood
//    and Jasper portraits are reachable by URL right now even though no database row points at
//    them. Hosting a public copy IS the use those cities prohibit; leaving the files there while
//    declining to write the rows would be a half measure that keeps the thing we objected to.
// 🔴 THE DELETE IS VERIFIED, NOT ASSUMED. A 200 from the storage API is not evidence the object is
//    gone — re-fetch the public URL and require it to stop serving the bytes.
import 'dotenv/config';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const P = fileURLToPath(new URL('./', import.meta.url));
const PUBLIC = 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos';
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: KEY } = process.env;
if (!SUPABASE_URL || !KEY) { console.error('run from backend/ — SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing'); process.exit(2); }

const keep = new Set(JSON.parse(fs.readFileSync(P + 'cropped.json', 'utf8')).map(r => r.id));
const up = JSON.parse(fs.readFileSync(P + 'uploaded.json', 'utf8'));
const go = up.filter(r => !keep.has(r.id));
console.log(`uploaded.json holds ${up.length}; ${keep.size} are still accepted; deleting ${go.length}`);

let gone = 0;
for (const r of go) {
  const name = `${r.id}-headshot.jpg`;
  const d = await fetch(`${SUPABASE_URL}/storage/v1/object/politician_photos/${name}`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${KEY}`, apikey: KEY } });
  const body = await d.text();
  const probe = await fetch(`${PUBLIC}/${name}?v=${Date.now()}`);
  const stillThere = probe.ok && Number(probe.headers.get('content-length') || 0) > 1000;
  if (stillThere) console.log(`🔴 STILL PUBLIC ${r.county} ${r.name} — delete said ${d.status} ${body.slice(0, 80)}`);
  else { gone++; console.log(`   gone  ${r.county.padEnd(11)} ${r.name.padEnd(20)} (delete ${d.status}, public URL now ${probe.status})`); }
}
fs.writeFileSync(P + 'uploaded.json', JSON.stringify(up.filter(r => keep.has(r.id)), null, 1));
console.log(`\n${gone} of ${go.length} verified gone from public storage; uploaded.json now holds ${up.filter(r => keep.has(r.id)).length}`);
if (gone !== go.length) process.exit(1);
