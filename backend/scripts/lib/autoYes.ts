// `--auto <log>` for the TypeScript draft-write tools (stance-skills project 2, spec 2026-12-12 §5.2): the log is
// `<batch>/auto-yes-<set>.json`, written by scripts/stage5/auto_yes.py. verifyAutoLog applies the SAME refusals as
// auto_yes.py's verify_log (keep the two in step): wrong set, version or ruling; `ok` not true; a condition that did
// not hold, examined nothing, is malformed, or a condition list that is not exactly the set's; a hashed file changed
// or gone; a file logged "absent" that now exists; a `globs` pattern whose matches differ; ruling files that are not
// the repo's own (outside test mode); the switch process.draft-writes-free off. One more than Python: the log must
// sit in the batch folder it is used for (a log is per batch). Paths in the log are relative to the batch folder.
// What a tool records where a person's words went before: `auto: <set> <sha256 of the log file>` (autoRecorded).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { draftWritesFree, testMode } from './draftWritesSwitch.js';

export type AutoSet = 'batch-write' | 'batch-approve' | 'summary-write' | 'source-batch';

/** auto_yes.py CONDITIONS, by name and in order. */
export const AUTO_CONDITIONS: Record<AutoSet, readonly string[]> = {
  'batch-write': ['switch', 'recipe-checks', 'desk-check', 'draft-season', 'early-check-passed', 'no-held-person', 'plain-words', 'texts-are-the-codes'],
  'batch-approve': ['switch', 'write-and-readback', 'draft-season', 'own-words-skipped-unless-blind-check-passed'],
  'summary-write': ['switch', 'check-db-after-assemble', 'check-db-counts-match-preview', 'two-claude-checks', 'code-unchanged-since-check'],
  'source-batch': ['switch', 'verifier-dry-run', 'stance-gate', 'audit-chair-evidence', 'draft-season'],
};
const VERSION = 1;

/**
 * What every real log of a set rests on, relative to the batch: auto_yes.py REQUIRED, the same lists. `files` must be
 * hashed (a sha256, not "absent"), `maybe` must be listed (a sha256 or "absent"), and each `globs` pattern must be in
 * the log's globs map. A hand-written log that hashed one unrelated file passed before (final review 2026-12-15).
 */
export const AUTO_REQUIRED: Record<AutoSet, { files: readonly string[]; maybe: readonly string[]; globs: readonly string[] }> = {
  'batch-write': { files: ['recipe-log.json', 'recipe.json', 'desk-check.json', 'season.json', 'pids-write.txt', 'gate-output-final.txt', 'research.csv', 'PREVIEW.md'], maybe: ['held.txt', 'moved.txt'], globs: [] },
  'batch-approve': { files: ['season.json', 'research.csv', 'verify-apply.txt', 'stage5-write-apply.txt', 'pids-write.txt'], maybe: ['approve-skip.txt'], globs: ['readback-*.txt'] },
  'summary-write': { files: ['PREVIEW.md', 'summaries.jsonl'], maybe: ['held.md'], globs: ['check-db-*.txt', 'claude-checks/*.json'] },
  'source-batch': { files: ['season.json', 'stances.csv', 'gate-output-final.txt', 'verify-dry-run.txt', 'audit-output.txt'], maybe: [], globs: [] },
};

/**
 * The automatic writer's editor row (CA_0739: the banned, unconfirmed service account stance-pipeline). Outside test
 * mode --auto writes only under this id, whatever EV_AUTO_EDITOR_ID says, so a person's id copied into that variable
 * is refused rather than recorded on rows no person approved.
 */
export const STANCE_PIPELINE_EDITOR_ID = '7af8915d-596f-4ab4-8e2a-e4b6d37ff857';
const RULING = 'process.draft-writes-free';
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const RULINGS_DIR = join(REPO, '.claude', 'skills', 'season-topic-prep', 'rulings');
const SWITCH_RULING = join(RULINGS_DIR, 'process.draft-writes-free.md');
const OWN_WORDS_RULING = join(RULINGS_DIR, 'stage5.own-words-hold.md');

