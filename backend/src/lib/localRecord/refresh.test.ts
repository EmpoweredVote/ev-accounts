import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkRollCall } from './checks.js';
import { normaliseItemNumber, resolveSponsorships } from './sponsorships.js';
import type { NameFile, TermSpan } from './names.js';
import { parseLegislationFeed } from './onboard/feed.js';
import { parseMinutes } from './onboard/minutes.js';
import { buildContext, documentSponsorFindings, feedNumberClashes, fallbackDocument, itemDatesFrom, fetchPacketBytes, governingDocuments, meetingsWantingPackets, packetSponsorFindings, parseCityConfigs, loadCouncilTerms, makeStorage, readFeeds, runLocalRecordJob, runLocalRecordRefresh, type CityConfig, type Connection, type RefreshDeps, withPages } from './refresh.js';
import { externalVoteId, sha256Hex } from './store.js';

const fx = (f: string) => new URL(`./onboard/__fixtures__/${f}`, import.meta.url);
const legislation: any[] = JSON.parse(readFileSync(fx('legislation-2026.json'), 'utf8'));
const meetings = JSON.parse(readFileSync(fx('meetings-2026.json'), 'utf8'));
const memoPdf = new Uint8Array(readFileSync(fx('minutes/2026-10-07.pdf')));
const memoText = readFileSync(fx('minutes/2026-10-07.txt'), 'utf8');

const DATE = '2026-10-07';
const billNumbers = parseLegislationFeed(legislation, 'https://bloomington.in.gov').map((i) => i.itemNumber);
const MEMO_URL = 'https://bloomington.in.gov/onboard/meetingFiles/17565/download';
const MINUTES_URL = 'https://bloomington.in.gov/onboard/meetingFiles/99001/download';
const NOW = new Date('2026-11-26T12:00:00Z');

// Fixture ids stand in for politician ids. Names are the ones printed in the 2026-10-07 fixture.
const roster = [
  ['p-asare', 'Isak Nti Asare', 'Asare'], ['p-flaherty', 'Matt Flaherty', 'Flaherty'],
  ['p-piedmont-smith', 'Isabel Piedmont-Smith', 'Piedmont-Smith'], ['p-rollo', 'Dave Rollo', 'Rollo'],
  ['p-rosenbarger', 'Kate Rosenbarger', 'Rosenbarger'], ['p-ruff', 'Andy Ruff', 'Ruff'],
  ['p-stosberg', 'Hopi Stosberg', 'Stosberg'], ['p-daily', 'Courtney Daily', 'Daily'],
  ['p-zulich', 'Sydney Zulich', 'Zulich'],
];
const namesFor = (skip?: string): NameFile => ({
  city: 'place:1805860',
  members: roster.filter(([id]) => id !== skip).map(([id, full, short]) => ({ politicianId: id, onboardId: null, variants: [full, short] })),
});
const terms: TermSpan[] = roster.map(([id]) => ({ politicianId: id, start: '2024-01-02', end: null }));

const city = (over: Partial<CityConfig> = {}): CityConfig => ({
  scope: 'place:1805860', slug: 'bloomington-in', reader: 'onboard', base: 'https://bloomington.in.gov', committeeId: 1,
  chamberSlug: 'bloomington-common-council', seatPositionName: 'City Legislature',
  trust: { file: 'TRUST.md', sha256: 'x', date: '2026-11-25' }, enabled: true, ...over,
});

/** Meetings feed holding only the 2026-10-07 meeting; optionally with a Minutes file added next to the Memorandum. */
function meetingsFeed(withMinutes: boolean) {
  const m = JSON.parse(JSON.stringify(meetings[DATE]['18:30:00'][0]));
  m.files = { Memorandum: m.files.Memorandum };
  if (withMinutes) {
    m.files.Minutes = [{ id: 99001, meeting_id: m.id, type: 'Minutes', url: MINUTES_URL, updated: '2026-11-20 10:00:00' }];
  }
  return { [DATE]: { '18:30:00': [m] } };
}

type Handler = [RegExp, (params: unknown[]) => any[]];

function stubDb(handlers: Handler[] = []) {
  const calls: { text: string; params: unknown[] }[] = [];
  const base: Handler[] = [
    [/SELECT count\(\*\)/, () => [{ n: 0 }]],
    [/SELECT DISTINCT to_char\(r\.meeting_date.*local_record_source_documents d/s, () => []],
    [/SELECT DISTINCT to_char\(meeting_date/, () => []],
    [/SELECT DISTINCT source_url/, () => []],
    [/FROM essentials\.legislative_roll_calls r\s+LEFT JOIN/, () => []],
    [/SELECT detail FROM essentials\.local_record_exceptions/, () => []],
    [/SELECT subject FROM essentials\.local_record_exceptions/, () => []],
    [/SELECT id(, external_id)? FROM essentials\.legislative_bills/, () => [{ id: 'bill1' }]],
    // Onboard bill numbers read once after writeFeed (record-bill step); none beyond the feed by default.
    [/SELECT number, external_id FROM essentials\.legislative_bills/, () => []],
    // Sponsors already stored for an item or amendment.
    [/SELECT politician_id, role, amendment_label FROM essentials\.legislative_sponsorships/, () => []],
    // Open sponsor exceptions (read before and after the sponsorship write).
    [/SELECT cause, subject, detail FROM essentials\.local_record_exceptions/, () => []],
    [/SELECT id, superseded_by FROM essentials\.local_record_source_documents/, () => []],
    [/INSERT INTO essentials\.local_record_source_documents/, () => [{ id: 'doc-new' }]],
    // Item numbers of the city's bills (earlier runs wrote one per feed item).
    [/SELECT DISTINCT number FROM essentials\.legislative_bills/, () => billNumbers.map((number) => ({ number }))],
    // Confirmed roll calls still pointing at a Memorandum after the Minutes were read (D14).
    [/d\.kind = 'memorandum'/, () => []],
    // Bills with a pending Final passage and a confirmed Final passage on another date.
    [/p\.state = 'pending_minutes'/, () => []],
    // Meetings that still have an amendment, condition or bill with no sponsor (packets are read only for these).
    [/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => []],
    // Packets already saved, with when each was fetched.
    [/max\(fetched_at\)/, () => []],
  ];
  const all = [...handlers, ...base];
  const db = {
    calls,
    async query(text: string, params: unknown[] = []) {
      calls.push({ text, params });
      const h = all.find(([re]) => re.test(text));
      const rows = h ? h[1](params) : [{ id: 'row1' }];
      return { rows, rowCount: rows.length };
    },
    release() {},
  };
  return db as typeof db & Connection;
}

const stubStorage = () => {
  const uploads: string[] = [];
  return { uploads, async upload(p: string) { uploads.push(p); }, async download() { return memoPdf; } };
};

function deps(db: ReturnType<typeof stubDb>, over: Partial<RefreshDeps> & { feed?: any[]; meetings?: unknown; bytes?: Uint8Array } = {}) {
  const urls: string[] = [];
  const d: RefreshDeps = {
    connect: async () => db,
    storage: stubStorage(),
    fetchJson: async (url) => {
      urls.push(url);
      if (/year=2025/.test(url)) return [];
      return /legislation/.test(url) ? (over.feed ?? legislation) : (over.meetings ?? meetingsFeed(false));
    },
    fetchBytes: async () => over.bytes ?? memoPdf,
    pdfText: async () => memoText,
    loadCities: () => [city()],
    loadNames: () => namesFor(),
    loadTerms: async () => terms,
    ...over,
  };
  return Object.assign(d, { urls });
}

const sql = (db: ReturnType<typeof stubDb>, re: RegExp) => db.calls.filter((c) => re.test(c.text));
const verbs = (db: ReturnType<typeof stubDb>) => db.calls.map((c) => c.text.trim()).filter((t) => /^(BEGIN|COMMIT|ROLLBACK)$/.test(t));

/** What the checks resolve for one roll call of the fixture: the shape a stored (Memorandum) row would have. */
function resolved(item: string, question = 'Final passage') {
  const feed = parseLegislationFeed(legislation, 'https://bloomington.in.gov');
  const parse = parseMinutes(memoText, DATE);
  const rc = parse.rollCalls.find((r) => r.itemNumber === item && r.question === question)!;
  const res = checkRollCall(rc, parse, {
    names: namesFor(), terms, seatedCount: 9, feed: new Map(feed.map((i) => [normaliseItemNumber(i.itemNumber), i])),
    knownItems: new Set(feed.map((i) => normaliseItemNumber(i.itemNumber))),
  });
  if (!res.ok) throw new Error(`fixture roll call did not pass: ${res.detail}`);
  return { rc, res, xid: externalVoteId('place:1805860', DATE, item, question) };
}

const storedRow = (item: string, over: Record<string, unknown> = {}, votes?: { politicianId: string; position: string }[]) => {
  const { rc, res, xid } = resolved(item);
  return {
    external_vote_id: xid, bill_id: 'bill1', state: 'confirmed', outcome: rc.outcome, yes_count: rc.tally.yes,
    no_count: rc.tally.no, abstain_count: rc.tally.abstain, confirmed_from: 'doc-memo',
    votes: votes ?? res.votes.map((v) => ({ politicianId: v.politicianId, position: v.position })), ...over,
  };
};

describe('runLocalRecordRefresh', () => {
  it('happy path: writes the feed and confirms roll calls from the Memorandum', async () => {
    const db = stubDb();
    const d = deps(db);
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, d);
    expect(d.urls).toContain('https://bloomington.in.gov/onboard/committees/1/legislation?year=2026;format=json');
    expect(d.urls).toContain('https://bloomington.in.gov/onboard/committees/1/legislation?year=2025;format=json');
    expect(sql(db, /INTO essentials\.legislative_bills/).length).toBe(legislation.length);
    expect(sql(db, /INTO essentials\.legislative_roll_calls/).length).toBeGreaterThan(legislation.length);
    expect(sql(db, /INTO essentials\.legislative_votes/).length).toBeGreaterThan(0);
    expect(summary.cities).toHaveLength(1);
    expect(summary.cities[0].rollCallsConfirmed).toBeGreaterThan(0);
    expect(summary.cities[0].votesWritten).toBeGreaterThan(0);
    expect(summary.cities[0].exceptions.control_failed).toBe(0);
    expect(verbs(db)).toEqual(['BEGIN', 'COMMIT']);
    expect(sql(db, /INTO essentials\.local_record_source_documents/).some((c) => c.params.includes('memorandum'))).toBe(true);
  });

  it('skips a disabled city', async () => {
    const db = stubDb();
    let connected = 0;
    const d = deps(db, { loadCities: () => [city({ enabled: false })], connect: async () => { connected++; return db; } });
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, d);
    expect(summary.cities).toEqual([]);
    expect(connected).toBe(0);
    expect(d.urls).toEqual([]);
  });

  it('a dry run rolls the city back and never commits', async () => {
    const db = stubDb();
    await runLocalRecordRefresh({ dryRun: true, now: NOW }, deps(db));
    expect(verbs(db)).toEqual(['BEGIN', 'ROLLBACK']);
  });

  it('replaced minutes raise file_changed and write nothing', async () => {
    const db = stubDb([
      [/SELECT DISTINCT source_url/, () => [{ source_url: MEMO_URL }]],
      [/SELECT DISTINCT to_char\(meeting_date/, () => [{ d: DATE, state: 'confirmed' }]],
    ]);
    const d = deps(db, { bytes: new Uint8Array([1, 2, 3]) });
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, d);
    expect(summary.cities[0].exceptions.file_changed).toBe(1);
    expect(summary.cities[0].rollCallsConfirmed).toBe(0);
    expect(sql(db, /INTO essentials\.legislative_votes/)).toHaveLength(0);
    const exc = sql(db, /INTO essentials\.local_record_exceptions/);
    expect(exc[0].params[2]).toBe('file_changed');
  });

  it('an unchanged known file is fetched again but not read again when nothing waits', async () => {
    const db = stubDb([
      [/SELECT DISTINCT source_url/, () => [{ source_url: MEMO_URL }]],
      [/SELECT DISTINCT to_char\(meeting_date/, () => [{ d: DATE, state: 'confirmed' }]],
      [/SELECT id, superseded_by FROM essentials\.local_record_source_documents/, () => [{ id: 'doc-memo', superseded_by: null }]],
    ]);
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db));
    expect(summary.cities[0].rollCallsConfirmed).toBe(0);
    expect(Object.values(summary.cities[0].exceptions).every((n) => n === 0)).toBe(true);
  });

  it('feed final missing from posted minutes raises feed_missing_final', async () => {
    // A real item whose Final was on another date: move its Final onto the meeting date.
    const moved = JSON.parse(JSON.stringify(legislation));
    const held = new Set(parseMinutes(memoText, DATE).rollCalls.map((r) => r.itemNumber));
    const target = parseLegislationFeed(moved, 'x').find((i) => i.final && i.final.date !== DATE && !held.has(i.itemNumber))!;
    moved.find((i: any) => i.id === target.feedId).actions.find((a: any) => a.name === 'Final').date = DATE;

    const db = stubDb();
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { feed: moved }));
    expect(summary.cities[0].exceptions.feed_missing_final).toBe(1);
    const exc = sql(db, /INTO essentials\.local_record_exceptions/).find((c) => c.params[2] === 'feed_missing_final')!;
    expect(exc.params[3]).toBe(`${DATE} ${target.itemNumber}`);
  });

  it('control mismatch rolls the city back, records control_failed after the rollback, and goes on to other cities', async () => {
    const { xid } = resolved('Ord 2026-28');
    const wrong = storedRow('Ord 2026-28', {}, [{ politicianId: 'p-asare', position: 'nay' }]);
    const db = stubDb([
      [/SELECT DISTINCT to_char\(r\.meeting_date.*local_record_source_documents d/s, () => [{ meeting_date: DATE, doc_id: 'doc-memo', storage_path: 'p.pdf' }]],
      [/FROM essentials\.legislative_roll_calls r\s+LEFT JOIN/, () => [wrong]],
    ]);
    const second = city({ scope: 'place:2', slug: 'second-city' });
    let n = 0;
    const calm = stubDb();
    const d = deps(db, { loadCities: () => [city(), second], connect: async () => (n++ === 0 ? db : calm) });
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, d);
    expect(xid).toContain('ord-2026-28');
    expect(summary.cities[0].exceptions.control_failed).toBe(1);
    expect(sql(db, /INTO essentials\.legislative_bills/)).toHaveLength(0); // nothing written before the check
    expect(verbs(db)).toEqual(['BEGIN', 'ROLLBACK', 'BEGIN', 'COMMIT']);
    const order = db.calls.map((c) => c.text.trim());
    const exc = db.calls.findIndex((c) => /INTO essentials\.local_record_exceptions/.test(c.text));
    expect(exc).toBeGreaterThan(order.indexOf('ROLLBACK'));
    expect(db.calls[exc].params[2]).toBe('control_failed');
    expect(summary.cities).toHaveLength(2);
    expect(verbs(calm)).toEqual(['BEGIN', 'COMMIT']);
  });
});

