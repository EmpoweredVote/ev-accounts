#!/usr/bin/env node
/**
 * CC_0589 — positive controls for the migration's own post-verify gate.
 *
 * 🔴 A UNIFORM ANSWER IS A BROKEN DETECTOR UNTIL A POSITIVE CONTROL PASSES, AND THE CONTROL MUST BE
 * WATCHED FAILING FIRST. CC_0589's dry run came back "all assertions passed" on the first try. That
 * is exactly the shape of a gate that asserts nothing, so each control below breaks ONE thing in the
 * migration's WRITES — never in the assertion itself, which would only prove the assertion can read —
 * and requires the post-verify to name the right row.
 *
 * 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS. So every
 * control asserts its own edit landed (the `find` string must be present exactly `count` times before
 * the replace, and the result must differ from the original) and exits non-zero if it did not.
 *
 * ⚠ CHANGE ONE THING PER TAMPER. Each control makes a single edit, so the gate that fires is
 * attributable to it. Where a tamper could trip two gates, `expectGate` names the one that must fire
 * FIRST, because two gates catching one fault hide it.
 *
 * 🔴 THIS SCRIPT CAN NO LONGER RUN. CC_0589 was applied to production on 2026-12-03, so its own
 * step 0 now refuses every tampered dry run ("expected 28 offices on 28 chambers and 28
 * districts") before the gate is reached, and the script would report 5/5 MISSED for a reason
 * that has nothing to do with the gate. It is kept as the record of what was tested, with the
 * output below. To probe the same gate against the applied state, use
 * scripts/cc_0589-assertion-probes.mjs, which perturbs live rows inside a rolled-back
 * transaction and extracts the gate from the migration file rather than copying it.
 *
 * ── RECORDED OUTPUT, 2026-12-03, against production inside BEGIN/ROLLBACK ──────────────────────
 *   CC_0589 post-verify controls — 5 tampers
 *
 *   🟢 FIRED   C1 one seat never created
 *              gate said: "expected 36 Marion Superior offices, found 35"
 *   🟢 FIRED   C2 one new seat left unseated
 *              gate said: "expected 35 judges seated today"
 *   🟢 FIRED   C3 one office never repointed
 *              gate said: "expected 1 chamber and 1 district, found 2 and 2"
 *   🟢 FIRED   C4 Osborn vacated one day early
 *              gate said: "Osborn's term did not close at 2026-10-01 as retired"
 *   🟢 FIRED   C5 Gary L Miller flagged vacant while he still sits
 *              gate said: "the offices flagged vacant are [f6df44b5-28f9-4e54-b770-cea68ffb2813,
 *                          f9fbb544-2a46-46b3-b4e4-219b936a1ef3]"
 *
 *   All 5 controls fired. The post-verify has been watched failing, and each failure named the
 *   row it was meant to name.
 *
 * ⚠ C1 and C5 did NOT fire on the first attempt, and that is the point of the exercise: each
 * exposed a defect in the gate, which was then fixed. The migration header records both.
 *
 * Usage, from backend/:
 *   node scripts/cc_0589-postverify-controls.mjs
 */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const MIGRATION = 'migrations/CC_0589_marion_superior_court_36_seats.sql';
const original = readFileSync(MIGRATION, 'utf8');
const workdir = mkdtempSync(join(tmpdir(), 'cc0589-controls-'));

/**
 * Each control: what it breaks, the single edit, and the assertion that must fire.
 * `expectGate` is matched against the error text; `mechanism` records WHICH defect it pins, so a
 * control that fails correctly for the wrong reason is visible in the output.
 */
