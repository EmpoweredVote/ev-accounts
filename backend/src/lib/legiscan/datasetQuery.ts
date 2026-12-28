/**
 * datasetQuery.ts — answer LegiScan API calls from bulk datasets already on disk.
 *
 * Set LEGISCAN_DATASETS=<dir> and `legiscanQuery` (client.ts) reads the datasets instead of calling
 * the API: no query is spent and the monthly counter is not touched. <dir> holds one folder per
 * dataset, named <ST>-<session_id>, each laid out as LegiScan's zip unpacks:
 *   <ST>-<session_id>/<ST>/<session folder>/{bill,vote,people}/<…>.json
 * LEGISCAN_DATASET_STATES=TN,WA (optional) limits the folders read. A session the folder names that is not on this computer
 * comes back from our storage first (sessionDoor.ts), or the query throws.
 *
 * Why (gun-policy Stage 5, Tennessee, 2026-11-14): the key reached its November cap, and the runner
 * ruled "Use on-file roll calls". The bulk files carry the same bill, roll-call and person objects
 * as getBill, getRollCall and getPerson, so the Stage 5 roll-call match, evidence lines and verifier
 * read them unchanged. A dataset is a snapshot: a vote taken after it was pulled is not there.
 *
 * Answers getSessionList, getMasterListRaw, getBill, getRollCall and getSessionPeople. Any other
 * operation throws, never falling back to the API.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listedSessions, sessionFolders, sessionNames, sessionOfRollCall, sessionPath } from './sessionDoor.js';

/** Roll call numbers from here on are convert.py's own. */
const MADE_UP_ROLL_CALL = 90_000_000;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

interface Session {
  state: string;
  dir: string;
  meta: Json;
  /** bill_id → bill file, built on first use. */
  bills?: Map<number, string>;
}

const readJson = (p: string): Json => JSON.parse(readFileSync(p, 'utf8'));

const opened = new Map<string, Session[]>();
/** The sessions in one session folder (one; none when it holds no bill or names another session). */
function open(folder: string): Session[] {
  const hit = opened.get(folder);
  if (hit) return hit;
  const m = /([A-Z]{2})-(\d+)$/.exec(folder);
  const out: Session[] = [];
  const stDir = m ? join(folder, m[1]) : '';
  for (const s of m && existsSync(stDir) ? readdirSync(stDir).sort() : []) {
    const dir = join(stDir, s);
    const billDir = join(dir, 'bill');
    const first = existsSync(billDir) ? readdirSync(billDir).find((f) => f.endsWith('.json')) : undefined;
    if (!first) continue;
    const meta = readJson(join(billDir, first)).bill?.session;
    if (!meta || Number(meta.session_id) !== Number(m![2])) continue;
    out.push({ state: m![1], dir, meta: { ...meta, state_abbr: m![1] } });
  }
  opened.set(folder, out);
  return out;
}

const states = (): string[] | null => {
  const s = (process.env.LEGISCAN_DATASET_STATES ?? '').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);
  return s.length ? [...new Set(s)].sort() : null;
};

const ofState = new Map<string, Session[]>();
/** Every session of the state that the folder names, each one on this computer (sessionDoor.ts brings back a missing one, or throws). */
function stateSessions(root: string, st: string): Session[] {
  const key = `${root}|${st}`;
  const got = ofState.get(key) ?? sessionFolders(st, root).sort().flatMap(open);
  ofState.set(key, got);
  return got;
}

/** What to look through when nothing names the session: the states asked for, or else what is on this computer. `away`: the rest. */
function searchable(root: string): { sessions: Session[]; away: string[] } {
  const only = states();
  if (only) return { sessions: only.flatMap((st) => stateSessions(root, st)), away: [] };
  const names = sessionNames(root);
  const isHere = (n: string) => existsSync(join(root, n, n.slice(0, 2)));
  return { sessions: names.filter(isHere).flatMap((n) => open(join(root, n))), away: names.filter((n) => !isHere(n)) };
}

