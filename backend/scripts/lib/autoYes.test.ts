import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { requiredLogEntries } from './autoYesTestkit.js';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AUTO_CONDITIONS, AUTO_REQUIRED, STANCE_PIPELINE_EDITOR_ID, applyAllowance, autoRecorded, checkAuto, verifyAutoLog, type AutoSet } from './autoYes.js';

const AE = '99999999-8888-7777-6666-555555555555';
const ED = '11111111-2222-3333-4444-555555555555';
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
let root: string; let B: string; let on: string; let off: string;

function switchFile(status: string) {
  const p = join(root, `switch-${status}.md`);
  writeFileSync(p, `---\nid: process.draft-writes-free\nstatus: ${status}\n---\n- body\n`);
  return p;
}
/** A log as auto_yes.py writes it: every condition of the set held, a.txt hashed, held.txt absent, a glob. */
function writeLog(set: AutoSet, edit: (log: any) => void = () => {}, dir = B): string {
  const req = requiredLogEntries(set, dir);
  const log: any = {
    set, version: 1, ruling: 'process.draft-writes-free', at: '2026-12-12T00:00:00+00:00',
    conditions: AUTO_CONDITIONS[set].map((name) => ({ name, held: true, examined: 2, detail: 'ok' })),
    files: { ...req.files, 'a.txt': sha(join(dir, 'a.txt')), 'held.txt': 'absent', '../shared.txt': sha(join(dir, '..', 'shared.txt')) },
    globs: { ...req.globs, 'claude-checks/*.json': ['claude-checks/x.json'] },
    rulings: { switch: on, own_words: set === 'batch-approve' ? join(root, 'own.md') : null }, ok: true,
  };
  edit(log);
  const p = join(dir, `auto-yes-${set}.json`);
  writeFileSync(p, JSON.stringify(log));
  return p;
}
const problems = (r: ReturnType<typeof verifyAutoLog>) => (r.ok ? [] : r.problems);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'autoyes-'));
  B = join(root, 'batch'); mkdirSync(join(B, 'claude-checks'), { recursive: true });
  writeFileSync(join(B, 'a.txt'), 'alpha\n'); writeFileSync(join(root, 'shared.txt'), 'shared\n');
  writeFileSync(join(B, 'claude-checks', 'x.json'), '{}');
  on = switchFile('active'); off = switchFile('replaced');
  process.env.STAGE5_SWITCH_FILE = on;
  process.env.EV_AUTO_EDITOR_ID = AE;
});
afterEach(() => { delete process.env.STAGE5_SWITCH_FILE; delete process.env.EV_AUTO_EDITOR_ID; rmSync(root, { recursive: true, force: true }); });

