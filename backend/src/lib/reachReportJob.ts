/**
 * Monthly reach report email (ev-cto decision 0043). Render cron `ev-jobs-reach-report` runs it on the 1st of each
 * month; it emails the INTERNAL report (exact counts) for the month that just ended to JOB_HEALTH_ALERT_TO (else
 * ADMIN_EMAIL). Members by county and visits by place, as `npm run reach:report` prints them.
 *
 * A run that cannot send fails (throws), so Render's own failure email reaches the admins. A run that sent writes one
 * ops.job_run_log row (CA_0446): job-health reports the job when no row is under 40 days old (jobHealth.ts).
 * Manual run for a chosen month: REACH_REPORT_MONTH=YYYY-MM.
 */
import { pool } from './db.js';
import { sendEmail } from './emailService.js';
import { loadReachData, reachHtml, reachMarkdown } from './reachReport.js';

interface Queryable {
  query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

/** 'YYYY-MM' of the month before `now` (UTC). */
export function previousMonth(now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export async function runReachReportJob(
  opts: {
    db?: Queryable;
    send?: typeof sendEmail;
    now?: Date;
    env?: Record<string, string | undefined>;
    /** Write the run-log row (default: ops.job_run_log through `db`). */
    recordRun?: (metrics: Record<string, unknown>) => Promise<void>;
  } = {},
): Promise<{ month: string; to: string[] }> {
  const env = opts.env ?? process.env;
  const db = opts.db ?? pool;
  const send = opts.send ?? sendEmail;
  const recordRun =
    opts.recordRun ??
    (async (metrics: Record<string, unknown>) => {
      await db.query(`INSERT INTO ops.job_run_log (job, ok, metrics) VALUES ('reach-report', true, $1::jsonb)`, [JSON.stringify(metrics)]);
    });
  const override = env.REACH_REPORT_MONTH;
  if (override !== undefined && !/^\d{4}-\d{2}$/.test(override)) {
    throw new Error(`[reach-report] REACH_REPORT_MONTH must be YYYY-MM, got "${override}"`);
  }
  const month = override ?? previousMonth(opts.now ?? new Date());
  const to = (env.JOB_HEALTH_ALERT_TO || env.ADMIN_EMAIL || '')
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean);
  if (to.length === 0) throw new Error('[reach-report] neither JOB_HEALTH_ALERT_TO nor ADMIN_EMAIL is set');

  const data = await loadReachData(db, month);
  const options = { internal: true, month };
  const text = reachMarkdown(data, options);
  const sent = await send({ to, subject: `EV reach report — ${month}`, html: reachHtml(data, options), text });
  // The report goes into the error too: when the email cannot be sent, the Render run log is the only copy.
  if (!sent) throw new Error(`[reach-report] the ${month} report was not sent:\n${text}`);
  console.info(`[reach-report] ${month} report emailed to ${to.length} recipient(s)`);
  await recordRun({ month, recipients: to.length, manual: override !== undefined });
  return { month, to };
}
