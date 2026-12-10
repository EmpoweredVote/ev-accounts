import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { meetingsToRead, parseMinutesListing } from './listing.js';

const PAGE = readFileSync(new URL('./__fixtures__/minutes-list-2026-12-10.html', import.meta.url), 'utf8');

/** One change to the page, refused unless `from` occurs exactly once (a tamper that did not apply proves nothing). */
function tamper(text: string, from: string, to: string): string {
  const n = text.split(from).length - 1;
  if (n !== 1) throw new Error(`tamper target must occur exactly once, found ${n}: ${JSON.stringify(from)}`);
  return text.replace(from, to);
}

describe('parseMinutesListing on the 2026-12-10 page', () => {
  const r = parseMinutesListing(PAGE);

  it('reads the two year blocks: 20 links in 2026 and 30 in 2025 (counted by hand in the HTML)', () => {
    expect(r.entries.filter((e) => e.block === 2026)).toHaveLength(20);
    expect(r.entries.filter((e) => e.block === 2025)).toHaveLength(30);
    expect(r.problems).toEqual([]);
  });

  it('ignores the menu links and the 2015-2024 folder, which are SharePoint links outside the year blocks', () => {
    const titles = r.entries.map((e) => e.title);
    expect(titles).not.toContain('Local Rules');
    expect(titles.some((t) => /Historical/.test(t))).toBe(false);
  });

  it('reads date, title and link; decodes &nbsp; and reads a title with no space after the date', () => {
    expect(r.entries[0]).toEqual({
      block: 2026,
      date: '2026-08-25',
      title: '2026-08-25 Council Meeting Minutes',
      url: 'https://monroecounty99.sharepoint.com/:b:/s/TSDHelpdesk/IQAsMEHHROEPQJzD9Y87i_rSARjHbQ47LEoJBqnVyK8FrvU?e=IsivAT',
      kind: 'council',
      signed: false,
    });
    expect(r.entries[1]).toMatchObject({ date: '2026-08-11', title: '2026-08-11Council Meeting Minutes', kind: 'council' });
    const joint = r.entries.find((e) => e.date === '2026-02-16')!;
    expect(joint.title).toBe('2026-02-16 Joint Executive Session Of Council And The Commissioners Meeting Minutes');
    expect(joint.kind).toBe('joint');
  });

  it('marks SIGNED copies (with or without "with Exhibits" and a trailing period)', () => {
    const signed = (d: string) => r.entries.find((e) => e.date === d)!.signed;
    expect(signed('2026-02-10')).toBe(true);
    expect(signed('2025-11-10')).toBe(true); // "SIGNED."
    expect(signed('2025-07-22')).toBe(true); // "SIGNED with Exhibits"
    expect(signed('2026-07-28')).toBe(false);
  });

  it('sorts each meeting into a kind; only council and special meetings are read for votes', () => {
    const kinds = (k: string) => r.entries.filter((e) => e.kind === k).map((e) => e.date);
    expect(kinds('special')).toEqual(['2025-08-26']);
    expect(kinds('executive')).toEqual(['2026-01-13', '2025-01-28']);
    expect(kinds('work_session')).toEqual(['2025-08-29', '2025-08-08']);
    expect(kinds('joint')).toEqual(['2026-06-30', '2026-06-11', '2026-02-16', '2026-02-09', '2025-02-27']);
    expect(kinds('other')).toEqual(['2025-03-04']); // "PAC Minutes SIGNED"
    expect(kinds('council')).toHaveLength(50 - 1 - 2 - 2 - 5 - 1);
  });
});