describe('Minutes recheck of a Memorandum-confirmed meeting (D14)', () => {
  const recheckHandlers = (stored: any[]): Handler[] => [
    // The Memorandum is saved and confirmed; the Minutes file is new.
    [/SELECT DISTINCT source_url/, () => [{ source_url: MEMO_URL }]],
    [/SELECT DISTINCT to_char\(meeting_date/, () => [{ d: DATE, state: 'confirmed' }]],
    [/FROM essentials\.legislative_roll_calls r\s+LEFT JOIN/, () => stored],
    [/INSERT INTO essentials\.local_record_source_documents/, () => [{ id: 'doc-minutes' }]],
  ];
  const run = (db: ReturnType<typeof stubDb>, over: Partial<RefreshDeps> = {}) =>
    runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { meetings: meetingsFeed(true), ...over }));
  const exceptions = (db: ReturnType<typeof stubDb>, cause: string) =>
    sql(db, /INTO essentials\.local_record_exceptions/).filter((c) => c.params[2] === cause);
  const repointed = (db: ReturnType<typeof stubDb>, xid: string) =>
    sql(db, /INTO essentials\.legislative_roll_calls/).find((c) => c.params[2] === xid && c.params.includes('doc-minutes'));

  it('matching Minutes re-point the rows to the Minutes document and record nothing', async () => {
    const db = stubDb(recheckHandlers([storedRow('Ord 2026-28')]));
    const summary = await run(db);
    expect(repointed(db, resolved('Ord 2026-28').xid)).toBeTruthy();
    expect(exceptions(db, 'minutes_disagree')).toHaveLength(0);
    expect(summary.cities[0].exceptions.minutes_disagree).toBe(0);
  });

  it('Minutes that differ are written (they govern) and minutes_disagree records the differences', async () => {
    const db = stubDb(recheckHandlers([storedRow('Ord 2026-28', {}, [{ politicianId: 'p-asare', position: 'nay' }])]));
    const summary = await run(db);
    expect(repointed(db, resolved('Ord 2026-28').xid)).toBeTruthy();
    const exc = exceptions(db, 'minutes_disagree');
    expect(exc).toHaveLength(1);
    expect(exc[0].params[3]).toBe(`${DATE} Ord 2026-28 Final passage`);
    expect(String(exc[0].params[4])).toContain('p-asare: nay -> yea');
    expect(summary.cities[0].exceptions.minutes_disagree).toBe(1);
    await expect(runLocalRecordJob(deps(stubDb(recheckHandlers([storedRow('Ord 2026-28', {}, [])])), { meetings: meetingsFeed(true) })))
      .rejects.toThrow(/minutes_disagree/);
  });

  it('a Minutes roll call that fails a check keeps the stored version and records the check cause', async () => {
    const db = stubDb(recheckHandlers([storedRow('Ord 2026-28')]));
    const summary = await run(db, { loadNames: () => namesFor('p-asare') });
    expect(repointed(db, resolved('Ord 2026-28').xid)).toBeUndefined();
    expect(exceptions(db, 'unknown_name').length).toBeGreaterThan(0);
    expect(exceptions(db, 'minutes_disagree')).toHaveLength(0);
    expect(summary.cities[0].exceptions.unknown_name).toBeGreaterThan(0);
  });
});