describe('verifyAutoLog (mirrors auto_yes.py verify_log)', () => {
  it('passes a good log, and gives the sha256 of the log file', () => {
    const L = writeLog('summary-write');
    const r = verifyAutoLog(L, 'summary-write', B);
    expect(r).toEqual({ ok: true, sha256: sha(L) });
    expect(autoRecorded('summary-write', sha(L))).toBe(`auto: summary-write ${sha(L)}`);
  });
  it('refuses a log for another set', () => {
    const L = writeLog('batch-write');
    expect(problems(verifyAutoLog(L, 'summary-write', B)).join('\n')).toMatch(/is for 'batch-write', not 'summary-write'/);
  });
  it('verifyAutoLog refuses a changed file', () => {
    const L = writeLog('summary-write');
    writeFileSync(join(B, 'a.txt'), 'edited\n');
    expect(problems(verifyAutoLog(L, 'summary-write', B))).toContain('a.txt changed since the check');
  });
  it('refuses a file outside the batch that changed (paths are relative to the batch dir)', () => {
    const L = writeLog('summary-write');
    writeFileSync(join(root, 'shared.txt'), 'edited\n');
    expect(problems(verifyAutoLog(L, 'summary-write', B))).toContain('../shared.txt changed since the check');
  });
  it('refuses a hashed file that is gone, and an absent file that appeared', () => {
    const L = writeLog('summary-write');
    rmSync(join(B, 'a.txt')); writeFileSync(join(B, 'held.txt'), 'p1\n');
    const p = problems(verifyAutoLog(L, 'summary-write', B));
    expect(p).toContain('a.txt is gone since the check');
    expect(p).toContain('held.txt appeared since the check');
  });
  it('refuses a log with a failed condition', () => {
    const L = writeLog('summary-write', (l) => { l.conditions[1].held = false; l.ok = false; });
    const p = problems(verifyAutoLog(L, 'summary-write', B));
    expect(p).toContain('condition check-db-after-assemble did not hold');
    expect(p).toContain('the log is not ok');
  });
  it('refuses a condition that examined nothing, a malformed entry, and a missing condition', () => {
    let L = writeLog('summary-write', (l) => { l.conditions[2].examined = 0; });
    expect(problems(verifyAutoLog(L, 'summary-write', B))).toContain('condition check-db-counts-match-preview examined nothing');
    L = writeLog('summary-write', (l) => { l.conditions.push('junk'); });
    expect(problems(verifyAutoLog(L, 'summary-write', B)).join('\n')).toMatch(/a condition entry is not an object/);
    L = writeLog('summary-write', (l) => { l.conditions.pop(); });
    expect(problems(verifyAutoLog(L, 'summary-write', B)).join('\n')).toMatch(/not every condition of summary-write/);
  });
  it('refuses a held or examined value that is only truthy (held "yes", examined 1.5 or "2")', () => {
    const L = writeLog('summary-write', (l) => { l.conditions[1].held = 'yes'; l.conditions[2].examined = 1.5; l.conditions[3].examined = '2'; });
    const p = problems(verifyAutoLog(L, 'summary-write', B));
    expect(p).toContain('condition check-db-after-assemble did not hold');
    expect(p).toContain('condition check-db-counts-match-preview examined nothing');
    expect(p).toContain('condition two-claude-checks examined nothing');
  });
  it('refuses a log that is not ok even when every condition held, and a wrong version or ruling', () => {
    const L = writeLog('summary-write', (l) => { l.ok = 'yes'; l.version = 2; l.ruling = 'other'; });
    const p = problems(verifyAutoLog(L, 'summary-write', B)).join('\n');
    expect(p).toMatch(/the log is not ok/); expect(p).toMatch(/version 2, not 1/); expect(p).toMatch(/names ruling 'other'/);
  });
  it('refuses when a glob now matches other files', () => {
    const L = writeLog('summary-write');
    writeFileSync(join(B, 'claude-checks', 'y.json'), '{}');
    expect(problems(verifyAutoLog(L, 'summary-write', B)).join('\n')).toMatch(/files matching claude-checks\/\*\.json changed since the check; new: claude-checks\/y\.json/);
    rmSync(join(B, 'claude-checks', 'y.json')); rmSync(join(B, 'claude-checks', 'x.json'));
    expect(problems(verifyAutoLog(L, 'summary-write', B)).join('\n')).toMatch(/gone: claude-checks\/x\.json/);
  });
  it('refuses when the switch is off', () => {
    const L = writeLog('summary-write');
    process.env.STAGE5_SWITCH_FILE = off;
    expect(problems(verifyAutoLog(L, 'summary-write', B)).join('\n')).toMatch(/the switch is off: .*replaced/);
  });
  it('refuses a batch-approve log that does not record the own-words ruling', () => {
    const L = writeLog('batch-approve', (l) => { l.rulings.own_words = null; });
    expect(problems(verifyAutoLog(L, 'batch-approve', B))).toContain('the log does not record the own-words ruling it read');
  });
  it('outside test mode refuses ruling files that are not the repo\'s own', () => {
    const L = writeLog('batch-approve');
    const saved = { V: process.env.VITEST, T: process.env.STAGE5_TEST };
    try {
      delete process.env.VITEST; delete process.env.STAGE5_TEST;
      const p = problems(verifyAutoLog(L, 'batch-approve', B)).join('\n');
      expect(p).toMatch(/read the switch from .*switch-active\.md, not the repo's ruling/);
      expect(p).toMatch(/read the own-words hold from .*own\.md, not the repo's ruling/);
    } finally {
      if (saved.V !== undefined) process.env.VITEST = saved.V;
      if (saved.T !== undefined) process.env.STAGE5_TEST = saved.T;
    }
  });
  it('refuses an unreadable log, a log with no files, and a log from another folder', () => {
    expect(problems(verifyAutoLog(join(B, 'nope.json'), 'summary-write', B)).join('\n')).toMatch(/cannot be read/);
    const L = writeLog('summary-write', (l) => { l.files = {}; delete l.globs; delete l.rulings; });
    const p = problems(verifyAutoLog(L, 'summary-write', B));
    expect(p).toContain('the log hashed no file'); expect(p).toContain('the log has no globs map'); expect(p).toContain('the log does not record its ruling files');
    const other = join(root, 'other'); mkdirSync(other); writeFileSync(join(other, 'a.txt'), 'alpha\n');
    const L2 = writeLog('summary-write', () => {}, B);
    expect(problems(verifyAutoLog(L2, 'summary-write', other)).join('\n')).toMatch(/is not in the batch folder/);
  });
});

describe('verifyAutoLog: a log must hash the files its set rests on (final review 2026-12-15)', () => {
  it('refuses a hand-written log that hashed one unrelated file, and a log missing one required file', () => {
    for (const set of ['batch-write', 'batch-approve', 'summary-write', 'source-batch'] as const) {
      expect(verifyAutoLog(writeLog(set), set, B)).toMatchObject({ ok: true });
      const forged = writeLog(set, (l) => { l.files = { 'a.txt': sha(join(B, 'a.txt')) }; l.globs = {}; });
      expect(Object.keys(JSON.parse(readFileSync(forged, 'utf8')).files)).toEqual(['a.txt']);
      const r = verifyAutoLog(forged, set, B) as { ok: boolean; problems: string[] };
      expect(r.ok).toBe(false);
      for (const f of AUTO_REQUIRED[set].files) expect(r.problems).toContain(`the log does not hash ${f}, which every ${set} check reads`);
      for (const g of AUTO_REQUIRED[set].globs) expect(r.problems).toContain(`the log does not list the files matching ${g}`);
      const one = writeLog(set, (l) => { delete l.files['season.json']; delete l.files['PREVIEW.md']; });
      const want = AUTO_REQUIRED[set].files.filter((f) => f === 'season.json' || f === 'PREVIEW.md').map((f) => `the log does not hash ${f}, which every ${set} check reads`);
      expect((verifyAutoLog(one, set, B) as { problems: string[] }).problems).toEqual(want);
    }
  });
});

describe('checkAuto: the editor id and the log, before any database connection', () => {
  it('passes with the automatic editor id and a good log', () => {
    const L = writeLog('summary-write');
    const r = checkAuto({ logPath: L, sets: ['summary-write'], baseDir: B, editorId: AE });
    expect(r).toEqual({ ok: true, set: 'summary-write', sha256: sha(L), recorded: `auto: summary-write ${sha(L)}` });
  });
  it('refuses a person\'s editor id, a missing one, and a missing EV_AUTO_EDITOR_ID', () => {
    const L = writeLog('summary-write');
    expect(checkAuto({ logPath: L, sets: ['summary-write'], baseDir: B, editorId: ED })).toMatchObject({ ok: false, problems: [expect.stringMatching(/not the automatic writer's id \(EV_AUTO_EDITOR_ID\)/)] });
    expect(checkAuto({ logPath: L, sets: ['summary-write'], baseDir: B, editorId: null })).toMatchObject({ ok: false });
    delete process.env.EV_AUTO_EDITOR_ID;
    expect(checkAuto({ logPath: L, sets: ['summary-write'], baseDir: B, editorId: AE })).toMatchObject({ ok: false, problems: [expect.stringMatching(/EV_AUTO_EDITOR_ID is not set/)] });
  });
  it('outside test mode refuses any EV_AUTO_EDITOR_ID but the service editor row (final review 2026-12-15)', () => {
    const L = writeLog('summary-write');
    const saved = { VITEST: process.env.VITEST, STAGE5_TEST: process.env.STAGE5_TEST };
    delete process.env.VITEST; delete process.env.STAGE5_TEST;
    try {
      // a person's id copied into EV_AUTO_EDITOR_ID and passed as --editor-id: the env check alone let it through
      process.env.EV_AUTO_EDITOR_ID = ED;
      const r = checkAuto({ logPath: L, sets: ['summary-write'], baseDir: B, editorId: ED });
      expect(r.ok).toBe(false);
      expect((r as { problems: string[] }).problems).toContainEqual(expect.stringMatching(new RegExp(`not the automatic writer's editor row ${STANCE_PIPELINE_EDITOR_ID}`)));
      process.env.EV_AUTO_EDITOR_ID = STANCE_PIPELINE_EDITOR_ID;
      const ok = checkAuto({ logPath: L, sets: ['summary-write'], baseDir: B, editorId: STANCE_PIPELINE_EDITOR_ID });
      expect((ok as { problems?: string[] }).problems ?? []).not.toContainEqual(expect.stringMatching(/editor row/));
    } finally {
      for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
      process.env.EV_AUTO_EDITOR_ID = AE;
    }
  });
  it('accepts any of the allowed sets, and refuses a set outside them', () => {
    const L = writeLog('batch-write');
    expect(checkAuto({ logPath: L, sets: ['source-batch', 'batch-write'], baseDir: B, editorId: AE })).toMatchObject({ ok: true, set: 'batch-write' });
    expect(checkAuto({ logPath: L, sets: ['source-batch'], baseDir: B, editorId: AE })).toMatchObject({ ok: false });
  });
});

describe('applyAllowance: verify-stance-research --apply on a draft season needs --auto or --yes', () => {
  const base = { apply: true, autoPush: false, dir: '', editorId: AE };
  it('the open season keeps its behaviour: no --yes needed, nothing recorded', () => {
    expect(applyAllowance({ ...base, seasonSpec: 'open' })).toEqual({ ok: true, auto: false, recorded: null });
    expect(applyAllowance({ ...base, apply: false, seasonSpec: 'draft' })).toEqual({ ok: true, auto: false, recorded: null });
  });
  it('a draft --apply without --auto or --yes is refused', () => {
    expect(applyAllowance({ ...base, seasonSpec: 'draft' })).toMatchObject({ ok: false, problems: [expect.stringMatching(/--yes .* or --auto/)] });
  });
  it('--yes records the words; empty words or a flag as words are refused', () => {
    expect(applyAllowance({ ...base, seasonSpec: 'draft', yes: 'A: write' })).toEqual({ ok: true, auto: false, recorded: 'yes "A: write"' });
    expect(applyAllowance({ ...base, seasonSpec: 'draft', yes: '  ' })).toMatchObject({ ok: false });
    expect(applyAllowance({ ...base, seasonSpec: 'draft', yes: '--apply' })).toMatchObject({ ok: false });
  });
  it('--auto: a good source-batch or batch-write log records auto: <set> <sha>', () => {
    const L = writeLog('source-batch');
    expect(applyAllowance({ ...base, dir: B, seasonSpec: 'draft', auto: L })).toEqual({ ok: true, auto: true, recorded: `auto: source-batch ${sha(L)}` });
  });
  it('--auto is refused with --yes, without --apply, with --auto-push, on the open season, or on a stale log', () => {
    const L = writeLog('source-batch');
    const p = (o: object) => applyAllowance({ ...base, dir: B, seasonSpec: 'draft', auto: L, ...o });
    expect(p({ yes: 'ok' })).toMatchObject({ ok: false });
    expect(p({ apply: false })).toMatchObject({ ok: false });
    expect(p({ autoPush: true })).toMatchObject({ ok: false });
    expect(p({ seasonSpec: 'open' })).toMatchObject({ ok: false });
    writeFileSync(join(B, 'a.txt'), 'edited\n');
    expect(p({})).toMatchObject({ ok: false, problems: expect.arrayContaining(['a.txt changed since the check']) });
  });
});
