/**
 * client.ts — LegiScan API client for the refresh job.
 *
 * Two limits drive the design (LegiScan email, effective 2026-10-01):
 *  - free tier = 10,000 queries a month, so every call is counted in
 *    `essentials.legiscan_query_counter` (the old file counter cannot survive on a Render cron);
 *  - about 2 requests a second, so calls are spaced at least MIN_GAP_MS apart.
 *
 * 🔴 Every call reserves its query BEFORE it is made, through `essentials.legiscan_take_query` (CA_0459).
 * That one database function is the gate for TypeScript and Python alike (scripts/lib/legiscan_counted.py):
 * everyone stops at 9,900 a month, and RESEARCH callers stop at 1,500 of their own. A caller is research
 * unless it calls `useProductionShare()` first; only the weekly jobs do (refresh.ts, federalVotesRefresh.ts).
 * Why: in November 2026 research scripts called the API directly, uncounted, and the shared key ran out
 * (LegiScan 10,015 vs our counter 8,137); the weekly job then failed for two weeks.
 * Never call api.legiscan.com any other way: legiscan/noDirectCalls.test.ts fails the build if you do.
 * Only the API key and public bill queries leave our systems. No user data.
 */
import { pool } from '../db.js';
import { datasetQuery, ourCopyQuery } from './datasetQuery.js';

const LEGISCAN_BASE = 'https://api.legiscan.com/';
export const MONTHLY_QUERY_CAP = 10_000;
/** Stop this many queries short of the cap, as a margin. */
export const BUDGET_MARGIN = 100;
const MIN_GAP_MS = 600;

let lastCallAt = 0;

export function currentMonth(now = new Date()): string {
  return now.toISOString().slice(0, 7);
}

export async function readQueriesThisMonth(): Promise<number> {
  const { rows } = await pool.query(
    'SELECT queries FROM essentials.legiscan_query_counter WHERE month = $1',
    [currentMonth()],
  );
  return rows.length ? Number(rows[0].queries) : 0;
}

/** Research share of the month's queries (CA_0459 enforces it; this copy is for messages and planning). */
export const RESEARCH_MONTHLY_SHARE = 1_500;

let production = false;

/** Spend production's budget instead of the research share. Only the weekly jobs call this. */
export function useProductionShare(): void {
  production = true;
}

/**
 * Reserve one query (counted at once, whatever the answer turns out to be) and space the calls.
 * Throws when the month's budget is spent: the 9,900 overall, or the research share.
 */
async function reserveQuery(): Promise<void> {
  const { rows } = await pool.query(
    'SELECT queries, research_queries FROM essentials.legiscan_take_query($1)',
    [!production],
  );
  if (!rows.length) {
    const used = await readQueriesThisMonth();
    if (used >= MONTHLY_QUERY_CAP - BUDGET_MARGIN) {
      throw new Error(`LegiScan budget nearly exhausted: ${used}/${MONTHLY_QUERY_CAP} this month`);
    }
    throw new Error(
      `LegiScan research share used up: ${RESEARCH_MONTHLY_SHARE} research queries this month ` +
      `(${used}/${MONTHLY_QUERY_CAP} overall). Read the datasets on disk (LEGISCAN_DATASETS) instead.`,
    );
  }

  const wait = MIN_GAP_MS - (Date.now() - lastCallAt);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCallAt = Date.now();
}

