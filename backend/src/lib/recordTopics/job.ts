/**
 * record-topics job (design §8): drain essentials.bill_topic_queue and (re)classify each bill.
 *
 *  - Federal bills (source 'congress'), subjects mode: the AI model, reading the TITLE AND SUMMARY ONLY — the CRS terms
 *    are left out of both the prompt and the input hash (`modelInput`). Ruling 2026-12-01 (Chris Andrews, option B of
 *    backend/data/record-topics/subjects/checks/2026-12-federal-map/test.md): the CRS term map was right on about half
 *    its subject tags, Haiku reading the bill on 94%. With no model this run (the Render run), they stay queued for
 *    the logged-in machine; they are never tagged from record_subject_map in subjects mode.
 *  - Federal bills, topics mode (legacy, before the subject tables): tags from record_subject_map as before; a bill
 *    whose subjects map to nothing is dequeued untagged.
 *  - Everything else: the AI model, reading only the bill's text fields and source subjects against the codebook.
 *    Model work stays `held` (invisible to voters) until the blind gold check passes and
 *    RECORD_TOPICS_MODEL_PUBLISH=1 is set. It refuses to run at all against a codebook that is not approved.
 *
 * VOCABULARY (design §9b, ruling 2026-11-30). Two modes, chosen once per run and logged:
 *  - subjects: items are tagged with SUBJECTS from data/record-topics/subjects/subject-list.json and written to
 *    essentials.bill_subject_tags. Chosen automatically when that table exists.
 *  - topics: the CA_0440 behaviour, Compass topic keys into essentials.bill_topic_tags. Used while the subject
 *    tables do not exist yet, so this code can deploy before or after its migrations without breaking the run.
 *  RECORD_TOPICS_VOCAB=topics|subjects overrides the detection.
 *
 * FORCED RE-READS. A queue row whose reason starts with `reread:` is coded again even when its input_hash is
 * unchanged. Adding a subject does not change any hash (subjects.ts header), so the items under the labels a new
 * subject is carved from are queued this way (scripts/record-topics/add-subject.ts, plan §6).
 *
 * Idempotent and resumable: a bill whose input_hash is unchanged is dequeued untouched. Never touches
 * method = 'manual' tags. A model outage leaves bills in the queue for the next run; loaders never call the model.
 *
 * Env: ANTHROPIC_API_KEY · RECORD_TOPICS_MODEL (default claude-haiku-5-5) · RECORD_TOPICS_MAX_MODEL_CALLS (default
 * 3000 per run) · RECORD_TOPICS_CONCURRENCY (default 4) · RECORD_TOPICS_MODEL_PUBLISH=1 · RECORD_TOPICS_DRY_RUN=1
 * (reads and classifies, writes nothing) · RECORD_TOPICS_CALLER=cli (code through the local Claude Code CLI on the
 * operator's subscription, in batches of RECORD_TOPICS_BATCH bills, default 20; see cliCall.ts) ·
 * RECORD_TOPICS_JURISDICTIONS (LIKE patterns, comma-separated).
 * ⚠ The model is billed to the Claude SUBSCRIPTION, not the API (ruling 2026-11-29): the scheduled run on Render sets
 * RECORD_TOPICS_MAX_MODEL_CALLS=0 and only does the federal subject map; model work runs on a logged-in machine
 * with scripts/record-topics/run.ts and RECORD_TOPICS_CALLER=cli.
 */
import Anthropic from '@anthropic-ai/sdk';
import { pool } from '../db.js';
import {
  answerSchema, deriveFromAnswer, inputHash, isApproved, loadCodebook, modelInput, parseAnswer, renderBill,
  renderInstructions,
  type BillInput, type Codebook, type DerivedTags,
} from './codebook.js';
import { deriveFromSubjects, indexMap, type MapRow } from './subjectMap.js';
import {
  deriveSubjectTags, isListApproved, loadSubjectList, parseSubjectAnswer,
  renderSubjectInstructions, subjectAnswerSchema, type SubjectList, type SubjectMapRow, type SubjectTags,
} from './subjects.js';
import { claudeCliBatchCall, UsageLimitError, type BatchCall } from './cliCall.js';

const log = (m: string) => console.log(`[record-topics] ${m}`);
const PAGE = 500;

