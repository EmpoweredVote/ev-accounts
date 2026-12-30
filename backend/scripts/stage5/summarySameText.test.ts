import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyAll, copyCheck, groupBySameText, type PromptOf } from './summary-same-text.js';

const pid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sha = (n: number) => `${n}`.padEnd(64, 'a');
const BODY = 'voted for a 2025 Texas bill to make cities hold a hearing. act: yea. The House vote was 97 Yes to 38 No.';
const person = (n: number, name: string, body = BODY): PromptOf => {
  const t = (k: string) => `# Check ${name}\n${name} ${body}\n"politician_id": "${pid(n)}" "text_sha256": "${sha(n)}"\nPath: /x/claude-checks/${pid(n)}.${k}.json`;
  return { politician_id: pid(n), name, sha256: sha(n), prompts: [t('1'), t('2')] };
};
const check = (p: PromptOf, k: number, verdict = 'pass') => ({
  politician_id: p.politician_id, topic_key: 't', text_sha256: p.sha256, checker: `claude-check-${k}`, family: 'claude',
  sentences: [{ index: 0, verdict, reason: `${p.name} voted yes.` }], verdict, at: '2026-12-22T00:00:00Z',
});

function batch(people: PromptOf[], outcome: (n: number) => string = () => 'doesnt-fit') {
  const dir = mkdtempSync(join(tmpdir(), 'same-text-')); mkdirSync(join(dir, 'checker')); mkdirSync(join(dir, 'claude-checks'));
  writeFileSync(join(dir, 'people.json'), JSON.stringify(people.map((p) => ({ politician_id: p.politician_id, name: p.name }))));
  writeFileSync(join(dir, 'summaries.jsonl'), people.map((p, i) => JSON.stringify({ politician_id: p.politician_id, sha256: p.sha256, code_outcome: outcome(i) })).join('\n'));
  for (const p of people) { writeFileSync(join(dir, 'checker', `${p.politician_id}.md`), p.prompts[0]); writeFileSync(join(dir, 'checker', `${p.politician_id}.2.md`), p.prompts[1]); }
  const put = (p: PromptOf, k: number, c: unknown) => writeFileSync(join(dir, 'claude-checks', `${p.politician_id}.${k}.json`), JSON.stringify(c));
  const get = (p: PromptOf, k: number) => JSON.parse(readFileSync(join(dir, 'claude-checks', `${p.politician_id}.${k}.json`), 'utf8'));
  return { dir, put, get };
}

const A = person(1, 'Ann Lee'); const B = person(2, 'Bo Diaz Cruz');

