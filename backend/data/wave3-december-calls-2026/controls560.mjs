// Build one tampered variant of CC_0560 and ASSERT THE FAULT IS PRESENT before it is run.
//
// 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS:
//    dry-run-migration.mjs reports DRY RUN OK on a 0-byte file.
// 🔴 THE REPLACEMENT IS A FUNCTION, NEVER A STRING — `$$` in a replacement string is an escape,
//    so an edit near a dollar-quoted block silently emits `$` and the file dies on a syntax
//    error before reaching its gate.
// 🔴 A TAMPER PLANTED AFTER THE GATE IT TESTS TESTS NOTHING AND READS AS A PASS. CC_0559's suite
//    paid for that twice: two variants sat beside the gate they targeted, the gates above them
//    had already run, and both came back DRY RUN OK. Post-write tampers here go in ONE place,
//    before the whole post-verify block, and the first gate that can see the fault fires.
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
const all = (find, repl, what) => {
  const n = s.split(find).length - 1;
  if (n === 0) throw new Error(`${LABEL}: anchor NOT FOUND — ${what}`);
  s = s.split(find).join(repl);
};

const PRE = 'DO $cc0560$';        // before the pre-flight block
const POST = 'DO $cc0560v$';      // before the post-verify block
const TA6 = "'ac301f6b-030f-4f0e-a8c5-5441df45648c'::uuid";
const TA5 = "'f68894d0-0cc1-4829-8ce6-9a25c5772e00'::uuid";
const COPLAND = 'b3878eff-8a74-4b63-b945-5970c668da7d';

const VARIANTS = {
  // A — 🔴🔴 THE ONE THIS FILE EXISTS FOR. Remove Area 6's elected successor, so seating Copland
  // into Area 5 would leave Area 6 with nobody. That is the CC_0434 shape — a district with no
  // active holder and no vacant office is verbatim DEAD_GEOGRAPHY in a MASTER-ONLY gate, which
  // fails the next person's PR. P6's second arm must refuse.
  A: () => sub(PRE, `-- TAMPER A — Area 6 loses its elected successor. Seating Area 5 would empty it.
DELETE FROM essentials.office_terms
 WHERE office_id = ${TA6} AND term_start = DATE '2026-12-11';

${PRE}`, "the pre-flight block"),

  // B — the other half of the same gate: Copland's Area 6 term does not end the day before.
  // Closed EARLY rather than late, because closing it late would overlap Ware's term and die on
  // `office_terms_no_overlap` — a red that tests the constraint and not this file.
  B: () => sub(PRE, `-- TAMPER B — Copland's Area 6 term ends on the wrong day. Violates no constraint.
UPDATE essentials.office_terms SET term_end = DATE '2026-12-05'
 WHERE office_id = ${TA6} AND politician_id = '${COPLAND}'::uuid;

${PRE}`, "the pre-flight block"),

  // C — the file names a different person. 🔴 Not a nonsense id: Narcis Brasov is the sitting
  // member of the very seat being filled, which is the plausible wrong answer — a reader who
  // confused "departing" with "arriving" would write exactly this.
  C: () => all(COPLAND, 'e0f9b398-4e30-463b-9a5c-2436a5d1c325', "every reference to Copland's person id"),

  // D — a result appears on a CANCELLED election. There was no contest, so `result` must stay
  // NULL; P2 refuses. ⚠ `result_source` is set too, because `race_candidates_result_needs_source`
  // would otherwise reject the tamper itself and report a constraint instead of the gate —
  // CC_0559's C11/C19 lesson, where two controls came back as unparsed green reds.
  D: () => sub(PRE, `-- TAMPER D — record a winner on a cancelled election.
UPDATE essentials.race_candidates
   SET result = 'won', result_certainty = 'certified', result_source = 'TAMPER D'
 WHERE id = '2dbb3828-de12-48ee-89b7-dce0353001f9'::uuid;

${PRE}`, "the pre-flight block"),

  // E — 🔴 THE Educ. Code 5328 LIMB. Widen the seat count and the statute has the GOVERNING BOARD
  // appoint somebody our data cannot name. P3 must stop rather than seat the sole nominee into a
  // board that was entitled to choose.
  E: () => sub(PRE, `-- TAMPER E — two seats, one nominee: the board-appoints limb.
UPDATE essentials.races SET seats = 2
 WHERE id = '54551805-69a3-4333-a3d2-23dd8306059a'::uuid;

${PRE}`, "the pre-flight block"),

  // F — the departing member named by the file is not the one in the seat. P5 must refuse rather
  // than close a term belonging to somebody this file never looked at.
  F: () => all("'e0f9b398-4e30-463b-9a5c-2436a5d1c325'::uuid",
               "'02e76657-fd42-438d-80b3-583ebd5a54dd'::uuid",
               "every reference to the departing holder's id"),

  // G — a predecessor closed a day early, leaving the seat empty on the handover day itself.
  // 🔴 A GAP VIOLATES NO CONSTRAINT, which is why V2 asks for the day before rather than for
  //    "no overlap": the EXCLUDE constraint already forbids an overlap, so a gate written that
  //    way could never fire. V1 stays green — the new term is present and correct.
  G: () => sub(POST, `-- TAMPER G — close Brasov a day early. V1 stays green; V2 must refuse.
UPDATE essentials.office_terms SET term_end = DATE '2026-12-09'
 WHERE office_id = ${TA5} AND politician_id = 'e0f9b398-4e30-463b-9a5c-2436a5d1c325'::uuid;

${POST}`, "the post-verify block"),

  // H — 🔴🔴 THE REGRESSION ITSELF, ON A SEAT THIS FILE NEVER TOUCHES. Empty Trustee Area 3 after
  // the write. Nothing in the pre-flight looks there and V1 and V2 are about Area 5, so only
  // V3's whole-board check can see a district left with an uncovered seat.
  H: () => sub(POST, `-- TAMPER H — empty a DIFFERENT area of the same board. Only V3 can see it.
DELETE FROM essentials.office_terms t
 USING essentials.offices o, essentials.districts d
 WHERE t.office_id = o.id AND o.district_id = d.id
   AND d.label = 'Norwalk-La Mirada Unified School Board - Trustee Area 3'
   AND (t.term_end IS NULL OR t.term_end >= DATE '2026-12-11');

${POST}`, "the post-verify block"),

  // I — 🔴 the CC_0434 regression repo-wide: an `is_vacant` flag cleared outside this file's
  // scope. Planted on an office this file never touches, so nothing narrower than V6's
  // repo-wide count can see it.
  I: () => sub(POST, `-- TAMPER I — clear a flag OUTSIDE this file's scope. Only V6's repo-wide count sees it.
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL
 WHERE id = (SELECT id FROM essentials.offices WHERE is_vacant ORDER BY id LIMIT 1);

${POST}`, "the post-verify block"),

  // J — the term this file just wrote, removed. Proves V1 reads the row that is really there
  // rather than the one it planned. ⚠ It also empties Area 5, so V3 would catch it too — V1
  // runs first, which is the point of planting every post-write tamper in one place.
  J: () => sub(POST, `-- TAMPER J — delete the term this file just wrote.
DELETE FROM essentials.office_terms
 WHERE office_id = ${TA5} AND term_start = DATE '2026-12-11';

${POST}`, "the post-verify block"),
};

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
