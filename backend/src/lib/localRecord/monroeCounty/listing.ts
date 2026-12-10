// Reads the Monroe County Council minutes list page
// (https://www.in.gov/counties/monroe/Departments/council/county-council-meeting-minutes).
//
// The page is an in.gov template. Its menus also hold SharePoint links ("Local Rules", the 2015-2024 folder), so the
// reader is bounded by the page's own structure: one block per year, each opened by `<p class="title">Meeting Minutes
// <year></p>` and holding one link per file. Nothing outside those blocks is read. A link inside a block that does not
// read cleanly is a problem, verbatim; a page with no year blocks throws, so a changed page is never "no meetings".

export type ListedKind = 'council' | 'special' | 'executive' | 'work_session' | 'joint' | 'other';

export interface ListedMinutes {
  /** The year of the block the link sits in. */
  block: number;
  /** ISO date printed at the start of the link text. */
  date: string;
  /** Link text, entities decoded and spaces collapsed. */
  title: string;
  /** The share link as printed (fetchers add download=1). */
  url: string;
  kind: ListedKind;
  /** "SIGNED" in the title: the signed copy, so far always a copier scan. */
  signed: boolean;
}

export interface MinutesListing {
  entries: ListedMinutes[];
  problems: string[];
}

/** One meeting to read, and the copies passed over for it. */
export interface MeetingToRead extends ListedMinutes {
  otherCopies: ListedMinutes[];
}

const FILE_HOST = 'monroecounty99.sharepoint.com';
const BLOCK_TITLE = /<p class="title"\s*>\s*Meeting Minutes (\d{4})\s*<\/p>/g;
const LINK = /<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g;
const LEADING_DATE = /^(\d{4})-(\d{2})-(\d{2})(?=\D|$)/;

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', '#39': "'" };

function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&(#?\w+);/g, (m, e: string) => ENTITIES[e] ?? (e.startsWith('#') ? String.fromCodePoint(Number(e.slice(1))) : m))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Classify by the words of the title. Order matters: "Joint Executive Session" is a joint meeting. "Council" has no
 * leading word boundary because the page prints "2026-08-11Council Meeting Minutes".
 */
export function listedKind(title: string): ListedKind {
  if (/\bJoint\b/i.test(title)) return 'joint';
  if (/\bExecutive Session\b/i.test(title)) return 'executive';
  if (/\bWork Session\b/i.test(title)) return 'work_session';
  if (/Council Special Meeting\b/i.test(title)) return 'special';
  if (/Council Meeting Minutes\b/i.test(title)) return 'council';
  return 'other';
}

export function parseMinutesListing(html: string): MinutesListing {
  const starts = [...html.matchAll(BLOCK_TITLE)];
  if (!starts.length) throw new Error('Monroe County minutes list: no "Meeting Minutes <year>" block on the page');
  const entries: ListedMinutes[] = [];
  const problems: string[] = [];
  for (let b = 0; b < starts.length; b++) {
    const block = Number(starts[b][1]);
    const from = starts[b].index! + starts[b][0].length;
    // A block ends at the next block's title, or at the end of the bucket's own <div> for the last one.
    const to = b + 1 < starts.length ? starts[b + 1].index! : html.indexOf('</div>', html.indexOf('<div', from));
    if (to < 0) throw new Error(`Monroe County minutes list: block ${block} has no end`);
    for (const m of html.slice(from, to).matchAll(LINK)) {
      const url = text(m[1]);
      const title = text(m[2]);
      const d = LEADING_DATE.exec(title);
      if (!d) {
        problems.push(`no date: ${JSON.stringify(title)}`);
        continue;
      }
      let host = '';
      try {
        host = new URL(url).host;
      } catch {
        // falls through to the host check
      }
      if (host !== FILE_HOST) {
        problems.push(`not a ${FILE_HOST} link: ${JSON.stringify(title)} ${url}`);
        continue;
      }
      const date = `${d[1]}-${d[2]}-${d[3]}`;
      if (Number(d[1]) !== block) {
        problems.push(`${date} is listed under ${block}: ${JSON.stringify(title)}`);
        continue;
      }
      entries.push({ block, date, title, url, kind: listedKind(title), signed: /\bSIGNED\b/i.test(title) });
    }
  }
  return { entries, problems };
}

/**
 * The council and special meetings to read, newest first, one copy each. When a meeting has a signed and an unsigned
 * copy, the unsigned one is read: so far every signed copy is a copier scan, and the unsigned one may be digital.
 * Two unsigned (or two signed) copies of one meeting are a conflict and the meeting is not read: which one governs is
 * a person's call.
 */
export function meetingsToRead(entries: ListedMinutes[]): {
  meetings: MeetingToRead[];
  conflicts: { date: string; kind: ListedKind; urls: string[] }[];
} {
  const byMeeting = new Map<string, ListedMinutes[]>();
  for (const e of entries) {
    if (e.kind !== 'council' && e.kind !== 'special') continue;
    const key = `${e.date} ${e.kind}`;
    byMeeting.set(key, [...(byMeeting.get(key) ?? []), e]);
  }
  const out: MeetingToRead[] = [];
  const conflicts: { date: string; kind: ListedKind; urls: string[] }[] = [];
  for (const copies of byMeeting.values()) {
    const unsigned = copies.filter((c) => !c.signed);
    const pool = unsigned.length ? unsigned : copies;
    if (pool.length > 1) {
      conflicts.push({ date: pool[0].date, kind: pool[0].kind, urls: pool.map((c) => c.url) });
      continue;
    }
    out.push({ ...pool[0], otherCopies: copies.filter((c) => c !== pool[0]) });
  }
  return { meetings: out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)), conflicts };
}
