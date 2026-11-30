#!/usr/bin/env tsx
/**
 * Quality spot-check of STORED model tags: draw random bills a given model coded, re-code them with a reference
 * model, and compare the tags (not raw answers) bill by bill. Reads only; writes a JSON report.
 *
 *   cd backend && RECORD_TOPICS_CALLER=cli npx tsx scripts/record-topics/spot-check-model-tags.ts \
 *     --coded-by claude-haiku-5-5 --since 2026-11-30T06:00Z --ref claude-opus-5-5 --n 300 --out <report.json>
 *
 * Drawn round-robin across jurisdictions, so every state in the pool is represented before any repeats; council
 * items (city jurisdictions) are their own stratum. The reference model sees exactly what the coded model saw:
 * title, summary and source subjects, from the database. Each bill becomes a set of labels — topic ids, category
 * ids, CEREMONIAL, or NONE — after the same derivation the job applies (a category tag is dropped when a tagged
 * topic sits in that category), and precision is "the coded model's labels the reference also gives".
 */
import 'dotenv/config';
import fs from 'node:fs';
import { pool } from '../../src/lib/db.js';
import {
  answerSchema, deriveFromAnswer, loadCodebook, parseAnswer, renderBill, renderInstructions, type DerivedTags,
} from '../../src/lib/recordTopics/codebook.js';
import { claudeCliBatchCall } from '../../src/lib/recordTopics/cliCall.js';

const args = process.argv.slice(2);
const arg = (k: string, d?: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const codedBy = arg('--coded-by')!;
const since = arg('--since', '1970-01-01')!;
const ref = arg('--ref', 'claude-opus-5-5')!;
const N = Number(arg('--n', '300'));
const out = arg('--out')!;
if (!codedBy || !out) { console.error('need --coded-by <model> --out <file>'); process.exit(2); }

const isCouncil = (j: string) => /^(place|county|ocd-division):/.test(j) || /-[a-z]{2}$/.test(j);
const labels = (t: DerivedTags): Set<string> => {
  if (t.ceremonial) return new Set(['CEREMONIAL']);
  const s = new Set([...t.topicIds.map((x) => `T:${x}`), ...t.categoryIds.map((x) => `C:${x}`)]);
  return s.size ? s : new Set(['NONE']);
};

const { rows: pool0 } = await pool.query(
  `SELECT k.bill_id::text AS id, b.jurisdiction, coalesce(b.number,'') AS number, coalesce(b.title,'') AS title,
          coalesce(b.summary,'') AS summary, k.ceremonial
     FROM essentials.bill_record_class k JOIN essentials.legislative_bills b ON b.id = k.bill_id
    WHERE k.method = 'model' AND k.model = $1 AND k.classified_at >= $2::timestamptz
    ORDER BY random() LIMIT 20000`, [codedBy, since]);
const byJ = new Map<string, typeof pool0>();
for (const r of pool0) { const k = r.jurisdiction; (byJ.get(k) ?? byJ.set(k, []).get(k)!).push(r); }
const picked: typeof pool0 = [];
for (let round = 0; picked.length < N && round < 1e6; round++) {
  let any = false;
  for (const list of byJ.values()) { if (round < list.length && picked.length < N) { picked.push(list[round]); any = true; } }
  if (!any) break;
}
const ids = picked.map((p) => p.id);
const { rows: subj } = await pool.query(
  `SELECT bill_id::text, array_agg(subject ORDER BY subject) AS s FROM essentials.bill_source_subjects
    WHERE bill_id = ANY($1::uuid[]) GROUP BY bill_id`, [ids]);
const { rows: tags } = await pool.query(
  `SELECT bill_id::text, topic_id::text, category_id::text FROM essentials.bill_topic_tags
    WHERE bill_id = ANY($1::uuid[]) AND method = 'model'`, [ids]);
await pool.end();
const subjOf = new Map(subj.map((r) => [r.bill_id, r.s as string[]]));
const stored = new Map<string, DerivedTags>(picked.map((p) => [p.id, { ceremonial: p.ceremonial, topicIds: [], categoryIds: [] }]));
for (const t of tags) { const d = stored.get(t.bill_id)!; if (t.topic_id) d.topicIds.push(t.topic_id); else d.categoryIds.push(t.category_id); }
console.log(`pool ${pool0.length} bills in ${byJ.size} jurisdictions; picked ${picked.length} across ${new Set(picked.map((p) => p.jurisdiction)).size}`);

const { codebook: cb } = loadCodebook();
const system = renderInstructions(cb), schema = answerSchema(cb);
const call = claudeCliBatchCall(ref);
const refTags = new Map<string, DerivedTags | Error>();
const chunks: typeof picked[] = [];
for (let i = 0; i < picked.length; i += 20) chunks.push(picked.slice(i, i + 20));
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let c = chunks.shift(); c; c = chunks.shift()) {
    const bills = c.map((p) => renderBill({ jurisdiction: p.jurisdiction, number: p.number, title: p.title, summary: p.summary, subjects: subjOf.get(p.id) ?? [] }));
    let raw: Array<string | Error>;
    try { raw = await call(system, schema, bills); } catch (e) { raw = c.map(() => e as Error); }
    c.forEach((p, i) => {
      try { if (raw[i] instanceof Error) throw raw[i]; refTags.set(p.id, deriveFromAnswer(cb, parseAnswer(raw[i] as string))); }
      catch (e) { refTags.set(p.id, e as Error); }
    });
    process.stdout.write('.');
  }
}));
console.log('');

