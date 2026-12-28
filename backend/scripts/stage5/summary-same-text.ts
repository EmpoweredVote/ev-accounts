/**
 * summary-same-text.ts — position summaries, step 4 for people whose summary differs only by the name.
 *
 *   npx tsx scripts/stage5/summary-same-text.ts groups --batch-dir <stage5>/summaries/<batch>
 *   npx tsx scripts/stage5/summary-same-text.ts copy   --batch-dir <stage5>/summaries/<batch>
 *
 * When hundreds of people cast the same vote on the same bill, their checker prompts are the same text except for the
 * person's name (in full, or the surname alone), id and text hash. Two checks judge one of them; this script proves the others are the same prompt and
 * gives each the same two verdicts. It never judges anything.
 *   groups  reads summaries.jsonl, people.json and checker/<id>.md + .2.md, puts people whose prompts are equal once the
 *           name, id, hash and output path are swapped out in one group, and writes same-text.json and check-these.txt
 *           (one person per group: the only ones that need the two checks).
 *   copy    proves every group again from the files on disk, then writes the checked person's two verdicts, pass or
 *           fail, as claude-checks/<member>.1.json and .2.json. The copy says so: its checker is "<name> via <checked
 *           person's id>". A member who already has a check of their own on this text keeps it. A checked person without
 *           two checks on the current text gives nothing (exit 1).
 * Only `doesnt-fit` summaries are grouped. Anything else in the prompt that differs (a year, a side, a tally, a
 * source, a bill's text) puts the person in another group, so it gets its own checks.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SummaryCheckSchema } from '../lib/stage5Summary.js';
import { parseArgs } from './coder-io.js';

export interface PromptOf { politician_id: string; name: string; sha256: string; prompts: [string, string] }

const swap = (t: string, from: string, to: string) => t.split(from).join(to);

/** The last word of a name, without Jr., Sr. or a numeral: what a summary calls the person after the first mention. */
export const surnameOf = (name: string): string => name.replace(/,/g, ' ').split(/\s+/).filter((w) => w && !/^(jr|sr|ii|iii|iv|v)\.?$/i.test(w)).pop() ?? '';

/** Swap the surname where it stands as a whole word ("Price", never "prices" or "Pricey"). Under three letters: left alone. */
const swapSurname = (t: string, name: string, to: string): string => {
  const s = surnameOf(name);
  return s.length < 3 ? t : t.replace(new RegExp(`(?<![\\p{L}\\p{N}-])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}-])`, 'gu'), () => to);
};

/** The two prompts with everything that names the person taken out. Equal shapes are the same check. */
export function shapeOf(p: PromptOf): string {
  if (p.name.trim().length < 5 || !p.name.trim().includes(' ')) throw new Error(`${p.politician_id}: "${p.name}" is too short a name to swap safely`);
  const parts = p.prompts.map((t, i) => {
    if (!t.includes(p.name) || !t.includes(p.politician_id) || !t.includes(p.sha256)) throw new Error(`${p.politician_id}: checker prompt ${i + 1} is not this person's prompt on this text`);
    return swapSurname(swap(swap(swap(t, p.sha256, '{SHA}'), p.politician_id, '{ID}'), p.name, '{NAME}'), p.name, '{SURNAME}');
  });
  return createHash('sha256').update(parts.join('\n=====\n'), 'utf8').digest('hex');
}

/** Groups of same-shape people, each led by its lowest id (so a second run names the same person). */
export function groupBySameText(people: PromptOf[]): { checked: string; members: string[] }[] {
  const by = new Map<string, string[]>();
  for (const p of people) { const k = shapeOf(p); by.set(k, [...(by.get(k) ?? []), p.politician_id]); }
  return [...by.values()].map((ids) => ids.sort()).map(([checked, ...members]) => ({ checked, members }))
    .sort((a, b) => b.members.length - a.members.length || a.checked.localeCompare(b.checked));
}

type Raw = Record<string, unknown>;

