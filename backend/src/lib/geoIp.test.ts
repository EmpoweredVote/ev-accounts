import { describe, it, expect, vi, afterEach } from 'vitest';
import { REFRESH_CHECK_MS, coarseLocation, tidyCity, dbipUrl, loadGeoDatabase, lookupCoarseLocation, resetGeoDatabaseForTests } from './geoIp.js';

// ev-cto decision 0043: approximate visitor location, looked up on our own server in the DB-IP City Lite
// file. Only country, region and city ever leave this module: never latitude, longitude or the IP.

const DBIP_RECORD = {
  city: { names: { en: 'Bloomington' } },
  continent: { code: 'NA', names: { en: 'North America' } },
  country: { iso_code: 'US', names: { en: 'United States' } },
  location: { latitude: 39.1653, longitude: -86.5264 },
  subdivisions: [{ names: { en: 'Indiana' } }],
};

afterEach(() => resetGeoDatabaseForTests());

describe('coarseLocation', () => {
  it('keeps exactly country, region and city', () => {
    expect(coarseLocation(DBIP_RECORD)).toEqual({ country: 'US', region: 'Indiana', city: 'Bloomington' });
  });

  it('never carries latitude, longitude or anything else (positive control: the record has them)', () => {
    expect(DBIP_RECORD.location.latitude).toBeTypeOf('number');
    const out = coarseLocation(DBIP_RECORD);
    expect(Object.keys(out).sort()).toEqual(['city', 'country', 'region']);
    expect(JSON.stringify(out)).not.toMatch(/39\.16|86\.52|latitude|longitude/);
  });

  it('returns nulls for a missing record or missing parts', () => {
    expect(coarseLocation(null)).toEqual({ country: null, region: null, city: null });
    expect(coarseLocation({ country: { iso_code: 'CA' } })).toEqual({ country: 'CA', region: null, city: null });
  });
});

describe('lookupCoarseLocation', () => {
  it('returns nulls before the database has loaded', () => {
    expect(lookupCoarseLocation('129.79.1.1')).toEqual({ country: null, region: null, city: null });
  });

  it('returns nulls for a missing or private address without asking the database', () => {
    const get = vi.fn(() => DBIP_RECORD);
    resetGeoDatabaseForTests({ get });
    expect(lookupCoarseLocation(undefined)).toEqual({ country: null, region: null, city: null });
    expect(lookupCoarseLocation('10.0.0.5')).toEqual({ country: null, region: null, city: null });
    expect(lookupCoarseLocation('::1')).toEqual({ country: null, region: null, city: null });
    expect(get).not.toHaveBeenCalled();
  });

  it('looks up a public address, unwrapping an IPv4-mapped IPv6 form', () => {
    const get = vi.fn(() => DBIP_RECORD);
    resetGeoDatabaseForTests({ get });
    expect(lookupCoarseLocation('::ffff:129.79.1.1')).toEqual({ country: 'US', region: 'Indiana', city: 'Bloomington' });
    expect(get).toHaveBeenCalledWith('129.79.1.1');
  });

  it('returns nulls when the reader throws', () => {
    resetGeoDatabaseForTests({ get: () => { throw new Error('bad'); } });
    expect(lookupCoarseLocation('129.79.1.1')).toEqual({ country: null, region: null, city: null });
  });
});

describe('dbipUrl', () => {
  it('names the monthly DB-IP City Lite file', () => {
    expect(dbipUrl(new Date(Date.UTC(2026, 11, 4)))).toBe('https://download.db-ip.com/free/dbip-city-lite-2026-12.mmdb.gz');
    expect(dbipUrl(new Date(Date.UTC(2027, 0, 1)))).toBe('https://download.db-ip.com/free/dbip-city-lite-2027-01.mmdb.gz');
  });
});

