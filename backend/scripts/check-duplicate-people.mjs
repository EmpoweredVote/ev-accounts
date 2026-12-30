#!/usr/bin/env node
/**
 * Gate: one person split across two ACTIVE essentials.politicians rows.
 *
 * WHY THIS EXISTS. A load that inserts a person without looking for the existing row makes a second
 * row, and nothing errors. The damage is silent and it compounds: the seat lands on one row, the
 * compass answers, quotes, FEC link and race rows on the other. Compass reads answers by
 * politician_id, so whichever row is later deactivated takes its data off the person's profile.
 * Every pair so far was found by accident: CA_0180, CA_0182, CA_0184, CA_0204, CA_0226, CA_0227,
 * CA_0229, CA_0234, CA_0261, CA_0270. This gate exists so the next one is found on the day it is made.
 *
 * WHAT IT PROPOSES (it never merges and never decides):
 *   NAME_STATE  two active rows whose name keys meet (scripts/lib/person-key.mjs: initials, suffixes,
 *               accents and nicknames folded) and whose state is the same. A row's state is its seat's
 *               state, else the state of its newest race row, else the state of its most recent ENDED
 *               office term (lib/person-key.mjs rowState). The last fallback stops an outgoing official
 *               going blank — and so matching every state — on the day the term ends (Jeffrey Adams
 *               #1674, Kathy Hogan #1845). A row with no seat, race or term is paired on name alone —
 *               it has nowhere else to be compared.
 *   SHARED_FEC  two active rows holding politician_sources links with one (source_system, external_id).
 *               An FEC candidate ID is one person, so this is the strongest signal; a name need not match.
 *
 * THE BASELINE IS A LIST OF REVIEWED PAIRS, NOT A COUNT. "Two different Mike Rogers" is a permanent fact,
 * and a count would let a new real pair hide behind a resolved one. Each pair in
 * data/duplicate-people-baseline.json carries a verdict:
 *   unreviewed       seen, not yet ruled on (the backlog — should only shrink)
 *   different_people ruled distinct; stays quiet for ever
 *   same_person      ruled one person; waiting for a merge migration
 * The gate FAILS on any pair not in the file. A pair in the file that no longer appears is reported as
 * resolved; --update-baseline drops it and keeps every other verdict and note untouched.
 *
 * 🔴 POSITIVE CONTROL. Before reporting, the run plants a synthetic pair shaped like the real Klein pair
 * (nickname + initial in last_name + same state) and one sharing an FEC id, and refuses to give a
 * verdict unless both are found. It also plants the state fallbacks: a past-term-only row must NOT pair
 * across states, and a fully stateless row MUST still pair. A detector that came back blind would
 * otherwise print "0 new pairs".
 *
 * WHAT IT CANNOT SEE: a surname spelled two ways ("Barragán" / "Baragán"), a married-name change, a
 * pair where one row has no state and a different given name. A person who moved state between an
 * ended term and nothing since is compared in the OLD state, so a same-named row in the new state is
 * not proposed. It reads active rows only: two inactive
 * rows cannot hide anyone.
 *
 * Needs a live DB, so like check:stance-sources it runs on the daily schedule (and after a people migration), and skips
 * itself when DATABASE_URL is absent.
 *
 * Usage (from backend/):
 *   node scripts/check-duplicate-people.mjs
 *   node scripts/check-duplicate-people.mjs --verbose          # list every pair, reviewed ones too
 *   node scripts/check-duplicate-people.mjs --update-baseline  # add new pairs as unreviewed, drop resolved
 */
import 'dotenv/config';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { findPairs, isSplit, rowState } from './lib/person-key.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASELINE = path.join(HERE, '..', 'data', 'duplicate-people-baseline.json');

const argv = process.argv.slice(2);
const VERBOSE = argv.includes('--verbose');
const UPDATE = argv.includes('--update-baseline');
const VERDICTS = new Set(['unreviewed', 'different_people', 'same_person']);

