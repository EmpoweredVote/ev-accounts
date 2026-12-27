/**
 * Who is speaking, read from the Congressional Record's own speaker labels.
 *
 * The Record prints a member's name once, where the turn opens ("  Mr. BOOKER. Mr. President, ..."), and the
 * turn can run to tens of thousands of characters, so `checkNameProximity` (500 characters) refuses a true
 * quote. This check answers yes when the label that opens the turn is this person's.
 *
 * 🔴 It fails closed:
 *   - a label with a state ("Mr. SMITH of New Jersey") means a namesake sits in that chamber, and the state of
 *     the person is not known here, so it refuses;
 *   - indented text is printed matter the member put in the Record (a letter, an article, a bill), not speech.
 *     On 2021-01-19 a letter from a local club stood in a member's turn (and GPO's metadata gave that turn to
 *     another member of the same surname);
 *   - every place the quote is printed must pass.
 */
import { lastNameOf, normalizeText } from './researchVerifier.js';
import type { Attribution, AttributionNames } from './headingAttribution.js';

const CREC_PAGE = /^https?:\/\/(?:www\.)?govinfo\.gov\/content\/pkg\/CREC-\d{4}-\d{2}-\d{2}\/html\/CREC-[\w.-]+\.htm$/i;
export const isRecordPage = (url: string): boolean => CREC_PAGE.test(url.trim());

/** Capitals are load-bearing: "Mr. Padilla's amendment" is prose about him, "Mr. PADILLA." is him talking. */
const NAME = String.raw`(?:[A-Z][A-Za-z]{0,3})?[A-Z'’-]{2,}`;
const LABEL = new RegExp(String.raw`^ {1,4}(?:(?:Mr|Mrs|Ms|Miss|Dr)\.? (?:(?:Manager|Counsel) )?((?:(?:[A-Z]\.|${NAME}) )*${NAME})( (?:of|from) [A-Z][A-Za-z ]+?)?|(The (?:[A-Za-z]+ )?(?:PRESIDING OFFICER|SPEAKER|PRESIDENT|CHAIR|CLERK)(?: pro tempore)?(?: \([^)]*\))?))\. `, '');
/** Speech wraps to the margin and opens a paragraph with two spaces; inserted matter is set in by five or more. */
const INSERT_INDENT = 5;

interface RecordLine { text: string; speaker: string | null; state: boolean; insert: boolean }

export function recordLines(html: string): RecordLine[] {
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '');
  let speaker: string | null = null, state = false;
  return text.split(/\r?\n/).map((raw) => {
    const m = LABEL.exec(raw);
    if (m) { speaker = m[3] ? null : m[1]; state = !!m[2]; }
    return { text: raw, speaker, state, insert: /^ */.exec(raw)![0].length >= INSERT_INDENT };
  });
}

const fold = (s: string): string => normalizeText(s).replace(/[^\p{L}]+/gu, '');

export function recordAttribution(html: string, span: string, names: AttributionNames): Attribution {
  const lines = recordLines(html).filter((l) => l.text.trim());
  const starts: number[] = [];
  let page = '';
  for (const l of lines) { starts.push(page.length); page += `${normalizeText(l.text)} `; }
  const needle = normalizeText(span);
  const mine = new Set([names.lastName, lastNameOf(names.fullName), ...(names.aliases ?? []).map(lastNameOf)].map(fold).filter(Boolean));
  // "Blunt Rochester", "Van Hollen", "Cortez Masto": the label prints the whole family name.
  const words = names.fullName.replace(/,.*$/, '').split(/\s+/);
  for (let k = 1; k < words.length; k++) mine.add(fold(words.slice(k).join(' ')));
  let verdict: Attribution = { ok: false, why: 'quote not found in the Record page' };
  if (!needle) return verdict;
  for (let o = page.indexOf(needle); o !== -1; o = page.indexOf(needle, o + 1)) {
    const hit = lines.filter((_, i) => starts[i] < o + needle.length && (starts[i + 1] ?? page.length) > o);
    const who = hit[0].speaker;
    if (!who || hit.some((l) => l.speaker !== who || l.state !== hit[0].state)) return { ok: false, why: 'the quote is not inside one member’s turn' };
    if (hit.some((l) => l.insert)) return { ok: false, why: 'the quote is printed matter inside the turn, not speech' };
    if (hit[0].state) return { ok: false, why: 'the label carries a state, so a namesake sits in the chamber' };
    if (!mine.has(fold(who))) return { ok: false, why: `the speaker is ${who}` };
    verdict = { ok: true, by: 'record' };
  }
  return verdict;
}