describe('runLocalRecordJob', () => {
  it('does not fail on an exception already logged with the same detail', async () => {
    const moved = JSON.parse(JSON.stringify(legislation));
    const held = new Set(parseMinutes(memoText, DATE).rollCalls.map((r) => r.itemNumber));
    const target = parseLegislationFeed(moved, 'x').find((i) => i.final && i.final.date !== DATE && !held.has(i.itemNumber))!;
    moved.find((i: any) => i.id === target.feedId).actions.find((a: any) => a.name === 'Final').date = DATE;
    const detail = { detail: `the feed has a Final on ${DATE}; the vote document has no roll call for it` };
    const db = stubDb([[/SELECT detail FROM essentials\.local_record_exceptions/, () => [{ detail }]]]);
    const summary = await runLocalRecordJob(deps(db, { feed: moved }));
    expect(summary.cities[0].exceptions.feed_missing_final).toBe(0);
  });

  it('fails when a new exception was recorded', async () => {
    const db = stubDb([[/SELECT DISTINCT source_url/, () => [{ source_url: MEMO_URL }]],
      [/SELECT DISTINCT to_char\(meeting_date/, () => [{ d: DATE, state: 'confirmed' }]]]);
    await expect(runLocalRecordJob(deps(db, { bytes: new Uint8Array([9]) }))).rejects.toThrow(/file_changed/);
  });
});

describe('makeStorage (production adapter)', () => {
  it('uploads with upsert: true so a repeated upload of the same bytes does not fail', async () => {
    const seen: any[] = [];
    const client = { storage: { from: (b: string) => ({ upload: async (...a: any[]) => { seen.push([b, ...a]); return { error: null }; } }) } };
    await makeStorage(client).upload('place-1/minutes/abc.pdf', new Uint8Array([1]), 'application/pdf');
    expect(seen[0][0]).toBe('local-record-sources');
    expect(seen[0][1]).toBe('place-1/minutes/abc.pdf');
    expect(seen[0][3]).toEqual({ contentType: 'application/pdf', upsert: true });
  });

  it('throws when the upload reports an error', async () => {
    const client = { storage: { from: () => ({ upload: async () => ({ error: { message: 'nope' } }) }) } };
    await expect(makeStorage(client).upload('p', new Uint8Array(), 'application/pdf')).rejects.toThrow(/nope/);
  });
});

describe('parseCityConfigs', () => {
  it('returns entries that carry seatPositionName', () => {
    expect(parseCityConfigs([city()])).toEqual([city()]);
  });
  it('throws a clear error when a city lacks seatPositionName', () => {
    const { seatPositionName: _s, ...bad } = city();
    expect(() => parseCityConfigs([bad])).toThrow(/bloomington-in.*seatPositionName/);
  });
});

describe('loadCouncilTerms', () => {
  it('selects council offices by chamber slug, with the configured slug as a parameter', async () => {
    const db = stubDb([[/office_terms/, () => [{ politician_id: 'p1', start: '2024-01-02', end: null }]]]);
    const out = await loadCouncilTerms(db, city());
    const q = db.calls[0];
    expect(q.text).toMatch(/JOIN essentials\.chambers ch ON ch\.id = o\.chamber_id/);
    expect(q.text).toMatch(/ch\.slug = \$1/);
    expect(q.text).not.toMatch(/geo_id/);
    expect(q.params).toEqual(['bloomington-common-council', 'City Legislature']);
    expect(out).toEqual([{ politicianId: 'p1', start: '2024-01-02', end: null }]);
  });
  it('keeps the City Clerk out: only offices with the council position name are seats', async () => {
    const db = stubDb([[/office_terms/, () => []]]);
    await loadCouncilTerms(db, city());
    expect(db.calls[0].text).toMatch(/o\.normalized_position_name = \$2/);
  });
  it('never loads a vacancy span: only terms with a holder', async () => {
    const db = stubDb([[/office_terms/, () => []]]);
    await loadCouncilTerms(db, city());
    expect(db.calls[0].text).toMatch(/ot\.politician_id IS NOT NULL/);
  });
});

describe('fix round 1', () => {
  const known = (): Handler[] => [
    [/SELECT DISTINCT source_url/, () => [{ source_url: MEMO_URL }]],
    [/SELECT DISTINCT to_char\(meeting_date/, () => [{ d: DATE, state: 'pending_minutes' }]],
    [/SELECT id, superseded_by FROM essentials\.local_record_source_documents/, () => [{ id: 'doc-memo', superseded_by: null }]],
  ];

  it('a meeting with an open file_changed exception stays blocked on later runs: nothing fetched or written', async () => {
    const db = stubDb([
      [/SELECT subject FROM essentials\.local_record_exceptions/, () => [{ subject: `${DATE} ${MEMO_URL}` }]],
      ...known(),
    ]);
    let fetched = 0;
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { fetchBytes: async () => { fetched++; return memoPdf; } }));
    expect(fetched).toBe(0);
    expect(summary.cities[0].rollCallsConfirmed).toBe(0);
    expect(sql(db, /INTO essentials\.legislative_votes/)).toHaveLength(0);
    expect(sql(db, /INTO essentials\.local_record_exceptions/)).toHaveLength(0);
  });

  const controlRows = (): Handler[] => [
    [/SELECT DISTINCT to_char\(r\.meeting_date.*local_record_source_documents d/s, () => [{ meeting_date: DATE, doc_id: 'doc-memo', storage_path: 'p.pdf' }]],
    [/FROM essentials\.legislative_roll_calls r\s+LEFT JOIN/, () => [storedRow('Ord 2026-28')]],
  ];
  const controlFailure = async (over: Partial<RefreshDeps>, expectIn: string) => {
    const db = stubDb(controlRows());
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, over));
    expect(summary.cities[0].exceptions.control_failed).toBe(1);
    expect(verbs(db)).toEqual(['BEGIN', 'ROLLBACK', 'BEGIN', 'COMMIT']);
    const exc = sql(db, /INTO essentials\.local_record_exceptions/)[0];
    expect(exc.params[2]).toBe('control_failed');
    expect(String(exc.params[4])).toContain(expectIn);
    expect(sql(db, /INTO essentials\.legislative_bills/)).toHaveLength(0);
  };
  it('a failed download of the saved copy is a control_failed, not a city error', async () => {
    const storage = { ...stubStorage(), async download(): Promise<Uint8Array> { throw new Error('bucket unreachable'); } };
    await controlFailure({ storage }, 'bucket unreachable');
  });
  it('a parser error in the control is a control_failed, not a city error', async () => {
    await controlFailure({ pdfText: async () => { throw new Error('parser exploded'); } }, 'parser exploded');
  });

  it('a failed connection fails that city alone; the others still run', async () => {
    const calm = stubDb();
    let n = 0;
    const d = deps(calm, {
      loadCities: () => [city(), city({ scope: 'place:2', slug: 'second-city' })],
      connect: async () => { if (n++ === 0) throw new Error('pool down'); return calm; },
    });
    await expect(runLocalRecordRefresh({ dryRun: false, now: NOW }, d)).rejects.toThrow(/place:1805860: pool down/);
    expect(verbs(calm)).toEqual(['BEGIN', 'COMMIT']);
  });

  it('a dry run saves nothing to storage; a real run does', async () => {
    const run = async (dryRun: boolean) => {
      const storage = stubStorage();
      await runLocalRecordRefresh({ dryRun, now: NOW }, deps(stubDb(), { storage }));
      return storage.uploads.length;
    };
    expect(await run(true)).toBe(0);
    expect(await run(false)).toBeGreaterThan(0);
  });
});

describe('final review fixes', () => {
  const exceptions = (db: ReturnType<typeof stubDb>, cause: string) =>
    sql(db, /INTO essentials\.local_record_exceptions/).filter((c) => c.params[2] === cause);

  it('F1: the control knows an item from the city\'s bills even when it is outside the two feed years', async () => {
    // The control meeting is confirmed; the feed (this year and last) no longer lists its items.
    const db = stubDb([
      [/SELECT DISTINCT to_char\(r\.meeting_date.*local_record_source_documents d/s, () => [{ meeting_date: DATE, doc_id: 'doc-memo', storage_path: 'p.pdf' }]],
      [/FROM essentials\.legislative_roll_calls r\s+LEFT JOIN/, () => [storedRow('Ord 2026-28')]],
    ]);
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { feed: [], meetings: {} }));
    expect(summary.cities[0].exceptions.control_failed).toBe(0);
    expect(verbs(db)).toEqual(['BEGIN', 'COMMIT']);
    const q = sql(db, /SELECT DISTINCT number FROM essentials\.legislative_bills/);
    expect(q).toHaveLength(1);
    expect(q[0].params).toEqual(['place:1805860']);
  });

  it('F1: an item the city has no bill for still fails the control', async () => {
    const db = stubDb([
      [/SELECT DISTINCT to_char\(r\.meeting_date.*local_record_source_documents d/s, () => [{ meeting_date: DATE, doc_id: 'doc-memo', storage_path: 'p.pdf' }]],
      [/FROM essentials\.legislative_roll_calls r\s+LEFT JOIN/, () => [storedRow('Ord 2026-28')]],
      [/SELECT DISTINCT number FROM essentials\.legislative_bills/, () => []],
    ]);
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db));
    expect(summary.cities[0].exceptions.control_failed).toBe(1);
    expect(String(sql(db, /INTO essentials\.local_record_exceptions/)[0].params[4])).toContain('unknown_item');
  });

  // The Minutes are the saved fixture text with the Ord 2026-28 roll call taken out.
  const ORD28 = 'Daily moved and Zulich seconded to adopt Ordinance 2026-28. The motion to adopt\nOrdinance 2026-28 as amended received a roll call vote of Ayes: 7, Nays: 0, Abstain: 0.\n';
  const withoutOrd28 = memoText.replace(ORD28, '');
  const stillOnMemo = () => {
    const { xid } = resolved('Ord 2026-28');
    return [{ external_vote_id: xid, item_number: 'Ord 2026-28', question: 'Final passage', confirmed_from: 'doc-memo' }];
  };
  const minutesHandlers = (left: any[]): Handler[] => [
    [/SELECT DISTINCT source_url/, () => [{ source_url: MEMO_URL }]],
    [/SELECT DISTINCT to_char\(meeting_date/, () => [{ d: DATE, state: 'confirmed' }]],
    [/FROM essentials\.legislative_roll_calls r\s+LEFT JOIN/, () => [storedRow('Ord 2026-28')]],
    [/INSERT INTO essentials\.local_record_source_documents/, () => [{ id: 'doc-minutes' }]],
    [/d\.kind = 'memorandum'/, () => left],
  ];

  it('F2a: a Memorandum-confirmed roll call the Minutes do not contain raises minutes_disagree', async () => {
    expect(withoutOrd28).not.toBe(memoText);
    const db = stubDb(minutesHandlers(stillOnMemo()));
    const summary = await runLocalRecordRefresh(
      { dryRun: false, now: NOW }, deps(db, { meetings: meetingsFeed(true), pdfText: async () => withoutOrd28 }),
    );
    const exc = exceptions(db, 'minutes_disagree');
    expect(exc).toHaveLength(1);
    expect(exc[0].params[3]).toBe(`${DATE} Ord 2026-28 Final passage`);
    expect(String(exc[0].params[4])).toContain('missing from the Minutes');
    expect(summary.cities[0].exceptions.minutes_disagree).toBe(1);
    const q = sql(db, /d\.kind = 'memorandum'/)[0];
    expect(q.params).toEqual(['place:1805860', DATE]);
  });

  it('F2a: a roll call the Minutes contain is not reported missing (even when its check failed)', async () => {
    const db = stubDb(minutesHandlers(stillOnMemo()));
    await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { meetings: meetingsFeed(true) }));
    expect(exceptions(db, 'minutes_disagree')).toHaveLength(0);
  });

  it('F2a: a date still governed by a Memorandum is not checked for missing roll calls', async () => {
    const db = stubDb([
      [/d\.kind = 'memorandum'/, () => stillOnMemo()],
    ]);
    await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { pdfText: async () => withoutOrd28 }));
    expect(exceptions(db, 'minutes_disagree')).toHaveLength(0);
  });

  it('F3: a pending Final passage beside a confirmed Final passage on another date raises feed_missing_final', async () => {
    const db = stubDb([
      [/p\.state = 'pending_minutes'/, () => [{ number: 'Ord 2026-28', pending_date: '2026-10-21', confirmed_date: DATE }]],
    ]);
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db));
    const exc = exceptions(db, 'feed_missing_final');
    expect(exc).toHaveLength(1);
    expect(exc[0].params[3]).toBe('Ord 2026-28 Final passage 2026-10-21');
    expect(String(exc[0].params[4])).toContain('2026-10-21');
    expect(String(exc[0].params[4])).toContain(DATE);
    expect(summary.cities[0].exceptions.feed_missing_final).toBe(1);
    const q = sql(db, /p\.state = 'pending_minutes'/)[0];
    expect(q.text).toMatch(/c\.state = 'confirmed'/);
    expect(q.text).toMatch(/c\.meeting_date <> p\.meeting_date/);
    expect(q.text).toMatch(/question = 'Final passage'/);
    expect(q.params).toEqual(['place:1805860']);
  });
});

