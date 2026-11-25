/**
 * blindness.ts — G8's blindness check, run by `local:trust write` itself on each second reader's transcript.
 *
 * A second reader must tag from its own worklist alone. The forbid list is built here, in code, never typed by
 * the runner: every file in the city folder (and a fixed list of names that may not exist yet) EXCEPT what that
 * pass's reader is handed — its own worklist, the saved texts its worklist rows name, and its own output file.
 * Pass 1's rows name no texts, so pass 1 forbids the whole store. Each path is named twice when the city folder
 * sits behind a symlink (`/var` and `/private/var` on macOS), because the scan matches paths as written.
 *
 * The scan is the library behind `topic-blindness-check` (backend/scripts/lib/blindnessCheck.ts:
 * scanTranscript + summarise), so the rules for what counts as a read are the same everywhere. On top of a
 * PASS, the transcript must show THIS reader's work: a read of this pass's worklist and a write of this pass's
 * output, both under this city folder (sawWork says what counts). A transcript with neither is some other session's.
 *
 * What it cannot stop: a runner who fabricates a transcript. It stops a mistaken or lazy PASS — the wrong
 * transcript, a typed PASS line, a forbid list that left something out. Filesystem reads only.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, posix } from 'node:path';
import { isEmptyForbidden, scanTranscript, summarise } from '../lib/blindnessCheck.js';
import { STORE_DIR } from './store.js';

export type PassNo = 1 | 2;

export interface PassBlindness {
  pass: PassNo;
  /** The transcript's absolute path when it was checked (it lives outside the city folder and may be gone). */
  transcript: string;
  transcript_sha256: string;
  /** Tool calls the scan read. A PASS over 0 calls is NO_EVIDENCE. */
  tool_calls: number;
  /** The forbid list used, absolute paths. */
  forbid: string[];
  verdict: 'PASS' | 'FAIL' | 'NO_EVIDENCE' | 'ERROR';
  detail: string;
}

export const worklistRel = (n: PassNo): string => `draw/pass${n}-worklist.json`;
export const outputRel = (n: PassNo): string => `second-reader/pass${n}.json`;

/** City-relative names no reader may touch whether or not they exist yet (beyond those found on disk). */
const NAMED = [
  'full.json', 'deep.json', 'roster.json', 'known-votes.json', 'prereg.json', 'prereg.sha256', 'prereg-runs',
  'draw/draw.json', 'draw/pass1-worklist.json', 'draw/pass2-worklist.json', 'draw/pass2-missing-text.json',
  'hidden.json', 'hand-read.json', 'calendar.json', 'confirmations.json', 'second-reader/pass1.json',
  'second-reader/pass2.json', 'second-reader/agreement.md', 'second-reader/disagreements.md',
  'second-reader/resolved.json', 'second-reader/hidden-rulings.json', 'trust.json', 'TRUST.md',
];

/** Every file under `dir`, relative, posix separators. Symlinks are listed, never followed. */
function walk(dir: string, rel = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(dir, rel))) {
    const r = rel ? `${rel}/${name}` : name;
    const st = lstatSync(join(dir, r));
    if (st.isDirectory()) out.push(...walk(dir, r));
    else out.push(r);
  }
  return out;
}

/** The store texts a pass's worklist rows name, city-relative. Throws when the worklist cannot be read. */
function worklistTexts(cityDir: string, n: PassNo): string[] {
  const rows: unknown = JSON.parse(readFileSync(join(cityDir, worklistRel(n)), 'utf8'));
  if (!Array.isArray(rows)) throw new Error(`${worklistRel(n)} is not a JSON array of rows`);
  return rows.flatMap((r) => (typeof r?.text_store_path === 'string' && r.text_store_path.trim() ? [posix.normalize(`${STORE_DIR}/${r.text_store_path}`)] : []));
}

/** The pass's forbid list and what it is handed. Throws when pass 2's worklist cannot be read. */
export function forbidList(cityDir: string, n: PassNo): { forbid: string[]; allowed: string[]; worklist: string; output: string } {
  const allowedRel = [worklistRel(n), outputRel(n), ...(n === 2 ? worklistTexts(cityDir, 2) : [])];
  const allowed = new Set(allowedRel);
  const rels = new Set<string>([...NAMED, ...walk(cityDir)]);
  // Pass 1 is handed no text at all: the whole store is forbidden, files saved later included.
  if (n === 1) {
    for (const r of [...rels]) if (r.startsWith(`${STORE_DIR}/`)) rels.delete(r);
    rels.add(STORE_DIR);
  }
  // Never forbid a handed file, or a folder that holds one (a forbidden folder matches everything under it).
  const forbidRel = [...rels].filter((r) => !allowed.has(r) && !allowedRel.some((a) => a.startsWith(`${r}/`))).sort();
  let real = cityDir;
  try {
    real = realpathSync(cityDir);
  } catch {
    /* the folder must exist for the walk above; keep the given path */
  }
  const bases = real === cityDir ? [cityDir] : [cityDir, real];
  const forbid = bases.flatMap((b) => forbidRel.map((r) => join(b, r)));
  return { forbid, allowed: allowedRel.map((r) => join(cityDir, r)), worklist: join(cityDir, worklistRel(n)), output: join(cityDir, outputRel(n)) };
}

