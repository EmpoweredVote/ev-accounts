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
  it('a one-word page fails: no row is found in it, and no row is read', () => {
    const r = calendarPageCheck(cal(), 'calendar', WINDOW);
    expect(r.found).toBe(0);
    expect(r.meetingsRead).toBe(0);
    expect(r.errors.filter((e) => /is not in the saved calendar page/.test(e))).toHaveLength(3);
  });
  it('fix wave 5: "at least one date found" is gone — an empty meeting list is G5\'s own error, not the page check\'s', () => {
    const r = calendarPageCheck(cal({ meetings: [] }), 'Archive: Jan. 5, 2024', WINDOW);
    expect(r.errors).toEqual([]);
    expect(r.found).toBe(1);
    expect(r.inWindow).toBe(0);
  });
});

describe('fix wave 5, minor 3: more honest forms', () => {
  it('reads the US dash form MM-DD-YYYY, and still reads ISO once', () => {
    expect(readPageDates('01-06-2026')).toEqual(['2026-01-06']);
    expect(readPageDates('1-6-2026 and 2026-01-06')).toEqual(['2026-01-06']);
    expect(readPageDates('02-30-2026')).toEqual([]);
  });
  it('decodes &nbsp; before reading, in the page and in `printed`', () => {
    expect(readPageDates('January&nbsp;6, 2026')).toEqual(['2026-01-06']);
    const c: Calendar = { source_url: 'u', store_path: 's', meetings: [{ date: '2026-01-06', printed: 'January 6, 2026', in_file: true }] };
    expect(calendarPageCheck(c, 'January&nbsp;6,&#160;2026 Council', WINDOW).errors).toEqual([]);
  });
});

