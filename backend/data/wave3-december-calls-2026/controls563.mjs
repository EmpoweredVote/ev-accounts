// Build one tampered variant of CC_0563 and ASSERT THE FAULT IS PRESENT before it is run.
//
// 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS.
//    `sub` refuses an anchor it cannot find, and refuses one it finds twice; the tail refuses a
//    file that came out unchanged, truncated, or with more than one transaction in it.
//
// 🔴 EVERY TAMPER IS PLANTED BEFORE THE GATE IT TESTS. CC_0558/CC_0559 shipped two controls that
//    came back DRY RUN OK because they sat beside the gate rather than before it, and the gate
//    had already executed by the time the fault existed.
//
// 🔴 AND THE DIGEST IS REPINNED ON PURPOSE WHERE THE TAMPER TOUCHES A HASHED FIELD. P1 hashes
//    rc_id|outcome|la_votes|kern_votes, so a tamper to any of those is caught by P1 and the gate
//    actually under test is never reached — P1 firing would read as success. A plan rebuilt from
//    a wrong input carries a digest that agrees with it, which is the real failure anyway.
//
// Usage:  node controls563.mjs <LABEL> <src.sql> <dest.sql>
//    then node ../../scripts/dry-run-migration.mjs <dest.sql>   — which must go RED.
import fs from 'node:fs';
import crypto from 'node:crypto';

const [LABEL, SRC, DEST] = process.argv.slice(2);
const before = fs.readFileSync(SRC, 'utf8');
let s = before;

const sub = (find, repl, what) => {
  const n = s.split(find).length - 1;
  if (n === 0) throw new Error(`${LABEL}: anchor NOT FOUND — ${what}`);
  if (n > 1) throw new Error(`${LABEL}: anchor occurs ${n} times — ${what}`);
  s = s.replace(find, () => repl);
};

const PRE  = 'DO $cc0563p$';
const POST = 'DO $cc0563v$';
const DIGEST = `'6fcdb7b5c18db39b2577ca516e90d3ce'`;

const TA2 = `'faa78ca6-2b57-529a-a2bc-7c551882b24d'`;
const TA1 = `'38d59f81-b654-4809-90a7-b690a77cf1f3'`;
const ORTEGA_RC   = '757c77be-dab8-4918-b064-808245e3c3bf';
const CHELETTE_RC = '52a89955-1679-4b03-89b7-5d672045a262';
const BERK_RC     = 'f5697f94-e07e-4691-ad5f-23a66461dfde';
const WILLIAMS_RC = 'e6141e5c-8d81-4751-b639-1547f717eb6d';
const CCD_TA2_OFFICE = `'aa206a9b-d65c-5ae4-9934-1e08a89727f3'`;
const CHELETTE_POL   = '18f75f69-b5dc-4d2e-88f1-945466b688f6';   // the LOSER of Trustee Area 2

// The pinned set as the file holds it, so a tamper can repin the digest the way a rebuilt plan
// would. Order is by rc_id::text, exactly as P1 aggregates it.
const ROWS = {
  [CHELETTE_RC]: { outcome: 'lost', la:  8113, kern: 2528 },
  [ORTEGA_RC]:   { outcome: 'won',  la:  8162, kern: 2594 },
  [WILLIAMS_RC]: { outcome: 'lost', la: 12118, kern:   23 },
  [BERK_RC]:     { outcome: 'won',  la: 12220, kern:   19 },
};
const repin = (mutate) => {
  const rows = JSON.parse(JSON.stringify(ROWS));
  mutate(rows);
  const input = Object.keys(rows).sort()
    .map((id) => `${id}|${rows[id].outcome}|${rows[id].la}|${rows[id].kern}`).join(',');
  const d = crypto.createHash('md5').update(input, 'utf8').digest('hex');
  sub(DIGEST, `'${d}'`, 'the pinned selection digest');
};