const CONTROLS = [
  {
    name: 'C1 one seat never created',
    mechanism: 'the office COUNT gate reads the court, not some other scope',
    // One statement, inserted after the seats are built and before the post-verify runs: it removes
    // Ryan K Gardner's office, and `office_terms.office_id` cascades, so his term row goes with it.
    // Nothing else moves. The court is left holding 35 seats and 34 judges.
    // ⚠ An earlier version of this tamper re-pointed Gardner's term at another judge's office, to
    // keep the seated count whole. Two things came out of that and both are recorded in the
    // migration: `office_terms_no_overlap` rejects a second overlapping term outright, and under
    // the gate's original `count(*)` the extra row fanned the join back out to 36 and the gate
    // stayed silent.
    find: '-- 9. DELETE THE 27 ORPHANED CHAMBERS',
    count: 1,
    replace: "DELETE FROM essentials.offices WHERE id = '0ff1ce00-0589-4000-9000-000000000005';\n\n"
           + '-- 9. DELETE THE 27 ORPHANED CHAMBERS',
    expectGate: 'expected 36 Marion Superior offices, found 35',
  },
  {
    name: 'C2 one new seat left unseated',
    mechanism: 'the SEATED gate counts a holder, so an empty seat cannot pass as a filled one',
    find: "  ('0ff1ce00-0589-4000-9000-000000000007', 'b1a1c0de-0589-4000-9000-000000000007', NULL, 'unknown', 'appointed',",
    count: 1,
    replace: "  ('0ff1ce00-0589-4000-9000-000000000007', NULL, NULL, 'unknown', 'appointed',",
    expectGate: 'expected 35 judges seated today',
  },
  {
    name: 'C3 one office never repointed',
    mechanism: 'the 1-chamber/1-district gate sees a repoint that silently missed a row',
    find: "   AND c.name = 'Superior Court Judge';\n\n-- ─────",
    count: 1,
    replace: "   AND c.name = 'Superior Court Judge'\n   AND o.id <> '39a9523b-97a5-41f7-b37c-225b7586ed6a';\n\n-- ─────",
    expectGate: 'expected 1 chamber and 1 district, found 2 and 2',
  },
  {
    name: 'C4 Osborn vacated one day early',
    mechanism: 'the dated assertions pin the DATE, not merely that some vacancy exists',
    find: "  DATE '2026-10-02',\n  'Indiana Supreme Court order 26S-MS-343",
    count: 1,
    replace: "  DATE '2026-10-01',\n  'Indiana Supreme Court order 26S-MS-343",
    expectGate: "Osborn's term did not close at 2026-10-01 as retired",
    // ⚠ This one is subtle and worth stating: moving the vacancy to 10-01 closes his term at 09-30,
    // so the FIRST gate to notice is the term-end assertion, not the vacant_since one. Both pin the
    // same published date from opposite sides.
  },
  {
    name: 'C5 Gary L Miller flagged vacant while he still sits',
    mechanism: 'the vacancy gate names WHICH seat is empty, not merely how many are',
    find: "-- 8. SEAT THE EIGHT ARRIVALS",
    count: 1,
    replace: "UPDATE essentials.offices SET is_vacant = true WHERE id = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3';\n\n-- 8. SEAT THE EIGHT ARRIVALS",
    // ⚠ This control is why the vacancy gate counts nothing. It first fired on a plain
    // `count(*) <> 1` — a correct failure for the WRONG property, because that gate is equally
    // satisfied by clearing Osborn's flag and setting a sitting judge's. The gate now asserts the
    // SET, so the message names the office.
    expectGate: 'the offices flagged vacant are [f6df44b5-28f9-4e54-b770-cea68ffb2813, f9fbb544-2a46-46b3-b4e4-219b936a1ef3]',
  },
];

// ── WHAT IS DELIBERATELY NOT CONTROLLED HERE ──────────────────────────────────────────────────
// • Two judges on one seat. `essentials.office_terms` carries
//   `office_terms_no_overlap EXCLUDE USING gist (office_id WITH =, daterange(term_start, term_end,
//   '[]') WITH &&)`, so the database refuses the second term before any assertion can run. A
//   control for it was written, rejected at INSERT, and removed along with the gate it was meant to
//   prove — a gate no control can reach is untested code wearing a safety net's clothes.
// • The `NOT EXISTS` on the two DELETEs in step 9. C3 already exercises it from the live side: the
//   office it holds back from the repoint keeps its own chamber and district, and both survive the
//   delete instead of being destroyed. That is the property the clause exists to have.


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
console.log(`CC_0589 post-verify controls — ${CONTROLS.length} tampers\n`);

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

  const named = output.includes(ctl.expectGate);
  const ok = threw && named;
  if (!ok) failures += 1;

  console.log(`${ok ? '🟢 FIRED  ' : '🔴 MISSED '} ${ctl.name}`);
  console.log(`           pins: ${ctl.mechanism}`);
  if (ok) {
    console.log(`           gate said: "${ctl.expectGate}"`);
  } else {
    console.log(`           expected the gate to say: "${ctl.expectGate}"`);
    console.log(`           the dry run ${threw ? 'failed with something else' : 'PASSED, so the gate is asleep'}:`);
    console.log(output.split(String.fromCharCode(10)).map((l) => l.trimEnd()).filter((l) => l.trim())
                      .slice(-8).map((l) => `             ${l.trim()}`).join(String.fromCharCode(10)));
  }
  console.log('');
}

console.log(failures === 0
  ? `All ${CONTROLS.length} controls fired. The post-verify has been watched failing, and each failure named the row it was meant to name.`
  : `${failures} of ${CONTROLS.length} control(s) did not fire. The gate is not proven.`);
process.exit(failures === 0 ? 0 : 1);
