/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, afterEach } from 'vitest';
vi.mock('./db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('./emailService.js', () => ({ sendEmail: vi.fn() }));
import { previousMonth, runReachReportJob } from './reachReportJob.js';

// Monthly reach report email (ev-cto decision 0043). Render cron ev-jobs-reach-report runs it on the 1st and it
// reports the month that just ended. A run that cannot send the email must fail, so Render's failure email fires.

function fakeDb() {
  return {
    query: vi.fn(async (text: string): Promise<{ rows: any[] }> => {
      if (text.includes('FROM m JOIN public.users')) return { rows: [{ county_geo_id: '18105', members: 7, new_in_month: 2 }] };
      if (text.includes('geofence_boundaries')) return { rows: [{ geo_id: '18105', name: 'Monroe County' }] };
      if (text.includes('min(day)')) return { rows: [{ first: '2026-12-04', last: '2026-12-31' }] };
      return { rows: [{ month: '2026-12', state: 'Indiana', city: 'Bloomington', visits: 42 }] };
    }),
  };
}

afterEach(() => vi.restoreAllMocks());

describe('previousMonth', () => {
  it('names the month that just ended, across a year boundary too', () => {
    expect(previousMonth(new Date(Date.UTC(2027, 0, 1, 14)))).toBe('2026-12');
    expect(previousMonth(new Date(Date.UTC(2026, 11, 1, 14)))).toBe('2026-11');
  });
});

describe('runReachReportJob', () => {
  it('emails last month\'s internal report to JOB_HEALTH_ALERT_TO', async () => {
    const send = vi.fn(async () => true);
    const db = fakeDb();
    const r = await runReachReportJob({ db, send, now: new Date(Date.UTC(2027, 0, 1, 14)), env: { JOB_HEALTH_ALERT_TO: 'a@x.test, b@x.test', ADMIN_EMAIL: 'admin@x.test' } });
    expect(r).toEqual({ month: '2026-12', to: ['a@x.test', 'b@x.test'] });
    const mail = (send.mock.calls[0] as unknown as [{ to: string[]; subject: string; html: string; text: string }])[0];
    expect(mail.to).toEqual(['a@x.test', 'b@x.test']);
    expect(mail.subject).toBe('EV reach report — 2026-12');
    expect(mail.html).toContain('Monroe County');
    expect(mail.html).toContain('Bloomington');
    expect(mail.html).toContain('Internal');
    expect(mail.text).toContain('| IN | Monroe County | 7 | 2 |');
    expect(db.query.mock.calls.every((c) => (c as unknown[])[1] === undefined || JSON.stringify((c as unknown[])[1]).includes('2026-12') || JSON.stringify((c as unknown[])[1]).includes('18105'))).toBe(true);
  });

  it('falls back to ADMIN_EMAIL, and honours REACH_REPORT_MONTH for a manual run', async () => {
    const send = vi.fn(async () => true);
    const r = await runReachReportJob({ db: fakeDb(), send, now: new Date(Date.UTC(2027, 0, 1)), env: { ADMIN_EMAIL: 'admin@x.test', REACH_REPORT_MONTH: '2026-12' } });
    expect(r).toEqual({ month: '2026-12', to: ['admin@x.test'] });
  });

  it('fails when there is nobody to send to, or the email was not sent', async () => {
    await expect(runReachReportJob({ db: fakeDb(), send: vi.fn(async () => true), env: {} })).rejects.toThrow(/JOB_HEALTH_ALERT_TO/);
    await expect(runReachReportJob({ db: fakeDb(), send: vi.fn(async () => false), env: { ADMIN_EMAIL: 'a@x.test' } })).rejects.toThrow(/not sent/);
  });

  it('logs one ops.job_run_log row after the email is sent, for job-health (40-day window)', async () => {
    const db = fakeDb();
    await runReachReportJob({ db, send: vi.fn(async () => true), now: new Date(Date.UTC(2027, 0, 1, 14)), env: { ADMIN_EMAIL: 'a@x.test' } });
    const inserts = db.query.mock.calls.filter((c) => String((c as unknown[])[0]).includes('ops.job_run_log'));
    expect(inserts).toHaveLength(1);
    expect(String((inserts[0] as unknown[])[0])).toMatch(/INSERT INTO ops\.job_run_log \(job, ok, metrics\) VALUES \('reach-report', true, \$1::jsonb\)/);
    expect(JSON.parse(String(((inserts[0] as unknown[])[1] as unknown[])[0]))).toEqual({ month: '2026-12', recipients: 1, manual: false });
  });

  it('logs no row when the email was not sent', async () => {
    const recordRun = vi.fn(async () => {});
    await expect(runReachReportJob({ db: fakeDb(), send: vi.fn(async () => false), env: { ADMIN_EMAIL: 'a@x.test' }, recordRun })).rejects.toThrow(/not sent/);
    expect(recordRun).not.toHaveBeenCalled();
  });

  it('rejects a malformed REACH_REPORT_MONTH', async () => {
    await expect(runReachReportJob({ db: fakeDb(), send: vi.fn(async () => true), env: { ADMIN_EMAIL: 'a@x.test', REACH_REPORT_MONTH: 'December' } })).rejects.toThrow(/YYYY-MM/);
  });
});