const norm = (p: string, cwd: string | undefined): string => {
  const home = homedir();
  let s = p.trim().replace(/^~(?=\/|$)/, home);
  if (!s.startsWith('/') && cwd) s = posix.resolve(cwd, s);
  return posix.normalize(s).replace(/\/+$/, '').toLowerCase();
};

const esc = (p: string): string => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Does the (case-folded) command name exactly `p`: not as the start of a longer path (`pass1.json.bak`)? */
const namesPath = (cmd: string, p: string): boolean => new RegExp(`${esc(p)}(?![\\w.\\-/])`).test(cmd);

/**
 * Did the transcript read `worklist` and write `output` (any of their spellings)?
 *
 * A write is the Write/Edit/MultiEdit tool at the output path; a Bash redirect or `tee` into it; or (fix wave 7) one
 * Bash command that names BOTH the exact worklist path and the exact output path, such as
 * `python3 -I <script> <worklist> <output>`. That proves what the redirect form proves: this session handled this
 * pass's worklist and this pass's output. Naming only one of them is not a write.
 */
export function sawWork(transcriptJsonl: string, worklist: string[], output: string[]): { read: boolean; wrote: boolean } {
  const wl = new Set(worklist.map((p) => norm(p, undefined)));
  const out = new Set(output.map((p) => norm(p, undefined)));
  let read = false;
  let wrote = false;
  for (const text of transcriptJsonl.split('\n')) {
    if (!text.trim()) continue;
    let obj: { cwd?: unknown; message?: { content?: unknown } };
    try {
      obj = JSON.parse(text);
    } catch {
      continue;
    }
    const content = obj?.message?.content;
    if (!Array.isArray(content)) continue;
    const cwd = typeof obj.cwd === 'string' ? obj.cwd : undefined;
    for (const item of content) {
      if (item?.type !== 'tool_use' || !item.input || typeof item.input !== 'object') continue;
      const name = String(item.name ?? '');
      const fp = typeof item.input.file_path === 'string' ? norm(item.input.file_path, cwd) : null;
      const cmd = typeof item.input.command === 'string' ? item.input.command.toLowerCase() : null;
      if (name === 'Read' && fp && wl.has(fp)) read = true;
      if (['Write', 'Edit', 'MultiEdit'].includes(name) && fp && out.has(fp)) wrote = true;
      if (name === 'Bash' && cmd) {
        if ([...wl].some((p) => cmd.includes(p))) read = true;
        if ([...out].some((p) => new RegExp(`(>|\\btee\\s+(-a\\s+)?)\\s*["']?${esc(p)}`).test(cmd))) wrote = true;
        if ([...wl].some((p) => namesPath(cmd, p)) && [...out].some((p) => namesPath(cmd, p))) wrote = true;
      }
    }
  }
  return { read, wrote };
}

/** Run the blindness check for one pass on one transcript. Never throws: a problem is an ERROR verdict. */
export function checkBlindness(cityDir: string, n: PassNo, transcriptPath: string): PassBlindness {
  const base = { pass: n, transcript: transcriptPath, transcript_sha256: '', tool_calls: 0, forbid: [] as string[] };
  if (!isAbsolute(transcriptPath)) return { ...base, verdict: 'ERROR', detail: `--transcript-pass${n} must be an absolute path (got ${transcriptPath})` };
  if (!existsSync(transcriptPath)) return { ...base, verdict: 'ERROR', detail: `the pass-${n} transcript ${transcriptPath} does not exist` };
  const bytes = readFileSync(transcriptPath);
  const sha = createHash('sha256').update(bytes).digest('hex');
  let list: ReturnType<typeof forbidList>;
  try {
    list = forbidList(cityDir, n);
  } catch (e) {
    return { ...base, transcript_sha256: sha, verdict: 'ERROR', detail: `cannot build the pass-${n} forbid list: ${(e as Error).message}` };
  }
  const home = homedir();
  const forbid = list.forbid.filter((f) => !isEmptyForbidden(f, home));
  const text = bytes.toString('utf8');
  const scan = scanTranscript(text, forbid, home);
  const v = summarise(scan);
  const rec = { ...base, transcript_sha256: sha, tool_calls: scan.toolCalls, forbid };
  if (v.status !== 'PASS') return { ...rec, verdict: v.status, detail: v.text };
  const spell = (p: string) => {
    try {
      return [p, join(realpathSync(cityDir), p.slice(cityDir.length))];
    } catch {
      return [p];
    }
  };
  const w = sawWork(text, spell(list.worklist), spell(list.output));
  if (!w.read || !w.wrote) {
    const missing = [!w.read ? `no read of ${list.worklist}` : '', !w.wrote ? `no write of ${list.output}` : ''].filter(Boolean).join(' and ');
    return { ...rec, verdict: 'FAIL', detail: `the transcript shows ${missing}: it is some other session's transcript, not this pass's reader in this city folder` };
  }
  return { ...rec, verdict: 'PASS', detail: v.text };
}
