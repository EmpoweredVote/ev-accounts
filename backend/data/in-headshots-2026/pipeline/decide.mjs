/**
 * decide.mjs — record review decisions by contact-sheet tile number (sheet-index.json maps number -> person).
 *   node decide.mjs ok   1-12,14,22
 *   node decide.mjs no   13,17,20 "placeholder silhouette"
 *   node decide.mjs crop 23 zoom=2.6 ax=0.5 ay=0.35 [maxUp=3]
 * Tile numbers run across all sheets (sheet 2 starts at 25).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const idx = JSON.parse(readFileSync(join(HERE, 'sheet-index.json'), 'utf8'));
const dec = JSON.parse(readFileSync(join(HERE, 'decisions.json'), 'utf8'));
const [verb, spec, ...rest] = process.argv.slice(2);
const nums = spec.split(',').flatMap((p) => { const [a, b] = p.split('-').map(Number); return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a]; });
for (const n of nums) {
  const t = idx.find((x) => x.n === n); if (!t) { console.log('no tile', n); continue; }
  if (verb === 'ok') dec[t.id] = { ok: true, name: t.name };
  else if (verb === 'no') dec[t.id] = { ok: false, why: rest.join(' ') || 'rejected', name: t.name };
  else if (verb === 'crop') { const o = { ok: true, name: t.name }; for (const kv of rest) { const [k, v] = kv.split('='); o[k] = Number(v); } dec[t.id] = o; }
  console.log(verb, n, t.name, t.county);
}
writeFileSync(join(HERE, 'decisions.json'), JSON.stringify(dec, null, 1));
