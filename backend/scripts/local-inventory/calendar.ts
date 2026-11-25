/**
 * calendar.ts — calendar.json, and G5(a)'s reading of the saved calendar page(s) against it.
 *
 * The collector writes both calendar.json and full.json, so a meeting it missed is usually missing from both. The
 * saved calendar pages are the one thing the collector did not write: G5(a) reads them. A calendar is one saved page
 * (`store_path`) or several (`pages`: a regular calendar, a special meeting's own notice, last year's page when the
 * window crosses a year); every meeting and not_meetings row then cites its page by id.
 *
 * Every meeting row is READ as its date, or it fails: its `printed` text is found in its page and the page reader
 * reads it as exactly the row's date. The reader reads "January 5, 2026", "Jan 5, 2026", "1/5/2026", "01/05/26",
 * "1-5-2026" and "2026-01-05" (a weekday before them is ignored), after decoding `&nbsp;` and collapsing whitespace.
 * A year-less list ("Tuesday, January 13" under "2026 Meeting Schedule") is read through `year_from`: the heading on
 * the same page that gives the year. That year applies to every year-less "Month D" date after the heading, up to the
 * next heading any row cites, so a year-less meeting missing from calendar.json is still found.
 *
 * Every date the reader finds inside the window, on any page, must be a calendar.json meeting or be listed under
 * `not_meetings` with a reason. The check compares dates, not meetings: two bodies meeting on one day read as one date.
 *
 * Pure: no network, no filesystem.
 */
import { z } from 'zod';
import { collapseWs, isRealDate } from './schema.js';

const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');

export const CalendarSchema = z.object({
  source_url: z.string(),
  /** One saved page: the whole calendar. Give this or `pages`, never both. */
  store_path: z.string().optional(),
  /** Several saved pages, each cited by id from the rows it backs. */
  pages: z.array(z.object({ id: z.string().min(1), store_path: z.string(), label: z.string(), source_url: z.string().optional() })).min(1).optional(),
  meetings: z.array(z.object({
    date: z.string(),
    /** The date exactly as the saved page prints it ("Monday, January 5, 2026"); found in the page, whitespace collapsed. */
    printed: z.string().min(1),
    in_file: z.boolean(),
    gap_reason: z.string().optional(),
    /** The id of the page that prints it; required with `pages`, refused without. */
    page: z.string().optional(),
    /** The heading on the same page that gives a year-less `printed` its year ("2026 Meeting Schedule"). */
    year_from: z.string().min(1).optional(),
  })),
  /** Dates the pages print inside the window that are not meetings (a cancelled meeting, a holiday, a posted date). */
  not_meetings: z.array(z.object({ date: DateSchema, reason: z.string(), page: z.string().optional(), year_from: z.string().min(1).optional() })).optional(),
}).refine((c) => (c.store_path === undefined) !== (c.pages === undefined), {
  message: 'give either store_path (one saved page) or pages (a list of saved pages), not both and not neither',
  path: ['store_path'],
});
export type Calendar = z.infer<typeof CalendarSchema>;

export interface CalendarPage { id: string; store_path: string; label: string; /** The one page of a calendar with a top-level store_path. */ single: boolean }

/** The saved pages a calendar rests on: its `pages`, or its one `store_path` as a single page. */
export function calendarPages(cal: Calendar): CalendarPage[] {
  if (cal.pages) return cal.pages.map((p) => ({ id: p.id, store_path: p.store_path, label: p.label, single: false }));
  return cal.store_path === undefined ? [] : [{ id: 'calendar', store_path: cal.store_path, label: 'the saved calendar page', single: true }];
}

const MONTHS: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
// Longest names first, so "sept" is not read as "sep" and "june" not as "jun".
const MONTH_ALT = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
// A year after a named date is 19xx or 20xx, so "January 27 1200 W. Main Street" is a year-less date and an address.
const NAMED = new RegExp(`\\b(${MONTH_ALT})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+((?:19|20)\\d{2})\\b`, 'gi');
/** "January 13" with no year after it: read only after a year_from heading. */
const YEARLESS = new RegExp(`\\b(${MONTH_ALT})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!,?\\s*(?:19|20)\\d{2}\\b)`, 'gi');
const NUMERIC = /\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g;
const DASHED = /\b(\d{1,2})-(\d{1,2})-(\d{4})\b/g;
const ISO = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const YEAR = /\b\d{4}\b/g;

const iso = (y: number, m: number, d: number): string | null => {
  const s = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isRealDate(s) ? s : null;
};

