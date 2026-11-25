/**
 * calendar.ts — calendar.json, and G5(a)'s reading of the saved calendar page against it.
 *
 * The collector writes both calendar.json and full.json, so a meeting it missed is usually missing from both. The
 * saved calendar page is the one thing the collector did not write: G5(a) reads it. Every calendar.json row says
 * how the page prints its date (`printed`), and that text must be in the page. The page reader finds every date the
 * page prints in the common forms ("January 5, 2026", "Jan 5, 2026", "1/5/2026", "01/05/26", "2026-01-05"; a
 * weekday before it is ignored), and each one inside the file's window must be a calendar.json meeting or be listed
 * under `not_meetings` with a reason. A page in which the reader finds no date in the window fails: it is a page in
 * another date format, or not the calendar, and never a pass.
 *
 * Pure: no network, no filesystem.
 */
import { z } from 'zod';
import { collapseWs, isRealDate } from './schema.js';

const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');

export const CalendarSchema = z.object({
  source_url: z.string(),
  store_path: z.string(),
  meetings: z.array(z.object({
    date: z.string(),
    /** The date exactly as the saved page prints it ("Monday, January 5, 2026"); found in the page, whitespace collapsed. */
    printed: z.string().min(1),
    in_file: z.boolean(),
    gap_reason: z.string().optional(),
  })),
  /** Dates the page prints inside the window that are not meetings (a cancelled meeting, a holiday, a deadline). */
  not_meetings: z.array(z.object({ date: DateSchema, reason: z.string() })).optional(),
});
export type Calendar = z.infer<typeof CalendarSchema>;

const MONTHS: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
// Longest names first, so "sept" is not read as "sep" and "june" not as "jun".
const MONTH_ALT = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
const NAMED = new RegExp(`\\b(${MONTH_ALT})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'gi');
const NUMERIC = /\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g;
const ISO = /\b(\d{4})-(\d{2})-(\d{2})\b/g;

const iso = (y: number, m: number, d: number): string | null => {
  const s = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isRealDate(s) ? s : null;
};

/** Every real date the text prints in a common form, as YYYY-MM-DD, each once, sorted. US order for numeric dates. */
export function readPageDates(text: string): string[] {
  const t = collapseWs(text);
  const out = new Set<string>();
  const add = (s: string | null) => { if (s) out.add(s); };
  for (const m of t.matchAll(NAMED)) add(iso(Number(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2])));
  for (const m of t.matchAll(NUMERIC)) add(iso(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[1]), Number(m[2])));
  for (const m of t.matchAll(ISO)) add(iso(Number(m[1]), Number(m[2]), Number(m[3])));
  return [...out].sort();
}

export interface CalendarPageCheck {
  errors: string[];
  /** Distinct dates the page reader found anywhere in the page. */
  found: number;
  /** Of those, the ones inside the window: each must be a meeting or a not_meetings row. */
  inWindow: number;
}

/**
 * G5(a) on the saved page. Each row's `printed` text is in the page (whitespace collapsed) and, when the reader can
 * read it, reads as the row's date; every date the reader finds inside the window is a meeting or a not_meetings row
 * with a reason; and the reader finds at least one date inside the window.
 */
export function calendarPageCheck(cal: Calendar, pageText: string, window: { from: string; to: string }): CalendarPageCheck {
  const errors: string[] = [];
  const page = collapseWs(pageText);
  for (const m of cal.meetings) {
    if (!page.includes(collapseWs(m.printed))) {
      errors.push(`(a) calendar.json ${m.date}: printed "${m.printed}" is not in the saved calendar page`);
      continue;
    }
    const read = readPageDates(m.printed);
    if (read.length > 0 && !read.includes(m.date)) errors.push(`(a) calendar.json ${m.date}: printed "${m.printed}" reads as ${read.join(', ')}, not the row's date`);
  }
  const meetingDates = new Set(cal.meetings.map((m) => m.date));
  const notMeetings = new Set<string>();
  for (const n of cal.not_meetings ?? []) {
    if (!n.reason.trim()) errors.push(`(a) calendar.json not_meetings ${n.date}: no reason`);
    if (meetingDates.has(n.date)) errors.push(`(a) calendar.json ${n.date} is both a meeting and under not_meetings`);
    notMeetings.add(n.date);
  }
  const all = readPageDates(pageText);
  const inside = all.filter((d) => d >= window.from && d <= window.to);
  if (inside.length === 0) {
    errors.push(`(a) the page reader found no dates in the window ${window.from}..${window.to} (${all.length} outside it): check the page's date format`);
  }
  for (const d of inside) {
    if (!meetingDates.has(d) && !notMeetings.has(d)) errors.push(`(a) the saved calendar page prints ${d}, which is neither a calendar.json meeting nor listed under not_meetings`);
  }
  return { errors, found: all.length, inWindow: inside.length };
}
