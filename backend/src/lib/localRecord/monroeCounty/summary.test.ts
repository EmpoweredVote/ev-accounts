// The run summary the stand-in run and the Mac dry run both write, and the comparison between two of them.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CountyMeetingReport } from './run.js';
import { compareSummaries, countySummary, type RunSummaryFile } from './summary.js';

const scan: CountyMeetingReport = {
  date: '2025-11-18', url: 'https://example.invalid/a', signed: true, status: 'ocr_partial', textSource: 'ocr',
  rollCalls: 25, confirmed: 18, votes: 126, voiceVotes: 4, exceptions: ['unparsed_roll_call (ocr_roll_call)'],
  refused: 7, refusals: { unparsed: 1, agenda_order: 6 }, ocr: { core: '7.0.0 simd-lstm', textSha256: 'aa' },
};
const digital: CountyMeetingReport = {
  date: '2025-05-13', url: 'https://example.invalid/b', signed: true, status: 'read', textSource: 'text',
  rollCalls: 19, confirmed: 18, votes: 126, voiceVotes: 2, exceptions: ['unplaced_note (member_count_mismatch)', 'tally_mismatch'],
};
const meta = { scope: 'county:18105', now: '2026-12-11', producedBy: 'stand-in' };

describe('county run summary', () => {
  it('keeps what a run decided, sorted, and totals it', () => {
    const s = countySummary([digital, scan], meta);
    expect(s.meetings.map((m) => m.date)).toEqual(['2025-11-18', '2025-05-13']);
    expect(s.meetings[0]).toMatchObject({
      source: 'ocr', rollCallsFound: 25, written: 18, refused: 7, refusalReasons: { agenda_order: 6, unparsed: 1 },
      ocrCore: '7.0.0 simd-lstm', ocrTextSha256: 'aa',
    });
    expect(Object.keys(s.meetings[0].refusalReasons)).toEqual(['agenda_order', 'unparsed']);
    expect(s.meetings[1]).toMatchObject({ source: 'text', refused: 1, refusalReasons: {}, ocrCore: null });
    expect(s.meetings[1].exceptions).toEqual(['tally_mismatch', 'unplaced_note (member_count_mismatch)']);
    expect(s.totals).toEqual({ meetings: 2, rollCallsFound: 44, written: 36, refused: 8, votes: 252 });
  });

  it('two runs that decided the same agree, whoever produced them and whenever', () => {
    const a = countySummary([scan, digital], meta);
    const b = countySummary([digital, scan], { ...meta, now: '2026-12-20', producedBy: 'dry-run' });
    expect(compareSummaries(a, b)).toEqual([]);
  });

  // Each control changes one field of one meeting and must produce exactly the expected lines.
  it('control: one changed vote count is a difference, and so are the totals', () => {
    const a = countySummary([scan, digital], meta);
    const b = countySummary([{ ...scan, votes: 133, confirmed: 19, refused: 6 }, digital], meta);
    expect(compareSummaries(a, b)).toEqual([
      '2025-11-18 written: 18 vs 19', '2025-11-18 refused: 7 vs 6', '2025-11-18 votes: 126 vs 133',
      'totals written: 36 vs 37', 'totals refused: 8 vs 7', 'totals votes: 252 vs 259',
    ]);
  });

  it('control: a different OCR text alone is a difference (the engine read the page differently)', () => {
    const a = countySummary([scan], meta);
    const b = countySummary([{ ...scan, ocr: { core: '7.0.0 simd-lstm', textSha256: 'bb' } }], meta);
    expect(compareSummaries(a, b)).toEqual(['2025-11-18 ocrTextSha256: aa vs bb']);
  });

  it('control: a refusal cause and a missing meeting are differences', () => {
    const a = countySummary([scan, digital], meta);
    const b = countySummary([{ ...scan, refusals: { unparsed: 1, agenda_order: 5, heading_unread: 1 } }], meta);
    expect(compareSummaries(a, b)).toEqual([
      '2025-11-18 refusalReasons: {"agenda_order":6,"unparsed":1} vs {"agenda_order":5,"heading_unread":1,"unparsed":1}',
      '2025-05-13: only in the first',
      'totals meetings: 2 vs 1', 'totals rollCallsFound: 44 vs 25', 'totals written: 36 vs 18', 'totals refused: 8 vs 7', 'totals votes: 252 vs 126',
    ]);
  });

  it('refuses a file that is not a summary', () => {
    const a = countySummary([scan], meta);
    expect(() => compareSummaries(a, { ...a, kind: 'other' } as unknown as RunSummaryFile)).toThrow(/not a monroe-county-run-summary/);
  });

  const expected = (f: string) =>
    JSON.parse(readFileSync(new URL(`../../../../data/local-record/monroe-county-in/${f}`, import.meta.url), 'utf8')) as RunSummaryFile;

  it.each(['expected-summary.json', 'expected-summary-arm64.json'])('the committed %s is a summary of the whole listing', (f) => {
    const e = expected(f);
    expect(compareSummaries(e, e)).toEqual([]);
    expect(e.totals.meetings).toBe(40);
    expect(e.meetings.filter((m) => m.source === 'ocr').every((m) => m.ocrCore?.endsWith(' simd-lstm'))).toBe(true);
  });

  // The two architectures read the same scans to different text on 7 of 28 scans (measured 2026-12-11, CI x86 and
  // ARM Linux, Node 22); of what is written, only 2025-01-14 differs (ARM misses item 8's two roll calls). A new
  // difference means one file was re-made without the other.
  it('x64 and arm64 expected summaries differ only where the architectures were measured to differ', () => {
    const d = compareSummaries(expected('expected-summary.json'), expected('expected-summary-arm64.json'));
    const dates = [...new Set(d.filter((l) => !l.startsWith('totals')).map((l) => l.slice(0, 10)))].sort();
    expect(dates).toEqual(['2025-01-14', '2025-01-28', '2025-02-25', '2025-03-11', '2025-03-25', '2025-07-22', '2026-04-14']);
    expect(d.filter((l) => / (written|votes):/.test(l) && !l.startsWith('totals'))).toEqual(['2025-01-14 written: 6 vs 4', '2025-01-14 votes: 36 vs 24']);
  });
});
