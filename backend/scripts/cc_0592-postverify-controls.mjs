#!/usr/bin/env node
/**
 * CC_0592 — positive controls for the migration's own post-verify gate.
 *
 * 🔴 A UNIFORM ANSWER IS A BROKEN DETECTOR UNTIL A POSITIVE CONTROL PASSES, AND THE CONTROL MUST BE
 * WATCHED FAILING FIRST. Each control below breaks ONE thing in the migration's WRITES — never in
 * the assertion, which would only prove the assertion can read — and requires the post-verify to
 * name the right row.
 *
 * 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS. Every
 * control asserts its anchor matched exactly `count` times and that the file actually changed.
 *
 * ⚠ RUN THIS BEFORE APPLYING. Once CC_0592 is applied its step 0 refuses every tampered dry run
 * ("expected 5 offices on 5 chambers and 5 districts"), and this script would report all MISSED for
 * a reason that has nothing to do with the gate — the same thing that happened to CC_0589's
 * controls. The recorded run is in RECORDED_OUTPUT at the bottom of this file.
 *
 * Usage, from backend/:
 *   node scripts/cc_0592-postverify-controls.mjs
 */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const MIGRATION = 'migrations/CC_0592_indiana_supreme_court_one_statewide_bench.sql';
const original = readFileSync(MIGRATION, 'utf8');
const workdir = mkdtempSync(join(tmpdir(), 'cc0592-controls-'));

const CONTROLS = [
  {
    name: 'C1 one office never repointed',
    mechanism: 'the 1-chamber/1-district gate sees a repoint that silently missed a row',
    // Massa's office, deliberately: it sits on a NON-surviving chamber, so holding it back really
    // does leave two chambers. Holding back Goff's would change nothing — his office is already on
    // the survivor — and the control would pass while proving nothing.
    find: "   'bee57641-1be2-4345-a376-68352d278da9',   -- Christopher M Goff\n   '72e2bc46-ae09-49b0-a50e-d66f350f12ba',   -- Mark S Massa\n",
    count: 1,
    replace: "   'bee57641-1be2-4345-a376-68352d278da9',   -- Christopher M Goff\n",
    expectGate: 'expected 1 chamber and 1 district, found 2 and 2',
  },
  {
    name: 'C2 REGRESSION — offices selected by a label an earlier statement rewrites',
    mechanism: 'the stale-description gate, which is the only thing that caught this in the first place',
    // This restores the bug the dry run's --verify read-back found: step 1 renames the surviving
    // district, so an office selected by that district's OLD label no longer matches its own
    // predicate. The statement writes 4 rows instead of 5 and every structural count still passes,
    // because the office it misses is already on the surviving chamber and district.
    find: " WHERE o.id IN (\n   'bee57641-1be2-4345-a376-68352d278da9',   -- Christopher M Goff",
    count: 1,
    replace: "  FROM essentials.districts d\n WHERE d.id = o.district_id\n   AND d.label LIKE 'Indiana Supreme Court Justice (Retain%'\n   AND o.id IN (\n   'bee57641-1be2-4345-a376-68352d278da9',   -- Christopher M Goff",
    expectGate: 'office(s) still carry the old ballot-question description',
  },
  {
    name: 'C3 the surviving district loses its statewide geo_id',
    mechanism: 'the one column whose loss makes every justice unreachable with nothing erroring',
    find: "   SET label   = 'Indiana Supreme Court',\n       subtype = 'Supreme'",
    count: 1,
    replace: "   SET label   = 'Indiana Supreme Court',\n       geo_id  = '18097',\n       subtype = 'Supreme'",
    expectGate: "carries geo_id 18097, not '18'",
  },
  {
    name: 'C4 the Chief Justice title flattened into the other four',
    mechanism: 'the title gate asserts the SET, so a collapse cannot quietly make five seats alike',
    find: '-- 4. DELETE THE FOUR ORPHANED CHAMBERS',
    count: 1,
    replace: "UPDATE essentials.offices SET title = 'Indiana Supreme Court Justice'\n WHERE id = 'a359078f-41ce-4399-b161-1b697266c1ff';\n\n-- 4. DELETE THE FOUR ORPHANED CHAMBERS",
    expectGate: 'the office titles are [Indiana Supreme Court Justice]',
  },
  {
    name: 'C5 the chief justice role left unexplained',
    mechanism: 'the one place this file records the rotating-chair finding it chose not to act on',
    find: "                                  'chief justice holds one of the court''s five seats, not a sixth.'",
    count: 1,
    replace: "                                  'chief justice presides over the court.'",
    expectGate: 'does not explain that the role is one of the five seats',
  },
  {
    name: 'C6 the court filed under a district type the statewide query does not admit',
    mechanism: 'the read-path gate — it asks the predicate itself rather than reasoning about it',
    find: "       subtype = 'Supreme'\n WHERE id = 'c5d21494-c955-49c8-8afb-f7f92edacc7b';",
    count: 1,
    replace: "       subtype = 'Supreme',\n       district_type = 'STATE_BOARD'\n WHERE id = 'c5d21494-c955-49c8-8afb-f7f92edacc7b';",
    expectGate: 'statewide read path returns 0 of 5 justices',
  },
];

