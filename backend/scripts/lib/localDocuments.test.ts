import { describe, expect, it } from 'vitest';
import { baseUrl, findPassages, groupDocuments, parseMeetingList, selectDocuments, type StoredRow } from './localDocuments.js';

const row = (o: Partial<StoredRow>): StoredRow => ({
  kind: 'minutes', source_url: 'https://x.gov/meetingFiles/1/download', sha256: 'a'.repeat(64),
  storage_path: 'place-1/minutes/a.pdf', vote_date: null, ...o,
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