const QUERY = `
  SELECT p.id::text, p.full_name, p.first_name, p.last_name, p.preferred_name, p.alternate_names,
         -- The row's state is resolved in JS (rowState) from these three, so the unit tests and the
         -- positive control below exercise the same precedence the gate uses.
         seat.st AS seat_st, cand.st AS cand_st, past.st AS past_st,
         seat.st IS NOT NULL                   AS seated,
         (SELECT count(*)::int FROM inform.politician_answers a WHERE a.politician_id = p.id) AS answers,
         -- Candidacies count as "this row holds what we know about the person" just as answers do.
         -- Without this, a seated row with nothing beside a same-named row holding two races reads
         -- as not-a-split. That was Richard Barrera, 2026-10-08. See isSplit in lib/person-key.mjs.
         (SELECT count(*)::int FROM essentials.race_candidates rc2 WHERE rc2.politician_id = p.id) AS cands,
         coalesce((SELECT array_agg(ps.source_system || ':' || ps.external_id ORDER BY ps.source_system, ps.external_id)
                     FROM transparent_motivations.politician_sources ps
                    WHERE ps.essentials_politician_id = p.id AND ps.source_system LIKE 'fec%'
                      AND coalesce(ps.external_id, '') <> ''), '{}') AS fec
    FROM essentials.politicians p
    -- LIMIT 1 lateral, not a join: one person can hold two seats, and a politician-rooted join on
    -- office_current_holder fans out (CLAUDE.md, "Officeholder occupancy").
    LEFT JOIN LATERAL (
      SELECT coalesce(nullif(d.state, ''), o.representing_state) AS st
        FROM essentials.office_current_holder och
        JOIN essentials.offices o ON o.id = och.office_id
        LEFT JOIN essentials.districts d ON d.id = o.district_id
       WHERE och.politician_id = p.id
       ORDER BY o.title LIMIT 1
    ) seat ON true
    LEFT JOIN LATERAL (
      SELECT e.state::text AS st
        FROM essentials.race_candidates rc
        JOIN essentials.races r ON r.id = rc.race_id
        JOIN essentials.elections e ON e.id = r.election_id
       WHERE rc.politician_id = p.id
       ORDER BY e.election_date DESC LIMIT 1
    ) cand ON true
    -- 🔴 THE STATE OF THE MOST RECENT ENDED TERM, so a row does not go blank — and match every state —
    -- on the day its term ends (Jeffrey Adams #1674, Kathy Hogan #1845). Same district/representing_state
    -- rule as the seat lateral, and LIMIT 1 for the same fan-out reason. office_terms is ~30k rows and
    -- this is one office_terms_politician_idx lookup per row (EXPLAIN, 2026-12-06). A FUTURE term is
    -- deliberately not read: it becomes the seat on its start date, so its blank fixes itself.
    LEFT JOIN LATERAL (
      SELECT coalesce(nullif(d.state, ''), o.representing_state) AS st
        FROM essentials.office_terms ot
        JOIN essentials.offices o ON o.id = ot.office_id
        LEFT JOIN essentials.districts d ON d.id = o.district_id
       WHERE ot.politician_id = p.id AND ot.term_end < CURRENT_DATE
       ORDER BY ot.term_end DESC, o.title LIMIT 1
    ) past ON true
   WHERE p.is_active`;

/**
 * Plant a Klein-shaped name pair and an FEC-shaped pair; the run is blind unless both come back.
 * Then the state fallbacks, planted as RAW rows and resolved through rowState exactly as real rows are:
 * a past-term-only row (state ZW) beside a same-named seated row (ZV) must NOT pair — the Hogan shape —
 * and a row with no seat, race or term beside the same name MUST still pair on name alone.
 */