function applyEdit(sql, { find, count, replace }, label) {
  const hits = sql.split(find).length - 1;
  if (hits !== count) {
    console.error(`REFUSING (${label}): the tamper's anchor matched ${hits} time(s), expected ${count}. ` +
                  'The migration text has moved; this control would have proved nothing.');
    process.exit(2);
  }
  const out = sql.split(find).join(replace);
  if (out === sql) {
    console.error(`REFUSING (${label}): the tamper did not change the file.`);
    process.exit(2);
  }
  return out;
}

let failures = 0;
console.log(`CC_0592 post-verify controls — ${CONTROLS.length} tampers, one edit each\n`);

for (const ctl of CONTROLS) {
  let sql = applyEdit(original, ctl, ctl.name);
  for (const extra of ctl.then ?? []) sql = applyEdit(sql, extra, ctl.name);

  const path = join(workdir, `${ctl.name.split(' ')[0]}.sql`);
  writeFileSync(path, sql);

  let output = '';
  let threw = false;
  try {
    output = execFileSync(process.execPath, ['scripts/dry-run-migration.mjs', path],
                          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    threw = true;
    output = `${err.stdout ?? ''}${err.stderr ?? ''}`;
  }

  const ok = threw && output.includes(ctl.expectGate);
  if (!ok) failures += 1;

  console.log(`${ok ? '🟢 FIRED  ' : '🔴 MISSED '} ${ctl.name}`);
  console.log(`           pins: ${ctl.mechanism}`);
  if (ok) {
    console.log(`           gate said: "${ctl.expectGate}"`);
  } else {
    console.log(`           expected the gate to say: "${ctl.expectGate}"`);
    console.log(`           the dry run ${threw ? 'failed with something else' : 'PASSED, so the gate is asleep'}:`);
    console.log(output.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim())
                      .slice(-6).map((l) => `             ${l.trim()}`).join('\n'));
  }
  console.log('');
}

console.log(failures === 0
  ? `All ${CONTROLS.length} controls fired. The post-verify has been watched failing, and each failure named the row it was meant to name.`
  : `${failures} of ${CONTROLS.length} control(s) did not fire. The gate is not proven.`);

// ── WHAT IS DELIBERATELY NOT CONTROLLED HERE ──────────────────────────────────────────────────
// • The `NOT EXISTS` on the two DELETEs in step 4. C1 exercises it from the live side: the office
//   it holds back from the repoint keeps its own chamber and district, and both survive the delete
//   instead of being destroyed. That is the property the clause exists to have.
// • The drift gate ("carry no office_terms row at all"). SUBSUMED, not tested — any perturbation
//   that empties an office's term also drops the seated count below 5, and that gate is asked
//   first. The same is true in CC_0589; see scripts/cc_0589-assertion-probes.mjs for the reasoning
//   and for how to reach gates like it once a migration has been applied.

process.exit(failures === 0 ? 0 : 1);

// ── RECORDED_OUTPUT — 2026-12-04, against production inside BEGIN/ROLLBACK, BEFORE CC_0592 was
//    applied. Kept because this script cannot be re-run once the migration is in. ───────────────
//
//   CC_0592 post-verify controls — 6 tampers, one edit each
//
//   🟢 FIRED   C1 one office never repointed
//              gate said: "expected 1 chamber and 1 district, found 2 and 2"
//   🟢 FIRED   C2 REGRESSION — offices selected by a label an earlier statement rewrites
//              gate said: "office(s) still carry the old ballot-question description"
//   🟢 FIRED   C3 the surviving district loses its statewide geo_id
//              gate said: "carries geo_id 18097, not '18'"
//   🟢 FIRED   C4 the Chief Justice title flattened into the other four
//              gate said: "the office titles are [Indiana Supreme Court Justice]"
//   🟢 FIRED   C5 the chief justice role left unexplained
//              gate said: "does not explain that the role is one of the five seats"
//   🟢 FIRED   C6 the court filed under a district type the statewide query does not admit
//              gate said: "statewide read path returns 0 of 5 justices"
//
//   All 6 controls fired.
//
// ⚠ C2 is a REGRESSION control, not a hypothetical. The bug it reproduces was live in the first
// draft and shipped past every structural assertion; only the dry run's `--verify` read-back
// showed it, because the office the statement missed was already sitting on the surviving chamber
// and district, so 5 offices / 1 chamber / 1 district was true and the data was still wrong.
