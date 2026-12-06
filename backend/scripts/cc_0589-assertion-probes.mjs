#!/usr/bin/env node
/**
 * CC_0589 / CC_0590 — gate probes that still work AFTER the migration has been applied.
 *
 * WHY THIS EXISTS, AND WHAT IT IS NOT. `cc_0589-postverify-controls.mjs` tampers the migration's
 * WRITES and re-runs the whole file. That is the stronger test, and it is the one that found two
 * defects in the gate. But it only works while the migration is unapplied: CC_0589's step 0 now
 * refuses ("expected 28 offices on 28 chambers and 28 districts"), so every tamper aborts before
 * reaching the gate, and the script would report 5/5 MISSED for a reason that has nothing to do
 * with the gate. Its recorded output is embedded in its own header.
 *
 * 🔴 FIVE OF CC_0589'S ASSERTIONS HAD NO CONTROL, AND THE RISKIEST WRITE IN THE FILE WAS AMONG
 * THEM — the Ayers/McMath pair, where `seat_officeholder` would have closed Ayers at 2024-07-12 and
 * published her as sitting through a four-month vacancy she did not serve. This file reaches those
 * assertions from the other side: instead of tampering the migration, it perturbs ONE live row
 * inside a transaction, re-runs the migration's OWN post-verify block, requires the stated message,
 * and rolls back. Nothing is written.
 *
 * 🔴 THE GATE UNDER TEST IS EXTRACTED FROM THE MIGRATION FILE AT RUN TIME, never copied here. A
 * copy drifts from the original, and then this passes while production fails — which is worse than
 * having no probe, because you would believe the question had been asked.
 *
 * ⚠ A PROBE THAT DID NOT PERTURB ANYTHING IS A PASS THAT PROVED NOTHING. Every probe asserts its
 * own UPDATE/INSERT touched the expected number of rows before the gate is re-run.
 *
 * Usage, from backend/:
 *   node scripts/cc_0589-assertion-probes.mjs
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const MIGRATION_0589 = 'migrations/CC_0589_marion_superior_court_36_seats.sql';
const MIGRATION_0590 = 'migrations/CC_0590_marion_superior_gary_miller_seat_vacant_2027_01_01.sql';

const OFFICE_AYERS   = '99e50710-11ff-47f8-977d-b024906f0729';
const OFFICE_OSBORN  = 'f6df44b5-28f9-4e54-b770-cea68ffb2813';
const OFFICE_MILLER  = 'f9fbb544-2a46-46b3-b4e4-219b936a1ef3';
const DISTRICT       = '79a4e6b2-f383-495a-ac20-30d56589589b';
const CHAMBER        = 'c50b5a04-1b3a-402e-8377-479582e63050';
const POL_AYERS      = '7099bd15-6cff-4ba6-bbd2-103b0de9999b';
const POL_MCMATH     = 'b1a1c0de-0589-4000-9000-000000000001';

/** Pull the post-verify DO block straight out of the migration, so the probe tests the real gate. */
function extractPostVerify(path, startMarker) {
  const sql = readFileSync(path, 'utf8');
  const from = sql.indexOf(startMarker);
  if (from === -1) throw new Error(`REFUSING: "${startMarker}" not found in ${path}`);
  const block = sql.slice(from);
  const open = block.indexOf('DO $$');
  const close = block.indexOf('END $$;', open);
  if (open === -1 || close === -1) throw new Error(`REFUSING: no DO block after "${startMarker}" in ${path}`);
  const out = block.slice(open, close + 'END $$;'.length);
  if (!/RAISE EXCEPTION/.test(out)) throw new Error(`REFUSING: the block extracted from ${path} raises nothing`);
  return out;
}

const GATE_0589 = extractPostVerify(MIGRATION_0589, '-- 10. POST-VERIFY');
const GATE_0590 = extractPostVerify(MIGRATION_0590, '-- 2. POST-VERIFY');

/**
 * Each probe: one perturbation of live data, the assertion that must fire, and the mechanism it
 * pins. `rows` is what the perturbation must touch — a probe whose edit missed is not a probe.
 */