describe('meetingsToRead', () => {
  it('keeps one copy per council or special meeting, newest first: 40 on this page', () => {
    const { meetings: picked, conflicts } = meetingsToRead(parseMinutesListing(PAGE).entries);
    expect(conflicts).toEqual([]);
    expect(picked).toHaveLength(40);
    expect(new Set(picked.map((p) => p.date)).size).toBe(40);
    expect(picked.every((p) => p.kind === 'council' || p.kind === 'special')).toBe(true);
    expect(picked[0].date).toBe('2026-08-25');
    // The page lists 2026-01-13 above 2026-01-27; the pick is ordered by date, not by page order.
    expect(picked.map((p) => p.date)).toEqual([...picked.map((p) => p.date)].sort().reverse());
  });

  it('prefers the unsigned digital copy when a meeting has both (control: an unsigned twin added for 2026-02-10)', () => {
    const signedLink =
      '<p><strong><a href="https://monroecounty99.sharepoint.com/:b:/s/TSDHelpdesk/IQDF-EmqBg0fSbkyS7zssEm4AbepjPL9sAz6uQQ-mh6n4XQ?e=5Mbteb" target="_blank" rel="noopener">2026-02-10 Council Meeting Minutes SIGNED</a></strong></p>';
    const twin =
      '<p><strong><a href="https://monroecounty99.sharepoint.com/:b:/s/TSDHelpdesk/UNSIGNEDTWIN?e=x" target="_blank">2026-02-10 Council Meeting Minutes</a></strong></p>';
    // Signed listed first, then unsigned; and the reverse order. Both must pick the unsigned copy.
    for (const page of [tamper(PAGE, signedLink, signedLink + twin), tamper(PAGE, signedLink, twin + signedLink)]) {
      const picked = meetingsToRead(parseMinutesListing(page).entries).meetings.filter((p) => p.date === '2026-02-10');
      expect(picked).toHaveLength(1);
      expect(picked[0].signed).toBe(false);
      expect(picked[0].url).toContain('UNSIGNEDTWIN');
      expect(picked[0].otherCopies.map((c) => c.signed)).toEqual([true]);
    }
  });

  it('keeps the SIGNED copy when it is the only one', () => {
    const picked = meetingsToRead(parseMinutesListing(PAGE).entries).meetings.find((p) => p.date === '2026-02-10')!;
    expect(picked.signed).toBe(true);
    expect(picked.otherCopies).toEqual([]);
  });

  it('two unsigned copies of one meeting are a conflict, not a silent pick; the meeting is not read', () => {
    const link =
      '<p><strong><a href="https://monroecounty99.sharepoint.com/:b:/s/TSDHelpdesk/IQAcMVcJbIzmS49hQWMBtCbSAXyPkCCmYRczEqWUafQ3pZg?e=nlhGcr" target="_blank" rel="noopener">2026-07-28 Council Meeting Minutes</a></strong></p>';
    const twin = '<p><strong><a href="https://monroecounty99.sharepoint.com/:b:/s/X/SECOND?e=1">2026-07-28 Council Meeting Minutes</a></strong></p>';
    const entries = parseMinutesListing(tamper(PAGE, link, link + twin)).entries;
    const r = meetingsToRead(entries);
    expect(r.meetings.some((m) => m.date === '2026-07-28')).toBe(false);
    expect(r.meetings).toHaveLength(39);
    expect(r.conflicts).toEqual([{ date: '2026-07-28', kind: 'council', urls: [expect.stringContaining('nlhGcr'), expect.stringContaining('SECOND')] }]);
  });
});

describe('parseMinutesListing strictness', () => {
  it('a page with no year blocks throws: a changed page is never "no meetings"', () => {
    const t = tamper(tamper(PAGE, '>Meeting Minutes 2026</p>', '>Minutes</p>'), '>Meeting Minutes 2025</p>', '>Older</p>');
    expect(() => parseMinutesListing(t)).toThrow(/no "Meeting Minutes <year>" block/);
  });

  it('a link with no leading date is a problem, verbatim', () => {
    const t = tamper(PAGE, '>2026-03-10 Council Meeting Minutes</a>', '>March 10 Council Meeting Minutes</a>');
    const r = parseMinutesListing(t);
    expect(r.entries).toHaveLength(49);
    expect(r.problems).toEqual(['no date: "March 10 Council Meeting Minutes"']);
  });

  it('a date outside its year block is a problem (a 2025 meeting filed under 2026)', () => {
    const t = tamper(PAGE, '>2026-03-10 Council Meeting Minutes</a>', '>2025-03-10 Council Meeting Minutes</a>');
    const r = parseMinutesListing(t);
    expect(r.problems).toEqual(['2025-03-10 is listed under 2026: "2025-03-10 Council Meeting Minutes"']);
    expect(r.entries).toHaveLength(49);
  });

  it('a link to another host inside a year block is a problem', () => {
    const t = tamper(
      PAGE,
      'href="https://monroecounty99.sharepoint.com/:b:/s/TSDHelpdesk/IQDw5tFRBH20SbMyl5rSfmWaAUQsb-EZJ7rllO-AN8BCzXw?e=mPKPRT"',
      'href="https://example.com/minutes.pdf"',
    );
    const r = parseMinutesListing(t);
    expect(r.problems).toEqual(['not a monroecounty99.sharepoint.com link: "2026-03-10 Council Meeting Minutes" https://example.com/minutes.pdf']);
  });
});