describe('R8: which document governs a meeting', () => {
  const doc = (meetingId: number, meetingDate: string, fileId: number, kind: 'minutes' | 'memorandum', fileName: string, meetingTitle: string) => ({
    meetingId, meetingDate, fileId, kind, fileName, meetingTitle,
    url: `https://bloomington.in.gov/onboard/meetingFiles/${fileId}/download`, updated: 'u',
  });

  it('a "Regular Session and Special Session" meeting is governed per session (2021-05-05, meeting 4704)', () => {
    const t = 'Common Council Regular Session and Special Session';
    const got = governingDocuments([
      doc(4704, '2021-05-05', 8769, 'memorandum', '2021.05.05.RS.Web_Memo.pdf', t),
      doc(4704, '2021-05-05', 8770, 'minutes', '2021.05.05.SS.min.signed.pdf', t),
    ]);
    expect(got.map((d) => d.fileId).sort()).toEqual([8769, 8770]);
  });

  it('a one-session meeting with mislabelled files is still one document (2022-12-14, meeting 5707)', () => {
    const t = 'Common Council Special Session';
    const got = governingDocuments([
      doc(5707, '2022-12-14', 11195, 'memorandum', '2022.12.14.SS_memo.pdf', t),
      doc(5707, '2022-12-14', 13776, 'minutes', '2022.12.14.RS.mins.pv.signed.pdf', t),
    ]);
    expect(got.map((d) => d.fileId)).toEqual([13776]);
  });

  it('a Committee of the Whole memo never governs over the session memo (2026-09-23, meeting 11967)', () => {
    const t = 'Common Council Special Session - Introduction of 2027 Budget Legislation';
    const got = governingDocuments([
      doc(11967, '2026-09-23', 17521, 'memorandum', '2026.09.23.SS.Memo.pdf', t),
      doc(11967, '2026-09-23', 17522, 'memorandum', '2026.09.23.COW.Memo.pdf', t),
    ]);
    expect(got.map((d) => d.fileId)).toEqual([17521]);
  });

  it('the fallback for minutes that print another date is the meeting\'s memorandum (2025-03-05: 15758 -> 14709)', () => {
    const t = 'Common Council Regular Session';
    const all = [
      doc(7095, '2025-03-05', 15758, 'minutes', '2025.05.07.RS.mins.pv.revised.signed.pdf', t),
      doc(7095, '2025-03-05', 14709, 'memorandum', '2025.03.05.RS_memo.pdf', t),
    ];
    expect(fallbackDocument(all[0], all)?.fileId).toBe(14709);
    expect(fallbackDocument(all[1], all)).toBeNull();
  });
});

describe('R8: a document that prints another meeting date is not read for this meeting', () => {
  it('raises an exception, confirms nothing from it, and reads the meeting\'s memorandum instead', async () => {
    const db = stubDb([
      [/INSERT INTO essentials\.local_record_source_documents/, (p) => [{ id: p[2] === MINUTES_URL ? 'doc-minutes' : 'doc-memo' }]],
    ]);
    const m = JSON.parse(JSON.stringify(meetings[DATE]['18:30:00'][0]));
    m.files = {
      Memorandum: m.files.Memorandum,
      Minutes: [{ id: 99001, meeting_id: m.id, type: 'Minutes', url: MINUTES_URL, updated: '2026-11-20 10:00:00', filename: 'x.pdf' }],
    };
    const wrongMinutes = new Uint8Array([1, 2, 3]);
    const d = deps(db, {
      meetings: { [DATE]: { '18:30:00': [m] } },
      fetchBytes: async (url: string) => (url === MINUTES_URL ? wrongMinutes : memoPdf),
      pdfText: async (b: Uint8Array) => (b === wrongMinutes ? memoText.replace('Wednesday, October 07, 2026', 'Wednesday, May 07, 2025') : memoText),
    });
    await runLocalRecordRefresh({ dryRun: false, now: NOW }, d);
    const ex = sql(db, /INSERT INTO essentials\.local_record_exceptions/).map((c) => c.params);
    expect(ex.some((p) => p[2] === 'unparsed_roll_call' && String(p[3]).startsWith(`${DATE} document 99001`))).toBe(true);
    const confirmed = sql(db, /'confirmed', \$12/).map((c) => c.params[11]);
    expect(confirmed.length).toBeGreaterThan(0);
    expect(new Set(confirmed)).toEqual(new Set(['doc-memo']));
  });
});

describe('council sponsorships', () => {
  const MOTION = 'Piedmont-Smith moved and it was seconded to adopt Amendment 77 to Ordinance 2026-28.';
  const withSynopsis = (sentence: string, motion = MOTION) =>
    `${memoText}\n\n${motion}\n\nAmendment 77 Synopsis: ${sentence}\n`;
  const memoWith = (text: string) => ({ pdfText: async () => text });
  const sponsorInserts = (db: ReturnType<typeof stubDb>) => sql(db, /INTO essentials\.legislative_sponsorships/);
  const exceptions = (db: ReturnType<typeof stubDb>) => sql(db, /INSERT INTO essentials\.local_record_exceptions/).map((c) => c.params);
  const GOOD = 'This amendment is sponsored by Cm. Piedmont-Smith. It moves a date.';

  it('saves each feed year as a legislation_feed document', async () => {
    const db = stubDb();
    await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db));
    const feedRows = sql(db, /INTO essentials\.local_record_source_documents/).filter((c) => c.params.includes('legislation_feed'));
    expect(feedRows.map((c) => c.params[2]).sort()).toEqual([
      'https://bloomington.in.gov/onboard/committees/1/legislation?year=2025;format=json',
      'https://bloomington.in.gov/onboard/committees/1/legislation?year=2026;format=json',
    ]);
  });

  it('writes sponsorships found in a new memorandum, proved from the saved document', async () => {
    const db = stubDb();
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, memoWith(withSynopsis(GOOD))));
    const row = sponsorInserts(db).find((c) => c.params.includes('Amendment 77'));
    expect(row).toBeDefined();
    expect(row!.params).toEqual(expect.arrayContaining(['p-piedmont-smith', 'sponsor', 'memorandum', 'doc-new']));
    expect(summary.cities[0].sponsorshipsWritten).toBeGreaterThan(0);
    expect(summary.cities[0].exceptions.sponsor_unresolved).toBe(0);
  });

  it('exits non-zero when a new sponsor exception opens', async () => {
    const db = stubDb();
    await expect(
      runLocalRecordJob(deps(db, memoWith(withSynopsis('This amendment is sponsored by Cm. Nobodyknown. It moves a date.')))),
    ).rejects.toThrow(/sponsor_unresolved/);
    expect(exceptions(db).some((p) => p[2] === 'sponsor_unresolved' && p[3] === 'Ord 2026-28 / Amendment 77')).toBe(true);
  });

  it('raises sponsor_unresolved (no_item) for a synopsis no motion introduced, and writes nothing for it', async () => {
    const db = stubDb();
    const text = `Amendment 77 Synopsis: ${GOOD}\n\n${memoText}`;
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, memoWith(text)));
    const ex = exceptions(db).find((p) => p[2] === 'sponsor_unresolved');
    expect(ex?.[3]).toContain('/ Amendment 77');
    expect(String(ex?.[4])).toContain('no_item');
    expect(sponsorInserts(db).some((c) => c.params.includes('Amendment 77'))).toBe(false);
    expect(summary.cities[0].exceptions.sponsor_unresolved).toBe(1);
  });

  it('counts a sponsor exception the write records itself (a stored sponsor the source no longer names)', async () => {
    // The open sponsor exceptions: none before the write, the one it recorded after.
    let reads = 0;
    const db = stubDb([
      [/SELECT politician_id, role, amendment_label FROM essentials\.legislative_sponsorships/, () => [{ politician_id: 'p-ruff', role: 'sponsor' }]],
      [/SELECT cause, subject, detail FROM essentials\.local_record_exceptions/, () =>
        ++reads === 1 ? [] : [{ cause: 'sponsor_disagrees', subject: 'Ord 2026-28 / Amendment 77', detail: { stored: ['p-ruff'] } }]],
    ]);
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, memoWith(withSynopsis(GOOD))));
    expect(exceptions(db).some((p) => p[2] === 'sponsor_disagrees' && p[3] === 'Ord 2026-28 / Amendment 77')).toBe(true);
    expect(summary.cities[0].exceptions.sponsor_disagrees).toBeGreaterThan(0);
  });

  it('a subject the first load held as sponsor_disagrees is not written by a weekly run that re-reads only the feed', async () => {
    // The fixture feed says "This Ordinance, sponsored by Councilmember Stosberg, ..." for Ord 2026-37. The first load
    // saw a document naming someone else and held the subject; the weekly run reads the feed again and no document.
    const run = async (held: string[]) => {
      const db = stubDb([
        [/SELECT subject FROM essentials\.local_record_exceptions.*sponsor_disagrees/s, () => held.map((subject) => ({ subject }))],
        [/SELECT id(, external_id)? FROM essentials\.legislative_bills/, (p) => [{ id: `bill-${([] as unknown[]).concat(p[1])[0]}` }]],
      ]);
      await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { meetings: {} }));
      return sponsorInserts(db).filter((c) => c.params[1] === 'bill-Ord 2026-37');
    };
    expect(await run([])).toHaveLength(1); // control: without the hold the feed row is written
    expect(await run(['Ord 2026-37'])).toHaveLength(0);
  });

  it('LOCAL_RECORD_DRY_RUN rolls sponsorships back too', async () => {
    const db = stubDb();
    const before = process.env.LOCAL_RECORD_DRY_RUN;
    process.env.LOCAL_RECORD_DRY_RUN = '1';
    try {
      await runLocalRecordJob(deps(db, memoWith(withSynopsis(GOOD))));
    } finally {
      if (before === undefined) delete process.env.LOCAL_RECORD_DRY_RUN;
      else process.env.LOCAL_RECORD_DRY_RUN = before;
    }
    expect(sponsorInserts(db).length).toBeGreaterThan(0);
    expect(verbs(db)).toEqual(['BEGIN', 'ROLLBACK']);
  });

  it('an unchanged feed is neither uploaded nor inserted again (same url and bytes are found)', async () => {
    const db = stubDb([
      [/SELECT id, superseded_by FROM essentials\.local_record_source_documents/, () => [{ id: 'doc-feed', superseded_by: null }]],
    ]);
    const d = deps(db);
    const storage = d.storage as ReturnType<typeof stubStorage>;
    await runLocalRecordRefresh({ dryRun: false, now: NOW }, d);
    expect(sql(db, /INTO essentials\.local_record_source_documents/)).toHaveLength(0);
    expect(storage.uploads).toHaveLength(0);
  });

  it('saves the bytes the city served for a feed year, not a re-encoded copy', async () => {
    const db = stubDb();
    const served = new TextEncoder().encode('[ ]'); // not what JSON.stringify([]) would give
    const d = deps(db, { fetchFeed: async (url: string) => ({ json: /year=2025/.test(url) ? [] : legislation, bytes: served }) });
    const storage = d.storage as ReturnType<typeof stubStorage>;
    await runLocalRecordRefresh({ dryRun: false, now: NOW }, d);
    expect(storage.uploads.filter((u) => u.includes('legislation_feed')).every((u) => u.includes(sha256Hex(served)))).toBe(true);
    expect(storage.uploads.some((u) => u.includes('legislation_feed'))).toBe(true);
  });
});

