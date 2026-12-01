// Build one tampered variant of CC_0557 and ASSERT THE FAULT IS PRESENT before it is run.
//
// 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS:
//    dry-run-migration.mjs reports DRY RUN OK on a 0-byte file, because an empty migration
//    passes every gate it does not contain.
// 🔴 THE REPLACEMENT IS A FUNCTION, NEVER A STRING — in String.replace a `$$` in the
//    replacement is an escape for a single `$`, so an edit touching a dollar-quoted block
//    silently emits `$` and the file dies on a syntax error before reaching its gate.
// 🔴 EACH VARIANT CHANGES EXACTLY ONE THING THE SUITE CAN SEE, and the table at the bottom of
//    APPOINTEES.md records WHICH GATE each one fired on. "It went red" is not the result.
import fs from 'node:fs';

const [LABEL, SRC, DEST] = process.argv.slice(2);
const before = fs.readFileSync(SRC, 'utf8');
let s = before;

const sub = (find, repl, what) => {
  const n = s.split(find).length - 1;
  if (n === 0) throw new Error(`${LABEL}: anchor NOT FOUND — ${what}`);
  if (n > 1) throw new Error(`${LABEL}: anchor occurs ${n} times — ${what}`);
  s = s.replace(find, () => repl);
};

const POSTVERIFY = '-- ─── Post-verify ──';

const VARIANTS = {
  // A — 🔴🔴 THE ONE THAT MATTERS MOST. P5 is the only gate standing behind the booklet, which is
  // the only source for which seat each newcomer takes. Name the wrong departing member and the
  // file must refuse rather than seat Marisa Kelly into a chair Joshua Sung is sitting in.
  // Joshua Sung is San Marino's 2024 cohort and is NOT up — exactly the plausible wrong answer.
  // ⚠ It changes no plan row, so P1's digest cannot shadow it.
  A: () => sub(
    "('8d5f8036-a69b-469e-92cb-8b50995f0874'::uuid, 'Joanna Lam')",
    "('8d5f8036-a69b-469e-92cb-8b50995f0874'::uuid, 'Joshua Sung')",
    "P5's expected departing holder for the San Marino seat"),

  // B — the pinned selection. Drop one re-elected member from the derivation; the count and the
  // digest must both stop matching. Proves P1 reads the rows it actually built, not a constant.
  // 🔴 THE EXCLUSION MUST NAME SOMEBODY WHO IS REALLY IN THE SELECTION, or the edit applies
  //    cleanly, creates no fault, and prints DRY RUN OK — the B-variant mistake from CC_0456.
  //    Eugene Krank is one of the seven `keeps-own-seat` rows, checked against production.
  B: () => sub(
    '    JOIN essentials.offices held ON held.id = och.office_id AND held.district_id = n.district_id',
    "    JOIN essentials.offices held ON held.id = och.office_id AND held.district_id = n.district_id\n   WHERE n.politician_id <> '43667ed4-9a14-5c58-a2ae-d6667f241ba6'::uuid -- TAMPER B: drop Eugene Krank",
    'the keeps-own-seat derivation'),

  // C — 🔴 `p_allow_reelection` GLOBALLY TRUE. The shape of the mistake worth catching: it looks
  // harmless, it makes the file "work", and it disarms the helper's own refusal on all 12 rows,
  // including the five seats that CHANGE HANDS, where that refusal is the guard.
  // ⚠ allow_reelect is not in P1's digest, so P1 cannot shadow this.
  C: () => sub(
    '       (och.politician_id IS NOT DISTINCT FROM x.politician_id) AS allow_reelect',
    '       true AS allow_reelect -- TAMPER C',
    'the per-row allow_reelect derivation'),

  // D — 🔴🔴 THE Educ. Code 5328 LIMB ITSELF. If a board has FEWER nominees than seats, the
  // statute has the GOVERNING BOARD appoint, and the appointee is not in our data — so this file
  // must not seat it. Widening the seat count by one simulates exactly that, and it touches no
  // plan row, so P1, P2 and P3 all pass and P4 is reached.
  // ⚠ This is the arm that would have mattered at Azusa, where two of our candidates stood for
  //   one seat and the county still cancelled for insufficiency.
  D: () => sub(
    'SELECT brd.district_id, r.id AS race_id, r.seats, s.swearing_in_date AS seat_date',
    'SELECT brd.district_id, r.id AS race_id, r.seats + 1 AS seats, s.swearing_in_date AS seat_date -- TAMPER D',
    "the board CTE's seat count"),

  // E — 🔴 THE CC_0434 REGRESSION, REPO-WIDE. That file cleared `is_vacant` across "every office
  // this migration touched" and fired a new DEAD_GEOGRAPHY bucket in a master-only gate within
  // minutes. Planted AFTER the write so no pre-flight can shadow it, and on Altadena Library
  // Trustee Area 3 — a vacant office this file never touches, so nothing narrower than V3's
  // repo-wide comparison can see it.
  E: () => sub(
    POSTVERIFY,
    `-- TAMPER E — a flag cleared OUTSIDE this file's scope. Only V3's repo-wide count can see it.
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL
 WHERE id = '6a08d6f1-900c-5675-a346-dbad51c309ea'::uuid;

${POSTVERIFY}`,
    'the post-verify header'),

  // F — a predecessor closed too EARLY, leaving the seat empty between 12-06 and 12-10.
  //
  // 🔴🔴 THE FIRST VERSION OF THIS CONTROL PROVED NOTHING, AND IT IS THE REASON V2 WAS REWRITTEN.
  //    It re-opened Mortara's term (`term_end = NULL`) to make it overlap the handover — and died
  //    on `office_terms_no_overlap`, an EXCLUDE constraint that already forbids any two
  //    overlapping terms on one office. The dry run went red, which looks like a working control,
  //    but V2 was never reached: the gate as written could not fire at all. ▶ The exclusion
  //    constraint shadows your own gates — root CLAUDE.md says so, and it cost this file a gate.
  //
  // A gap violates no constraint, so this one reaches V2. V1 stays green: the twelve new terms
  // are all present and correct, which is exactly why V1 cannot stand in for V2.
  F: () => sub(
    POSTVERIFY,
    `-- TAMPER F — close a predecessor five days early. Violates no constraint; V1 stays green.
UPDATE essentials.office_terms SET term_end = DATE '2026-12-05'
 WHERE office_id = 'a9d13bfa-b87d-4484-a696-43c5fd555010'::uuid
   AND politician_id = '9fa27bc9-c6a3-5e43-a632-560280f3ae56'::uuid;

${POSTVERIFY}`,
    'the post-verify header'),

  // G — one of the twelve written terms removed after the write. Proves V1 counts the rows that
  // are really there rather than the rows it planned. ⚠ It must not also trip V2: deleting the
  // NEW term leaves the predecessor correctly closed, so no earlier term overlaps and V2 stays
  // green. That is deliberate — the two gates must be separable.
  G: () => sub(
    POSTVERIFY,
    `-- TAMPER G — delete one of the twelve terms this file just wrote. V2 must stay green.
DELETE FROM essentials.office_terms
 WHERE office_id = '8d5f8036-a69b-469e-92cb-8b50995f0874'::uuid
   AND term_start = DATE '2026-12-11';

${POSTVERIFY}`,
    'the post-verify header'),
};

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
