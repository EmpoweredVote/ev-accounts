import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkBlindness, forbidList, sawWork } from './blindness.js';

let city: string;
let elsewhere: string;
beforeEach(() => {
  city = mkdtempSync(join(tmpdir(), 'local-blind-city-'));
  elsewhere = mkdtempSync(join(tmpdir(), 'local-blind-transcripts-'));
  const put = (rel: string, v: string) => {
    mkdirSync(dirname(join(city, rel)), { recursive: true });
    writeFileSync(join(city, rel), v);
  };
  put('full.json', '{}');
  put('hidden.json', '{}');
  put('draw/draw.json', '{}');
  put('draw/pass1-worklist.json', JSON.stringify([{ id: 'a', date: '2026-01-01', title: 't', summary: '' }]));
  put('draw/pass2-worklist.json', JSON.stringify([{ id: 'a', date: '2026-01-01', title: 't', text_store_path: 'items/a.txt' }]));
  put('store-staging/items/a.txt', 'text of a');
  put('store-staging/items/b.txt', 'text of b, on no worklist');
  put('second-reader/pass1.json', '{}');
});
afterEach(() => {
  rmSync(city, { recursive: true, force: true });
  rmSync(elsewhere, { recursive: true, force: true });
});

type Call = { name: string; input: Record<string, unknown> };
const read = (p: string): Call => ({ name: 'Read', input: { file_path: p } });
const write = (p: string): Call => ({ name: 'Write', input: { file_path: p, content: '{}' } });
function transcript(calls: Call[]): string {
  const p = join(elsewhere, `t-${Math.random().toString(36).slice(2)}.jsonl`);
  const lines = calls.map((c, i) => JSON.stringify({ cwd: elsewhere, message: { role: 'assistant', content: [{ type: 'tool_use', id: `tu${i}`, name: c.name, input: c.input }] } }));
  writeFileSync(p, lines.join('\n') + '\n');
  return p;
}
const work = (n: 1 | 2): Call[] => [read(join(city, `draw/pass${n}-worklist.json`)), write(join(city, `second-reader/pass${n}.json`))];

describe('forbidList: built in code from the city folder', () => {
  it('pass 1 forbids everything but its own worklist and output, the whole store included', () => {
    const f = forbidList(city, 1);
    expect(f.allowed.sort()).toEqual([join(city, 'draw/pass1-worklist.json'), join(city, 'second-reader/pass1.json')].sort());
    expect(f.forbid).toContain(join(city, 'store-staging'));
    expect(f.forbid).toContain(join(city, 'full.json'));
    expect(f.forbid).toContain(join(city, 'draw/pass2-worklist.json'));
    expect(f.forbid).toContain(join(city, 'second-reader/pass2.json'));
    expect(f.forbid).toContain(join(city, 'trust.json'));
    expect(f.forbid).not.toContain(join(city, 'draw/pass1-worklist.json'));
    expect(f.forbid).not.toContain(join(city, 'second-reader/pass1.json'));
  });
  it('pass 2 may read the texts its worklist names and no other store file', () => {
    const f = forbidList(city, 2);
    expect(f.allowed).toContain(join(city, 'store-staging/items/a.txt'));
    expect(f.forbid).toContain(join(city, 'store-staging/items/b.txt'));
    expect(f.forbid).not.toContain(join(city, 'store-staging'));
    expect(f.forbid).not.toContain(join(city, 'store-staging/items/a.txt'));
    expect(f.forbid).toContain(join(city, 'draw/pass1-worklist.json'));
    expect(f.forbid).toContain(join(city, 'second-reader/pass1.json'));
  });
  it('names each path by its real path too, when the city folder sits behind a symlink', () => {
    const real = realpathSync(city);
    const f = forbidList(city, 1);
    if (real !== city) expect(f.forbid).toContain(join(real, 'full.json'));
    else expect(f.forbid.filter((p) => p === join(city, 'full.json'))).toHaveLength(1);
  });
});

