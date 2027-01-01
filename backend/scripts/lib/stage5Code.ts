/**
 * stage5Code.ts — Stage 5 step 4: one person's code on one topic, judged from saved findings only.
 *
 * Three outcomes (design §5 step 4): `seated` on a rung with reasoning; `no-stance` — nothing on the topic
 * after a full search; `doesnt-fit` — on-topic evidence that no rung holds, with an open note in the coder's
 * own words and any of the starter tags (or none). The older blank classes stay as detail under the last
 * two: `source-gap` is no stance found; `gate`, `wording`, `no-lever`, `off-question` and `nay-only` are
 * doesn't fit. `checkCode` is the mechanical check a code passes before it counts: every cited finding is on
 * file, a local record never seats alone unless it is the body's own ordinance on a topic it controls (local.lr1), and `evidence_basis` says what the
 * cited findings are. Pure.
 */
import { ladderSize } from './ladderSize.js';
import { z } from 'zod';
import { BLANK_CLASSES, type BlankClass } from './seatRate.js';
import type { Finding, PersonFindings } from './sourceStore.js';

/** `coded_by` of a code written by the record-only rule (lib/stage5RecordRule.ts), not by a coder. */
export const SCRIPT_CODER = 'stage5-record-script';
/** The one problem a script-made code has until the standing check passes. Its exact text is tested for. */
export const NEEDS_STANDING_CHECK = 'a script-made code needs the standing check before it counts: run record-script.ts adopt';

export const STARTER_TAGS = ['between-rungs', 'related-question', 'unnamed-position', 'direction-only', 'other-level-lever'] as const;
export type StarterTag = (typeof STARTER_TAGS)[number];

export const Stage5CodeSchema = z.object({
  politician_id: z.string().uuid(),
  topic_key: z.string().min(1),
  season: z.number().int(),
  season_id: z.string().min(1),
  revision_id: z.string().min(1),
  outcome: z.enum(['seated', 'no-stance', 'doesnt-fit']),
  value: z.number().min(1).max(5).refine((v) => Number.isInteger(v * 2), 'value must be whole or a half').optional(),
  reasoning: z.string().min(1),
  blank_class: z.enum(BLANK_CLASSES as [BlankClass, ...BlankClass[]]).optional(),
  open_note: z.string().optional(),
  tags: z.array(z.enum(STARTER_TAGS)).default([]),
  /** doesnt-fit only: does the evidence show which way the person leans (true), or no side at all (false)? */
  shows_side: z.boolean().optional(),
  finding_ids: z.array(z.string()).default([]),
  evidence_basis: z.enum(['record', 'own-words', 'joint']).optional(),
  codebook: z.string().min(1),
  coded_by: z.string().min(1),
  coded_at: z.string().min(1),
  /**
   * Only on a code the record script wrote (`coded_by` = SCRIPT_CODER): the standing check it passed, set by
   * `record-script.ts adopt` (a seeded sample of the script's people coded blind by Opus, all agreeing).
   */
  script_check: z.string().min(1).optional(),
  /**
   * Every on-topic finding id in the person's store file when the code was made (set by `finalizeCode`, never by the
   * coder). `stale-codes.ts` lists a code whose person has gained findings since. Older codes lack it.
   */
  seen_finding_ids: z.array(z.string()).optional(),
});
export type Stage5Code = z.infer<typeof Stage5CodeSchema>;

/** What the cited findings are: all records, all own words, or both. */
export function basisOf(cited: Finding[]): 'record' | 'own-words' | 'joint' {
  const kinds = new Set(cited.map((f) => f.kind));
  return kinds.size > 1 ? 'joint' : kinds.has('own-words') ? 'own-words' : 'record';
}

/** A letter or statement the person signed by name (codebook Q8): their own act, and it can place anyone at any level. A bill signed into law carries a bill id. */
export const signedLetter = (f: Finding): boolean => f.kind === 'record' && f.act === 'signed' && !f.instrument_id && !f.local_record;

/**
 * Topics where a city or county itself sets the rules, so a member's Yes on the body's own ordinance can place them
 * alone (ruling local.lr1, which narrows stage5.local-records-own-words). Add a topic only when its local row in
 * inform.compass_topic_roles has evidence_basis `record`.
 */
export const LOCAL_LEVER_TOPICS: ReadonlySet<string> = new Set(['fossil-fuels', 'campaign-finance']);
/**
 * Resolutions that set the local rule themselves, as an ordinance does: a `policy` item (rulings local.lr1 and local.lr2).
 * California lets a city set its limit on gifts "by ordinance or resolution" (Government Code 85702.5). Add one by topic,
 * body and number, and only after its whole text was read. A resolution that states a position never belongs here (local.lr5).
 */