export const DEFAULT_MODEL = 'claude-haiku-5-5';

interface QueuedBill extends BillInput {
  id: string;
  source: string;
  reason: string;
  subjectRefs: Array<{ source: string; subject: string }>;
  priorHash: string | null;
}

export type Vocab = 'topics' | 'subjects';

/** Tags in either vocabulary: topic ids (topics mode) or subject keys (subjects mode), plus Other-box category ids. */
export type AnyTags = DerivedTags | SubjectTags;

function tagCount(t: AnyTags): number {
  return ('topicIds' in t ? t.topicIds.length : t.subjectKeys.length) + t.categoryIds.length;
}

export interface Classification {
  billId: string;
  tags: AnyTags;
  method: 'subject_map' | 'model';
  model: string | null;
  promptVersion: string;
  hash: string;
  status: 'published' | 'held';
}

export interface RecordTopicsResult {
  vocab: Vocab;
  seen: number;
  unchanged: number;
  bySubjectMap: number;
  byModel: number;
  ceremonial: number;
  withTags: number;
  noTopic: number;
  left: number;
  modelErrors: number;
  /** Topics mode: federal bills with no mapped CRS subject, dequeued untagged. Subjects mode: always 0. */
  federalUnmapped: number;
  /** Subjects mode: federal bills sent to the model this run (also counted in byModel). */
  federalByModel: number;
  /** Set when the CLI caller hit the plan's usage limit; the run stopped early and the rest stays queued. */
  usageLimit?: string;
}

export type ModelCall = (system: string, schema: Record<string, unknown>, user: string) => Promise<string>;

export function anthropicCall(model: string, client = new Anthropic()): ModelCall {
  return async (system, schema, user) => {
    const msg = await client.messages.create({
      model,
      max_tokens: 512,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: user }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    });
    if (msg.stop_reason === 'refusal') throw new Error('model refused');
    const block = msg.content.find((b) => b.type === 'text');
    if (!block || block.type !== 'text') throw new Error(`no text in answer (stop_reason ${msg.stop_reason})`);
    return block.text;
  };
}

/**
 * `only`: optional LIKE patterns on legislative_bills.jurisdiction (env RECORD_TOPICS_JURISDICTIONS, comma-separated,
 * e.g. "indiana,place:%"), so a first pass can work the jurisdictions a page serves before the rest of the queue.
 */
async function loadQueuePage(after: string, only: string[] | null): Promise<QueuedBill[]> {
  const { rows } = await pool.query(
    `SELECT b.id, b.jurisdiction, coalesce(b.number, '') AS number, coalesce(b.title, '') AS title,
            coalesce(b.summary, '') AS summary, b.source, q.reason, c.input_hash AS prior_hash,
            coalesce((SELECT jsonb_agg(jsonb_build_object('source', s.source, 'subject', s.subject)
                                       ORDER BY s.source, s.subject)
                        FROM essentials.bill_source_subjects s WHERE s.bill_id = b.id), '[]'::jsonb) AS subjects
       FROM essentials.bill_topic_queue q
       JOIN essentials.legislative_bills b ON b.id = q.bill_id
       LEFT JOIN essentials.bill_record_class c ON c.bill_id = b.id
      WHERE q.bill_id > $1::uuid
        AND ($2::text[] IS NULL OR b.jurisdiction LIKE ANY($2::text[]))
      ORDER BY q.bill_id
      LIMIT ${PAGE}`,
    [after, only],
  );
  return rows.map((r) => ({
    id: r.id, jurisdiction: r.jurisdiction, number: r.number, title: r.title, summary: r.summary, source: r.source,
    reason: r.reason ?? '', priorHash: r.prior_hash,
    subjectRefs: r.subjects,
    subjects: (r.subjects as Array<{ subject: string }>).map((s) => s.subject),
  }));
}

/** One page of writes, in one transaction: class rows, re-derived tags (manual rows untouched), dequeue. */
async function writePage(vocab: Vocab, done: Classification[], dequeue: string[]): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (vocab === 'subjects') await writeSubjectClassifications(client, done, dequeue);
    else await writeClassifications(client, done, dequeue);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** The writes themselves, on a caller's connection (exported so a rolled-back check can run them). */
