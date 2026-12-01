// Build one tampered variant of CC_0566 and ASSERT THE FAULT IS PRESENT before it is run.
//
// 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS.
// 🔴 EVERY TAMPER IS PLANTED BEFORE THE GATE IT TESTS.
// 🔴 THE DIGEST IS REPINNED WHERE THE TAMPER TOUCHES A HASHED FIELD.
//
// Usage:  node controls566.mjs <LABEL> <src.sql> <dest.sql>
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

const PRE  = 'DO $cc0566p$';
const POST = 'DO $cc0566v$';
const DIGEST = `'7ce35b0c5720c5189c8fb4d057e604be'`;
const RACE = `'5fd9a005-3769-406a-954f-d934c4ed3546'`;

const RC = {
  cutbill:   '275342ca-e66d-4ad5-8b97-9537db6a853e',
  lawrence:  'adf66625-684f-496f-9551-cf9548e53446',
  edwardsen: '1ca7ade9-91d3-41af-bb5e-52afd26c2760',
  pope:      '7872c729-5ccc-4e1f-bd51-070a60d3a469',
};
const OFFICE = {
  cutbill:  '39028c31-c6fa-4734-a78a-d38c135f959d',   // race + statutory date hang off this one
  stein:    '955d90c8-261a-4fa4-b28d-0d37f19d5c79',   // Edwardsen takes this
  lawrence: 'bb531826-b719-4159-b5c8-42735da3c49b',
  lazar:    'f1cccaec-0c97-4717-8c9d-50fc4559df80',   // NOT up, runs to 2028
  menges:   '84953d82-f759-47ef-9c91-378654a533e0',   // NOT up, term is UNDATED (both dates NULL)
};
const POL = { pope: 'c54c1794-160e-433b-81f8-0923f3edcc46' };

const ROWS = {
  [RC.edwardsen]: { outcome: 'won',  la: 11075, vc: 346 },
  [RC.cutbill]:   { outcome: 'won',  la: 14993, vc: 450 },
  [RC.pope]:      { outcome: 'lost', la: 10049, vc: 331 },
  [RC.lawrence]:  { outcome: 'won',  la: 12759, vc: 386 },
};
const repin = (mutate) => {
  const rows = JSON.parse(JSON.stringify(ROWS));
  mutate(rows);
  const input = Object.keys(rows).sort()
    .map((id) => `${id}|${rows[id].outcome}|${rows[id].la}|${rows[id].vc}`).join(',');
  sub(DIGEST, `'${crypto.createHash('md5').update(input, 'utf8').digest('hex')}'`, 'the pinned digest');
};

const ROW_EDW = `'CORAL EDWARDSEN', 11075, 346, 11421, 3, 'won'`;
const ROW_POPE = `'SANDRA POPE',     10049, 331, 10380, 4, 'lost'`;

