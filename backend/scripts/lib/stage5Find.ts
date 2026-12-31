/**
 * stage5Find.ts — Stage 5 step 3: who to search next, and how a collector's file enters the store.
 *
 * Every person on the roster gets one own-words search per topic per season (design §5 step 3, §10 budget
 * rule), including people a vote on file already places. `nextBatch` lists the next people in one unit
 * (federal, or one state's state or local officials) who have no search entry yet for this topic and
 * season, with people who already have findings on file first. Officials who are leaving get the cheap
 * pass only (pre-fill), so they are left out. Re-running after a stop simply lists who is still owed.
 *
 * `importFindFile` validates one collector file (templates/BRIEF-stage5-find.md), computes finding ids,
 * stamps provenance and appends the search entry, even when nothing was found. A file that carries a rung
 * or value is refused: searching and coding are separate passes, and the searcher never decides the rung.
 */
import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import {
  FindingSchema, PersonFindingsSchema, ProvenanceSchema, findingId, searchedFor, storePaths,
  type Finding, type PersonFindings,
} from './sourceStore.js';
import { namesParty } from './stage5QuoteCheck.js';
import type { RosterRow } from './stage5Roster.js';
import type { Level } from '../../src/lib/topicApplicability.js';

export type Unit = { level: Level; state?: string };

/** `federal`, `state:in`, `local:in` → a unit. */
export function parseUnit(s: string): Unit {
  if (s === 'federal') return { level: 'federal' };
  const m = /^(state|local|school|judicial):([a-z]{2})$/i.exec(s);
  if (!m) throw new Error(`bad unit "${s}": use federal, state:xx, local:xx, school:xx or judicial:xx`);
  return { level: m[1].toLowerCase() as Level, state: m[2].toUpperCase() };
}

function loadFindings(store: string, politicianId: string): PersonFindings | undefined {
  const f = storePaths(store).findings(politicianId);
  return existsSync(f) ? PersonFindingsSchema.parse(JSON.parse(readFileSync(f, 'utf8'))) : undefined;
}

export function nextBatch(roster: RosterRow[], store: string, topicKey: string, season: number, unit: Unit, size: number): RosterRow[] {
  const owed: { row: RosterRow; onFile: boolean }[] = [];
  for (const row of roster) {
    if (row.level !== unit.level) continue;
    if (unit.state && row.state !== unit.state) continue;
    if (row.leaving === 'yes') continue;
    const pf = loadFindings(store, row.politician_id);
    if (pf && searchedFor(pf, topicKey, season)) continue;
    owed.push({ row, onFile: !!pf?.findings.some((f) => f.topic_keys.includes(topicKey)) });
  }
  // Stable: people with findings on file first, otherwise roster order.
  return owed.sort((a, b) => Number(b.onFile) - Number(a.onFile)).slice(0, size).map((o) => o.row);
}

// What a collector writes. `.strict()` refuses extra keys, so a value or rung cannot slip in.
const CollectedFindingSchema = z.object({
  kind: z.enum(['record', 'own-words']),
  url: z.string().min(1),
  date: z.string(),
  date_precision: z.enum(['day', 'month', 'year', 'unknown']),
  passage: z.string().optional(),
  instrument_id: z.string().optional(),
  act: z.enum(['yea', 'nay', 'abstain', 'sponsor', 'author', 'signed', 'vetoed', 'other']).optional(),
  motion: z.string().optional(),
  local_record: z.boolean().optional(),
  note: z.string().min(1),
  subjects: z.array(z.string().min(1)),
  method: ProvenanceSchema.shape.method.optional(),
  saved_copy: ProvenanceSchema.shape.saved_copy,
}).strict();

const CollectorFileSchema = z.object({
  politician_id: z.string().uuid(),
  searched: z.object({ subjects: z.array(z.string().min(1)).min(1), places: z.array(z.string().min(1)).min(1),
    // the same key, written inside `searched` (Kansas, 2026-11-18: the root-only rule above still refused this file)
    status: z.string().min(1).optional() }).strict(),
  findings: z.array(CollectedFindingSchema),
  // The brief asks for a person's status ("lost the 2026-06-02 primary", "resigned 2026-08-31") as the first entry of
  // `places`, written `status: …`. Searchers often write it as a key of its own instead, and the file was refused:
  // six hand fixes in two states (South Dakota and Mississippi, 2026-11-17/18). It is accepted here and filed where
  // the brief wanted it. It is our own text, so the party check below reads it like any place.
  status: z.string().min(1).optional(),
}).strict();

