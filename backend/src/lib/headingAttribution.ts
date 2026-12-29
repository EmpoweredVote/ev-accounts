/**
 * Who is speaking, read from a page's own headings.
 *
 * `checkNameProximity` wants the name within 500 characters of the quote. A candidate questionnaire
 * prints the name once, in its heading, and then runs to thousands of characters of answers, so a true
 * quote fails. This check is consulted only after that one says `name_not_present`. It answers yes when
 * the heading that GOVERNS the quote names the person:
 *
 *   section — the nearest person marker above the quote (a heading, a stand-alone bold name, or a
 *             speaker label such as "Ed Flynn:") is this person's;
 *   title   — there is no such marker down to the page's own h1, the h1 names this person and nobody
 *             else, and the quote is an answer under a printed question. A candidate profile counts too:
 *             the h1 is the name alone, a biography follows, and the quote is under a heading "Answers
 *             to questionnaire" (the biography's own reported speech is above that heading);
 *   form    — a PDF questionnaire whose one candidate-name field, in its opening, is this person's.
 *
 * 🔴 It fails closed. Anything between the marker and the quote that LOOKS like another person (another
 * heading, a caption, a stand-alone name, a speaker label), or any reported speech ("… said"), refuses
 * the quote. A refusal costs a better passage; a wrong acceptance puts one person's words in another's
 * mouth. A caption can refuse and never accepts. Signed opinion pages are not covered: a headline that
 * opens with a name does not say who wrote the page.
 */
import { parseHTML } from 'linkedom';
import { normalizeText } from './researchVerifier.js';
import { isRecordPage, recordAttribution } from './recordSpeaker.js';

export interface AttributionNames { fullName: string; lastName: string; aliases?: string[] }
export type Attribution = { ok: true; by: 'section' | 'title' | 'form' | 'record' } | { ok: false; why: string };

export interface Line { text: string; heading: number; bold: boolean; caption: boolean; credit: boolean }

const BLOCK = new Set(('ADDRESS ARTICLE ASIDE BLOCKQUOTE BODY BUTTON DD DETAILS DIV DL DT FIGCAPTION FIGURE FOOTER FORM '
  + 'H1 H2 H3 H4 H5 H6 HEADER HR LI MAIN NAV OL P PRE SECTION SUMMARY TABLE TBODY TD TH THEAD TR UL').split(' '));
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'TEMPLATE', 'IFRAME', 'HEAD', 'TEXTAREA']);
const CREDIT = /credit|byline|author/i;

/** The page as printed lines, in order, each with what its markup says it is. */
export function pageLines(html: string): Line[] {
  const { document } = parseHTML(html);
  const lines: Line[] = [];
  let run: { text: string; bold: boolean }[] = [];
  let ctx = { heading: 0, caption: false, credit: false };
  const flush = () => {
    const text = run.map((r) => r.text).join('').replace(/\s+/g, ' ').trim();
    if (text) lines.push({ text, ...ctx, bold: run.every((r) => r.bold || !r.text.trim()) });
    run = [];
  };
  const walk = (node: any, bold: boolean) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { run.push({ text: c.textContent, bold }); continue; }
      if (c.nodeType !== 1) continue;
      const tag = String(c.tagName).toUpperCase();
      if (SKIP.has(tag)) continue;
      if (tag === 'BR') { flush(); continue; }
      const b = bold || tag === 'B' || tag === 'STRONG';
      if (!BLOCK.has(tag)) { walk(c, b); continue; }
      flush();
      const outer = ctx;
      ctx = {
        heading: /^H[1-6]$/.test(tag) ? Number(tag[1]) : ctx.heading,
        caption: ctx.caption || tag === 'FIGCAPTION',
        credit: ctx.credit || CREDIT.test(c.getAttribute('class') ?? ''),
      };
      walk(c, b);
      flush();
      ctx = outer;
    }
  };
  walk(document.body ?? document.documentElement, false);
  flush();
  return lines;
}

/** Words that are never part of a person's name in a heading. Kept to words that are not surnames. */
const NOT_A_NAME = new Set(('a about additional affordable age all am an and answer answers april are as at august background ballot board budget '
  + 'campaign candidate candidates center city climate commission committee community congress council county crime day days december '
  + 'democrat department development district do economic economy education election elections email endorsements environment '
  + 'experience facebook february federal for general government governor health home homeless homelessness house housing how '
  + 'i if in independent infrastructure interview is it january job july june linkedin listen local march mayor mayoral media '
  + 'month more my name news no nonpartisan note november occupation october of office on opinion our party personal photo '
  + 'photos podcast police policy politics primary priorities public published q question questions read related republican '
  + 'residence runoff safety school schools senate september services share social staff state street support taxes the this '
  + 'to topics transit transportation twitter us video vision vote voter voters we website what when where which who why '
  + 'with works year years yes you your').split(' '));
