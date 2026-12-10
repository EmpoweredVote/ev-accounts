import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { NameFile, TermSpan } from '../names.js';
import { meetingsToRead, parseMinutesListing } from './listing.js';
import { recordingStore, type RecordingStore } from './recordingStore.js';
import { runCounty, type CountyDeps } from './run.js';

const fx = (n: string) => new URL(`./__fixtures__/${n}`, import.meta.url);
const PAGE = readFileSync(fx('minutes-list-2026-12-10.html'), 'utf8');
const LIST_URL = 'https://www.in.gov/counties/monroe/Departments/council/county-council-meeting-minutes';
const CITY = { scope: 'county:18105', slug: 'monroe-county-in', listUrl: LIST_URL };
const TEXT: Record<string, string> = Object.fromEntries(
  ['2026-05-12', '2026-05-26', '2026-06-23', '2026-07-14', '2026-07-28'].map((d) => [d, readFileSync(fx(`${d}.txt`), 'utf8')]),
);
// The 15-page copier scan of 2026-08-25: pdftotext gives one form feed per page and nothing else.
const SCAN = readFileSync(fx('2026-08-25-scanned.txt'), 'utf8');
const SCAN_SHA = createHash('sha256').update(new TextEncoder().encode('%PDF-stub scan')).digest('hex');
const urlOf = (date: string) => meetingsToRead(parseMinutesListing(PAGE).entries).meetings.find((m) => m.date === date)!.url;

const KEYS = ['Crossley', 'Iversen', 'Deckard', 'Feitl', 'Hawk', 'Henry', 'Wiltz'];
const FULL: Record<string, string> = {
  Crossley: 'Jennifer Crossley', Iversen: 'Peter Iversen', Deckard: 'Trent Deckard', Feitl: 'Liz Feitl', Hawk: 'Marty Hawk',
  Henry: 'David G. Henry', Wiltz: 'Kate Wiltz',
};
const names = (skip?: string, idOf = (k: string) => `p-${k.toLowerCase()}`): NameFile => ({
  city: 'county:18105',
  members: KEYS.filter((k) => k !== skip).map((k) => ({ politicianId: idOf(k), onboardId: null, variants: [FULL[k], k] })),
});
const terms: TermSpan[] = KEYS.map((k) => ({ politicianId: `p-${k.toLowerCase()}`, start: '2025-01-01', end: null }));

/** Bytes stand for a file; the stub pdfText maps them back to that file's text (a scan has only form feeds). */
const bytesFor = (key: string) => new TextEncoder().encode(`%PDF-stub ${key}`);
function deps(over: Partial<CountyDeps> = {}, files: Record<string, string> = {}): CountyDeps & { fetched: string[] } {
  const fetched: string[] = [];
  const byUrl: Record<string, string> = {
    [urlOf('2026-05-12')]: '2026-05-12', [urlOf('2026-05-26')]: '2026-05-26', [urlOf('2026-06-23')]: '2026-06-23',
    [urlOf('2026-07-14')]: '2026-07-14', [urlOf('2026-07-28')]: '2026-07-28', [urlOf('2026-08-25')]: 'scan',
    [urlOf('2026-08-11')]: 'scan-11', ...files,
  };
  return {
    fetched,
    fetchListing: async () => PAGE,
    fetchFile: async (url) => {
      fetched.push(url);
      const key = byUrl[url];
      if (!key) throw new Error(`no stub for ${url}`);
      return bytesFor(key);
    },
    pdfText: async (bytes) => {
      const key = new TextDecoder().decode(bytes).replace('%PDF-stub ', '');
      const text = key.startsWith('scan') ? SCAN : (TEXT[key.replace(/~.*$/, '')] ?? '').replace('Hawk             No\n', key.endsWith('~edited') ? 'Hawk             Yes\n' : 'Hawk             No\n');
      return { text, pageCount: text.split('\f').length - 1 };
    },
    names: names(),
    terms,
    ...over,
  };
}
const NOW = new Date('2026-09-01T12:00:00Z');
const run = (store: RecordingStore, d: CountyDeps, only: string[], now = NOW, runId = 'run-1') =>
  runCounty(store, CITY, runId, now, d, { only });

