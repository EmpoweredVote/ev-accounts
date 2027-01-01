/**
 * closing-check-all: no-result.ts on every FINISHED topic. Who joined the roster after a topic was done, and has no result there?
 * A topic's own closing check runs once. Two officials seated on 2026-12-28 had no result on six and seven finished topics,
 * and nothing named them until the check was run again by hand.
 *
 *   npx tsx --env-file=.env scripts/stage5/closing-check-all.ts --planning <abs .planning folder> [--topics a,b]
 *
 * Finished = `done` is 7 in <planning>/s3-tracker/progress.json. Reasons: <planning>/research/s3-prep-<topic>/stage5/no-result-reasons.tsv.
 * Every other topic on the tracker is named as NOT CHECKED: same-sex-marriage was closed while the tracker said stage 0, so this
 * check passed over it, and three people without a result were found by chance (2026-12-31).
 * Reads only. Exit 0: nobody is missing. Exit 1: somebody is, named. Exit 2: a check did not run.
 */
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export type Run = { code: number | null; out: string };

export function finishedTopics(progress: { topics?: Record<string, { done?: number }> }): string[] {
  const t = Object.entries(progress.topics ?? {}).filter(([, v]) => (v.done ?? 0) >= 7).map(([k]) => k);
  if (!t.length) throw new Error('the tracker names no finished topic: nothing would be checked');
  return t;
}

/** The topics this run passes over, with their stage. A closed topic in this list has a wrong `done` on the tracker. */
export function skippedTopics(progress: { topics?: Record<string, { done?: number }> }, checked: string[]): string[] {
  return Object.entries(progress.topics ?? {}).filter(([k]) => !checked.includes(k)).map(([k, v]) => `${k} (stage ${v.done ?? 0} of 7)`);
}

/** A crash can exit 1 as well, so a run counts only when it printed how many people it read. */
export const didRun = (r: Run): boolean => (r.code === 0 || r.code === 1) && /: \d+ on today's roster/.test(r.out);

export function exitFor(runs: Run[]): 0 | 1 | 2 {
  if (!runs.length || runs.some((r) => !didRun(r))) return 2;
  return runs.some((r) => r.code === 1) ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), val = (k: string) => { const i = args.indexOf(k); return i < 0 ? undefined : args[i + 1]; };
  const planning = val('--planning');
  if (!planning || args.length % 2 || args.some((a, i) => i % 2 === 0 && !['--planning', '--topics'].includes(a))) {
    console.error('closing-check-all.ts --planning <abs .planning folder> [--topics a,b]'); process.exit(2);
  }
  let topics: string[] = [], skipped: string[] = [];
  try {
    const progress = JSON.parse(readFileSync(join(planning, 's3-tracker', 'progress.json'), 'utf8'));
    topics = val('--topics')?.split(',').filter(Boolean) ?? finishedTopics(progress);
    if (!val('--topics')) skipped = skippedTopics(progress, topics);
  }
  catch (e) { console.error((e as Error).message); process.exit(2); }
  const script = fileURLToPath(new URL('./no-result.ts', import.meta.url));
  const one = (topic: string) => new Promise<Run>((done) => {
    const reasons = join(planning, 'research', `s3-prep-${topic}`, 'stage5', 'no-result-reasons.tsv');
    execFile(process.execPath, [...process.execArgv, script, '--topic', topic, ...(existsSync(reasons) ? ['--reasons', reasons] : [])],
      { maxBuffer: 1 << 26 }, (err, stdout, stderr) => done({ code: err ? (typeof err.code === 'number' ? err.code : null) : 0, out: stdout + stderr }));
  });
  const runs: Run[] = [];
  let next = 0;
  await Promise.all([0, 1, 2].map(async () => { while (next < topics.length) { const i = next++; runs[i] = await one(topics[i]); } })); // three at a time: each opens its own database pool
  runs.forEach((r, i) => console.log(didRun(r) ? r.out.trim() : `${topics[i]}: CHECK DID NOT RUN (exit ${r.code})\n${r.out.trim().split('\n').slice(-3).join('\n')}`));
  const code = exitFor(runs);
  console.log(`\n${topics.length} topics checked: ${['nobody is missing', 'SOMEBODY IS MISSING: search and judge them on the topics that name them', 'A CHECK DID NOT RUN: this is not a pass'][code]}`);
  if (skipped.length) console.log(`NOT CHECKED: ${skipped.join(', ')}. If one of them is closed, set its "done" to 7 in the tracker's progress.json and run this again`);
  process.exit(code);
}
