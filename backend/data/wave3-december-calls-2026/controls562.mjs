// Build one tampered variant of CC_0562 and ASSERT THE FAULT IS PRESENT before it is run.
//
// 🔴 IT TAMPERS THE *REHEARSAL* VARIANT, NOT THE FILE ITSELF, AND THAT IS NOT A SHORTCUT.
//    CC_0562's interlock reads CURRENT_DATE and refuses until 2026-12-11 — correctly, and it was
//    watched doing so against production on 2026-12-01. But a file that refuses at P3 tests
//    nothing behind P3, so every other gate would stay unproven until the morning it runs, which
//    is the one morning nobody wants to be debugging it. The rehearsal moves the clock and
//    changes nothing else. ▶ P3 therefore has no planted control and needs none: its control is
//    the live run, and the message it printed is in NOTES.md.
//
// 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS.
// 🔴 CC_0561 IS THIS FILE WITH THREE CONSTANTS CHANGED — the date, the count and the digest — so
//    this suite is evidence about both. That is stated rather than implied, because it is the
//    kind of claim that rots the moment somebody edits one of the two.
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

const PRE = 'DO $cc0562$';
const POST = 'DO $cc0562v$';
const ONE = `(SELECT office_id FROM cc0562_sel ORDER BY office_id LIMIT 1)`;
// 🔴 AND ONE THAT IS THE ONLY OFFICE IN ITS DISTRICT. Sixteen of the seventeen are, but the
//    lowest office id happens to be a LENNOX chair, and Lennox is a five-seat board — so a
//    tamper aimed at V4's dead-district predicate was covered by Lennox's four other members
//    and fired nothing at all. A control that picks an arbitrary row picks the wrong one.
const ONE_ALONE = `(SELECT s.office_id FROM cc0562_sel s
    WHERE (SELECT count(*) FROM essentials.offices o2 WHERE o2.district_id = s.district_id) = 1
    ORDER BY s.office_id LIMIT 1)`;

const VARIANTS = {
  // A — 🔴 THE SELECTION WIDENS WITHOUT ANYBODY TOUCHING THIS FILE. The set is DERIVED, so a
  // seat flagged vacant by somebody else between writing and applying walks straight in. Flag
  // one more office that already has a 2026-12-11 term and the count and digest must both move.
  A: () => sub('CREATE TEMP TABLE cc0562_sel', `-- TAMPER A — a seat flagged by somebody else joins the derived selection.
UPDATE essentials.offices SET is_vacant = true
 WHERE id = (SELECT o.id FROM essentials.offices o
               JOIN essentials.office_terms t ON t.office_id = o.id
              WHERE t.term_start = DATE '2026-12-11' AND NOT o.is_vacant
              ORDER BY o.id LIMIT 1);

CREATE TEMP TABLE cc0562_sel`, 'the selection table'),

  // B — the file has already run, or somebody else cleared a flag. 🔴 P2 is asked BEFORE P3 for
  // exactly this reason: with the flag already down the row leaves the selection, and every
  // later gate would pass on a smaller set while the operator saw green.
  // ⚠ So this tamper also shrinks the selection — which is why P1's digest fires first, and
  //   that is the honest result: the pair of gates catches it, P1 before P2.
  B: () => sub(PRE, `-- TAMPER B — one flag is already down before the file runs.
UPDATE essentials.offices SET is_vacant = false WHERE id = ${ONE};

${PRE}`, 'the pre-flight block'),

  // D — a seat is held under a term that does not begin on this file's day. P3 still passes
  // (a term from 12-10 covers 12-11), so only P4's date-and-mix check can see it. ⚠ That mix —
  // CC_0434=6 CC_0456=6 CC_0559=5 — is the whole finding of this file: the ledger counted two
  // of the three waves.
  D: () => sub(PRE, `-- TAMPER D — one seat's term starts a day early. P3 passes; P4 must refuse.
UPDATE essentials.office_terms SET term_start = DATE '2026-12-10'
 WHERE office_id = ${ONE} AND term_start = DATE '2026-12-11';

${PRE}`, 'the pre-flight block'),

  // F — 🔴 A FLAG CLEARED OUTSIDE THIS FILE'S SCOPE, which is the CC_0434 regression itself.
  // Planted after the write on an office this file never selected, so nothing narrower than
  // V2's repo-wide delta can see it.
  F: () => sub(POST, `-- TAMPER F — clear a flag OUTSIDE the selection. Only V2's repo-wide delta sees it.
UPDATE essentials.offices SET is_vacant = false
 WHERE id = (SELECT id FROM essentials.offices
              WHERE is_vacant AND id NOT IN (SELECT office_id FROM cc0562_sel)
              ORDER BY id LIMIT 1);

${POST}`, 'the post-verify block'),

  // G — `vacant_since` blanked along with the flag. It records when the seat fell empty, which
  // stays true and is the only trace of how long it stood so. V3 must refuse.
  G: () => sub(POST, `-- TAMPER G — blank vacant_since as well. V1 and V2 stay green.
UPDATE essentials.offices SET vacant_since = NULL
 WHERE id IN (SELECT office_id FROM cc0562_sel);

${POST}`, 'the post-verify block'),

  // H — 🔴🔴 THE DEAD_GEOGRAPHY SHAPE, MANUFACTURED AFTER THE WRITE. End one seat's term
  // yesterday: the flag is down, the counts are untouched — so V1, V2 and V3 all stay green —
  // and its district now reads offices > 0, active_holders = 0, vacant_offices = 0. Only V4,
  // which recomputes the master-only gate's own predicate per district, can see it.
  // ⚠ IT PUSHES THE TERM FORWARD RATHER THAN ENDING IT EARLY. Ending it at 2026-12-10 makes
  //   `term_end` precede `term_start`, which the table rejects — a red that tests a constraint
  //   and not this gate. Moving the start to the 20th leaves a legal row that simply does not
  //   cover today, which is the state V4 exists to refuse.
  H: () => sub(POST, `-- TAMPER H — the holder's term has not started yet. No count moves; only V4 sees it.
UPDATE essentials.office_terms SET term_start = DATE '2026-12-20'
 WHERE office_id = ${ONE_ALONE} AND term_start = DATE '2026-12-11';

${POST}`, 'the post-verify block'),
};

const v = VARIANTS[LABEL];
if (!v) throw new Error(`unknown variant ${LABEL} (have ${Object.keys(VARIANTS).join(', ')})`);
v();

if (s === before) throw new Error(`${LABEL}: EDIT DID NOT APPLY — file unchanged`);
if (s.length < 7000) throw new Error(`${LABEL}: result is only ${s.length} bytes — truncated`);
if ((s.match(/^BEGIN;$/gm) || []).length !== 1 || (s.match(/^COMMIT;$/gm) || []).length !== 1) {
  throw new Error(`${LABEL}: not exactly one transaction — the dry-run tool would commit for real`);
}
if (/CURRENT_DATE/.test(s)) throw new Error(`${LABEL}: the clock was not moved — this must tamper the REHEARSAL variant, or P3 refuses and nothing behind it is tested`);
fs.writeFileSync(DEST, s);
console.log(`${LABEL}: fault present (${before.length} -> ${s.length} bytes)`);