function billIndex(s: Session): Map<number, string> {
  if (!s.bills) {
    s.bills = new Map();
    const billDir = join(s.dir, 'bill');
    for (const f of readdirSync(billDir)) {
      if (!f.endsWith('.json')) continue;
      const p = join(billDir, f);
      s.bills.set(Number(readJson(p).bill.bill_id), p);
    }
  }
  return s.bills;
}

/** The one session with this number. `all`: any session we hold, not only those the folder names. */
function sessionById(root: string, id: string, all: boolean): Session {
  const only = states();
  const names = [...new Set([...sessionNames(root), ...(all ? listedSessions().keys() : [])])]
    .filter((n) => n.slice(3) === String(id) && (!only || only.includes(n.slice(0, 2))));
  const s = names.flatMap((n) => open(sessionPath(n, root)))[0];
  if (!s) throw new Error(`LegiScan session ${id}: no dataset on disk`);
  return s;
}

const away = (what: string, names: string[]): Error => new Error(`LegiScan ${what}: cannot tell. ${names.length} sessions of this folder are in our storage, not on this ` +
  `computer (${names.slice(0, 5).join(', ')}…). Set LEGISCAN_DATASET_STATES to the bill's state and they come back.`);

/** `all`: answer from any session we hold (ourCopyQuery), not only those the folder names. */
export function datasetQuery(root: string, op: string, params: Record<string, string> = {}, { all = false } = {}): Json {
  switch (op) {
    case 'getSessionList': {
      const st = String(params.state ?? '').toUpperCase();
      const only = states();
      return { status: 'OK', sessions: st && (!only || only.includes(st)) ? stateSessions(root, st).map((s) => s.meta) : [] };
    }
    case 'getMasterListRaw': {
      const s = sessionById(root, params.id, all);
      const masterlist: Json = { session: s.meta };
      let i = 0;
      for (const p of billIndex(s).values()) {
        const b = readJson(p).bill;
        masterlist[String(i++)] = { bill_id: b.bill_id, number: b.bill_number, change_hash: b.change_hash, url: b.url, status_date: b.status_date, status: b.status, last_action_date: b.history?.at?.(-1)?.date ?? '', last_action: b.history?.at?.(-1)?.action ?? '', title: b.title, description: b.description };
      }
      return { status: 'OK', masterlist };
    }
    case 'getBill': {
      const id = Number(params.id);
      // ourCopyQuery passes the session our database files the bill under, so only that dataset is indexed.
      const look = params.session_id ? { sessions: [sessionById(root, params.session_id, all)], away: [] } : searchable(root);
      for (const s of look.sessions) {
        const p = billIndex(s).get(id);
        if (p) return { status: 'OK', ...readJson(p) };
      }
      if (look.away.length) throw away(`bill ${params.id}`, look.away);
      throw new Error(`LegiScan bill ${params.id}: not in the datasets on disk`);
    }
    case 'getRollCall': {
      const file = (s: Session) => join(s.dir, 'vote', `${Number(params.id)}.json`);
      const only = states();
      // The list names the session, so one that is not on this computer comes back. It must then hold the roll call.
      const name = sessionOfRollCall(Number(params.id));
      if (name && (!only || only.includes(name.slice(0, 2))) && (all || sessionNames(root).includes(name))) {
        const s = open(sessionPath(name, root)).find((x) => existsSync(file(x)));
        if (!s) throw new Error(`LegiScan roll call ${params.id}: ${name} should hold it (rollcalls.gz) and does not. No LegiScan call made.`);
        return { status: 'OK', ...readJson(file(s)) };
      }
      // A session not in the list yet. Whatever is in the list and away is ruled out by the list.
      for (const s of searchable(root).sessions) if (existsSync(file(s))) return { status: 'OK', ...readJson(file(s)) };
      if (all && Number(params.id) >= MADE_UP_ROLL_CALL) throw new Error(`Roll call ${params.id}: a number of our own Open States conversion, in no session we hold. LegiScan does not know it.`);
      throw new Error(`LegiScan roll call ${params.id}: not in the datasets on disk`);
    }
    case 'getSessionPeople': {
      const s = sessionById(root, params.id, all);
      const peopleDir = join(s.dir, 'people');
      const people = existsSync(peopleDir)
        ? readdirSync(peopleDir).filter((f) => f.endsWith('.json')).sort().map((f) => readJson(join(peopleDir, f)).person)
        : [];
      return { status: 'OK', sessionpeople: { session: s.meta, people } };
    }
    default:
      throw new Error(`LegiScan ${op}: not answered from the datasets on disk (LEGISCAN_DATASETS is set)`);
  }
}