describe('fix wave 5, Important 1: every meeting row is read as its date', () => {
  const W = { from: '2026-01-01', to: '2026-06-30' };
  const DATES = ['2026-01-13', '2026-01-27', '2026-02-10', '2026-02-24', '2026-03-10', '2026-03-24', '2026-04-14', '2026-04-28'];
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const yearless = (d: string) => { const t = new Date(`${d}T12:00:00Z`); return `${DAY[t.getUTCDay()]}, ${MON[t.getUTCMonth()]} ${t.getUTCDate()}`; };
  const SCHEDULE = `TESTVILLE COMMON COUNCIL 2026 MEETING SCHEDULE\nAll meetings at 7:00 p.m.\n${DATES.map(yearless).join('\n')}\nSchedule revised March 2, 2026\n`;
  const HEADING = 'COUNCIL 2026 MEETING SCHEDULE';
  const rows = (ds: string[], withYear = true) => ds.map((d) => ({ date: d, printed: yearless(d), in_file: true, ...(withYear ? { year_from: HEADING } : {}) }));
  const stray = [{ date: '2026-03-02', reason: 'date the schedule was revised' }];

  it('the review\'s c_year_less_stray_missed: a year-less page, a stray dated line, one meeting left out — fails naming it', () => {
    // Without year_from the rows cannot be read at all: each is an error, never "only searched for".
    const bare = calendarPageCheck({ source_url: 'u', store_path: 's', meetings: rows(DATES.filter((d) => d !== '2026-04-28'), false), not_meetings: stray }, SCHEDULE, W);
    expect(bare.errors.join('\n')).toMatch(/2026-01-13: printed "Tuesday, January 13" is not in a form the page reader reads/);
    expect(bare.meetingsRead).toBe(0);
    // With year_from the page reader reads the year-less list, and finds the meeting missing from calendar.json.
    const r = calendarPageCheck({ source_url: 'u', store_path: 's', meetings: rows(DATES.filter((d) => d !== '2026-04-28')), not_meetings: stray }, SCHEDULE, W);
    expect(r.errors).toEqual(['(a) the saved calendar page prints 2026-04-28, which is neither a calendar.json meeting nor listed under not_meetings']);
  });
  it('a year-less page with year_from and every meeting listed passes, and prints both counts', () => {
    const r = calendarPageCheck({ source_url: 'u', store_path: 's', meetings: rows(DATES), not_meetings: stray }, SCHEDULE, W);
    expect(r.errors).toEqual([]);
    expect(r.meetingsRead).toBe(8);
    expect(r.inWindow).toBe(9);
  });
  it('an unreadable `printed` fails naming the row, even when another date on the page is readable', () => {
    const c: Calendar = { source_url: 'u', store_path: 's', meetings: [{ date: '2026-01-06', printed: 'the first Tuesday', in_file: true }] };
    const r = calendarPageCheck(c, 'Meetings: the first Tuesday of each month. Posted January 2, 2026', W);
    expect(r.errors).toContain('(a) calendar.json 2026-01-06: printed "the first Tuesday" is not in a form the page reader reads: save a list page that prints the year, or give year_from');
    expect(r.meetingsRead).toBe(0);
  });
  it('year_from must be in the page and hold exactly one four-digit year', () => {
    const one = (year_from: string) => calendarPageCheck({ source_url: 'u', store_path: 's', meetings: [{ date: '2026-01-13', printed: 'Tuesday, January 13', in_file: true, year_from }] }, SCHEDULE, W).errors.join('\n');
    expect(one('2027 MEETING SCHEDULE')).toMatch(/2026-01-13: year_from "2027 MEETING SCHEDULE" is not in the saved calendar page/);
    expect(one('All meetings at 7:00')).toMatch(/year_from "All meetings at 7:00" holds 0 four-digit years; it needs exactly one/);
    expect(one('2026 MEETING SCHEDULE\nAll meetings at 7:00 p.m.\nTuesday, January 13')).not.toMatch(/four-digit/);
  });
  it('the year applies from its heading to the next heading any row cites, and a row is read only after its own heading', () => {
    const page = 'Archive\n2025 Schedule\nTuesday, December 9\n2026 Schedule\nTuesday, January 13\nTuesday, January 27\n';
    const c: Calendar = {
      source_url: 'u', store_path: 's',
      meetings: [
        { date: '2025-12-09', printed: 'Tuesday, December 9', in_file: true, year_from: '2025 Schedule' },
        { date: '2026-01-13', printed: 'Tuesday, January 13', in_file: true, year_from: '2026 Schedule' },
        { date: '2026-01-27', printed: 'Tuesday, January 27', in_file: true, year_from: '2026 Schedule' },
      ],
    };
    const wide = { from: '2025-07-01', to: '2026-06-30' };
    const r = calendarPageCheck(c, page, wide);
    expect(r.errors).toEqual([]);
    expect(r.meetingsRead).toBe(3);
    // December 9 printed under the 2025 heading cannot be claimed for 2026.
    const wrong = structuredClone(c);
    wrong.meetings[0] = { date: '2026-12-09', printed: 'Tuesday, December 9', in_file: true, year_from: '2026 Schedule' };
    expect(calendarPageCheck(wrong, page, { from: '2025-07-01', to: '2026-12-31' }).errors.join('\n')).toMatch(/2026-12-09: printed "Tuesday, December 9" is not after its year_from heading "2026 Schedule"/);
  });
  it('a dated form is never also read as a year-less one', () => {
    const page = '2026 Schedule\nJanuary 13, 2026\nJanuary 6th, 2026\n';
    const c: Calendar = { source_url: 'u', store_path: 's', meetings: [
      { date: '2026-01-13', printed: 'January 13, 2026', in_file: true },
      { date: '2026-01-06', printed: 'January 6th, 2026', in_file: true, year_from: '2026 Schedule' },
    ] };
    const r = calendarPageCheck(c, page, W);
    expect(r.errors).toEqual([]);
    expect(r.inWindow).toBe(2);
  });
  it('a number that is not a year after a year-less date does not hide it (an address, a room)', () => {
    const page = '2026 Schedule\nTuesday, January 13\n1200 W. Main Street\nTuesday, January 27\n';
    const c: Calendar = { source_url: 'u', store_path: 's', meetings: [{ date: '2026-01-13', printed: 'Tuesday, January 13', in_file: true, year_from: '2026 Schedule' }] };
    const r = calendarPageCheck(c, page, W);
    expect(r.meetingsRead).toBe(1);
    expect(r.errors).toEqual(['(a) the saved calendar page prints 2026-01-27, which is neither a calendar.json meeting nor listed under not_meetings']);
  });
  it('a printed text that reads as two dates is not one row\'s date', () => {
    const c: Calendar = { source_url: 'u', store_path: 's', meetings: [{ date: '2026-01-06', printed: 'January 6, 2026 (moved from January 5, 2026)', in_file: true }] };
    expect(calendarPageCheck(c, 'January 6, 2026 (moved from January 5, 2026)', W).errors.join('\n')).toMatch(/2026-01-06: printed .* reads as 2026-01-05, 2026-01-06, not the row's date alone/);
  });
});

describe('fix wave 5, Important 2: more than one saved page', () => {
  const W = { from: '2026-01-01', to: '2026-06-30' };
  const REGULAR = 'Council calendar 2026\nJanuary 13, 2026 Regular\nFebruary 10, 2026 Regular\n';
  const NOTICE = 'NOTICE OF SPECIAL MEETING. The council will meet in special session on January 27, 2026 at 6 p.m.';
  const two = (): Calendar => ({
    source_url: 'https://example.gov/calendar',
    pages: [
      { id: 'regular', store_path: 'calendar/2026.txt', label: 'regular meeting calendar' },
      { id: 'special-0127', store_path: 'calendar/special-2026-01-27.txt', label: 'special meeting notice' },
    ],
    meetings: [
      { date: '2026-01-13', printed: 'January 13, 2026', in_file: true, page: 'regular' },
      { date: '2026-01-27', printed: 'January 27, 2026', in_file: true, page: 'special-0127' },
      { date: '2026-02-10', printed: 'February 10, 2026', in_file: true, page: 'regular' },
    ],
  });
  const texts = { regular: REGULAR, 'special-0127': NOTICE };

  it('the schema takes either one store_path or a pages list, never both or neither', () => {
    expect(CalendarSchema.safeParse(two()).success).toBe(true);
    expect(CalendarSchema.safeParse({ ...two(), store_path: 'x' }).success).toBe(false);
    const neither = two();
    delete neither.pages;
    expect(CalendarSchema.safeParse(neither).success).toBe(false);
  });
  it('the review\'s c_special_not_on_page: a special meeting saved as its own notice passes', () => {
    const r = calendarPageCheck(two(), texts, W);
    expect(r.errors).toEqual([]);
    expect(r.meetingsRead).toBe(3);
    expect(r.inWindow).toBe(3);
  });
  it('a row is read on the page it cites, not another', () => {
    const c = two();
    c.meetings[1].page = 'regular';
    expect(calendarPageCheck(c, texts, W).errors.join('\n')).toMatch(/2026-01-27: printed "January 27, 2026" is not in saved page regular/);
  });
  it('a second page with an extra in-window date not in calendar.json fails, naming the date and the page', () => {
    const r = calendarPageCheck(two(), { ...texts, 'special-0127': `${NOTICE}\nThe regular meeting of March 10, 2026 is unchanged.` }, W);
    expect(r.errors).toEqual(['(a) saved page special-0127 prints 2026-03-10, which is neither a calendar.json meeting nor listed under not_meetings']);
  });
  it('a page no row cites, a row citing no page or an unknown one, and a repeated page id each fail', () => {
    const c = two();
    c.pages!.push({ id: 'archive', store_path: 'calendar/2025.txt', label: 'archive' });
    expect(calendarPageCheck(c, { ...texts, archive: 'December 9, 2025' }, W).errors).toContain('(a) calendar.json page archive (archive) is cited by no meeting or not_meetings row');
    const d = two();
    delete d.meetings[0].page;
    expect(calendarPageCheck(d, texts, W).errors.join('\n')).toMatch(/calendar\.json 2026-01-13: cites no page; with a pages list every row names its page/);
    const e = two();
    e.meetings[0].page = 'nope';
    expect(calendarPageCheck(e, texts, W).errors.join('\n')).toMatch(/calendar\.json 2026-01-13: cites page nope, which is not in pages/);
    const f = two();
    f.pages![1].id = 'regular';
    expect(calendarPageCheck(f, texts, W).errors.join('\n')).toMatch(/calendar\.json pages: the id regular is used twice/);
  });
  it('a not_meetings row cites its page too, and accounts for its date on any page', () => {
    const c = two();
    c.not_meetings = [{ date: '2026-03-10', reason: 'mentioned in the notice; not a meeting change', page: 'special-0127' }];
    expect(calendarPageCheck(c, { ...texts, 'special-0127': `${NOTICE}\nMarch 10, 2026 unchanged.` }, W).errors).toEqual([]);
    c.not_meetings[0].page = 'nope';
    expect(calendarPageCheck(c, { ...texts, 'special-0127': `${NOTICE}\nMarch 10, 2026 unchanged.` }, W).errors.join('\n')).toMatch(/not_meetings 2026-03-10: cites page nope, which is not in pages/);
  });
  it('one top-level store_path still means one page, and a row may not then cite a page', () => {
    const c: Calendar = { source_url: 'u', store_path: 's', meetings: [{ date: '2026-01-13', printed: 'January 13, 2026', in_file: true }] };
    expect(calendarPageCheck(c, 'January 13, 2026', W).errors).toEqual([]);
    c.meetings[0].page = 'regular';
    expect(calendarPageCheck(c, 'January 13, 2026', W).errors.join('\n')).toMatch(/2026-01-13: cites page regular, but calendar\.json has one store_path and no pages list/);
  });
});

describe('fix wave 5, round 1: year sections', () => {
  const W = { from: '2026-01-01', to: '2026-06-30' };
  const H = '2026 Meeting Schedule';
  const yf = (date: string, printed: string, year_from = H) => ({ date, printed, in_file: true, year_from });
  const mk = (meetings: Calendar['meetings'], not_meetings?: Calendar['not_meetings']): Calendar => ({ source_url: 'u', store_path: 's', meetings, ...(not_meetings ? { not_meetings } : {}) });

  describe('Important: inside a section every month and day takes the section\'s year, whatever follows', () => {
    const PAGE = `${H}\nTuesday, January 13\nTuesday, June 9\nTuesday, June 23\n2027 meeting dates will be adopted at the December 8, 2026 meeting.\n`;
    const ALL = [yf('2026-01-13', 'Tuesday, January 13'), yf('2026-06-09', 'Tuesday, June 9'), yf('2026-06-23', 'Tuesday, June 23')];
    it('the review\'s r_yearless_next_year_missed: the last meeting, before a line starting with 2027, left out — fails naming it', () => {
      expect(calendarPageCheck(mk(ALL.filter((m) => m.date !== '2026-06-23')), PAGE, W).errors).toEqual([
        '(a) the saved calendar page prints 2026-06-23, which is neither a calendar.json meeting nor listed under not_meetings',
      ]);
    });
    it('the same page with the meeting listed passes', () => {
      const r = calendarPageCheck(mk(ALL), PAGE, W);
      expect(r.errors).toEqual([]);
      expect(r.meetingsRead).toBe(3);
    });
    it('a street number in the 1900-2099 range after a year-less row does not hide it', () => {
      const page = `${H}\nJanuary 13 2000 Main Street\nJanuary 27 2000 Main Street\n`;
      const r = calendarPageCheck(mk([yf('2026-01-13', 'January 13'), yf('2026-01-27', 'January 27')]), page, W);
      expect(r.errors).toEqual([]);
      expect(calendarPageCheck(mk([yf('2026-01-13', 'January 13')]), page, W).errors.join('\n')).toMatch(/prints 2026-01-27/);
    });
  });

  describe('minor 1: a year-less date above the first cited heading is never silently unread', () => {
    const PAGE = `Special Council Meeting Thursday, January 22 at 5:30 p.m.\n2026 Council Meeting Dates\nTuesday, January 13\nTuesday, January 27\n`;
    const ROWS = [yf('2026-01-13', 'Tuesday, January 13', '2026 Council Meeting Dates'), yf('2026-01-27', 'Tuesday, January 27', '2026 Council Meeting Dates')];
    it('is an error naming the text and how to settle it', () => {
      expect(calendarPageCheck(mk(ROWS), PAGE, W).errors).toEqual([
        '(a) the saved calendar page prints "January 22" above its first year_from heading, where no year applies to it: list it as a meeting (on any page) or under not_meetings at its date in the window, or cite a heading above it in year_from',
      ]);
    });
    it('a meeting or not_meetings row with that month and day settles it', () => {
      expect(calendarPageCheck(mk(ROWS, [{ date: '2026-01-22', reason: 'Park Board special meeting, not the council' }]), PAGE, W).errors).toEqual([]);
      const titled = `City of Testville 2026\n${PAGE}`;
      const r = calendarPageCheck(mk([...ROWS, yf('2026-01-22', 'Thursday, January 22', 'City of Testville 2026')]), titled, W);
      expect(r.errors).toEqual([]);
      expect(r.meetingsRead).toBe(3);
    });
    it('round 2 (minor 3) replaces "a page where no row uses year_from is not affected": it is, the same way', () => {
      const c = mk([{ date: '2026-01-13', printed: 'January 13, 2026', in_file: true }]);
      expect(calendarPageCheck(c, 'Next: Thursday, January 22\nJanuary 13, 2026', W).errors.join('\n')).toMatch(/prints "January 22" with no year/);
    });
  });

  describe('minor 2: a heading is anchored at its appearance nearest above the row', () => {
    const content = `${H}\nTuesday, January 13\nTuesday, January 27\n2025 Meeting Schedule\nTuesday, December 9\n`;
    const rows = [yf('2026-01-13', 'Tuesday, January 13'), yf('2026-01-27', 'Tuesday, January 27')];
    const archive = [{ date: '2025-12-09', reason: 'archive year, outside the window: ends the 2026 section', year_from: '2025 Meeting Schedule' }];
    it('a bar of year tabs above the content does not misplace the sections, in either order', () => {
      for (const tabs of [`${H} | 2025 Meeting Schedule\n`, `2025 Meeting Schedule | ${H}\n`]) {
        const r = calendarPageCheck(mk(rows, archive), tabs + content, W);
        expect(r.errors).toEqual([]);
        expect(r.meetingsRead).toBe(2);
        expect(calendarPageCheck(mk(rows.slice(0, 1), archive), tabs + content, W).errors.join('\n')).toMatch(/prints 2026-01-27/);
      }
    });
  });
});

describe('fix wave 5, round 2: banners and anchoring', () => {
  const W = { from: '2026-01-01', to: '2026-06-30' };
  const H = '2026 Meeting Schedule';
  const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const yl = (d: string) => `${WD[new Date(`${d}T12:00:00Z`).getUTCDay()]}, ${MN[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8))}`;
  const list = (ds: string[]) => ds.map((d) => `${yl(d)} - 7:00 p.m.`).join('\n');
  const rows = (ds: string[], year_from: string, page?: string) => ds.map((d) => ({ date: d, printed: yl(d), in_file: true, year_from, ...(page ? { page } : {}) }));
  const D26 = ['2026-01-13', '2026-01-27', '2026-02-10'];
  const BANNER = 'ALERT: Special Council Meeting Thursday, January 22 at 5:30 p.m. - budget amendment';

  describe('Important: a banner is settled by a meeting row on any page', () => {
    const regular = `${BANNER}\nCity Council\n${H}\n${list(D26)}`;
    const notice = 'NOTICE OF SPECIAL MEETING. The council will meet on Thursday, January 22, 2026 at 5:30 p.m.';
    const two = (meetings: Calendar['meetings']): Calendar => ({
      source_url: 'u',
      pages: [{ id: 'regular', store_path: 'a', label: 'schedule' }, { id: 'notice', store_path: 'b', label: 'special meeting notice' }],
      meetings,
    });
    const special = { date: '2026-01-22', printed: 'Thursday, January 22, 2026', in_file: true, page: 'notice' };
    it('the review\'s C1: the special meeting listed from its own notice page passes', () => {
      const r = calendarPageCheck(two([...rows(D26, H, 'regular'), special]), { regular, notice }, W);
      expect(r.errors).toEqual([]);
      expect(r.meetingsRead).toBe(4);
    });
    it('C1 with the special meeting listed nowhere fails naming the banner (the notice page is not saved either)', () => {
      const one: Calendar = { source_url: 'u', store_path: 's', meetings: rows(D26, H) };
      expect(calendarPageCheck(one, regular, W).errors.join('\n')).toMatch(/prints "January 22" above its first year_from heading/);
    });
    it('a meeting row with that month and day in a year no heading gives, and outside the window, does not settle it', () => {
      const c = two([...rows(D26, H, 'regular'), { date: '2024-01-22', printed: 'Monday, January 22, 2024', in_file: true, page: 'notice' }]);
      expect(calendarPageCheck(c, { regular, notice: 'Archive: Monday, January 22, 2024' }, W).errors.join('\n')).toMatch(/saved page regular prints "January 22" above/);
    });
  });

  describe('minor 2: a section-ending not_meetings row never settles a banner', () => {
    it('the review\'s K1: a missed special on January 14, and the 2025 section ended by a row dated 2025-01-14 — fails', () => {
      const page = `ALERT: Special Council Meeting ${yl('2026-01-14')} at 5:30 p.m.\n${H}\n${list(D26)}\n2025 Meeting Schedule\n${list(['2025-01-14', '2025-01-28'])}`;
      const c: Calendar = { source_url: 'u', store_path: 's', meetings: rows(D26, H), not_meetings: [{ date: '2025-01-14', reason: 'ends the 2026 section', year_from: '2025 Meeting Schedule' }] };
      expect(calendarPageCheck(c, page, W).errors.join('\n')).toMatch(/prints "January 14" above its first year_from heading/);
    });
    it('a not_meetings row inside the window, without year_from, does settle it', () => {
      const page = `${BANNER}\n${H}\n${list(D26)}`;
      const c: Calendar = { source_url: 'u', store_path: 's', meetings: rows(D26, H), not_meetings: [{ date: '2026-01-22', reason: 'Park Board special meeting, not the council' }] };
      expect(calendarPageCheck(c, page, W).errors).toEqual([]);
    });
  });

  describe('minor 3: a year-less date on a page with no year_from is never silently unread', () => {
    const PC4 = `${BANNER}\nMeetings\nCity Council\t1/13/2026\t7:00 PM\nCity Council\t1/27/2026\t7:00 PM\nCity Council\t2/10/2026\t7:00 PM`;
    const dated = D26.map((d) => ({ date: d, printed: `${Number(d.slice(5, 7))}/${Number(d.slice(8))}/2026`, in_file: true }));
    it('the review\'s C4: the special meeting missed fails, naming the text', () => {
      expect(calendarPageCheck({ source_url: 'u', store_path: 's', meetings: dated }, PC4, W).errors).toEqual([
        '(a) the saved calendar page prints "January 22" with no year, and no year_from heading gives it one: list it as a meeting (on any page) or under not_meetings at its date in the window, or give year_from a heading above it',
      ]);
    });
    it('C4 with the special meeting listed passes (here from its notice page)', () => {
      const c: Calendar = {
        source_url: 'u', pages: [{ id: 'list', store_path: 'a', label: 'list' }, { id: 'notice', store_path: 'b', label: 'notice' }],
        meetings: [...dated.map((m) => ({ ...m, page: 'list' })), { date: '2026-01-22', printed: 'January 22, 2026', in_file: true, page: 'notice' }],
      };
      expect(calendarPageCheck(c, { list: PC4, notice: 'Special meeting January 22, 2026' }, W).errors).toEqual([]);
    });
    it('a sidebar of listed meetings by weekday, month and day beside full dates passes; full dates are never reported', () => {
      const page = `Upcoming: Tue, Jan 13 | Tue, Jan 27\nJanuary 13, 2026 Council\nJanuary 27, 2026 Council\nAdopted December 9, 2025`;
      const c: Calendar = { source_url: 'u', store_path: 's', meetings: [{ date: '2026-01-13', printed: 'January 13, 2026', in_file: true }, { date: '2026-01-27', printed: 'January 27, 2026', in_file: true }] };
      expect(calendarPageCheck(c, page, W).errors).toEqual([]);
    });
  });

  describe('minor 4: each anchoring rule pinned on its own', () => {
    it('a heading cited by meeting rows counts nearest above them (the review\'s A2: tabs repeat both headings, window crosses the year)', () => {
      const page = `${H} | 2025 Meeting Schedule\n${H}\n${list(['2026-01-13', '2026-01-27'])}\n2025 Meeting Schedule\n${list(['2025-12-09', '2025-12-23'])}`;
      const c: Calendar = { source_url: 'u', store_path: 's', meetings: [...rows(['2026-01-13', '2026-01-27'], H), ...rows(['2025-12-09', '2025-12-23'], '2025 Meeting Schedule')] };
      const wide = { from: '2025-11-01', to: '2026-02-28' };
      const r = calendarPageCheck(c, page, wide);
      expect(r.errors).toEqual([]);
      expect(r.meetingsRead).toBe(4);
    });
    it('a heading cited only by not_meetings rows counts at its LAST appearance: tabs above do not move it', () => {
      const page = `${H} | 2025 Meeting Schedule\n${H}\n${list(D26)}\n2025 Meeting Schedule\n${list(['2025-02-11', '2025-03-11'])}`;
      const c: Calendar = { source_url: 'u', store_path: 's', meetings: rows(D26, H), not_meetings: [{ date: '2025-02-11', reason: 'ends the 2026 section', year_from: '2025 Meeting Schedule' }] };
      expect(calendarPageCheck(c, page, W).errors).toEqual([]);
    });
    it('... so when the archive heading repeats in a footer, the archive is read as the current year; citing the heading with its first date fixes it', () => {
      const page = `${H}\n${list(D26)}\n2025 Meeting Schedule\n${list(['2025-02-11', '2025-03-11'])}\nArchived schedules: 2025 Meeting Schedule (PDF)`;
      const ending = (year_from: string): Calendar => ({ source_url: 'u', store_path: 's', meetings: rows(D26, H), not_meetings: [{ date: '2025-02-11', reason: 'ends the 2026 section', year_from }] });
      expect(calendarPageCheck(ending('2025 Meeting Schedule'), page, W).errors.join('\n')).toMatch(/prints 2026-02-11/);
      expect(calendarPageCheck(ending(`2025 Meeting Schedule ${yl('2025-02-11')}`), page, W).errors).toEqual([]);
    });
  });
});