function queryUrl(apiKey: string, op: string, params: Record<string, string>): URL {
  const url = new URL(LEGISCAN_BASE);
  url.searchParams.set('key', apiKey);
  url.searchParams.set('op', op);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function legiscanQuery(
  apiKey: string,
  op: string,
  params: Record<string, string> = {},
): Promise<any> {
  // Bulk datasets on disk instead of the API: no query spent, the counter untouched (datasetQuery.ts).
  const datasets = process.env.LEGISCAN_DATASETS;
  if (datasets) return datasetQuery(datasets, op, params);
  // Our copy first, always (Chris, 2026-12-17): a bill, roll call, member list or bill list we already hold is read
  // from it, and no query is spent. LEGISCAN_LIVE=1 asks LegiScan anyway, for a change newer than our copy.
  if (!/^(1|true|yes)$/i.test(process.env.LEGISCAN_LIVE ?? '')) {
    const ours = await ourCopyQuery(op, params);
    if (ours) return ours;
  }
  // A dataset download goes through legiscanDatasetZip only, which claims the version first (CA_0753).
  if (op === 'getDataset') {
    throw new Error('legiscanQuery refuses getDataset: use getDatasetZip (legiscan/datasetSource.ts), which reads our copy first ' +
      'and asks LegiScan only for a version ops.legiscan_dataset_served has never seen (CA_0753)');
  }
  await reserveQuery();

  const url = queryUrl(apiKey, op, params);

  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`LegiScan ${op} HTTP ${res.status}`);
  const data: any = await res.json();
  if (data?.status !== 'OK') {
    // Never echo the request URL: it carries the API key.
    throw new Error(`LegiScan ${op} error: ${JSON.stringify(data?.alert ?? data).slice(0, 300)}`);
  }
  return data;
}

/**
 * Pull the base64 `zip` field out of a getDataset response WITHOUT parsing the JSON.
 *
 * 🔴 WHY: a big dataset is a JSON string of base64 (the US Congress one is 63 MiB of zip, 85 MiB of JSON).
 * `res.json()` holds the text and the parsed copy at once, then Buffer.from holds the zip as well, and
 * peak memory passed a 256 MiB heap. This reads the body chunk by chunk, decodes the base64 as it
 * arrives, and keeps only the zip bytes. The `zip` field comes last in LegiScan's answer. PHP escapes
 * "/" as "\/" inside JSON strings, so that escape is undone here; any other escape is an error.
 * An answer with no `zip` field is an error reply: the first part of it is returned in the message.
 */
export async function zipFromDatasetStream(body: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const MARK = '"zip":"';
  const parts: Buffer[] = [];
  let head = '';
  let first = '';
  let inZip = false;
  let carry = '';
  let done = false;
  for await (const raw of body) {
    let text = Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength).toString('latin1');
    if (!inZip) {
      if (first.length < 400) first += text.slice(0, 400 - first.length);
      head += text;
      const at = head.indexOf(MARK);
      if (at < 0) { head = head.slice(-(MARK.length - 1)); continue; }
      text = head.slice(at + MARK.length);
      head = '';
      inZip = true;
    }
    text = (carry + text).replace(/\\\//g, '/');
    carry = '';
    const quote = text.indexOf('"');
    if (quote >= 0) { text = text.slice(0, quote); done = true; }
    if (!done && text.endsWith('\\')) { carry = '\\'; text = text.slice(0, -1); }
    if (/\\/.test(text)) throw new Error('LegiScan dataset: unexpected escape in the zip data');
    const whole = done ? text.length : text.length - (text.length % 4);
    if (whole) parts.push(Buffer.from(text.slice(0, whole), 'base64'));
    carry = text.slice(whole) + carry;
    if (done) break;
  }
  if (!inZip) {
    throw new Error(`LegiScan dataset reply had no zip: ${first.replace(/key=[^&"\s]+/g, 'key=…').slice(0, 300)}`);
  }
  return Buffer.concat(parts);
}

/**
 * A dataset download that must not be made. `kind`:
 *  - 'repeat': ops.legiscan_dataset_served already holds this session + hash (sent to us, or asked for, before).
 *    Asking again is the repeat download LegiScan suspended us for (2026-11-13, 2026-12-09). Read our copy.
 *  - 'legiscan': LegiScan itself refused (a suspension message). Only a person can fix that, with LegiScan.
 *  - 'gate': the claim could not be checked (database error, function missing). Fails closed: no call made.
 */
export class DatasetRefused extends Error {
  constructor(readonly kind: 'repeat' | 'legiscan' | 'gate', readonly sessionId: number, message: string) {
    super(message);
    this.name = 'DatasetRefused';
  }
}

