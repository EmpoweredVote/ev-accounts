import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

// The job module imports the pool and the mailer; neither may load real env here.
vi.mock('../db.js', () => ({ pool: { connect: () => { throw new Error('no database in unit tests'); } } }));
vi.mock('../emailService.js', () => ({ sendEmail: async () => { throw new Error('tests pass their own sender'); } }));

import { dump as yamlDump, load as yamlLoad } from 'js-yaml';
import { OURS_FULL } from './__fixtures__/ours.js';
import { PAGES } from './__fixtures__/sources.js';
import { LOCAL_QUIET } from './__fixtures__/localSources.js';
import { renderEmail, runLeadershipDriftCheck, runLeadershipDriftJob, type Fetcher, type RunRecord } from './index.js';
import type { PersonRecord } from './plan.js';

const fetcher: Fetcher = async (url) => (url in PAGES ? { status: 200, text: PAGES[url] } : { status: 404, text: 'not found' });
const runs: RunRecord[] = [];
const recordRun = async (r: RunRecord) => void runs.push(r);
const NOV = new Date('2026-11-30T13:30:00Z');

/** Senate Majority Whip passes from Barrasso to Shelley Moore Capito in congress-legislators AND senate.gov. */
type LegYaml = Array<{ id: { bioguide: string }; leadership_roles: Array<{ title: string; chamber: string; start: string; end?: string }> }>;
const WHIP_YAML = (() => {
  const doc = yamlLoad(PAGES['https://raw.githubusercontent.com/unitedstates/congress-legislators/main/legislators-current.yaml']) as LegYaml;
  const barrasso = doc.find((p) => p.id.bioguide === 'B001261')!.leadership_roles.find((r) => r.title === 'Senate Majority Whip' && !r.end)!;
  barrasso.end = '2026-11-20';
  doc.find((p) => p.id.bioguide === 'C001047')!.leadership_roles.push({ title: 'Senate Majority Whip', chamber: 'senate', start: '2026-11-20' });
  return yamlDump(doc);
})();
const WHIP_SENATE = PAGES['https://www.senate.gov/senators/leadership.htm'].replace(
  'photo/B/B001261.jpg" alt="Barrasso, John"', 'photo/C/C001047.jpg" alt="Capito, Shelley Moore"');
const whipChanged: Fetcher = async (url) => ({
  status: 200,
  text: url.includes('congress-legislators') ? WHIP_YAML : url === 'https://www.senate.gov/senators/leadership.htm' ? WHIP_SENATE : PAGES[url],
});
const capito: Map<string, PersonRecord> = new Map([
  ['bio:C001047', { by: 'bioguide', matches: [{ id: 'pol-C001047', fullName: 'Shelley Moore Capito', bioguide: 'C001047', seatedHouse: false, seatedSenate: true }] }],
]);

beforeEach(() => { process.env.JOB_HEALTH_ALERT_TO = 'a@example.test, b@example.test'; runs.length = 0; });
afterEach(() => { delete process.env.JOB_HEALTH_ALERT_TO; delete process.env.LEADERSHIP_DRIFT_APPLY; });