const PROBES = [
  {
    name: 'P1 Ayers left on the date seat_officeholder would have chosen',
    mechanism: 'the Ayers close is pinned to her OWN last day, not to McMath\'s start minus one',
    // This is the exact wrong value the helper would have written: McMath's term_start - 1. If the
    // gate only checked "her term is closed", this would sail through, and we would be publishing a
    // retired judge as having sat through a four-month vacancy that a pro tem covered.
    sql: `UPDATE essentials.office_terms SET term_end = DATE '2024-07-12'
           WHERE office_id = $1 AND politician_id = $2`,
    params: [OFFICE_AYERS, POL_AYERS],
    rows: 1,
    gate: GATE_0589,
    expect: "Ayers' term did not close at 2024-03-15 as retired",
  },
  {
    name: 'P2 Ayers closed on the right day but recorded as resigned',
    mechanism: 'how_ended is asserted, not just the date — she retired, and the orders say so',
    sql: `UPDATE essentials.office_terms SET how_ended = 'resigned'
           WHERE office_id = $1 AND politician_id = $2`,
    params: [OFFICE_AYERS, POL_AYERS],
    rows: 1,
    gate: GATE_0589,
    expect: "Ayers' term did not close at 2024-03-15 as retired",
  },
  {
    name: 'P3 McMath seated a year late',
    mechanism: 'the successor\'s start date is pinned, not merely her presence on the office',
    sql: `UPDATE essentials.office_terms SET term_start = DATE '2025-07-13'
           WHERE office_id = $1 AND politician_id = $2`,
    params: [OFFICE_AYERS, POL_MCMATH],
    rows: 1,
    gate: GATE_0589,
    expect: 'McMath is not seated from 2024-07-13',
  },
  {
    name: 'P4 Gary L Miller given an open-ended term',
    mechanism: 'his published end date is pinned; an open term would hide the 2027 handover',
    sql: `UPDATE essentials.office_terms SET term_end = NULL, how_ended = NULL
           WHERE office_id = $1 AND term_end = DATE '2026-12-31'`,
    params: [OFFICE_MILLER],
    rows: 1,
    gate: GATE_0589,
    expect: "Gary L Miller's term does not end 2026-12-31 as term_expired",
  },
  {
    name: 'P5 the shared district renamed back to a ballot question',
    mechanism: 'the district label gate — the whole point of the migration',
    sql: `UPDATE essentials.districts SET label = 'Marion County Superior Court Judge (Retain Gooden?)'
           WHERE id = $1`,
    params: [DISTRICT],
    rows: 1,
    gate: GATE_0589,
    // ⚠ Fires one gate EARLIER than the label check: renaming the district makes all 36
    // offices point at a '(Retain …?)' district again, and that gate is asked first. Both pin the
    // same property from opposite ends, and this is the one that speaks.
    expect: 'still point at a',
  },
  {
    name: 'P6 the chamber understates the size of the court',
    mechanism: 'official_count is asserted against the statutory 36, not left at "nobody set this"',
    sql: 'UPDATE essentials.chambers SET official_count = 28 WHERE id = $1',
    params: [CHAMBER],
    rows: 1,
    gate: GATE_0589,
    expect: 'chambers.official_count is 28, not 36',
  },
  {
    name: 'P7 Osborn\'s vacancy flag cleared, term left closed',
    mechanism: 'the seat that would VANISH from address search rather than read as empty',
    sql: 'UPDATE essentials.offices SET is_vacant = false WHERE id = $1',
    params: [OFFICE_OSBORN],
    rows: 1,
    gate: GATE_0589,
    expect: 'the offices flagged vacant are [none]',
  },
  {
    name: 'P8 an office emptied of its term',
    mechanism: 'the seated gate catches an office with no holder before the drift gate is reached',
    sql: `DELETE FROM essentials.office_terms
           WHERE office_id = '0ff1ce00-0589-4000-9000-000000000007'`,
    params: [],
    rows: 1,
    gate: GATE_0589,
    expect: 'expected 35 judges seated today',
  },
  // ── CC_0590 ──────────────────────────────────────────────────────────────────────────────────
  {
    name: 'P9 CC_0590 body, with the calendar and the term advanced to 2027',
    mechanism: 'the dated file actually repairs the seat once its day arrives',
    // CC_0590 refuses before 2027-01-01, so its step 0 cannot run here. This probe applies what the
    // file WRITES and then runs the file's own post-verify, which is the half that makes a claim
    // about the end state. The refusal itself is checked separately, below.
    sql: `UPDATE essentials.offices SET is_vacant = true, vacant_since = DATE '2027-01-01'
           WHERE id = $1`,
    params: [OFFICE_MILLER],
    rows: 1,
    gate: GATE_0590,
    expect: null, // must PASS
  },
  {
    name: 'P10 CC_0590 run without its write',
    mechanism: 'CC_0590\'s own gate fails when the repair has not happened',
    sql: 'SELECT 1 WHERE false',
    params: [],
    rows: 0,
    gate: GATE_0590,
    // ⚠ Before 2027-01-01 Miller's term is still current, so the office is reachable through
    // its HOLDER and CC_0590's first gate passes; the flag gate is the one that speaks. After
    // 2027-01-01 the first gate is the one that fires. Either way the file refuses to claim
    // success without its write.
    expect: 'not flagged vacant from 2027-01-01',
  },
];

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
if (!process.env.DATABASE_URL) {
  console.error('REFUSING: DATABASE_URL is not set');
  process.exit(2);
}

