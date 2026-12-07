/**
 * The credit line for one county banner, in the ONE shape essentials' generator parses.
 *
 * 🔴🔴 AN UNPARSEABLE CREDIT LINE SHIPS SILENTLY. `scripts/gen-banners-json.mjs` in the
 * essentials repo reads exactly this, and an asset it cannot parse lands in the output's
 * `uncredited` array while the run still EXITS 0 and reports `unparsed 0`. Three banners are
 * being skipped for that reason today (Portland ME, Springfield MO, West Valley City UT), and
 * on 2026-12-03 all seven new Indiana city banners were a merge away from shipping with no
 * credit at all. Nothing fails; the credit just disappears.
 *
 *     //   <key> - <title> | <author> | <licence> (<W>x<H>, anchor <anchor>)
 *
 * 🔴 THE `<key> -` PREFIX IS LOAD-BEARING. `//   X.jpg | Someone | CC BY-SA 4.0` does not
 * parse: no key, no dash. The shape here is Indiana's, which is live for all 92 counties:
 *
 *     //   adams-county-in - Muensterberg Plaza and Clock Tower - June 2015 02 | Amy Huser | Public domain (3941x2954, anchor 0.35)
 *
 * ⚠ Note that Adams' own TITLE contains " - ". That is fine, and it is why `splitFirst` below
 * splits the key off at the FIRST separator and never with a greedy or global split.
 *
 * ## What the author field actually holds
 *
 * 🔴 `author` COMES OUT OF COMMONS AS RAW HTML, and the pipe-separated format has no way to
 * carry it. Measured on Nebraska's 81 chosen photographs, 2026-12-07: 76 are a single `<a>`
 * element, 9 of those a `redlink` anchor for a user page that does not exist, and 5 are
 * already plain text. The `&amp;` entities that appear are all inside the `href`, never in the
 * visible text, and no visible name contains `<`, `>` or `|`.
 *
 * So taking the element's visible text is enough HERE — but `stripHtml` still decodes the five
 * named entities and `&#NN;`, because "no entity reached the visible text" is a fact about one
 * state's 81 files, not a property of Commons. The next state is not bound by it.
 *
 * ▶ A pipe in any field would split the line into the wrong parts, so `creditLine` REFUSES
 *   rather than emitting a line that parses into something untrue.
 */

/** The five XML entities plus numeric escapes. Decoded AFTER tags are removed, never before. */
const NAMED: Record<string, string> = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': ' ',
};

/**
 * The visible text of an HTML fragment.
 *
 * 🔴 ORDER MATTERS AND THE OBVIOUS ORDER IS WRONG. Decoding entities first turns `&lt;b&gt;`
 * into `<b>`, which the tag-strip then eats — so a name that legitimately contained angle
 * brackets would lose them, and worse, `&lt;script&gt;` would be silently converted into
 * something that looks like markup. Strip first, decode second.
 */
export function stripHtml(raw: string): string {
  const withoutTags = raw.replace(/<[^>]*>/g, '');
  const decoded = withoutTags
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&[a-zA-Z]+;/g, (m) => NAMED[m.toLowerCase()] ?? m);
  return decoded.replace(/\s+/g, ' ').trim();
}

/**
 * The registry key for a county, as Indiana's 92 live entries spell it:
 * `St. Joseph County` → `st-joseph-county-in`, `DeKalb` → `dekalb-county-in`,
 * `LaPorte` → `laporte-county-in`.
 *
 * ⚠ `County` is NOT stripped and re-added — a name that does not end in "County" keeps
 * whatever it has, because Louisiana's parishes and Alaska's boroughs are coming.
 */
export function countyKey(countyName: string, stateUsps: string): string {
  const slug = countyName
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
  return `${slug}-${stateUsps.toLowerCase()}`;
}

/** `File:Some Place 01.jpg` → `Some Place 01`. The prefix and the extension are not the title. */
export function titleOf(commonsTitle: string): string {
  return commonsTitle
    .replace(/^File:/i, '')
    .replace(/\.(jpe?g|png|tiff?|webp|gif)$/i, '')
    .replace(/_/g, ' ')
    .trim();
}

export interface BannerRow {
  countyName: string;
  stateUsps: string;
  commonsTitle: string;
  author: string;
  licence: string;
  width: number;
  height: number;
  verticalAnchor: number | string | null;
}

export class UnshippableCredit extends Error {}

