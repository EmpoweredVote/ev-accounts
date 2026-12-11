// One per-meeting summary of a county run, written the same way by the stand-in run (this session, no database) and
// by county-dry-run.ts (Chris's Mac, production database, rolled back), so two runs can be compared with one command:
//
//   npx tsx scripts/local-record/county-summary-compare.ts data/local-record/monroe-county-in/expected-summary.json mine.json
//
// The summary holds what a run decided, never when or where it ran: no run id, no timestamps, no paths. The OCR text
// fingerprint is kept for each scan, so a difference can be read as "the engine gave different text" (fingerprints
// differ) or "the same text was treated differently" (fingerprints equal, counts differ).
import type { CountyMeetingReport } from './run.js';

export const SUMMARY_KIND = 'monroe-county-run-summary';
export const SUMMARY_VERSION = 1;

export interface MeetingSummary {
  date: string;
  url: string;
  status: CountyMeetingReport['status'];
  /** text: the PDF's own text layer; ocr: a scan read by OCR; null: no text was read. */
  source: 'text' | 'ocr' | null;
  rollCallsFound: number;
  written: number;
  /** Roll calls refused (scans; for a digital file, the found roll calls not written). */
  refused: number;
  votes: number;
  voiceVotes: number;
  /** Scans: every problem that refused a roll call or the whole file, by cause. Empty for a digital file. */
  refusalReasons: Record<string, number>;
  /** Exceptions raised for this meeting, as the run reports them, sorted. */
  exceptions: string[];
  ocrCore: string | null;
  ocrTextSha256: string | null;
}

export interface RunSummaryFile {
  kind: typeof SUMMARY_KIND;
  version: number;
  scope: string;
  /** The run's "now" (YYYY-MM-DD). Shown by the comparison, not compared: it moves the re-check window only. */
  now: string;
  /** Who produced it: "stand-in" or "dry-run". Shown, not compared. */
  producedBy: string;
  totals: { meetings: number; rollCallsFound: number; written: number; refused: number; votes: number };
  meetings: MeetingSummary[];
}

const sorted = <T extends Record<string, number>>(o: T): Record<string, number> =>
  Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

export function countySummary(
  meetings: CountyMeetingReport[],
  meta: { scope: string; now: string; producedBy: string },
): RunSummaryFile {
  const ms: MeetingSummary[] = [...meetings]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((m) => ({
      date: m.date,
      url: m.url,
      status: m.status,
      source: m.textSource ?? null,
      rollCallsFound: m.rollCalls,
      written: m.confirmed,
      refused: m.refused ?? Math.max(0, m.rollCalls - m.confirmed),
      votes: m.votes,
      voiceVotes: m.voiceVotes,
      refusalReasons: sorted(m.refusals ?? {}),
      exceptions: [...m.exceptions].sort(),
      ocrCore: m.ocr?.core ?? null,
      ocrTextSha256: m.ocr?.textSha256 ?? null,
    }));
  const sum = (f: (m: MeetingSummary) => number) => ms.reduce((a, m) => a + f(m), 0);
  return {
    kind: SUMMARY_KIND,
    version: SUMMARY_VERSION,
    scope: meta.scope,
    now: meta.now,
    producedBy: meta.producedBy,
    totals: {
      meetings: ms.length,
      rollCallsFound: sum((m) => m.rollCallsFound),
      written: sum((m) => m.written),
      refused: sum((m) => m.refused),
      votes: sum((m) => m.votes),
    },
    meetings: ms,
  };
}

const FIELDS: (keyof MeetingSummary)[] = [
  'url', 'status', 'source', 'rollCallsFound', 'written', 'refused', 'votes', 'voiceVotes', 'refusalReasons', 'exceptions', 'ocrCore',
  'ocrTextSha256',
];
const show = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));

/** Every difference between two summaries, one line each; empty when they agree. `a` is the expected one. */
export function compareSummaries(a: RunSummaryFile, b: RunSummaryFile): string[] {
  for (const [n, f] of [['first', a], ['second', b]] as const) {
    if (f.kind !== SUMMARY_KIND) throw new Error(`the ${n} file is not a ${SUMMARY_KIND} (kind: ${show(f.kind)})`);
    if (f.version !== SUMMARY_VERSION) throw new Error(`the ${n} file is summary version ${f.version}; this compares version ${SUMMARY_VERSION}`);
  }
  const out: string[] = [];
  if (a.scope !== b.scope) out.push(`scope: ${a.scope} vs ${b.scope}`);
  const byDate = (f: RunSummaryFile) => new Map(f.meetings.map((m) => [m.date, m]));
  const am = byDate(a);
  const bm = byDate(b);
  for (const d of [...new Set([...am.keys(), ...bm.keys()])].sort().reverse()) {
    const x = am.get(d);
    const y = bm.get(d);
    if (!x) { out.push(`${d}: only in the second`); continue; }
    if (!y) { out.push(`${d}: only in the first`); continue; }
    for (const k of FIELDS) {
      if (show(x[k]) !== show(y[k])) out.push(`${d} ${k}: ${show(x[k])} vs ${show(y[k])}`);
    }
  }
  for (const k of Object.keys(a.totals) as (keyof RunSummaryFile['totals'])[]) {
    if (a.totals[k] !== b.totals[k]) out.push(`totals ${k}: ${a.totals[k]} vs ${b.totals[k]}`);
  }
  return out;
}