const VARIANTS = {
  // ─── the count ───────────────────────────────────────────────────────────────────────────

  // A → P1. A vote number edited by hand with the digest left alone.
  A: () => sub(ROW_EDW, `'CORAL EDWARDSEN', 11085, 346, 11431, 3, 'won'`, "Edwardsen's pinned row"),

  // B → P2 (first arm). The board elects two members, not three.
  B: () => sub(PRE, `-- TAMPER B — the race elects two members, not three. P2 must refuse.
UPDATE essentials.races SET seats = 2 WHERE id = ${RACE}::uuid;

${PRE}`, 'the pre-flight block'),

  // C → P2 (second arm). A fifth candidacy appears in OUR table and is not in the selection.
  C: () => sub(PRE, `-- TAMPER C — a fifth candidacy joins the race in our own table.
UPDATE essentials.race_candidates SET race_id = ${RACE}::uuid
 WHERE id = (SELECT id FROM essentials.race_candidates
              WHERE race_id <> ${RACE}::uuid ORDER BY id LIMIT 1);

${PRE}`, 'the pre-flight block'),

  // D → P3. A result is already recorded. ⚠ Sets result_source too, or
  // race_candidates_result_needs_source rejects the tamper and reports a constraint, not a gate.
  D: () => sub(PRE, `-- TAMPER D — a result is already recorded. P3 must refuse to overwrite it.
UPDATE essentials.race_candidates
   SET result = 'lost', result_certainty = 'called', result_source = 'TAMPER D'
 WHERE id = '${RC.edwardsen}'::uuid;

${PRE}`, 'the pre-flight block'),

  // E → P4. 🔴 THE THIRD SEAT GIVEN TO THE FOURTH-PLACE CANDIDATE. Digest repinned so P1 passes
  // and the gate that recomputes the ranks from the votes is actually reached.
  E: () => {
    sub(ROW_EDW, `'CORAL EDWARDSEN', 11075, 346, 11421, 3, 'lost'`, "Edwardsen's pinned outcome");
    sub(ROW_POPE, `'SANDRA POPE',     10049, 331, 10380, 4, 'won'`, "Pope's pinned outcome");
    repin((r) => { r[RC.edwardsen].outcome = 'lost'; r[RC.pope].outcome = 'won'; });
  },

  // F → P5 (second arm). A one-county read dressed as a two-county one: Ventura's slice folded
  // into the Los Angeles column. Combined totals, ranks and winners unchanged, and P5's first
  // arm still closes. Only "both slices must be non-empty" sees it.
  F: () => {
    sub(ROW_EDW, `'CORAL EDWARDSEN', 11421,   0, 11421, 3, 'won'`, "Edwardsen's county split");
    repin((r) => { r[RC.edwardsen].la = 11421; r[RC.edwardsen].vc = 0; });
  },

  // ─── the tenure ──────────────────────────────────────────────────────────────────────────

  // G → P6 (second arm). The body's statutory date moves and this file's seat date does not
  // follow it. ⚠ Only ONE of the five chairs carries a row, so this also proves the gate reads
  // the body rather than each office.
  G: () => sub(PRE, `-- TAMPER G — the body's statutory date is not the day this file seats on.
UPDATE essentials.office_swearing_in SET swearing_in_date = DATE '2026-12-14'
 WHERE office_id = '${OFFICE.cutbill}'::uuid AND basis = 'statute';

${PRE}`, 'the pre-flight block'),

  // H → P6 (first arm). A SECOND statutory date appears on the board, so the body no longer
  // publishes one answer. 🔴 A per-office test cannot see this at all — each office would still
  // agree with its own row.
  H: () => sub(PRE, `-- TAMPER H — a second statutory date on the board. P6's first arm must refuse.
INSERT INTO essentials.office_swearing_in
       (office_id, election_date, swearing_in_date, basis, rule_id, authority, source)
VALUES ('${OFFICE.lawrence}'::uuid, DATE '2026-11-03', DATE '2026-12-07', 'statute',
        'tamper-h', 'TAMPER H', 'TAMPER H');

${PRE}`, 'the pre-flight block'),

  // I → P7. A sixth Board Member row joins the board, so "three of five are up" no longer holds.
  I: () => sub(PRE, `-- TAMPER I — a sixth office joins the board. P7 must refuse.
UPDATE essentials.offices
   SET district_id = (SELECT district_id FROM essentials.offices WHERE id = '${OFFICE.cutbill}'::uuid)
 WHERE id = (SELECT id FROM essentials.offices
              WHERE district_id IS DISTINCT FROM
                    (SELECT district_id FROM essentials.offices WHERE id = '${OFFICE.cutbill}'::uuid)
                AND NOT is_vacant
              ORDER BY id LIMIT 1);

${PRE}`, 'the pre-flight block'),

  // J → P8. Seat the DEFEATED candidate into the one free chair. ⚠ Sandra Pope is a real
  // candidate on the real ballot, so nothing upstream of P8 has reason to object.
  J: () => sub(`'955d90c8-261a-4fa4-b28d-0d37f19d5c79'::uuid, '58cb4afb-4ad1-4b21-b789-c62f25cd7c4f'::uuid,`,
               `'955d90c8-261a-4fa4-b28d-0d37f19d5c79'::uuid, '${POL.pope}'::uuid,`,
               "Coral Edwardsen's seating"),

  // K → P9 (first arm). A named predecessor no longer holds an open term.
  K: () => sub(PRE, `-- TAMPER K — a named predecessor no longer holds an open term.
UPDATE essentials.office_terms SET term_end = DATE '2026-11-30'
 WHERE office_id = '${OFFICE.stein}'::uuid AND term_end IS NULL;

${PRE}`, 'the pre-flight block'),

  // L → P9 (the derivation). 🔴 allow_reelect HARD-CODED true, which is what disarms the guard on
  // the one chair that DOES change hands — Edwardsen would be re-seated into Stein's chair with
  // seat_officeholder's refusal switched off.
  L: () => sub(`       (och.politician_id IS NOT DISTINCT FROM x.politician_id) AS allow_reelect`,
               `       true AS allow_reelect`,
               'the allow_reelect derivation'),

  // M → P9 (the elimination arm). 🔴🔴 THE ARM THAT KEEPS RULE 2 HONEST. Elimination is only a
  // FACT while exactly one newcomer arrives; with two, which chair each takes stops being
  // forced and would need the declared pairing rule and a header that says it is unsourced.
  // Relabel one re-election as a newcomer and the count becomes 2 — nothing else moves.
  M: () => sub(`     '60f3632e-892a-4c7a-bd10-92994858eaa1'::uuid, 're-elected-keeps-chair'),`,
               `     '60f3632e-892a-4c7a-bd10-92994858eaa1'::uuid, 'sole-newcomer-by-elimination'),`,
               "Cutbill's seating basis"),

  // ─── after the write ─────────────────────────────────────────────────────────────────────

  // N → V1. A recorded result is undone after the write.
  N: () => sub(POST, `-- TAMPER N — a recorded result is undone after the write. Only V1 sees it.
UPDATE essentials.race_candidates
   SET result = NULL, result_certainty = NULL, result_source = NULL
 WHERE id = '${RC.pope}'::uuid;

${POST}`, 'the post-verify block'),

  // O → V2. One of the three written terms is deleted.
  O: () => sub(POST, `-- TAMPER O — a term this file just wrote is deleted.
DELETE FROM essentials.office_terms
 WHERE office_id = '${OFFICE.stein}'::uuid AND term_start = DATE '2026-12-11';

${POST}`, 'the post-verify block'),

  // P → V3. A predecessor is closed a day EARLY, leaving a one-day gap. ⚠ Early and not late: a
  // term_end on or after the handover overlaps the new term and dies on office_terms_no_overlap,
  // which tests a constraint and not this gate (the CC_0560 finding).
  P: () => sub(POST, `-- TAMPER P — a predecessor ends a day early, leaving the chair empty on 2026-12-10.
UPDATE essentials.office_terms SET term_end = DATE '2026-12-09'
 WHERE office_id = '${OFFICE.stein}'::uuid AND term_end = DATE '2026-12-10';

${POST}`, 'the post-verify block'),

  // Q → V4. 🔴 A VACANCY FLAG MOVED OUTSIDE THIS FILE'S SCOPE — the CC_0434 regression.
  Q: () => sub(POST, `-- TAMPER Q — flag an unrelated office vacant. Only V4's repo-wide delta sees it.
UPDATE essentials.offices SET is_vacant = true
 WHERE id = (SELECT id FROM essentials.offices WHERE NOT is_vacant ORDER BY id LIMIT 1);

${POST}`, 'the post-verify block'),

  // R → V5. 🔴🔴 THE UNDATED CHAIR. Linda Menges is not up and her term carries NULL in BOTH
  // date columns. Give it a start date: no count moves anywhere — same rows, same flags, the
  // three seated chairs untouched — and she is still the holder, so V6 and V7 are satisfied too.
  // ▶ Only V5's before/after comparison can see it, AND ONLY BECAUSE IT USES
  //   `IS NOT DISTINCT FROM`: written with `=`, the NULL would never have matched in the first
  //   place, the gate would have counted 1 of 2 on a clean run, and the file would fail for a
  //   reason that has nothing to do with the fault.
  R: () => sub(POST, `-- TAMPER R — the UNDATED chair that is not up quietly gains a start date. No count moves.
UPDATE essentials.office_terms SET term_start = DATE '2026-12-11'
 WHERE office_id = '${OFFICE.menges}'::uuid AND term_start IS NULL;

${POST}`, 'the post-verify block'),

  // S → the incumbency guard's anti-vacuity arm. An empty scope passes the gate silently.
  // ▶ Against production the real plan reports "4 planned, 3 with a race row in the last year" —
  //   the fourth is Lesli Stein, who did not stand for re-election.
  S: () => sub(`  SELECT politician_id FROM cc0566_seatings
  UNION
  SELECT expect_holder FROM cc0566_seatings;`,
               `  SELECT politician_id FROM cc0566_seatings WHERE false;`,
               'the incumbency plan table'),
};