const sha256File = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
const isFile = (p: string) => { try { return statSync(p).isFile(); } catch { return false; } };
const lexists = (p: string) => { try { statSync(p); return true; } catch { return existsSync(p); } };
const py = (v: unknown) => (typeof v === 'string' ? `'${v}'` : v === undefined ? 'None' : JSON.stringify(v));

export const autoRecorded = (set: AutoSet, sha: string) => `auto: ${set} ${sha}`;

/** fnmatch, as Python's glob uses it: `*`, `?`, `[...]` (`[!...]` negates); everything else literal. */
function fnmatchRe(pat: string): RegExp {
  let re = '';
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i];
    if (c === '*') re += '.*';
    else if (c === '?') re += '.';
    else if (c === '[') {
      const j = pat.indexOf(']', i + 2);
      if (j < 0) { re += '\\['; continue; }
      let body = pat.slice(i + 1, j).replace(/\\/g, '\\\\');
      if (body.startsWith('!')) body = '^' + body.slice(1);
      else if (body.startsWith('^')) body = '\\' + body;
      re += `[${body}]`; i = j;
    } else re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 's');
}
const MAGIC = /[*?[]/;

/** Python glob.glob(join(base, pat)), relative to base. Wildcards only in the last part (all auto_yes.py patterns are). */
function globRel(base: string, pat: string): string[] | null {
  const dir = dirname(pat); const name = basename(pat);
  if (MAGIC.test(dir)) return null;
  const abs = resolve(base, dir);
  if (!MAGIC.test(name)) return lexists(join(abs, name)) ? [normalize(join(dir, name))] : [];
  let names: string[];
  try { names = readdirSync(abs); } catch { return []; }
  const re = fnmatchRe(name);
  return names.filter((n) => (name.startsWith('.') || !n.startsWith('.')) && re.test(n)).map((n) => relative(base, join(abs, n))).sort();
}

/** Problems with using the log at `logPath` for a `wantSet` write in the batch folder `baseDir`; ok gives the log's sha256. */
export function verifyAutoLog(logPath: string, wantSet: AutoSet, baseDir: string): { ok: true; sha256: string } | { ok: false; problems: string[] } {
  let log: any;
  try { log = JSON.parse(readFileSync(logPath, 'utf8')); } catch (e) { return { ok: false, problems: [`the log ${logPath} cannot be read: ${(e as Error).message}`] }; }
  if (!log || typeof log !== 'object' || Array.isArray(log)) return { ok: false, problems: [`the log ${logPath} is not an object`] };
  const bad: string[] = [];
  const base = resolve(baseDir);
  if (dirname(resolve(logPath)) !== base) bad.push(`the log ${logPath} is not in the batch folder ${base}`);
  if (log.set !== wantSet) bad.push(`the log is for ${py(log.set)}, not '${wantSet}'`);
  if (log.version !== VERSION) bad.push(`the log is version ${py(log.version)}, not ${VERSION}`);
  if (log.ruling !== RULING) bad.push(`the log names ruling ${py(log.ruling)}, not ${RULING}`);
  const conds = log.conditions;
  if (!Array.isArray(conds) || conds.length === 0) bad.push('the log has no conditions');
  else {
    const want = AUTO_CONDITIONS[wantSet] ?? [];
    const got = conds.map((c: any) => (c && typeof c === 'object' && !Array.isArray(c) ? c.name : null));
    if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`the log lists conditions ${JSON.stringify(got)}, not every condition of ${wantSet}: ${JSON.stringify(want)}`);
    for (const c of conds) {
      if (!c || typeof c !== 'object' || Array.isArray(c)) { bad.push(`a condition entry is not an object: ${String(JSON.stringify(c)).slice(0, 60)}`); continue; }
      if (c.held !== true) bad.push(`condition ${c.name} did not hold`);
      if (!(Number.isInteger(c.examined) && c.examined > 0)) bad.push(`condition ${c.name} examined nothing`);
    }
  }
  if (log.ok !== true) bad.push('the log is not ok');
  const files = log.files;
  if (!files || typeof files !== 'object' || Array.isArray(files) || Object.keys(files).length === 0) bad.push('the log hashed no file');
  else {
    for (const [rel, want] of Object.entries(files)) {
      const p = resolve(base, rel);
      if (want === 'absent') { if (lexists(p)) bad.push(`${rel} appeared since the check`); }
      else if (!isFile(p)) bad.push(`${rel} is gone since the check`);
      else if (sha256File(p) !== want) bad.push(`${rel} changed since the check`);
    }
  }
  const req = AUTO_REQUIRED[wantSet];
  if (req && files && typeof files === 'object' && !Array.isArray(files)) {
    for (const rel of req.files) if (!/^[0-9a-f]{64}$/.test(String(files[rel] ?? ''))) bad.push(`the log does not hash ${rel}, which every ${wantSet} check reads`);
    for (const rel of req.maybe) if (!(rel in files)) bad.push(`the log does not record ${rel} (present or absent), which every ${wantSet} check reads`);
  }
  for (const pat of req?.globs ?? []) {
    if (!log.globs || typeof log.globs !== 'object' || Array.isArray(log.globs) || !(pat in log.globs)) bad.push(`the log does not list the files matching ${pat}`);
  }
  const rul = log.rulings;
  if (!rul || typeof rul !== 'object' || !rul.switch) bad.push('the log does not record its ruling files');
  else if (!testMode()) {
    if (resolve(String(rul.switch)) !== SWITCH_RULING) bad.push(`the log read the switch from ${rul.switch}, not the repo's ruling`);
    if (rul.own_words && resolve(String(rul.own_words)) !== OWN_WORDS_RULING) bad.push(`the log read the own-words hold from ${rul.own_words}, not the repo's ruling`);
  }
  if (wantSet === 'batch-approve' && rul && typeof rul === 'object' && !rul.own_words) bad.push('the log does not record the own-words ruling it read');
  const globs = log.globs;
  if (!globs || typeof globs !== 'object' || Array.isArray(globs)) bad.push('the log has no globs map');
  else {
    for (const [pat, wantRaw] of Object.entries(globs)) {
      const want = Array.isArray(wantRaw) ? wantRaw.map(String) : [];
      const now = globRel(base, pat);
      if (now === null) { bad.push(`the pattern ${pat} cannot be checked (a wildcard in a folder name)`); continue; }
      const fresh = now.filter((f) => !want.includes(f)).sort(); const gone = want.filter((f) => !now.includes(f)).sort();
      if (fresh.length || gone.length) {
        bad.push(`the files matching ${pat} changed since the check` + (fresh.length ? `; new: ${fresh.slice(0, 3).join(', ')}` : '') + (gone.length ? `; gone: ${gone.slice(0, 3).join(', ')}` : ''));
      }
    }
  }
  const sw = draftWritesFree();
  if (!sw.ok) bad.push(`the switch is off: ${sw.why}`);
  return bad.length ? { ok: false, problems: bad } : { ok: true, sha256: sha256File(logPath) };
}

