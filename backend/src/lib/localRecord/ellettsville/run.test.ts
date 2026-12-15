// runEllettsville with the recording store and stubbed downloads: the listing, the OCR text of three real scans (the
// fixtures of minutes.test.ts) and the run's bookkeeping. Counts are the hand counts of minutes.test.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { recordingStore, type RecordingStore } from '../monroeCounty/recordingStore.js';
import { ITEM_URL, type ListedFile } from './listing.js';
import { NAMES, TERMS } from './__fixtures__/members.js';
import { runEllettsville, type EllettsvilleDeps } from './run.js';

const fx = (d: string) => readFileSync(new URL(`./__fixtures__/${d}.ocr.txt`, import.meta.url), 'utf8');
const DATES = ['2024-03-25', '2026-03-09', '2026-03-23'];
const row = (date: string, i: number): ListedFile => ({
  id: String(100 + i), title: `Town Council Meeting Minutes ${date.slice(5, 7)}-${date.slice(8)}-${date.slice(2, 4)}`, posted: date, date, url: `${ITEM_URL}${100 + i}`,
});
const ROWS = DATES.map(row);
const ENGINE = { name: 'tesseract.js', version: '7.0.0', core: '7.0.0 simd-lstm', model: 'eng 4.0.0_best_int', dpi: 300, mastheadDpi: 600 };
const CITY = { scope: 'place:1820800', slug: 'ellettsville-in', listUrl: 'https://ellettsville.in.us/list', fromDate: '2024-01-01', idPrefix: 'ellettsville', holdFrom: '2027-01-01' };
const NOW = new Date('2026-05-20T12:00:00Z');

function deps(text: Record<string, string> = {}, rows = ROWS): EllettsvilleDeps {
  const keyOf = (b: Uint8Array) => new TextDecoder().decode(b).replace('%PDF-stub ', '');
  return {
    fetchListing: async () => rows,
    fetchFile: async (url) => new TextEncoder().encode(`%PDF-stub ${rows.find((r) => r.url === url)!.date}`),
    pdfText: async () => ({ text: '\f\f', pageCount: 2 }),
    detectScan: async () => ({ scan: true, pages: 2, imagePages: [1, 2] }),
    ocrText: async (b) => {
      const d = keyOf(b);
      return { text: text[d] ?? fx(d), pageCount: 2, pages: [{ page: 1, words: 900, meanConfidence: 91, droppedLeftOfMargin: 0, droppedSpecks: 0 }], engine: ENGINE, ms: 1 };
    },
    names: NAMES,
    terms: TERMS,
  };
}
const run = (store: RecordingStore, d = deps(), runId = 'run-1') => runEllettsville(store, CITY, runId, NOW, d);

describe('runEllettsville', () => {
  it('writes every clean roll call and refuses the rest, each with its cause', async () => {
    const store = recordingStore();
    const r = await run(store);
    expect(r.controlFailed).toBeNull();
    expect(r.meetings).toEqual([
      expect.objectContaining({ date: '2024-03-25', status: 'read', textSource: 'ocr', rollCalls: 4, confirmed: 4, votes: 20, voiceVotes: 2, exceptions: [] }),
      expect.objectContaining({ date: '2026-03-09', status: 'ocr_partial', rollCalls: 4, confirmed: 3, votes: 15, refused: 1 }),
      expect.objectContaining({ date: '2026-03-23', status: 'ocr_unclean', rollCalls: 4, confirmed: 0, votes: 0 }),
    ]);
    expect(r.rollCallsConfirmed).toBe(7);
    expect(r.votesWritten).toBe(35);
    expect(r.exceptions).toEqual({ unparsed_roll_call: 1, unplaced_note: 1 });
    const ids = [...store.rollCalls.keys()].sort();
    expect(ids).toEqual([
      'ellettsville-2024-03-25-roll-call-01', 'ellettsville-2024-03-25-roll-call-02', 'ellettsville-2024-03-25-roll-call-03', 'ellettsville-2024-03-25-roll-call-04',
      'ellettsville-2026-03-09-roll-call-01', 'ellettsville-2026-03-09-roll-call-02', 'ellettsville-2026-03-09-roll-call-03',
    ]);
  });

  it('writes the absent members of 2026-03-09 as absent, and Oldham\'s abstention as present', async () => {
    const store = recordingStore();
    await run(store);
    const rc3 = store.rollCalls.get('ellettsville-2026-03-09-roll-call-03')!.rollCall;
    const pos = Object.fromEntries(rc3.votes.map((v) => [v.politicianId, v.position]));
    const id = (k: string) => NAMES.members.find((m) => m.variants[0].endsWith(k))!.politicianId!;
    expect(pos).toEqual({ [id('Oldham')]: 'present', [id('Ellis')]: 'yea', [id('Samples')]: 'yea', [id('Swafford')]: 'absent', [id('Sager')]: 'absent' });
    expect(rc3.tally).toEqual({ yes: 2, no: 0, abstain: 1 });
    expect(rc3.notPresentCount).toBe(2);
    expect(rc3.bill.externalId).toBe('ellettsville-minutes:2026-03-09:roll-call-03');
  });

  it('a second run re-reads one confirmed meeting as its control, agrees, and writes nothing new', async () => {
    const store = recordingStore();
    await run(store);
    const r2 = await run(store, deps(), 'run-2');
    expect(r2.controlFailed).toBeNull();
    expect(r2.exceptions).toEqual({});
    expect(r2.rollCallsConfirmed).toBe(0);
    expect(r2.meetings.map((m) => [m.date, m.status])).toEqual([
      ['2024-03-25', 'skipped'], // older than the 90-day re-check window
      ['2026-03-09', 'skipped'], // confirmed from this same copy
      ['2026-03-23', 'ocr_unclean'], // never confirmed, re-read; its exception is already open, so nothing new is raised
    ]);
    expect(store.rollCalls.size).toBe(7);
  });

  it('control: when the OCR of a confirmed meeting now reads a vote differently, the run stops before writing', async () => {
    const store = recordingStore();
    await run(store);
    const changed = deps(Object.fromEntries(DATES.map((d) => [d, fx(d).replaceAll('Pamela Samples — yes', 'Pamela Samples — no')])));
    const r2 = await run(store, changed, 'run-2');
    expect(r2.controlFailed).not.toBeNull();
    expect(r2.meetings).toEqual([]);
  });

  it('holds a meeting on or after holdFrom, and raises a listing conflict without reading either file', async () => {
    const store = recordingStore();
    const rows = [...ROWS, row('2027-01-11', 7), { ...row('2024-03-25', 8) }];
    const r = await run(store, deps({}, rows));
    expect(r.meetings.find((m) => m.date === '2027-01-11')).toMatchObject({ status: 'held' });
    expect(r.meetings.find((m) => m.date === '2024-03-25')).toBeUndefined();
    expect(r.exceptions.inventory_disagrees).toBe(1);
  });
});