function positiveControl(rows) {
  const ctl = [
    { id: '~ctl-a', first_name: 'Matthew', last_name: 'Q. Zzcontrol', seat_st: 'ZZ', fec: [] },
    { id: '~ctl-b', first_name: 'Matt', last_name: 'Zzcontrol', seat_st: 'ZZ', fec: [] },
    { id: '~ctl-c', first_name: 'Ann', last_name: 'Zzone', seat_st: 'ZY', fec: ['fec_house:H0ZZ00000'] },
    { id: '~ctl-d', first_name: 'Bea', last_name: 'Zztwo', seat_st: 'ZX', fec: ['fec_house:H0ZZ00000'] },
    { id: '~ctl-e', first_name: 'Kathy', last_name: 'Zzpast', past_st: 'ZW', fec: [] },
    { id: '~ctl-f', first_name: 'Kate', last_name: 'Zzpast', seat_st: 'ZV', fec: [] },
    { id: '~ctl-g', first_name: 'Kathy', last_name: 'Zznone', fec: [] },
    { id: '~ctl-h', first_name: 'Kate', last_name: 'Zznone', seat_st: 'ZV', fec: [] },
  ].map((r) => ({ ...r, st: rowState(r) }));
  const got = findPairs([...rows, ...ctl]);
  return got.get('~ctl-a|~ctl-b')?.why.has('NAME_STATE') && got.get('~ctl-c|~ctl-d')?.why.has('SHARED_FEC')
    && !got.has('~ctl-e|~ctl-f') && got.get('~ctl-g|~ctl-h')?.why.has('NAME_STATE');
}

function describe(p) {
  const side = (r) => `${r.full_name} [${r.seated ? 'seated' : 'no seat'}, ${r.answers} answers${r.fec?.length ? `, ${r.fec.join(' ')}` : ''}]`;
  return `${[...p.why].join('+').padEnd(21)} ${(p.a.st || p.b.st || '-').padEnd(3)} ${side(p.a)}  ~  ${side(p.b)}`;
}

