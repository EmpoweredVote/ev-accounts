// Build one tampered variant of the CC_0558 + CC_0559 harness and ASSERT THE FAULT IS PRESENT.
//
// 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS:
//    dry-run-migration.mjs reports DRY RUN OK on a 0-byte file, because an empty migration
//    passes every gate it does not contain.
// 🔴 THE REPLACEMENT IS A FUNCTION, NEVER A STRING — in String.replace a `$$` in the replacement
//    is an escape for a single `$`, so an edit touching a dollar-quoted block silently emits `$`
//    and the file dies on a syntax error before reaching its gate.
// 🔴 TWO VARIANTS RECOMPUTE CC_0558's PINNED DIGEST ON PURPOSE. P1 hashes rc_id|outcome|votes,
//    so any tamper to those three is caught by P1 and the gates behind it are never reached —
//    P1 firing would look like success while P3 and P7 stayed untested. Recomputing the digest
//    is the realistic failure anyway: a plan rebuilt from a wrong input carries a digest that
//    agrees with it.
//
// Usage: node controls558-559.mjs <LABEL> <harness.sql> <out.sql>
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

const ROW = /^ {2}\('([^']*)', '([0-9a-f-]{36})'::uuid, '([0-9a-f-]{36})'::uuid, '((?:[^']|'')*)', (\d+), (\d+), '(won|lost)'\)/gm;
const rows = () => [...before.matchAll(ROW)].map((m) => ({ line: m[0], district: m[1], race: m[2], rc: m[3], name: m[4], votes: +m[5], rank: +m[6], outcome: m[7] }));

/** Recompute CC_0558's P1 digest over the CURRENT text of s, and pin it. */
const repinDigest = () => {
  const now = [...s.matchAll(ROW)].map((m) => `${m[3]}|${m[7]}|${m[5]}`);
  if (now.length !== 168) throw new Error(`${LABEL}: ${now.length} result rows after the edit, expected 168`);
  const d = crypto.createHash('md5').update(now.sort().join('\n')).digest('hex');
  const n0 = s.split('0be4376d6254001a74a8d5fffbb63288').length - 1;
  if (n0 !== 2) throw new Error(`${LABEL}: the pinned digest appears ${n0} times, expected 2 — the test and its own message`);
  s = s.split('0be4376d6254001a74a8d5fffbb63288').join(d);
};

const POST558 = 'DO $cc0558v$';
const POST559 = 'DO $cc0559v$';

const VARIANTS = {
  // ── CC_0558 ──────────────────────────────────────────────────────────────────────────────
  // A — drop one pinned candidacy. The count and the digest must both stop matching.
  A: () => { const r = rows().find((x) => x.outcome === 'lost'); sub(`${r.line},\n`, '', 'a losing candidacy row'); },

  // B — 🔴🔴 THE ONE THAT MATTERS MOST. Record a loser as a winner. The digest is repinned so
  // P1 cannot shadow it: this is a plan rebuilt from a wrong input, which is the real failure.
  // P3 re-derives every outcome from the votes and must refuse.
  B: () => {
    const byRace = {};
    for (const r of rows()) (byRace[r.race] ??= []).push(r);
    const race = Object.values(byRace).find((g) => g.length > 2 && g.some((x) => x.outcome === 'lost'));
    const loser = race.find((x) => x.outcome === 'lost');
    sub(loser.line, loser.line.replace("'lost')", "'won')"), 'a losing row, promoted to won');
    repinDigest();
  },

  // C — the rank column stops being the order of the votes. ⚠ The digest does NOT cover rank,
  // so this reaches P4 with no help: a plan whose ranks were pasted from another sort order.
  C: () => {
    const byRace = {};
    for (const r of rows()) (byRace[r.race] ??= []).push(r);
    const race = Object.values(byRace).find((g) => g.length > 2);
    sub(race[0].line, race[0].line.replace(`, ${race[0].votes}, ${race[0].rank}, `, `, ${race[0].votes}, ${race[0].rank + 1}, `), 'the first row of a race, given the wrong rank');
  },

  // D — an id pasted against the wrong line: swap two candidacies' ids inside one race. The
  // votes and outcomes are untouched, so only P7's name check can see it. Digest repinned.
  D: () => {
    const byRace = {};
    for (const r of rows()) (byRace[r.race] ??= []).push(r);
    const g = Object.values(byRace).find((x) => x.length > 1);
    sub(g[0].line, g[0].line.replace(g[0].rc, '@@TMP@@'), 'the first row of a race');
    sub(g[1].line, g[1].line.replace(g[1].rc, g[0].rc), 'the second row of the same race');
    sub('@@TMP@@', g[1].rc, 'the swapped id placeholder');
    repinDigest();
  },

  // E — 🔴 A HELD CONTEST GAINS A RESULT AFTER THE WRITE. Lynwood Unified is two votes apart and
  // is a recount candidate; nothing in the plan table mentions it, so only V4's repo-level check
  // of the eleven held districts can see this. Planted after the write so no pre-flight shadows it.
  E: () => sub(POST558, `-- TAMPER E — record a result in a HELD contest. Only V4 can see it.
UPDATE essentials.race_candidates rc SET result = 'won', result_certainty = 'certified',
       result_source = 'TAMPER E'
 WHERE rc.id = (SELECT rc2.id FROM essentials.race_candidates rc2
                  JOIN essentials.races r ON r.id = rc2.race_id
                  JOIN essentials.offices o ON o.id = r.office_id
                  JOIN essentials.districts d ON d.id = o.district_id
                 WHERE d.label = 'Lynwood Unified Board' LIMIT 1);

${POST558}`, "CC_0558's post-verify block"),

  // ── CC_0559 ──────────────────────────────────────────────────────────────────────────────
  // F — a pinned at-large chair moved to another office of the same body. The count stays 82,
  // so only the digest can see it. (Baldwin Park's two chairs, swapped onto one id.)
  F: () => sub("('6b7cb763-e449-4d4c-84b6-1ebc24e0d402'::uuid, '9415a392-c980-4e48-9082-a393e3277c2a'::uuid",
               "('c0073f71-0d2c-4a16-a9db-1427978c5bae'::uuid, '9415a392-c980-4e48-9082-a393e3277c2a'::uuid",
               "Baldwin Park's pinned newcomer chair"),

  // G — 🔴🔴 THE BOOKLET'S ANSWER, CONTRADICTED. Name a different departing member for a chair.
  // The office and the winner are untouched, so the digest is unchanged and P1 cannot shadow it;
  // P4 must refuse rather than seat a newcomer into a chair somebody else is sitting in.
  // Yvonne S. Juarez is Baldwin Park's 2024 cohort and is NOT up — the plausible wrong answer.
  G: () => sub("'at-large-new', '3f02aa66-cbd1-4c67-a8a4-be3f7bc8c516'::uuid",
               "'at-large-new', '823e3738-4ec6-4ab2-aac8-e55dd737a93d'::uuid",
               "the expected departing holder of Baldwin Park's newcomer chair"),

  // H — a predecessor closed a day early, leaving the chair empty on the handover day itself.
  // 🔴 A GAP VIOLATES NO CONSTRAINT, which is the whole reason V2 asks for the day before rather
  //    than for "no overlap": `office_terms_no_overlap` already forbids an overlap, so a gate
  //    written that way could never fire (the CC_0557 finding). V1 stays green.
  // ⚠ ALL THREE POST-WRITE TAMPERS ARE PLANTED AT THE SAME ANCHOR, IMMEDIATELY BEFORE THE
  //   POST-VERIFY BLOCK, AND THAT IS THE POINT. The first attempt put each one next to the gate
  //   it was meant to test — H beside V3, I beside V4 — and both runs came back DRY RUN OK,
  //   because the gates above them had already executed. A tamper planted after the gate it
  //   targets tests nothing and reads as a pass. ▶ Plant before the whole block; the gates then
  //   run in order and the FIRST one that can see the fault is the one that fires.
  H: () => sub(POST559, `-- TAMPER H — close a predecessor a day early. Violates no constraint; V1 stays green.
UPDATE essentials.office_terms t SET term_end = t.term_end - 1
 WHERE t.office_id = (SELECT s.office_id FROM cc0559_seatings s
                        JOIN essentials.offices o ON o.id = s.office_id
                       WHERE NOT o.is_vacant ORDER BY s.office_id LIMIT 1)
   AND t.term_end IS NOT NULL;

${POST559}`, "CC_0559's post-verify block"),

  // I — 🔴 THE CC_0434 REGRESSION, REPO-WIDE. That file cleared `is_vacant` across "every office
  // this migration touched" and fired a new DEAD_GEOGRAPHY bucket in a master-only gate within
  // minutes. Planted on an office this file never touches, so nothing narrower than V3's
  // repo-wide count can see it.
  I: () => sub(POST559, `-- TAMPER I — clear a flag OUTSIDE this file's scope. Only V3's repo-wide count sees it.
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL
 WHERE id = (SELECT id FROM essentials.offices WHERE is_vacant
               AND id NOT IN (SELECT office_id FROM cc0559_seatings) ORDER BY id LIMIT 1);

${POST559}`, "CC_0559's post-verify block"),

  // J — one of the 82 written terms removed after the write. Proves V1 counts the rows that are
  // really there rather than the rows it planned. ⚠ It must not also trip V2: deleting the NEW
  // term leaves the predecessor closed at seat_date - 1, so V2's day-before arm stays green.
  J: () => sub(POST559, `-- TAMPER J — delete one term this file just wrote. V1 must catch it first.
DELETE FROM essentials.office_terms t
 USING cc0559_seatings s
 WHERE t.office_id = s.office_id AND t.term_start = s.seat_date
   AND s.office_id = (SELECT office_id FROM cc0559_seatings ORDER BY office_id LIMIT 1);

${POST559}`, "CC_0559's post-verify block"),
};

const v = VARIANTS[LABEL];
if (!v) throw new Error(`unknown variant ${LABEL} (have ${Object.keys(VARIANTS).join(', ')})`);
v();

if (s === before) throw new Error(`${LABEL}: EDIT DID NOT APPLY — file unchanged`);
if (s.length < 60000) throw new Error(`${LABEL}: result is only ${s.length} bytes — truncated`);
if ((s.match(/^BEGIN;$/gm) || []).length !== 1 || (s.match(/^COMMIT;$/gm) || []).length !== 1) {
  throw new Error(`${LABEL}: not exactly one transaction — the dry-run tool would commit for real`);
}
fs.writeFileSync(DEST, s);
console.log(`${LABEL}: fault present (${before.length} -> ${s.length} bytes)`);