export async function writeClassifications(
  client: { query: (text: string, params?: unknown[]) => Promise<unknown> },
  done: Classification[], dequeue: string[],
): Promise<void> {
  {
    if (done.length) {
      const classes = done.map((c) => ({
        bill_id: c.billId, ceremonial: c.tags.ceremonial, method: c.method, model: c.model,
        prompt_version: c.promptVersion, input_hash: c.hash, status: c.status,
      }));
      await client.query(
        `INSERT INTO essentials.bill_record_class AS k
           (bill_id, ceremonial, method, model, prompt_version, input_hash, status, classified_at)
         SELECT bill_id, ceremonial, method, model, prompt_version, input_hash, status, now()
           FROM jsonb_to_recordset($1::jsonb) AS r(bill_id uuid, ceremonial boolean, method text, model text,
                                                  prompt_version text, input_hash text, status text)
         ON CONFLICT (bill_id) DO UPDATE SET
           ceremonial = EXCLUDED.ceremonial, method = EXCLUDED.method, model = EXCLUDED.model,
           prompt_version = EXCLUDED.prompt_version, input_hash = EXCLUDED.input_hash, status = EXCLUDED.status,
           classified_at = now()
         WHERE k.method <> 'manual'`,
        [JSON.stringify(classes)],
      );
      await client.query(
        `DELETE FROM essentials.bill_topic_tags WHERE bill_id = ANY($1::uuid[]) AND method <> 'manual'`,
        [done.map((c) => c.billId)],
      );
      const tags = done.flatMap((c) => [
        ...(c.tags as DerivedTags).topicIds.map((t) => ({ bill_id: c.billId, topic_id: t, category_id: null, method: c.method, basis: c.promptVersion, status: c.status })),
        ...c.tags.categoryIds.map((k) => ({ bill_id: c.billId, topic_id: null, category_id: k, method: c.method, basis: c.promptVersion, status: c.status })),
      ]);
      if (tags.length) {
        // ON CONFLICT DO NOTHING: a manual row for the same (bill, topic) wins, including a manual 'suppressed'.
        await client.query(
          `INSERT INTO essentials.bill_topic_tags (bill_id, topic_id, category_id, method, basis, status)
           SELECT bill_id, topic_id, category_id, method, basis, status
             FROM jsonb_to_recordset($1::jsonb) AS r(bill_id uuid, topic_id uuid, category_id uuid, method text,
                                                    basis text, status text)
           ON CONFLICT DO NOTHING`,
          [JSON.stringify(tags)],
        );
      }
    }
    if (dequeue.length) {
      await client.query(`DELETE FROM essentials.bill_topic_queue WHERE bill_id = ANY($1::uuid[])`, [dequeue]);
    }
  }
}

/**
 * Subject-mode writes (design §9b): class rows exactly as in topics mode, then the bill's non-manual rows in
 * essentials.bill_subject_tags are replaced. A manual row for the same (bill, subject) wins, including a manual
 * 'suppressed'. Carried rows (method 'carried', copied from bill_topic_tags) are non-manual and are replaced too.
 */