(async () => {
  if (!process.env.DATABASE_URL) {
    console.log('SKIP: DATABASE_URL not set — this check needs a live database.');
    process.exit(0);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  // 🔴 RAISE THE STATEMENT TIMEOUT FOR THIS ONE READ. `ev_api` carries
  // statement_timeout=30s, which is a WEB-REQUEST budget; this is a single analytical sweep
  // over every active politician with two laterals and three correlated subqueries, and it is
  // cache-bound. Measured against prod 2026-10-20 on the same pooler host CI uses:
  //   cold 13.2s · warm 0.39s   -- a ~30x spread on identical SQL.
  // On 2026-10-20 it crossed the ceiling and FAILED MASTER TWICE with
  // "canceling statement due to statement timeout" at ~31s, having been green on every run
  // before it. Nothing about the query changed; CC_0269 added 110 politicians and ~112
  // candidacy edges, which was enough to push a cold run past 30s.
  // ⚠ THE QUERY IS NOT WRONG AND IS NOT SPLIT UP HERE. Each component is fast on its own
  // (seat lateral 0.8s, candidacy lateral 1.5s, subqueries ~0.2s each); the cost is the cold
  // read, not the shape. Splitting it into four queries joined in JS would trade a clear
  // single statement for four and still be cache-bound. What was actually wrong is the budget.
  // A master-only gate that fails on cache luck is worse than no gate: it trains people to
  // ignore red, which is the reason this file's own --all mode is non-failing.
  //
  // ⚠ SET LOCAL INSIDE AN EXPLICIT TRANSACTION ON ONE CHECKED-OUT CLIENT, not pool.query("SET").
  // We connect through pgbouncer (aws-0-*.pooler.supabase.com). A bare SET on the pool can be
  // issued on one server connection and the SELECT on another, which silently discards it --
  // and under TRANSACTION pooling that is the normal case, not an edge case. BEGIN + SET LOCAL
  // + the query on the same client holds under session and transaction pooling alike.
  const client = await pool.connect();
  let rows;
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL statement_timeout = '180s'");
    ({ rows } = await client.query(QUERY));
    for (const r of rows) r.st = rowState(r);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  await pool.end();

  if (rows.length < 1000 || !positiveControl(rows)) {
    console.error(`FAIL: the detector is blind (${rows.length} active rows read; planted control pairs not found). No verdict.`);
    process.exit(2);
  }

  const observed = findPairs(rows);

  let baseline = { pairs: {} };
  try {
    baseline = JSON.parse(readFileSync(BASELINE, 'utf8'));
  } catch {
    if (!UPDATE) {
      console.error(`FAIL: no baseline at ${path.relative(process.cwd(), BASELINE)}. Run with --update-baseline once, review it, commit it.`);
      process.exit(2);
    }
  }
  const base = baseline.pairs ?? {};
  for (const [k, v] of Object.entries(base)) {
    if (!VERDICTS.has(v.verdict)) {
      console.error(`FAIL: baseline pair ${k} has verdict "${v.verdict}"; expected one of ${[...VERDICTS].join(', ')}.`);
      process.exit(2);
    }
  }

  const fresh = [...observed.values()].filter((p) => !(p.key in base));
  const resolved = Object.keys(base).filter((k) => !observed.has(k));

  if (UPDATE) {
    const pairs = {};
    for (const p of [...observed.values()].sort((x, y) => x.key.localeCompare(y.key))) {
      const prev = base[p.key];
      pairs[p.key] = {
        names: `${p.a.full_name} ~ ${p.b.full_name}`,
        state: p.a.st || p.b.st || null,
        why: [...p.why].sort(),
        split: isSplit(p),
        verdict: prev?.verdict ?? 'unreviewed',
        ...(prev?.note ? { note: prev.note } : {}),
      };
    }
    const payload = {
      _comment:
        'Reviewed pairs for check-duplicate-people.mjs. The gate fails on any pair NOT listed here. Set verdict ' +
        'to different_people (quiet for ever) or same_person (needs a merge migration) and add a note naming the ' +
        'source you checked. "unreviewed" is the backlog and should only shrink. split = the seated row holds ' +
        'nothing while the same-named unseated row holds the compass answers or the candidacies (voter-visible harm).',
      _updated: new Date().toISOString().slice(0, 10),
      pairs,
    };
    writeFileSync(BASELINE, `${JSON.stringify(payload, null, 2)}\n`);
    console.log(`baseline written: ${Object.keys(pairs).length} pairs (${fresh.length} added as unreviewed, ${resolved.length} resolved and dropped)`);
    process.exit(0);
  }

  const count = (v) => [...observed.keys()].filter((k) => base[k]?.verdict === v).length;
  // 🔴 A SPLIT IS ONLY HARM WHEN THE TWO ROWS ARE THE SAME PERSON.
  // "Seat on one row, compass answers only on the other" describes a shape, and that shape is the
  // NORMAL state of the world for two different people: an incumbent and a challenger, a sitting
  // judge and a defeated mayoral candidate, a serving trustee and a former board member. Counting
  // those as harm made the summary report a standing "2" that had already been investigated and
  // closed — and it invited a second investigation on 2026-09-30 that re-derived the same answer.
  // So splits are counted among pairs that are NOT yet settled as different_people; the rest are
  // reported separately as what they are.
  const allSplits = [...observed.values()].filter(isSplit);
  const splits = allSplits.filter((p) => base[p.key]?.verdict !== 'different_people');
  const benignSplits = allSplits.length - splits.length;
  console.log(`duplicate people — ${rows.length} active rows, ${observed.size} candidate pair(s); positive control found`);
  console.log(`  reviewed: ${count('different_people')} different people, ${count('same_person')} same person (merge owed), ${count('unreviewed')} unreviewed`);
  console.log(`  split pairs needing a look (seated row empty, same-named row holds the answers or candidacies): ${splits.length}`);
  if (benignSplits) {
    console.log(`  (+${benignSplits} split pair(s) already settled as different_people — expected shape, not harm)`);
  }
  if (resolved.length) console.log(`  ${resolved.length} baseline pair(s) no longer appear (merged or renamed) — drop them with --update-baseline`);

  if (VERBOSE) {
    console.log('\nall pairs:');
    for (const p of observed.values()) console.log(`  ${(base[p.key]?.verdict ?? 'NEW').padEnd(16)} ${describe(p)}`);
  }

  if (fresh.length === 0) {
    console.log('\nOK — no new pair of active rows looks like one person.');
    process.exit(0);
  }
  console.error(`\nFAIL — ${fresh.length} new candidate pair(s):\n`);
  for (const p of fresh) console.error(`  ${isSplit(p) ? '🔴 SPLIT ' : ''}${describe(p)}\n      ${p.key}`);
  console.error(
    '\nCheck each pair against an official source (legislature page, FEC, election office).\n' +
    '  Same person  -> merge it (pattern: CA_0227 / CA_0261), or list it as same_person until the merge lands.\n' +
    '  Different    -> run --update-baseline and set its verdict to different_people with a note.\n' +
    'Better still, fix the load that made the second row: look the person up before inserting.',
  );
  process.exit(1);
})();
