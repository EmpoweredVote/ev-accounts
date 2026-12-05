/**
 * upload-one.mjs — upload ONE crop under a NAME YOU CHOOSE, as a new object, and verify the public
 * copy is byte-identical.
 *
 * 🔴 WHY A NEW NAME AND NOT AN OVERWRITE. upload.mjs sends `x-upsert: false` on purpose: our storage
 *    overwrites in place at the same URL, so an upsert silently replaces a picture somebody already
 *    reviewed. There is a second reason to keep that rule when REPLACING a published portrait: every
 *    object is stored with `Cache-Control: max-age=31536000`, so new bytes under the old name can be
 *    served from the CDN for up to a year. A replacement therefore needs a NEW object name and a
 *    migration that repoints the two places that read it.
 *
 *   Run from backend/ (reads .env from the CWD):
 *     node data/in-headshots-2026/pipeline/upload-one.mjs <id> <objectName>
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC = 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos';
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: KEY } = process.env;
if (!SUPABASE_URL || !KEY) { console.error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing — run from backend/'); process.exit(2); }

const [id, name] = process.argv.slice(2);
if (!id || !name) { console.error('usage: node upload-one.mjs <id> <objectName>'); process.exit(2); }

const cropped = JSON.parse(readFileSync(join(HERE, 'cropped.json'), 'utf8'));
const row = cropped.find((r) => r.id === id);
if (!row) { console.error(`${id} is not in cropped.json`); process.exit(2); }

const sha = (b) => createHash('sha256').update(b).digest('hex');
const body = readFileSync(join(HERE, 'out', `${id}-headshot.jpg`));
// The local file must still be the one the crop recorded, or the sheet that was approved and the
// bytes being published are two different pictures.
if (sha(body) !== row.sha256) { console.error(`LOCAL FILE CHANGED since crop: ${row.name}`); process.exit(1); }

const up = await fetch(`${SUPABASE_URL}/storage/v1/object/politician_photos/${name}`, {
  method: 'POST', body,
  headers: { Authorization: `Bearer ${KEY}`, apikey: KEY, 'Content-Type': 'image/jpeg', 'x-upsert': 'false', 'Cache-Control': 'max-age=31536000' },
});
const upText = await up.text();
if (!up.ok) { console.error(`UPLOAD FAILED ${up.status} ${upText.slice(0, 200)}`); process.exit(1); }

const got = Buffer.from(await (await fetch(`${PUBLIC}/${name}?v=${Date.now()}`)).arrayBuffer());
const publicSha = sha(got);
console.log(JSON.stringify({ id, name: row.name, object: name, url: `${PUBLIC}/${name}`,
  bytes: body.length, sha256: row.sha256, publicSha, verified: publicSha === row.sha256 }, null, 1));
if (publicSha !== row.sha256) process.exit(1);
