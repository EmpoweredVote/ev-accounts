// Build one tampered variant of CC_0564 and ASSERT THE FAULT IS PRESENT before it is run.
//
// 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS.
// 🔴 EVERY TAMPER IS PLANTED BEFORE THE GATE IT TESTS.
// 🔴 THE DIGEST IS REPINNED WHERE THE TAMPER TOUCHES A HASHED FIELD, so that P1 does not fire
//    first and leave the gate actually under test unproven.
//
// Usage:  node controls564.mjs <LABEL> <src.sql> <dest.sql>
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

const PRE  = 'DO $cc0564p$';
const POST = 'DO $cc0564v$';
const DIGEST = `'828eee3858c58c8e1fe633087ae07865'`;

const RACE   = `'faff7dd8-b96e-4216-b525-b67dba5c44b8'`;
const OFFICE = `'9c2474d1-8f43-43cc-b375-b1ebd72b3030'`;
const HAYAKAWA_RC  = '6eac6d49-672e-402a-a3f0-b571e4eea2c2';
const THOMPSON_RC  = '49a8fdef-2814-4362-a95c-d346e72ca911';
const THOMPSON_POL = '837dae75-0c44-4dd9-9c75-367136ad1c8a';   // the LOSER
const HAYAKAWA_POL = 'd1fca249-74be-4e94-926a-5bf52f57ab7d';

const ROWS = {
  [THOMPSON_RC]: { outcome: 'lost', la: 1507, oc: 15 },
  [HAYAKAWA_RC]: { outcome: 'won',  la: 4237, oc: 22 },
};
const repin = (mutate) => {
  const rows = JSON.parse(JSON.stringify(ROWS));
  mutate(rows);
  const input = Object.keys(rows).sort()
    .map((id) => `${id}|${rows[id].outcome}|${rows[id].la}|${rows[id].oc}`).join(',');
  sub(DIGEST, `'${crypto.createHash('md5').update(input, 'utf8').digest('hex')}'`, 'the pinned digest');
};

const HAYA_ROW = `'KEVIN T. HAYAKAWA',    4237, 22, 4259, 1, 'won'`;
const THOM_ROW = `'FALYNN LOVE THOMPSON', 1507, 15, 1522, 2, 'lost'`;

