/**
 * stage5Summary.ts — checked, cited position summaries (plan 2026-11-22-position-summaries, task 3).
 *
 * A summary is 1-5 sentences (ruling 2026-11-22: one piece of evidence is often enough): an optional opening line in
 * plain words with no marker, then sentences whose parts each carry citations `[n]` / `[n, m]` (ruling 2026-11-22,
 * runner: one paragraph about the person, acts grouped by what they did, not one bill per sentence). A writer produces a `SummaryDraft` (sentences with finding ids); `buildSummary` renders the text,
 * numbers the sources by first use, and hashes the exact text; `lintSummary` applies the mechanical rules only
 * (whether a sentence describes the right side needs judgement and is left to the checkers). Outside-model
 * checks are `SummaryCheck`s; `summaryVerdict` combines them for one text hash. Pure.
 */
import { z } from 'zod';
import type { Finding } from './sourceStore.js';
import type { Stage5Code } from './stage5Code.js';
import { namesParty, shownSha256 } from './stage5QuoteCheck.js';

export const SummaryDraftSchema = z.object({
  politician_id: z.string().min(1),
  topic_key: z.string().min(1),
  /**
   * A sentence is either `{text, cites}` (one marker set at the end), `{parts: [{text, cites}]}` (a marker set after
   * each part, so one sentence can group several acts), or the opening line `{text, lead: true}` (no marker; it rests
   * on every finding the summary cites). Which shape is legal where is lintSummary's job, not the schema's.
   */
  sentences: z.array(z.object({
    text: z.string().optional(),
    cites: z.array(z.string()).optional(),
    parts: z.array(z.object({ text: z.string(), cites: z.array(z.string()) })).optional(),
    lead: z.boolean().optional(),
    /** doesnt-fit only: the last sentence, saying in plain words why the evidence does not place the person. No marker. */
    why: z.boolean().optional(),
  })),
});
export type SummaryDraft = z.infer<typeof SummaryDraftSchema>;

export const SummaryCheckSchema = z.object({
  politician_id: z.string().min(1),
  topic_key: z.string().min(1),
  text_sha256: z.string().min(1),
  checker: z.string().min(1),
  family: z.enum(['claude', 'gpt', 'gemini']),
  sentences: z.array(z.object({ index: z.number().int().min(0), verdict: z.enum(['pass', 'fail']), reason: z.string() })),
  verdict: z.enum(['pass', 'fail']),
  /** ISO timestamp with a zone; compared as a time, never as text. */
  at: z.string().datetime({ offset: true }),
}).refine((c) => c.verdict !== 'pass' || c.sentences.every((x) => x.verdict !== 'fail'), {
  message: 'verdict pass is invalid when any sentence fails',
  path: ['verdict'],
});
export type SummaryCheck = z.infer<typeof SummaryCheckSchema>;