// ⚠ GATES WITH NO CONTROL OF THEIR OWN, AND WHY — shadowed, not neglected.
//
//   P4's TIE arm and its "exactly 3 winners" arm are SHADOWED BY ITS OWN FIRST ARM: making two
//   totals equal changes a computed rank, and changing a winner count changes an outcome.
//
//   P10 is SHADOWED BY A CONSTRAINT. Every way to give one of these chairs a second term
//   starting 2026-12-11 overlaps the sitting member's open term and dies on
//   office_terms_no_overlap; closing that term first trips P9 instead.
//
//   V6 (all five chairs covered on the handover day) and V7 (nobody holds two) are SHADOWED BY
//   V2 AND V5. Breaking coverage on a seated chair means removing its written term (tamper O,
//   V2); breaking it on a chair that is not up means editing that term (tamper R, V5). V6 is
//   kept because it is the gate that states what the NULL-safe comparison is FOR — see the
//   header: a bare `term_start <= D` would call Linda Menges's undated chair uncovered.
//
//   The incumbency guard's DRIFT arm cannot be tripped from this file. Every term it closes ends
//   2026-12-10, five weeks AFTER the election, so no row gains or loses cover of 2026-11-03.
//   Control S tests the half that can be tested — that the gate is reading rows at all.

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
