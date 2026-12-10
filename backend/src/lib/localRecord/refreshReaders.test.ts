// refresh.ts picks a reader by each city's `reader` field. These tests cover the dispatch and the county row; the
// Bloomington behaviour itself is covered, unchanged, by refresh.test.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCityConfigs, runLocalRecordRefresh, type CityConfig, type Connection, type RefreshDeps } from './refresh.js';
import { COUNTY_READER } from './monroeCounty/run.js';

const fx = (n: string) => new URL(`./monroeCounty/__fixtures__/${n}`, import.meta.url);
const PAGE = readFileSync(fx('minutes-list-2026-12-10.html'), 'utf8');
const T0714 = readFileSync(fx('2026-07-14.txt'), 'utf8');
const NOW = new Date('2026-09-01T12:00:00Z');

const county = (over: Partial<CityConfig> = {}): CityConfig => ({
  scope: 'county:18105', slug: 'monroe-county-in', reader: COUNTY_READER, base: 'https://www.in.gov',
  listUrl: 'https://www.in.gov/counties/monroe/Departments/council/county-council-meeting-minutes',
  chamberSlug: 'monroe-county-council', seatPositionName: 'County Council', enabled: true, ...over,
});

function stubDb() {
  const calls: { text: string; params: unknown[] }[] = [];
  const db = {
    calls,
    async query(text: string, params: unknown[] = []) {
      calls.push({ text, params });
      if (/SELECT id, superseded_by FROM essentials\.local_record_source_documents/.test(text)) return { rows: [], rowCount: 0 };
      if (/INSERT INTO essentials\.local_record_source_documents/.test(text)) return { rows: [{ id: 'doc-1' }], rowCount: 1 };
      if (/SELECT id FROM essentials\.legislative_sessions/.test(text)) return { rows: [{ id: 'ses' }], rowCount: 1 };
      if (/INSERT INTO essentials\.legislative_bills/.test(text)) return { rows: [{ id: 'bill' }], rowCount: 1 };
      if (/INSERT INTO essentials\.legislative_roll_calls/.test(text)) return { rows: [{ id: 'rc' }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    },
    release() {},
  };
  return db as typeof db & Connection;
}

const KEYS = ['Crossley', 'Iversen', 'Deckard', 'Feitl', 'Hawk', 'Henry', 'Wiltz'];
const FULL: Record<string, string> = {
  Crossley: 'Jennifer Crossley', Iversen: 'Peter Iversen', Deckard: 'Trent Deckard', Feitl: 'Liz Feitl', Hawk: 'Marty Hawk',
  Henry: 'David G. Henry', Wiltz: 'Kate Wiltz',
};
const uuid = (i: number) => `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`;

function deps(db: ReturnType<typeof stubDb>, cities: CityConfig[]) {
  const onboardUrls: string[] = [];
  const d: RefreshDeps = {
    connect: async () => db,
    storage: { upload: async () => undefined, download: async () => new Uint8Array() },
    fetchJson: async (url) => { onboardUrls.push(url); return []; },
    fetchBytes: async () => { throw new Error('onboard fetchBytes must not be called for the county'); },
    pdfText: async () => { throw new Error('onboard pdfText must not be called for the county'); },
    loadCities: () => cities,
    loadNames: () => ({ city: 'county:18105', members: KEYS.map((k, i) => ({ politicianId: uuid(i + 1), onboardId: null, variants: [FULL[k], k] })) }),
    loadTerms: async () => KEYS.map((_k, i) => ({ politicianId: uuid(i + 1), start: '2025-01-01', end: null })),
    county: {
      fetchListing: async () => PAGE,
      fetchFile: async () => new TextEncoder().encode('%PDF-stub'),
      pdfText: async () => ({ text: T0714, pageCount: 11 }),
      only: ['2026-07-14'],
    },
  };
  return Object.assign(d, { onboardUrls });
}

describe('runLocalRecordRefresh picks the reader by the cities.json `reader` field', () => {
  it('a monroe-county-minutes city runs the county reader in one transaction, and never the onboard reader', async () => {
    const db = stubDb();
    const d = deps(db, [county()]);
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, d);
    expect(d.onboardUrls).toEqual([]);
    expect(summary.cities).toHaveLength(1);
    const c = summary.cities[0];
    expect(c.scope).toBe('county:18105');
    expect(c.rollCallsConfirmed).toBe(13);
    expect(c.votesWritten).toBe(91);
    expect(c.meetings).toEqual([expect.objectContaining({ date: '2026-07-14', status: 'read', confirmed: 13 })]);
    const verbs = db.calls.map((x) => x.text.trim()).filter((t) => /^(BEGIN|COMMIT|ROLLBACK)$/.test(t));
    expect(verbs).toEqual(['BEGIN', 'COMMIT']);
    expect(db.calls.filter((x) => /INSERT INTO essentials\.legislative_roll_calls/.test(x.text))).toHaveLength(13);
  });

  it('a dry run rolls the county back', async () => {
    const db = stubDb();
    await runLocalRecordRefresh({ dryRun: true, now: NOW }, deps(db, [county()]));
    const verbs = db.calls.map((x) => x.text.trim()).filter((t) => /^(BEGIN|COMMIT|ROLLBACK)$/.test(t));
    expect(verbs).toEqual(['BEGIN', 'ROLLBACK']);
  });

  it('a disabled county row is not run', async () => {
    const db = stubDb();
    const summary = await runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, [county({ enabled: false })]));
    expect(summary.cities).toEqual([]);
    expect(db.calls).toEqual([]);
  });

  it('an enabled row that still lists unverified fields is refused, and nothing is written', async () => {
    const db = stubDb();
    await expect(
      runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, [county({ unverified: ['chamberSlug'] })])),
    ).rejects.toThrow(/county:18105: cities\.json lists unverified fields: chamberSlug/);
    expect(db.calls).toEqual([]);
  });

  it('an unknown reader fails the run for that city', async () => {
    const db = stubDb();
    await expect(runLocalRecordRefresh({ dryRun: false, now: NOW }, deps(db, [county({ reader: 'nope' })]))).rejects.toThrow(
      /county:18105: unknown reader "nope"/,
    );
  });
});

describe('the real cities.json', () => {
  const cities = parseCityConfigs(JSON.parse(readFileSync(new URL('../../../data/local-record/cities.json', import.meta.url), 'utf8')));

  it('keeps Bloomington as it was: onboard, enabled', () => {
    const b = cities.find((c) => c.scope === 'place:1805860')!;
    expect(b).toMatchObject({ reader: 'onboard', enabled: true, committeeId: 1, chamberSlug: 'bloomington-common-council' });
  });

  it('has Monroe County on its own reader, disabled, with its unverified seat keys listed', () => {
    const c = cities.find((x) => x.scope === 'county:18105')!;
    expect(c).toMatchObject({ reader: COUNTY_READER, slug: 'monroe-county-in', enabled: false });
    expect(c.listUrl).toBe('https://www.in.gov/counties/monroe/Departments/council/county-council-meeting-minutes');
    expect(c.unverified).toEqual(['chamberSlug', 'seatPositionName']);
  });
});