describe('loadGeoDatabase', () => {
  it('falls back to the previous month when this month is not published yet, and keeps nulls on total failure', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response("nope", { status: 404 }));
    const ok = await loadGeoDatabase({ fetchImpl: fetchMock as unknown as typeof fetch, now: new Date(Date.UTC(2026, 11, 1)) });
    expect(ok).toBe(false);
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([
      'https://download.db-ip.com/free/dbip-city-lite-2026-12.mmdb.gz',
      'https://download.db-ip.com/free/dbip-city-lite-2026-11.mmdb.gz',
    ]);
    expect(lookupCoarseLocation('129.79.1.1')).toEqual({ country: null, region: null, city: null });
  });
});

describe('refresh timer', () => {
  it('stays under the 2^31-1 ms limit, past which Node fires setInterval every 1 ms', () => {
    expect(REFRESH_CHECK_MS).toBeLessThan(2 ** 31 - 1);
  });
});

describe('loadGeoDatabase concurrency', () => {
  it('shares one download between overlapping callers', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const fetchMock = vi.fn(async (_url: string) => { await gate; return new Response('nope', { status: 404 }); });
    const opts = { fetchImpl: fetchMock as unknown as typeof fetch, now: new Date(Date.UTC(2026, 11, 4)) };
    const a = loadGeoDatabase(opts);
    const b = loadGeoDatabase(opts);
    release();
    await Promise.all([a, b]);
    expect(fetchMock).toHaveBeenCalledTimes(2); // this month + last month, once — not four times
  });
});

describe('tidyCity — one spelling per city, never finer than a city', () => {
  // Every input below is a real value from the DB-IP City Lite file, December 2026.
  const cases: Array<[string, string]> = [
    ['Chicago (West Loop)', 'Chicago'],
    ['Indianapolis (Mile Square)', 'Indianapolis'],
    ['Washington D.C. (Northwest Washington)', 'Washington'],
    ['Washington D.C.', 'Washington'],
    ['Indpls', 'Indianapolis'],
    ['St Louis', 'St. Louis'],
    ['Saint Paul', 'St. Paul'],
    ['Port Saint Lucie', 'Port St. Lucie'],
    ['Lake Saint Louis', 'Lake St. Louis'],
    ['St. Johns', 'St. Johns'],
    ['Mt. Pleasant', 'Mount Pleasant'],
    ['Mt Pleasant', 'Mount Pleasant'],
    ['Ft. Pierce', 'Fort Pierce'],
    ['Ft Campbell', 'Fort Campbell'],
    ['Madison Hts', 'Madison Heights'],
    ['N Lauderdale', 'North Lauderdale'],
    ['N Kingstown', 'North Kingstown'],
    ['Highland Vlg', 'Highland Village'],
    ['Pagosa Spgs', 'Pagosa Springs'],
    ['Strawberry Pt', 'Strawberry Point'],
    ['Monroe Twp', 'Monroe Township'],
    ['Lakewood Rch', 'Lakewood Ranch'],
    ['Bloomington', 'Bloomington'],
    ['Kīhei', 'Kīhei'],
    ['Stamford', 'Stamford'],
  ];
  it.each(cases)('%s → %s', (input, expected) => {
    expect(tidyCity(input, 'US')).toBe(expected);
  });

  it('maps the District of Columbia used as a city to Washington', () => {
    expect(tidyCity('District of Columbia', 'US')).toBe('Washington');
  });

  it('leaves non-US cities alone apart from the bracketed neighbourhood', () => {
    expect(tidyCity('St Albans', 'GB')).toBe('St Albans');
    expect(tidyCity('Paris (Le Marais)', 'FR')).toBe('Paris');
  });

  it('returns null for empty input', () => {
    expect(tidyCity(null, 'US')).toBeNull();
    expect(tidyCity('  ', 'US')).toBeNull();
    expect(tidyCity('(Downtown)', 'US')).toBeNull();
  });

  it('coarseLocation applies it', () => {
    expect(coarseLocation({ country: { iso_code: 'US' }, subdivisions: [{ names: { en: 'Indiana' } }], city: { names: { en: 'Indpls' } } }))
      .toEqual({ country: 'US', region: 'Indiana', city: 'Indianapolis' });
  });
});