/** Two findings are on "the same URL" after trimming a trailing slash and a #fragment. */
function urlKey(url: string): string {
  return url.replace(/#.*$/, '').replace(/\/+$/, '');
}

const CLOSING = /([.!?]+)$/;

/** Split a sentence into its words and its closing punctuation ('.' when it has none). */
function splitClosing(text: string): { body: string; close: string } {
  const t = text.trim();
  const m = CLOSING.exec(t);
  return m ? { body: t.slice(0, m.index).trimEnd(), close: m[1] } : { body: t, close: '.' };
}

type DraftSentence = SummaryDraft['sentences'][number];

/** The opening line and the closing "why no position" line carry no marker: each rests on every cited finding. */
const unmarked = (sn: DraftSentence): boolean => !!(sn.lead || sn.why);

/** The sentence's parts, whatever shape it was written in. The lead is one part with no cites. */
function partsOf(sn: DraftSentence): { text: string; cites: string[] }[] {
  if (sn.parts) return sn.parts;
  return [{ text: sn.text ?? '', cites: unmarked(sn) ? [] : (sn.cites ?? []) }];
}

/** Every finding id a sentence cites, in order, duplicates removed. */
function citesOf(sn: DraftSentence): string[] {
  return [...new Set(partsOf(sn).flatMap((p) => p.cites))];
}

/**
 * Render the draft: numbers by first use of a URL across the sentences in order; within a part, numbers in the
 * order it cites them, duplicates removed. A part's marker goes before its closing punctuation (the last part) or
 * before a trailing comma, semicolon or colon (any other part). The lead line carries no marker. `sentences` is
 * each rendered sentence; `cites` is each sentence's finding ids, the lead's being every id the summary cites.
 * `sha256` is of the exact UTF-8 text, no normalisation. Throws on a cite that is not among `findings`.
 */
export function buildSummary(draft: SummaryDraft, findings: Finding[]): { text: string; sources: string[]; sha256: string; sentences: string[]; cites: string[][] } {
  const byId = new Map(findings.map((f) => [f.id, f]));
  const numberOf = new Map<string, number>(); // urlKey → n
  const sources: string[] = [];
  const number = (id: string): number => {
    const f = byId.get(id);
    if (!f) throw new Error(`buildSummary: cite ${id} is not among the findings supplied`);
    const k = urlKey(f.url);
    let n = numberOf.get(k);
    if (n === undefined) { n = sources.length + 1; numberOf.set(k, n); sources.push(f.url); }
    return n;
  };
  const sentences: string[] = [];
  for (const sn of draft.sentences) {
    if (unmarked(sn)) { const { body, close } = splitClosing(sn.text ?? ''); sentences.push(`${body}${close}`); continue; }
    const ps = partsOf(sn);
    const out: string[] = [];
    ps.forEach((p, i) => {
      const nums: number[] = [];
      for (const id of p.cites) { const n = number(id); if (!nums.includes(n)) nums.push(n); }
      const last = i === ps.length - 1;
      const { body, close } = last ? splitClosing(p.text) : splitJoin(p.text);
      out.push(`${body} [${nums.join(', ')}]${close}`);
    });
    sentences.push(out.join(' ').replace(/ ([,;:])/g, '$1'));
  }
  const all = [...new Set(draft.sentences.filter((x) => !unmarked(x)).flatMap(citesOf))];
  const cites = draft.sentences.map((x) => (unmarked(x) ? all : citesOf(x)));
  const text = sentences.join(' ');
  return { text, sources, sha256: shownSha256(text), sentences, cites };
}

/** Split a non-final part into its words and a trailing `,` `;` or `:` ('' when it has none). */
function splitJoin(text: string): { body: string; close: string } {
  const t = text.trim();
  const m = /([,;:])$/.exec(t);
  return m ? { body: t.slice(0, m.index).trimEnd(), close: m[1] } : { body: t, close: '' };
}

const ABBREVIATIONS = new Set(['u.s.', 'sen.', 'rep.', 'gov.', 'mr.', 'mrs.', 'ms.', 'dr.', 'st.', 'jr.', 'sr.', 'wm.', 'chas.', 'geo.', 'no.', 'e.g.', 'i.e.', 'v.', 'vs.']);

/** True when the text holds a sentence break inside it: [.!?] then whitespace then a capital, not after an abbreviation. */
function holdsMoreThanOneSentence(text: string): boolean {
  const re = /[.!?]+(?=\s+[A-Z])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = /(\S+)$/.exec(text.slice(0, m.index + m[0].length))?.[1] ?? '';
    if (/^(?:[A-Z]\.)+$/.test(raw)) continue; // initials ("Danica A. Roem", "J.D. Diggs"), not a sentence end
    if (!ABBREVIATIONS.has(raw.toLowerCase())) return true;
  }
  return false;
}

const LADDER_WORDS = /\b(rungs?|ladder)\b/i;
const RUNG_NUMBER = /\b(?:option|position|level|step|chair)\s+[1-5]\b/i;
const REPEAT_WORDS: { re: RegExp; label: string; min: number }[] = [
  { re: /\boften\b/i, label: 'often', min: 3 },
  { re: /\bconsistently\b/i, label: 'consistently', min: 3 },
  { re: /\brepeatedly\b/i, label: 'repeatedly', min: 3 },
  { re: /\bmore than once\b/i, label: 'more than once', min: 2 },
];

