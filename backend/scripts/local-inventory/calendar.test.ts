import { describe, expect, it } from 'vitest';
import { CalendarSchema, calendarPageCheck, readPageDates, type Calendar } from './calendar.js';

const WINDOW = { from: '2025-11-24', to: '2026-11-23' };
const PAGE = [
  'City Council meetings 2026',
  'Monday, June 10, 2026 — Regular meeting',
  'Tue 7/8/2026 Regular meeting',
  '2026-08-12 Regular meeting (cancelled: no quorum)',
  'Archive: Jan. 5, 2024',
].join('\n');
const cal = (over: Partial<Calendar> = {}): Calendar => ({
  source_url: 'https://example.gov/calendar',
  store_path: 'calendar.html',
  meetings: [
    { date: '2026-06-10', printed: 'June 10, 2026', in_file: true },
    { date: '2026-07-08', printed: '7/8/2026', in_file: true },
    { date: '2026-08-12', printed: '2026-08-12', in_file: false, gap_reason: 'cancelled for lack of a quorum' },
  ],
  ...over,
});

describe('readPageDates: the common printed forms', () => {
  it('reads long and short month names, US numeric dates with 4- and 2-digit years, and ISO dates', () => {
    expect(readPageDates('January 5, 2026')).toEqual(['2026-01-05']);
    expect(readPageDates('Jan 5, 2026 and Sept. 30, 2026 and Mar 3 2026')).toEqual(['2026-01-05', '2026-03-03', '2026-09-30']);
    expect(readPageDates('1/5/2026')).toEqual(['2026-01-05']);
    expect(readPageDates('01/05/26')).toEqual(['2026-01-05']);
    expect(readPageDates('2026-01-05')).toEqual(['2026-01-05']);
  });
  it('ignores weekday prefixes and line breaks inside a date', () => {
    expect(readPageDates('Monday, January\n  5, 2026')).toEqual(['2026-01-05']);
    expect(readPageDates('Mon 1/5/2026')).toEqual(['2026-01-05']);
  });
  it('reads each date once, and never a date that does not exist', () => {
    expect(readPageDates('2026-01-05 2026-01-05 January 5, 2026')).toEqual(['2026-01-05']);
    expect(readPageDates('2/30/2026 and February 30, 2026 and 2026-13-01')).toEqual([]);
  });
  it('finds nothing in a one-word page', () => {
    expect(readPageDates('calendar')).toEqual([]);
  });
});

describe('CalendarSchema', () => {
  it('needs `printed` on every row; not_meetings is optional', () => {
    expect(CalendarSchema.safeParse(cal()).success).toBe(true);
    const noPrinted = cal();
    delete (noPrinted.meetings[0] as { printed?: string }).printed;
    expect(CalendarSchema.safeParse(noPrinted).success).toBe(false);
  });
});

describe('calendarPageCheck: the saved page against calendar.json', () => {
  it('passes when every row is printed and every in-window date is a row, and counts the dates read', () => {
    const r = calendarPageCheck(cal(), PAGE, WINDOW);
    expect(r.errors).toEqual([]);
    // 2024-01-05 is outside the window: read, but not counted against calendar.json.
    expect(r.found).toBe(4);
    expect(r.inWindow).toBe(3);
  });
  it('a row whose printed date is not in the page fails, naming it', () => {
    const c = cal();
    c.meetings[0].printed = 'June 11, 2026';
    expect(calendarPageCheck(c, PAGE, WINDOW).errors.join('\n')).toMatch(/2026-06-10: printed "June 11, 2026" is not in the saved calendar page/);
  });
  it('a row whose printed date reads as another date fails, naming both', () => {
    const c = cal();
    c.meetings[1].date = '2026-07-09';
    const e = calendarPageCheck(c, PAGE, WINDOW).errors.join('\n');
    expect(e).toMatch(/2026-07-09: printed "7\/8\/2026" reads as 2026-07-08/);
  });
  it('a row left out of calendar.json fails, naming the date the page prints', () => {
    const c = cal({ meetings: cal().meetings.filter((m) => m.date !== '2026-08-12') });
    expect(calendarPageCheck(c, PAGE, WINDOW).errors).toEqual([
      '(a) the saved calendar page prints 2026-08-12, which is neither a calendar.json meeting nor listed under not_meetings',
    ]);
  });
  it('a date printed on the page and listed under not_meetings with a reason passes', () => {
    const page = `${PAGE}\nSeptember 9, 2026 — Special meeting CANCELLED`;
    expect(calendarPageCheck(cal(), page, WINDOW).errors.join('\n')).toMatch(/prints 2026-09-09/);
    const c = cal({ not_meetings: [{ date: '2026-09-09', reason: 'special meeting cancelled' }] });
    expect(calendarPageCheck(c, page, WINDOW).errors).toEqual([]);
  });
  it('a not_meetings row with no reason, or also a meeting, fails', () => {
    expect(calendarPageCheck(cal({ not_meetings: [{ date: '2026-09-09', reason: ' ' }] }), PAGE, WINDOW).errors.join('\n')).toMatch(/not_meetings 2026-09-09: no reason/);
    expect(calendarPageCheck(cal({ not_meetings: [{ date: '2026-06-10', reason: 'x' }] }), PAGE, WINDOW).errors.join('\n')).toMatch(/2026-06-10 is both a meeting and under not_meetings/);
  });
  it('a one-word page fails: no row is found and the page reader found no dates', () => {
    const r = calendarPageCheck(cal(), 'calendar', WINDOW);
    expect(r.found).toBe(0);
    expect(r.errors).toContain("(a) the page reader found no dates in the window 2025-11-24..2026-11-23 (0 outside it): check the page's date format");
    expect(r.errors.filter((e) => /is not in the saved calendar page/.test(e))).toHaveLength(3);
  });
  it('a page whose only dates fall outside the window fails the same way', () => {
    const r = calendarPageCheck(cal({ meetings: [] }), 'Archive: Jan. 5, 2024', WINDOW);
    expect(r.errors).toContain("(a) the page reader found no dates in the window 2025-11-24..2026-11-23 (1 outside it): check the page's date format");
  });
});
