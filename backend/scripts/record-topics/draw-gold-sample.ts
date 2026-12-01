#!/usr/bin/env tsx
/**
 * Draw the blind gold sample for the record-topics quality gate (design §7) and code it with the model.
 *
 *   cd backend && npx tsx scripts/record-topics/draw-gold-sample.ts [--state 150] [--federal 75] [--council 75] [--seed 2026]
 *
 * Writes two files in data/record-topics/gold/:
 *   sample-<date>.json   what the reviewer sees: number, place, title, summary. NO tags, NO subjects, no sponsor.
 *   model-<date>.json    the model's answers for the same bills. Kept apart so the reviewer never sees them.
 *
 * Sampling is cheap on purpose (ev-cto 0038): federal and state rows come from TABLESAMPLE SYSTEM (1%), council
 * items from the city's roll calls and sponsorships. Bills with no title are skipped. Indiana is guaranteed at least
 * a fifth of the state draw, because it is the first state the record page serves.
 * Writes nothing to the database. Costs one model call per bill (~300 calls).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../../src/lib/db.js';
import {
  answerSchema, deriveFromAnswer, inputHash, isApproved, loadCodebook, parseAnswer, renderBill, renderInstructions,
} from '../../src/lib/recordTopics/codebook.js';
import { anthropicCall, DEFAULT_MODEL } from '../../src/lib/recordTopics/job.js';

const args = process.argv.slice(2);
const num = (name: string, d: number) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : d; };
const N = { state: num('--state', 150), federal: num('--federal', 75), council: num('--council', 75) };
let seed = num('--seed', 20261129);
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const shuffle = <T>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const COLS = `b.id, b.jurisdiction, coalesce(b.number, '') AS number, coalesce(b.title, '') AS title,
  coalesce(b.summary, '') AS summary, b.source,
  coalesce((SELECT array_agg(s.subject ORDER BY s.subject) FROM essentials.bill_source_subjects s WHERE s.bill_id = b.id), '{}') AS subjects`;

async function main() {
  const { codebook: cb, hash } = loadCodebook();
  if (!isApproved(cb)) throw new Error('codebook is not approved');
  const fed = (await pool.query(
    `SELECT ${COLS} FROM essentials.legislative_bills b TABLESAMPLE SYSTEM (1) REPEATABLE (${seed % 100000})
      WHERE b.source = 'congress' AND coalesce(b.title, '') <> ''`)).rows;
  const st = (await pool.query(
    `SELECT ${COLS} FROM essentials.legislative_bills b TABLESAMPLE SYSTEM (1) REPEATABLE (${seed % 100000})
      WHERE b.source = 'legiscan' AND coalesce(b.title, '') <> ''`)).rows;
  // Indiana: the first state served, so drawn on its own from its sponsors' bills (index on sponsor_id).
  const ind = (await pool.query(
    `SELECT ${COLS} FROM essentials.legislative_bills b
      WHERE b.sponsor_id IN (SELECT DISTINCT sponsor_id FROM essentials.legislative_bills TABLESAMPLE SYSTEM (5)
                              WHERE jurisdiction = 'indiana' AND sponsor_id IS NOT NULL)
        AND b.jurisdiction = 'indiana' AND coalesce(b.title, '') <> ''`)).rows;
  const council = (await pool.query(
    `SELECT ${COLS} FROM essentials.legislative_bills b
      WHERE b.id IN (SELECT bill_id FROM essentials.legislative_roll_calls WHERE city_scope IS NOT NULL
                     UNION SELECT bill_id FROM essentials.legislative_sponsorships)
        AND coalesce(b.title, '') <> ''`)).rows;
  console.log(`pools: federal ${fed.length}, state ${st.length}, indiana ${ind.length}, council ${council.length}`);

  const nIn = Math.ceil(N.state / 5);
  const inPick = shuffle(ind).slice(0, nIn);
  const inIds = new Set(inPick.map((r) => r.id));
  const picked = [
    ...shuffle(fed).slice(0, N.federal).map((r) => ({ ...r, stratum: 'federal' })),
    ...inPick.map((r) => ({ ...r, stratum: 'state' })),
    ...shuffle(st.filter((r) => !inIds.has(r.id))).slice(0, N.state - inPick.length).map((r) => ({ ...r, stratum: 'state' })),
    ...shuffle(council).slice(0, N.council).map((r) => ({ ...r, stratum: 'council' })),
  ];
  shuffle(picked); // the reviewer sees strata mixed

  const model = process.env.RECORD_TOPICS_MODEL ?? DEFAULT_MODEL;
  const call = anthropicCall(model);
  const system = renderInstructions(cb);
  const schema = answerSchema(cb);
  const answers: Record<string, unknown> = {};
  let i = 0, errors = 0;
  const queue = [...picked];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let b = queue.shift(); b; b = queue.shift()) {
      const bill = { jurisdiction: b.jurisdiction, number: b.number, title: b.title, summary: b.summary, subjects: b.subjects };
      try {
        const a = parseAnswer(await call(system, schema, renderBill(bill)));
        answers[b.id] = { answer: a, tags: deriveFromAnswer(cb, a), input_hash: inputHash({ codebookHash: hash, method: 'model', model, bill }) };
      } catch (err) { errors++; answers[b.id] = { error: (err as Error).message }; }
      if (++i % 25 === 0) console.log(`coded ${i}/${picked.length}`);
    }
  }));

  const date = new Date().toISOString().slice(0, 10);
  const dir = path.resolve('data/record-topics/gold');
  fs.mkdirSync(dir, { recursive: true });
  const sample = picked.map((b, n) => ({
    n: n + 1, bill_id: b.id, stratum: b.stratum, jurisdiction: b.jurisdiction, number: b.number, title: b.title,
    summary: b.summary,
  }));
  fs.writeFileSync(path.join(dir, `sample-${date}.json`), JSON.stringify({
    drawn: date, codebook: cb.version, codebook_hash: hash, seed: num('--seed', 20261129), counts: N, bills: sample,
  }, null, 2) + '\n');
  fs.writeFileSync(path.join(dir, `model-${date}.json`), JSON.stringify({
    coded: date, model, codebook: cb.version, codebook_hash: hash, answers,
  }, null, 2) + '\n');
  console.log(`wrote ${sample.length} bills (${sample.filter((s) => !s.summary).length} with no summary); model errors ${errors}`);
}

try { await main(); } finally { await pool.end(); }