const VARIANTS = {
  // ─── the count ───────────────────────────────────────────────────────────────────────────

  // A → P1. A vote number edited by hand and the digest left alone. The plainest fault there is,
  // and the one that must never get past the first gate.
  A: () => sub(`'RICARDO ORTEGA',      8162, 2594, 10756, 1, 'won'`,
               `'RICARDO ORTEGA',      8172, 2594, 10766, 1, 'won'`,
               "Ortega's pinned row"),

  // B → P2 (first arm). The race is no longer the single-seat contest this file is about. A seat
  // count that moved under us means the office does not elect what we think it elects.
  B: () => sub(PRE, `-- TAMPER B — the race elects two members, not one. P2 must refuse.
UPDATE essentials.races SET seats = 2 WHERE id = ${TA2}::uuid;

${PRE}`, 'the pre-flight block'),

  // C → P2 (second arm). 🔴 THE ARM THAT GUARDS AGAINST A CANDIDATE WE NEVER SAW. Re-point an
  // existing candidacy from some other race into Trustee Area 2: production's race now holds a
  // third candidate who is not in the selection, and every vote total in this file is a count of
  // the wrong field. Nothing about the pinned rows changes, so P1 cannot see it.
  C: () => sub(PRE, `-- TAMPER C — a third candidacy appears in the race. Only P2's second arm sees it.
UPDATE essentials.race_candidates SET race_id = ${TA2}::uuid
 WHERE id = (SELECT id FROM essentials.race_candidates
              WHERE race_id NOT IN (${TA2}::uuid, ${TA1}::uuid)
              ORDER BY id LIMIT 1);

${PRE}`, 'the pre-flight block'),

  // D → P3. The file has already run, or another wave recorded this contest against another
  // document. ⚠ IT SETS result_source TOO: race_candidates_result_needs_source would otherwise
  // reject the tamper itself and report a constraint instead of the gate (the CC_0560 finding).
  D: () => sub(PRE, `-- TAMPER D — a result is already recorded. P3 must refuse to overwrite it.
UPDATE essentials.race_candidates
   SET result = 'lost', result_certainty = 'called', result_source = 'TAMPER D'
 WHERE id = '${ORTEGA_RC}'::uuid;

${PRE}`, 'the pre-flight block'),

  // E → P4. 🔴🔴 THE LOSER RECORDED AS THE WINNER, WITH THE DIGEST REPINNED so that P1 passes and
  // the gate that recomputes the outcome is actually reached. This is the fault the whole file
  // exists to prevent, and it must be caught by arithmetic rather than by a hash.
  E: () => {
    sub(`'RICARDO ORTEGA',      8162, 2594, 10756, 1, 'won'`,
        `'RICARDO ORTEGA',      8162, 2594, 10756, 1, 'lost'`, "Ortega's pinned outcome");
    sub(`'NEWTON CHELETTE',     8113, 2528, 10641, 2, 'lost'`,
        `'NEWTON CHELETTE',     8113, 2528, 10641, 2, 'won'`, "Chelette's pinned outcome");
    repin((r) => { r[ORTEGA_RC].outcome = 'lost'; r[CHELETTE_RC].outcome = 'won'; });
  },

  // F → P5 (second arm). 🔴🔴 THE FAULT THIS FILE WAS WRITTEN FOR: a one-county read dressed as a
  // two-county one. Kern's slice is folded into the Los Angeles column, so the combined total is
  // unchanged, P4 recomputes the same ranks and the same winner, and the first arm of P5 still
  // closes — la + kern = votes. Only "both slices must be non-empty" can see it.
  // ▶ This is the control that proves summing two counties is load-bearing and not decorative.
  F: () => {
    sub(`'RICARDO ORTEGA',      8162, 2594, 10756, 1, 'won'`,
        `'RICARDO ORTEGA',     10756,    0, 10756, 1, 'won'`, "Ortega's county split");
    repin((r) => { r[ORTEGA_RC].la = 10756; r[ORTEGA_RC].kern = 0; });
  },

  // ─── the tenure ──────────────────────────────────────────────────────────────────────────

  // G → P6. Seat the LOSER. The pinned seating no longer traces to a candidacy this file records
  // as the winner of that office's race. ⚠ Chelette is a real person on the real ballot, so
  // nothing upstream of P6 has any reason to object.
  G: () => sub(`'08eb7f90-2c04-46a0-b7fe-6f89b0d31302'::uuid, '${ORTEGA_RC}'::uuid`,
               `'${CHELETTE_POL}'::uuid, '${ORTEGA_RC}'::uuid`,
               "the Trustee Area 2 seating's politician"),

  // H → P7. The body's statutory date moves and the file's seat date does not follow it. ⚠ It
  // UPDATES the existing row rather than inserting a second one, so the fault is a disagreement
  // about the date and not a second row — which P7's other arm would catch for a different reason.
  H: () => sub(PRE, `-- TAMPER H — the office's statutory date is not the day this file seats on.
UPDATE essentials.office_swearing_in SET swearing_in_date = DATE '2026-12-14'
 WHERE office_id = ${CCD_TA2_OFFICE}::uuid AND basis = 'statute';

${PRE}`, 'the pre-flight block'),

  // I → P8. The chair changed hands between writing this file and applying it, so the member it
  // names is no longer the one holding an open term. Closing the term early is legal and leaves
  // the office genuinely unheld, which is the state P8 exists to refuse.
  I: () => sub(PRE, `-- TAMPER I — the predecessor this file names no longer holds an open term.
UPDATE essentials.office_terms SET term_end = DATE '2026-11-30'
 WHERE office_id = ${CCD_TA2_OFFICE}::uuid AND term_end IS NULL;

${PRE}`, 'the pre-flight block'),

  // ─── after the write ─────────────────────────────────────────────────────────────────────

  // J → V1. One of the four results is undone after the write. No term moves, so nothing in the
  // tenure half of the post-verify can see it.
  J: () => sub(POST, `-- TAMPER J — a recorded result is undone after the write. Only V1 sees it.
UPDATE essentials.race_candidates
   SET result = NULL, result_certainty = NULL, result_source = NULL
 WHERE id = '${BERK_RC}'::uuid;

${POST}`, 'the post-verify block'),

  // K → V2. One of the two written terms is deleted after the write.
  K: () => sub(POST, `-- TAMPER K — a term this file just wrote is deleted. V2 must notice it is gone.
DELETE FROM essentials.office_terms
 WHERE office_id = ${CCD_TA2_OFFICE}::uuid AND term_start = DATE '2026-12-11';

${POST}`, 'the post-verify block'),

  // L → V3. The predecessor is closed a day EARLY, leaving a one-day gap. ⚠ It must be early and
  // not late: a term_end of 2026-12-11 or later would overlap the new term and die on
  // office_terms_no_overlap — a red that tests a constraint and not this gate (the CC_0560
  // finding). A GAP violates no constraint, which is exactly why V3 is written to look for one.
  L: () => sub(POST, `-- TAMPER L — the predecessor ends a day early, leaving the chair empty on 2026-12-10.
UPDATE essentials.office_terms SET term_end = DATE '2026-12-09'
 WHERE office_id = ${CCD_TA2_OFFICE}::uuid AND term_end = DATE '2026-12-10';

${POST}`, 'the post-verify block'),

  // M → V4. 🔴 A VACANCY FLAG MOVED OUTSIDE THIS FILE'S SCOPE — the CC_0434 regression. Planted
  // after the write on an office this file never touches, so only V4's repo-wide delta sees it.
  M: () => sub(POST, `-- TAMPER M — flag an unrelated office vacant. Only V4's repo-wide delta sees it.
UPDATE essentials.offices SET is_vacant = true
 WHERE id = (SELECT id FROM essentials.offices WHERE NOT is_vacant ORDER BY id LIMIT 1);

${POST}`, 'the post-verify block'),

  // N → V6. The closed predecessor term turns out to belong to somebody else — seat_officeholder
  // ended the wrong person's tenure, and the member this file names was never closed out at all.
  //
  // 🔴 THIS TAMPER STARTED AS A DELETE AND IT FIRED ON V4, NOT V6. Removing the row moves the
  //    office_terms count, so V4's repo-wide delta caught it two gates early and V6 stayed
  //    untested while the control looked green. ▶ It now leaves the row COUNT alone and changes
  //    only whose row it is, which is the one shape no earlier gate can see.
  //
  // ⚠ V3 IS BLIND TO THIS BY CONSTRUCTION — it joins the predecessor on expect_holder, so a row
  //   that is no longer theirs produces nothing to compare and the gate passes over an empty set.
  //   That is the `string_agg` over no rows returning NULL, the same shape as the `NULL <> date`
  //   trap in P7. V5 is blind too: the handover day is still covered by exactly one term, the new
  //   one. Only V6, which asks who covered the day BEFORE, can see it.
  N: () => sub(POST, `-- TAMPER N — the closed term belongs to someone else. V3 and V5 are both blind to this.
UPDATE essentials.office_terms SET politician_id = (
         SELECT p.id FROM essentials.politicians p
          WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t2
                             WHERE t2.office_id = ${CCD_TA2_OFFICE}::uuid AND t2.politician_id = p.id)
          ORDER BY p.id LIMIT 1)
 WHERE office_id = ${CCD_TA2_OFFICE}::uuid AND term_end = DATE '2026-12-10';

${POST}`, 'the post-verify block'),

  // O → the incumbency guard's anti-vacuity arm. 🔴 AN EMPTY SCOPE PASSES THE WHOLE GATE
  // SILENTLY, and a mis-pointed plan table looks exactly like "nobody I touched has run
  // recently". Point the plan at nothing and the guard must say so rather than wave it through.
  // ▶ Against production the real plan reports "4 planned, 3 with a race row in the last year",
  //   so the scope is non-empty and the comparison is actually reading rows.
  O: () => sub(`  SELECT politician_id FROM cc0563_seatings
  UNION
  SELECT expect_holder FROM cc0563_seatings;`,
               `  SELECT politician_id FROM cc0563_seatings WHERE false;`,
               'the incumbency plan table'),
};