/** A page or a `printed` text as the reader reads it: `&nbsp;` decoded, whitespace (line breaks too) collapsed. */
export const normalizePage = (s: string): string => collapseWs(s.replace(/&nbsp;|&#160;|&#x0*a0;/gi, ' '));

/** Every real date the text prints in a dated form, as YYYY-MM-DD, each once, sorted. US order for numeric dates. */
export function readPageDates(text: string): string[] {
  const t = normalizePage(text);
  const out = new Set<string>();
  const add = (s: string | null) => { if (s) out.add(s); };
  for (const m of t.matchAll(NAMED)) add(iso(Number(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2])));
  for (const m of t.matchAll(NUMERIC)) add(iso(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[1]), Number(m[2])));
  for (const m of t.matchAll(DASHED)) add(iso(Number(m[3]), Number(m[1]), Number(m[2])));
  for (const m of t.matchAll(ISO)) add(iso(Number(m[1]), Number(m[2]), Number(m[3])));
  return [...out].sort();
}

/** Year-less "Month D" dates in already-normalized text, read with the given year. */
function readYearless(t: string, year: number): string[] {
  const out = new Set<string>();
  for (const m of t.matchAll(YEARLESS)) {
    const s = iso(year, MONTHS[m[1].toLowerCase()], Number(m[2]));
    if (s) out.add(s);
  }
  return [...out];
}

/** The four-digit years a heading holds. */
const yearsIn = (s: string): number[] => [...s.matchAll(YEAR)].map((m) => Number(m[0]));

interface Section { heading: string; year: number; start: number; end: number }

/**
 * The year sections of one normalized page: from the end of each cited heading (its first occurrence) to the start
 * of the next cited heading. A heading not in the page, or holding other than one year, gives no section (its row
 * fails on that).
 */
function sectionsOf(page: string, headings: string[]): Section[] {
  const found = [...new Set(headings)]
    .map((h) => ({ h, pos: page.indexOf(h), years: yearsIn(h) }))
    .filter((x) => x.pos >= 0 && x.years.length === 1)
    .sort((a, b) => a.pos - b.pos);
  return found.map((x, i) => ({ heading: x.h, year: x.years[0], start: x.pos + x.h.length, end: found[i + 1]?.pos ?? page.length }));
}

/** Every date one page prints: the dated forms anywhere, and year-less dates inside each year section. */
function readPage(page: string, sections: Section[]): Set<string> {
  const out = new Set(readPageDates(page));
  for (const s of sections) for (const d of readYearless(page.slice(s.start, s.end), s.year)) out.add(d);
  return out;
}

export interface CalendarPageCheck {
  errors: string[];
  /** Distinct dates the page reader found anywhere, on every page. */
  found: number;
  /** Of those, the ones inside the window: each must be a meeting or a not_meetings row. */
  inWindow: number;
  /** Meeting rows whose `printed` was found in their page and read as exactly their date. */
  meetingsRead: number;
  /** Saved pages read. */
  pages: number;
}

/**
 * G5(a) on the saved page(s). `pageText` is the one page's text, or each page's text keyed by page id. Every meeting
 * row is read as its date on the page it cites; every date the reader finds inside the window, on any page, is a
 * meeting or a not_meetings row with a reason; every page is cited by some row.
 */