/** LegiScan's suspension reply, once one has been seen in this process (legiscanDatasetZip). */
let suspendedReply: string | null = null;

export interface DatasetRef {
  session_id: number;
  dataset_hash: string;
  access_key: string;
}

/** The claim and receipt calls; pool by default, a fake in tests. */
export interface ClaimDb {
  query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }>;
}

/**
 * getDataset as a streamed download (the JSON is never held, only the zip). Returns the dataset ZIP.
 *
 * 🔴 Claims (session_id, dataset_hash) in ops.legiscan_dataset_served BEFORE the call (CA_0753) and refuses if the
 * pair is already there. There is no override. Callers read our copy first (datasetSource.ts getDatasetZip); this is
 * the last resort, for a version LegiScan has never sent us. The claim stands even if the download then fails:
 * LegiScan may have counted it, so a retry would be a repeat.
 */
export async function legiscanDatasetZip(
  apiKey: string,
  ds: DatasetRef,
  opts: { state?: string | null; caller: string; db?: ClaimDb },
): Promise<Buffer> {
  const db: ClaimDb = opts.db ?? pool;
  // After one suspension reply, this process asks LegiScan for no more datasets (a run would otherwise ask for every
  // changed session and be refused each time). The next run tries again.
  if (suspendedReply) {
    throw new DatasetRefused('legiscan', ds.session_id,
      `LegiScan dataset ${ds.session_id}: not asked, because LegiScan refused a dataset earlier in this run (${suspendedReply.slice(0, 200)})`);
  }
  let claimed: boolean;
  try {
    const { rows } = await db.query('SELECT ops.legiscan_claim_dataset($1, $2, $3, $4) AS ok',
      [ds.session_id, ds.dataset_hash, opts.state ?? null, opts.caller]);
    claimed = rows[0]?.ok === true;
  } catch (err) {
    throw new DatasetRefused('gate', ds.session_id,
      `LegiScan dataset ${ds.session_id}: could not check ops.legiscan_dataset_served (${(err as Error).message.slice(0, 200)}); no call made`);
  }
  if (!claimed) {
    throw new DatasetRefused('repeat', ds.session_id,
      `LegiScan dataset ${ds.session_id} hash ${ds.dataset_hash.slice(0, 10)} was sent to us before (ops.legiscan_dataset_served): ` +
      'downloading it again is a repeat LegiScan suspends us for. No call made. Read the legiscan-datasets bucket or a Mac copy; ' +
      'if neither has it, ask LegiScan in writing first (CA_0753)');
  }
  await reserveQuery();
  const url = queryUrl(apiKey, 'getDataset', { id: String(ds.session_id), access_key: ds.access_key });
  const res = await fetch(url, { signal: AbortSignal.timeout(10 * 60_000) });
  if (!res.ok || !res.body) throw new Error(`LegiScan getDataset HTTP ${res.status}`);
  let zip: Buffer;
  try {
    zip = await zipFromDatasetStream(res.body as unknown as AsyncIterable<Uint8Array>);
  } catch (err) {
    const msg = (err as Error).message;
    if (/suspended|excessive downloads/i.test(msg)) {
      suspendedReply = msg;
      // LegiScan sent nothing, so the pair may be claimed again once access returns (CA_0754).
      await db.query('SELECT ops.legiscan_mark_refused($1, $2)', [ds.session_id, ds.dataset_hash]).catch((e: Error) => {
        console.error(`[legiscan] dataset ${ds.session_id}: refused by LegiScan, and could not mark it refused (${e.message.slice(0, 200)}); ` +
          'it stays claimed, so this version will not be asked for again');
      });
      throw new DatasetRefused('legiscan', ds.session_id, msg);
    }
    throw err;
  }
  await db.query('SELECT ops.legiscan_mark_received($1, $2)', [ds.session_id, ds.dataset_hash]).catch((err: Error) => {
    console.error(`[legiscan] dataset ${ds.session_id}: received, but could not stamp received_at (${err.message.slice(0, 200)})`);
  });
  return zip;
}