/** Labels that are a form's fields, not a speaker. "Q" is a speaker: the words after it are the interviewer's. */
const FIELD = new Set(('a answer age ages campaign credit date education email employer experience family hometown job life more name neighborhood note '
  + 'occupation office party photo photos profession pronouns residence updated website').split(' '));
const TITLES = /^(sen|senator|rep|representative|gov|governor|president|mayor|vice|councilor|councilman|councilwoman|councilmember|member|commissioner|chair|supervisor|trustee|alderman|alderwoman|alderperson|assemblymember|dr|mr|mrs|ms|hon|incumbent)\.?$/i;

/** Letters only, so "Kiaʻāina", "Kia'āina" and "KIAAINA" are one name. */
const fold = (s: string): string =>
  normalizeText(s).replace(/[ʻʼ'`.]/g, '').replace(/[^a-z0-9-]+/g, ' ').trim();
const has = (hay: string, needle: string): boolean => ` ${fold(hay)} `.includes(` ${needle} `);

/** Full-name spellings: as stored, first + last without middle initials, and the person's aliases. */
function nameForms(n: AttributionNames): string[] {
  const parts = n.fullName.split(/\s+/).filter((p) => !/^\p{L}\.?$/u.test(p));
  return [...new Set([n.fullName, parts.join(' '), ...(n.aliases ?? [])].map(fold).filter((f) => f.includes(' ')))];
}

/** Runs of capitalised words that could be a person: titles dropped, runs holding a plain word dropped. */
function nameRuns(text: string): string[] {
  const runs: string[] = [];
  let cur: string[] = [];
  const end = () => {
    if (cur.length && !cur.some((w) => NOT_A_NAME.has(fold(w).replace(/s$/, '')) || NOT_A_NAME.has(fold(w)))) runs.push(cur.join(' '));
    cur = [];
  };
  for (const raw of text.split(/\s+/)) {
    const w = raw.replace(/^[^\p{L}]+/u, '').replace(/(['’]s)?[^\p{L}]*$/u, '');
    if (/^[^\p{L}\p{N}]*[("“,]/u.test(raw)) end();
    if (/^\p{Lu}[\p{L}'’ʻ.-]*$/u.test(w)) { if (TITLES.test(w)) end(); else cur.push(w); }
    else if (w && !/^(de|del|della|da|di|la|le|van|von|der|den|el|al|bin)$/.test(w)) end();
    if (/([,:;|)!?”"]|['’]s\W*)$/u.test(raw)) end();
  }
  end();
  return runs;
}

/** A speaker label at the start of a line: "Ed Flynn:", "MILLER:", "SL:", "Q:". */
function labelOf(text: string): string | null {
  const m = /^([^:]{1,45}):(?=\s|$)/u.exec(text);
  if (!m) return null;
  const words = m[1].trim().split(/\s+/);
  return words.length <= 5 && words.every((w) => /^\(?\p{Lu}/u.test(w) || /^(de|del|la|van|von|der)$/.test(w)) ? m[1].trim() : null;
}

/** A topic printed before a question ("Homelessness: What would you do?"). Never a speaker. */
const TOPIC_LABEL = new Set(('budget climate economy education environment homelessness housing infrastructure taxes transit '
  + 'transportation').split(' '));
const PROFILE_BOX = /^(?:contact information|social media)$/i;
const ANSWERS_HEADING = /^answers to (?:the |our |this )?(?:candidate )?questionnaire:?$/i;

type Mark = 'ours' | 'other' | null;
const REPORTED = new RegExp('[”"]\\s*,?\\s*(?:\\S+\\s+){0,5}(?:said|says|told|added|wrote|argued)\\b'
  + '|\\b(?!(?:We|You|People|They|And|But|As|I)\\b)\\p{Lu}[\\p{L}\'’-]+ (?:said|says|told|added|argued)\\b'
  + '|\\b(?:said|says|added|according to) (?!(?:I|We)\\b)\\p{Lu}', 'u');
const isQuestion = (l: Line): boolean => (l.bold || l.heading > 0) && /\?["”)]?$/.test(l.text);

const ABOUT_SOMEONE = (run: string): RegExp =>
  new RegExp(`(?:^[^\\p{L}]*|\\b(?:is|are|was|does|did|has|will|would|can|with|about)\\s+(?:\\p{Lu}\\S*\\s+)?)${run.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u');

/** What one line says about who speaks after it. `introduced` = our full name has headed something above. */
function markOf(l: Line, forms: string[], n: AttributionNames, introduced: boolean, rivals: string[]): Mark {
  if (l.credit) return null;
  const ours = (s: string) => forms.some((f) => has(s, f));
  const last = fold(n.lastName);
  const label = labelOf(l.text);
  if (label) {
    const f = fold(label);
    if (forms.includes(fold(label.split(/\s+/).filter((w) => !TITLES.test(w)).join(' ')))) return 'ours';
    const initials = (s: string) => fold(s).split(' ').map((w) => w[0]).join('');
    const short = (r: string) => f === fold(r).split(' ').pop() || f === initials(r);
    if (introduced && (f === last || forms.some((x) => f === initials(x)))) return rivals.some(short) ? 'other' : 'ours';
    // 🔴 Any other label is another speaker, an outlet or initials included ("Street Roots:", "WE:" for Wes
    // Early); reading "WE" as the word "we" gave an interviewer's question to the mayor. Only form fields are not.
    if (!f.split(' ').some((w) => FIELD.has(w)) && !(isQuestion(l) && TOPIC_LABEL.has(f))) return 'other';
  }
  const words = l.text.split(' ').length;
  if (l.heading || l.bold) {
    const runs = nameRuns(l.text);
    if (ours(l.text)) {
      const rest = runs.filter((r) => r.includes(' ') && !ours(r));
      return rest.length || /\bvs?\b\.?|\bversus\b/i.test(l.text) ? 'other' : l.heading === 1 || words <= 12 ? 'ours' : null;
    }
    // A question is put to whoever is speaking; the places it mentions ("Fort Worth's City Council") are
    // not speakers. It still refuses when it opens with a name or asks about one ("Why is Jane Doe …?").
    const suspect = isQuestion(l) ? runs.filter((r) => ABOUT_SOMEONE(r).test(l.text)) : runs;
    return suspect.some((r) => r.includes(' ')) || (words === 1 && runs.length > 0) ? 'other' : null;
  }
  // Plain text: a line that is a name, or opens with one ("Sam Adams, Multnomah County Commissioner").
  // A "by …" line says who wrote the page up, not who is answering.
  if (words > 14 || ours(l.text) || /^by\s/i.test(l.text)) return null;
  const head = l.text.split(/\s*(?:[,(|:]|\s[-–—]\s)/u)[0];
  const [r] = nameRuns(head);
  return r && r.includes(' ') && fold(head).endsWith(fold(r)) && head.split(' ').length <= 5 ? 'other' : null;
}

/** The h1 is about the person, not by or with them: "Five questions about Jane Doe". */
const aboutNotBy = (h1: string, forms: string[]): boolean => {
  const t = ` ${fold(h1)} `;
  return forms.some((f) => new RegExp(` (about|against|on|over|to|after|for|under|than|beat|beats|replace|replaces) (\\S+ )?${f} `).test(t));
};

/** A one-person profile: h1 = the name alone, then a biography, then "Answers to questionnaire" and the quote. */
function profileAnswer(lines: Line[], top: number, start: number, end: number, n: AttributionNames): boolean {
  const forms = nameForms(n);
  if (!forms.includes(fold(lines[top].text))) return false;
  let h = start - 1;
  while (h > top && (!lines[h].heading || isQuestion(lines[h]))) h--;
  if (h <= top || !ANSWERS_HEADING.test(lines[h].text)) return false;
  const other = (l: Line) => markOf(l, forms, n, true, []) === 'other';
  const answers = lines.slice(h + 1, end + 1);
  // Above the answers only headings and bold lines can hand the page to somebody else.
  if (lines.slice(top + 1, h).some((l) => (l.heading || l.bold) && !PROFILE_BOX.test(l.text) && other(l))) return false;
  return lines.slice(h + 1, start).some(isQuestion) && !answers.some((l) => other(l) || REPORTED.test(l.text));
}

function judge(lines: Line[], start: number, end: number, n: AttributionNames): Attribution {
  const forms = nameForms(n);
  if (lines.slice(start, end + 1).some((l) => l.heading || l.bold || l.caption)) return { ok: false, why: 'the quote is in a heading, a question or a caption' };
  let top = -1;
  for (let i = start - 1; i >= 0; i--) if (lines[i].heading === 1) { top = i; break; }
  if (top < 0) return { ok: false, why: 'no page heading above the quote' };
  const names = lines.slice(top, end + 1).map((l) => labelOf(l.text)).filter((x): x is string => !!x && x.includes(' ') && !forms.includes(fold(x)));
  const introducedAt = (i: number) => lines.slice(top, i).some((l) => {
    const label = labelOf(l.text);
    return label ? forms.includes(fold(label)) : l.heading > 0 && forms.some((f) => has(l.text, f));
  });
  for (let i = end; i > start; i--) if (markOf(lines[i], forms, n, introducedAt(i), names)) return { ok: false, why: `a name inside the quote: "${lines[i].text.slice(0, 60)}"` };
  if (profileAnswer(lines, top, start, end, n)) return { ok: true, by: 'title' };
  let found = -1;
  for (let i = start; i >= top; i--) {
    const m = markOf(lines[i], forms, n, introducedAt(i), names);
    if (m === 'other') return { ok: false, why: `another name governs: "${lines[i].text.slice(0, 60)}"` };
    if (m === 'ours') { found = i; break; }
  }
  if (found < 0) return { ok: false, why: 'no heading names the person' };
  const between = lines.slice(found === top ? top + 1 : found, end + 1);
  if (found !== top) {
    if (between.some((l) => REPORTED.test(l.text))) return { ok: false, why: 'reported speech between the name and the quote' };
    return { ok: true, by: 'section' };
  }
  if (aboutNotBy(lines[top].text, forms)) return { ok: false, why: 'the title is about the person' };
  const q = between.findIndex(isQuestion);
  if (q < 0) return { ok: false, why: 'the title names the person but the quote is not an answer to a printed question' };
  if (between.slice(q).some((l) => REPORTED.test(l.text))) return { ok: false, why: 'reported speech between the question and the quote' };
  return { ok: true, by: 'title' };
}

/** `span` is the publishable text (matchedSpan). Every place it is printed must pass. */
export function headingAttribution(source: string | Line[], span: string, names: AttributionNames): Attribution {
  const lines = typeof source === 'string' ? pageLines(source) : source;
  const starts: number[] = [];
  let page = '';
  for (const l of lines) { starts.push(page.length); page += `${normalizeText(l.text)} `; }
  const needle = normalizeText(span);
  let verdict: Attribution = { ok: false, why: 'quote not found in the page body' };
  if (!needle) return verdict;
  const lineAt = (o: number) => { let i = starts.length - 1; while (i > 0 && starts[i] > o) i--; return i; };
  for (let o = page.indexOf(needle); o !== -1; o = page.indexOf(needle, o + 1)) {
    verdict = judge(lines, lineAt(o), lineAt(o + needle.length - 1), names);
    if (!verdict.ok) return verdict;
  }
  return verdict;
}

/** How far into a questionnaire its candidate-name field may sit (normalized characters). */
export const FORM_HEAD_CHARS = 1000;

/** A PDF has no headings: accept only a form with exactly one candidate-name field, in its opening. */
export function formAttribution(pageText: string, span: string, names: AttributionNames): Attribution {
  const page = normalizeText(pageText);
  const at = page.indexOf(normalizeText(span));
  if (at < 0) return { ok: false, why: 'quote not found in the page text' };
  const fields = [...page.matchAll(/\bcandidate(?:'s)? name\b:?\s*/g)];
  const used = fields.length ? fields : [...page.matchAll(/\bname:\s*/g)];
  if (used.length !== 1) return { ok: false, why: `${used.length} candidate-name fields` };
  const field = used[0].index + used[0][0].length;
  if (field > FORM_HEAD_CHARS || field > at) return { ok: false, why: 'the candidate-name field is not in the opening' };
  if (!/\bquestionnaire\b/.test(page.slice(0, FORM_HEAD_CHARS))) return { ok: false, why: 'not a questionnaire' };
  const value = `${fold(page.slice(field, field + 80))} `;
  return nameForms(names).some((f) => value.startsWith(`${f} `)) ? { ok: true, by: 'form' } : { ok: false, why: 'the candidate-name field is someone else' };
}

/**
 * The check verifyEvidence consults after `name_not_present`. Pages are fetched once per batch; a page
 * that cannot be fetched as HTML answers no, except a PDF, which is judged on the text already verified.
 */
export function createHeadingCheck(
  fetchHtml: (url: string) => Promise<string>,
): (url: string, span: string, pageText: string, names: AttributionNames) => Promise<Attribution> {
  const pages = new Map<string, Promise<Line[] | { why: string; pdf: boolean }>>();
  const records = new Map<string, Promise<string>>();
  return async (url, span, pageText, names) => {
    if (isRecordPage(url)) {  // the Congressional Record: its speaker labels, never its headings
      if (!records.has(url)) records.set(url, fetchHtml(url));
      try { return recordAttribution(await records.get(url)!, span, names); } catch (e: any) { return { ok: false, why: String(e?.message ?? e) }; }
    }
    if (!pages.has(url)) pages.set(url, fetchHtml(url).then(pageLines).catch((e: any) => ({ why: String(e?.message ?? e), pdf: e?.code === 'not_html' && /pdf/i.test(String(e?.message)) })));
    const page = await pages.get(url)!;
    if (Array.isArray(page)) return headingAttribution(page, span, names);
    return page.pdf ? formAttribution(pageText, span, names) : { ok: false, why: page.why };
  };
}