export type AutoAllowed = { ok: true; set: AutoSet; sha256: string; recorded: string };

/**
 * The whole `--auto` refusal a tool can make before any database connection: the editor id must be the automatic
 * writer's own (env EV_AUTO_EDITOR_ID, which outside test mode must be STANCE_PIPELINE_EDITOR_ID), never a person's; and the log must pass verifyAutoLog
 * for one of `sets` (the log's own set when it is one of them). The draft-season check needs the database: the tool
 * makes it (assertDraftSeason) before any write.
 */
export function checkAuto(o: { logPath: string; sets: readonly AutoSet[]; baseDir: string; editorId?: string | null }): AutoAllowed | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const want = (process.env.EV_AUTO_EDITOR_ID ?? '').trim();
  if (!want) problems.push('EV_AUTO_EDITOR_ID is not set: --auto writes only under the automatic writer\'s own editor row');
  else if (!o.editorId) problems.push('--auto needs --editor-id <the automatic writer\'s id (EV_AUTO_EDITOR_ID)>');
  else if (o.editorId.trim().toLowerCase() !== want.toLowerCase()) problems.push(`--editor-id ${o.editorId} is not the automatic writer's id (EV_AUTO_EDITOR_ID): a person's id is never used under --auto`);
  else if (!testMode() && want.toLowerCase() !== STANCE_PIPELINE_EDITOR_ID) problems.push(`EV_AUTO_EDITOR_ID is ${want}, not the automatic writer's editor row ${STANCE_PIPELINE_EDITOR_ID} (CA_0739): a person's id is never used under --auto`);
  let logSet: unknown;
  try { logSet = JSON.parse(readFileSync(o.logPath, 'utf8'))?.set; } catch { logSet = undefined; }
  const set = (o.sets as readonly unknown[]).includes(logSet) ? (logSet as AutoSet) : o.sets[0];
  const v = verifyAutoLog(o.logPath, set, o.baseDir);
  if (!v.ok) problems.push(...v.problems);
  if (problems.length || !v.ok) return { ok: false, problems };
  return { ok: true, set, sha256: v.sha256, recorded: autoRecorded(set, v.sha256) };
}