// ⚠ THE INCUMBENCY GUARD'S DRIFT ARM CANNOT BE TRIPPED FROM THIS FILE, and that is a property of
//   the dates rather than an omission. To create drift a term this file writes would have to gain
//   or lose cover of 2026-11-03. Moving an arrival's term_start back before the election overlaps
//   the predecessor's term and dies on office_terms_no_overlap; closing the predecessor early
//   enough to make room trips P8 first; and changing the seat date trips P7. Every route is
//   shadowed by a constraint or an earlier gate. Control O tests the half that can be tested —
//   that the gate is looking at rows at all.

// ⚠ GATES WITH NO CONTROL OF THEIR OWN, AND WHY — not neglect in either case.
//   P9 (both arms) is SHADOWED BY A CONSTRAINT. Every way to give one of these offices a second
//   term starting 2026-12-11 overlaps the predecessor's open-ended term and dies on
//   office_terms_no_overlap; closing that term first trips P8 instead. The fault cannot be built.
//   V5 is SHADOWED BY V2. The only way to leave a handover day uncovered is to remove the term
//   this file wrote, and V2 asks about that first — see tamper K, which fires on V2.

const v = VARIANTS[LABEL];
if (!v) throw new Error(`unknown variant ${LABEL} (have ${Object.keys(VARIANTS).join(', ')})`);
v();

if (s === before) throw new Error(`${LABEL}: EDIT DID NOT APPLY — file unchanged`);
if (s.length < 9000) throw new Error(`${LABEL}: result is only ${s.length} bytes — truncated`);
if ((s.match(/^BEGIN;$/gm) || []).length !== 1 || (s.match(/^COMMIT;$/gm) || []).length !== 1) {
  throw new Error(`${LABEL}: not exactly one transaction — the dry-run tool would commit for real`);
}
fs.writeFileSync(DEST, s);
console.log(`${LABEL}: fault present (${before.length} -> ${s.length} bytes)`);