/** One verdict, given to a member of the same group. Every field but the person, the hash and the label is kept. */
export function copyCheck(check: Raw, from: PromptOf, to: PromptOf): Raw {
  if (check.politician_id !== from.politician_id || check.text_sha256 !== from.sha256) throw new Error(`${from.politician_id}: the check is not on this person's current text`);
  if (/ via /.test(String(check.checker ?? ''))) throw new Error(`${from.politician_id}: the check is itself a copy`);
  if (shapeOf(from) !== shapeOf(to)) throw new Error(`${to.politician_id}: not the same text as ${from.politician_id}`);
  const inJson = (s: string) => JSON.stringify(s).slice(1, -1);
  const named = swap(JSON.stringify(check), inJson(from.name), '{NAME}');
  const out = JSON.parse(swap(swapSurname(named, from.name, inJson(surnameOf(to.name))), '{NAME}', inJson(to.name))) as Raw;
  return { ...out, politician_id: to.politician_id, text_sha256: to.sha256, checker: `${String(check.checker)} via ${from.politician_id}` };
}

export function readBatch(dir: string): Map<string, PromptOf> {
  const names = new Map((JSON.parse(readFileSync(join(dir, 'people.json'), 'utf8')) as { politician_id: string; name: string }[]).map((p) => [p.politician_id, p.name]));
  const out = new Map<string, PromptOf>();
  for (const line of readFileSync(join(dir, 'summaries.jsonl'), 'utf8').split('\n').filter(Boolean)) {
    const s = JSON.parse(line) as { politician_id: string; sha256: string; code_outcome: string };
    if (s.code_outcome !== 'doesnt-fit') continue;
    const read = (suffix: string) => readFileSync(join(dir, 'checker', `${s.politician_id}${suffix}.md`), 'utf8');
    out.set(s.politician_id, { politician_id: s.politician_id, name: names.get(s.politician_id) ?? '', sha256: s.sha256, prompts: [read(''), read('.2')] });
  }
  return out;
}

/** Copy verdicts across every group. Returns counts and what could not be copied. */
export function copyAll(dir: string): { groups: number; copied: number; kept: number; problems: string[] } {
  const people = readBatch(dir); const groups = groupBySameText([...people.values()]);
  const cdir = join(dir, 'claude-checks'); mkdirSync(cdir, { recursive: true });
  const problems: string[] = []; let copied = 0; let kept = 0;
  const load = (id: string, k: number): Raw | null => { const f = join(cdir, `${id}.${k}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) as Raw : null; };
  for (const g of groups) {
    const from = people.get(g.checked)!; const checks = [1, 2].map((k) => load(g.checked, k));
    const bad = checks.some((c) => !c || c.text_sha256 !== from.sha256 || !SummaryCheckSchema.safeParse(c).success) || checks[0]!.checker === checks[1]!.checker;
    if (bad) { problems.push(`${g.checked}: needs two checks by different checkers on its current text (${g.members.length} others wait on it)`); continue; }
    for (const id of g.members) for (const k of [1, 2]) {
      const to = people.get(id)!; const own = load(id, k);
      if (own && own.text_sha256 === to.sha256 && !/ via /.test(String(own.checker ?? ''))) { kept++; continue; }
      writeFileSync(join(cdir, `${id}.${k}.json`), JSON.stringify(copyCheck(checks[k - 1]!, from, to), null, 1)); copied++;
    }
  }
  return { groups: groups.length, copied, kept, problems };
}

function main(argv: string[]): number {
  const { pos, flags } = parseArgs(argv); const dir = flags.get('batch-dir')?.[0];
  if (!dir || !['groups', 'copy'].includes(pos[0])) { console.error('usage: summary-same-text.ts groups|copy --batch-dir <dir>'); return 2; }
  if (pos[0] === 'groups') {
    const people = readBatch(dir); const groups = groupBySameText([...people.values()]);
    writeFileSync(join(dir, 'same-text.json'), JSON.stringify(groups, null, 1));
    writeFileSync(join(dir, 'check-these.txt'), `${groups.map((g) => g.checked).join('\n')}\n`);
    console.log(`${people.size} doesnt-fit summaries, ${groups.length} different texts; largest group ${1 + (groups[0]?.members.length ?? -1)}`);
    return 0;
  }
  const r = copyAll(dir); r.problems.forEach((p) => console.log(`WAITING ${p}`));
  console.log(`groups ${r.groups}, verdicts copied ${r.copied}, own checks kept ${r.kept}, groups waiting ${r.problems.length}`);
  return r.problems.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main(process.argv.slice(2)));