export async function writeSubjectClassifications(
  client: { query: (text: string, params?: unknown[]) => Promise<unknown> },
  done: Classification[], dequeue: string[],
): Promise<void> {
  if (done.length) {
    const classes = done.map((c) => ({
      bill_id: c.billId, ceremonial: c.tags.ceremonial, method: c.method, model: c.model,
      prompt_version: c.promptVersion, input_hash: c.hash, status: c.status,
    }));
    await client.query(
      `INSERT INTO essentials.bill_record_class AS k
         (bill_id, ceremonial, method, model, prompt_version, input_hash, status, classified_at)
       SELECT bill_id, ceremonial, method, model, prompt_version, input_hash, status, now()
         FROM jsonb_to_recordset($1::jsonb) AS r(bill_id uuid, ceremonial boolean, method text, model text,
                                                prompt_version text, input_hash text, status text)
       ON CONFLICT (bill_id) DO UPDATE SET
         ceremonial = EXCLUDED.ceremonial, method = EXCLUDED.method, model = EXCLUDED.model,
         prompt_version = EXCLUDED.prompt_version, input_hash = EXCLUDED.input_hash, status = EXCLUDED.status,
         classified_at = now()
       WHERE k.method <> 'manual'`,
      [JSON.stringify(classes)],
    );
    await client.query(
      `DELETE FROM essentials.bill_subject_tags WHERE bill_id = ANY($1::uuid[]) AND method <> 'manual'`,
      [done.map((c) => c.billId)],
    );
    const rows = done.flatMap((c) => {
      const t = c.tags as SubjectTags;
      return [
        ...t.subjectKeys.map((k) => ({ bill_id: c.billId, subject_key: k, category_id: null, method: c.method, basis: c.promptVersion, status: c.status })),
        ...t.categoryIds.map((k) => ({ bill_id: c.billId, subject_key: null, category_id: k, method: c.method, basis: c.promptVersion, status: c.status })),
      ];
    });
    if (rows.length) {
      await client.query(
        `INSERT INTO essentials.bill_subject_tags (bill_id, subject_key, category_id, method, basis, status)
         SELECT bill_id, subject_key, category_id, method, basis, status
           FROM jsonb_to_recordset($1::jsonb) AS r(bill_id uuid, subject_key text, category_id uuid, method text,
                                                  basis text, status text)
         ON CONFLICT DO NOTHING`,
        [JSON.stringify(rows)],
      );
    }
  }
  if (dequeue.length) {
    await client.query(`DELETE FROM essentials.bill_topic_queue WHERE bill_id = ANY($1::uuid[])`, [dequeue]);
  }
}

/** A queue reason that asks for the item to be read again whatever its input_hash says. */
export function isForcedReread(reason: string | null | undefined): boolean {
  return (reason ?? '').startsWith('reread:');
}

/**
 * Subject keys in the list file that the database does not hold. The job writes keys from the file into
 * bill_subject_tags, whose subject_key references record_subjects, so a key missing there fails the write mid-run.
 */
export async function subjectsMissingFromDb(list: SubjectList): Promise<string[]> {
  const { rows } = await pool.query(
    `SELECT k FROM unnest($1::text[]) AS k WHERE NOT EXISTS (SELECT 1 FROM essentials.record_subjects s WHERE s.key = k)`,
    [list.subjects.map((s) => s.key)]);
  return rows.map((r) => r.k as string);
}

