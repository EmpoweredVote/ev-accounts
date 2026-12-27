import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { baseUrl, fileName, findPassages, groupDocuments, parseMeetingList, readBoardDocs, searchParts, selectDocuments, textVariants, withReadDate, type StoredRow } from './localDocuments.js';

const row = (o: Partial<StoredRow>): StoredRow => ({
  kind: 'minutes', source_url: 'https://x.gov/meetingFiles/1/download', sha256: 'a'.repeat(64),
  storage_path: 'place-1/minutes/a.pdf', vote_date: null, current: true, fetched_at: '2026-11-26', ...o,
});

describe('groupDocuments', () => {
  it('joins a PDF and its text copy into one document, reads the text, and shares the vote date', () => {
    const docs = groupDocuments([
      row({ vote_date: '2025-03-05' }),
      row({ source_url: 'https://x.gov/meetingFiles/1/download#ocr-text', storage_path: 'place-1/minutes/b.txt', sha256: 'b'.repeat(64) }),
    ], new Map());
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ url: 'https://x.gov/meetingFiles/1/download', readPath: 'place-1/minutes/b.txt', date: '2025-03-05', dateFrom: 'vote' });
  });
  it('keeps different kinds at one address apart', () => {
    expect(groupDocuments([row({}), row({ kind: 'item_text', storage_path: 't.txt' })], new Map())).toHaveLength(2);
  });
  it('takes the date from the meeting list when no vote dates it, and says so', () => {
    const [d] = groupDocuments([row({})], new Map([['https://x.gov/meetingFiles/1/download', '2024-01-10']]));
    expect(d).toMatchObject({ date: '2024-01-10', dateFrom: 'meeting list' });
  });
  it('leaves the date empty when nothing gives one', () => {
    expect(groupDocuments([row({})], new Map())[0]).toMatchObject({ date: null, dateFrom: null });
  });
});

describe('selectDocuments', () => {
  const docs = groupDocuments([
    row({ source_url: 'u1', vote_date: '2024-01-10' }), row({ source_url: 'u2', vote_date: '2025-01-10' }),
    row({ source_url: 'u3' }), row({ source_url: 'u4', kind: 'packet', vote_date: '2025-01-10' }),
  ], new Map());
  it('keeps both ends of the range and never hides an undated document', () => {
    const r = selectDocuments(docs, { from: '2024-01-10', to: '2024-12-31' });
    expect(r.dated.map((d) => d.url)).toEqual(['u1']);
    expect(r.undated.map((d) => d.url)).toEqual(['u3']);
  });
  it('filters by kind', () => {
    const r = selectDocuments(docs, { kind: 'packet' });
    expect(r.dated.map((d) => d.url)).toEqual(['u4']);
    expect(r.undated).toEqual([]);
  });
});

describe('findPassages', () => {
  it('finds a phrase across line breaks and any case, and counts every hit', () => {
    const r = findPassages('Moved by\n Councilmember PIEDMONT-\nSmith. Then rent  control passed. Rent\ncontrol again.', 'rent control', 20);
    expect(r.count).toBe(2);
    expect(r.passages[0]).toContain('rent control passed');
  });
  it('treats the phrase as plain text, not a pattern', () => {
    expect(findPassages('Ordinance 2025x01', '2025.01', 10).count).toBe(0);
    expect(findPassages('Ordinance 2025.01', '2025.01', 10).count).toBe(1);
  });
});

describe('parseMeetingList / baseUrl', () => {
  it('reads date by address, skipping comments and the header', () => {
    const m = parseMeetingList('# note\ndate\ttype\tfile_id\turl\tmeeting\n2024-01-10\tpacket\t1\thttps://x/1\tRegular\n');
    expect([...m]).toEqual([['https://x/1', '2024-01-10']]);
  });
  it('refuses a malformed row instead of dropping it', () => {
    expect(() => parseMeetingList('date\ttype\tfile_id\turl\tmeeting\nJan 10\tpacket\t1\thttps://x/1\tR\n')).toThrow(/line 2/);
  });
  it('cuts only the copy marker', () => {
    expect(baseUrl('https://x/a?open&id=1#ocr-text')).toBe('https://x/a?open&id=1');
  });
});

