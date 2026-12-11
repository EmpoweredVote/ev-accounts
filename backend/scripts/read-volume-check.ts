/**
 * Read-only run of job-health rule (l), the daily read-volume check (big-table read guard 3; src/lib/readVolume.ts).
 * Prints what the daily email would list today: every query whose pg_stat_statements block-read count grew by more
 * than 1 GiB since the last saved snapshot (or since the counters' reset, before the first snapshot exists).
 * Marks each one as the email would: new or jumped (emailed) or already reported (log only; ops.statement_read_reported,
 * CA_0710). Writes nothing: only the job-health run saves the snapshot and the reported list. 🔴 Never reset
 * pg_stat_statements: it is shared.
 *
 *   npx tsx scripts/read-volume-check.ts            (from backend/)
 *   npx tsx scripts/read-volume-check.ts --gb 0.5   (a lower line, to look around)
 */
import 'dotenv/config';
import { pool } from '../src/lib/db.js';
import { formatProblemLine } from '../src/lib/jobHealthRules.js';
import { READ_VOLUME_ALERT_BLOCKS, READ_VOLUME_MAX_LINES, readVolumeLogLines, readVolumeProblems, runReadVolumeCheck } from '../src/lib/readVolume.js';

const gi = process.argv.indexOf('--gb');
const threshold = gi === -1 ? READ_VOLUME_ALERT_BLOCKS : Math.round((Number(process.argv[gi + 1]) * 1024 ** 3) / 8192);
if (!(threshold > 0)) throw new Error('--gb needs a positive number');

const now = new Date();
try {
  const { result, classified, texts } = await runReadVolumeCheck(pool, threshold, now);
  console.log(`examined ${result.examined} counters; basis ${result.basis}; since ${result.since?.toISOString() ?? '?'}; ` +
    `${result.hits.length} over ${((threshold * 8192) / 1024 ** 3).toFixed(2)} GiB; ${classified.alert.length} new or jumped ` +
    `(the email lists ${Math.min(classified.alert.length, READ_VOLUME_MAX_LINES)}), ${classified.repeat.length} already reported`);
  console.log('EMAIL:');
  for (const p of readVolumeProblems({ result, classified, texts })) console.log(`- ${formatProblemLine(p, now)}`);
  console.log('LOG ONLY:');
  for (const line of readVolumeLogLines(classified, texts)) console.log(`- ${line}`);
} catch (err) {
  for (const p of readVolumeProblems({ error: (err as Error).message })) console.log(`- ${formatProblemLine(p, now)}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
