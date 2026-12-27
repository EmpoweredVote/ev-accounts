/**
 * stage5OlderSeason.ts — a person about to be written as a blank, while an older season placed them on a page that is
 * not among this topic's findings. Read that page before the write. Found in guns step 62: a person placed in Season 2
 * on a council release was coded "fits no rung" because three searches never brought that release.
 */
export interface OlderAnswer { politician_id: string; season: string; value: number; sources: string[] | null }
export interface OlderUnread { politician_id: string; season: string; value: number; unread: string[] }

/** One federal bill has a text on govinfo.gov and a page on congress.gov; both name it by congress, kind and number. */
const KIND: Record<string, string> = {
  'senate-bill': 's', 'house-bill': 'hr', 'senate-joint-resolution': 'sjres', 'house-joint-resolution': 'hjres',
  'senate-resolution': 'sres', 'house-resolution': 'hres', 'senate-concurrent-resolution': 'sconres', 'house-concurrent-resolution': 'hconres',
};
function federalBill(u: string): string | null {
  const g = /govinfo\.gov\/.*BILLS-(\d+)([a-z]+?)(\d+)[a-z]+/i.exec(u);
  if (g) return `bill:${g[1]}${g[2].toLowerCase()}${g[3]}`;
  const c = /congress\.gov\/bill\/(\d+)[a-z]{2}-congress\/([a-z-]+)\/(\d+)/i.exec(u);
  return c && KIND[c[2].toLowerCase()] ? `bill:${c[1]}${KIND[c[2].toLowerCase()]}${c[3]}` : null;
}
const sameUrl = (u: string) => federalBill(u) ?? u.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/#.*$/, '').replace(/\/+$/, '');

/** `read` = politician id → the urls of that person's findings on this topic. */
export function olderSeasonUnread(
  outcomes: { politician_id: string; outcome: string }[],
  older: OlderAnswer[],
  read: Map<string, string[]>,
): OlderUnread[] {
  const blank = new Set(outcomes.filter((x) => x.outcome !== 'seated').map((x) => x.politician_id));
  return older.flatMap((a) => {
    if (!blank.has(a.politician_id) || !(a.value > 0)) return [];
    const have = new Set((read.get(a.politician_id) ?? []).map(sameUrl));
    const unread = (a.sources ?? []).filter((u) => !have.has(sameUrl(u)));
    return unread.length ? [{ politician_id: a.politician_id, season: a.season, value: a.value, unread }] : [];
  });
}