describe('documentSponsorFindings: unreadable headings', () => {
  it('gives each no_item heading in one document its own subject', () => {
    const text = ['Title A Council Sponsor - CM Daily', 'Title B Council Sponsor - CM Rollo'].join('\n');
    const r = documentSponsorFindings(text, [], { kind: 'memorandum', url: 'https://x/1', fileId: 1 }, '2026-10-07', null);
    expect(r.findings).toEqual([]);
    expect(r.problems).toHaveLength(2);
    expect(new Set(r.problems.map((p) => p.subject)).size).toBe(2);
    expect(r.problems.every((p) => /^2026-10-07 document 1 \/ Council Sponsor [0-9a-f]{8}$/.test(p.subject))).toBe(true);
  });
});

describe('council packets in the weekly run', () => {
  const PACKET_URL = (id: number) => `https://bloomington.in.gov/onboard/meetingFiles/${id}/download`;
  const D1 = '2026-11-18';
  const D2 = '2026-11-04';
  /** A meetings feed of Common Council meetings that post only packets: date -> [file id, updated]. */
  const packetMeetings = (byDate: Record<string, [number, string][]>) =>
    Object.fromEntries(Object.entries(byDate).map(([date, files], i) => [date, {
      '18:30:00': [{
        id: 500 + i, title: 'Common Council Regular Session',
        files: { Packet: files.map(([id, updated]) => ({ id, meeting_id: 500 + i, type: 'Packet', url: PACKET_URL(id), updated, filename: `Packet_${id}.pdf` })) },
      }],
    }]));
  const FORM = ['AMENDMENT FORM', 'Ordinance #: 2026-28', 'Amendment #: 01', 'Submitted by: Cm. Piedmont-Smith', 'Date: November 10, 2026'].join('\n');
  /** fetchPacket and pdfText stubs: each packet file id gets its own bytes and text. */
  const packetDeps = (texts: Record<number, string>, skipped: Record<number, { skipped: 'too_large' | 'timeout' | 'http'; detail: string }> = {}) => {
    const fetched: string[] = [];
    const bytesOf = new Map<Uint8Array, string>();
    return {
      fetched,
      fetchPacket: async (url: string) => {
        fetched.push(url);
        const id = Number(/meetingFiles\/(\d+)/.exec(url)![1]);
        if (skipped[id]) return skipped[id];
        const b = new Uint8Array([id % 256, 1, 2]);
        bytesOf.set(b, texts[id] ?? '');
        return b;
      },
      pdfText: async (b: Uint8Array) => bytesOf.get(b) ?? memoText,
    };
  };
  /** The wanted-meetings query, worked out from a tiny table of roll calls and sponsorships (as the SQL would). */
  const wantedFrom = (rollCalls: { d: string; bill: string; question: string }[], sponsorships: { bill: string; label: string | null }[]): Handler => {
    const norm = (s: string) => s.replace(/ 0*(\d+)$/, ' $1');
    const LABEL = /^(Amendment|Reasonable Condition) \d+$/;
    return [/r\.meeting_date = ANY\(\$2::date\[\]\)/, (p) => {
      const dates = p[1] as string[];
      const out = new Set<string>();
      for (const r of rollCalls) {
        if (!dates.includes(r.d)) continue;
        const amendmentOpen = LABEL.test(r.question)
          && !sponsorships.some((s) => s.bill === r.bill && s.label !== null && norm(s.label) === norm(r.question));
        const billOpen = !sponsorships.some((s) => s.bill === r.bill && s.label === null);
        if (amendmentOpen || billOpen) out.add(r.d);
      }
      return [...out].map((d) => ({ d }));
    }];
  };
  const run = (db: ReturnType<typeof stubDb>, over: Partial<RefreshDeps> & { meetings?: unknown }) =>
    runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, over));
  const exceptions = (db: ReturnType<typeof stubDb>) => sql(db, /INSERT INTO essentials\.local_record_exceptions/).map((c) => c.params);

  it('readFeeds lists the packets of the feed years', async () => {
    const out = await readFeeds(city(), NOW, { fetchJson: async (url) => (/legislation/.test(url) ? [] : packetMeetings({ [D1]: [[17788, '2026-11-17 16:17:02']] })) });
    expect(out.packets.map((p) => p.fileId)).toEqual([17788]);
  });

  it('reads a new packet only for a meeting with an unsponsored amendment', async () => {
    const wanted = wantedFrom(
      [{ d: D1, bill: 'b1', question: 'Amendment 01' }, { d: D1, bill: 'b1', question: 'Final passage' },
        { d: D2, bill: 'b2', question: 'Amendment 03' }, { d: D2, bill: 'b2', question: 'Final passage' }],
      [{ bill: 'b1', label: null }, { bill: 'b2', label: null }, { bill: 'b2', label: 'Amendment 3' }],
    );
    const db = stubDb([wanted]);
    const p = packetDeps({ 17788: FORM, 17709: FORM });
    const summary = await run(db, { meetings: packetMeetings({ [D1]: [[17788, '2026-11-17 16:17:02']], [D2]: [[17709, '2026-10-30 23:17:02']] }), ...p });
    expect(p.fetched).toEqual([PACKET_URL(17788)]);
    expect(summary.cities[0].packetsRead).toBe(1);
    const q = sql(db, /r\.meeting_date = ANY\(\$2::date\[\]\)/);
    expect(q).toHaveLength(1);
    expect(q[0].params[0]).toBe('place:1805860');
    expect([...(q[0].params[1] as string[])].sort()).toEqual([D2, D1]);
  });

  it('meetingsWantingPackets compares labels without leading zeros and asks for item-level sponsors', async () => {
    const db = stubDb([[/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]]]);
    const got = await meetingsWantingPackets(db, 'place:1805860', [D1, D2]);
    expect(got).toEqual(new Set([D1]));
    const text = db.calls[0].text;
    expect(text).toMatch(/legislative_sponsorships/);
    expect(text).toMatch(/amendment_label IS NULL/);
    expect(text).toMatch(/Amendment\|Reasonable Condition/);
    expect(text).toMatch(/0\*/); // leading zeros dropped before comparing
    expect(await meetingsWantingPackets(stubDb(), 'place:1805860', [])).toEqual(new Set());
  });

  it('does not download a saved packet again unless the city updated it', async () => {
    const attempt = async (updated: string) => {
      const db = stubDb([
        [/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]],
        [/max\(fetched_at\)/, () => [{ source_url: PACKET_URL(17788), fetched_at: new Date('2026-11-20T12:00:00Z') }]],
      ]);
      const p = packetDeps({ 17788: FORM });
      await run(db, { meetings: packetMeetings({ [D1]: [[17788, updated]] }), ...p });
      return p.fetched.length;
    };
    expect(await attempt('2026-11-17 16:17:02')).toBe(0);
    expect(await attempt('2026-11-23 11:17:01')).toBe(1);
    expect(await attempt('not a date')).toBe(0); // an unreadable date never re-downloads a known file
  });

  it('a re-downloaded packet marks its saved copy fetched now, so an unchanged file is not downloaded every week', async () => {
    const db = stubDb([
      [/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]],
      [/max\(fetched_at\)/, () => [{ source_url: PACKET_URL(17788), fetched_at: '2026-11-01T00:00:00Z' }]],
      [/SELECT id, superseded_by FROM essentials\.local_record_source_documents/, () => [{ id: 'doc-packet', superseded_by: null }]],
    ]);
    await run(db, { meetings: packetMeetings({ [D1]: [[17788, '2026-11-17 16:17:02']] }), ...packetDeps({ 17788: FORM }) });
    const touch = sql(db, /SET fetched_at = now\(\)/);
    expect(touch).toHaveLength(1);
    expect(touch[0].params).toEqual(['doc-packet']);
  });

  it('saves the packet as text, not PDF', async () => {
    const db = stubDb([[/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]]]);
    const uploads: { path: string; type: string; bytes: Uint8Array }[] = [];
    const storage = { async upload(path: string, bytes: Uint8Array, type: string) { uploads.push({ path, type, bytes }); }, async download() { return memoPdf; } };
    await run(db, { meetings: packetMeetings({ [D1]: [[17788, '2026-11-17 16:17:02']] }), storage, ...packetDeps({ 17788: FORM }) });
    const up = uploads.filter((u) => u.path.includes('/packet/'));
    expect(up).toHaveLength(1);
    expect(up[0].type).toBe('text/plain');
    expect(up[0].path.endsWith('.txt')).toBe(true);
    expect(new TextDecoder().decode(up[0].bytes)).toBe(FORM);
    const row = sql(db, /INSERT INTO essentials\.local_record_source_documents/).find((c) => c.params[1] === 'packet')!;
    expect(row.params[2]).toBe(PACKET_URL(17788));
    expect(row.params[3]).toBe('17788');
  });

  it('a packet that is too large is skipped and counted, and the run goes on', async () => {
    const db = stubDb([[/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]]]);
    const p = packetDeps({ 17788: FORM }, { 17808: { skipped: 'too_large', detail: 'content-length 90000000' } });
    const summary = await run(db, { meetings: packetMeetings({ [D1]: [[17808, '2026-11-23 11:17:01'], [17788, '2026-11-17 16:17:02']] }), ...p });
    expect(p.fetched).toHaveLength(2);
    expect(summary.cities[0].packetsSkipped).toBe(1);
    expect(summary.cities[0].packetsRead).toBe(1);
    expect(summary.cities[0].packetSkips).toEqual([{ url: PACKET_URL(17808), reason: 'too_large', detail: 'content-length 90000000' }]);
    expect(exceptions(db).filter((e) => String(e[4]).includes('17808'))).toHaveLength(0);
  });

  it('a packet whose text cannot be extracted, or a fetch that throws, is skipped, not a failed run', async () => {
    const db = stubDb([[/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]]]);
    const summary = await run(db, {
      meetings: packetMeetings({ [D1]: [[17808, '2026-11-23 11:17:01'], [17788, '2026-11-17 16:17:02']] }),
      fetchPacket: async (url) => { if (url.includes('17808')) throw new Error('socket hang up'); return new Uint8Array([7]); },
      pdfText: async (b) => { if (b[0] === 7) throw new Error('bad xref'); return memoText; },
    });
    expect(summary.cities[0].packetsSkipped).toBe(2);
    expect(summary.cities[0].packetSkips.map((s) => s.detail)).toEqual(expect.arrayContaining([expect.stringContaining('socket hang up'), expect.stringContaining('bad xref')]));
    expect(verbs(db)).toEqual(['BEGIN', 'COMMIT']);
  });

  it('a packet of a meeting blocked by an open file_changed is not read', async () => {
    const db = stubDb([
      [/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]],
      [/SELECT subject FROM essentials\.local_record_exceptions/, () => [{ subject: `${D1} ${PACKET_URL(1)}` }]],
    ]);
    const p = packetDeps({ 17788: FORM });
    await run(db, { meetings: packetMeetings({ [D1]: [[17788, '2026-11-17 16:17:02']] }), ...p });
    expect(p.fetched).toHaveLength(0);
  });

  it('a packet sponsor is written for a subject with nothing stored', async () => {
    const db = stubDb([[/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]]]);
    const summary = await run(db, { meetings: packetMeetings({ [D1]: [[17788, '2026-11-17 16:17:02']] }), ...packetDeps({ 17788: FORM }) });
    const rows = sql(db, /INTO essentials\.legislative_sponsorships/).filter((c) => c.params.includes('packet'));
    expect(rows).toHaveLength(1);
    expect(rows[0].params).toEqual(['place:1805860', 'bill1', 'Amendment 01', 'p-piedmont-smith', 'sponsor', 'Piedmont-Smith', 'Submitted by: Cm. Piedmont-Smith', 'packet', 'doc-new', null, null]); // no pdfLayout dep: no page or synopsis
    expect(summary.cities[0].exceptions.sponsor_unresolved).toBe(0);
  });

  it('a packet sponsor that matches the stored row is kept as stored and counted', async () => {
    const db = stubDb([
      [/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]],
      [/SELECT politician_id, role, amendment_label FROM essentials\.legislative_sponsorships/, (p) => (p[1] === 'Amendment 01' ? [{ politician_id: 'p-piedmont-smith', role: 'sponsor' }] : [])],
    ]);
    const summary = await run(db, { meetings: packetMeetings({ [D1]: [[17788, '2026-11-17 16:17:02']] }), ...packetDeps({ 17788: FORM }) });
    expect(sql(db, /INTO essentials\.legislative_sponsorships/).filter((c) => c.params.includes('packet'))).toHaveLength(0);
    expect(summary.cities[0].sponsorshipsKept).toBe(1);
  });

  it('lines the packet reader deliberately ignores are counted by reason, not raised', async () => {
    const db = stubDb([[/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]]]);
    const text = `${FORM}\n\nAMENDMENT FORM\nAmendment #: 02\nSubmitted by: Mr. Nobody\nCouncil Sponsor: N/A - staff\n`;
    const summary = await run(db, { meetings: packetMeetings({ [D1]: [[17788, '2026-11-17 16:17:02']] }), ...packetDeps({ 17788: text }) });
    expect(summary.cities[0].packetIgnored).toEqual({ nested: 0, no_title: 1, withdrawn: 0, not_applicable: 1 });
    expect(exceptions(db).filter((e) => String(e[4]).includes('Nobody'))).toHaveLength(0);
  });

  it('without a fetchPacket dependency no packet is read', async () => {
    const db = stubDb([[/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]]]);
    const summary = await run(db, { meetings: packetMeetings({ [D1]: [[17788, '2026-11-17 16:17:02']] }) });
    expect(summary.cities[0].packetsRead).toBe(0);
    expect(sql(db, /r\.meeting_date = ANY/)).toHaveLength(0);
  });
});