describe('checkBlindness: the transcript is scanned by the blindness library', () => {
  it('a reader that read its worklist and texts and wrote its output passes, with the count scanned', () => {
    const t = transcript([...work(2), read(join(city, 'store-staging/items/a.txt'))]);
    const r = checkBlindness(city, 2, t);
    expect(r).toMatchObject({ pass: 2, verdict: 'PASS', tool_calls: 3 });
    expect(r.transcript_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(r.forbid.length).toBeGreaterThan(5);
  });
  it('a read of full.json fails, naming it', () => {
    const r = checkBlindness(city, 2, transcript([...work(2), read(join(city, 'full.json'))]));
    expect(r.verdict).toBe('FAIL');
    expect(r.detail).toMatch(/full\.json/);
  });
  it('pass 1 reading a store text (none is on its worklist) fails', () => {
    const r = checkBlindness(city, 1, transcript([...work(1), read(join(city, 'store-staging/items/a.txt'))]));
    expect(r.verdict).toBe('FAIL');
    expect(r.detail).toMatch(/store-staging/);
  });
  it('pass 2 reading a store text not on its worklist fails', () => {
    const r = checkBlindness(city, 2, transcript([...work(2), read(join(city, 'store-staging/items/b.txt'))]));
    expect(r.verdict).toBe('FAIL');
    expect(r.detail).toMatch(/b\.txt/);
  });
  it('a transcript that shows no read of the worklist and no write of the output is some other session\'s', () => {
    const r = checkBlindness(city, 1, transcript([read('/somewhere/else.md'), write('/somewhere/else.json')]));
    expect(r.verdict).toBe('FAIL');
    expect(r.detail).toMatch(/no read of .*pass1-worklist\.json.*no write of .*pass1\.json.*some other session/);
  });
  it('a transcript of another city\'s reader fails: the paths must be under THIS city folder', () => {
    const other = join(elsewhere, 'other-city');
    const r = checkBlindness(city, 1, transcript([read(join(other, 'draw/pass1-worklist.json')), write(join(other, 'second-reader/pass1.json'))]));
    expect(r.verdict).toBe('FAIL');
  });
  it('a read without a write fails, naming the missing write', () => {
    const r = checkBlindness(city, 1, transcript([read(join(city, 'draw/pass1-worklist.json'))]));
    expect(r.verdict).toBe('FAIL');
    expect(r.detail).toMatch(/no write of/);
    expect(r.detail).not.toMatch(/no read of/);
  });
  it('a transcript with no tool calls is NO_EVIDENCE', () => {
    const p = join(elsewhere, 'empty.jsonl');
    writeFileSync(p, '{"message":{"role":"user","content":"hello"}}\n');
    expect(checkBlindness(city, 1, p)).toMatchObject({ verdict: 'NO_EVIDENCE', tool_calls: 0 });
  });
  it('a missing transcript, or a relative path, is an ERROR', () => {
    expect(checkBlindness(city, 1, join(elsewhere, 'nope.jsonl')).verdict).toBe('ERROR');
    expect(checkBlindness(city, 1, 'relative.jsonl').verdict).toBe('ERROR');
  });
  it('a pass-2 worklist that is missing is an ERROR (the allowed texts cannot be known)', () => {
    rmSync(join(city, 'draw/pass2-worklist.json'));
    expect(checkBlindness(city, 2, transcript(work(2))).verdict).toBe('ERROR');
  });
});

/** Fix wave 3, minor 3: the Bash form of "read the worklist" and "wrote the output". No new detection. */
describe('sawWork: Bash commands', () => {
  const bash = (command: string, cwd = '/somewhere'): string => JSON.stringify({ cwd, message: { content: [{ type: 'tool_use', name: 'Bash', input: { command } }] } });
  const WL = '/city/draw/pass1-worklist.json';
  const OUT = '/city/second-reader/pass1.json';
  it('a cat of the worklist is a read; a redirect into the output is a write', () => {
    expect(sawWork(bash(`cat ${WL}`), [WL], [OUT])).toEqual({ read: true, wrote: false });
    expect(sawWork(bash(`echo '{}' > ${OUT}`), [WL], [OUT])).toEqual({ read: false, wrote: true });
    expect(sawWork(bash(`echo '{}' >"${OUT}"`), [WL], [OUT])).toEqual({ read: false, wrote: true });
  });
  it('tee and tee -a into the output are writes', () => {
    expect(sawWork(bash(`jq . x | tee ${OUT}`), [WL], [OUT]).wrote).toBe(true);
    expect(sawWork(bash(`jq . x | tee -a ${OUT}`), [WL], [OUT]).wrote).toBe(true);
  });
  it('reading the output, or naming it without a redirect, is not a write', () => {
    expect(sawWork(bash(`cat ${OUT}`), [WL], [OUT]).wrote).toBe(false);
    expect(sawWork(bash(`ls -l ${OUT}`), [WL], [OUT]).wrote).toBe(false);
  });
  it('case is folded and another city\'s worklist does not count', () => {
    expect(sawWork(bash(`CAT ${WL.toUpperCase()}`), [WL], [OUT]).read).toBe(true);
    expect(sawWork(bash('cat /other-city/draw/pass1-worklist.json'), [WL], [OUT]).read).toBe(false);
  });
  it('residual, pinned: any mention of the worklist path counts as a read (an echo of it too)', () => {
    expect(sawWork(bash(`echo ${WL}`), [WL], [OUT]).read).toBe(true);
  });
});


/** Fix wave 7: one Bash command naming this pass's worklist AND its output (a script run on both) is a write. */
describe('the write proof: a command that names both the worklist and the output', () => {
  const bashCall = (command: string): Call => ({ name: 'Bash', input: { command } });
  const script = (wl: string, out: string) =>
    `mkdir -p /scratch/sr && cat > /scratch/sr/write.py <<'PY'\nimport json, sys\nrows = json.load(open(sys.argv[1]))\njson.dump({r['id']: {'subject': 's', 'topic_key': 'none'} for r in rows}, open(sys.argv[2], 'w'))\nPY\npython3 -I /scratch/sr/write.py ${wl} ${out} && python3 -I -c "import json; print(len(json.load(open('${wl}'))), len(json.load(open('${out}'))))"`;
  const WL1 = () => join(city, 'draw/pass1-worklist.json');
  const OUT1 = () => join(city, 'second-reader/pass1.json');
  it('a Read of the worklist and one `python3 script <worklist> <output>` command passes', () => {
    const r = checkBlindness(city, 1, transcript([read(WL1()), bashCall(script(WL1(), OUT1()))]));
    expect(r.detail).not.toMatch(/no write of/);
    expect(r).toMatchObject({ verdict: 'PASS', tool_calls: 2 });
  });
  it('a command naming the output path alone is not a write', () => {
    const r = checkBlindness(city, 1, transcript([read(WL1()), bashCall(`python3 -I /scratch/sr/write.py ${OUT1()}`)]));
    expect(r.verdict).toBe('FAIL');
    expect(r.detail).toMatch(/no write of .*pass1\.json/);
  });
  it('a command naming the worklist alone is not a write', () => {
    const r = checkBlindness(city, 1, transcript([read(WL1()), bashCall(`python3 -I /scratch/sr/write.py ${WL1()} /scratch/sr/out.json`)]));
    expect(r.verdict).toBe('FAIL');
    expect(r.detail).toMatch(/no write of/);
  });
  it('the worklist and output of ANOTHER city folder are not a write here', () => {
    const other = join(elsewhere, 'other-city');
    const r = checkBlindness(city, 1, transcript([read(WL1()), bashCall(script(join(other, 'draw/pass1-worklist.json'), join(other, 'second-reader/pass1.json')))]));
    expect(r.verdict).toBe('FAIL');
    expect(r.detail).toMatch(/no write of/);
  });
  it('a longer path that only starts with the output path is not the output path', () => {
    const r = checkBlindness(city, 1, transcript([read(WL1()), bashCall(`python3 -I /scratch/sr/write.py ${WL1()} ${OUT1()}.bak`)]));
    expect(r.verdict).toBe('FAIL');
  });
  it('the forbidden-read scan still fails such a command when it also names a forbidden file', () => {
    const r = checkBlindness(city, 1, transcript([read(WL1()), bashCall(`${script(WL1(), OUT1())} && cat ${join(city, 'full.json')}`)]));
    expect(r.verdict).toBe('FAIL');
    expect(r.detail).toMatch(/full\.json/);
  });
});
