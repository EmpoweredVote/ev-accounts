// Positive controls for CC_0596. Each tamper changes ONE thing, is asserted PRESENT in the file
// before the run, and must make the migration fail ON ITS OWN GATE, named.
//
// 🔴 THE TRAP THIS FILE WAS BUILT AROUND (paid for by CC_0595): P1's digest is computed INSIDE the
//    transaction from the same VALUES the later gates read. Break a URL to test P4 and the digest
//    moves too, so the file stops at P1 and P4 is never reached — a gate no control reaches is
//    untested, and the run still looks like a pass. Any tamper that touches pid/url/page therefore
//    recomputes the pin to match, so the file runs PAST P1 and the gate under test is the one that
//    fires.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
const run = promisify(execFile);

const SRC = 'C:/EV-Accounts/backend/migrations/CC_0596_in_city_headshots_batch2.sql';
const TMP = 'C:/EV-Accounts/backend/migrations/_tamper_CC_0596.sql';
const base = readFileSync(SRC, 'utf8');

const rowRe = /^\s*\('([0-9a-f-]{36})','([^']*)','([^']*)','([^']*)','([^']*)'\),?$/gm;
function rows(sql) {
  const out = []; let m; rowRe.lastIndex = 0;
  while ((m = rowRe.exec(sql))) out.push({ pid: m[1], name: m[2], city: m[3], page: m[4], src: m[5], line: m[0] });
  return out;
}
const urlOf = pid => `https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/${pid}-headshot.jpg`;
// The pin, exactly as the migration computes it: md5 over pid|url|page ordered by city, name.
function digestWith(rs, mkUrl) {
  const t = [...rs].sort((a, b) => (a.city + String.fromCharCode(0) + a.name).localeCompare(b.city + String.fromCharCode(0) + b.name, 'en'))
    .map(r => r.pid + '|' + mkUrl(r.pid) + '|' + r.page).join(String.fromCharCode(10));
  return createHash('md5').update(t).digest('hex');
}
function digest(rs) {
  const s = [...rs].sort((a, b) => (a.city + '\u0000' + a.name).localeCompare(b.city + '\u0000' + b.name, 'en'))
    .map(r => `${r.pid}|${urlOf(r.pid)}|${r.page}`).join('\n');
  return createHash('md5').update(s).digest('hex');
}
const BASE_DIGEST = (base.match(/'([0-9a-f]{32})'/) || [])[1];
if (digest(rows(base)) !== BASE_DIGEST) {
  console.log(`⚠ this script cannot reproduce the file's own pin (${digest(rows(base))} vs ${BASE_DIGEST}) — repinning tampers is NOT trustworthy; stopping`);
  process.exit(2);
}
console.log(`pin reproduced: ${BASE_DIGEST}\n`);

const repin = sql => sql.split(BASE_DIGEST).join(digest(rows(sql)));

const TAMPERS = [
  { gate: 'P1 count', expect: 'P1: expected 18 rows',
    make: sql => { const r = rows(sql)[0]; return sql.replace(r.line + '\n', ''); }, repin: false,
    note: 'drop one row; the digest moves too, so P1 is the gate either way — count is checked first' },

  { gate: 'P1 digest', expect: 'P1: selection digest is',
    make: sql => sql.split(BASE_DIGEST).join('0'.repeat(32)), repin: false,
    note: 'change only the pin the file was reviewed as' },

  { gate: 'P2 identity', expect: 'P2: missing, inactive or renamed',
    make: sql => sql.replace("'Bob Downing'", "'Robert Downing'"), repin: true,
    note: 'rename one person; the face was approved against the name we hold' },

  { gate: 'P3 no overwrite', expect: 'P3: already carries a photo',
    make: sql => sql.replace('-- ─── Preconditions ───',
      "UPDATE essentials.politicians SET photo_custom_url = 'https://example.invalid/already-there.jpg' WHERE id = '" + rows(base)[0].pid + "';\n-- ─── Preconditions ───"),
    repin: false, note: 'give one person a photo first, inside the transaction' },

  // 🔴 RE-AIMED. Swapping a row's pid for another's breaks the name/pid pair, so P2 fires and P4 is
  //    never reached. The url is DERIVED from the pid inside the migration, so the only way to point
  //    a file at the wrong person WITHOUT disturbing the name is to break the derivation itself.
  { gate: 'P4 own id', expect: "P4: file does not carry this person's own id",
    make: sql => sql.replace("|| v.pid ||", "|| '" + '00000000-0000-0000-0000-000000000009' + "' ||"),
    pin: rs => digestWith(rs, () => 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/00000000-0000-0000-0000-000000000009-headshot.jpg'),
    note: 'every file name points at one id that is nobody in this file — the identity swap a count cannot see' },

  // 🔴 RE-AIMED for the same reason: P5 needs a pid that is a REAL, active, correctly-named person
  //    who simply does not hold an Indiana city seat, or P2 fires first and P5 is never reached.
  { gate: 'P5 scope', expect: 'P5: not an Indiana city officeholder today',
    make: sql => { const r = rows(sql)[0]; return sql.replace("'" + r.pid + "','" + r.name + "'", "'0008ee05-85e8-4519-9441-16740d242b56','G. Seville Hatch'"); },
    repin: true, note: 'a real, active, faceless politician who holds no Indiana city seat — faceless too, or P3 fires first' },
  { gate: 'V1 licence arm', expect: 'V1: image row wrong',
    make: sql => sql.replace("'default', 'unknown' FROM cc_0596_in", "'default', 'public_domain' FROM cc_0596_in"),
    repin: false, note: "claim public domain on a city's photograph" },

  { gate: 'V1 type arm', expect: 'V1: image row wrong',
    make: sql => sql.replace("'default', 'unknown' FROM cc_0596_in", "'gallery', 'unknown' FROM cc_0596_in"),
    repin: false, note: 'the grid reads the default row; a gallery row renders nothing' },

  { gate: 'V2 both columns', expect: 'V2',
    make: sql => sql.replace('   SET photo_custom_url = t.url,\n       photo_origin_url = t.page',
                             '   SET photo_origin_url = t.page'),
    repin: false, note: 'write the origin only — the exact shape that renders a correct API and a blank face' },

  { gate: 'V4 bystanders', expect: 'V4',
    make: sql => sql.replace('-- ─── Post-verify ───',
      "UPDATE essentials.politicians SET photo_custom_url = 'https://example.invalid/bystander.jpg'\n WHERE id = (SELECT id FROM cc_0596_others WHERE photo_custom_url IS NULL LIMIT 1);\n-- ─── Post-verify ───"),
    repin: false, note: 'move one Indiana officeholder this file never names' },
];

let pass = 0, fail = 0;
for (const t of TAMPERS) {
  let sql = t.make(base);
  if (sql === base) { console.log(`🔴 ${t.gate}: THE TAMPER DID NOT APPLY — it proves nothing and looks like a pass`); fail++; continue; }
  if (t.pin) sql = sql.split(BASE_DIGEST).join(t.pin(rows(sql)));
  else if (t.repin) sql = repin(sql);
  writeFileSync(TMP, sql);
  let out = '';
  try { const r = await run(process.execPath, ['scripts/dry-run-migration.mjs', 'migrations/_tamper_CC_0596.sql'], { cwd: 'C:/EV-Accounts/backend', encoding: 'utf8', timeout: 180000 }); out = r.stdout + r.stderr; }
  catch (e) { out = (e.stdout ?? '') + (e.stderr ?? ''); }
  const hit = out.includes(t.expect);
  // 🔴 Fired on the RIGHT gate, not merely fired: name every CC_0596 gate the output mentions.
  const fired = [...out.matchAll(/CC_0596 (P\d|V\d)[: ]/g)].map(m => m[1]);
  const want = t.gate.split(' ')[0];
  const onlyMine = fired.length && fired.every(g => g === want);
  console.log(`${hit && onlyMine ? '✔' : '🔴'} ${t.gate.padEnd(18)} fired on [${[...new Set(fired)].join(',') || 'NOTHING'}]  — ${t.note}`);
  if (!hit) console.log(`     expected text not found: ${t.expect}\n     tail: ${out.trim().split('\n').slice(-2).join(' | ').slice(0, 200)}`);
  if (hit && onlyMine) pass++; else fail++;
}
try { (await import('node:fs')).unlinkSync(TMP); } catch {}
console.log(`\n${pass} of ${TAMPERS.length} tampers fired on their own gate; ${fail} did not.`);
process.exit(fail ? 1 : 0);