const VARIANTS = {
  // ─── the count ───────────────────────────────────────────────────────────────────────────

  // A → P1. A vote number edited by hand with the digest left alone.
  A: () => sub(HAYA_ROW, `'KEVIN T. HAYAKAWA',    4247, 22, 4269, 1, 'won'`, "Hayakawa's pinned row"),

  // B → P2 (first arm). The race elects two members, not one.
  B: () => sub(PRE, `-- TAMPER B — the race elects two members. P2 must refuse.
UPDATE essentials.races SET seats = 2 WHERE id = ${RACE}::uuid;

${PRE}`, 'the pre-flight block'),

  // C → P2 (second arm). A third candidacy appears in the race and is not in the selection, so
  // every vote total in this file counts the wrong field. Nothing pinned changes, so P1 is blind.
  C: () => sub(PRE, `-- TAMPER C — a third candidacy joins the race. Only P2's second arm sees it.
UPDATE essentials.race_candidates SET race_id = ${RACE}::uuid
 WHERE id = (SELECT id FROM essentials.race_candidates
              WHERE race_id <> ${RACE}::uuid ORDER BY id LIMIT 1);

${PRE}`, 'the pre-flight block'),

  // D → P3. A result is already recorded. ⚠ It sets result_source too, or
  // race_candidates_result_needs_source rejects the tamper and reports a constraint, not the gate.
  D: () => sub(PRE, `-- TAMPER D — a result is already recorded. P3 must refuse to overwrite it.
UPDATE essentials.race_candidates
   SET result = 'lost', result_certainty = 'called', result_source = 'TAMPER D'
 WHERE id = '${HAYAKAWA_RC}'::uuid;

${PRE}`, 'the pre-flight block'),

  // E → P4. 🔴 THE LOSER RECORDED AS THE WINNER, with the digest repinned so P1 passes and the
  // gate that recomputes the outcome from the votes is actually reached.
  E: () => {
    sub(HAYA_ROW, `'KEVIN T. HAYAKAWA',    4237, 22, 4259, 1, 'lost'`, "Hayakawa's pinned outcome");
    sub(THOM_ROW, `'FALYNN LOVE THOMPSON', 1507, 15, 1522, 2, 'won'`, "Thompson's pinned outcome");
    repin((r) => { r[HAYAKAWA_RC].outcome = 'lost'; r[THOMPSON_RC].outcome = 'won'; });
  },

  // F → P5 (second arm). A one-county read dressed as a two-county one: Orange's slice folded
  // into the Los Angeles column. The combined total is unchanged, P4 recomputes the same winner
  // and P5's first arm still closes. Only "both slices must be non-empty" sees it.
  F: () => {
    sub(HAYA_ROW, `'KEVIN T. HAYAKAWA',    4259,  0, 4259, 1, 'won'`, "Hayakawa's county split");
    repin((r) => { r[HAYAKAWA_RC].la = 4259; r[HAYAKAWA_RC].oc = 0; });
  },

  // G → P6. 🔴🔴 THE GATE THIS FILE EXISTS FOR, AND THE ONE A LATER AUTHOR WILL BE TEMPTED TO
  // COPY ONTO A CLOSER CONTEST. Shrink the Los Angeles margin to 13 while leaving Orange's 37
  // votes alone: the winner, the ranks and both county sums are all still correct, so P1 (after
  // the repin), P4 and P5 ALL PASS — and the outcome now genuinely depends on a county that has
  // published no certificate. Only P6 can see that, and it must refuse.
  G: () => {
    sub(HAYA_ROW, `'KEVIN T. HAYAKAWA',    1520, 22, 1542, 1, 'won'`, "Hayakawa's Los Angeles margin");
    repin((r) => { r[HAYAKAWA_RC].la = 1520; });
  },

  // ─── the tenure ──────────────────────────────────────────────────────────────────────────

  // H → P7. Seat the LOSER. ⚠ Thompson is a real candidate on the real ballot, so nothing
  // upstream of P7 has any reason to object.
  H: () => sub(`'${HAYAKAWA_POL}'::uuid,\n     '${HAYAKAWA_RC}'::uuid, DATE '2026-12-11',`,
               `'${THOMPSON_POL}'::uuid,\n     '${HAYAKAWA_RC}'::uuid, DATE '2026-12-11',`,
               "the seating's politician"),

  // I → P8. The office's statutory date moves and this file's seat date does not follow it.
  I: () => sub(PRE, `-- TAMPER I — the statutory date is not the day this file seats on.
UPDATE essentials.office_swearing_in SET swearing_in_date = DATE '2026-12-14'
 WHERE office_id = ${OFFICE}::uuid AND basis = 'statute';

${PRE}`, 'the pre-flight block'),

  // J → P9 (first arm). The member this file names no longer holds an open term — the seat
  // changed hands between writing the file and applying it.
  J: () => sub(PRE, `-- TAMPER J — the named member no longer holds an open term.
UPDATE essentials.office_terms SET term_end = DATE '2026-11-30'
 WHERE office_id = ${OFFICE}::uuid AND term_end IS NULL;

${PRE}`, 'the pre-flight block'),

  // K → P9 (second arm). 🔴 THE DERIVATION ITSELF IS DISARMED — exactly what hard-coding
  // allow_reelect would do, in either direction. Forced to false, seat_officeholder would refuse
  // this re-election at write time with a constraint-shaped error instead of a gate; P9's second
  // arm catches it first and says what is actually wrong.
  K: () => sub(`(och.politician_id IS NOT DISTINCT FROM x.politician_id) AS allow_reelect`,
               `false AS allow_reelect`,
               'the allow_reelect derivation'),

  // ─── after the write ─────────────────────────────────────────────────────────────────────

  // L → V1. A recorded result is undone after the write. No term moves.
  L: () => sub(POST, `-- TAMPER L — a recorded result is undone after the write. Only V1 sees it.
UPDATE essentials.race_candidates
   SET result = NULL, result_certainty = NULL, result_source = NULL
 WHERE id = '${THOMPSON_RC}'::uuid;

${POST}`, 'the post-verify block'),

  // M → V2. The term this file just wrote is deleted.
  M: () => sub(POST, `-- TAMPER M — the new term is deleted after the write.
DELETE FROM essentials.office_terms
 WHERE office_id = ${OFFICE}::uuid AND term_start = DATE '2026-12-11';

${POST}`, 'the post-verify block'),

  // N → V3. The old term is closed a day EARLY, leaving a one-day gap. ⚠ Early and not late: a
  // term_end of 2026-12-11 or later overlaps the new term and dies on office_terms_no_overlap —
  // a red that tests a constraint and not this gate (the CC_0560 finding). A gap violates no
  // constraint, which is exactly why V3 looks for one.
  N: () => sub(POST, `-- TAMPER N — the old term ends a day early, leaving the seat empty on 2026-12-10.
UPDATE essentials.office_terms SET term_end = DATE '2026-12-09'
 WHERE office_id = ${OFFICE}::uuid AND term_end = DATE '2026-12-10';

${POST}`, 'the post-verify block'),

  // O → V4. 🔴 A VACANCY FLAG MOVED OUTSIDE THIS FILE'S SCOPE — the CC_0434 regression. Planted
  // on an office this file never touches, so only V4's repo-wide delta sees it.
  O: () => sub(POST, `-- TAMPER O — flag an unrelated office vacant. Only V4's repo-wide delta sees it.
UPDATE essentials.offices SET is_vacant = true
 WHERE id = (SELECT id FROM essentials.offices WHERE NOT is_vacant ORDER BY id LIMIT 1);

${POST}`, 'the post-verify block'),

  // P → V5. The closed term turns out to belong to somebody else, so the re-elected member's
  // tenure is broken in two and his earlier service is attributed elsewhere.
  //
  // 🔴 THIS IS THE SAME TAMPER THAT FIRED ON V6 IN CC_0563, AND HERE IT FIRES TWO GATES EARLIER.
  //    That file had no term-count gate, so only "who covered the day before" could see it. This
  //    file counts the member's terms on the seat, so V5 catches it first. ▶ Which gate a tamper
  //    reaches is a property of the FILE, not of the fault — it has to be re-measured per file
  //    rather than copied across from the last one.
  //
  // ⚠ V3 is blind to this by construction: it joins the old term on expect_holder, so a row that
  //   is no longer theirs produces nothing to compare and the gate passes over an empty set.
  //   V4 is blind too — the row count does not move.
  P: () => sub(POST, `-- TAMPER P — the closed term belongs to someone else. V3 and V4 are both blind.
UPDATE essentials.office_terms SET politician_id = (
         SELECT p.id FROM essentials.politicians p
          WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t2
                             WHERE t2.office_id = ${OFFICE}::uuid AND t2.politician_id = p.id)
          ORDER BY p.id LIMIT 1)
 WHERE office_id = ${OFFICE}::uuid AND term_end = DATE '2026-12-10';

${POST}`, 'the post-verify block'),

  // Q → the incumbency guard's anti-vacuity arm. An empty scope passes the whole gate silently,
  // and a mis-pointed plan table looks exactly like "nobody I touched has run recently".
  // ▶ Against production the real plan reports "1 planned, 1 with a race row in the last year".
  Q: () => sub(`  SELECT politician_id FROM cc0564_seatings
  UNION
  SELECT expect_holder FROM cc0564_seatings;`,
               `  SELECT politician_id FROM cc0564_seatings WHERE false;`,
               'the incumbency plan table'),
};

// ⚠ GATES WITH NO CONTROL OF THEIR OWN, AND WHY — shadowed, not neglected.
//
//   P10 (a term already starting on the handover day) is SHADOWED BY A CONSTRAINT. The sitting
//   member's open-ended term covers 2026-12-11, so any second term starting that day overlaps it
//   and dies on office_terms_no_overlap; closing his term first trips P9 instead.
//
//   V6 (exactly one term covers the handover day) is SHADOWED BY V2 AND THE SAME CONSTRAINT.
//   Removing the written term is tamper M, which V2 asks about first; adding a second covering
//   term cannot be built.
//
//   V7 (the day before is covered) is SHADOWED BY V3 AND V5. Moving the old term's end is tamper
//   N (V3); reassigning it is tamper P, which V5 now catches first. In CC_0563 that same fault
//   reached V6 because that file had no term-count gate — see tamper P.
//
//   The incumbency guard's DRIFT arm cannot be tripped from this file. The member is RE-ELECTED
//   and his 2022 term is closed at 2026-12-10, so it still covers the 2026-11-03 election both
//   before and after; to create drift a written date would have to cross the election day, and
//   every route there overlaps a term or trips P8 or P9. Control Q tests the half that can be
//   tested — that the gate is reading rows at all.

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
