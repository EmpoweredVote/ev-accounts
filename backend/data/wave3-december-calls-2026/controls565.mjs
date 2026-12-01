// Build one tampered variant of CC_0565 and ASSERT THE FAULT IS PRESENT before it is run.
//
// 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS.
// 🔴 EVERY TAMPER IS PLANTED BEFORE THE GATE IT TESTS.
// 🔴 THE DIGEST IS REPINNED WHERE THE TAMPER TOUCHES A HASHED FIELD, so P1 does not fire first
//    and leave the gate actually under test unproven.
//
// Usage:  node controls565.mjs <LABEL> <src.sql> <dest.sql>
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

const PRE  = 'DO $cc0565p$';
const POST = 'DO $cc0565v$';
const DIGEST = `'c79a8a5fa11620765874af458a7b18ad'`;

const RACE = `'5c81536d-9f07-5401-a11b-2c3e2d482df3'`;
const RC = {
  degroot:      '54733b5c-96dd-4755-8d7b-d20676f891ff',
  zuber:        'e628a802-df9e-42c5-be14-e4741453c5ad',
  drew:         'a7c748d8-d0c5-492e-9537-8cf3157d106e',
  schoenwetter: '23a6d5a6-dbe2-4c71-8dbd-1ac09d0ab3ac',
  agraz:        '8defabdf-6ea2-4ffb-b443-1e2d74838f42',
};
const OFFICE = {
  claiborne:    '25a12bc5-e862-5f97-8b78-1ef83fd26da7',   // race + statutory date hang off this one
  degroot:      '7a2adc81-6487-56cf-906b-21c44fed6b3f',
  christensen:  '85cfcc23-479a-59c8-af3b-026fbd20ae87',   // NOT up
  mcfauls:      'aa2ebeff-ab67-541e-b87c-e690a35779ca',   // NOT up
  schoenwetter: 'b3fb1b74-3168-5eaa-9f90-e059bee26fd0',
};
const POL = { schoenwetter: '2ce2810a-25ae-5f59-9347-028ee0c82a62' };

const ROWS = {
  [RC.schoenwetter]: { outcome: 'lost', sb: 632, la: 20 },
  [RC.degroot]:      { outcome: 'won',  sb: 969, la: 39 },
  [RC.agraz]:        { outcome: 'lost', sb: 508, la: 24 },
  [RC.drew]:         { outcome: 'won',  sb: 719, la: 35 },
  [RC.zuber]:        { outcome: 'won',  sb: 766, la: 25 },
};
const repin = (mutate) => {
  const rows = JSON.parse(JSON.stringify(ROWS));
  mutate(rows);
  const input = Object.keys(rows).sort()
    .map((id) => `${id}|${rows[id].outcome}|${rows[id].sb}|${rows[id].la}`).join(',');
  sub(DIGEST, `'${crypto.createHash('md5').update(input, 'utf8').digest('hex')}'`, 'the pinned digest');
};

const ROW_DREW = `'RUSS DREW',             719, 35,  754, 3, 'won'`;
const ROW_SCHO = `'DAVID E. SCHOENWETTER', 632, 20,  652, 4, 'lost'`;

