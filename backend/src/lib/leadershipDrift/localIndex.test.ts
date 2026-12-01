import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../db.js', () => ({ pool: { connect: () => { throw new Error('no database in unit tests'); } } }));
vi.mock('../emailService.js', () => ({ sendEmail: async () => { throw new Error('tests pass their own sender'); } }));

import { OURS_FULL } from './__fixtures__/ours.js';
import { PAGES } from './__fixtures__/sources.js';
import { LA_DEC1_URL, LA_NOV24_URL, LOCAL_PAGES, LOCAL_QUIET, localFetcher } from './__fixtures__/localSources.js';
import { runLeadershipDriftCheck, type Fetcher, type RunRecord } from './index.js';
import type { ResolvedLocalChange } from './localPlan.js';

const fetcher: Fetcher = async (url) => (url in PAGES ? { status: 200, text: PAGES[url] } : { status: 404, text: 'not found' });
const DEC14 = new Date('2026-12-14T13:30:00Z');
const runs: RunRecord[] = [];
const recordRun = async (r: RunRecord) => void runs.push(r);

/** The December rotation printed on a cover: Mitchell becomes Chair, Barger Chair Pro Tem. */
const rotate = (html: string) => {
  const out = html
    .replace('>Hilda L. Solis &nbsp;<', '>@@MITCHELL@@<')
    .replace('>Holly J. Mitchell &nbsp;<', '>Kathryn Barger &nbsp;<')
    .replace('>Kathryn Barger &nbsp;</span></div>\n\t\t\t\t\t<div class="stl_01" style="left:36.775em', '>Hilda L. Solis &nbsp;</span></div>\n\t\t\t\t\t<div class="stl_01" style="left:36.775em')
    .replace('>@@MITCHELL@@<', '>Holly J. Mitchell &nbsp;<');
  return out;
};
const ROTATED_BOTH: Record<string, string> = { ...LOCAL_PAGES, [LA_DEC1_URL]: rotate(LOCAL_PAGES[LA_DEC1_URL]), [LA_NOV24_URL]: rotate(LOCAL_PAGES[LA_NOV24_URL]) };
const ROTATED_NEWEST: Record<string, string> = { ...LOCAL_PAGES, [LA_DEC1_URL]: rotate(LOCAL_PAGES[LA_DEC1_URL]) };

beforeEach(() => { process.env.JOB_HEALTH_ALERT_TO = 'a@example.test'; runs.length = 0; });
afterEach(() => { delete process.env.JOB_HEALTH_ALERT_TO; });

const base = { fetcher, ourRows: OURS_FULL, today: DEC14, log: () => undefined, recordRun };

describe('the local half of a run', () => {
  it('the rotation tamper applied to both covers', () => {
    for (const u of [LA_DEC1_URL, LA_NOV24_URL]) {
      expect(ROTATED_BOTH[u]).not.toBe(LOCAL_PAGES[u]);
      expect(ROTATED_BOTH[u].match(/Holly J\. Mitchell|Kathryn Barger|Hilda L\. Solis/g)).toEqual(['Holly J. Mitchell', 'Kathryn Barger', 'Hilda L. Solis']);
    }
  });

  it('a quiet week is silent, and the run log records the readings Bloomington compares with next week', async () => {
    let sent = 0;
    const r = await runLeadershipDriftCheck({ ...base, local: LOCAL_QUIET, send: async () => (sent++, true) });
    expect([r.emailed, sent]).toEqual([false, 0]);
    expect(runs[0].metrics).toMatchObject({
      ours_rows: 27, local_rows: 5, local_written: 0, local_held: 0,
      local: {
        'la-county-bos': { Chair: 'Hilda L. Solis', 'Chair Pro Tem': 'Holly J. Mitchell' },
        'bloomington-council': { President: 'Isak Nti Asare', 'Vice President': 'Sydney Zulich', Parliamentarian: 'Courtney Daily' },
      },
    });
  });

  it('the LA rotation on two agendas is written and mailed; Congress is untouched', async () => {
    const mails: Array<{ subject: string; html: string }> = [];
    let given: ResolvedLocalChange[] = [];
    let federalExecuted = 0;
    await runLeadershipDriftCheck({
      ...base, apply: true, execute: async () => (federalExecuted++, []),
      send: async (m) => (mails.push({ subject: m.subject, html: m.html }), true),
      local: { ...LOCAL_QUIET, fetcher: localFetcher(ROTATED_BOTH), execute: async (c) => ((given = c), c.map((x) => `ADDED  ${x.title}: ${x.dbName}`)) },
    });
    expect(federalExecuted).toBe(0);
    expect(given.map((c) => [c.title, c.dbName, c.ends.map((e) => e.row.fullName), c.insert.startDate])).toEqual([
      ['Board of Supervisors Chair', 'Holly J. Mitchell', ['Hilda L. Solis'], '2026-11-18'],
      ['Board of Supervisors Chair Pro Tem', 'Kathryn Barger', ['Holly J. Mitchell'], '2026-11-18'],
    ]);
    expect(given[0].insert.source).toBe('bos.lacounty.gov agendas 2026-11-18, 2026-11-24 | leadership-drift-local 2026-12-14');
    expect(mails).toHaveLength(1);
    expect(mails[0].subject).toBe('Local board leadership: 2 rows written');
    expect(mails[0].html).toContain('Local boards');
    expect(runs[0]).toMatchObject({ ok: true, metrics: { local_written: 2 } });
  });

  it('the rotation on the newest agenda alone is held and mailed, not written', async () => {
    const mails: string[] = [];
    await runLeadershipDriftCheck({
      ...base, send: async (m) => (mails.push(m.subject + m.html), true),
      local: { ...LOCAL_QUIET, fetcher: localFetcher(ROTATED_NEWEST) },
    });
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatch(/^Local board leadership: 2 held/);
    expect(mails[0]).toMatch(/waiting for a second agenda to agree/);
  });

  it('a dead local source holds that body only, and the run still records', async () => {
    const mails: string[] = [];
    const r = await runLeadershipDriftCheck({
      ...base, send: async (m) => (mails.push(m.html), true),
      local: { ...LOCAL_QUIET, fetcher: localFetcher({ ...LOCAL_PAGES, [LA_DEC1_URL]: '<html>maintenance</html>' }) },
    });
    expect(r.emailed).toBe(true);
    expect(mails[0]).toMatch(/2026-12-01 agenda: not a Board of Supervisors agenda/);
    expect(mails[0]).not.toMatch(/Common Council (President|Vice President|Parliamentarian)/);
    expect(runs[0]).toMatchObject({ ok: true, metrics: { local_held: 2 } });
  });

  it('a failed local write is mailed, recorded as not ok, and fails the run', async () => {
    const mails: string[] = [];
    await expect(
      runLeadershipDriftCheck({
        ...base, apply: true, send: async (m) => (mails.push(m.subject + m.html), true),
        local: { ...LOCAL_QUIET, fetcher: localFetcher(ROTATED_BOTH), execute: async () => { throw new Error('local post-check failed: boom'); } },
      }),
    ).rejects.toThrow(/local write failed and was rolled back: local post-check failed: boom/);
    expect(mails[0]).toMatch(/^Local board leadership: write failed/);
    expect(runs[0]).toMatchObject({ ok: false, metrics: { local_write_failed: true } });
  });
});
