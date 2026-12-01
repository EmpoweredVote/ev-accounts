#!/usr/bin/env tsx
/**
 * Score the model against the blind human codes (design §7). Pass mark, set before the run: precision ≥ 0.90.
 *
 *   cd backend && npx tsx scripts/record-topics/score-gold.ts <sample.json> <model.json> <codes.json>
 *
 * codes.json is the reviewer page's `codes` collection exported as an array of documents ({n, bill_id, ceremonial,
 * none, topics, categories, ...}). Each bill becomes a set of labels: topic keys, `cat:<title>` for a category's
 * Other box, `CEREMONIAL`, or `NONE`. Precision = model labels the human also ticked / all model labels. Recall the
 * other way. Bills the human has not coded are left out and counted. Exit 0 = pass, 1 = fail, 2 = not enough coded.
 */
import fs from 'node:fs';

type Labels = Set<string>;
// A model file coded with the subject list (RECORD_TOPICS_VOCAB=subjects) carries `subjects` instead of `topics`.
const labels = (c: { ceremonial?: boolean; none?: boolean; topics?: string[]; subjects?: string[]; categories?: string[] }): Labels => {
  if (c.ceremonial) return new Set(['CEREMONIAL']);
  const s = new Set<string>([...(c.topics ?? []), ...(c.subjects ?? []), ...(c.categories ?? []).map((t) => `cat:${t}`)]);
  return s.size ? s : new Set(['NONE']);
};

const [sampleFile, modelFile, codesFile] = process.argv.slice(2);
if (!codesFile) { console.error('usage: score-gold.ts <sample.json> <model.json> <codes.json>'); process.exit(2); }
const sample = JSON.parse(fs.readFileSync(sampleFile, 'utf8'));
const model = JSON.parse(fs.readFileSync(modelFile, 'utf8'));
const codes: any[] = JSON.parse(fs.readFileSync(codesFile, 'utf8'));
const human = new Map(codes.map((c) => [c.bill_id, c]));

const PASS = 0.9;
const tally = new Map<string, { tp: number; m: number; h: number; bills: number; exact: number }>();
const add = (k: string, tp: number, m: number, h: number, exact: boolean) => {
  const t = tally.get(k) ?? { tp: 0, m: 0, h: 0, bills: 0, exact: 0 };
  t.tp += tp; t.m += m; t.h += h; t.bills++; if (exact) t.exact++;
  tally.set(k, t);
};
const misses: string[] = [];
let uncoded = 0, modelErrors = 0;
for (const b of sample.bills) {
  const h = human.get(b.bill_id);
  if (!h) { uncoded++; continue; }
  const a = model.answers[b.bill_id];
  if (!a || a.error) { modelErrors++; continue; }
  const M = labels(a.answer), H = labels(h);
  const tp = [...M].filter((x) => H.has(x)).length;
  const exact = tp === M.size && tp === H.size;
  add('all', tp, M.size, H.size, exact); add(b.stratum, tp, M.size, H.size, exact);
  if (!exact) misses.push(`#${b.n} ${b.number} | model ${[...M].join(', ')} | human ${[...H].join(', ')} | ${b.title.slice(0, 80)}`);
}
for (const [k, t] of tally) {
  console.log(`${k.padEnd(8)} bills ${String(t.bills).padStart(3)}  precision ${(t.tp / t.m).toFixed(3)}  recall ${(t.tp / t.h).toFixed(3)}  exact ${(t.exact / t.bills).toFixed(3)}`);
}
console.log(`left out: ${uncoded} not coded by the reviewer, ${modelErrors} model errors`);
if (misses.length) { console.log('\ndisagreements:'); for (const m of misses) console.log('  ' + m); }
const all = tally.get('all');
if (!all || all.bills < 200) { console.log(`\nNOT ENOUGH CODED (${all?.bills ?? 0} < 200)`); process.exit(2); }
const p = all.tp / all.m;
console.log(`\n${p >= PASS ? 'PASS' : 'FAIL'}: precision ${p.toFixed(3)} against ${PASS}`);
process.exit(p >= PASS ? 0 : 1);
