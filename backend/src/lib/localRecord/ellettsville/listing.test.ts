// The document-center listing, against page 1 of the Town Council "Minutes" category as served 2026-12-13. Expected
// values were read off the page by hand (25 rows: 24 council minutes and one Redevelopment Commission file).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fetchEllettsvilleFile, fetchListing } from './fetch.js';
import { ITEM_URL, listingPageUrl, meetingsToRead, parseListingPage, titleDate } from './listing.js';

const PAGE = readFileSync(new URL('./__fixtures__/minutes-list-p1-2026-12-13.html', import.meta.url), 'utf8');
const LIST = 'https://ellettsville.in.us/egov/apps/document/center.egov?view=browse&eGov_searchType=12&eGov_searchDepartment=11';

describe('titleDate', () => {
  it('reads both title forms the clerk uses', () => {
    expect(titleDate('Town Council Meeting Minutes 03-23-26')).toBe('2026-03-23');
    expect(titleDate('Town Council Meeting Minutes July 24, 2023')).toBe('2023-07-24');
    expect(titleDate('Town Council Meeting Minutes Sept 26, 2022')).toBe('2022-09-26');
    expect(titleDate('Town Council Meeting Minutes')).toBeNull();
  });
});

describe('parseListingPage', () => {
  const rows = parseListingPage(PAGE);
  it('reads all 25 rows with id, title, posted date and meeting date', () => {
    expect(rows).toHaveLength(25);
    expect(rows[0]).toEqual({ id: '1703', title: 'Town Council Meeting Minutes 03-23-26', posted: '2026-05-14', date: '2026-03-23', url: `${ITEM_URL}1703` });
    // Posted nine months after the meeting: the list is ordered by posting, not by meeting.
    expect(rows.find((r) => r.id === '1528')).toMatchObject({ posted: '2025-07-24', date: '2024-10-28' });
  });
});

describe('meetingsToRead', () => {
  const rows = parseListingPage(PAGE);
  it('keeps the council minutes from fromDate: 8 of 2026 and 11 of 2025; drops the Redevelopment Commission file', () => {
    const r = meetingsToRead(rows, '2025-01-01');
    expect(r.meetings).toHaveLength(19);
    expect(r.meetings.map((m) => m.date)).not.toContain('2024-10-28');
    expect(r.meetings.some((m) => /Redevelopment/.test(m.title))).toBe(false);
    expect(r.conflicts).toEqual([]);
    expect(r.undated).toEqual([]);
  });
  it('control: a second file for one date is a conflict and neither is read', () => {
    const dup = [...rows, { ...rows[0], id: '9999', url: `${ITEM_URL}9999` }];
    const r = meetingsToRead(dup, '2025-01-01');
    expect(r.conflicts).toEqual([{ date: '2026-03-23', urls: [`${ITEM_URL}1703`, `${ITEM_URL}9999`] }]);
    expect(r.meetings.map((m) => m.date)).not.toContain('2026-03-23');
  });
  it('control: a council title with no readable date is listed as undated', () => {
    const r = meetingsToRead([...rows, { ...rows[0], id: '9998', title: 'Town Council Meeting Minutes', date: null }], '2025-01-01');
    expect(r.undated.map((f) => f.id)).toEqual(['9998']);
  });
});

describe('fetchListing', () => {
  it('stops at the first page whose rows are all posted before stopBefore', async () => {
    const asked: string[] = [];
    const older = PAGE.replace(/>\d{2}\/\d{2}\/20(2[4-6])</g, '>01/01/2020<').replace(/id=(\d+)/g, 'id=8$1');
    const got = await fetchListing(LIST, '2024-01-01', async (u) => {
      asked.push(u);
      return asked.length === 1 ? PAGE : older;
    });
    expect(asked).toEqual([listingPageUrl(LIST, 1), listingPageUrl(LIST, 2)]);
    expect(got).toHaveLength(50);
  });
  it('stops when a page repeats the one before (the site serves the last page again past the end)', async () => {
    let n = 0;
    const got = await fetchListing(LIST, '2024-01-01', async () => (n++, PAGE));
    expect(n).toBe(2);
    expect(got).toHaveLength(25);
  });
});

describe('fetchEllettsvilleFile', () => {
  it('refuses another host and a non-PDF body served as HTTP 200', async () => {
    await expect(fetchEllettsvilleFile('https://example.com/x.pdf')).rejects.toThrow(/refused/);
    const html = (async () => new Response('<html>error</html>', { status: 200 })) as unknown as typeof fetch;
    await expect(fetchEllettsvilleFile(`${ITEM_URL}1`, { fetch: html })).rejects.toThrow(/not a PDF/);
  });
});
