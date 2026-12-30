import { createHash } from 'node:crypto';
import { requiredLogEntries } from '../lib/autoYesTestkit.js';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { shownSha256 } from '../lib/stage5QuoteCheck.js';
import type { SummaryCheck } from '../lib/stage5Summary.js';
import { REQUIRED, applyWrite, recordedBareSites, evaluate, loadBatch, run, summaryLine, writeReports } from './summary-write.js';

const AT = '2026-11-22T10:00:00Z';
const mkText = (n: string) => `${n} voted for the bill [1].`;
const check = (pid: string, sha: string, family: 'claude' | 'gpt' | 'gemini', ok = true): SummaryCheck => ({
  politician_id: pid, topic_key: 'gun-policy', text_sha256: sha, checker: `${family}-x`, family, at: AT,
  verdict: ok ? 'pass' : 'fail',
  sentences: [{ index: 0, verdict: ok ? 'pass' : 'fail', reason: ok ? 'fine' : `${family} says unsupported` }],
});

interface Setup { profile: string; dir: string }
const TWO = { politician_id: 'p9', topic_key: 'gun-policy', text: 'A voted yes [1]. B spoke [1].', sha256: shownSha256('A voted yes [1]. B spoke [1].'), sources: ['https://x.gov/9'], cites: [['f1'], ['f1']] };
const both = (family: 'claude' | 'gpt' | 'gemini', sha: string) => ({
  ...check('p9', sha, family), sentences: [0, 1].map((index) => ({ index, verdict: 'pass' as const, reason: 'fine' })),
});
function setup(opts: { fails?: Record<string, 'claude' | 'gpt'>; skipClaude?: string[]; badSha?: string; outcome?: Record<string, 'seated' | 'doesnt-fit'> } = {}): Setup {
  const oc = (id: string) => opts.outcome?.[id] ?? 'seated';
  const val = (id: string) => (oc(id) === 'seated' ? 1 : null);
  const stage5 = mkdtempSync(join(tmpdir(), 'sw-'));
  const dir = join(stage5, 'summaries', 'b1');
  mkdirSync(join(dir, 'claude-checks'), { recursive: true });
  const ids = ['p1', 'p2', 'p3'];
  mkdirSync(join(stage5, 'codes'), { recursive: true });
  const rows = ids.map((id) => {
    const text = mkText(id);
    const code = JSON.stringify({ politician_id: id, topic_key: 'gun-policy', outcome: oc(id), ...(val(id) !== null ? { value: val(id) } : {}), finding_ids: ['f1'] });
    writeFileSync(join(stage5, 'codes', `${id}.json`), code);
    return {
      politician_id: id, topic_key: 'gun-policy', text, sha256: id === opts.badSha ? 'deadbeef' : shownSha256(text), sources: [`https://x.gov/${id}`], cites: [['f1']],
      code_outcome: oc(id), code_value: val(id), code_sha256: createHash('sha256').update(code).digest('hex'),
    };
  });
  writeFileSync(join(dir, 'summaries.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  writeFileSync(join(dir, 'people.json'), JSON.stringify(ids.map((id) => ({ politician_id: id, name: `Name ${id}`, outcome: oc(id), value: val(id), finding_ids: ['f1'] }))));
  const lines: string[] = [];
  for (const r of rows) {
    const sha = shownSha256(r.text);
    for (const fam of ['gpt', 'gemini'] as const) lines.push(JSON.stringify(check(r.politician_id, sha, fam, opts.fails?.[r.politician_id] !== fam)));
    if (!opts.skipClaude?.includes(r.politician_id)) {
      // Two Claude checks per person, as summary-assemble asks for; a Claude fail is in the first.
      writeFileSync(join(dir, 'claude-checks', `${r.politician_id}.1.json`), JSON.stringify({ ...check(r.politician_id, sha, 'claude', opts.fails?.[r.politician_id] !== 'claude'), checker: 'claude-a' }));
      writeFileSync(join(dir, 'claude-checks', `${r.politician_id}.2.json`), JSON.stringify({ ...check(r.politician_id, sha, 'claude'), checker: 'claude-b' }));
    }
  }
  writeFileSync(join(dir, 'checks.jsonl'), lines.join('\n') + '\n');
  const profile = join(stage5, 'topic-profile.json');
  writeFileSync(profile, JSON.stringify({ topic_key: 'gun-policy', stage5, sides: null }));
  return { profile, dir };
}

/** A fake database: context rows keyed by politician id; records every statement. */
function fakeDb(opts: { status?: string; missing?: string[]; outcomes?: Record<string, string>; answersElsewhere?: string[]; olderValue?: number; inDraft?: boolean; pins?: number; failInsertFor?: string; onAnswerInsert?: (pid: string) => void } = {}) {
  const log: { sql: string; params?: unknown[] }[] = [];
  const ctx = new Map<string, { reasoning: string; sources: string[] }>(
    ['p1', 'p2', 'p3'].filter((p) => !opts.missing?.includes(p)).map((p) => [p, { reasoning: `old ${p}`, sources: [`https://old/${p}`] }]));
  const q = async (sql: string, params?: unknown[]) => {
    log.push({ sql, params });
    const s = sql.replace(/\s+/g, ' ').trim();
    if (s.startsWith('SELECT id::text AS id, number, name, status FROM inform.seasons')) return { rows: [{ id: 'S3', number: 3, name: 'Season 3', status: opts.status ?? 'draft' }], rowCount: 1 };
    if (s.includes('FROM inform.seasons WHERE id')) return { rows: [{ status: opts.status ?? 'draft' }], rowCount: 1 };
    if (s.includes('FROM inform.compass_topics')) return { rows: [{ id: 'T1' }], rowCount: 1 };
    if (s.includes('FROM inform.season_questions')) { const n = opts.pins ?? 1; return { rows: Array.from({ length: n }, (_, i) => ({ topic_revision_id: i === 0 ? 'R1' : `R${i + 1}` })), rowCount: n }; }
    if (s.includes('FROM inform.topic_research_outcomes')) { const o = opts.outcomes?.[String(params![0])]; return { rows: o ? [{ outcome: o }] : [], rowCount: o ? 1 : 0 }; }
    if (s.includes('FROM inform.politician_answers')) { const has = opts.answersElsewhere?.includes(String(params![0])); return { rows: has ? [{ value: opts.olderValue ?? 2, in_draft: opts.inDraft ?? false }] : [], rowCount: has ? 1 : 0 }; }
    if (s.startsWith('SELECT reasoning')) { const c = ctx.get(String(params![0])); return { rows: c ? [c] : [], rowCount: c ? 1 : 0 }; }
    if (s.startsWith('INSERT INTO inform.politician_answers') || s.startsWith('INSERT INTO inform.politician_context')) {
      const pid = String(params![0]);
      if (pid === opts.failInsertFor) throw new Error('duplicate key value violates unique constraint');
      if (s.startsWith('INSERT INTO inform.politician_answers')) opts.onAnswerInsert?.(pid);
      return { rows: [], rowCount: 1 };
    }
    if (s.startsWith('UPDATE inform.politician_context')) {
      const pid = String(params![0]);
      if (!ctx.has(pid)) return { rows: [], rowCount: 0 };
      ctx.set(pid, { reasoning: String(params![3]), sources: params![4] as string[] });
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };
  return { q, log, ctx, updates: () => log.filter((l) => l.sql.includes('UPDATE inform.politician_context')), inserts: (t: string) => log.filter((l) => l.sql.includes(`INSERT INTO inform.${t}`)) };
}

describe('summary-write', () => {
  it('requires two Claude checks and no outside family', () => { expect(REQUIRED).toEqual(['claude', 'claude']); });

  it('holds a summary with one Claude check, and passes it with two from different files', () => {
    const { dir } = setup({ skipClaude: ['p1'] });
    const sha = shownSha256(mkText('p1'));
    const { checker: _c, at: _a, ...bare } = check('p1', sha, 'claude');
    writeFileSync(join(dir, 'claude-checks', 'p1.1.json'), JSON.stringify(bare));
    let [e] = evaluate(loadBatch(dir).summaries.slice(0, 1), loadBatch(dir).checks, REQUIRED);
    expect(e.verdict).toBe('held');
    writeReports(dir, loadBatch(dir), [e], 'gun-policy');
    expect(readFileSync(join(dir, 'held.md'), 'utf8')).toMatch(/1 of 2 claude checks on this text/);
    writeFileSync(join(dir, 'claude-checks', 'p1.2.json'), JSON.stringify(bare));
    [e] = evaluate(loadBatch(dir).summaries.slice(0, 1), loadBatch(dir).checks, REQUIRED);
    expect(e.verdict).toBe('passed');
  });

  it('two Claude checks that name the same checker count once', () => {
    const { dir } = setup({ skipClaude: ['p1'] });
    const c = check('p1', shownSha256(mkText('p1')), 'claude');
    writeFileSync(join(dir, 'claude-checks', 'p1.1.json'), JSON.stringify(c));
    writeFileSync(join(dir, 'claude-checks', 'p1.2.json'), JSON.stringify(c));
    const b = loadBatch(dir);
    expect(evaluate(b.summaries.slice(0, 1), b.checks, REQUIRED)[0].verdict).toBe('held');
  });

  it('two Claude checks that disagree withhold the summary, not fail it', () => {
    const { dir } = setup({ skipClaude: ['p1'] });
    const sha = shownSha256(mkText('p1'));
    writeFileSync(join(dir, 'claude-checks', 'p1.1.json'), JSON.stringify({ ...check('p1', sha, 'claude'), checker: 'a' }));
    writeFileSync(join(dir, 'claude-checks', 'p1.2.json'), JSON.stringify({ ...check('p1', sha, 'claude', false), checker: 'b' }));
    const b = loadBatch(dir);
    expect(evaluate(b.summaries.slice(0, 1), b.checks, REQUIRED)[0].verdict).toBe('withheld');
  });

  it('two failing Claude checks fail the summary; an outside fail beside a disagreement fails it too', () => {
    const { dir } = setup({ skipClaude: ['p1'] });
    const sha = shownSha256(mkText('p1'));
    writeFileSync(join(dir, 'claude-checks', 'p1.1.json'), JSON.stringify({ ...check('p1', sha, 'claude', false), checker: 'a' }));
    writeFileSync(join(dir, 'claude-checks', 'p1.2.json'), JSON.stringify({ ...check('p1', sha, 'claude', false), checker: 'b' }));
    let b = loadBatch(dir);
    expect(evaluate(b.summaries.slice(0, 1), b.checks, REQUIRED)[0].verdict).toBe('failed');
    writeFileSync(join(dir, 'claude-checks', 'p1.2.json'), JSON.stringify({ ...check('p1', sha, 'claude'), checker: 'b' }));
    const gptFail = JSON.stringify(check('p1', sha, 'gpt', false));
    writeFileSync(join(dir, 'checks.jsonl'), gptFail + '\n');
    b = loadBatch(dir);
    expect(evaluate(b.summaries.slice(0, 1), b.checks, REQUIRED)[0].verdict).toBe('failed');
  });

  it('a ruling on the exact text releases a withheld summary; a ruling on other text does not', async () => {
    const { profile, dir } = setup({ fails: { p2: 'claude', p3: 'claude' } });
    let r = await run({ profile, batch: 'b1' });
    expect(r.withheld).toBe(2);
    const review = readFileSync(join(dir, 'review.md'), 'utf8');
    expect(review).toMatch(/Name p2[\s\S]*claude says unsupported[\s\S]*fine/);
    expect(review).toMatch(/rulings\.jsonl/);
    expect(readFileSync(join(dir, 'held.md'), 'utf8')).not.toMatch(/Name p2/);
    const rule = (pid: string, decision: 'pass' | 'fail', sha = shownSha256(mkText(pid))) =>
      JSON.stringify({ politician_id: pid, text_sha256: sha, decision, reason: 'read it', at: AT });
    writeFileSync(join(dir, 'rulings.jsonl'), [rule('p2', 'pass'), rule('p3', 'pass', 'OTHER')].join('\n') + '\n');
    r = await run({ profile, batch: 'b1' });
    expect(r.passed).toBe(2);
    expect(r.withheld).toBe(1);
    expect(readFileSync(join(dir, 'PREVIEW.md'), 'utf8')).toMatch(/Chris ruled pass: read it/);
    writeFileSync(join(dir, 'rulings.jsonl'), [rule('p2', 'pass'), rule('p2', 'fail')].join('\n') + '\n');
    r = await run({ profile, batch: 'b1' });
    expect(r.passed).toBe(1);
    expect(r.failed).toBe(1);
  });

  it('two checks disagree → withheld and one case row', async () => {
    const { profile, dir } = setup({ fails: { p2: 'claude' } });
    const stage5 = JSON.parse(readFileSync(profile, 'utf8')).stage5 as string;
    const tsv = join(stage5, 'one-person-cases.tsv');
    const r = await run({ profile, batch: 'b1', unit: 'zz' });
    expect(r.withheld).toBe(1);
    expect(r.passed).toBe(2);
    expect(summaryLine(r)).toMatch(/withheld 1/);
    expect(summaryLine(r)).not.toMatch(/runner to rule/);
    const lines = readFileSync(tsv, 'utf8').trim().split('\n');
    expect(lines[0]).toBe('date\tperson\tunit\tcause\tfindings\tside_a\tside_b\tfrom');
    expect(lines).toHaveLength(2);
    const row = lines[1].split('\t');
    expect(row.slice(1, 5)).toEqual(['p2', 'zz', 'summary-checkers-disagree', 'f1']);
    expect(row[5]).toMatch(/^pass\|claude-b: /);
    expect(row[6]).toMatch(/^fail\|claude-a: sentence 1 .*claude says unsupported/);
    expect(row[7]).toBe('summary-write');
    expect(lines.join('\n')).not.toMatch(/Name p2/);   // person ids only, never names
    expect(existsSync(join(dir, 'review.md'))).toBe(true);
    // A dry run run again lists the same case once.
    const again = await run({ profile, batch: 'b1', unit: 'zz' });
    expect(again.cases).toEqual({ added: 0, listed: 1 });
    expect(readFileSync(tsv, 'utf8').trim().split('\n')).toHaveLength(2);
  });

  it('a case that cannot be recorded fails the run loudly, before any write', async () => {
    const { profile } = setup({ fails: { p2: 'claude' } });
    const stage5 = JSON.parse(readFileSync(profile, 'utf8')).stage5 as string;
    writeFileSync(join(stage5, 'one-person-cases.tsv'), 'not the header\n');
    const db = fakeDb();
    await expect(run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go' })).rejects.toThrow(/could not add p2 to one-person-cases\.tsv \(one_person\.py exit 2: .*header is not.*\); nothing written/);
    expect(db.log).toHaveLength(0);
  });

  it('a ruling never turns a failed summary (both checks fail) into a pass, and a bad ruling line is a problem', () => {
    const { dir } = setup({ skipClaude: ['p1'] });
    const sha = shownSha256(mkText('p1'));
    for (const k of ['a', 'b']) writeFileSync(join(dir, 'claude-checks', `p1.${k}.json`), JSON.stringify({ ...check('p1', sha, 'claude', false), checker: k }));
    writeFileSync(join(dir, 'rulings.jsonl'), JSON.stringify({ politician_id: 'p1', text_sha256: sha, decision: 'pass', reason: 'x', at: AT }) + '\n{"nope":1}\n');
    const b = loadBatch(dir);
    expect(b.problems.join(' ')).toMatch(/rulings\.jsonl line 2/);
    expect(evaluate(b.summaries.slice(0, 1), b.checks, REQUIRED, undefined, undefined, b.rulings)[0].verdict).toBe('failed');
  });

  it('reports how often the two Claude checks agree', async () => {
    const { profile, dir } = setup({ skipClaude: ['p1', 'p2', 'p3'] });
    for (const [pid, second] of [['p1', true], ['p2', false], ['p3', true]] as const) {
      const sha = shownSha256(mkText(pid));
      writeFileSync(join(dir, 'claude-checks', `${pid}.1.json`), JSON.stringify({ ...check(pid, sha, 'claude'), checker: 'a' }));
      writeFileSync(join(dir, 'claude-checks', `${pid}.2.json`), JSON.stringify({ ...check(pid, sha, 'claude', second), checker: 'b' }));
    }
    writeFileSync(join(dir, 'checks.jsonl'), '');
    const r = await run({ profile, batch: 'b1' });
    expect(r.passed).toBe(2);
    expect(r.familyAgreement.claude).toEqual({ agree: 2, both: 3 });
    expect(summaryLine(r)).toMatch(/the two Claude checks agree on 2 of 3 \(67%\)/);
    expect(summaryLine(r)).not.toMatch(/GPT|Gemini/);
    expect(readFileSync(join(dir, 'PREVIEW.md'), 'utf8')).toMatch(/the two Claude checks agree on 2 of 3/);
  });

  it('dry run writes nothing to the database, and writes PREVIEW.md and held.md', async () => {
    const { profile, dir } = setup({ fails: { p2: 'gpt' } });
    const db = fakeDb();
    const r = await run({ profile, batch: 'b1', q: db.q });
    expect(db.updates()).toHaveLength(0);
    expect(db.log.some((l) => /^\s*(BEGIN|INSERT|UPDATE|DELETE)/i.test(l.sql))).toBe(false);
    expect(r.applied).toBe(false);
    expect(r.passed).toBe(2);
    const preview = readFileSync(join(dir, 'PREVIEW.md'), 'utf8');
    expect(preview).toContain('Name p1');
    expect(preview).toContain('p1 voted for the bill [1].');
    expect(preview).toContain('https://x.gov/p1');
    expect(preview).not.toContain('p2 voted for the bill [1].');
    const held = readFileSync(join(dir, 'held.md'), 'utf8');
    expect(held).toContain('Name p2');
    expect(held).toContain('gpt says unsupported');
    expect(existsSync(join(dir, 'old-context.jsonl'))).toBe(false);
  });

  it('apply refuses without --yes', async () => {
    const { profile } = setup();
    const db = fakeDb();
    await expect(run({ profile, batch: 'b1', q: db.q, apply: true })).rejects.toThrow(/--yes/);
    await expect(run({ profile, batch: 'b1', q: db.q, apply: true, yes: '   ' })).rejects.toThrow(/--yes/);
    expect(db.updates()).toHaveLength(0);
  });

  it('apply refuses a non-draft season', async () => {
    const { profile } = setup();
    const db = fakeDb({ status: 'open' });
    await expect(run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go' })).rejects.toThrow(/draft/);
    expect(db.updates()).toHaveLength(0);
  });

  it('held and failed rows are not written', async () => {
    const { profile } = setup({ fails: { p2: 'gpt', p3: 'claude' } });
    const db = fakeDb();
    const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'yes write them' });
    expect(r.written).toEqual(['p1']);
    expect(db.updates().map((u) => u.params![0])).toEqual(['p1']);
    expect(db.ctx.get('p2')!.reasoning).toBe('old p2');
    expect(db.ctx.get('p3')!.reasoning).toBe('old p3');
    expect(db.ctx.get('p1')!.reasoning).toBe('p1 voted for the bill [1].');
    expect(db.log.some((l) => l.sql.trim() === 'COMMIT')).toBe(true);
  });

  it('a missing Claude check holds the summary', async () => {
    const { profile } = setup({ skipClaude: ['p1'] });
    const db = fakeDb();
    const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go' });
    expect(r.written).toEqual(['p2', 'p3']);
  });

  it('old reasoning is saved before the overwrite', async () => {
    const { profile, dir } = setup();
    const db = fakeDb();
    let savedBeforeFirstUpdate = false;
    const q: typeof db.q = async (sql, params) => {
      if (sql.includes('UPDATE inform.politician_context') && !savedBeforeFirstUpdate) {
        savedBeforeFirstUpdate = existsSync(join(dir, 'old-context.jsonl'));
      }
      return db.q(sql, params);
    };
    await run({ profile, batch: 'b1', q, apply: true, yes: 'go' });
    expect(savedBeforeFirstUpdate).toBe(true);
    const old = readFileSync(join(dir, 'old-context.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(old.map((row) => row.politician_id).sort()).toEqual(['p1', 'p2', 'p3']);
    expect(old.find((row) => row.politician_id === 'p1')).toMatchObject({ reasoning: 'old p1', sources: ['https://old/p1'] });
  });

  it('the UPDATE carries the sha and is an update, never an insert', async () => {
    const { profile } = setup();
    const db = fakeDb();
    await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go' });
    const u = db.updates()[0];
    expect(u.sql).toContain('summary_sha256');
    expect(db.log.some((l) => /INSERT/i.test(l.sql))).toBe(false);
    expect(u.params).toContain(shownSha256(mkText('p1')));
  });

  it('a bare site address never replaces the precise link the row has, and never becomes a row\'s only source', async () => {
    const { dir } = setup();
    const b = loadBatch(dir);
    const rows = evaluate(b.summaries, b.checks, REQUIRED);
    for (const e of rows) e.summary.sources = ['https://old'];
    rows[1].summary.sources = ['https://elsewhere.org'];
    const db = fakeDb();
    const r = await applyWrite(db.q, { rows, topicKey: 'gun-policy', seasonId: 'S3', dir });
    expect(db.ctx.get('p1')!.sources).toEqual(['https://old/p1']);
    expect(r.written).toEqual(['p1', 'p3']);
    expect(r.refused).toEqual([{ politician_id: 'p2', reason: expect.stringMatching(/bare site address \(https:\/\/elsewhere\.org\)/) }]);
    expect(db.ctx.get('p2')).toEqual({ reasoning: 'old p2', sources: ['https://old/p2'] });
  });

  it('a one-page site recorded in the baseline may be the only source, for that person, topic and season alone (2026-12-28)', async () => {
    const { dir } = setup();
    const b = loadBatch(dir);
    const rows = evaluate(b.summaries, b.checks, REQUIRED);
    for (const e of rows) e.summary.sources = ['https://onepage.org'];
    const db = fakeDb();
    // p3 is recorded for another season only, so it is still refused.
    const r = await applyWrite(db.q, { rows, topicKey: 'gun-policy', seasonId: 'S3', dir, bareAllowed: new Set(['p2:T1:S3', 'p3:T1:S2']) });
    expect(r.written).toEqual(['p2']);
    expect(r.refused.map((x) => x.politician_id)).toEqual(['p1', 'p3']);
  });

  it('reads the recorded one-page sites from the real baseline file', () => {
    const all = recordedBareSites();
    expect(all.size).toBeGreaterThan(0);
    for (const k of all) expect(k).toMatch(/^[0-9a-f-]{36}:[0-9a-f-]{36}:[0-9a-f-]{36}$/);
  });

  it('keeps a survey link over the plain Ballotpedia page, and never leaves a seat on plain Ballotpedia alone (2026-12-27)', async () => {
    const { dir } = setup({ outcome: { p3: 'doesnt-fit' } });
    const b = loadBatch(dir);
    const rows = evaluate(b.summaries, b.checks, REQUIRED);
    for (const e of rows) e.summary.sources = [`https://ballotpedia.org/${e.summary.politician_id}`];
    const db = fakeDb();
    db.ctx.get('p1')!.sources = ['https://ballotpedia.org/p1#Campaign_themes'];
    const r = await applyWrite(db.q, { rows, topicKey: 'gun-policy', seasonId: 'S3', dir });
    expect(db.ctx.get('p1')!.sources).toEqual(['https://ballotpedia.org/p1#Campaign_themes']);
    expect(r.refused).toEqual([{ politician_id: 'p2', reason: expect.stringMatching(/plain Ballotpedia page.*ballotpedia\.org\/p2.*#Campaign_themes/) }]);
    expect(db.ctx.get('p2')).toEqual({ reasoning: 'old p2', sources: ['https://old/p2'] });
    // A blank carries no position, and CI's check skips it.
    expect(r.written).toEqual(['p1', 'p3']);
  });

  it('refuses a source address with a note stuck to it, for that person only (voting-rights, 2026-12-23: 241 rows)', async () => {
    const { dir } = setup();
    const b = loadBatch(dir);
    const rows = evaluate(b.summaries, b.checks, REQUIRED);
    const noted = 'https://www.legis.ga.gov/legislation/ (detail pages answer 401; not used)';
    rows[1].summary.sources = ['https://a.gov/1', noted];
    const db = fakeDb();
    const r = await applyWrite(db.q, { rows, topicKey: 'gun-policy', seasonId: 'S3', dir });
    expect(r.written).toEqual(['p1', 'p3']);
    expect(r.refused).toEqual([{ politician_id: 'p2', reason: expect.stringContaining(noted) }]);
    expect(db.ctx.get('p2')).toEqual({ reasoning: 'old p2', sources: ['https://old/p2'] });
  });

  it('refuses a seated person with no context row, and inserts nothing', async () => {
    const { profile } = setup();
    const db = fakeDb({ missing: ['p2'] });
    const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go', editorId: 'E1' });
    expect(r.written).toEqual(['p1', 'p3']);
    expect(r.created).toEqual([]);
    expect(r.refused.map((x) => x.politician_id)).toEqual(['p2']);
    expect(r.refused[0].reason).toMatch(/no context row/);
    expect(db.log.some((l) => /INSERT/i.test(l.sql))).toBe(false);
  });

  const blank = () => setup({ outcome: { p2: 'doesnt-fit' } });

  it('creates a blank answer and a context row for a doesnt-fit person with no row', async () => {
    const { profile } = blank();
    const db = fakeDb({ missing: ['p2'], outcomes: { p2: 'doesnt-fit' } });
    const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go', editorId: 'E1' });
    expect(r.created).toEqual(['p2']);
    expect(r.written).toEqual(['p1', 'p3']);
    const a = db.inserts('politician_answers');
    expect(a).toHaveLength(1);
    expect(a[0].sql).toMatch(/value/);
    expect(a[0].params).toEqual(expect.arrayContaining(['p2', 'T1', 'S3', 'R1', 'E1']));
    expect(a[0].sql.replace(/\s+/g, ' ')).toMatch(/VALUES \([^)]*\b0\b/);
    const c = db.inserts('politician_context');
    expect(c).toHaveLength(1);
    expect(c[0].params).toEqual(expect.arrayContaining(['p2', 'T1', 'S3', mkText('p2'), [`https://x.gov/p2`], shownSha256(mkText('p2')), 'R1', 'E1']));
    expect(db.log.at(-1)!.sql).toBe('COMMIT');
  });

  it('refuses when the database outcome is not doesnt-fit', async () => {
    for (const outcomes of [{ p2: 'seated' }, {}] as Record<string, string>[]) {
      const { profile } = blank();
      const db = fakeDb({ missing: ['p2'], outcomes });
      const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go', editorId: 'E1' });
      expect(r.refused.map((x) => x.politician_id)).toEqual(['p2']);
      expect(r.refused[0].reason).toMatch(/outcome/);
      expect(db.log.some((l) => /INSERT/i.test(l.sql))).toBe(false);
    }
  });

  it('refuses a person with an answer in another season', async () => {
    const { profile } = blank();
    const db = fakeDb({ missing: ['p2'], outcomes: { p2: 'doesnt-fit' }, answersElsewhere: ['p2'] });
    const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go', editorId: 'E1' });
    expect(r.refused.map((x) => x.politician_id)).toEqual(['p2']);
    expect(r.refused[0].reason).toMatch(/review queue/);
    expect(db.log.some((l) => /INSERT/i.test(l.sql))).toBe(false);
  });

  it('creates the blank when the newest older answer is itself a blank, and not over one in the draft', async () => {
    for (const inDraft of [false, true]) {
      const { profile } = blank();
      const db = fakeDb({ missing: ['p2'], outcomes: { p2: 'doesnt-fit' }, answersElsewhere: ['p2'], olderValue: 0, inDraft });
      const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go', editorId: 'E1' });
      expect(r.created).toEqual(inDraft ? [] : ['p2']);
      expect(r.refused.map((x) => x.politician_id)).toEqual(inDraft ? ['p2'] : []);
    }
  });

  it('refuses creating rows without --editor-id, and still runs the updates', async () => {
    const { profile } = blank();
    const db = fakeDb({ missing: ['p2'], outcomes: { p2: 'doesnt-fit' } });
    const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go' });
    expect(r.written).toEqual(['p1', 'p3']);
    expect(r.refused.map((x) => x.politician_id)).toEqual(['p2']);
    expect(r.refused[0].reason).toMatch(/--editor-id/);
    expect(db.log.some((l) => /INSERT/i.test(l.sql))).toBe(false);
  });

  it('records created rows before inserting them', async () => {
    const { profile, dir } = blank();
    let seenBefore = false;
    const db = fakeDb({ missing: ['p2'], outcomes: { p2: 'doesnt-fit' }, onAnswerInsert: () => {
      const f = join(dir, 'created-rows.jsonl');
      seenBefore = existsSync(f) && readFileSync(f, 'utf8').includes('"p2"');
    } });
    await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go', editorId: 'E1' });
    expect(seenBefore).toBe(true);
    const line = JSON.parse(readFileSync(join(dir, 'created-rows.jsonl'), 'utf8').trim());
    expect(line).toMatchObject({ politician_id: 'p2', topic_id: 'T1', season_id: 'S3', topic_revision_id: 'R1', created: ['politician_answers', 'politician_context'] });
  });

  it('refuses the run when the season pins the topic other than once', async () => {
    for (const pins of [0, 2]) {
      const { profile } = blank();
      const db = fakeDb({ missing: ['p2'], outcomes: { p2: 'doesnt-fit' }, pins });
      await expect(run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go', editorId: 'E1' })).rejects.toThrow(/pin/);
      expect(db.log.some((l) => /^\s*(UPDATE|INSERT)/i.test(l.sql))).toBe(false);
      expect(db.log.at(-1)!.sql).toBe('ROLLBACK');
    }
  });

  it('an INSERT error rolls back every write', async () => {
    const { profile } = blank();
    const db = fakeDb({ missing: ['p2'], outcomes: { p2: 'doesnt-fit' }, failInsertFor: 'p2' });
    await expect(run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go', editorId: 'E1' })).rejects.toThrow(/duplicate key/);
    expect(db.log.at(-1)!.sql).toBe('ROLLBACK');
  });

  it('ties created rows to a committed run: a rolled-back run id never reaches write-log', async () => {
    const { profile, dir } = blank();
    const bad = fakeDb({ missing: ['p2'], outcomes: { p2: 'doesnt-fit' }, failInsertFor: 'p2' });
    await expect(run({ profile, batch: 'b1', q: bad.q, apply: true, yes: 'go', editorId: 'E1' })).rejects.toThrow();
    const good = fakeDb({ missing: ['p2'], outcomes: { p2: 'doesnt-fit' } });
    await run({ profile, batch: 'b1', q: good.q, apply: true, yes: 'go', editorId: 'E1' });
    const created = readFileSync(join(dir, 'created-rows.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const log = readFileSync(join(dir, 'write-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(created).toHaveLength(2);
    expect(created[0].run_id).toBeTruthy();
    expect(created[0].run_id).not.toBe(created[1].run_id);
    expect(log).toHaveLength(1);
    expect(log[0].run_id).toBe(created[1].run_id);
    expect(log[0].created).toEqual(['p2']);
  });

  it('check-db ends in ROLLBACK and writes no file', async () => {
    const { profile, dir } = blank();
    const db = fakeDb({ missing: ['p2'], outcomes: { p2: 'doesnt-fit' } });
    const r = await run({ profile, batch: 'b1', q: db.q, checkDb: true, editorId: 'E1' });
    expect(r.written).toEqual(['p1', 'p3']);
    expect(r.created).toEqual(['p2']);
    expect(db.log.at(-1)!.sql).toBe('ROLLBACK');
    for (const f of ['old-context.jsonl', 'created-rows.jsonl', 'write-log.jsonl']) expect(existsSync(join(dir, f))).toBe(false);
  });

  it('refuses a row whose stored sha256 differs from the recomputed one', () => {
    const { dir } = setup({ badSha: 'p1' });
    const b = loadBatch(dir);
    const ev = evaluate(b.summaries, b.checks, REQUIRED);
    const p1 = ev.find((e) => e.summary.politician_id === 'p1')!;
    expect(p1.verdict).not.toBe('passed');
    expect(p1.problems.join(' ')).toMatch(/sha256/);
  });

  it('rejects a claude-checks file that is not a claude check or fails the schema', () => {
    const { dir } = setup();
    writeFileSync(join(dir, 'claude-checks', 'bad.json'), JSON.stringify({ nope: 1 }));
    writeFileSync(join(dir, 'claude-checks', 'wrongfam.json'), JSON.stringify(check('p1', shownSha256(mkText('p1')), 'gpt')));
    const b = loadBatch(dir);
    expect(b.problems.filter((p) => /bad\.json|wrongfam\.json/.test(p))).toHaveLength(2);
  });

  it('accepts a template-shaped Claude reply with no checker or at, filling both', () => {
    const { dir } = setup({ skipClaude: ['p1'] });
    const { checker: _c, at: _a, ...bare } = check('p1', shownSha256(mkText('p1')), 'claude');
    writeFileSync(join(dir, 'claude-checks', '1.json'), JSON.stringify(bare));
    const b = loadBatch(dir);
    expect(b.problems).toEqual([]);
    const c = b.checks.find((x) => x.family === 'claude' && x.politician_id === 'p1')!;
    expect(c.checker).toBe('claude-subagent:1');
    expect(Number.isNaN(Date.parse(c.at))).toBe(false);
  });

  it('still rejects a bare reply with family gpt or a bad sentence verdict', () => {
    const { dir } = setup({ skipClaude: ['p1', 'p2'] });
    const sha = shownSha256(mkText('p1'));
    const strip = (o: any) => { const { checker: _c, at: _a, ...r } = o; return r; };
    writeFileSync(join(dir, 'claude-checks', 'a.json'), JSON.stringify(strip(check('p1', sha, 'gpt'))));
    const badV = strip(check('p2', shownSha256(mkText('p2')), 'claude'));
    badV.sentences[0].verdict = 'maybe';
    writeFileSync(join(dir, 'claude-checks', 'b.json'), JSON.stringify(badV));
    const b = loadBatch(dir);
    expect(b.problems.filter((p) => /a\.json|b\.json/.test(p))).toHaveLength(2);
    expect(b.checks.some((x) => x.family === 'claude' && ['p1', 'p2'].includes(x.politician_id))).toBe(false);
  });

  it('writes the batch agreement rate', () => {
    const { dir } = setup({ fails: { p2: 'gpt' } });
    const b = loadBatch(dir);
    const ev = evaluate(b.summaries, b.checks, REQUIRED);
    const out = writeReports(dir, b, ev, 'gun-policy');
    expect(out.agreement).toBeCloseTo(2 / 3);
  });

  it('refuses a row whose topic_key is not the profile topic, and lists it in held.md', async () => {
    const { profile, dir } = setup();
    const lines = readFileSync(join(dir, 'summaries.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    lines[0].topic_key = 'other-topic';
    writeFileSync(join(dir, 'summaries.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
    const db = fakeDb();
    const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go' });
    expect(r.written).toEqual(['p2', 'p3']);
    expect(db.updates().map((u) => u.params![0])).not.toContain('p1');
    expect(readFileSync(join(dir, 'held.md'), 'utf8')).toMatch(/other-topic.*not gun-policy|topic_key/);
  });

  it('a Claude check that lists no sentence is a failed check, not a pass', () => {
    const sha = shownSha256(TWO.text);
    const claude = { ...check('p9', sha, 'claude'), sentences: [] };
    const [e] = evaluate([TWO], [claude, both('gpt', sha), both('gemini', sha)], REQUIRED);
    expect(e.verdict).toBe('failed');
    expect(e.problems.join(' ') + JSON.stringify(e.checks)).toMatch(/claude check skipped sentence 1/);
    expect(JSON.stringify(e.checks)).toMatch(/claude check skipped sentence 2/);
  });

  it('a Claude check that covers only the first of two sentences is a failed check', () => {
    const sha = shownSha256(TWO.text);
    const claude = check('p9', sha, 'claude');
    const [e] = evaluate([TWO], [claude, both('gpt', sha), both('gemini', sha)], REQUIRED);
    expect(e.verdict).toBe('failed');
    const c = e.checks.find((x) => x.family === 'claude')!;
    expect(c.verdict).toBe('fail');
    expect(c.sentences.find((x) => x.index === 1)).toMatchObject({ verdict: 'fail', reason: 'claude check skipped sentence 2' });
    expect(JSON.stringify(c)).not.toMatch(/skipped sentence 1\b/);
  });

  it('a Claude check covering every sentence still passes', () => {
    const sha = shownSha256(TWO.text);
    const [e] = evaluate([TWO], [both('claude', sha), { ...both('claude', sha), checker: 'claude-y' }], REQUIRED);
    expect(e.verdict).toBe('passed');
  });

  it('holds a row whose code file changed since the check (value, outcome or bytes)', async () => {
    const { profile, dir } = setup();
    const stage5 = join(dir, '..', '..');
    writeFileSync(join(stage5, 'codes', 'p1.json'), JSON.stringify({ politician_id: 'p1', topic_key: 'gun-policy', outcome: 'seated', value: 4, finding_ids: ['f1'] }));
    writeFileSync(join(stage5, 'codes', 'p2.json'), JSON.stringify({ politician_id: 'p2', topic_key: 'gun-policy', outcome: 'seated', value: 1, finding_ids: ['f1'], reasoning: 're-coded' }));
    const db = fakeDb();
    const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go' });
    expect(r.written).toEqual(['p3']);
    const held = readFileSync(join(dir, 'held.md'), 'utf8');
    expect(held).toMatch(/Name p1[\s\S]*code changed since check[\s\S]*value/);
    expect(held).toMatch(/Name p2[\s\S]*code changed since check/);
  });

  it('holds a row with a missing code file, or a row assembled without the code record', async () => {
    const { profile, dir } = setup();
    const stage5 = join(dir, '..', '..');
    const { rmSync } = await import('node:fs');
    rmSync(join(stage5, 'codes', 'p1.json'));
    const rows = readFileSync(join(dir, 'summaries.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    delete rows[1].code_sha256;
    writeFileSync(join(dir, 'summaries.jsonl'), rows.map((l) => JSON.stringify(l)).join('\n') + '\n');
    const db = fakeDb();
    const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go' });
    expect(r.written).toEqual(['p3']);
    expect(readFileSync(join(dir, 'held.md'), 'utf8').match(/code changed since check/g)).toHaveLength(2);
  });

  it('reports each outside family\'s verdict agreement with Claude, beside the all-pass rate', async () => {
    // p1 all pass; p2 Claude pass, GPT fail; p3 Claude fail, GPT and Gemini pass.
    const { profile, dir } = setup({ fails: { p2: 'gpt', p3: 'claude' } });
    const r = await run({ profile, batch: 'b1' });
    expect(r.agreement).toBeCloseTo(1 / 3);
    expect(r.familyAgreement.gpt).toEqual({ agree: 1, both: 3 });
    expect(r.familyAgreement.gemini).toEqual({ agree: 2, both: 3 });
    const line = summaryLine(r);
    expect(line).toMatch(/all-pass rate 33%/);
    expect(line).toMatch(/GPT agrees with Claude on 1 of 3 \(33%\)/);
    expect(line).toMatch(/Gemini agrees with Claude on 2 of 3 \(67%\)/);
    const preview = readFileSync(join(dir, 'PREVIEW.md'), 'utf8');
    expect(preview).toMatch(/GPT agrees with Claude on 1 of 3 \(33%\)/);
    expect(preview).toMatch(/Gemini agrees with Claude on 2 of 3 \(67%\)/);
  });

  it('family agreement counts only summaries both checked', async () => {
    const { profile } = setup({ skipClaude: ['p1'] });
    const r = await run({ profile, batch: 'b1' });
    expect(r.familyAgreement.gpt).toEqual({ agree: 2, both: 2 });
  });

  it('refuses every row of a duplicated (politician, topic) pair', async () => {
    const { profile, dir } = setup();
    const raw = readFileSync(join(dir, 'summaries.jsonl'), 'utf8').trim().split('\n');
    writeFileSync(join(dir, 'summaries.jsonl'), [...raw, raw[0]].join('\n') + '\n');
    const db = fakeDb();
    const r = await run({ profile, batch: 'b1', q: db.q, apply: true, yes: 'go' });
    expect(r.written).toEqual(['p2', 'p3']);
    expect(db.updates().map((u) => u.params![0])).not.toContain('p1');
    expect(readFileSync(join(dir, 'held.md'), 'utf8')).toMatch(/duplicate/i);
  });
});

describe('summary-write --apply --auto (stance-skills project 2)', () => {
  const AE = '99999999-8888-7777-6666-555555555555';
  const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
  /** An auto_yes.py summary-write log for the batch: every condition held, the batch's inputs hashed, an active switch. */
  function autoLog(dir: string): string {
    const sw = join(dir, '..', 'switch.md');
    writeFileSync(sw, '---\nid: process.draft-writes-free\nstatus: active\n---\n');
    process.env.STAGE5_SWITCH_FILE = sw;
    const L = join(dir, 'auto-yes-summary-write.json');
    writeFileSync(L, JSON.stringify({
      set: 'summary-write', version: 1, ruling: 'process.draft-writes-free',
      conditions: ['switch', 'check-db-after-assemble', 'check-db-counts-match-preview', 'two-claude-checks', 'code-unchanged-since-check']
        .map((name) => ({ name, held: true, examined: 3, detail: 'ok' })),
      files: { ...requiredLogEntries('summary-write', dir).files, 'summaries.jsonl': sha(join(dir, 'summaries.jsonl')), 'checks.jsonl': sha(join(dir, 'checks.jsonl')), 'rulings.jsonl': 'absent' },
      globs: { ...requiredLogEntries('summary-write', dir).globs, 'claude-checks/*.json': ['p1.1.json', 'p1.2.json', 'p2.1.json', 'p2.2.json', 'p3.1.json', 'p3.2.json'].map((f) => `claude-checks/${f}`) },
      rulings: { switch: sw, own_words: null }, ok: true,
    }));
    return L;
  }
  const clean = () => { delete process.env.STAGE5_SWITCH_FILE; delete process.env.EV_AUTO_EDITOR_ID; };

  it('--apply --auto with a good log takes the auto path and records auto: summary-write <sha>', async () => {
    try {
      const { profile, dir } = setup();
      const L = autoLog(dir); process.env.EV_AUTO_EDITOR_ID = AE;
      const db = fakeDb();
      const r = await run({ profile, batch: 'b1', q: db.q, apply: true, auto: L, editorId: AE });
      expect(r.written).toEqual(['p1', 'p2', 'p3']);
      const log = readFileSync(join(dir, 'write-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      expect(log[0].yes).toBe(`auto: summary-write ${sha(L)}`);
    } finally { clean(); }
  });

  it('--auto with the wrong editor id refuses before any query', async () => {
    try {
      const { profile, dir } = setup();
      const L = autoLog(dir); process.env.EV_AUTO_EDITOR_ID = AE;
      const db = fakeDb();
      await expect(run({ profile, batch: 'b1', q: db.q, apply: true, auto: L, editorId: '11111111-2222-3333-4444-555555555555' }))
        .rejects.toThrow(/EV_AUTO_EDITOR_ID/);
      expect(db.log).toHaveLength(0);
      expect(readFileSync(join(dir, 'PREVIEW.md'), 'utf8')).toBe('x\n');   // the log's placeholder, not rewritten
    } finally { clean(); }
  });

  it('--auto refuses a stale log, the switch off, --yes beside it, and no --apply, before any query', async () => {
    try {
      const { profile, dir } = setup();
      const L = autoLog(dir); process.env.EV_AUTO_EDITOR_ID = AE;
      const db = fakeDb();
      await expect(run({ profile, batch: 'b1', q: db.q, apply: true, auto: L, editorId: AE, yes: 'go' })).rejects.toThrow(/not both/);
      await expect(run({ profile, batch: 'b1', q: db.q, checkDb: true, auto: L, editorId: AE })).rejects.toThrow(/--apply/);
      writeFileSync(join(dir, 'checks.jsonl'), readFileSync(join(dir, 'checks.jsonl'), 'utf8') + '\n');
      await expect(run({ profile, batch: 'b1', q: db.q, apply: true, auto: L, editorId: AE })).rejects.toThrow(/checks\.jsonl changed since the check/);
      const L2 = autoLog(dir);
      writeFileSync(process.env.STAGE5_SWITCH_FILE!, '---\nstatus: replaced\n---\n');
      await expect(run({ profile, batch: 'b1', q: db.q, apply: true, auto: L2, editorId: AE })).rejects.toThrow(/switch is off/);
      expect(db.log).toHaveLength(0);
    } finally { clean(); }
  });

  it('--auto refuses a non-draft season and writes nothing', async () => {
    try {
      const { profile, dir } = setup();
      const L = autoLog(dir); process.env.EV_AUTO_EDITOR_ID = AE;
      const db = fakeDb({ status: 'open' });
      await expect(run({ profile, batch: 'b1', q: db.q, apply: true, auto: L, editorId: AE })).rejects.toThrow(/draft/);
      expect(db.updates()).toHaveLength(0);
    } finally { clean(); }
  });
});