describe('packetSponsorFindings', () => {
  const doc = { url: 'https://x/17788', fileId: 17788 };
  it('ties a form to its item, as a packet finding', () => {
    const r = packetSponsorFindings('Ordinance #: 2026-28\nAmendment #: 01\nSubmitted by: Cm. Piedmont-Smith\n', doc, '2026-11-18', 'doc-1');
    expect(r.problems).toEqual([]);
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]).toMatchObject({ itemNumber: 'Ord 2026-28', label: 'Amendment 01', date: '2026-11-18', sourceKind: 'packet', sourceDocumentId: 'doc-1', sourceUrl: 'https://x/17788' });
  });
  it('a form with no provable item is one no_item problem, named for the packet', () => {
    const r = packetSponsorFindings('Amendment #: 01\nSubmitted by: Cm. Piedmont-Smith\n', doc, '2026-11-18', null);
    expect(r.findings).toEqual([]);
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0].subject).toMatch(/^2026-11-18 packet 17788 \/ Amendment 01 [0-9a-f]{8}$/);
    expect(r.problems[0].detail).toEqual({ reason: 'no_item', sentence: 'Submitted by: Cm. Piedmont-Smith', url: 'https://x/17788' });
  });
  it('one label and name tied by headings to two items gives one exception, not two', () => {
    const text = [
      'Ordinance 2026-28', '', 'Amendment #: 01', 'Submitted by: Cm. Piedmont-Smith', '', '', '', '', '', '', '', '',
      'Ordinance 2026-29', '', 'Amendment #: 01', 'Submitted by: Cm. Piedmont-Smith',
    ].join('\n');
    const r = packetSponsorFindings(text, doc, '2026-11-18', null);
    expect(r.findings).toEqual([]);
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0].detail).toMatchObject({ reason: 'no_item', held: 'same_label' });
  });
});

describe('fetchPacketBytes', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const streamOf = (chunks: number[], size: number) => new ReadableStream<Uint8Array>({
    start(c) { for (const _ of chunks) c.enqueue(new Uint8Array(size)); c.close(); },
  });

  it('returns the bytes with the browser User-Agent and gzip', async () => {
    const seen: any[] = [];
    vi.stubGlobal('fetch', async (url: string, init: any) => { seen.push(init); return new Response(new Uint8Array([1, 2, 3])); });
    expect(await fetchPacketBytes('https://x/1')).toEqual(new Uint8Array([1, 2, 3]));
    expect(seen[0].headers['User-Agent']).toMatch(/Mozilla/);
    expect(seen[0].headers['Accept-Encoding']).toBe('gzip');
  });
  it('a declared length over the cap is skipped without reading the body', async () => {
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({ pull(c) { pulled++; c.enqueue(new Uint8Array(10)); } });
    vi.stubGlobal('fetch', async () => new Response(body, { headers: { 'content-length': '1000' } }));
    const r = await fetchPacketBytes('https://x/1', { maxBytes: 100 });
    expect(r).toMatchObject({ skipped: 'too_large' });
    expect(pulled).toBeLessThanOrEqual(1);
  });
  it('a body that grows past the cap is cut off and skipped', async () => {
    vi.stubGlobal('fetch', async () => new Response(streamOf([1, 1, 1, 1], 40)));
    expect(await fetchPacketBytes('https://x/1', { maxBytes: 100 })).toMatchObject({ skipped: 'too_large' });
  });
  it('a slow server is a timeout', async () => {
    vi.stubGlobal('fetch', (_u: string, init: any) => new Promise((_res, rej) => {
      init.signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
    }));
    expect(await fetchPacketBytes('https://x/1', { timeoutMs: 20 })).toMatchObject({ skipped: 'timeout' });
  });
  it('an HTTP error or a network error is http', async () => {
    vi.stubGlobal('fetch', async () => new Response('no', { status: 404 }));
    expect(await fetchPacketBytes('https://x/1')).toMatchObject({ skipped: 'http', detail: expect.stringContaining('404') });
    vi.stubGlobal('fetch', async () => { throw new TypeError('fetch failed'); });
    expect(await fetchPacketBytes('https://x/1')).toMatchObject({ skipped: 'http', detail: expect.stringContaining('fetch failed') });
  });
});

describe('packet sentences are seated on the item\'s own date (F3)', () => {
  const doc = { url: 'https://x/16568', fileId: 16568 };
  const RC05 = readFileSync(new URL('./onboard/__fixtures__/packets/16568-rc05.txt', import.meta.url), 'utf8');

  it('a sponsor sentence resolves on the item date, checked against the packet date', () => {
    const r = packetSponsorFindings(RC05, doc, '2026-04-22', null, () => ['2026-03-25']);
    expect(r.problems).toEqual([]);
    expect(r.findings).toEqual([expect.objectContaining({
      itemNumber: 'Ord 2026-06', label: 'Reasonable Condition 5', date: '2026-03-25', alsoSeatedOn: ['2026-04-22'], documentDate: '2026-04-22',
    })]);
  });

  it('a sponsor sentence whose item date is unknown is sponsor_unresolved, not a row', () => {
    const r = packetSponsorFindings(RC05, doc, '2026-04-22', null, () => []);
    expect(r.findings).toEqual([]);
    expect(r.problems).toEqual([{
      cause: 'sponsor_unresolved', subject: 'Ord 2026-06 / Reasonable Condition 5',
      detail: expect.objectContaining({ reason: 'seating_date_unknown', packetDate: '2026-04-22', url: 'https://x/16568' }),
    }]);
  });

  it('a form keeps the packet date', () => {
    const r = packetSponsorFindings('Ordinance #: 2026-28\nAmendment #: 01\nSubmitted by: Cm. Piedmont-Smith\n', doc, '2026-11-18', null, () => ['2020-01-01']);
    expect(r.findings[0]).toMatchObject({ date: '2026-11-18', documentDate: '2026-11-18' });
    expect(r.findings[0].alsoSeatedOn).toBeUndefined();
  });

  it('itemDatesFrom: roll-call dates of the item and label (labels without padding); else the feed\'s first action date', () => {
    const dates = itemDatesFrom(
      [
        { itemNumber: 'Ord 2026-06', question: 'Reasonable Condition 05', date: '2026-03-25' },
        { itemNumber: 'Ord 2026-06', question: 'Reasonable Condition 5', date: '2026-04-22' },
        { itemNumber: 'Ord 21-06', question: 'Amendment 01', date: '2021-03-03' },
        { itemNumber: 'Ord 2026-06', question: 'Final passage', date: '2026-05-06' },
      ],
      [{ itemNumber: 'Ord 2026-07', firstActionDate: '2026-02-04' }],
    );
    expect(dates('Ord 2026-06', 'Reasonable Condition 5')).toEqual(['2026-03-25', '2026-04-22']);
    expect(dates('Ord 2021-06', 'Amendment 01')).toEqual(['2021-03-03']);
    expect(dates('Ord 2026-06', null)).toEqual(['2026-05-06']);
    expect(dates('Ord 2026-07', 'Amendment 01')).toEqual(['2026-02-04']);
    expect(dates('Ord 2026-08', 'Amendment 01')).toEqual([]);
  });
});