/**
 * "Our copy first" for every caller (Chris, 2026-12-17: "we should always check our db first"). Called by client.ts
 * legiscanQuery before any LegiScan query, when no LEGISCAN_DATASETS is set: answers from the LegiScan datasets we
 * already hold (the Mac cache), or returns null and the caller asks LegiScan.
 *   - getRollCall, getSessionPeople, getMasterListRaw: from the dataset on disk, when we hold that session.
 *   - getBill: our database says which LegiScan session holds the bill (legislative_bills.external_id
 *     'legiscan-<bill_id>'), and that dataset is read. A bill not in our database is asked of LegiScan.
 * A dataset is a snapshot: a change after it was pulled is not there. LEGISCAN_LIVE=1 skips our copy (client.ts).
 * 🔴 A session we hold that is not on this computer comes back from our storage, or this throws: it is never a reason to ask
 * LegiScan (sessionDoor.ts).
 * The cache: LEGISCAN_CACHE (`none` = do not look), else <workspace>/.planning/research/legiscan-cache/datasets above the working folder
 * (the same folder scripts/legiscan/fetch.py fills). On a server there is none, and this returns null at once.
 */
export const OUR_COPY_OPS = new Set(['getBill', 'getRollCall', 'getSessionPeople', 'getMasterListRaw']);

export function ourCopyRoot(cwd = process.cwd()): string | null {
  const env = process.env.LEGISCAN_CACHE;
  if (env === 'none') return null;
  if (env && !existsSync(env)) throw new Error(`LEGISCAN_CACHE=${env}: no such folder. No LegiScan call made.`);
  if (env) return env;
  for (let dir = cwd, i = 0; i < 12; i++) {
    const c = join(dir, '.planning', 'research', 'legiscan-cache');
    if (existsSync(c)) return join(c, 'datasets'); // the folder itself may be gone: its sessions come back (sessionDoor.ts)
    const up = join(dir, '..');
    if (up === dir) break;
    dir = up;
  }
  return null;
}

type LookupDb = { query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }> };

export async function ourCopyQuery(
  op: string,
  params: Record<string, string>,
  deps: { root?: string | null; db?: LookupDb } = {},
): Promise<Json | null> {
  if (!OUR_COPY_OPS.has(op)) return null;
  const root = deps.root === undefined ? ourCopyRoot() : deps.root;
  if (!root) return null;
  const q = { ...params };
  if (op === 'getBill') {
    const db = deps.db ?? ((await import('../db.js')).pool as unknown as LookupDb);
    const { rows } = await db.query(
      `SELECT s.external_id FROM essentials.legislative_bills b JOIN essentials.legislative_sessions s ON s.id = b.session_id
        WHERE b.external_id = $1 AND s.source = 'legiscan' LIMIT 1`,
      [`legiscan-${Number(params.id)}`],
    );
    if (!rows.length) return null;
    q.session_id = String(rows[0].external_id);
  }
  try {
    return datasetQuery(root, op, q, { all: true });
  } catch (err) {
    if (/not in the datasets on disk|no dataset on disk/.test((err as Error).message)) return null;
    throw err;
  }
}