/**
 * verify-stance-research.ts: what allows this run, decided from its arguments alone (before any database connection).
 * `--apply` on a draft target (`--season draft`) needs `--auto <log>` (a source-batch or batch-write log) or
 * `--yes "<words>"`; a uuid --season is decided after the season is read (the tool refuses a draft one without
 * either). `--auto` is refused beside --yes, without --apply, with --auto-push (the check set covered a review-all
 * dry run), or on the open season. The open season keeps its behaviour: nothing is required or recorded.
 */
export function applyAllowance(o: { apply: boolean; seasonSpec: string; auto?: string; yes?: string; autoPush: boolean; dir: string; editorId?: string | null }):
  { ok: true; auto: boolean; recorded: string | null } | { ok: false; problems: string[] } {
  const refuse = (...problems: string[]) => ({ ok: false as const, problems });
  if (o.auto !== undefined && o.yes !== undefined) return refuse('--auto acts on auto_yes.py\'s checks, not on a person\'s words: pass --auto or --yes, not both');
  if (o.yes !== undefined && (!o.yes.trim() || o.yes.startsWith('--'))) return refuse('--yes needs the runner\'s words');
  if (o.auto !== undefined) {
    if (!o.auto || o.auto.startsWith('--')) return refuse('--auto needs the path of the auto_yes.py log (<batch>/auto-yes-<set>.json)');
    if (!o.apply) return refuse('--auto allows an --apply run; a dry run needs no allowance');
    if (o.autoPush) return refuse('--auto never publishes directly: the check set covered a review-all dry run, so --auto-push is refused');
    if (o.seasonSpec === 'open') return refuse('--auto writes the draft season only: --season open is refused');
    const r = checkAuto({ logPath: o.auto, sets: ['source-batch', 'batch-write'], baseDir: o.dir, editorId: o.editorId });
    return r.ok ? { ok: true, auto: true, recorded: r.recorded } : r;
  }
  if (o.yes !== undefined) return { ok: true, auto: false, recorded: `yes "${o.yes.trim()}"` };
  if (o.apply && o.seasonSpec === 'draft') return refuse('--apply on the draft season needs the runner\'s --yes "<words>" or --auto <auto_yes.py log>');
  return { ok: true, auto: false, recorded: null };
}