describe('runLeadershipDriftCheck', () => {
  it('the whip tamper applied to both sources', () => {
    expect(WHIP_SENATE).not.toBe(PAGES['https://www.senate.gov/senators/leadership.htm']);
    expect(WHIP_YAML).toMatch(/end: '?2026-11-20'?/);
  });

  it('is silent on a clean week: nothing written, nothing sent, every role logged', async () => {
    let sent = 0;
    let executed = 0;
    const lines: string[] = [];
    const r = await runLeadershipDriftCheck({ local: LOCAL_QUIET,
      fetcher, ourRows: OURS_FULL, today: NOV, log: (l) => lines.push(l), recordRun,
      send: async () => (sent++, true), execute: async () => (executed++, []),
    });
    expect(r.emailed).toBe(false);
    expect([sent, executed]).toEqual([0, 0]);
    expect(lines.filter((l) => /\] (AGREE|STALE|DIFFERS)\s+(house|senate) /.test(l))).toHaveLength(25);
    expect(lines.filter((l) => /source .*NO VERDICT/.test(l))).toEqual([]);
    expect(lines.filter((l) => /\] STALE House Republican Policy Committee Chair: congress-legislators is stale/.test(l))).toHaveLength(1);
    // The heartbeat row job-health reads: 27 of ours, and every source's count.
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ ok: true, metrics: { ours_rows: 27, ours_house: 10, ours_senate: 17, roles_compared: 25, findings: 0 } });
    expect(Object.keys(runs[0].metrics.sources as object)).toHaveLength(15);
  });

  it('the whip test scenario is really a change both sources agree on', async () => {
    const r = await runLeadershipDriftCheck({ local: LOCAL_QUIET,
      recordRun, fetcher: whipChanged, ourRows: OURS_FULL, today: NOV, log: () => undefined, resolve: async () => capito,
      execute: async (cs) => cs.flatMap((c) => c.inserts.map((i) => `ADDED ${i.title}: ${i.dbName}`)), send: async () => true,
    });
    expect(r.holds).toEqual([]);
    expect(r.written).toEqual(['ADDED Senate Majority Whip: Shelley Moore Capito']);
  });

  it('rule 6: a clean write is mailed, listing each row and both sources', async () => {
    const mails: Array<{ subject: string; html: string }> = [];
    let applied: boolean | null = null;
    await runLeadershipDriftCheck({ local: LOCAL_QUIET,
      recordRun, fetcher: whipChanged, ourRows: OURS_FULL, today: NOV, apply: true, log: () => undefined, resolve: async () => capito,
      execute: async (cs, apply) => {
        applied = apply;
        return cs.flatMap((c) => [...c.ends.map((e) => `ENDED ${c.title}: ${e.row.fullName}`), ...c.inserts.map((i) => `ADDED ${c.title}: ${i.dbName}`)]);
      },
      send: async (m) => (mails.push(m), true),
    });
    expect(applied).toBe(true);
    expect(mails).toHaveLength(1);
    expect(mails[0].subject).toBe('Congressional leadership: 2 rows written');
    expect(mails[0].html).toMatch(/Changes written/);
    expect(mails[0].html).toMatch(/ENDED Senate Majority Whip: John Barrasso/);
    expect(mails[0].html).toMatch(/ADDED Senate Majority Whip: Shelley Moore Capito/);
    expect(mails[0].html).toMatch(/congress-legislators: Shelley Moore Capito \(C001047\); senate\.gov: Shelley Moore Capito \(C001047\)/);
    expect(mails[0].html).not.toMatch(/congress-legislators was stale<\/strong>/);
    // The difference it just fixed is not mailed a second time as something to check.
    expect(mails[0].html).not.toMatch(/we hold a role the source does not list/);
  });

  it('is a dry run unless LEADERSHIP_DRIFT_APPLY=1, and says so', async () => {
    const mails: Array<{ subject: string; html: string }> = [];
    let applied: boolean | null = null;
    await runLeadershipDriftCheck({ local: LOCAL_QUIET,
      recordRun, fetcher: whipChanged, ourRows: OURS_FULL, today: NOV, log: () => undefined, resolve: async () => capito,
      execute: async (_cs, apply) => ((applied = apply), ['ADDED x']), send: async (m) => (mails.push(m), true),
    });
    expect(applied).toBe(false);
    expect(mails[0].subject).toMatch(/1 row in a dry run/);
    expect(mails[0].html).toMatch(/DRY RUN — nothing was written/);
  });

  it('a failed write (post-check) is mailed, then the run fails', async () => {
    const mails: Array<{ subject: string; html: string }> = [];
    await expect(
      runLeadershipDriftCheck({ local: LOCAL_QUIET,
        recordRun, fetcher: whipChanged, ourRows: OURS_FULL, today: NOV, apply: true, log: () => undefined, resolve: async () => capito,
        execute: async () => { throw new Error('post-check failed: Senate Majority Whip has 2 current holders'); },
        send: async (m) => (mails.push(m), true),
      }),
    ).rejects.toThrow(/write failed and was rolled back/);
    expect(mails[0].subject).toMatch(/^Congressional leadership: write failed/);
    expect(mails[0].html).toMatch(/rolled back; nothing changed.*2 current holders/s);
  });

  it('mails once on a difference it may not write, naming the role and the fix', async () => {
    const mails: Array<{ to: string | string[]; subject: string; html: string }> = [];
    const r = await runLeadershipDriftCheck({ local: LOCAL_QUIET,
      recordRun, fetcher, today: NOV, log: () => undefined, execute: async () => { throw new Error('must not write'); },
      // Our table is missing the Speaker; both sources agree on Johnson, but a missing row is an INSERT the
      // person check must clear first, and this test gives it no record of him.
      ourRows: OURS_FULL.filter((x) => x.title !== 'Speaker of the House'),
      resolve: async () => new Map(),
      send: async (m) => (mails.push(m), true),
    });
    expect(r.emailed).toBe(true);
    expect(r.written).toEqual([]);
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toEqual(['a@example.test', 'b@example.test']);
    expect(mails[0].html).toMatch(/Held for a person/);
    expect(mails[0].html).toMatch(/Speaker of the House: Mike Johnson \(J000299\): bioguide id resolves to 0 politicians/);
    expect(runs).toMatchObject([{ ok: true, metrics: { ours_rows: 26, held: 1 } }]);
    expect(mails[0].html).toMatch(/CA_0444/);
  });

  it('a page fetch that throws or returns 503: no verdict, nothing written, reported', async () => {
    const flaky: Fetcher = async (url) => {
      if (url === 'https://clerk.house.gov/') throw new Error('ECONNRESET');
      if (url === 'https://www.senate.gov/senators/leadership.htm') return { status: 503, text: 'Service Unavailable' };
      return fetcher(url);
    };
    const r = await runLeadershipDriftCheck({ local: LOCAL_QUIET,
      recordRun, fetcher: flaky, ourRows: OURS_FULL, today: NOV, log: () => undefined, send: async () => true,
      execute: async () => { throw new Error('must not write'); },
    });
    expect(r.findings.map((f) => f.text)).toEqual([
      expect.stringMatching(/^senate\.gov .*HTTP 503/),
      expect.stringMatching(/^clerk\.house\.gov .*fetch failed: ECONNRESET/),
      // Without senate.gov the Senate's majority is unknown, so the party sites cannot place "Republican Leader".
      expect.stringMatching(/^republicanleader\.senate\.gov .*not Senate Majority Leader \(chamber majority unknown\)/),
      expect.stringMatching(/^democrats\.senate\.gov .*not Senate Minority Leader, Senate Minority Whip \(chamber majority unknown\)/),
    ]);
    expect(r.stop).toMatch(/no verdict from senate\.gov/);
  });

  it('a blind office site is reported but does not stop the run', async () => {
    const r = await runLeadershipDriftCheck({ local: LOCAL_QUIET,
      recordRun, today: NOV, ourRows: OURS_FULL, log: () => undefined, send: async () => true,
      fetcher: async (url) => (url.includes('speaker.gov') ? { status: 200, text: '<title>Maintenance</title>' } : fetcher(url)),
      execute: async () => { throw new Error('must not write'); },
    });
    expect(r.stop).toBeUndefined();
    expect(r.findings.map((f) => f.text)).toEqual([expect.stringMatching(/^speaker\.gov .*gave no verdict: the page did not name its officer/)]);
  });

  it('THE HERN CASE end to end: our table says Hern, three official sources say Obernolte → written, and the mail says congress-legislators was stale', async () => {
    const mails: Array<{ subject: string; html: string }> = [];
    const ours = OURS_FULL.map((x) => (x.title === 'House Republican Policy Committee Chair' ? { ...x, bioguide: 'H001082', fullName: 'Kevin Hern' } : x));
    const r = await runLeadershipDriftCheck({ local: LOCAL_QUIET,
      recordRun, fetcher, ourRows: ours, today: NOV, apply: true, log: () => undefined,
      resolve: async () => new Map([['bio:O000019', { by: 'bioguide', matches: [{ id: 'pol-O000019', fullName: 'Jay Obernolte', bioguide: 'O000019', seatedHouse: true, seatedSenate: false }] }]]),
      execute: async (cs) => cs.flatMap((c) => [...c.ends.map((e) => `ENDED ${c.title}: ${e.row.fullName}`), ...c.inserts.map((i) => `ADDED ${c.title}: ${i.dbName} as "${i.publicTitle}"`)]),
      send: async (m) => (mails.push(m), true),
    });
    expect(r.holds).toEqual([]);
    expect(r.written).toEqual([
      'ENDED House Republican Policy Committee Chair: Kevin Hern',
      'ADDED House Republican Policy Committee Chair: Jay Obernolte as "Chair of their party\'s House policy committee"',
    ]);
    expect(mails[0].html).toMatch(/congress-legislators was stale<\/strong>/);
    expect(mails[0].html).toMatch(/House Republican Policy Committee Chair: congress-legislators was stale: it lists Kevin Hern \(H001082\); house\.gov, clerk\.house\.gov, republicanpolicy\.house\.gov agree on Jay Obernolte/);
  });

  it('throws when there is something to report and the mail is not sent', async () => {
    await expect(
      runLeadershipDriftCheck({ local: LOCAL_QUIET, recordRun, fetcher, ourRows: OURS_FULL.slice(1), today: NOV, log: () => undefined, resolve: async () => new Map(), send: async () => false }),
    ).rejects.toThrow(/alert email was not sent/);
  });

  it('refuses to compare against zero rows of ours', async () => {
    await expect(runLeadershipDriftCheck({ local: LOCAL_QUIET, recordRun, fetcher, ourRows: [], log: () => undefined })).rejects.toThrow(/read 0/);
  });
});

describe('runLeadershipDriftJob (the schedule gate)', () => {
  it('reads nothing on a day that is not a run day', async () => {
    const info = console.info;
    const lines: string[] = [];
    console.info = (l: string) => void lines.push(l);
    try {
      expect(await runLeadershipDriftJob(new Date('2026-12-02T13:30:00Z'))).toBeNull(); // a Wednesday in December
    } finally {
      console.info = info;
    }
    expect(lines.join('\n')).toMatch(/is not a run day/);
  });
});

describe('renderEmail', () => {
  it('escapes HTML in source text', () => {
    const html = renderEmail({ findings: [{ kind: 'unmapped-label', text: '<script>x</script>' }], written: [], apply: false, holds: [], changes: [] }, new Date(0));
    expect(html).toContain('&lt;script&gt;');
  });
});