const VARIANTS = {
  // ─── the count ───────────────────────────────────────────────────────────────────────────

  // A → P1. A vote number edited by hand with the digest left alone.
  A: () => sub(ROW_DREW, `'RUSS DREW',             729, 35,  764, 3, 'won'`, "Drew's pinned row"),

  // B → P2 (first arm). The board elects two members, not three — a seat count that moved under
  // us means the contest is not the one this file ranks.
  B: () => sub(PRE, `-- TAMPER B — the race elects two members, not three. P2 must refuse.
UPDATE essentials.races SET seats = 2 WHERE id = ${RACE}::uuid;

${PRE}`, 'the pre-flight block'),

  // C → P2 (second arm). A sixth candidacy appears in OUR table and is not in the selection.
  C: () => sub(PRE, `-- TAMPER C — a sixth candidacy joins the race in our own table.
UPDATE essentials.race_candidates SET race_id = ${RACE}::uuid
 WHERE id = (SELECT id FROM essentials.race_candidates
              WHERE race_id <> ${RACE}::uuid ORDER BY id LIMIT 1);

${PRE}`, 'the pre-flight block'),

  // D → P3. A result is already recorded. ⚠ Sets result_source too, or
  // race_candidates_result_needs_source rejects the tamper and reports a constraint, not a gate.
  D: () => sub(PRE, `-- TAMPER D — a result is already recorded. P3 must refuse to overwrite it.
UPDATE essentials.race_candidates
   SET result = 'won', result_certainty = 'called', result_source = 'TAMPER D'
 WHERE id = '${RC.drew}'::uuid;

${PRE}`, 'the pre-flight block'),

  // E → P4. 🔴 THE THIRD SEAT GIVEN TO THE FOURTH-PLACE CANDIDATE — the 102-vote margin flipped.
  // Digest repinned so P1 passes and the gate that recomputes the ranks is actually reached.
  E: () => {
    sub(ROW_DREW, `'RUSS DREW',             719, 35,  754, 3, 'lost'`, "Drew's pinned outcome");
    sub(ROW_SCHO, `'DAVID E. SCHOENWETTER', 632, 20,  652, 4, 'won'`, "Schoenwetter's pinned outcome");
    repin((r) => { r[RC.drew].outcome = 'lost'; r[RC.schoenwetter].outcome = 'won'; });
  },

  // F → P5 (second arm). A one-county read dressed as a two-county one: the Los Angeles slice
  // folded into the San Bernardino column. Combined totals, ranks and winners all unchanged, and
  // P5's first arm still closes. Only "both slices must be non-empty" sees it.
  F: () => {
    sub(ROW_DREW, `'RUSS DREW',             754,  0,  754, 3, 'won'`, "Drew's county split");
    repin((r) => { r[RC.drew].sb = 754; r[RC.drew].la = 0; });
  },

  // G → P6. 🔴🔴 THE GATE THIS FILE NEEDED AND THE EARLIER TWO DID NOT. San Bernardino counts a
  // named write-in our `race_candidates` has never held. Give that write-in 800 votes — above
  // Drew's 754 — and every other gate is still happy: our five rows are untouched, so P1, P2,
  // P4 and P5 all pass while a person who actually finished third is not in the ranking at all.
  // ▶ P2's arm asks whether OUR table has a row we did not pin. This is the opposite fault.
  G: () => sub(`  ('CHAD KEEL (named write-in, San Bernardino)', 457),`,
               `  ('CHAD KEEL (named write-in, San Bernardino)', 800),`,
               "the excluded write-in's pinned votes"),

  // ─── the tenure ──────────────────────────────────────────────────────────────────────────

  // H → P7 (second arm). The body's statutory date moves and this file's seat date does not
  // follow it. ⚠ Only ONE of the five chairs carries a row, so this also proves the gate is
  // reading the body rather than each office.
  H: () => sub(PRE, `-- TAMPER H — the body's statutory date is not the day this file seats on.
UPDATE essentials.office_swearing_in SET swearing_in_date = DATE '2026-12-11'
 WHERE office_id = '${OFFICE.claiborne}'::uuid AND basis = 'statute';

${PRE}`, 'the pre-flight block'),

  // I → P7 (first arm). A SECOND statutory date appears on the board, so the body no longer
  // publishes one answer. 🔴 This is the fault a per-office test cannot see at all: each office
  // would still agree with its own row.
  I: () => sub(PRE, `-- TAMPER I — a second statutory date on the board. P7's first arm must refuse.
INSERT INTO essentials.office_swearing_in
       (office_id, election_date, swearing_in_date, basis, rule_id, authority, source)
VALUES ('${OFFICE.degroot}'::uuid, DATE '2026-11-03', DATE '2026-12-07', 'statute',
        'tamper-i', 'TAMPER I', 'TAMPER I');

${PRE}`, 'the pre-flight block'),

  // J → P8. A sixth Director row joins the board, so it is not the five-seat body this file was
  // written for and "three of five are up" no longer follows.
  J: () => sub(PRE, `-- TAMPER J — a sixth office joins the board. P8 must refuse.
UPDATE essentials.offices
   SET district_id = (SELECT district_id FROM essentials.offices WHERE id = '${OFFICE.claiborne}'::uuid)
 WHERE id = (SELECT id FROM essentials.offices
              WHERE district_id IS DISTINCT FROM
                    (SELECT district_id FROM essentials.offices WHERE id = '${OFFICE.claiborne}'::uuid)
                AND NOT is_vacant
              ORDER BY id LIMIT 1);

${PRE}`, 'the pre-flight block'),

  // K → P9. Seat the DEFEATED sitting member. ⚠ Schoenwetter is a real candidate who really held
  // a chair on this board, so nothing upstream of P9 has any reason to object.
  K: () => sub(`'b3fb1b74-3168-5eaa-9f90-e059bee26fd0'::uuid, 'd5ce31ed-507f-4f26-b293-83036f48636e'::uuid,`,
               `'b3fb1b74-3168-5eaa-9f90-e059bee26fd0'::uuid, '${POL.schoenwetter}'::uuid,`,
               "Wes Zuber's seating"),

  // L → P10 (first arm). A named predecessor no longer holds an open term — a chair changed
  // hands between writing this file and applying it.
  L: () => sub(PRE, `-- TAMPER L — a named predecessor no longer holds an open term.
UPDATE essentials.office_terms SET term_end = DATE '2026-11-30'
 WHERE office_id = '${OFFICE.claiborne}'::uuid AND term_end IS NULL;

${PRE}`, 'the pre-flight block'),

  // M → P10 (the derivation). 🔴 allow_reelect HARD-CODED, which is what disarms the guard on
  // the two chairs that DO change hands. Forced true everywhere, seat_officeholder would stop
  // refusing a re-seat of somebody who does not hold the chair.
  M: () => sub(`       (och.politician_id IS NOT DISTINCT FROM x.politician_id) AS allow_reelect`,
               `       true AS allow_reelect`,
               'the allow_reelect derivation'),

  // ─── after the write ─────────────────────────────────────────────────────────────────────

  // N → V1. A recorded result is undone after the write.
  N: () => sub(POST, `-- TAMPER N — a recorded result is undone after the write. Only V1 sees it.
UPDATE essentials.race_candidates
   SET result = NULL, result_certainty = NULL, result_source = NULL
 WHERE id = '${RC.agraz}'::uuid;

${POST}`, 'the post-verify block'),

  // O → V2. One of the three written terms is deleted.
  O: () => sub(POST, `-- TAMPER O — a term this file just wrote is deleted.
DELETE FROM essentials.office_terms
 WHERE office_id = '${OFFICE.schoenwetter}'::uuid AND term_start = DATE '2026-12-04';

${POST}`, 'the post-verify block'),

  // P → V3. A predecessor is closed a day EARLY, leaving a one-day gap. ⚠ Early and not late: a
  // term_end on or after the handover overlaps the new term and dies on office_terms_no_overlap,
  // which tests a constraint and not this gate (the CC_0560 finding).
  P: () => sub(POST, `-- TAMPER P — a predecessor ends a day early, leaving the chair empty on 2026-12-03.
UPDATE essentials.office_terms SET term_end = DATE '2026-12-02'
 WHERE office_id = '${OFFICE.claiborne}'::uuid AND term_end = DATE '2026-12-03';

${POST}`, 'the post-verify block'),

  // Q → V4. 🔴 A VACANCY FLAG MOVED OUTSIDE THIS FILE'S SCOPE — the CC_0434 regression.
  Q: () => sub(POST, `-- TAMPER Q — flag an unrelated office vacant. Only V4's repo-wide delta sees it.
UPDATE essentials.offices SET is_vacant = true
 WHERE id = (SELECT id FROM essentials.offices WHERE NOT is_vacant ORDER BY id LIMIT 1);

${POST}`, 'the post-verify block'),

  // R → V5. 🔴🔴 THE GATE FOR THE TWO CHAIRS THAT ARE NOT UP. Christensen runs to 2028 and this
  // file should not have touched a field of his term. ⚠ NO COUNT CAN SEE THIS: office_terms has
  // exactly as many rows either way, no vacancy flag moves, and the three seated chairs are
  // untouched. Only a before/after comparison of the rows this file promised to leave alone can.
  R: () => sub(POST, `-- TAMPER R — a chair that is NOT up has its term quietly closed. No count moves.
UPDATE essentials.office_terms SET term_end = DATE '2026-12-03'
 WHERE office_id = '${OFFICE.christensen}'::uuid AND term_end IS NULL;

${POST}`, 'the post-verify block'),

  // S → V3 (its SECOND arm). The closed term on a seated chair turns out to belong to somebody
  // else, so the outgoing member never covered the day before the handover.
  //
  // 🔴 THIS TAMPER HAS NOW FIRED ON THREE DIFFERENT GATES IN THREE FILES, AND THAT IS THE POINT.
  //    CC_0563 caught it at V6 (whole-board coverage), CC_0564 at V5 (the member's term count),
  //    and here at V3's second arm — because this file's V3 counts how many predecessors it
  //    actually checked, and a row that is no longer the predecessor's drops that count from 3
  //    to 2. ▶ **Which gate a tamper reaches is a property of the FILE, not of the fault.**
  //    Re-measure it per file; a mapping carried across from the last one is wrong.
  //
  // ⚠ V3's FIRST arm is blind to this by construction — it joins the predecessor on
  //   expect_holder, so a row that is no longer theirs produces nothing to compare and that arm
  //   passes over an empty set. It is the count arm that saves it, which is exactly why an arm
  //   that cannot say how many rows it examined is worth so little (the CC_0559 finding).
  S: () => sub(POST, `-- TAMPER S — a closed term belongs to someone else. V3's FIRST arm is blind; its count arm is not.
UPDATE essentials.office_terms SET politician_id = (
         SELECT p.id FROM essentials.politicians p
          WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t2
                             WHERE t2.office_id = '${OFFICE.degroot}'::uuid AND t2.politician_id = p.id)
          ORDER BY p.id LIMIT 1)
 WHERE office_id = '${OFFICE.degroot}'::uuid AND term_end = DATE '2026-12-03';

${POST}`, 'the post-verify block'),

  // T → the incumbency guard's anti-vacuity arm. An empty scope passes the gate silently, and a
  // mis-pointed plan table looks exactly like "nobody I touched has run recently".
  // ▶ Against production the real plan reports "5 planned, 4 with a race row in the last year" —
  //   the fifth is Alexis Claiborne, who did not stand.
  T: () => sub(`  SELECT politician_id FROM cc0565_seatings
  UNION
  SELECT expect_holder FROM cc0565_seatings;`,
               `  SELECT politician_id FROM cc0565_seatings WHERE false;`,
               'the incumbency plan table'),
};

