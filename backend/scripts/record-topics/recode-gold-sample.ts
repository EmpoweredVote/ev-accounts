#!/usr/bin/env tsx
/**
 * Re-code an existing gold sample with another model, to compare models on the same bills.
 *
 *   cd backend && npx tsx scripts/record-topics/recode-gold-sample.ts <sample.json> <model-id> <out.json>
 *
 * Writes the same shape as draw-gold-sample.ts's model file. Writes nothing to the database.
 * RECORD_TOPICS_CALLER=cli codes through the local Claude Code CLI in batches of RECORD_TOPICS_BATCH (default 20).
 * To compare two models, turn one model file into a codes file with --as-codes and score the other against it:
 *   npx tsx scripts/record-topics/recode-gold-sample.ts --as-codes <model.json> <codes.json>
 *   npx tsx scripts/record-topics/score-gold.ts <sample.json> <other-model.json> <codes.json>
 *
 * RECORD_TOPICS_VOCAB=subjects codes with the subject list (design §9b, plan §5.1) instead of the codebook's topics:
 * same prompt, schema, parser and input_hash key the record-topics job uses in subject mode. Answers then carry
 * `subjects` instead of `topics`; score-gold.ts reads either.
 */
import 'dotenv/config';
import fs from 'node:fs';
import {
  answerSchema, deriveFromAnswer, inputHash, loadCodebook, parseAnswer, renderBill, renderInstructions,
} from '../../src/lib/recordTopics/codebook.js';
import { anthropicCall } from '../../src/lib/recordTopics/job.js';
import { claudeCliBatchCall } from '../../src/lib/recordTopics/cliCall.js';
import {
  deriveSubjectTags, loadSubjectList, parseSubjectAnswer, renderSubjectInstructions, subjectAnswerSchema,
} from '../../src/lib/recordTopics/subjects.js';
import { pool } from '../../src/lib/db.js';

const args = process.argv.slice(2);
if (args[0] === '--as-codes') {
  const m = JSON.parse(fs.readFileSync(args[1], 'utf8'));
  const codes = Object.entries(m.answers as Record<string, any>).filter(([, a]) => a.answer)
    .map(([bill_id, a]) => ({ bill_id, ...a.answer,
      none: !a.answer.ceremonial && !(a.answer.topics ?? a.answer.subjects).length && !a.answer.categories.length }));
  fs.writeFileSync(args[2], JSON.stringify(codes, null, 2) + '\n');
  console.log(`wrote ${codes.length} codes from ${m.model}`);
  process.exit(0);
}
const [sampleFile, model, out] = args;
if (!out) { console.error('usage: recode-gold-sample.ts <sample.json> <model-id> <out.json>'); process.exit(2); }
const sample = JSON.parse(fs.readFileSync(sampleFile, 'utf8'));
const { codebook: cb, hash: cbHash } = loadCodebook();
const vocab = process.env.RECORD_TOPICS_VOCAB === 'subjects' ? 'subjects' : 'topics';
const sl = vocab === 'subjects' ? loadSubjectList(undefined, cb) : null;
const call = anthropicCall(model);
const system = sl ? renderSubjectInstructions(sl.list, cb) : renderInstructions(cb);
const schema = sl ? subjectAnswerSchema(sl.list) : answerSchema(cb);
// Same hash key as the job (job.ts): in subject mode the rules hash, never the list's contents.
const hash = sl ? `subjects ${sl.rulesHash}` : cbHash;
const code = (text: string) => {
  if (sl) { const a = parseSubjectAnswer(text); return { answer: a, tags: deriveSubjectTags(sl.list, a) }; }
  const a = parseAnswer(text); return { answer: a, tags: deriveFromAnswer(cb, a) };
};
console.log(`vocabulary: ${vocab}${sl ? ` (list ${sl.list.version}, rules ${sl.rulesHash})` : ` (codebook ${cb.version})`}`);
// The sample file carries no subjects (the reviewer never sees them), but the model did: load them so both models
// read exactly the same input.
const { rows } = await pool.query(
  `SELECT bill_id::text, array_agg(subject ORDER BY subject) AS subjects FROM essentials.bill_source_subjects
    WHERE bill_id = ANY($1::uuid[]) GROUP BY bill_id`, [sample.bills.map((b: any) => b.bill_id)]);
await pool.end();
const subjectsOf = new Map(rows.map((r) => [r.bill_id as string, r.subjects as string[]]));
const answers: Record<string, unknown> = {};
let i = 0, errors = 0;
const bills = sample.bills.map((b: any) => ({ id: b.bill_id as string,
  bill: { jurisdiction: b.jurisdiction, number: b.number, title: b.title, summary: b.summary, subjects: subjectsOf.get(b.bill_id) ?? [] } }));
if (process.env.RECORD_TOPICS_CALLER === 'cli') {
  const batch = claudeCliBatchCall(model);
  const size = Number(process.env.RECORD_TOPICS_BATCH ?? 20);
  const chunks: typeof bills[] = [];
  for (let k = 0; k < bills.length; k += size) chunks.push(bills.slice(k, k + size));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let c = chunks.shift(); c; c = chunks.shift()) {
      let raw: Array<string | Error>;
      try { raw = await batch(system, schema, c.map((x) => renderBill(x.bill))); }
      catch (err) { raw = c.map(() => err as Error); }
      c.forEach((x, k) => {
        try {
          if (raw[k] instanceof Error) throw raw[k];
          answers[x.id] = { ...code(raw[k] as string), input_hash: inputHash({ codebookHash: hash, method: 'model', model, bill: x.bill }) };
        } catch (err) { errors++; answers[x.id] = { error: (err as Error).message }; }
      });
      i += c.length; console.log(`coded ${i}/${bills.length}`);
    }
  }));
} else {
const queue = [...sample.bills];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let b = queue.shift(); b; b = queue.shift()) {
    const bill = { jurisdiction: b.jurisdiction, number: b.number, title: b.title, summary: b.summary, subjects: subjectsOf.get(b.bill_id) ?? [] };
    try {
      answers[b.bill_id] = { ...code(await call(system, schema, renderBill(bill))), input_hash: inputHash({ codebookHash: hash, method: 'model', model, bill }) };
    } catch (err) { errors++; answers[b.bill_id] = { error: (err as Error).message }; }
    if (++i % 50 === 0) console.log(`coded ${i}/${sample.bills.length}`);
  }
}));
}
fs.writeFileSync(out, JSON.stringify({ coded: new Date().toISOString().slice(0, 10), model, vocab,
  codebook: sl ? sl.list.version : cb.version, codebook_hash: hash, answers }, null, 2) + '\n');
console.log(`wrote ${Object.keys(answers).length} answers; errors ${errors}`);