/** Finding aids, never sources (RULINGS.md "OnTheIssues and Wikipedia are never sources"), also as an archived copy. */
const FINDING_AID = /^https?:\/\/(?:web\.archive\.org\/web\/[^/]+\/(?:https?:\/\/)?)?(?:[\w-]+\.)*(?:ontheissues|wikipedia)\.org(?:[/:?#]|$)/i;

const MIN_QUOTE_WORDS = 4;
const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Quotations that stand in the note of an own-words finding and in none of the person's passages. A coder places
 * people on passages, and a note may hold the sentence that decides (2020-election, 2026-12-23: two senators had no
 * rung because theirs was never stored). Not a refusal: such a quotation is often someone else's words or a headline.
 */
export function noteOnlyQuotes(findings: Pick<Finding, 'kind' | 'passage' | 'note'>[]): string[] {
  const stored = letters(findings.map((f) => f.passage ?? '').join(' | '));
  const out = new Set<string>();
  for (const f of findings) {
    if (f.kind !== 'own-words') continue;
    for (const m of f.note.matchAll(/"([^"]+)"|\u201c([^\u201d]+)\u201d/g)) {
      const q = (m[1] ?? m[2]).trim();
      const words = letters(q);
      if (words.split(' ').length >= MIN_QUOTE_WORDS && !stored.includes(words)) out.add(q);
    }
  }
  return [...out];
}

/** Words outside a passage's quotation marks that make it more than a short "the senator said" tag. */
export const REPORTER_WORDS = 12;

/**
 * Own-words passages that hold a reporter's sentence: quotation marks, a "said" that is not the person's own ("I said"),
 * and REPORTER_WORDS or more words outside the marks. The word-for-word check passes these, because the page does print
 * them (homelessness-response, 2026-12-23). A warning only: the words outside may still be the person's.
 */
export function reporterWords(findings: Pick<Finding, 'kind' | 'passage'>[]): string[] {
  return findings.filter((f) => {
    if (f.kind !== 'own-words' || !f.passage) return false;
    const outside = f.passage.replace(/"[^"]*"|\u201c[^\u201d]*\u201d/g, ' | ');
    return outside !== f.passage && /(?<!\b(?:i|we|i've|we've|have) )\b(?:said|says)\b/i.test(outside)
      && letters(outside).split(' ').filter(Boolean).length >= REPORTER_WORDS;
  }).map((f) => f.passage!);
}

/** The first bill number a note names ("HB171 of 2011", "S.B. 60"), without dots and spaces. */
const billInNote = (note: string) =>
  /\b(?:[HSA]\.? ?(?:J|C)?\.? ?[BRFP]|L\.? ?D)\.? ?\d+\b/i.exec(note)?.[0].replace(/[. ]/g, '').toUpperCase();

/**
 * Records that would vanish without a word: the store keeps one finding per id, and the id of a record with no
 * instrument_id is its page, act, date and motion. Two bills voted on the same day in one journal then have one id.
 * Five of 42 votes were lost so, while the import printed all 42 (late additions, 2026-12-31).
 */
export function lostRecords(findings: Finding[], onFile: Finding[]): string[] {
  const out: string[] = [];
  findings.forEach((f, i) => {
    if (f.kind !== 'record') return;
    const twin = findings.slice(0, i).find((x) => x.id === f.id);
    const stored = onFile.find((x) => x.id === f.id);
    const [a, b] = [billInNote(f.note), stored && billInNote(stored.note)];
    const other = twin ?? (a && b && a !== b ? stored : undefined);
    if (other) out.push(`"${f.note.slice(0, 80)}" has the same page, act, date and motion as "${other.note.slice(0, 80)}"; name the bill in motion, or the store keeps one of the two`);
  });
  return out;
}

export function importFindFile(
  json: unknown, topicKey: string, season: number, by: { by: string; at: string },
  expect?: { fileId: string; onRoster: Set<string> },
): PersonFindings {
  const pid = (json as { politician_id?: string })?.politician_id ?? '(no politician_id)';
  // A collector that kept a template id, or mixed up two people, would file one person's words under another.
  if (expect && pid !== expect.fileId) throw new Error(`${pid}: the file name says ${expect.fileId}; a collector file must be <politician_id>.json`);
  if (expect && !expect.onRoster.has(pid)) throw new Error(`${pid}: not on the roster for this topic`);
  const parsed = CollectorFileSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(`${pid}: ${parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ')}`);
  }
  const { status: atRoot, ...rest } = parsed.data;
  const { status: inSearched, ...searched } = rest.searched;
  const file = { ...rest, searched };
  const status = atRoot ?? inSearched;
  if (status && !file.searched.places.some((p) => /^status:/i.test(p.trim()))) {
    file.searched.places = [`status: ${status.replace(/^status:\s*/i, '').trim()}`, ...file.searched.places];
  }
  // Antipartisan rule: our own text never names a party. A verbatim passage is the person's words and is kept
  // as found; whether it may be shown is the quote check's call.
  const ours = [...file.searched.places, ...file.searched.subjects, ...file.findings.flatMap((f) => [f.note, ...f.subjects])];
  const hit = ours.find((t) => namesParty(t.replace(/https?:\/\/\S+/g, "")));
  if (hit) throw new Error(`${pid}: a party name in our own text ("${hit.slice(0, 80)}"); write notes, subjects and places without parties`);
  const aid = file.findings.find((f) => FINDING_AID.test(f.url));
  if (aid) throw new Error(`${pid}: ${aid.url} is a finding aid, never a source; find the original page and cite that, or leave the finding out and name the lead in places`);
  const findings: Finding[] = file.findings.map((c, i) => {
    const { method, saved_copy, ...rest } = c;
    const base = {
      ...rest, topic_keys: [topicKey],
      provenance: { fetched_by: by.by, fetched_at: by.at, method: method ?? 'webfetch', ...(saved_copy ? { saved_copy } : {}) },
    };
    const r = FindingSchema.safeParse({ id: findingId(base), ...base });
    if (!r.success) throw new Error(`${pid}: finding ${i}: ${r.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ')}`);
    return r.data;
  });
  return PersonFindingsSchema.parse({
    politician_id: file.politician_id,
    findings,
    searches: [{ topic_key: topicKey, season, subjects: file.searched.subjects, places: file.searched.places, found: findings.length, at: by.at, by: by.by }],
  });
}
