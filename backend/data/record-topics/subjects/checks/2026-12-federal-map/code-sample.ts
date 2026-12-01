#!/usr/bin/env tsx
/**
 * Code the federal-map test sample with the state-bill subject prompt, from TITLE + SUMMARY ONLY (the CRS terms are
 * left out on purpose: the test asks whether the term map agrees with a reading of the bill, so the coder must not
 * see the terms). Same instructions, schema, parser and batch CLI path as recode-gold-sample.ts in subject mode.
 * Writes files only; nothing reaches the database. The CLI child never sees ANTHROPIC_API_KEY (cliCall.ts).
 *
 *   cd backend && npx tsx data/record-topics/subjects/checks/2026-12-federal-map/code-sample.ts \
 *     <sample.json> <model> <out-prefix> [runs=3]
 */
import 'dotenv/config';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { loadCodebook, renderBill } from '../../../../../src/lib/recordTopics/codebook.js';
import { claudeCliBatchCall, cliUsage, UsageLimitError } from '../../../../../src/lib/recordTopics/cliCall.js';
import {
  deriveSubjectTags, loadSubjectList, parseSubjectAnswer, renderSubjectInstructions, subjectAnswerSchema,
} from '../../../../../src/lib/recordTopics/subjects.js';

const [sampleFile, model, prefix, runsArg] = process.argv.slice(2);
if (!prefix) { console.error('usage: code-sample.ts <sample.json> <model> <out-prefix> [runs]'); process.exit(2); }
const runs = Number(runsArg ?? 3);
const size = Number(process.env.RECORD_TOPICS_BATCH ?? 20);
const { codebook: cb } = loadCodebook();
const { list, rulesHash } = loadSubjectList(undefined, cb);
const system = renderSubjectInstructions(list, cb);
const schema = subjectAnswerSchema(list);
const bills = (JSON.parse(fs.readFileSync(sampleFile, 'utf8')).bills as any[]).map((b) => ({
  id: b.bill_id as string,
  text: renderBill({ jurisdiction: 'federal', number: b.number, title: b.title, summary: b.summary, subjects: [] }),
}));
console.log(`list ${list.version} rules ${rulesHash}; ${bills.length} bills x ${runs} runs, batch ${size}`);
for (let run = 1; run <= runs; run++) {
  const out = `${prefix}-run${run}.json`;
  if (fs.existsSync(out)) { console.log(`skip ${out} (exists)`); continue; }
  // A different shuffle per run, so a bill does not sit beside the same neighbours in every batch.
  const key = (id: string) => createHash('md5').update(`${id}:${run}`).digest('hex');
  const order = [...bills].sort((a, b) => key(a.id).localeCompare(key(b.id)));
  const chunks: typeof bills[] = [];
  for (let k = 0; k < order.length; k += size) chunks.push(order.slice(k, k + size));
  const batch = claudeCliBatchCall(model);
  const answers: Record<string, unknown> = {};
  let done = 0, errors = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let c = chunks.shift(); c; c = chunks.shift()) {
      let raw: Array<string | Error>;
      try { raw = await batch(system, schema, c.map((x) => x.text)); }
      catch (err) { if (err instanceof UsageLimitError) throw err; raw = c.map(() => err as Error); }
      c.forEach((x, k) => {
        try {
          if (raw[k] instanceof Error) throw raw[k];
          const a = parseSubjectAnswer(raw[k] as string);
          answers[x.id] = { answer: a, tags: deriveSubjectTags(list, a) };
        } catch (err) { errors++; answers[x.id] = { error: (err as Error).message }; }
      });
      done += c.length; console.log(`run ${run}: ${done}/${bills.length}`);
    }
  }));
  fs.writeFileSync(out, JSON.stringify({ model, run, subjectList: list.version, rulesHash, answers }, null, 1) + '\n');
  console.log(`wrote ${out}; errors ${errors}`);
}
console.log('CLI usage', JSON.stringify(cliUsage));
