// Positive controls for CC_0597 (the Juergen Voss recrop). Each tamper changes ONE thing, is
// asserted PRESENT in the file before the run, and must make the migration fail ON ITS OWN GATE.
//
// 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS. Every
//    tamper below asserts its target string is in the file first, and refuses to run if it is not.
// 🔴 A TAMPER THAT TRIPS AN EARLIER GATE ALSO PROVES NOTHING. The runner prints which CC_0597 gate
//    each one actually reached and fails the control unless that is the gate under test.
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);

const SRC = 'C:/EV-Accounts/backend/migrations/CC_0597_voss_warsaw_recrop.sql';
const TMP = 'C:/EV-Accounts/backend/migrations/_tamper_CC_0597.sql';
const base = readFileSync(SRC, 'utf8');

const OLD = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3-headshot.jpg';
const NEW = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3-headshot-v2.jpg';
const PID = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3';
// A real, active politician who is NOT Juergen Voss, so P1's name arm is what refuses.
const OTHER = 'ecd904d7-229b-47e5-907e-862f9925c038'; // Bob Downing, Lafayette (CC_0596)

const TAMPERS = [
  { gate: 'P1 name', why: 'point the whole file at another real politician',
    find: `'${PID}'`, apply: s => s.split(`'${PID}'`).join(`'${OTHER}'`) },

  { gate: 'P1 custom-url', why: 'claim the row holds an old URL it does not hold',
    find: `IF v_custom IS DISTINCT FROM 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/${OLD}'`,
    apply: s => s.replace(
      `IF v_custom IS DISTINCT FROM 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/${OLD}'`,
      `IF v_custom IS DISTINCT FROM 'https://example.invalid/not-the-published-file.jpg'`) },

  { gate: 'P1 origin', why: 'claim a different source page',
    find: `IF v_origin IS DISTINCT FROM 'https://www.warsaw.in.gov/Directory.aspx'`,
    apply: s => s.replace(`IF v_origin IS DISTINCT FROM 'https://www.warsaw.in.gov/Directory.aspx'`,
                          `IF v_origin IS DISTINCT FROM 'https://www.warsaw.in.gov/NotTheDirectory.aspx'`) },

  { gate: 'P2', why: 'claim the published row carries a licence it does not carry',
    find: `IF v_lic <> 'unknown' THEN RAISE EXCEPTION 'CC_0597 P2`,
    apply: s => s.replace(`IF v_lic <> 'unknown' THEN RAISE EXCEPTION 'CC_0597 P2`,
                          `IF v_lic <> 'public_domain' THEN RAISE EXCEPTION 'CC_0597 P2`) },

  { gate: 'P3', why: 'empty the bystander pin, which would let V3 pass vacuously',
    find: `WHERE photo_custom_url IS NOT NULL`,
    apply: s => s.replace(`WHERE photo_custom_url IS NOT NULL`, `WHERE photo_custom_url IS NOT NULL AND false`) },

  { gate: 'V1', why: 'drop the scalar UPDATE — the profile and address search would keep the old face',
    find: `UPDATE essentials.politicians\n   SET photo_custom_url`,
    apply: s => s.replace(/UPDATE essentials\.politicians\n   SET photo_custom_url[\s\S]*?WHERE id = 'ad06d2f7-62c0-43b6-8830-fc211c6375e3';/,
                          `-- tampered: scalar UPDATE removed`) },

  { gate: 'V2', why: 'drop the image-row UPDATE — the grid reads images[] and would keep the old face',
    find: `UPDATE essentials.politician_images\n   SET url`,
    apply: s => s.replace(/UPDATE essentials\.politician_images\n   SET url[\s\S]*?AND type = 'default';/,
                          `-- tampered: image row UPDATE removed`) },

  { gate: 'V2', why: 'add a SECOND image row instead of moving the one that exists', label: 'V2 count',
    find: `-- V1-V4: both readers moved`,
    apply: s => s.replace(`-- V1-V4: both readers moved`,
      `INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)\n` +
      `VALUES ('${PID}', 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/${NEW}', 'gallery', 'unknown');\n\n` +
      `-- V1-V4: both readers moved`) },

  { gate: 'V3', why: 'move a bystander photo inside the transaction',
    find: `-- V1-V4: both readers moved`,
    apply: s => s.replace(`-- V1-V4: both readers moved`,
      `UPDATE essentials.politicians SET photo_custom_url = photo_custom_url || '?tampered'\n` +
      ` WHERE id = '${OTHER}';\n\n-- V1-V4: both readers moved`) },
];

let pass = 0;
for (const t of TAMPERS) {
  const label = t.label ?? t.gate;
  if (!base.includes(t.find.replace(/\\n/g, '\n'))) {
    console.log(`🔴 ${label}: TAMPER TARGET NOT FOUND — this control proves nothing until it is re-aimed`);
    continue;
  }
  const sql = t.apply(base);
  if (sql === base) { console.log(`🔴 ${label}: TAMPER DID NOT APPLY`); continue; }
  writeFileSync(TMP, sql);

  let out = '';
  try {
    const r = await run(process.execPath, ['scripts/dry-run-migration.mjs', 'migrations/_tamper_CC_0597.sql'],
      { cwd: 'C:/EV-Accounts/backend', encoding: 'utf8', timeout: 180000 });
    out = r.stdout + r.stderr;
  } catch (e) { out = (e.stdout ?? '') + (e.stderr ?? '') + String(e.message); }

  const fired = [...out.matchAll(/CC_0597 (P\d|V\d)/g)].map(m => m[1]);
  const want = t.gate.split(' ')[0];
  const failed = /DRY RUN OK/.test(out) === false;
  const onlyMine = fired.length > 0 && fired.every(g => g === want);
  const ok = failed && onlyMine;
  if (ok) pass++;
  console.log(`${ok ? '✅' : '🔴'} ${label.padEnd(14)} ${t.why}`);
  console.log(`   failed: ${failed}   gate(s) reached: ${fired.length ? [...new Set(fired)].join(', ') : '(none — it passed, or it broke before any gate)'}   want: ${want}`);
}
try { unlinkSync(TMP); } catch {}
console.log(`\n${pass} of ${TAMPERS.length} controls fired on their own gate.`);
process.exit(pass === TAMPERS.length ? 0 : 1);