describe('groupBySameText', () => {
  it('groups people whose prompts differ only by name, id and hash', () => {
    expect(groupBySameText([B, A])).toEqual([{ checked: pid(1), members: [pid(2)] }]);
  });
  it.each([
    ['the year', BODY.replace('2025', '2023')],
    ['the side', BODY.replace('act: yea', 'act: nay')],
    ['the words', BODY.replace('make', 'let')],
    ['the tally', BODY.replace('97', '96')],
  ])('keeps a person apart when %s differs', (_what, body) => {
    expect(body).not.toBe(BODY);
    expect(groupBySameText([A, person(2, 'Bo Diaz Cruz', body)])).toHaveLength(2);
  });
  it('keeps a person apart when their name is also in the bill text of everyone', () => {
    const text = `${BODY} Introduced by Ann Lee.`;
    expect(groupBySameText([person(1, 'Ann Lee', text), person(2, 'Bo Diaz Cruz', text)])).toHaveLength(2);
  });
  it('refuses a prompt that is not this person\'s, and a name too short to swap', () => {
    expect(() => groupBySameText([{ ...A, sha256: sha(9) }])).toThrow(/not this person's prompt/);
    expect(() => groupBySameText([person(3, 'Cher')])).toThrow(/too short/);
  });
});

describe('surnames', () => {
  const s = (n: number, name: string, sur: string, body = BODY) => person(n, name, `${body} ${sur} opposed it.`);
  it('groups people whose texts use the surname after the first mention, and leaves out Jr. and numerals', () => {
    expect(groupBySameText([s(1, 'Ann Price', 'Price'), s(2, 'Bo Diaz, Jr.', 'Diaz'), s(3, 'Cy Orr III', 'Orr')])).toHaveLength(1);
  });
  it('keeps a person apart when the surname stands in the bill text of everyone', () => {
    const text = `${BODY} Introduced by Representative Price.`;
    expect(groupBySameText([s(1, 'Ann Price', 'Price', text), s(2, 'Bo Diaz', 'Diaz', text)])).toHaveLength(2);
  });
  it('keeps a person apart when the text names someone else', () => {
    expect(groupBySameText([s(1, 'Ann Price', 'Price'), s(2, 'Bo Diaz', 'Price')])).toHaveLength(2);
  });
  it('swaps whole words only, in a copied reason too', () => {
    const [a, b] = [s(1, 'Ann Price', 'Price'), s(2, 'Bo Diaz', 'Diaz')];
    const c = { ...check(a, 1), sentences: [{ index: 0, verdict: 'pass', reason: 'Ann Price: Price voted yes; Prices and price stay.' }] };
    expect(copyCheck(c, a, b).sentences).toEqual([{ index: 0, verdict: 'pass', reason: 'Bo Diaz: Diaz voted yes; Prices and price stay.' }]);
  });
});

describe('copyCheck', () => {
  it('refuses a check on an older text, a copy of a copy, and a different text', () => {
    expect(() => copyCheck({ ...check(A, 1), text_sha256: sha(9) }, A, B)).toThrow(/current text/);
    expect(() => copyCheck({ ...check(A, 1), checker: `x via ${pid(5)}` }, A, B)).toThrow(/itself a copy/);
    expect(() => copyCheck(check(A, 1), A, person(2, 'Bo Diaz Cruz', `${BODY} More.`))).toThrow(/not the same text/);
  });
});

describe('copyAll', () => {
  it('gives each member both verdicts, labelled, with the member\'s own name and hash', () => {
    const w = batch([A, B]); w.put(A, 1, check(A, 1)); w.put(A, 2, check(A, 2));
    expect(copyAll(w.dir)).toMatchObject({ groups: 1, copied: 2, problems: [] });
    expect(w.get(B, 2)).toMatchObject({ politician_id: pid(2), text_sha256: sha(2), checker: `claude-check-2 via ${pid(1)}`, verdict: 'pass', sentences: [{ reason: 'Bo Diaz Cruz voted yes.' }] });
    expect(w.get(A, 1).checker).toBe('claude-check-1');
  });
  it('copies a fail as a fail', () => {
    const w = batch([A, B]); w.put(A, 1, check(A, 1, 'fail')); w.put(A, 2, check(A, 2));
    copyAll(w.dir); expect(w.get(B, 1).verdict).toBe('fail'); expect(w.get(B, 2).verdict).toBe('pass');
  });
  it('copies nothing when a check is missing, on another text, or both are by one checker', () => {
    for (const second of [null, { ...check(A, 2), text_sha256: sha(9) }, check(A, 1)]) {
      const w = batch([A, B]); w.put(A, 1, check(A, 1)); if (second) w.put(A, 2, second);
      expect(copyAll(w.dir)).toMatchObject({ copied: 0, problems: [expect.stringContaining(pid(1))] });
    }
  });
  it('keeps a member\'s own check, and leaves seated people out', () => {
    const w = batch([A, B]); for (const k of [1, 2]) { w.put(A, k, check(A, k)); w.put(B, k, check(B, k, 'fail')); }
    expect(copyAll(w.dir)).toMatchObject({ copied: 0, kept: 2 }); expect(w.get(B, 1).verdict).toBe('fail');
    const s = batch([A, B], (n) => (n ? 'seated' : 'doesnt-fit')); expect(copyAll(s.dir).groups).toBe(1);
  });
});