describe('a names file in which one variant names two members (F3a)', () => {
  it('the weekly run refuses the city before any write', async () => {
    const db = stubDb();
    const shared: NameFile = { ...namesFor(), members: [...namesFor().members, { politicianId: 'p-other', onboardId: null, variants: ['Rollo'] }] };
    await expect(runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { loadNames: () => shared }))).rejects.toThrow(/"rollo".*two members|names two members/i);
    expect(db.calls.filter((c) => /INSERT|UPDATE|DELETE/i.test(c.text))).toEqual([]);
  });
});

describe('two own-proven packet forms that name different members for one bill and label (G2)', () => {
  const doc = { url: 'https://x/17999', fileId: 17999 };
  const text = 'Ordinance #: 2026-22\nAmendment #: 01\nSubmitted by: Cm. Rollo\n\nOrdinance #: 2026-22\nAmendment #: 01\nSubmitted by: Cm. Nobody\n';
  it('give no finding and one sponsor_disagrees, even when only one name resolves', () => {
    const r = packetSponsorFindings(text, doc, '2026-11-18', null);
    expect(r.findings).toEqual([]);
    expect(r.problems).toEqual([{
      cause: 'sponsor_disagrees', subject: 'Ord 2026-22 / Amendment 01',
      detail: expect.objectContaining({ reason: 'packet_names_differ', sentences: ['Submitted by: Cm. Rollo', 'Submitted by: Cm. Nobody'], url: 'https://x/17999' }),
    }]);
    // Nothing reaches the resolver, so no row is written for either name.
    expect(resolveSponsorships(r.findings, namesFor(), terms).sponsorships).toEqual([]);
  });
});

describe('bill rows made from city headings in the weekly run', () => {
  /** A database whose bill lookups know the feed rows and the record rows made during the run. */
  const recordDb = (feedNumbers: string[], extra: Handler[] = [], earlier: string[] = []) => {
    const made = new Set<string>(earlier);
    const db = stubDb([
      ...extra,
      [/INSERT INTO essentials\.legislative_bills\s+\(id, session_id/, (p) => {
        made.add(p[3] as string);
        return [{ id: `rec-${p[3]}` }];
      }],
      [/SELECT number, external_id FROM essentials\.legislative_bills/, () =>
        earlier.map((number) => ({ number, external_id: `onboard-record:${number}` }))],
      [/SELECT id, external_id FROM essentials\.legislative_bills/, (p) => {
        const forms = p[1] as string[];
        const rec = forms.find((f) => made.has(f));
        if (rec) return [{ id: `rec-${rec}`, external_id: `onboard-record:${rec}` }];
        return forms.some((f) => feedNumbers.includes(f)) ? [{ id: 'bill1', external_id: 'onboard-1' }] : [];
      }],
    ]);
    return db;
  };
  const recordInserts = (db: ReturnType<typeof stubDb>) =>
    sql(db, /INSERT INTO essentials\.legislative_bills\s+\(id, session_id/).filter((c) => String(c.params[1]).startsWith('onboard-record:'));
  const exceptions = (db: ReturnType<typeof stubDb>, cause: string) =>
    sql(db, /INSERT INTO essentials\.local_record_exceptions/).filter((c) => c.params[2] === cause);
  /** The fixture feed without one item. */
  const feedWithout = (itemNumber: string) => {
    const drop = parseLegislationFeed(legislation, 'x').find((i) => i.itemNumber === itemNumber)!;
    return legislation.filter((i: any) => i.id !== drop.feedId);
  };

  it('stores a roll call on an item the feed does not list', async () => {
    const feed = feedWithout('Ord 2026-28');
    const db = recordDb(parseLegislationFeed(feed, 'x').map((i) => i.itemNumber));
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { feed }));
    const ins = recordInserts(db);
    expect(ins).toHaveLength(1);
    expect(ins[0].params[3]).toBe('Ord 2026-28');
    expect(ins[0].params[4]).toMatch(/^An Ordinance to Fix the Salaries of Appointed Deputies and Employees of the Bloomington City Clerk/);
    const xid = externalVoteId('place:1805860', DATE, 'Ord 2026-28', 'Final passage');
    const rollIdx = db.calls.findIndex((c) => /INTO essentials\.legislative_roll_calls/.test(c.text) && c.params[2] === xid);
    expect(rollIdx).toBeGreaterThan(db.calls.indexOf(ins[0]));
    expect(db.calls[rollIdx].params[1]).toBe('rec-Ord 2026-28');
    expect(exceptions(db, 'unknown_item')).toHaveLength(0);
    expect(summary.cities[0].exceptions.unknown_item).toBe(0);
  });

  it('stores a packet sponsor on an unlisted item', async () => {
    const D1 = '2026-11-18';
    const URL17 = 'https://bloomington.in.gov/onboard/meetingFiles/17790/download';
    const agenda = [
      'COMMON COUNCIL REGULAR SESSION', '',
      'A. Ordinance 2026-41 - To Amend Title 2 of the Bloomington Municipal Code Entitled "Administration and Personnel"',
      'Council Sponsor: Cm. Rollo', '',
    ].join('\n');
    const meetingsOnlyPacket = { [D1]: { '18:30:00': [{ id: 600, title: 'Common Council Regular Session', files: { Packet: [{ id: 17790, meeting_id: 600, type: 'Packet', url: URL17, updated: '2026-11-17 16:17:02', filename: 'Packet.pdf' }] } }] } };
    const db = recordDb(billNumbers, [[/r\.meeting_date = ANY\(\$2::date\[\]\)/, () => [{ d: D1 }]]]);
    const packetBytes = new Uint8Array([9, 9, 9]);
    await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, {
      meetings: meetingsOnlyPacket,
      fetchPacket: async () => packetBytes,
      pdfText: async (b) => (b === packetBytes ? agenda : memoText),
    }));
    const ins = recordInserts(db);
    expect(ins.map((c) => [c.params[3], c.params[4]])).toEqual([['Ord 2026-41', 'To Amend Title 2 of the Bloomington Municipal Code Entitled "Administration and Personnel"']]);
    const spons = sql(db, /INTO essentials\.legislative_sponsorships/).filter((c) => c.params.includes('rec-Ord 2026-41'));
    expect(spons).toHaveLength(1);
    expect(spons[0].params).toEqual(expect.arrayContaining(['p-rollo', 'sponsor', 'packet']));
    expect(db.calls.indexOf(spons[0])).toBeGreaterThan(db.calls.indexOf(ins[0]));
    expect(exceptions(db, 'unknown_item')).toHaveLength(0);
  });

  it('no title raises no_title and writes nothing for it', async () => {
    // App Ord 2026-03's numbered heading in the fixture has no clean title.
    const feed = feedWithout('App Ord 2026-03');
    const db = recordDb(parseLegislationFeed(feed, 'x').map((i) => i.itemNumber));
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { feed }));
    expect(recordInserts(db)).toHaveLength(0);
    const noTitle = exceptions(db, 'unknown_item').filter((c) => String(c.params[3]).endsWith('no title'));
    expect(noTitle).toHaveLength(1);
    expect(noTitle[0].params[3]).toBe('App Ord 2026-03 no title');
    expect(JSON.parse(String(noTitle[0].params[4]))).toEqual({ reason: 'no_title', itemNumber: 'App Ord 2026-03', urls: [MEMO_URL] });
    const xid = externalVoteId('place:1805860', DATE, 'App Ord 2026-03', 'Final passage');
    expect(sql(db, /INTO essentials\.legislative_roll_calls/).filter((c) => c.params[2] === xid && c.params.includes('confirmed'))).toHaveLength(0);
    expect(summary.cities[0].exceptions.unknown_item).toBeGreaterThan(0);
  });

  it('a listed item makes no record bill', async () => {
    const db = recordDb(billNumbers);
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db));
    expect(recordInserts(db)).toHaveLength(0);
    expect(exceptions(db, 'unknown_item')).toHaveLength(0);
    expect(summary.cities[0].rollCallsConfirmed).toBeGreaterThan(0);
  });

  it('a roll call printed in the other year form still gets the feed cross-check', () => {
    // The feed lists the item as "Ord 26-28" with a Final that failed; the vote document prints "Ord 2026-28", passed.
    const feed = parseLegislationFeed(legislation, 'x').map((i) =>
      i.itemNumber === 'Ord 2026-28' ? { ...i, itemNumber: 'Ord 26-28', final: { ...i.final!, outcome: 'failed' as const } } : i);
    const parse = parseMinutes(memoText, DATE);
    const rc = parse.rollCalls.find((r) => r.itemNumber === 'Ord 2026-28' && r.question === 'Final passage')!;
    expect(checkRollCall(rc, parse, buildContext(namesFor(), terms, feed, DATE))).toMatchObject({ ok: false, cause: 'outcome_conflict' });
  });

  /** The title a record row ends the run with: its INSERT, then any later title UPDATE of that row. */
  const finalTitle = (db: ReturnType<typeof stubDb>, item: string) => {
    let title: string | undefined;
    for (const c of db.calls) {
      if (/INSERT INTO essentials\.legislative_bills\s+\(id, session_id/.test(c.text) && c.params[3] === item) title = c.params[4] as string;
      if (/UPDATE essentials\.legislative_bills SET title/.test(c.text) && c.params[0] === `rec-${item}`) title = c.params[1] as string;
    }
    return title;
  };
  const LATER = '2026-10-21';
  const LATER_URL = 'https://bloomington.in.gov/onboard/meetingFiles/99002/download';
  const laterText = memoText
    .replace('Wednesday, October 07, 2026', 'Wednesday, October 21, 2026')
    .replace('Salaries of Appointed Deputies and Employees', 'Salaries of Appointed Deputies, Clerks and Employees');
  /** Two meetings, the later one listed (and read) first. */
  const twoMeetings = () => {
    const m = JSON.parse(JSON.stringify(meetings[DATE]['18:30:00'][0]));
    m.files = { Memorandum: m.files.Memorandum };
    const later = JSON.parse(JSON.stringify(m));
    later.id = 11999;
    later.files.Memorandum = [{ ...m.files.Memorandum[0], id: 99002, meeting_id: 11999, url: LATER_URL, filename: '2026.10.21.SS.Memo.pdf' }];
    return { [LATER]: { '18:30:00': [later] }, [DATE]: { '18:30:00': [m] } };
  };
  const laterBytes = new Uint8Array([4, 4, 4]);

  it('latest meeting wins within a run, even when the later document is read first', async () => {
    const feed = feedWithout('Ord 2026-28');
    const db = recordDb(parseLegislationFeed(feed, 'x').map((i) => i.itemNumber));
    await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, {
      feed, meetings: twoMeetings(),
      fetchBytes: async (url: string) => (url === LATER_URL ? laterBytes : memoPdf),
      pdfText: async (b: Uint8Array) => (b === laterBytes ? laterText : memoText),
    }));
    expect(recordInserts(db).filter((c) => c.params[3] === 'Ord 2026-28')).toHaveLength(1);
    expect(finalTitle(db, 'Ord 2026-28')).toMatch(/^An Ordinance to Fix the Salaries of Appointed Deputies, Clerks and Employees/);
  });

  it('a later run that reads only an older document does not retitle a row made in an earlier run', async () => {
    const feed = feedWithout('Ord 2026-28');
    const db = recordDb(parseLegislationFeed(feed, 'x').map((i) => i.itemNumber), [], ['Ord 2026-28']);
    await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { feed }));
    expect(recordInserts(db)).toHaveLength(0);
    expect(sql(db, /UPDATE essentials\.legislative_bills SET title/)).toHaveLength(0);
    // Its roll call is still written against the stored record row.
    const xid = externalVoteId('place:1805860', DATE, 'Ord 2026-28', 'Final passage');
    expect(sql(db, /INTO essentials\.legislative_roll_calls/).find((c) => c.params[2] === xid)?.params[1]).toBe('rec-Ord 2026-28');
  });

  it('a roll call that fails its name or tally check on an unlisted, headed item makes no bill row', async () => {
    const feed = feedWithout('Ord 2026-28');
    const db = recordDb(parseLegislationFeed(feed, 'x').map((i) => i.itemNumber));
    // Without Zulich (who seconded and voted), the Ord 2026-28 roll call fails its name check.
    await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { feed, loadNames: () => namesFor('p-zulich') }));
    expect(recordInserts(db)).toHaveLength(0);
    expect(exceptions(db, 'unknown_item').filter((c) => String(c.params[3]).includes('Ord 2026-28'))).toHaveLength(0);
  });

  it('two feed items with one number in two year forms: the feed check uses neither, and the run raises it', async () => {
    const parsed = parseLegislationFeed(legislation, 'x');
    const twin = { ...parsed.find((i) => i.itemNumber === 'Ord 2026-28')!, feedId: 99999, itemNumber: 'Ord 26-28' };
    expect(feedNumberClashes([...parsed, twin])).toEqual([{ key: 'Ord 2026-28', itemNumbers: ['Ord 2026-28', 'Ord 26-28'], feedIds: [6424, 99999] }]);
    const ctx = buildContext(namesFor(), terms, [...parsed, twin], DATE);
    expect(ctx.feed.has('Ord 2026-28')).toBe(false);
    expect(ctx.knownItems.has('Ord 2026-28')).toBe(true);

    const raw = JSON.parse(JSON.stringify(legislation));
    raw.push({ ...JSON.parse(JSON.stringify(raw.find((i: any) => i.id === 6424))), id: 99999, number: '26-28' });
    const db = stubDb();
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { feed: raw }));
    const ex = exceptions(db, 'unknown_item').filter((c) => c.params[3] === 'feed Ord 2026-28 two items');
    expect(ex).toHaveLength(1);
    expect(JSON.parse(String(ex[0].params[4]))).toEqual({ reason: 'feed_duplicate_number', itemNumbers: ['Ord 2026-28', 'Ord 26-28'], feedIds: [6424, 99999] });
    expect(summary.cities[0].exceptions.unknown_item).toBeGreaterThan(0);
  });
});

