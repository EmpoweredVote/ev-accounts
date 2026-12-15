// The Ellettsville town website's document center (Core Business Technologies "eGov", ellettsville.in.us/egov/...):
// the "Minutes" category of the Town Council department, 25 rows a page, newest first.
//
// A page is GET <list URL>&app=4&sect=content&path=&act=&id=&page=4_<n>&order= : the request the page's own script
// builds (searchForm in /egov/include/js/public.js, read 2026-12-13). Each row is a table row whose link is
// center.egov?view=item&id=<n> (the file itself) and whose first cell is the date it was posted.
//
// The title is the clerk's own and carries the meeting date in one of two forms: "Town Council Meeting Minutes 03-23-26"
// (from 2024) or "Town Council Meeting Minutes July 24, 2023" (before). The category also holds other bodies' minutes
// ("Redevelopment Commission Minutes 04-14-25"); only titles starting "Town Council" are the council's.

export const ITEM_URL = 'https://ellettsville.in.us/egov/apps/document/center.egov?view=item&id=';

export interface ListedFile {
  id: string;
  title: string;
  /** The date the site says the file was posted (MM/DD/YYYY as YYYY-MM-DD). */
  posted: string;
  /** The meeting date the title prints, YYYY-MM-DD; null when the title prints none we can read. */
  date: string | null;
  url: string;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');

/** The meeting date a title prints. Two-digit years are 20YY. */
export function titleDate(title: string): string | null {
  const num = /\b(\d{1,2})-(\d{1,2})-(\d{2}|\d{4})\b/.exec(title);
  if (num) {
    const y = num[3].length === 2 ? `20${num[3]}` : num[3];
    return `${y}-${num[1].padStart(2, '0')}-${num[2].padStart(2, '0')}`;
  }
  const long = /\b(January|February|March|April|May|June|July|August|September|October|November|December|Sept)\.?\s+(\d{1,2}),?\s+(\d{4})\b/i.exec(title);
  if (long) {
    const name = long[1].toLowerCase() === 'sept' ? 'september' : long[1].toLowerCase();
    return `${long[3]}-${String(MONTHS.indexOf(name) + 1).padStart(2, '0')}-${long[2].padStart(2, '0')}`;
  }
  return null;
}

/** The rows of one listing page. */
export function parseListingPage(html: string): ListedFile[] {
  const out: ListedFile[] = [];
  const row = /<tr\b[\s\S]*?<\/tr>/gi;
  let m: RegExpExecArray | null;
  while ((m = row.exec(html))) {
    const r = m[0];
    const link = /href="[^"]*center\.egov\?view=item&(?:amp;)?id=(\d+)"[^>]*>([\s\S]*?)<\/a>/i.exec(r);
    const posted = /<td class="eGov_listSort\w*"[^>]*>\s*(\d{2})\/(\d{2})\/(\d{4})\s*<\/td>/i.exec(r);
    if (!link || !posted) continue;
    const title = decode(link[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    out.push({ id: link[1], title, posted: `${posted[3]}-${posted[1]}-${posted[2]}`, date: titleDate(title), url: `${ITEM_URL}${link[1]}` });
  }
  return out;
}

/** The URL of listing page `n` (from 1). */
export function listingPageUrl(listUrl: string, n: number): string {
  return `${listUrl}&app=4&sect=content&path=&act=&id=&page=4_${n}&order=`;
}

/** The council's minutes, and the problems that stop a listed file from being read. */
export function meetingsToRead(
  files: ListedFile[],
  fromDate: string,
): { meetings: { date: string; url: string; title: string }[]; conflicts: { date: string; urls: string[] }[]; undated: ListedFile[] } {
  const council = files.filter((f) => /^Town Council\b/i.test(f.title) && /\bMinutes\b/i.test(f.title));
  const undated = council.filter((f) => f.date === null);
  const byDate = new Map<string, ListedFile[]>();
  for (const f of council) {
    if (!f.date || f.date < fromDate) continue;
    byDate.set(f.date, [...(byDate.get(f.date) ?? []), f]);
  }
  const meetings: { date: string; url: string; title: string }[] = [];
  const conflicts: { date: string; urls: string[] }[] = [];
  for (const [date, list] of [...byDate.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    // Two files listed for one date (a work session beside the regular meeting, or a file posted twice): the
    // summary and the store key a meeting by date, so neither is read until a person decides.
    if (list.length > 1) conflicts.push({ date, urls: list.map((f) => f.url) });
    else meetings.push({ date, url: list[0].url, title: list[0].title });
  }
  return { meetings, conflicts, undated: undated.filter((f) => f.posted >= fromDate) };
}