let failures = 0;
console.log(`CC_0589 / CC_0590 assertion probes — ${PROBES.length} perturbations, each rolled back\n`);

for (const probe of PROBES) {
  const client = await pool.connect();
  let verdict;
  let detail = '';
  try {
    await client.query('BEGIN');

    const res = await client.query(probe.sql, probe.params);
    if (res.rowCount !== probe.rows) {
      throw new Error(`PERTURBATION MISSED: touched ${res.rowCount} row(s), expected ${probe.rows}. ` +
                      'This probe would have proved nothing.');
    }

    let raised = null;
    try {
      await client.query(probe.gate);
    } catch (err) {
      raised = err.message;
    }

    if (probe.expect === null) {
      verdict = raised === null;
      detail = raised === null ? 'gate passed, as it must' : `gate raised unexpectedly: ${raised}`;
    } else if (raised === null) {
      verdict = false;
      detail = 'the gate PASSED. It is asleep for this property.';
    } else {
      verdict = raised.includes(probe.expect);
      detail = raised.split('\n')[0];
    }
  } catch (err) {
    verdict = false;
    detail = err.message.split('\n')[0];
  } finally {
    await client.query('ROLLBACK').catch(() => {});
    client.release();
  }

  if (!verdict) failures += 1;
  console.log(`${verdict ? '🟢 FIRED  ' : '🔴 MISSED '} ${probe.name}`);
  console.log(`           pins: ${probe.mechanism}`);
  console.log(`           ${verdict ? 'gate said' : 'got'}: ${detail}`);
  console.log('');
}

// The refusal in CC_0590 step 0 is a claim about TODAY, so it is checked directly rather than by
// perturbation: before 2027-01-01 the file must refuse to write anything at all.
{
  const sql = readFileSync(MIGRATION_0590, 'utf8');
  const open = sql.indexOf('DO $$');
  const close = sql.indexOf('END $$;', open);
  const step0 = sql.slice(open, close + 'END $$;'.length);
  const client = await pool.connect();
  let raised = null;
  try {
    await client.query('BEGIN');
    await client.query(step0);
  } catch (err) {
    raised = err.message;
  } finally {
    await client.query('ROLLBACK').catch(() => {});
    client.release();
  }
  const early = new Date() < new Date('2027-01-01T00:00:00Z');
  const ok = early ? (raised ?? '').includes('refuses to run before 2027-01-01') : raised === null;
  if (!ok) failures += 1;
  console.log(`${ok ? '🟢 FIRED  ' : '🔴 MISSED '} P11 CC_0590 refuses to run early`);
  console.log(`           pins: a dated act that runs on the wrong day publishes a sitting judge's seat as empty`);
  console.log(`           ${early ? 'before 2027-01-01' : 'on or after 2027-01-01'}: ${raised?.split('\n')[0] ?? 'no exception — the file would proceed'}`);
  console.log('');
}

await pool.end();

console.log(failures === 0
  ? `All ${PROBES.length + 1} probes behaved as stated. Nothing was written: every one ran inside a transaction that was rolled back.`
  : `${failures} probe(s) did not behave as stated. The gate is not proven.`);
process.exit(failures === 0 ? 0 : 1);

// ── WHAT STILL HAS NO CONTROL, AND WHY ────────────────────────────────────────────────────────
// • CC_0589's drift gate ("% Marion Superior office(s) carry no office_terms row at all"). It is
//   SUBSUMED here, not tested: any perturbation that leaves an office without a term also drops the
//   seated count below 35, and that gate is asked first — P8 demonstrates exactly this. There is no
//   state in which an office has no term row and the court still reads 35 seated, so no probe can
//   reach it. The gate is kept rather than deleted: unlike the double-seating gate CC_0589 removed,
//   this one guards a documented failure mode (an office with no term is invisible and nothing
//   errors) that the seated count only covers incidentally for THIS court, on the shape it has
//   today. Its subsumption is a fact about the probe, not a licence to trust it.