describe('runCounty with the recording store', () => {
  it('a digital meeting: every roll call confirmed, one vote row per member (07-14: 13 x 7)', async () => {
    const store = recordingStore();
    const r = await run(store, deps(), ['2026-07-14']);
    expect(r.controlFailed).toBeNull();
    expect(r.meetings).toEqual([
      expect.objectContaining({ date: '2026-07-14', status: 'read', rollCalls: 13, confirmed: 13, votes: 91, exceptions: [] }),
    ]);
    const rc = [...store.rollCalls.values()].map((x) => x.rollCall);
    expect(rc).toHaveLength(13);
    const sixA = rc.find((x) => x.bill.number === '2026-07-14 item 6A')!;
    expect(sixA.externalVoteId).toBe('monroe-county-2026-07-14-item-6a-roll-call-01');
    expect(sixA.tally).toEqual({ yes: 6, no: 1, abstain: 0 });
    expect(sixA.votes.find((v) => v.politicianId === 'p-hawk')).toEqual({ politicianId: 'p-hawk', nameAsPrinted: 'Hawk', position: 'nay' });
    expect(sixA.bill.title).toBe('HEALTH DEPARTMENT, Lori Kelley');
  });

  it('each roll call is labelled from its motion, and the verbatim motion sentence is kept with the write', async () => {
    const store = recordingStore();
    await run(store, deps(), ['2026-07-14']);
    const rc = [...store.rollCalls.values()].map((x) => x.rollCall);
    const eightA = rc.find((x) => x.bill.number === '2026-07-14 item 8A')!;
    expect(eightA.question).toBe('Approve Resolution 2026-23B');
    expect(eightA.motion).toBe('Feitl moved to approve Resolution 2026-23B, Part 2 Approval of Tax Abatement for Scientia, LLC. Wiltz seconded.');
    expect(rc.find((x) => x.bill.number === '2026-07-14 item 6A')!.question).toBe('Vote on Health Department');
    expect(rc.filter((x) => /^Roll call/.test(x.question))).toEqual([]);
  });

  it('an agenda item with two roll calls gives one bill summary, holding both motions in order', async () => {
    const store = recordingStore();
    await run(store, deps(), ['2026-06-23']);
    const nineZ = [...store.rollCalls.values()].map((x) => x.rollCall).filter((x) => x.bill.number === '2026-06-23 item 9Z');
    expect(nineZ.map((x) => x.question)).toEqual(['Approve Resolution 2026-26', 'Approve Council Office request: additional appropriation of $47,123']);
    expect(new Set(nineZ.map((x) => x.bill.summary)).size).toBe(1);
    expect(nineZ[0].bill.summary.split('\n')).toEqual(nineZ.map((x) => x.motion));
  });

  it('a meeting whose masthead is not the seated council is not written: one roster exception, no roll call', async () => {
    // Feitl's term ends 2026-06-30 here, so on 2026-07-14 the masthead prints a member who is not seated.
    const ended = terms.map((t) => (t.politicianId === 'p-feitl' ? { ...t, end: '2026-06-30' } : t));
    const store = recordingStore();
    const r = await run(store, deps({ terms: ended }), ['2026-07-14']);
    expect(r.meetings).toEqual([expect.objectContaining({ date: '2026-07-14', status: 'blocked', reason: 'masthead is not the seated council', confirmed: 0 })]);
    expect(store.writes.filter((w) => w.kind === 'roll_call')).toEqual([]);
    expect([...store.exceptions.values()]).toEqual([
      expect.objectContaining({
        cause: 'not_seated', subject: '2026-07-14 roster',
        detail: expect.objectContaining({ countyCause: 'roster_mismatch', problems: ['Liz Feitl: printed in the masthead, but no term on 2026-07-14'] }),
      }),
    ]);
  });

  it('meetings on or after holdFrom are held: not downloaded, recorded once, nothing new on the next run', async () => {
    const store = recordingStore();
    const d = deps();
    const held = { ...CITY, holdFrom: '2026-07-01', holdReason: 'test hold' };
    const r = await runCounty(store, held, 'run-1', NOW, d, { only: ['2026-07-14', '2026-05-12'] });
    expect(r.meetings.map((m) => [m.date, m.status])).toEqual([['2026-07-14', 'held'], ['2026-05-12', 'read']]);
    expect(d.fetched).toEqual([urlOf('2026-05-12')]);
    expect([...store.exceptions.values()]).toEqual([
      expect.objectContaining({ cause: 'not_seated', subject: '2026-07-14 held', detail: { countyCause: 'held', holdFrom: '2026-07-01', reason: 'test hold' } }),
    ]);
    expect(r.exceptions).toEqual({ not_seated: 1 });
    const r2 = await runCounty(store, held, 'run-2', NOW, d, { only: ['2026-07-14'] });
    expect(r2.meetings[0].status).toBe('held');
    expect(r2.exceptions).toEqual({});
  });

  it('members out of the room get a row: absent when printed Not Present and not yet joined, not_voting after leaving', async () => {
    const store = recordingStore();
    await run(store, deps(), ['2026-05-12', '2026-07-28']);
    const all = [...store.rollCalls.values()].map((x) => x.rollCall);
    const first = all.find((x) => x.meetingDate === '2026-05-12' && x.questionOrder === 0)!;
    expect(first.votes.filter((v) => v.position === 'absent').map((v) => v.politicianId).sort()).toEqual(['p-crossley', 'p-deckard']);
    expect(first.notPresentCount).toBe(2);
    const eightN = all.find((x) => x.bill.number === '2026-07-28 item 8N')!;
    expect(eightN.votes.find((v) => v.politicianId === 'p-hawk')!.position).toBe('not_voting');
    expect(eightN.votes).toHaveLength(7);
  });

  it('a copier scan comes out as needs_ocr, never as a meeting with no votes, and writes no roll call', async () => {
    const store = recordingStore();
    const r = await run(store, deps(), ['2026-08-25']);
    expect(r.meetings).toEqual([expect.objectContaining({ date: '2026-08-25', status: 'needs_ocr', rollCalls: 0, confirmed: 0 })]);
    expect(store.writes.filter((w) => w.kind === 'roll_call')).toEqual([]);
    const ex = [...store.exceptions.values()];
    expect(ex).toEqual([
      expect.objectContaining({
        cause: 'unparsed_roll_call', subject: `needs OCR ${SCAN_SHA}`,
        detail: { countyCause: 'needs_ocr', sha256: SCAN_SHA, meetingDate: '2026-08-25', pages: 15, blankPages: 15 },
      }),
    ]);
    expect(r.exceptions).toEqual({ unparsed_roll_call: 1 });
  });

  it('digital minutes with a blank tail (an attachment with no text): read in full, and the tail recorded once by sha256', async () => {
    // The 2025-04-22 shape (14 text pages, then a 19-page slide deck with no text), built on 07-14: its 11 pages, then 15 blank.
    const tail = TEXT['2026-07-14'].replace(/\f*$/, '') + '\f'.repeat(16);
    const d = deps({ pdfText: async () => ({ text: tail, pageCount: 26 }) });
    const store = recordingStore();
    const r = await run(store, d, ['2026-07-14']);
    expect(r.meetings[0]).toMatchObject({ status: 'read', confirmed: 13 });
    const sha = createHash('sha256').update(bytesFor('2026-07-14')).digest('hex');
    expect([...store.exceptions.values()]).toEqual([
      expect.objectContaining({
        cause: 'unparsed_roll_call', subject: `blank pages after the minutes ${sha}`,
        detail: { countyCause: 'trailing_blank_pages', sha256: sha, meetingDate: '2026-07-14', pages: 26, leadingTextPages: 10, blankPages: 16 },
      }),
    ]);
    expect(r.exceptions).toEqual({ unparsed_roll_call: 1 });
  });

  it('a scan is recorded once per file (sha256): the same file under a new link raises nothing new', async () => {
    const store = recordingStore();
    await run(store, deps(), ['2026-08-25']);
    const moved = 'https://monroecounty99.sharepoint.com/:b:/s/Council/moved-copy-of-2026-08-25';
    const page2 = PAGE.replace(urlOf('2026-08-25'), moved);
    const r2 = await run(store, deps({ fetchListing: async () => page2 }, { [moved]: 'scan' }), ['2026-08-25'], NOW, 'run-2');
    expect(r2.meetings[0]).toMatchObject({ status: 'needs_ocr', url: moved });
    expect(r2.exceptions).toEqual({});
    expect([...store.exceptions.values()]).toHaveLength(1);
  });

  it('a different scanned file is a new record, even for the same meeting date', async () => {
    const store = recordingStore();
    await run(store, deps(), ['2026-08-25']);
    const other = 'https://monroecounty99.sharepoint.com/:b:/s/Council/rescan-of-2026-08-25';
    const page2 = PAGE.replace(urlOf('2026-08-25'), other);
    const r2 = await run(store, deps({ fetchListing: async () => page2 }, { [other]: 'scan-rescan' }), ['2026-08-25'], NOW, 'run-2');
    expect(r2.exceptions).toEqual({ unparsed_roll_call: 1 });
    expect([...store.exceptions.values()]).toHaveLength(2);
  });

  it('control: a scan whose page count is lost (text "" and 0 pages) is still not read as "no votes"', async () => {
    const store = recordingStore();
    const r = await run(store, deps({ pdfText: async () => ({ text: '', pageCount: 0 }) }), ['2026-08-25']);
    expect(r.meetings[0].status).toBe('needs_ocr');
    expect(r.meetings[0].rollCalls).toBe(0);
  });

  it('a second run over the same files writes nothing new and raises nothing new', async () => {
    const store = recordingStore();
    const d = deps();
    await run(store, d, ['2026-07-14', '2026-08-25']);
    const before = store.writes.length;
    const r2 = await run(store, d, ['2026-07-14', '2026-08-25'], NOW, 'run-2');
    expect(r2.controlFailed).toBeNull();
    expect(r2.exceptions).toEqual({});
    expect(r2.rollCallsConfirmed).toBe(0);
    expect(r2.meetings.map((m) => [m.date, m.status, m.reason])).toEqual([
      ['2026-08-25', 'needs_ocr', undefined],
      ['2026-07-14', 'skipped', 'already confirmed from this copy'],
    ]);
    // Only the repeat of the (unchanged) needs-OCR exception is written again.
    expect(store.writes.slice(before).map((w) => w.kind)).toEqual(['exception']);
  });

  it('a known file is not downloaded again once the meeting is older than 90 days', async () => {
    const store = recordingStore();
    const d = deps();
    await run(store, d, ['2026-07-14']);
    d.fetched.length = 0;
    const r2 = await run(store, d, ['2026-07-14'], new Date('2026-12-10T12:00:00Z'), 'run-2');
    expect(d.fetched).toEqual([]);
    expect(r2.meetings[0]).toMatchObject({ status: 'skipped', reason: 'already confirmed' });
  });

  it('a file replaced behind a known link: file_changed, nothing written, and the meeting stays blocked', async () => {
    const store = recordingStore();
    await run(store, deps(), ['2026-07-14']);
    const held = JSON.stringify([...store.rollCalls.values()]);
    const changed = deps({}, { [urlOf('2026-07-14')]: '2026-07-14~edited' });
    const r2 = await run(store, changed, ['2026-07-14'], NOW, 'run-2');
    expect(r2.meetings[0]).toMatchObject({ status: 'blocked', reason: 'the file behind a known link changed' });
    expect(r2.exceptions).toEqual({ file_changed: 1 });
    expect(JSON.stringify([...store.rollCalls.values()])).toBe(held);
    const r3 = await run(store, changed, ['2026-07-14'], NOW, 'run-3');
    expect(r3.meetings[0]).toMatchObject({ status: 'blocked', reason: 'an open file_changed exception: a person must look first' });
  });

  it('control re-read: when the names file changed under a confirmed meeting, the run writes nothing', async () => {
    const store = recordingStore();
    await run(store, deps(), ['2026-07-14']);
    const writes = store.writes.length;
    // Hawk's id changes: the saved copy now resolves to a different person than the stored votes.
    const moved = deps({ names: names(undefined, (k) => (k === 'Hawk' ? 'p-someone-else' : `p-${k.toLowerCase()}`)), terms: [...terms, { politicianId: 'p-someone-else', start: '2025-01-01', end: null }] });
    const r2 = await run(store, moved, ['2026-05-26'], NOW, 'run-2');
    expect(r2.controlFailed?.subject).toMatch(/^control 2026-07-14 doc-1$/);
    expect(r2.meetings).toEqual([]);
    expect(store.writes.length).toBe(writes);
  });

  it('a member missing from the names file: the roster check stops the whole meeting, and nothing is written', async () => {
    const store = recordingStore();
    const r = await run(store, deps({ names: names('Wiltz') }), ['2026-07-14']);
    expect(r.meetings[0]).toMatchObject({ status: 'blocked', rollCalls: 13, confirmed: 0 });
    expect(r.exceptions).toEqual({ not_seated: 1 });
    expect([...store.exceptions.values()][0].detail.problems).toEqual([
      'Kate Wiltz: printed in the masthead, but unknown_name: no listed variant matches "Kate Wiltz"',
    ]);
  });

  it('a check failure is stored under the closed cause list with the county cause in the detail', async () => {
    const store = recordingStore();
    const t = TEXT['2026-07-14'];
    const bad = t.replace('Motion Passed; 6-1; Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.', 'Motion Passed; 6-1; Majority [Wiltz]\n\nCrossley asked for a roll call vote on item 6B.');
    expect(bad).not.toBe(t);
    const d = deps({ pdfText: async () => ({ text: bad, pageCount: 11 }) });
    const r = await run(store, d, ['2026-07-14']);
    expect(r.meetings[0]).toMatchObject({ rollCalls: 13, confirmed: 12, exceptions: ['tally_mismatch (bracket_mismatch)'] });
  });

  it('two unsigned copies of one meeting on the page: an inventory exception, and that meeting is not read', async () => {
    const link =
      '<p><strong><a href="https://monroecounty99.sharepoint.com/:b:/s/TSDHelpdesk/IQAcMVcJbIzmS49hQWMBtCbSAXyPkCCmYRczEqWUafQ3pZg?e=nlhGcr" target="_blank" rel="noopener">2026-07-28 Council Meeting Minutes</a></strong></p>';
    const page = PAGE.replace(link, link + '<p><a href="https://monroecounty99.sharepoint.com/:b:/s/X/TWIN?e=1">2026-07-28 Council Meeting Minutes</a></p>');
    expect(page).not.toBe(PAGE);
    const store = recordingStore();
    const r = await run(store, deps({ fetchListing: async () => page }), ['2026-07-28']);
    expect(r.meetings).toEqual([]);
    expect(r.exceptions).toEqual({ inventory_disagrees: 1 });
  });
});
