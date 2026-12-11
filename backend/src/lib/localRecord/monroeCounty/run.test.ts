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
  // Henry's "David Henry" as names.json lists it: the attendance list prints that form, and a scan's names must resolve.
  members: KEYS.filter((k) => k !== skip).map((k) => ({ politicianId: idOf(k), onboardId: null, variants: k === 'Henry' ? [FULL[k], 'David Henry', k] : [FULL[k], k] })),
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

/** Replace the first occurrence, and refuse a replacement that did not apply (a tamper that did not apply proves nothing). */
function once(text: string, from: string, to: string): string {
  if (!text.includes(from)) throw new Error(`tamper target not found: ${JSON.stringify(from)}`);
  return text.replace(from, to);
}

describe('runCounty: scans read by OCR', () => {
  const ENGINE = { name: 'tesseract.js', version: '7.0.0', core: '7.0.0 simd-lstm', model: 'eng 4.0.0_best_int', dpi: 300, mastheadDpi: 600 };
  const keyOf = (bytes: Uint8Array) => new TextDecoder().decode(bytes).replace('%PDF-stub ', '');
  // The OCR stub stands in for ocrPdf: 'scan-ok' reads as the clean 07-14 text, 'scan-bad' as that text with one
  // bracket name changed, 'scan-bad2' with a different one. Anything else reads as nothing.
  const OCR: Record<string, string> = {
    'scan-ok': TEXT['2026-07-14'],
    'scan-bad': TEXT['2026-07-14'].replace('Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.', 'Majority [Wiltz]\n\nCrossley asked for a roll call vote on item 6B.'),
    'scan-bad2': TEXT['2026-07-14'].replace('Majority [Hawk]\n\nCrossley asked for a roll call vote on item 6B.', 'Majority [Henry]\n\nCrossley asked for a roll call vote on item 6B.'),
    // An attendance name two edits from every seated member: the header did not read, so nothing is written.
    'scan-hdr': once(TEXT['2026-07-14'], 'In Person – Kate Wiltz', 'In Person – Kate Wxltq'),
    // A junk line inside an otherwise complete attendance list: every roll call would pass its own checks, so only the
    // header condition can refuse this file.
    'scan-hdr2': once(TEXT['2026-07-14'], 'In Person – Kate Wiltz\n', 'In Person – Kate Wiltz\nln Persan ~ ~\n'),
    // A vote-looking line left unread inside 8A: 8A alone is refused.
    'scan-span': once(TEXT['2026-07-14'], 'A.      LEGAL DEPARTMENT – 5:35 PM\n', 'A.      LEGAL DEPARTMENT – 5:35 PM\nMotion carried.\n'),
    // A sentence about a member leaving, unread, after 8A's result: every later roll call is refused.
    'scan-note': once(TEXT['2026-07-14'], 'Motion Passed; 7-0; Unanimous\n\n<><><><><><><><><><><><>\n\nB.      RECORDER’S OFFICE – 5:42 PM',
      'Motion Passed; 7-0; Unanimous\nHawk stepped out of the meeting at 5:40 PM.\n\n<><><><><><><><><><><><>\n\nB.      RECORDER’S OFFICE – 5:42 PM'),
    // Heading 8B misread as section "8.": 8A (the heading after it is out of order), 8B (filed under a heading out of
    // order) and 8C (its heading does not follow) are refused; 8D on is sound again.
    'scan-order': once(TEXT['2026-07-14'], 'B.      RECORDER’S OFFICE – 5:42 PM', '8.      RECORDER’S OFFICE – 5:42 PM'),
    // One-glyph OCR slips in Feitl's name, in the masthead, the attendance list and a roll-call line: all read.
    'scan-feit': once(once(once(TEXT['2026-07-14'], 'Liz Feitl\n', 'Liz Feit!\n'), 'In Person – Liz Feitl', 'In Person – Liz Feit'), 'Feitl            Yes\n', 'Feit!            Yes\n'),
    // Control: the roll-call slip two edits away ("Fextz"): that roll call alone is refused.
    'scan-feit2': once(TEXT['2026-07-14'], 'Feitl            Yes\n', 'Fextz            Yes\n'),
  };
  // 'copier' files carry a text layer (the copier's own OCR): pdfText returns the 07-14 text with Hawk's vote
  // flipped, so a run that trusted the layer would store a wrong vote.
  const COPIER_LAYER = TEXT['2026-07-14'].replace('Hawk             No\n', 'Hawk             Yes\n');
  let ocrCalls = 0;
  const ocrDeps = (file: string, over: Partial<CountyDeps> = {}) =>
    deps(
      {
        detectScan: async (b) => ({ scan: keyOf(b).startsWith('scan') || keyOf(b).startsWith('copier'), pages: 11, imagePages: [] }),
        ocrText: async (b) => {
          ocrCalls++;
          const k = keyOf(b).replace(/^copier-/, 'scan-');
          const text = OCR[k] ?? '';
          return { text, pageCount: 11, pages: [{ page: 1, words: 100, meanConfidence: 91.5, droppedLeftOfMargin: 0, droppedSpecks: 0 }], engine: ENGINE, ms: 1 };
        },
        pdfText: async (b) => (keyOf(b).startsWith('copier') ? { text: COPIER_LAYER, pageCount: 11 } : { text: '\f'.repeat(11), pageCount: 11 }),
        ...over,
      },
      { [urlOf('2026-07-14')]: file },
    );

  it('a clean scan is read like a digital file: every roll call written, text source ocr, OCR text saved beside it', async () => {
    const store = recordingStore();
    const r = await run(store, ocrDeps('scan-ok'), ['2026-07-14']);
    expect(r.meetings).toEqual([expect.objectContaining({ date: '2026-07-14', status: 'read', textSource: 'ocr', rollCalls: 13, confirmed: 13, votes: 91, exceptions: [] })]);
    const docs = store.writes.filter((w) => w.kind === 'document');
    expect(docs.map((w) => [w.url, (w as { contentType?: string }).contentType])).toEqual([
      [urlOf('2026-07-14'), undefined],
      [`${urlOf('2026-07-14')}#ocr-text`, 'text/plain'],
    ]);
    // Votes hang off the PDF, not the OCR text copy.
    const pdfId = store.documents.find((d) => d.url === urlOf('2026-07-14'))!.id;
    expect(new Set([...store.rollCalls.values()].map((x) => x.documentId))).toEqual(new Set([pdfId]));
    expect(r.exceptions).toEqual({});
  });

  it('the OCR text copy names the file, its sha256 and the engine, then holds exactly the text the parser read', async () => {
    const store = recordingStore();
    await run(store, ocrDeps('scan-ok'), ['2026-07-14']);
    const sha = createHash('sha256').update(bytesFor('scan-ok')).digest('hex');
    const copy = store.documents.find((d) => d.url.endsWith('#ocr-text'))!;
    const text = new TextDecoder().decode(copy.bytes);
    expect(text).toContain(`source_url: ${urlOf('2026-07-14')}`);
    expect(text).toContain(`source_sha256: ${sha}`);
    expect(text).toContain('engine: tesseract.js 7.0.0 (core 7.0.0 simd-lstm), model eng 4.0.0_best_int, 300 dpi (masthead at 600 dpi)');
    expect(text.endsWith(TEXT['2026-07-14'])).toBe(true);
  });

  it('a roll call failing its own checks is refused on its own: the other 12 are written, it is its own exception', async () => {
    const store = recordingStore();
    const r = await run(store, ocrDeps('scan-bad'), ['2026-07-14']);
    expect(r.meetings).toEqual([expect.objectContaining({ status: 'ocr_partial', textSource: 'ocr', rollCalls: 13, confirmed: 12, votes: 84 })]);
    expect([...store.rollCalls.keys()]).not.toContain('monroe-county-2026-07-14-item-6a-roll-call-01');
    const sha = createHash('sha256').update(bytesFor('scan-bad')).digest('hex');
    const ex = [...store.exceptions.values()];
    expect(ex).toEqual([
      expect.objectContaining({
        cause: 'unparsed_roll_call', subject: `OCR roll call not clean ${sha} monroe-county-2026-07-14-item-6a-roll-call-01`,
        detail: expect.objectContaining({ countyCause: 'ocr_roll_call', sha256: sha, meetingDate: '2026-07-14', causes: { bracket_mismatch: 1 } }),
      }),
    ]);
    expect(r.exceptions).toEqual({ unparsed_roll_call: 1 });
    expect(store.documents.some((d) => d.url.endsWith('#ocr-text'))).toBe(true);
  });

  it('a header that does not read writes nothing of the file: one exception by sha256 (an attendance name two edits away)', async () => {
    const store = recordingStore();
    const r = await run(store, ocrDeps('scan-hdr'), ['2026-07-14']);
    expect(r.meetings[0]).toMatchObject({ status: 'ocr_unclean', confirmed: 0 });
    expect(store.writes.filter((w) => w.kind === 'roll_call')).toEqual([]);
    const sha = createHash('sha256').update(bytesFor('scan-hdr')).digest('hex');
    const ex = [...store.exceptions.values()];
    expect(ex.map((e) => e.subject)).toEqual([`OCR not clean ${sha}`]);
    expect(ex[0].detail.causes).toEqual({ header_unread: 1 });
    expect(JSON.stringify(ex[0].detail.problems)).toContain('Kate Wxltq');
    // Control: the same file with the name as printed writes all 13 (scan-ok, above).
  });

  it('a header line left unread refuses the whole file even when every roll call passes its own checks', async () => {
    const store = recordingStore();
    const r = await run(store, ocrDeps('scan-hdr2'), ['2026-07-14']);
    expect(r.meetings[0]).toMatchObject({ status: 'ocr_unclean', rollCalls: 13, confirmed: 0 });
    const ex = [...store.exceptions.values()];
    expect(ex).toHaveLength(1);
    expect(ex[0].detail.causes).toEqual({ header_unread: 1 });
  });

  it('a vote-looking line left unread under a heading refuses the roll call under that heading, and only it', async () => {
    const store = recordingStore();
    const r = await run(store, ocrDeps('scan-span'), ['2026-07-14']);
    expect(r.meetings[0]).toMatchObject({ status: 'ocr_partial', rollCalls: 13, confirmed: 12 });
    const refused = [...store.exceptions.values()].filter((e) => e.subject.startsWith('OCR roll call not clean'));
    expect(refused.map((e) => e.detail.rollCall)).toEqual(['monroe-county-2026-07-14-item-8a-roll-call-01']);
    expect(refused[0].detail.causes).toEqual({ unparsed: 1 });
  });

  it('a heading out of order refuses the roll calls on either side of it, and only those', async () => {
    const store = recordingStore();
    const r = await run(store, ocrDeps('scan-order'), ['2026-07-14']);
    expect(r.meetings[0]).toMatchObject({ status: 'ocr_partial', rollCalls: 13, confirmed: 10 });
    const refused = [...store.exceptions.values()].filter((e) => e.subject.startsWith('OCR roll call not clean'));
    expect(refused.map((e) => e.detail.rollCall)).toEqual([
      'monroe-county-2026-07-14-item-8a-roll-call-01', 'monroe-county-2026-07-14-item-8-roll-call-01', 'monroe-county-2026-07-14-item-8c-roll-call-01',
    ]);
    expect(refused.map((e) => Object.keys(e.detail.causes as Record<string, number>))).toEqual([['agenda_order'], ['agenda_order'], ['agenda_order']]);
  });

  it('an unread sentence about a member leaving refuses every roll call after it, and none before', async () => {
    const store = recordingStore();
    const r = await run(store, ocrDeps('scan-note'), ['2026-07-14']);
    expect(r.meetings[0]).toMatchObject({ status: 'ocr_partial', rollCalls: 13, confirmed: 6 });
    expect([...store.rollCalls.values()].map((x) => x.rollCall.bill.number.replace('2026-07-14 item ', ''))).toEqual(['3', '6A', '6B', '7A', '7B', '8A']);
  });

  it('closed-list names: one-glyph slips of a seated member are read as that member, and the text copy lists them', async () => {
    const store = recordingStore();
    const r = await run(store, ocrDeps('scan-feit'), ['2026-07-14']);
    expect(r.meetings[0]).toMatchObject({ status: 'read', confirmed: 13, votes: 91 });
    const three = [...store.rollCalls.values()].map((x) => x.rollCall).find((x) => x.bill.number === '2026-07-14 item 3')!;
    expect(three.votes.find((v) => v.politicianId === 'p-feitl')).toEqual({ politicianId: 'p-feitl', nameAsPrinted: 'Feitl', position: 'yea' });
    const copy = new TextDecoder().decode(store.documents.find((d) => d.url.endsWith('#ocr-text'))!.bytes);
    expect(copy).toMatch(/name_reads \(closed list, edit distance 1\): line 4 masthead "Liz Feit!" -> "Liz Feitl"; line 20 attendance "Liz Feit" -> "Liz Feitl"; line 50 vote "Feit!" -> "Feitl"/);
    // Control: two edits away, the line is refused and so is its roll call (unknown_name), never read as Feitl.
    const store2 = recordingStore();
    const r2 = await run(store2, ocrDeps('scan-feit2'), ['2026-07-14']);
    expect(r2.meetings[0]).toMatchObject({ status: 'ocr_partial', confirmed: 12 });
    const ex = [...store2.exceptions.values()].find((e) => e.subject.includes('item-3-roll-call-01'))!;
    expect(ex.detail.causes).toMatchObject({ unknown_name: 1 });
  });

  it('the same scan on the next run raises nothing new; a different misread of it, re-read, is a new record', async () => {
    const store = recordingStore();
    await run(store, ocrDeps('scan-bad'), ['2026-07-14']);
    const r2 = await run(store, ocrDeps('scan-bad'), ['2026-07-14'], NOW, 'run-2');
    expect(r2.exceptions).toEqual({});
    // Same bytes, read differently (an engine change) and re-read on purpose: the refused roll call's detail changes.
    const misread = ocrDeps('scan-bad', { ocrText: async () => ({ text: OCR['scan-bad2'], pageCount: 11, pages: [], engine: ENGINE, ms: 1 }) });
    const r3 = await runCounty(store, CITY, 'run-3', NOW, misread, { only: ['2026-07-14'], rereadScans: true });
    expect(r3.controlFailed).toBeNull();
    expect(r3.exceptions).toEqual({ unparsed_roll_call: 1 });
    const r4 = await runCounty(store, CITY, 'run-4', NOW, misread, { only: ['2026-07-14'], rereadScans: true });
    expect(r4.exceptions).toEqual({});
  });

  it('a copier scan with a text layer is read by OCR, never from its layer (control: without OCR deps the layer is read)', async () => {
    const store = recordingStore();
    const r = await run(store, ocrDeps('copier-ok'), ['2026-07-14']);
    expect(r.meetings[0]).toMatchObject({ status: 'read', textSource: 'ocr', confirmed: 13 });
    const sixA = [...store.rollCalls.values()].map((x) => x.rollCall).find((x) => x.bill.number === '2026-07-14 item 6A')!;
    expect(sixA.votes.find((v) => v.politicianId === 'p-hawk')!.position).toBe('nay');
    // Control: the same file with no scan detection reads the copier's layer, where Hawk's vote is flipped.
    const store2 = recordingStore();
    const r2 = await run(store2, ocrDeps('copier-ok', { detectScan: undefined }), ['2026-07-14']);
    expect(r2.meetings[0]).toMatchObject({ textSource: 'text' });
    const sixA2 = [...store2.rollCalls.values()].map((x) => x.rollCall).find((x) => x.bill.number === '2026-07-14 item 6A');
    expect(sixA2?.votes.find((v) => v.politicianId === 'p-hawk')?.position).not.toBe('nay');
  });

  it('control re-read: a confirmed scan is OCRed again, and fails the control when a roll call written from it no longer reads', async () => {
    const store = recordingStore();
    await run(store, ocrDeps('scan-ok'), ['2026-07-14']);
    const writes = store.writes.length;
    ocrCalls = 0;
    // Same bytes, but this engine now misreads 6A's bracket: the control must catch it before anything is written.
    const drifted = ocrDeps('scan-ok', {
      ocrText: async () => {
        ocrCalls++;
        return { text: OCR['scan-bad'], pageCount: 11, pages: [], engine: ENGINE, ms: 1 };
      },
    });
    const r2 = await run(store, drifted, ['2026-05-26'], NOW, 'run-2');
    expect(ocrCalls).toBe(1);
    expect(r2.controlFailed?.subject).toMatch(/^control 2026-07-14 /);
    expect(JSON.stringify(r2.controlFailed?.detail)).toContain('item-6a-roll-call-01: not confirmed from the saved copy');
    expect(store.writes.length).toBe(writes);
    // Positive side: the unchanged OCR passes the control.
    const r3 = await run(store, ocrDeps('scan-ok'), ['2026-05-26'], NOW, 'run-3');
    expect(r3.controlFailed).toBeNull();
  });

  describe('re-reading refused scans outside the 90-day window (local-record-reread-scans)', () => {
    const LATER = new Date('2027-01-15T12:00:00Z'); // 07-14 is now older than the window
    const reread = (store: RecordingStore, d: CountyDeps, runId: string, rereadScans = true) =>
      runCounty(store, CITY, runId, LATER, d, { only: ['2026-07-14'], rereadScans });

    it('an improved reading reaches an old scan: the weekly run skips it, the re-read writes the roll call it refused', async () => {
      const store = recordingStore();
      await runCounty(store, CITY, 'run-1', NOW, ocrDeps('scan-bad'), { only: ['2026-07-14'] });
      expect(store.rollCalls.size).toBe(12);
      const weekly = await reread(store, ocrDeps('scan-bad', { ocrText: async () => ({ text: OCR['scan-ok'], pageCount: 11, pages: [], engine: ENGINE, ms: 1 }) }), 'run-2', false);
      expect(weekly.meetings.find((m) => m.date === '2026-07-14')).toMatchObject({ status: 'skipped' });
      const improved = await reread(store, ocrDeps('scan-bad', { ocrText: async () => ({ text: OCR['scan-ok'], pageCount: 11, pages: [], engine: ENGINE, ms: 1 }) }), 'run-3');
      expect(improved.controlFailed).toBeNull();
      expect(improved.meetings.find((m) => m.date === '2026-07-14')).toMatchObject({ status: 'read', confirmed: 13 });
      expect(store.rollCalls.size).toBe(13);
    });

    it('control: a digital file is not re-read, only scans whose OCR text copy is saved', async () => {
      const store = recordingStore();
      await runCounty(store, CITY, 'run-1', NOW, deps(), { only: ['2026-07-28'] });
      const r = await runCounty(store, CITY, 'run-2', LATER, deps(), { only: ['2026-07-28'], rereadScans: true });
      expect(r.meetings[0]).toMatchObject({ status: 'skipped' });
    });

    it('a re-read that disagrees with a roll call already written from the same copy writes nothing of the file', async () => {
      const store = recordingStore();
      await runCounty(store, CITY, 'run-1', NOW, ocrDeps('scan-ok'), { only: ['2026-07-14'] });
      const before = store.writes.filter((w) => w.kind === 'roll_call').length;
      // The control would catch this drift first; take it out of the way to show this guard on its own.
      const noControl: RecordingStore = { ...store, controlCandidate: async () => null };
      const worse = ocrDeps('scan-ok', { ocrText: async () => ({ text: OCR['scan-feit2'], pageCount: 11, pages: [], engine: ENGINE, ms: 1 }) });
      const r = await reread(noControl, worse, 'run-2');
      expect(r.meetings.find((m) => m.date === '2026-07-14')).toMatchObject({ status: 'blocked', confirmed: 0 });
      expect(store.writes.filter((w) => w.kind === 'roll_call').length).toBe(before);
      const ex = [...store.exceptions.values()].find((e) => e.subject.startsWith('OCR reading disagrees'))!;
      expect(ex.detail.problems).toEqual(['monroe-county-2026-07-14-item-3-roll-call-01: written before, not confirmed by this reading']);
    });
  });

  it('without OCR deps a scan is still needs_ocr, exactly as before OCR existed', async () => {
    const store = recordingStore();
    const r = await run(store, ocrDeps('scan-ok', { detectScan: undefined, ocrText: undefined }), ['2026-07-14']);
    expect(r.meetings[0]).toMatchObject({ status: 'needs_ocr', rollCalls: 0 });
  });
});