// Each of these once made the tool answer "our copies do not show it" for text we hold (review of PR #2653).
describe('text we hold is found', () => {
  it('finds an ordinary word split at a line end, and a hyphenated name with or without its hyphen', () => {
    expect(findPassages('rent stabili-\nzation plan', 'rent stabilization').count).toBe(1);
    for (const text of ['Piedmont-Smith', 'Piedmont-\nSmith', 'PiedmontSmith', 'Piedmont Smith']) expect(findPassages(text, 'Piedmont-Smith').count, text).toBe(1);
  });
  it('treats curly and straight quotation marks, and every dash, alike', () => {
    expect(findPassages('the Governor\u2019s \u201cExecutive\u201d Orders 2020\u201321', 'Governor\'s "Executive" Orders 2020-21').count).toBe(1);
  });
  it('counts one place once when several spellings match it', () => {
    expect(findPassages('Piedmont-Smith and Piedmont-Smith', 'Piedmont-Smith').count).toBe(2);
  });
  it('finds a phrase that wraps beside the margin column of two-column minutes', () => {
    const text = readFileSync(new URL('../../src/lib/localRecord/onboard/__fixtures__/minutes/2021-04-07.txt', import.meta.url), 'utf8');
    expect(findPassages(text, 'Isabel Piedmont-Smith').count).toBe(0); // the raw layout text does break it
    const parts = [{ label: null, text, variants: textVariants(text) }];
    expect(searchParts(parts, 'Isabel Piedmont-Smith').count).toBeGreaterThan(0);
    expect(searchParts(parts, 'ROLL CALL').count).toBeGreaterThan(0); // margin headings are still searched
  });
});

it('prints no control characters', () => {
  expect(findPassages('rent\u0000 \u0001control', 'rent control').passages[0]).toBe('rent control');
});

describe('readBoardDocs', () => {
  const bundle = { kind: 'boarddocs-meeting' as const, site: 's', meetingId: 'm', date: '2026-10-27', name: 'Regular',
    minutesHtml: '<p><b>collective</b>&nbsp;bargaining</p><p>Vote</p>', agendaHtml: '<div>Approve &amp; adopt</div>' };
  it('reads the words, not the markup, and keeps the agenda apart from the minutes', () => {
    const r = readBoardDocs(bundle);
    expect(r.date).toBe('2026-10-27');
    expect(searchParts(r.parts, 'collective bargaining').passages[0]).not.toMatch(/agenda/);
    expect(searchParts(r.parts, 'approve & adopt').passages[0]).toMatch(/^\[agenda/);
    expect(r.parts.map((p) => p.text).join()).not.toMatch(/[<>]|&nbsp;/);
  });
});

describe('copies and dates', () => {
  const U = 'https://x.gov/meetingFiles/1/download';
  it('reads the new PDF, not the text made from the old one, once the file changed', () => {
    const text = row({ source_url: `${U}#inventory-text`, storage_path: 't.txt', fetched_at: '2026-11-26' });
    const oldPdf = row({ storage_path: 'old.pdf', current: false, fetched_at: '2026-11-26' });
    const newPdf = row({ storage_path: 'new.pdf', fetched_at: '2026-12-20' });
    expect(groupDocuments([text, oldPdf, newPdf], new Map())[0].readPath).toBe('new.pdf');
    // Fetched later but never changed: the text still belongs to it.
    expect(groupDocuments([text, newPdf], new Map())[0].readPath).toBe('t.txt');
  });
  it('keeps the vote date of an older copy after the file changed', () => {
    const [d] = groupDocuments([row({ current: false, vote_date: '2025-03-05', storage_path: 'old.pdf' }), row({ storage_path: 'new.pdf' })], new Map());
    expect(d).toMatchObject({ date: '2025-03-05', readPath: 'new.pdf' });
  });
  it('a date read from the document fills a gap and never replaces a known date', () => {
    const [none] = groupDocuments([row({})], new Map());
    expect(withReadDate(none, '2026-12-09')).toMatchObject({ date: '2026-12-09', dateFrom: 'document text' });
    const [known] = groupDocuments([row({ vote_date: '2025-03-05' })], new Map());
    expect(withReadDate(known, '2026-12-09')).toMatchObject({ date: '2025-03-05', dateFrom: 'vote' });
  });
  it('gives the same bytes at two addresses two file names', () => {
    const [a, b] = groupDocuments([row({ source_url: 'u1' }), row({ source_url: 'u2' })], new Map());
    expect(fileName(a)).not.toBe(fileName(b));
  });
});