const name = new Map<string, string>([
  ...cb.topics.map((t: any) => [`T:${t.id}`, t.topic_key] as [string, string]),
  ...cb.categories.map((c: any) => [`C:${c.id}`, `cat:${c.title}`] as [string, string]),
]);
const show = (s: Set<string>) => [...s].map((x) => name.get(x) ?? x).join(', ');
const tally = new Map<string, { tp: number; m: number; r: number; n: number; exact: number }>();
const misses: Array<Record<string, string>> = [];
const kinds = { codedCeremonialRefPolicy: 0, codedPolicyRefCeremonial: 0, errors: 0 };
for (const p of picked) {
  const r = refTags.get(p.id)!;
  if (r instanceof Error) { kinds.errors++; continue; }
  const M = labels(stored.get(p.id)!), R = labels(r);
  const tp = [...M].filter((x) => R.has(x)).length, exact = tp === M.size && tp === R.size;
  for (const k of ['all', isCouncil(p.jurisdiction) ? 'council' : 'state']) {
    const t = tally.get(k) ?? { tp: 0, m: 0, r: 0, n: 0, exact: 0 };
    t.tp += tp; t.m += M.size; t.r += R.size; t.n++; if (exact) t.exact++; tally.set(k, t);
  }
  if (R.has('CEREMONIAL') && !M.has('CEREMONIAL')) kinds.codedPolicyRefCeremonial++;
  if (M.has('CEREMONIAL') && !R.has('CEREMONIAL')) kinds.codedCeremonialRefPolicy++;
  if (!exact) misses.push({ jurisdiction: p.jurisdiction, number: p.number, title: p.title.slice(0, 110), [codedBy]: show(M), [ref]: show(R) });
}
for (const [k, t] of tally) console.log(`${k.padEnd(8)} bills ${String(t.n).padStart(3)}  precision ${(t.tp / t.m).toFixed(3)}  recall ${(t.tp / t.r).toFixed(3)}  exact ${(t.exact / t.n).toFixed(3)}`);
console.log(JSON.stringify(kinds));
fs.writeFileSync(out, JSON.stringify({ codedBy, ref, since, tally: Object.fromEntries(tally), kinds, misses }, null, 2) + '\n');
console.log(`wrote ${out} (${misses.length} disagreements)`);