// ⚠ GATES WITH NO CONTROL OF THEIR OWN, AND WHY — shadowed, not neglected.
//
//   P4's TIE arm and its "exactly 3 winners" arm are SHADOWED BY ITS OWN FIRST ARM. Making two
//   totals equal changes a computed rank, and changing a winner count changes an outcome, so the
//   rank/outcome comparison fires before either. Tamper E is what reaches P4 at all.
//
//   P11 is SHADOWED BY A CONSTRAINT. Every way to give one of these chairs a second term
//   starting 2026-12-04 overlaps the sitting member's open term and dies on
//   office_terms_no_overlap; closing that term first trips P10 instead.
//
//   V6 (all five chairs covered on the handover day) is SHADOWED BY V2 AND V5. Breaking coverage
//   on a seated chair means removing the written term (tamper O, which V2 asks about first);
//   breaking it on a chair that is not up means editing that term (tamper R, which V5 catches).
//
//   V7 (the outgoing member covered the day before) is SHADOWED BY V3's COUNT ARM — see tamper
//   S, which was written against V7 and fires two gates earlier. Every way to leave the day
//   before uncovered either moves a predecessor's term_end (V3's first arm) or stops a row being
//   the predecessor at all (V3's count arm). V7 remains as the statement of what is meant.
//
//   V8 (nobody holds two chairs) is SHADOWED BY V2 AND V5 for the same reason: the only way to
//   put one person on two chairs of this board is to edit a term one of those two gates watches.
//
//   The incumbency guard's DRIFT arm cannot be tripped from this file. Every term it closes ends
//   2026-12-03, five weeks AFTER the election, so no row gains or loses cover of 2026-11-03;
//   moving a date across the election day trips P7, P10 or the overlap constraint first.
//   Control T tests the half that can be tested — that the gate is reading rows at all.

const v = VARIANTS[LABEL];
if (!v) throw new Error(`unknown variant ${LABEL} (have ${Object.keys(VARIANTS).join(', ')})`);
v();

if (s === before) throw new Error(`${LABEL}: EDIT DID NOT APPLY — file unchanged`);
if (s.length < 12000) throw new Error(`${LABEL}: result is only ${s.length} bytes — truncated`);
if ((s.match(/^BEGIN;$/gm) || []).length !== 1 || (s.match(/^COMMIT;$/gm) || []).length !== 1) {
  throw new Error(`${LABEL}: not exactly one transaction — the dry-run tool would commit for real`);
}
fs.writeFileSync(DEST, s);
console.log(`${LABEL}: fault present (${before.length} -> ${s.length} bytes)`);