export const RULE_RESOLUTIONS: Readonly<Record<string, readonly RegExp[]>> = {
  'campaign-finance': [
    /^Carson Resolution No\. 20-175(?!\d)/,
    // An ordinance, adopted 5 to 0 on 2018-08-21. The city's papers and minutes leave its number blank, so its file number stands here.
    /^Commerce ordinance, file 14-2926(?!\d)/,
  ],
};
/** The body's own numbered ordinance, voted Yes or sponsored, or a Yes on a listed resolution that sets the rule. A resolution that states a position never passes (local.lr5). */
export const ownOrdinance = (f: Finding): boolean => {
  if (f.kind !== 'record' || f.local_record !== true) return false;
  const motion = f.motion ?? '';
  if (f.act === 'yea' && (f.topic_keys ?? []).some((k) => RULE_RESOLUTIONS[k]?.some((r) => r.test(motion)))) return true;
  return (f.act === 'yea' || f.act === 'sponsor') && /\bordinance no\. ?\S*\d/i.test(motion) && !/\bresolution\b/i.test(motion);
};

/** Problems with one code, in plain words; an empty list means it passes. */
export function checkCode(code: Stage5Code, pf: PersonFindings, now: Date = new Date()): string[] {
  const out: string[] = [];
  const parsed = Stage5CodeSchema.safeParse(code);
  if (!parsed.success) return parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
  if (pf.politician_id !== code.politician_id) out.push('the findings file is for another person');
  // A build script with a typed-in time wrote 15:00 at 08:15; the quote check made in between then looked older than the code (healthcare step 25).
  if (Date.parse(code.coded_at) > now.getTime() + 5 * 60_000) out.push(`coded_at ${code.coded_at} is in the future: write the real time, or a later quote check does not count`);
  // A seat voters will see never rests on an unchecked script rule: this runs at ingest, in the report and at write.
  if (code.coded_by === SCRIPT_CODER && !code.script_check) out.push(NEEDS_STANDING_CHECK);

  const byId = new Map(pf.findings.map((f) => [f.id, f]));
  const cited: Finding[] = [];
  for (const id of code.finding_ids) {
    const f = byId.get(id);
    if (!f) out.push(`finding ${id.slice(0, 12)}… is not in the findings file`);
    else if (!f.topic_keys.includes(code.topic_key)) out.push(`finding ${id.slice(0, 12)}… is not on ${code.topic_key}`);
    else cited.push(f);
  }

  if (code.outcome === 'seated') {
    if (code.value === undefined) out.push('a seat needs a value');
    if (code.value !== undefined && code.value > ladderSize(code.topic_key)) out.push(`${code.topic_key} has ${ladderSize(code.topic_key)} rungs, so ${code.value} is not a rung`);
    const localSeats = LOCAL_LEVER_TOPICS.has(code.topic_key) && cited.some(ownOrdinance);
    if (cited.some((f) => f.local_record) && !localSeats && !cited.some((f) => f.kind === 'own-words' || signedLetter(f))) {
      out.push('a local record never seats alone: it supports their own words, so cite their own words, or a letter they signed, too');
    }
  } else if (code.value !== undefined) {
    out.push(`a ${code.outcome} code carries no value`);
  }

  if (code.outcome === 'seated' || code.outcome === 'doesnt-fit') {
    if (!code.finding_ids.length) out.push(`a ${code.outcome} code needs at least one finding`);
    if (cited.length && code.evidence_basis !== basisOf(cited)) out.push(`evidence_basis should be ${basisOf(cited)} for the findings cited`);
  }

  if (code.outcome === 'doesnt-fit') {
    if (!code.open_note?.trim()) out.push('doesnt-fit needs an open note in the coder\'s own words');
    if (code.blank_class === 'source-gap') out.push('source-gap means no stance found, not doesnt-fit');
    if (code.shows_side === false && code.tags.includes('direction-only')) out.push('shows_side false contradicts the direction-only tag');
  } else {
    if (code.tags.length) out.push('tags belong on doesnt-fit codes only');
    if (code.shows_side !== undefined) out.push('shows_side belongs on doesnt-fit codes only');
  }

  if (code.outcome === 'no-stance') {
    if (!pf.searches.some((s) => s.topic_key === code.topic_key && s.season === code.season)) out.push('no-stance needs a search for this topic and season: no search is on file');
    if (pf.findings.some((f) => f.topic_keys.includes(code.topic_key))) out.push('no-stance, but on-topic findings on file: code them (seated or doesnt-fit)');
    if (code.finding_ids.length) out.push('no-stance cites no findings');
    if (code.blank_class && code.blank_class !== 'source-gap') out.push(`no-stance is source-gap, not ${code.blank_class}`);
  }
  return out;
}