const SPONSOR_VERB = String.raw`(?:co-?sponsor(?:ed|s)?|sponsor(?:ed|s)?|author(?:ed|s)?|introduced|(?:an?|the) (?:chief |prime |primary |lead |co-?)?(?:author|sponsor|patron) of)`;
const VOTE_VERB = String.raw`vot(?:ed|es)`;
/** "co-sponsored and voted for", "was an author of, and in the Senate voted for": one claim of both acts. */
const BOTH_ACTS = new RegExp(String.raw`\b${SPONSOR_VERB},? and (?:[\w'-]+,? ){0,5}?${VOTE_VERB}\b|\b${VOTE_VERB} for,? and (?:[\w'-]+,? ){0,3}?${SPONSOR_VERB}`, 'gi');
const ONE_ACT = new RegExp(String.raw`\b(?:(${SPONSOR_VERB})|(${VOTE_VERB}))\b`, 'gi');
/** ", which he co-sponsored" / "a bill she co-sponsored to": says it of that part's bill only, not of the parts after. */
const ASIDE = /\b(?:which|that|bills?|measures?|one)\s+(?:(?:he|she|they|[A-Z][\w.'-]+)\s+)?(?:also\s+)?$/;
const SPONSOR_ACTS = new Set(['sponsor', 'author']);
const VOTE_ACTS = new Set(['yea', 'nay', 'abstain']);
type ActClaim = { sponsor: boolean; vote: boolean; aside: boolean };

/** The one act claim a part makes; null when it makes none, or more than one (which bill each is about is not code's to say). */
function actClaimOf(text: string): ActClaim | null | 'unclear' {
  const both = [...text.matchAll(BOTH_ACTS)];
  const rest = both.reduce((t, m) => t.replace(m[0], ' '.repeat(m[0].length)), text);
  const single = [...rest.matchAll(ONE_ACT)];
  if (both.length + single.length === 0) return null;
  if (both.length + single.length > 1) return 'unclear';
  if (both.length) return { sponsor: true, vote: true, aside: false };
  const m = single[0];
  return { sponsor: !!m[1], vote: !!m[2], aside: ASIDE.test(text.slice(0, m.index)) };
}

/**
 * "Sponsored" or "voted" said of a bill whose cited findings show no such act. Code can decide this, so no checker
 * should have to: in the 2026-11-22 consistency test a summary saying "co-sponsored and voted for" of a bill with a
 * vote only had passed every earlier check, and the tuned checker still missed it in one run of five.
 *
 * Only the clear cases are refused. A part that makes exactly one claim ("voted for", "co-sponsored", or the joined
 * "co-sponsored and voted for") claims it of every bill that part cites; a part with no such word inherits the claim
 * of the last part that made one outright ("... bills to A [1] and to B [2]"), but not an aside ("a bill he
 * co-sponsored"). A part with two separate claims ("voted for one in 2022 and co-sponsored one in 2024") is left to
 * the checker, as is a part that cites no record, and a bill with an act that is neither (signed, vetoed, other).
 * Tried on the 163 distinct drafts of the first five gun-policy summary batches before it was switched on.
 */
export function actClaimProblems(draft: SummaryDraft, findings: Finding[]): string[] {
  const byId = new Map(findings.map((f) => [f.id, f]));
  const problems: string[] = [];
  draft.sentences.forEach((s, i) => {
    if (unmarked(s)) return;
    const ps = partsOf(s);
    let inherited: ActClaim | null = null;
    ps.forEach((p, j) => {
      const own = actClaimOf(p.text);
      if (own === 'unclear') { inherited = null; return; }
      if (own && !own.aside) inherited = own;
      const claimed = own ?? inherited;
      if (!claimed) return;
      const bills = new Map<string, Finding[]>();
      for (const id of p.cites) {
        const f = byId.get(id);
        if (f?.kind === 'record' && f.instrument_id) bills.set(f.instrument_id, [...(bills.get(f.instrument_id) ?? []), f]);
      }
      const where = ps.length > 1 ? `sentence ${i + 1}, part ${j + 1}` : `sentence ${i + 1}`;
      for (const [bill, fs] of bills) {
        const acts = fs.map((f) => f.act ?? '');
        if (!acts.every((a) => SPONSOR_ACTS.has(a) || VOTE_ACTS.has(a))) continue;
        const sponsored = acts.some((a) => SPONSOR_ACTS.has(a)); const voted = acts.some((a) => VOTE_ACTS.has(a));
        if (claimed.sponsor && !sponsored) problems.push(`${where}: says the person sponsored ${bill}, but its cited findings show only a vote; cite the sponsorship finding or say only "voted"`);
        if (claimed.vote && !voted) problems.push(`${where}: says the person voted on ${bill}, but its cited findings show only a sponsorship; cite the vote finding or say only "sponsored"`);
      }
    });
  });
  return problems;
}

const GUN_WORD = String.raw`(?:firearms?|guns?|weapons?|handguns?|ammunition)`;
/**
 * A bill named only by its subject: "a bill relating to firearms", "a gun bill", "legislation on weapons", where the
 * phrase ends the clause (a citation marker, punctuation or the end follows). "A bill on guns in schools" says what
 * the bill does and is left to the checker.
 */
const SUBJECT_ONLY = [
  new RegExp(String.raw`\b(?:bills?|measures?|legislation|acts?)\s+(?:relating|related|pertaining|concerning|regarding|about|on|dealing with|addressing)\s+(?:to\s+)?${GUN_WORD}(?:\s+(?:and|or)\s+${GUN_WORD})?\s*(?=$|[.,;:\[]|\s(?:and|but)\s)`, 'i'),
  new RegExp(String.raw`\b${GUN_WORD}(?:[- ]related)?\s+(?:bills?|measures?|legislation)\s*(?=$|[.,;:\[]|\s(?:and|but)\s)(?!\s*,?\s*(?:which|that|to)\b)`, 'i'),
];
/**
 * Words that read the person's vote as a stand on the bill. A gated vote shows no position, so these may not describe
 * one. Describing the vote itself ("a bill nearly all senators supported", "passed without opposition") is fine: a
 * match with a word for the other voters just before it, or with no object after it, is skipped.
 */
const POSITION_WORDS = /\b(?:in (?:support|favou?r) of|(?:his|her|their) (?:support|backing|opposition|position|stance)|(?:support(?:s|ed)?|back(?:s|ed)?|favou?r(?:s|ed)?|champion(?:s|ed)?|opposed) (?:the|a|an|this|that|bills?|measures?|legislation)\b)/i;
const OTHER_VOTERS = /\b(?:everyone|everybody|nearly|almost|all|unanimous(?:ly)?|members|senators|representatives|legislators|lawmakers|colleagues)\b[^.;]{0,30}$/i;
/**
 * The gates a finding carries. `pre-seating` gates only a judicial topic: since codebook 0.7 (V5, 2026-12-24) an act
 * from an earlier office counts for everyone else, so a finding saved under the older rule must not void the lean.
 */
export const gatesOf = (f: Finding) => [...new Set(Object.entries(f.gate_by_topic ?? {})
  .filter(([topic, g]) => g && g !== 'none' && (g !== 'pre-seating' || topic.startsWith('judicial-'))).map(([, g]) => g))];

/**
 * Two of the checker's rules that need no judgement (checker rules 8 and 10), refused by code:
 * - a bill described only by its subject (`SUBJECT_ONLY`);
 * - a part whose every cited record is a gated vote (and cites no non-gated finding on the same bill) that calls the
 *   vote support, backing, opposition or a position (`POSITION_WORDS`).
 * Whether a multi-subject vote is described as the whole bill is left to the checker.
 */
export function gateAndSubjectProblems(draft: SummaryDraft, findings: Finding[]): string[] {
  const byId = new Map(findings.map((f) => [f.id, f]));
  const problems: string[] = [];
  draft.sentences.forEach((s, i) => {
    if (unmarked(s)) return;
    const ps = partsOf(s);
    ps.forEach((p, j) => {
      const where = ps.length > 1 ? `sentence ${i + 1}, part ${j + 1}` : `sentence ${i + 1}`;
      const records = p.cites.map((id) => byId.get(id)).filter((f): f is Finding => f?.kind === 'record');
      // Only a part that cites a vote or a sponsorship describes a bill; a statement may name its subject.
      const m = records.length ? SUBJECT_ONLY.map((re) => re.exec(p.text)).find(Boolean) : undefined;
      if (m) problems.push(`${where}: describes a bill only by its subject ("${m[0].trim()}"); say what the bill does, or leave it out`);
      if (!records.length) return;
      const byBill = new Map<string, Finding[]>();
      for (const f of records) byBill.set(f.instrument_id ?? f.id, [...(byBill.get(f.instrument_id ?? f.id) ?? []), f]);
      const allGated = [...byBill.values()].every((fs) => fs.every((f) => gatesOf(f).length > 0));
      const w = POSITION_WORDS.exec(p.text);
      if (allGated && w && !OTHER_VOTERS.test(p.text.slice(0, w.index))) {
        const kinds = [...new Set(records.flatMap(gatesOf))].join(', ');
        problems.push(`${where}: calls a gated vote (${kinds}) "${w[0]}"; a gated vote shows no position on the topic, so say only how the person voted`);
      }
    });
  });
  return problems;
}

const DOES = String.raw`(?:require[sd]?|requiring|ban(?:s|ned)?|banning|allow(?:s|ed)?|allowing|let(?:s|ting)?|end(?:s|ed)?|ending|make[sd]?|making|made|bar(?:s|red)?|barring|create[sd]?|creating|repeal(?:s|ed)?|repealing|add(?:s|ed)?|adding|set(?:s|ting)?|expand(?:s|ed)?|expanding|limit(?:s|ed)?|limiting|restrict(?:s|ed)?|restricting|remove[sd]?|removing|change[sd]?|changing|move[sd]?|moving|cut(?:s|ting)?|stop(?:s|ped)?|stopping)`;
/** Words that say what a bill does: "a bill to …", "which requires …", "voted to end …", "a bill requiring …". */
const DESCRIBES = [
  new RegExp(String.raw`\b(?:bills?|acts?|measures?|legislation|amendments?|resolutions?)\b[^.;\[]{0,40}?\b(?:to|that|which|would)\b`, 'i'),
  new RegExp(String.raw`\b(?:bills?|acts?|measures?|legislation|amendments?)\s+${DOES}\b`, 'i'),
  new RegExp(String.raw`\b(?:which|that)\s+(?:would\s+)?${DOES}\b`, 'i'),
  new RegExp(String.raw`\b(?:voted|moved|sought|worked)\s+to\s+\w`, 'i'),
];

/**
 * Ruling 8, amended 2026-12-01 ("No, needs bill text"): what a bill does may be said only from its stored text or the
 * bill reading. A part that cites a vote or sponsorship on a bill with neither, and says what a bill does
 * (`DESCRIBES`), is refused; naming the bill ("voted for SB 9") is fine. `hasText(instrument_id)` is true when the
 * store holds the bill's operative text or `subjects.json` holds a reading of it.
 */
export function billTextProblems(draft: SummaryDraft, findings: Finding[], hasText: (instrumentId: string) => boolean): string[] {
  const byId = new Map(findings.map((f) => [f.id, f]));
  const problems: string[] = [];
  draft.sentences.forEach((s, i) => {
    if (unmarked(s)) return;
    const ps = partsOf(s);
    ps.forEach((p, j) => {
      const cited = p.cites.map((id) => byId.get(id)).filter((f): f is Finding => !!f);
      const where = ps.length > 1 ? `sentence ${i + 1}, part ${j + 1}` : `sentence ${i + 1}`;
      const bills = [...new Set(cited.filter((f) => f.kind === 'record' && !!f.instrument_id).map((f) => f.instrument_id!))];
      const missing = bills.filter((b) => !hasText(b));
      if (!missing.length || !DESCRIBES.some((re) => re.test(p.text))) return;
      for (const b of missing) problems.push(`${where}: describes ${b}, but no text of that bill is stored, so only the finding's note says what it does; cite a bill whose text is stored, or say only how the person voted (Ruling 8)`);
    });
  });
  return problems;
}

/**
 * He, she, his or her outside a quotation. Nobody's pronouns are on file, so a draft uses the surname or "they".
 * Kept out of lintSummary: summary-assemble calls it before any check is paid for (360 saved summaries, 2026-12-23).
 * `name` lets a surname through: a mayor named Kaohly Her was refused for "Her sponsored a bill" (2026-12-24). Only the
 * capitalised surname itself passes; "her" and every other pronoun are still refused.
 */
export function pronounProblems(draft: SummaryDraft, name = ''): string[] {
  const surname = name.replace(/,?\s+(?:jr|sr|ii|iii|iv)\.?$/i, '').trim().split(/\s+/).pop() ?? '';
  return draft.sentences.flatMap((s, i) => {
    const text = partsOf(s).map((p) => p.text.trim()).join(' ').replace(/"[^"]*"|\u201c[^\u201d]*\u201d/g, ' ');
    const m = [...text.matchAll(/\b(?:[Hh]e|[Ss]he|[Hh]is|[Hh]ers?|[Hh]im|[Hh]imself|[Hh]erself)\b/g)].find((x) => x[0] !== surname);
    return m ? [`sentence ${i + 1}: uses the pronoun "${m[0]}"; write the surname or "they" (a quotation may keep it)`] : [];
  });
}

/** Mechanical problems with a draft, in plain words; empty = clean. */
export function lintSummary(draft: SummaryDraft, ctx: { findings: Finding[]; code: Stage5Code; sides: string; hasBillText?: (instrumentId: string) => boolean }): string[] {
  const problems: string[] = [];
  const ids = new Set(ctx.findings.map((f) => f.id));
  const whys = draft.sentences.filter((s) => s.why).length;
  const n = draft.sentences.length - whys;
  // Chris Andrews, 2026-12-22: a person whose evidence fits no position is told so, with the reason.
  if (ctx.code.outcome === 'doesnt-fit' && whys !== 1) problems.push(`a doesnt-fit summary ends with one "why" sentence saying why the evidence does not place the person; this has ${whys}`);
  if (ctx.code.outcome !== 'doesnt-fit' && whys) problems.push('only a doesnt-fit summary has a "why" sentence');
  if (n < 1 || n > 5) problems.push(`a summary has 1-5 sentences; this has ${n}${whys ? ' besides the "why" sentence' : ''}`);
  if (n >= 2 && !draft.sentences[0].lead) {
    problems.push('a summary of two or more sentences opens with a plain-direction line ("lead": true): which way the person leans, or that the record is mixed');
  }
  const everyCite = new Set(draft.sentences.filter((x) => !unmarked(x)).flatMap(citesOf));
  draft.sentences.forEach((s, i) => {
    const at = `sentence ${i + 1}`;
    if (s.parts && (s.text !== undefined || s.cites !== undefined)) problems.push(`${at}: give either text or parts, not both`);
    if (s.lead) {
      if (i !== 0) problems.push(`${at}: the opening line must be the first sentence`);
      if (n < 2) problems.push(`${at}: the opening line needs at least one cited sentence after it`);
      if (s.cites?.length || s.parts) problems.push(`${at}: the opening line carries no cites and no parts; it rests on every sentence after it`);
    }
    if (s.why) {
      if (i !== draft.sentences.length - 1) problems.push(`${at}: the "why" sentence must be the last sentence`);
      if (s.lead || s.cites?.length || s.parts) problems.push(`${at}: the "why" sentence carries no cites and no parts, and is not the opening line`);
    }
    const ps = partsOf(s);
    const text = ps.map((p) => p.text.trim()).join(' ');
    if (!text) problems.push(`${at}: empty`);
    if (holdsMoreThanOneSentence(text)) problems.push(`${at}: holds more than one sentence; make each sentence its own entry`);
    if (/\[\d[\d,\s]*\]/.test(text)) problems.push(`${at}: write no citation markers in the text; list finding ids in cites`);
    if (!unmarked(s)) {
      ps.forEach((p, j) => {
        const where = ps.length > 1 ? `${at}, part ${j + 1}` : at;
        if (!p.text.trim() && ps.length > 1) problems.push(`${where}: empty`);
        if (p.cites.length === 0) problems.push(`${where}: no citation`);
        // The page puts the marker and its own full stop after the text, so `border."` prints as `border." [1].`
        // (border-security steps 36 and 37). A quotation that ends in an abbreviation ("D.C.") keeps its point.
        if (/(?<!\b[A-Z])\.["”]\s*$/.test(p.text)) problems.push(`${where}: ends in a full stop inside the quotation mark; the page would print two ("border." [1].). End the quotation without it: "border".`);
        for (const id of p.cites) if (!ids.has(id)) problems.push(`${where}: cites ${id}, which is not one of this person's findings`);
      });
    }
    const m = LADDER_WORDS.exec(text) ?? RUNG_NUMBER.exec(text);
    if (m) problems.push(`${at}: uses ladder wording ("${m[0]}")`);
    if (namesParty(text)) problems.push(`${at}: names a party`);
    const distinct = unmarked(s) ? everyCite.size : new Set(citesOf(s)).size;
    for (const r of REPEAT_WORDS) {
      if (r.re.test(text) && distinct < r.min) {
        problems.push(`${at}: says "${r.label}" with ${distinct} distinct cited finding${distinct === 1 ? '' : 's'}; needs ${r.min}`);
      }
    }
  });
  problems.push(...actClaimProblems(draft, ctx.findings));
  problems.push(...gateAndSubjectProblems(draft, ctx.findings));
  if (ctx.hasBillText) problems.push(...billTextProblems(draft, ctx.findings, ctx.hasBillText));
  return problems;
}

/**
 * Combine checks for one text. Only checks on `sha256` count, and every one of them counts: a check fails when its
 * verdict or any sentence verdict is 'fail'; a re-run never clears an earlier fail (a rewrite has a new sha). Any fail
 * holds, a claude fail fails outright, and a required family with no check holds.
 */
/** A family listed twice in `required` needs two checks by different checkers (see `missingChecks`). */
export function summaryVerdict(checks: SummaryCheck[], sha256: string, required: SummaryCheck['family'][]): 'passed' | 'held' | 'failed' {
  const mine = checks.filter((c) => c.text_sha256 === sha256);
  const failed = (c: SummaryCheck) => c.verdict === 'fail' || c.sentences.some((x) => x.verdict === 'fail');
  if (mine.some((c) => c.family === 'claude' && failed(c))) return 'failed';
  if (mine.some(failed)) return 'held';
  if (missingChecks(mine, required).length) return 'held';
  return 'passed';
}

/**
 * What `required` still lacks among `checks` (already filtered to one text). A family named n times needs n checks
 * from n different `checker` names: two files that name the same checker count once. Returns one line per gap.
 */
export function missingChecks(checks: SummaryCheck[], required: SummaryCheck['family'][]): string[] {
  const out: string[] = [];
  for (const fam of [...new Set(required)]) {
    const need = required.filter((f) => f === fam).length;
    const have = new Set(checks.filter((c) => c.family === fam).map((c) => c.checker)).size;
    if (have < need) out.push(need === 1 ? `no ${fam} check on this text` : `${have} of ${need} ${fam} checks on this text (each needs its own checker name)`);
  }
  return out;
}

/** Share of items on which every checker agreed; 0 for none. */
export function agreementRate(verdicts: { all_agree: boolean }[]): number {
  return verdicts.length === 0 ? 0 : verdicts.filter((v) => v.all_agree).length / verdicts.length;
}