export function calendarPageCheck(cal: Calendar, pageText: string | Record<string, string>, window: { from: string; to: string }): CalendarPageCheck {
  const errors: string[] = [];
  const pages = calendarPages(cal);
  const single = pages.length === 1 && pages[0].single;
  const name = (id: string) => (single ? 'the saved calendar page' : `saved page ${id}`);
  const texts = new Map(pages.map((p) => [p.id, normalizePage(typeof pageText === 'string' ? pageText : pageText[p.id] ?? '')]));

  const seen = new Set<string>();
  for (const p of pages) {
    if (seen.has(p.id)) errors.push(`(a) calendar.json pages: the id ${p.id} is used twice`);
    seen.add(p.id);
  }
  /** The page a row cites, or null (with its error pushed). */
  const cited = new Set<string>();
  const pageOf = (what: string, page: string | undefined): string | null => {
    if (single) {
      if (page !== undefined) { errors.push(`(a) calendar.json ${what}: cites page ${page}, but calendar.json has one store_path and no pages list`); return null; }
      cited.add(pages[0].id);
      return pages[0].id;
    }
    if (page === undefined) { errors.push(`(a) calendar.json ${what}: cites no page; with a pages list every row names its page`); return null; }
    if (!texts.has(page)) { errors.push(`(a) calendar.json ${what}: cites page ${page}, which is not in pages`); return null; }
    cited.add(page);
    return page;
  };

  // Each page's year sections come from every year_from that a row citing it gives.
  type Row = { what: string; page: string | null; year_from?: string };
  const rows: Row[] = [
    ...cal.meetings.map((m) => ({ what: m.date, page: pageOf(m.date, m.page), year_from: m.year_from })),
    ...(cal.not_meetings ?? []).map((n) => ({ what: `not_meetings ${n.date}`, page: pageOf(`not_meetings ${n.date}`, n.page), year_from: n.year_from })),
  ];
  const sections = new Map<string, Section[]>();
  for (const p of pages) {
    const hs = rows.filter((r) => r.page === p.id && r.year_from).map((r) => normalizePage(r.year_from!));
    sections.set(p.id, sectionsOf(texts.get(p.id)!, hs));
  }
  const read = new Map(pages.map((p) => [p.id, readPage(texts.get(p.id)!, sections.get(p.id)!)]));

  /** A row's year_from, when given, is in its page and holds exactly one year. */
  const yearOk = (r: Row): boolean => {
    if (!r.year_from || r.page === null) return true;
    const h = normalizePage(r.year_from);
    const n = yearsIn(h).length;
    if (n !== 1) { errors.push(`(a) calendar.json ${r.what}: year_from "${r.year_from}" holds ${n} four-digit years; it needs exactly one`); return false; }
    if (!texts.get(r.page)!.includes(h)) { errors.push(`(a) calendar.json ${r.what}: year_from "${r.year_from}" is not in ${name(r.page)}`); return false; }
    return true;
  };

  let meetingsRead = 0;
  cal.meetings.forEach((m, i) => {
    const r = rows[i];
    if (r.page === null || !yearOk(r)) return;
    const page = texts.get(r.page)!;
    const printed = normalizePage(m.printed);
    let dates: string[];
    if (m.year_from) {
      const h = normalizePage(m.year_from);
      const s = sections.get(r.page)!.find((x) => x.heading === h)!;
      if (!page.slice(s.start, s.end).includes(printed)) {
        errors.push(`(a) calendar.json ${m.date}: printed "${m.printed}" is not after its year_from heading "${m.year_from}" (before the next heading a row cites) in ${name(r.page)}`);
        return;
      }
      dates = [...new Set([...readPageDates(printed), ...readYearless(printed, s.year)])].sort();
    } else {
      if (!page.includes(printed)) { errors.push(`(a) calendar.json ${m.date}: printed "${m.printed}" is not in ${name(r.page)}`); return; }
      dates = readPageDates(printed);
    }
    if (dates.length === 0) {
      errors.push(`(a) calendar.json ${m.date}: printed "${m.printed}" is not in a form the page reader reads: save a list page that prints the year, or give year_from`);
      return;
    }
    if (dates.length > 1 || dates[0] !== m.date) {
      errors.push(`(a) calendar.json ${m.date}: printed "${m.printed}" reads as ${dates.join(', ')}, not the row's date${dates.includes(m.date) ? ' alone' : ''}`);
      return;
    }
    if (!read.get(r.page)!.has(m.date)) { errors.push(`(a) calendar.json ${m.date}: the page reader does not find it in ${name(r.page)}`); return; }
    meetingsRead++;
  });
  (cal.not_meetings ?? []).forEach((_, i) => { yearOk(rows[cal.meetings.length + i]); });

  const meetingDates = new Set(cal.meetings.map((m) => m.date));
  const notMeetings = new Set<string>();
  for (const n of cal.not_meetings ?? []) {
    if (!n.reason.trim()) errors.push(`(a) calendar.json not_meetings ${n.date}: no reason`);
    if (meetingDates.has(n.date)) errors.push(`(a) calendar.json ${n.date} is both a meeting and under not_meetings`);
    notMeetings.add(n.date);
  }
  if (!single) for (const p of pages) if (!cited.has(p.id)) errors.push(`(a) calendar.json page ${p.id} (${p.label}) is cited by no meeting or not_meetings row`);

  const all = new Set<string>();
  const inside = new Set<string>();
  const reported = new Set<string>();
  for (const p of pages) {
    for (const d of [...read.get(p.id)!].sort()) {
      all.add(d);
      if (d < window.from || d > window.to) continue;
      inside.add(d);
      if (!meetingDates.has(d) && !notMeetings.has(d) && !reported.has(d)) {
        reported.add(d);
        errors.push(`(a) ${name(p.id)} prints ${d}, which is neither a calendar.json meeting nor listed under not_meetings`);
      }
    }
  }
  return { errors, found: all.size, inWindow: inside.size, meetingsRead, pages: pages.length };
}