describe('withPages', () => {
  const f = {
    itemNumber: 'Ord 2026-01', label: 'Amendment 01', date: '2026-01-01', sourceKind: 'minutes' as const, sourceDocumentId: 'd',
    found: { label: 'Amendment 01', sentence: 'This amendment is sponsored by Cm. Rollo.', names: [], placeholder: false },
  };
  const layout = { pages: [{ page: 1, lines: ['x'] }, { page: 2, lines: ['Amendment 01 Synopsis: This amendment is sponsored by Cm. Rollo. It does A.'] }] };
  it('sets the page and synopsis from the document layout', async () => {
    const [got] = await withPages({ pdfLayout: async () => layout }, new Uint8Array(), 'x', [f]);
    expect(got).toMatchObject({ documentPage: 2, synopsis: 'This amendment is sponsored by Cm. Rollo. It does A.' });
  });
  it('returns the findings unchanged without a layout dep, or when the layout fails', async () => {
    expect(await withPages({}, new Uint8Array(), 'x', [f])).toEqual([f]);
    expect(await withPages({ pdfLayout: async () => { throw new Error('bad pdf'); } }, new Uint8Array(), 'x', [f])).toEqual([f]);
  });
});

describe('control and duplicate roll calls (Bloomington 2026-10-14 and 2026-10-26)', () => {
  const controlOn = (rows: Record<string, unknown>[]) => stubDb([
    [/SELECT DISTINCT to_char\(r\.meeting_date.*local_record_source_documents d/s, () => [{ meeting_date: DATE, doc_id: 'doc-memo', storage_path: 'p.pdf' }]],
    [/FROM essentials\.legislative_roll_calls r\s+LEFT JOIN/, () => rows],
  ]);
  // A roll call the reader cannot read from the saved copy: a tally-only amendment the owner checked by eye.
  const ownerOnly = (over: Record<string, unknown>) => ({
    ...storedRow('Ord 2026-28'), external_vote_id: externalVoteId('place:1805860', DATE, 'Res 2026-99', 'Amendment 01'), ...over,
  });

  it('an owner-checked roll call the reader cannot read does not fail the control', async () => {
    const db = controlOn([storedRow('Ord 2026-28'), ownerOnly({ owner_checked: true })]);
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db));
    expect(summary.cities[0].exceptions.control_failed).toBe(0);
    expect(verbs(db)).toEqual(['BEGIN', 'COMMIT']);
  });

  it('control: the same roll call written by the reader still fails when the saved copy lacks it', async () => {
    const db = controlOn([storedRow('Ord 2026-28'), ownerOnly({ owner_checked: false })]);
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db));
    expect(summary.cities[0].exceptions.control_failed).toBe(1);
    expect(String(sql(db, /INTO essentials\.local_record_exceptions/)[0].params[4])).toContain('res-2026-99-amendment-01: not found in the saved copy');
  });

  it('the control reads which roll calls are owner-checked from the vote rows', async () => {
    const db = controlOn([storedRow('Ord 2026-28')]);
    await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db));
    const q = sql(db, /FROM essentials\.legislative_roll_calls r\s+LEFT JOIN/)[0];
    expect(q.text).toMatch(/bool_or\(v\.source = 'owner-check'\)/);
  });

  // The 2026-10-14 Bloomington minutes print "Ordinance 2026-22 be adopted" twice: once for the ordinance (7-0) and
  // once, a typo, under Resolution 2026-22 (6-1). One document giving one roll call twice must write neither.
  const ORD28 = 'Daily moved and Zulich seconded to adopt Ordinance 2026-28. The motion to adopt\nOrdinance 2026-28 as amended received a roll call vote of Ayes: 7, Nays: 0, Abstain: 0.\n';
  const TYPO = 'Daily moved and Zulich seconded to adopt Ordinance 2026-28. The motion to adopt\nOrdinance 2026-28 as amended received a roll call vote of Ayes: 6, Nays: 1 (Asare), Abstain: 0.\n';
  const twice = memoText.replace(ORD28, ORD28 + '\n' + TYPO);

  it('a roll call read twice from one document writes neither copy and raises unparsed_roll_call', async () => {
    expect(twice).not.toBe(memoText);
    const xid = resolved('Ord 2026-28').xid;
    expect(parseMinutes(twice, DATE).rollCalls.filter((r) => externalVoteId('place:1805860', DATE, r.itemNumber, r.question) === xid)).toHaveLength(2);
    const db = stubDb();
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, { pdfText: async () => twice }));
    // The feed's pending row for the item is still made; no copy is confirmed.
    const confirmedWrites = sql(db, /INTO essentials\.legislative_roll_calls[\s\S]*'confirmed', \$12/);
    expect(confirmedWrites.length).toBeGreaterThan(0);
    expect(confirmedWrites.filter((c) => c.params.includes(xid))).toHaveLength(0);
    const exc = sql(db, /INTO essentials\.local_record_exceptions/).filter((c) => c.params[2] === 'unparsed_roll_call');
    expect(exc.map((c) => c.params[3])).toContain(`${DATE} Ord 2026-28 Final passage`);
    expect(String(exc.find((c) => c.params[3] === `${DATE} Ord 2026-28 Final passage`)!.params[4])).toContain('duplicate roll call');
    // Other roll calls in the document are still written.
    expect(summary.cities[0].rollCallsConfirmed).toBeGreaterThan(0);
  });
});