/** Subjects when essentials.bill_subject_tags exists, else topics; RECORD_TOPICS_VOCAB overrides. */
export async function detectVocab(env = process.env.RECORD_TOPICS_VOCAB): Promise<Vocab> {
  if (env === 'topics' || env === 'subjects') return env;
  if (env) throw new Error(`RECORD_TOPICS_VOCAB must be topics or subjects, not ${env}`);
  const { rows } = await pool.query(`SELECT to_regclass('essentials.bill_subject_tags') IS NOT NULL AS ok`);
  return rows[0]?.ok ? 'subjects' : 'topics';
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

export interface RunOptions {
  codebook?: { codebook: Codebook; hash: string };
  /** Defaults to detectVocab(). */
  vocab?: Vocab;
  subjectList?: { list: SubjectList; rulesHash: string };
  call?: ModelCall;
  model?: string;
  maxModelCalls?: number;
  concurrency?: number;
  publishModel?: boolean;
  dryRun?: boolean;
  /** Codes several bills per call (the CLI caller). When set, it is used instead of `call`. */
  batchCall?: BatchCall;
  batchSize?: number;
  /** LIKE patterns on jurisdiction; null/undefined = the whole queue. */
  jurisdictions?: string;
}

export async function runRecordTopics(opts: RunOptions = {}): Promise<RecordTopicsResult> {
  const { codebook: cb, hash: cbHash } = opts.codebook ?? loadCodebook();
  const model = opts.model ?? process.env.RECORD_TOPICS_MODEL ?? DEFAULT_MODEL;
  const maxCalls = opts.maxModelCalls ?? Number(process.env.RECORD_TOPICS_MAX_MODEL_CALLS ?? 3000);
  const concurrency = opts.concurrency ?? Number(process.env.RECORD_TOPICS_CONCURRENCY ?? 4);
  const publishModel = opts.publishModel ?? process.env.RECORD_TOPICS_MODEL_PUBLISH === '1';
  const dryRun = opts.dryRun ?? process.env.RECORD_TOPICS_DRY_RUN === '1';
  const onlyEnv = opts.jurisdictions ?? process.env.RECORD_TOPICS_JURISDICTIONS;
  const only = onlyEnv ? onlyEnv.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const vocab = opts.vocab ?? await detectVocab();
  const sl = vocab === 'subjects' ? (opts.subjectList ?? loadSubjectList(undefined, cb)) : null;
  const modelAllowed = sl ? isListApproved(sl.list) : isApproved(cb);
  const useCli = process.env.RECORD_TOPICS_CALLER === 'cli';
  // No model client at all when no model call may be made: the Render run sets MAX_MODEL_CALLS=0 and holds no
  // ANTHROPIC_API_KEY, and `new Anthropic()` throws without one.
  const modelOn = modelAllowed && maxCalls > 0;
  const batchCall = modelOn ? (opts.batchCall ?? (useCli ? claudeCliBatchCall(model) : undefined)) : undefined;
  const batchSize = opts.batchSize ?? Number(process.env.RECORD_TOPICS_BATCH ?? 20);
  const call = modelOn && !batchCall ? (opts.call ?? anthropicCall(model)) : undefined;
  const canModel = Boolean(call || batchCall);
  if (sl) {
    const missing = await subjectsMissingFromDb(sl.list);
    if (missing.length) {
      throw new Error(`record-topics: ${missing.length} subject(s) in subject-list.json are not in essentials.record_subjects `
        + `(${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ', ...' : ''}); add them with scripts/record-topics/add-subject.ts first`);
    }
  }
  log(sl ? `vocabulary: SUBJECTS (list ${sl.list.version}, rules ${sl.rulesHash}) → essentials.bill_subject_tags`
         : `vocabulary: TOPICS (codebook ${cb.version}) → essentials.bill_topic_tags`);
  if (!modelAllowed) log(`${sl ? `subject list ${sl.list.version}` : `codebook ${cb.version}`} is not approved: model classification is OFF this run`);

  const system = sl ? renderSubjectInstructions(sl.list, cb) : renderInstructions(cb);
  const schema = sl ? subjectAnswerSchema(sl.list) : answerSchema(cb);
  // The hash key for model work: in subject mode the RULES hash, never the list's contents (subjects.ts header).
  const hashKey = sl ? `subjects ${sl.rulesHash}` : cbHash;
  const promptVersion = sl ? `subjects ${sl.list.version} rules ${sl.rulesHash}` : `codebook ${cb.version} ${cbHash}`;
  const { rows: mapRows } = await pool.query<MapRow & SubjectMapRow>(
    `SELECT source, subject, target_kind, topic_id::text, category_id::text${sl ? ', subject_key' : ''}
       FROM essentials.record_subject_map WHERE status = 'confirmed'`,
  );
  const map = indexMap(mapRows);
  const fromAnswer = (text: string): AnyTags => (sl
    ? deriveSubjectTags(sl.list, parseSubjectAnswer(text))
    : deriveFromAnswer(cb, parseAnswer(text)));

  const res: RecordTopicsResult = {
    vocab,
    seen: 0, unchanged: 0, bySubjectMap: 0, byModel: 0, ceremonial: 0, withTags: 0, noTopic: 0, left: 0, modelErrors: 0, federalUnmapped: 0, federalByModel: 0,
  };
  let calls = 0;
  let after = '00000000-0000-0000-0000-000000000000';
  for (;;) {
    const page = await loadQueuePage(after, only);
    if (!page.length) break;
    after = page[page.length - 1].id;
    res.seen += page.length;

    const done: Classification[] = [];
    const dequeue: string[] = [];
    const forModel: Array<{ bill: QueuedBill; hash: string }> = [];
    for (const bill of page) {
      // Subjects mode: federal bills go to the model, never the CRS map (ruling 2026-12-01, header).
      const fromMap = bill.source !== 'congress' || sl ? null : deriveFromSubjects(cb, map, bill.subjectRefs);
      if (fromMap) {
        const hash = inputHash({ codebookHash: 'subject_map', method: 'subject_map', bill, mapDigest: fromMap.digest });
        if (hash === bill.priorHash && !isForcedReread(bill.reason)) { res.unchanged++; dequeue.push(bill.id); continue; }
        done.push({ billId: bill.id, tags: fromMap.tags, method: 'subject_map', model: null,
          promptVersion: `subject_map ${fromMap.digest}`, hash, status: 'published' });
        dequeue.push(bill.id);
        res.bySubjectMap++;
        continue;
      }
      // Topics mode only: a federal bill whose subjects map to nothing is dequeued unclassified (ruling 2026-11-29).
      if (bill.source === 'congress' && !sl) { res.federalUnmapped++; dequeue.push(bill.id); continue; }
      if (!canModel) { res.left++; continue; }
      const hash = inputHash({ codebookHash: hashKey, method: 'model', model, bill: modelInput(bill) });
      if (hash === bill.priorHash && !isForcedReread(bill.reason)) { res.unchanged++; dequeue.push(bill.id); continue; }
      if (calls >= maxCalls) { res.left++; continue; }
      calls++;
      forModel.push({ bill, hash });
    }

    const fail = (bill: QueuedBill, err: unknown) => {
      res.modelErrors++;
      if (res.modelErrors <= 5) log(`model error on ${bill.id}: ${(err as Error).message.slice(0, 160)}`);
      return null;
    };
    let answers: Array<{ bill: QueuedBill; hash: string; tags: AnyTags } | null>;
    if (batchCall) {
      const batches: Array<typeof forModel> = [];
      for (let i = 0; i < forModel.length; i += batchSize) batches.push(forModel.slice(i, i + batchSize));
      const out = await mapLimit(batches, concurrency, async (batch) => {
        if (res.usageLimit) return batch.map(() => null); // stopped: leave these queued, count no error
        let raw: Array<string | Error>;
        try { raw = await batchCall(system, schema, batch.map(({ bill }) => renderBill(modelInput(bill)))); }
        catch (err) {
          if (err instanceof UsageLimitError) { res.usageLimit ??= err.message; log(err.message); return batch.map(() => null); }
          return batch.map(({ bill }) => fail(bill, err));
        }
        return batch.map(({ bill, hash }, i) => {
          try {
            if (raw[i] instanceof Error) throw raw[i];
            return { bill, hash, tags: fromAnswer(raw[i] as string) };
          } catch (err) { return fail(bill, err); }
        });
      });
      answers = out.flat();
    } else {
      answers = await mapLimit(forModel, concurrency, async ({ bill, hash }) => {
        try {
          return { bill, hash, tags: fromAnswer(await call!(system, schema, renderBill(modelInput(bill)))) };
        } catch (err) { return fail(bill, err); }
      });
    }
    for (const a of answers) {
      if (!a) { res.left++; continue; }
      done.push({ billId: a.bill.id, tags: a.tags, method: 'model', model, promptVersion, hash: a.hash,
        status: publishModel ? 'published' : 'held' });
      dequeue.push(a.bill.id);
      res.byModel++;
      if (a.bill.source === 'congress') res.federalByModel++;
    }
    for (const c of done) {
      if (c.tags.ceremonial) res.ceremonial++;
      else if (tagCount(c.tags)) res.withTags++;
      else res.noTopic++;
    }
    if (!dryRun) await writePage(vocab, done, dequeue);
    if (res.usageLimit) { log('stopping: usage limit reached; the rest stays queued'); break; }
    log(`page done: ${res.seen} seen, ${res.bySubjectMap} subject-map, ${res.byModel} model, ${res.unchanged} unchanged, ${res.left} left`);
  }

  log(`${dryRun ? 'DRY RUN, nothing written. ' : ''}vocabulary ${vocab}; seen ${res.seen}; subject-map ${res.bySubjectMap}; model ${res.byModel} `
    + `(${publishModel ? 'published' : 'held'}); unchanged ${res.unchanged}; ceremonial ${res.ceremonial}; `
    + `with tags ${res.withTags}; no topic ${res.noTopic}; left in queue ${res.left}; model errors ${res.modelErrors}`);
  // Fail loudly (job health sees it) when the model was tried and nothing came back.
  if (res.modelErrors > 0 && res.byModel === 0 && !res.usageLimit) {
    throw new Error(`record-topics: every model call failed (${res.modelErrors}); bills stay queued`);
  }
  return res;
}