/**
 * One registry comment line. Throws rather than returning a line that would parse wrongly or
 * land in `uncredited`: a credit that disappears is worse than a build that stops.
 */
export function creditLine(row: BannerRow): string {
  const key = countyKey(row.countyName, row.stateUsps);
  const title = titleOf(row.commonsTitle);
  const author = stripHtml(row.author ?? '');
  const licence = (row.licence ?? '').trim();

  const problems: string[] = [];
  if (!title) problems.push('no title');
  if (!author) problems.push('no author');
  if (!licence) problems.push('no licence');
  // 🔴 A pipe anywhere splits the line into the wrong fields and the generator never complains.
  for (const [name, v] of [['title', title], ['author', author], ['licence', licence]] as const) {
    if (v.includes('|')) problems.push(`${name} contains a pipe`);
  }
  // the key's own separator: a key with " - " in it would steal the title's first words
  if (key.includes(' ')) problems.push('key contains a space');
  if (!Number.isFinite(row.width) || !Number.isFinite(row.height) || row.width <= 0 || row.height <= 0) {
    problems.push('no usable dimensions');
  }
  if (problems.length) {
    throw new UnshippableCredit(`${key}: ${problems.join('; ')}`);
  }

  const anchor = row.verticalAnchor === null || row.verticalAnchor === undefined
    ? null
    : Number(row.verticalAnchor);
  const anchorPart = anchor === null || !Number.isFinite(anchor) ? '' : `, anchor ${anchor.toFixed(2)}`;
  return `  //   ${key} - ${title} | ${author} | ${licence} (${row.width}x${row.height}${anchorPart})`;
}

/** Split once, at the first separator — the generator's own rule, and what Adams depends on. */
export function splitFirst(line: string, sep: string): [string, string] {
  const i = line.indexOf(sep);
  return i < 0 ? [line, ''] : [line.slice(0, i), line.slice(i + sep.length)];
}

export interface ParsedCredit { key: string; title: string; author: string; licence: string }

/**
 * Read a line back the way the generator does — and SAY WHICH RULE REJECTED IT.
 *
 * 🔴🔴 THE REASON IS NOT A CONVENIENCE; IT IS WHAT MAKES EACH RULE TESTABLE. Written as a
 * chain of `return null`s, this had a rule no test could reach: breaking the "a line needs a
 * `<key> -` prefix" check changed NOTHING, because a line without that prefix also fails the
 * three-fields check a line later, and the suite stayed green through the tamper. Two gates
 * catching one fault hide each other, and a gate no control reaches is untested.
 * ▶ Return the reason, assert the reason, and each rule stands on its own.
 */
export function explainCreditLine(line: string): { ok: true; value: ParsedCredit } | { ok: false; why: string } {
  const m = /^\s*\/\/\s+(.*)$/.exec(line);
  if (!m) return { ok: false, why: 'not a comment line' };
  const body = m[1];
  // the `<key> -` prefix, which is load-bearing and is what `EvansvilleSkyline.jpg | …` lacks
  if (!body.includes(' - ')) return { ok: false, why: 'no key separator' };
  const [rawKey, rest] = splitFirst(body, ' - ');
  const key = rawKey.trim();
  // ⚠ NO `if (!key)` HERE, DELIBERATELY. A key cannot be empty by the time we get this far:
  // the `\s+` in the regex above has already eaten any leading whitespace, so a line written
  // `//    - Title | A | L` arrives as `- Title | A | L`, which has no ' - ' at all and is
  // refused one line up. A branch for it would be a rule no test could ever reach — the same
  // fault this function was rewritten to remove. Checked by trying to write that test.
  if (key.includes('|')) return { ok: false, why: 'pipe before the key separator' };
  const parts = rest.split('|').map((p) => p.trim());
  if (parts.length !== 3) return { ok: false, why: `expected 3 fields, found ${parts.length}` };
  const licence = parts[2].replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (!parts[0]) return { ok: false, why: 'empty title' };
  if (!parts[1]) return { ok: false, why: 'empty author' };
  if (!licence) return { ok: false, why: 'empty licence' };
  return { ok: true, value: { key, title: parts[0], author: parts[1], licence } };
}

/** The same rules, for callers that only need the answer. */
export function parseCreditLine(line: string): ParsedCredit | null {
  const r = explainCreditLine(line);
  return r.ok ? r.value : null;
}
