/**
 * sourceStore.ts — schemas, paths and merge rules for the season-topic-prep source store.
 *
 * Every stage of topic prep saves what it finds (instruments and their votes, sources per person,
 * portals per jurisdiction, dead ends) so the next stage or the next runner never repeats the
 * search. The store is plain JSON under `backend/data/source-store/` and is committed with each
 * stage's PR. Files are pretty-printed with keys in schema order and a trailing newline so diffs
 * stay small. Re-running a stage merges into what is there instead of overwriting it.
 *
 * Pure filesystem helpers: no db.js import, no network.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { z } from 'zod';
import { refusedSite } from './barredSites.js';
import { VOTE_SMART_REFUSED_FROM, isVoteSmart } from './vote-smart.mjs';

// ---------- shared pieces ----------

/**
 * Steward scope form: `federal`, `state:wa`, `county:53033`, `place:5363000`, plus `school:5103840` for a
 * school district (the 7-digit district geoid essentials.districts holds: state FIPS + 5-digit district
 * code). A district is not a place, and its geoid can equal a real place's, so it has its own prefix.
 */
export const ScopeSchema = z.string().regex(/^(federal|state:[a-z]{2}|county:\d{5}|place:\d{7}|school:\d{7})$/, 'bad scope');

/** Jurisdiction prefix, instrument, year: `WA-ESSB-5044-2021`. */
export const InstrumentIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+-\d{4}$/, 'bad instrument id');

export const ProvenanceSchema = z.object({
  fetched_by: z.string().min(1),
  fetched_at: z.string().min(1), // ISO timestamp
  method: z.enum(['webfetch', 'curl', 'browser', 'ocr', 'api', 'hand-saved', 'unrecorded']),
  saved_copy: z.object({ path: z.string().min(1), sha256: z.string().regex(/^[0-9a-f]{64}$/i) }).optional(),
});
export type Provenance = z.infer<typeof ProvenanceSchema>;

// ---------- instruments ----------

export const VoteSchema = z.object({
  date: z.string(),
  body: z.string(),
  motion: z.string(),
  kind: z.enum(['action-item', 'consent', 'en-bloc', 'roll-call']),
  yes: z.number(),
  no: z.number(),
  absent: z.number().optional(),
  body_size: z.number().optional(),
  /** Plain-words caveat about the tally or the member list (for example a count that was inferred). */
  note: z.string().optional(),
  members: z.array(
    z.object({
      name: z.string(),
      politician_id: z.string().optional(),
      vote: z.enum(['yea', 'nay', 'absent', 'abstain', 'recused']),
    }),
  ),
});
export type Vote = z.infer<typeof VoteSchema>;

export const InstrumentSchema = z.object({
  id: InstrumentIdSchema,
  scope: ScopeSchema,
  title: z.string(),
  urls: z.array(z.string()),
  version: z.enum(['as-filed', 'enrolled', 'adopted', 'other']),
  operative_text: z.string().optional(),
  /**
   * Who filed it, as printed on the official bill page. A sponsorship is a record (codebook E1), so co-authors
   * are kept here rather than appended to operative_text. `version` is the version they are on (as filed, a
   * substitute); politician_id only once the identity step has confirmed the person.
   */
  sponsors: z
    .array(
      z.object({
        name: z.string().min(1),
        politician_id: z.string().optional(),
        role: z.enum(['prime', 'co', 'author', 'patron']),
        version: z.string().optional(),
      }),
    )
    .optional(),
  single_subject: z.array(
    z.object({
      season: z.number(),
      codebook: z.string(),
      topic_list_hash: z.string(),
      verdict: z.enum(['single', 'multi']),
      other_topics: z.array(z.string()),
    }),
  ),
  higher_law_duty: z.string().optional(),
  votes: z.array(VoteSchema),
  provenance: ProvenanceSchema,
});
export type Instrument = z.infer<typeof InstrumentSchema>;

// ---------- people ----------

export const PersonSourcesSchema = z.object({
  politician_id: z.string().uuid(), // becomes a file name, so it must not contain / or ..
  sources: z.array(
    z.object({
      url: z.string(),
      kind: z.enum(['record', 'own-words']),
      topic_keys: z.array(z.string()),
      useful: z.boolean(),
      note: z.string().optional(),
      provenance: ProvenanceSchema,
    }),
  ),
  terms: z.array(
    z.object({
      office: z.string(),
      start: z.string().optional(),
      end: z.string().optional(),
      precision: z.enum(['day', 'month', 'year', 'unknown']),
      source: z.string(),
    }),
  ),
});
export type PersonSources = z.infer<typeof PersonSourcesSchema>;

// ---------- jurisdictions ----------

export const JurisdictionSchema = z.object({
  scope: ScopeSchema,
  portals: z.array(
    z.object({
      name: z.string(),
      url: z.string(),
      status: z.enum(['works', 'blocked', 'needs-browser']),
      how: z.string().optional(),
      checked_at: z.string(),
      provenance: ProvenanceSchema,
    }),
  ),
  rosters: z.array(z.object({ url: z.string(), note: z.string().optional() })),
  higher_law_duties: z.array(z.object({ topic_key: z.string(), duty: z.string(), citation: z.string() })),
});
export type Jurisdiction = z.infer<typeof JurisdictionSchema>;

// ---------- law (cited statute wording) ----------

const IsoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * One proven wording of a cited law. `as_of` is the earliest bill_date it was proven for; `covers_until`
 * closes an edition bracket (equal to `as_of` for a no-session proof), or is the date a history page shows the
 * section as of (absent for act; `covers()` in scripts/stage5/_cited_proof.py reads it). `proof.from` is
 * edition N's cut-off (edition) or the act's date (act); absent for history. Text is capped per kind: 12,000 characters for a section
 * (edition/history), 60,000 for a whole act; the +100 leaves room for a truncation note.
 */
export const LawVersionSchema = z
  .object({
    as_of: IsoDay,
    covers_until: IsoDay.optional(),
    proof: z.object({
      kind: z.enum(['edition', 'history', 'act']),
      from: IsoDay.optional(),
      detail: z.string().min(1),
      url: z.string().url(),
      quote: z.string().optional(),
      url2: z.string().url().optional(),
    }),
    text: z.string().min(1),
    url: z.string().url(),
    provenance: ProvenanceSchema,
  })
  .superRefine((v, ctx) => {
    if (!v.provenance.saved_copy) ctx.addIssue({ code: 'custom', path: ['provenance', 'saved_copy'], message: 'saved_copy is required for a law version' });
    const max = v.proof.kind === 'act' ? 60_100 : 12_100;
    if (v.text.length > max) ctx.addIssue({ code: 'custom', path: ['text'], message: `text is ${v.text.length} characters; max ${max} for ${v.proof.kind}` });
    if (v.proof.kind === 'history' && v.proof.from !== undefined) ctx.addIssue({ code: 'custom', path: ['proof', 'from'], message: 'proof.from must be absent for history' });
    if (v.proof.kind !== 'history' && v.proof.from === undefined) ctx.addIssue({ code: 'custom', path: ['proof', 'from'], message: `proof.from is required for ${v.proof.kind}` });
  });
export type LawVersion = z.infer<typeof LawVersionSchema>;

export const LawSchema = z.object({
  citation_key: z.string().regex(/^[a-z]{2}:[\w.\-()]+$|^us:[\w.\-()]+$/),
  scope: ScopeSchema,
  citation: z.string().min(1),
  versions: z.array(LawVersionSchema).min(1),
  cited_by: z.array(InstrumentIdSchema),
});
export type Law = z.infer<typeof LawSchema>;

// ---------- dead ends ----------

export const DeadEndSchema = z.object({
  at: z.string(),
  scope: ScopeSchema.optional(),
  politician_id: z.string().optional(),
  topic_key: z.string().optional(),
  // String() of an object gives '[object Object]', which tells the next researcher nothing about
  // what was blocked. Format { target, reason } records as text before appending.
  query_or_url: z.string().min(1).refine((s) => !s.includes('[object Object]'), {
    message: 'query_or_url is a stringified object ([object Object]); write the query or URL as text',
  }),
  result: z.enum(['nothing', 'blocked', 'paywalled', 'robots']),
  by: z.string(),
});
export type DeadEnd = z.infer<typeof DeadEndSchema>;

// ---------- findings (Stage 5) ----------

/**
 * What one Stage 5 search found for one person (design §7): the exact passage of their own words, or their
 * act on a record, with the date, a plain note and subject tags in plain words (not rung numbers, so a
 * reworded or split topic can be re-coded from them). `id` is `findingId`, so the same passage or act is
 * stored once however often it is found. `local_record` marks a local ordinance or resolution, which may
 * support a local official's own words but never seats alone (RULINGS.md "Stage 5 rulings").
 */
export const FindingSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(['record', 'own-words']),
    url: z.string().min(1),
    date: z.string(),
    date_precision: z.enum(['day', 'month', 'year', 'unknown']),
    passage: z.string().min(1).optional(),
    instrument_id: InstrumentIdSchema.optional(),
    act: z.enum(['yea', 'nay', 'abstain', 'sponsor', 'author', 'signed', 'vetoed', 'other']).optional(),
    /** For a vote: the motion, as the instrument's vote records it (two votes on one day differ here). */
    motion: z.string().min(1).optional(),
    local_record: z.boolean().optional(),
    /**
     * For a vote: a Yea on this motion is a vote AGAINST the bill (to accept a Majority Ought Not to Pass report; Maine,
     * runner 2026-11-20). `act` stays as the record prints it; a tool that reads a Yea as support flips it.
     */
    against_bill: z.literal(true).optional(),
    /** For a pre-filled vote: the census gate it met, per topic (one vote can be on file for two topics). */
    gate_by_topic: z.record(z.string(), z.string()).optional(),
    note: z.string().min(1),
    subjects: z.array(z.string().min(1)).min(1),
    topic_keys: z.array(z.string().min(1)),
    provenance: ProvenanceSchema,
  })
  .refine((f) => f.kind !== 'own-words' || !!f.passage, { message: 'own-words needs the exact passage', path: ['passage'] })
  .refine((f) => f.kind !== 'record' || !!f.act, { message: 'a record needs the act', path: ['act'] })
  // Without an instrument id, the motion (the ordinance or resolution named) is what tells two acts on one page apart.
  .refine((f) => f.kind !== 'record' || !!f.instrument_id || !!f.motion, {
    message: 'a record with no instrument_id needs a motion naming the act (e.g. "Ordinance 2024-7, …")', path: ['motion'],
  });
export type Finding = z.infer<typeof FindingSchema>;

/** One search for one person on one topic in one season, kept even when it found nothing. */
export const SearchSchema = z.object({
  topic_key: z.string().min(1),
  season: z.number().int(),
  subjects: z.array(z.string().min(1)),
  places: z.array(z.string().min(1)),
  found: z.number().int().min(0),
  at: z.string(),
  by: z.string().min(1),
});
export type Search = z.infer<typeof SearchSchema>;

/**
 * A finding taken out of use: kept for the record, read by no tool, because it is not in `findings`. A merge never brings
 * it back, however often a topic folder holds the old copy, unless a person saved the page that proves it (method
 * hand-saved). First use: the iVoterGuide answers with no page text to prove them (2026-12-24).
 */
export const SetAsideSchema = z.object({ finding: FindingSchema, reason: z.string().min(1), at: z.string().min(1) });
export type SetAside = z.infer<typeof SetAsideSchema>;

export const PersonFindingsSchema = z.object({
  politician_id: z.string().uuid(), // becomes a file name, so it must not contain / or ..
  findings: z.array(FindingSchema),
  searches: z.array(SearchSchema),
  set_aside: z.array(SetAsideSchema).optional(),
});
export type PersonFindings = z.infer<typeof PersonFindingsSchema>;

/** SHA-256 of kind, url and what was found there (the passage, or the instrument, act, date and motion). */
export function findingId(f: Pick<Finding, 'kind' | 'url' | 'passage' | 'instrument_id' | 'act' | 'date' | 'motion'>): string {
  const what = f.kind === 'own-words' ? (f.passage ?? '') : `${f.instrument_id ?? ''}|${f.act ?? ''}|${f.date}|${f.motion ?? ''}`;
  return createHash('sha256').update(`${f.kind}\n${f.url}\n${what}`).digest('hex');
}

/**
 * The subjects the census identity step logs. A record with these subjects alone matched the person to roll calls or
 * sponsor lists and never looked for their own words, so it is not a search. Read by shape, not by the `by` label:
 * 129 such Tennessee records were logged by "source-collector".
 */
export const IDENTITY_CHECK_SUBJECTS = ['roll calls', 'sponsor lists'] as const;

/** An identity-step record: every subject is one of IDENTITY_CHECK_SUBJECTS. */
export function isIdentityCheck(s: Pick<PersonFindings['searches'][number], 'subjects'>): boolean {
  return s.subjects.length > 0 && s.subjects.every((x) => (IDENTITY_CHECK_SUBJECTS as readonly string[]).includes(x));
}

/**
 * True when this person was searched for this topic in this season. An identity check does not count
 * (2026-12-03: 186 voting-rights people held only one and no outcome, and `next` never listed them again).
 * scripts/stage5/searched.py reads the same rule; change both together.
 */
export function searchedFor(pf: PersonFindings, topicKey: string, season: number): boolean {
  return pf.searches.some((s) => s.topic_key === topicKey && s.season === season && !isIdentityCheck(s));
}

// ---------- paths ----------

/** `state:wa` → `state-wa`, `school:5103840` → `school-5103840`; `federal` stays `federal`. */
export function scopeDir(scope: string): string {
  return scope.replace(/:/g, '-');
}

export function storePaths(root: string) {
  return {
    instrument: (scope: string, id: string) => join(root, 'instruments', scopeDir(scope), `${id}.json`),
    person: (politicianId: string) => join(root, 'people', `${politicianId}.json`),
    jurisdiction: (scope: string) => join(root, 'jurisdictions', `${scopeDir(scope)}.json`),
    findings: (politicianId: string) => join(root, 'findings', `${politicianId}.json`),
    law: (scope: string, citationKey: string) => join(root, 'law', scopeDir(scope), `${citationKey.replace(/:/g, '-')}.json`),
    deadEnds: join(root, 'dead-ends.jsonl'),
  };
}

// ---------- file io ----------

function writeJson(file: string, value: unknown): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

function readJson(file: string): unknown | undefined {
  if (!existsSync(file)) return undefined;
  return JSON.parse(readFileSync(file, 'utf8'));
}

// ---------- merge helpers ----------

/** Union two lists by key; on a key clash, `pick` chooses the winner (default: keep the existing one). */
function unionBy<T>(a: T[], b: T[], key: (x: T) => string, pick?: (old: T, next: T) => T): T[] {
  const out = new Map<string, T>();
  for (const x of a) out.set(key(x), x);
  for (const x of b) {
    const k = key(x);
    const old = out.get(k);
    out.set(k, old === undefined ? x : pick ? pick(old, x) : old);
  }
  return [...out.values()];
}

/**
 * The key of a vote when two lists are merged: date, body and motion. Some records print one motion for several votes
 * of one day (three "previous question" votes on TN HB 270, 2010); those are told apart by their tally, and equal
 * tallies by their place in the list. Without this a merge kept the last of them and dropped the rest (2026-12-27).
 */
function voteKeys(...lists: Vote[][]): (v: Vote) => string {
  const base = (v: Vote): string => `${v.date}|${v.body}|${v.motion}`;
  const repeated = new Set<string>();
  for (const list of lists) {
    const seen = new Set<string>();
    for (const v of list) (seen.has(base(v)) ? repeated : seen).add(base(v));
  }
  const keys = new Map<Vote, string>();
  for (const list of lists) {
    const nth = new Map<string, number>();
    for (const v of list) {
      if (!repeated.has(base(v))) { keys.set(v, base(v)); continue; }
      const k = `${base(v)}|${v.yes}-${v.no}`;
      nth.set(k, (nth.get(k) ?? 0) + 1);
      keys.set(v, `${k}|${nth.get(k)}`);
    }
  }
  return (v) => keys.get(v)!;
}

const time = (iso: string): number => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
};

export function mergeInstrument(old: Instrument, next: Instrument): Instrument {
  const newer = time(next.provenance.fetched_at) >= time(old.provenance.fetched_at) ? next : old;
  const older = newer === next ? old : next;
  // Newer object wins every field it has; fields only the older one has are kept.
  const base: Instrument = { ...older, ...stripUndefined(newer) };
  return InstrumentSchema.parse({
    ...base,
    urls: unionBy(older.urls, newer.urls, (u) => u, (o) => o),
    votes: unionBy(old.votes, next.votes, voteKeys(old.votes, next.votes), (o, n) => (newer === next ? n : o)),
    sponsors: old.sponsors || next.sponsors
      ? unionBy(old.sponsors ?? [], next.sponsors ?? [], (x) => `${x.name}|${x.role}|${x.version ?? ''}`, (o, n) => (newer === next ? n : o))
      : undefined,
    single_subject: unionBy(
      old.single_subject,
      next.single_subject,
      (s) => `${s.season}|${s.codebook}|${s.topic_list_hash}`,
      (o, n) => (newer === next ? n : o),
    ),
  });
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

// `prev`, not `old`: the occupancy guard reads `o*.politician_id` as an essentials.offices alias.
export function mergePerson(prev: PersonSources, next: PersonSources): PersonSources {
  return PersonSourcesSchema.parse({
    politician_id: prev.politician_id,
    sources: unionBy(prev.sources, next.sources, (s) => s.url, (o, n) =>
      time(n.provenance.fetched_at) >= time(o.provenance.fetched_at) ? n : o,
    ),
    terms: unionBy(prev.terms, next.terms, (t) => `${t.office}|${t.start ?? ''}`, (_o, n) => n),
  });
}

export function mergeFindings(prev: PersonFindings, next: PersonFindings): PersonFindings {
  const proven = new Set([...prev.findings, ...next.findings].filter((f) => f.provenance.method === 'hand-saved').map((f) => f.id));
  const aside = unionBy(prev.set_aside ?? [], next.set_aside ?? [], (x) => x.finding.id, (o) => o).filter((x) => !proven.has(x.finding.id));
  const out = new Set(aside.map((x) => x.finding.id));
  const inUse = (l: Finding[]) => l.filter((f) => !out.has(f.id));
  return PersonFindingsSchema.parse({
    politician_id: prev.politician_id,
    ...(aside.length ? { set_aside: aside } : {}),
    findings: unionBy(inUse(prev.findings), inUse(next.findings), (f) => f.id, (o, n) => {
      // The same passage or act can be on file for several topics: keep the newer copy's fields, but every
      // topic, subject and per-topic gate either copy carries.
      const win = time(n.provenance.fetched_at) >= time(o.provenance.fetched_at) ? n : o;
      const gates = { ...o.gate_by_topic, ...n.gate_by_topic };
      // A newer copy that found no date does not erase one we know (2026-12-27: a search copy blanked a year).
      const other = win === n ? o : n;
      const dated = win.date ? win : other;
      // Same id, same words: the pointer to our saved copy still holds when the newer copy came without one.
      const saved_copy = win.provenance.saved_copy ?? other.provenance.saved_copy;
      return {
        ...win,
        provenance: { ...win.provenance, ...(saved_copy ? { saved_copy } : {}) },
        date: dated.date,
        date_precision: dated.date_precision,
        topic_keys: [...new Set([...o.topic_keys, ...n.topic_keys])],
        subjects: [...new Set([...o.subjects, ...n.subjects])],
        ...(Object.keys(gates).length ? { gate_by_topic: gates } : {}),
      };
    }),
    searches: unionBy(prev.searches, next.searches, (x) => `${x.topic_key}|${x.season}|${x.at}`, (o) => o),
  });
}

export function mergeJurisdiction(old: Jurisdiction, next: Jurisdiction): Jurisdiction {
  return JurisdictionSchema.parse({
    scope: old.scope,
    portals: unionBy(old.portals, next.portals, (p) => p.url, (o, n) => (time(n.checked_at) >= time(o.checked_at) ? n : o)),
    rosters: unionBy(old.rosters, next.rosters, (r) => r.url, (_o, n) => n),
    higher_law_duties: unionBy(old.higher_law_duties, next.higher_law_duties, (d) => `${d.topic_key}|${d.duty}`, (_o, n) => n),
  });
}

/** Versions union by (url, saved_copy sha256), newer fetched_at wins a clash; cited_by is a set. */
export function mergeLaw(old: Law, next: Law): Law {
  return LawSchema.parse({
    citation_key: old.citation_key,
    scope: old.scope,
    citation: time(next.versions[0].provenance.fetched_at) >= time(old.versions[0].provenance.fetched_at) ? next.citation : old.citation,
    versions: unionBy(
      old.versions, next.versions,
      (v) => `${v.url}|${v.provenance.saved_copy?.sha256 ?? ''}`,
      (o, n) => (time(n.provenance.fetched_at) >= time(o.provenance.fetched_at) ? n : o),
    ),
    cited_by: [...new Set([...old.cited_by, ...next.cited_by])],
  });
}

// ---------- upserts ----------

function upsert<T>(file: string, schema: z.ZodType<T>, value: T, merge: (o: T, n: T) => T): 'created' | 'merged' {
  const fresh = schema.parse(value);
  const existing = readJson(file);
  if (existing === undefined) {
    writeJson(file, fresh);
    return 'created';
  }
  writeJson(file, merge(schema.parse(existing), fresh));
  return 'merged';
}

export function upsertInstrument(root: string, inst: Instrument): 'created' | 'merged' {
  return upsert(storePaths(root).instrument(inst.scope, inst.id), InstrumentSchema, inst, mergeInstrument);
}

export function upsertPerson(root: string, p: PersonSources): 'created' | 'merged' {
  return upsert(storePaths(root).person(p.politician_id), PersonSourcesSchema, p, mergePerson);
}

export function upsertJurisdiction(root: string, j: Jurisdiction): 'created' | 'merged' {
  return upsert(storePaths(root).jurisdiction(j.scope), JurisdictionSchema, j, mergeJurisdiction);
}

export function upsertFindings(root: string, pf: PersonFindings): 'created' | 'merged' {
  return upsert(storePaths(root).findings(pf.politician_id), PersonFindingsSchema, pf, mergeFindings);
}

export function upsertLaw(root: string, l: Law): 'created' | 'merged' {
  return upsert(storePaths(root).law(l.scope, l.citation_key), LawSchema, l, mergeLaw);
}

export function appendDeadEnd(root: string, d: DeadEnd): void {
  const file = storePaths(root).deadEnds;
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, JSON.stringify(DeadEndSchema.parse(d)) + '\n');
}

// ---------- topic list hash ----------

/**
 * The `topic_list_hash` every single-subject verdict carries: SHA-256 (hex) of the season's served topic
 * keys, de-duplicated, sorted, one per line, with a trailing newline. Two verdicts with the same hash
 * were judged against the same list. `npm run source-store --prefix backend -- topic-list-hash --season
 * <open|draft|uuid>` prints it for a season. (The voting-rights census computed it the same way by hand:
 * Season 3, 60 topics, a7b0076a….)
 */
export function topicListHash(topicKeys: string[]): string {
  const list = [...new Set(topicKeys)].sort();
  return createHash('sha256').update(list.map((k) => `${k}\n`).join('')).digest('hex');
}

// ---------- merging a staging store ----------

/**
 * Findings the merge would add to a person's file that the file already held once and no longer holds: somebody took them
 * out on purpose, and a staging store copied earlier would bring them back (2026-12-23: 7 such entries). Read from the git
 * history of `toRoot`. `history` is false when the store is in no git folder, so a removal cannot be seen.
 * A finding a person proved since (method hand-saved) may come back, as from `set_aside`.
 */
export function removedOnPurpose(fromRoot: string, toRoot: string): { ids: Map<string, Set<string>>; history: boolean } {
  const ids = new Map<string, Set<string>>();
  const adds = new Map<string, Set<string>>();
  for (const f of walkJson(join(fromRoot, 'findings'))) {
    const to = join(toRoot, 'findings', basename(f));
    if (!existsSync(to)) continue;
    const have = JSON.parse(readFileSync(to, 'utf8')) as PersonFindings;
    const known = new Set([...have.findings.map((x) => x.id), ...(have.set_aside ?? []).map((x) => x.finding.id)]);
    const next = (JSON.parse(readFileSync(f, 'utf8')) as PersonFindings).findings.filter((x) => !known.has(x.id) && x.provenance.method !== 'hand-saved');
    if (next.length) adds.set(basename(f, '.json'), new Set(next.map((x) => x.id)));
  }
  if (!adds.size) return { ids, history: true };
  const git = (...a: string[]) => execFileSync('git', a, { cwd: toRoot, encoding: 'utf8', maxBuffer: 2 ** 30, stdio: ['ignore', 'pipe', 'ignore'] });
  try { git('rev-parse', 'HEAD'); } catch { return { ids, history: false }; }
  // The whole folder's history in one read (8 seconds for the repo store), so the size of the batch does not matter.
  let pid = '';
  for (const line of git('log', '-p', '--no-renames', '--format=', '-U0', '--', 'findings').split('\n')) {
    const file = /^diff --git .*\/([^/]+)\.json$/.exec(line);
    if (file) { pid = file[1]; continue; }
    const id = /^[-+]\s+"id": "([0-9a-f]{64})"/.exec(line)?.[1];
    if (id && adds.get(pid)?.has(id)) ids.set(pid, (ids.get(pid) ?? new Set()).add(id));
  }
  return { ids, history: true };
}

/**
 * Merge a staging store (a dry run, or a run that could not commit, writes one with `--root`) into the
 * repo store, by the same rules as the upserts. Dead ends already present (same fields apart from `at`)
 * are not appended again. Validate both first: a broken staging file throws before anything is written
 * for it.
 *
 * `removed` (removedOnPurpose) names findings that stay out; `people` limits the findings files to those politician ids,
 * because a staging store copied from a whole store once rewrote about 3,000 files of other topics (2026-12-23).
 */
export function mergeStore(fromRoot: string, toRoot: string, opts: { removed?: Map<string, Set<string>>; people?: Set<string> } = {}): { instruments: number; people: number; jurisdictions: number; findings: number; laws: number; deadEnds: number } {
  const n = { instruments: 0, people: 0, jurisdictions: 0, findings: 0, laws: 0, deadEnds: 0 };
  const load = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
  for (const f of walkJson(join(fromRoot, 'instruments'))) { upsertInstrument(toRoot, InstrumentSchema.parse(load(f))); n.instruments++; }
  for (const f of walkJson(join(fromRoot, 'people'))) { upsertPerson(toRoot, PersonSourcesSchema.parse(load(f))); n.people++; }
  for (const f of walkJson(join(fromRoot, 'jurisdictions'))) { upsertJurisdiction(toRoot, JurisdictionSchema.parse(load(f))); n.jurisdictions++; }
  for (const f of walkJson(join(fromRoot, 'findings'))) {
    const pf = PersonFindingsSchema.parse(load(f));
    if (opts.people && !opts.people.has(pf.politician_id)) continue;
    const gone = opts.removed?.get(pf.politician_id);
    upsertFindings(toRoot, gone ? { ...pf, findings: pf.findings.filter((x) => !gone.has(x.id)) } : pf);
    n.findings++;
  }
  for (const f of walkJson(join(fromRoot, 'law'))) { upsertLaw(toRoot, LawSchema.parse(load(f))); n.laws++; }
  const from = storePaths(fromRoot).deadEnds;
  if (existsSync(from)) {
    const keyOf = (d: Record<string, unknown>) => {
      const { at: _at, ...rest } = d;
      return JSON.stringify(Object.keys(rest).sort().map((k) => [k, rest[k]]));
    };
    const to = storePaths(toRoot).deadEnds;
    const have = new Set(
      existsSync(to) ? readFileSync(to, 'utf8').split('\n').filter((l) => l.trim()).map((l) => keyOf(JSON.parse(l))) : [],
    );
    for (const line of readFileSync(from, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const d = DeadEndSchema.parse(JSON.parse(line));
      const k = keyOf(d);
      if (have.has(k)) continue;
      appendDeadEnd(toRoot, d);
      have.add(k);
      n.deadEnds++;
    }
  }
  return n;
}

// ---------- validation ----------

function walkJson(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walkJson(p));
    else if (name.endsWith('.json')) out.push(p);
  }
  return out;
}

function checkFile(file: string, schema: z.ZodType, problems: { file: string; error: string }[], root: string) {
  const rel = relative(root, file);
  try {
    const r = schema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    if (!r.success) problems.push({ file: rel, error: r.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ') });
  } catch (e) {
    problems.push({ file: rel, error: `invalid JSON: ${(e as Error).message}` });
  }
}

/** A finding fetched after this must have a plain address; the ten older ones have a clean twin or no use. */
const PLAIN_ADDRESS_FROM = '2026-12-24T08:30:00.000Z';

/** New findings whose address holds a space: a note typed after it ("… (403 via curl)"), or a space not written %20. The summary writer refuses these. */
function addressProblems(root: string): { file: string; error: string }[] {
  return walkJson(join(root, 'findings')).flatMap((f) => {
    let findings: { id?: string; url?: string; provenance?: { fetched_at?: string } }[];
    try { findings = JSON.parse(readFileSync(f, 'utf8')).findings ?? []; } catch { return []; }
    return findings.filter((x) => /\s/.test(x.url ?? '') && (x.provenance?.fetched_at ?? '') >= PLAIN_ADDRESS_FROM)
      .map((x) => ({ file: relative(root, f), error: `finding ${(x.id ?? '').slice(0, 12)}: the address holds a space (${x.url}); write the plain address, %20 for a space, and put remarks in the note` }));
  });
}

/**
 * Sites whose robots.txt names Claude. No tool opens them, so a new finding may cite one only from a page a person saved
 * (method hand-saved). On 2026-12-24, 142 of 390 stored iVoterGuide findings had no page text to prove them: a fetch tool had
 * returned the wording. Older findings are sorted and repaired by hand, not here. Each site has its own date (barredSites.ts).
 */
type StoredFinding = { id?: string; url?: string; provenance?: { fetched_at?: string; method?: string } };

/** Did a tool open the page? `api`: the data came from an official API or Open States, and the address is only the citation. */
const toolOpened = (x: StoredFinding, host: string) =>
  x.provenance?.method !== 'hand-saved' && !(x.provenance?.method === 'api' && host !== 'ivoterguide.com');

export function barredSiteProblems(root: string): { file: string; error: string }[] {
  return walkJson(join(root, 'findings')).flatMap((f) => {
    let findings: StoredFinding[];
    try { findings = JSON.parse(readFileSync(f, 'utf8')).findings ?? []; } catch { return []; }
    return findings.filter((x) => { const s = refusedSite(x.url ?? ''); return s && (x.provenance?.fetched_at ?? '') >= s.from && toolOpened(x, s.host); })
      .map((x) => ({ file: relative(root, f), error: `finding ${(x.id ?? '').slice(0, 12)}: ${x.url} is on a site that bars our tools (robots.txt); find the same words elsewhere, or cite a page a person saved (method hand-saved). Often the page is on file and only the method is wrong: npm run page -- link --write --people <file of ids> sets it` }));
  });
}

/** Vote Smart is a pointer, never a source (vote-smart.mjs): a new finding there is refused, also when a person saved the page. */
export function voteSmartProblems(root: string): { file: string; error: string }[] {
  return walkJson(join(root, 'findings')).flatMap((f) => {
    let findings: StoredFinding[];
    try { findings = JSON.parse(readFileSync(f, 'utf8')).findings ?? []; } catch { return []; }
    return findings.filter((x) => isVoteSmart(x.url) && (x.provenance?.fetched_at ?? '') >= VOTE_SMART_REFUSED_FROM)
      .map((x) => ({ file: relative(root, f), error: `finding ${(x.id ?? '').slice(0, 12)}: ${x.url} is on Vote Smart, which is never cited: open the "Source:" link at the end of the statement, or an archive.org copy of that address, and cite the words read there` }));
  });
}

/** Findings a tool took from such a site before its date. Valid, never hidden: `source-store -- validate` prints them. */
export function toolFetchedBacklog(root: string): { host: string; from: string; findings: number; people: number }[] {
  const n = new Map<string, { host: string; from: string; findings: number; people: number }>();
  for (const f of walkJson(join(root, 'findings'))) {
    let findings: StoredFinding[];
    try { findings = JSON.parse(readFileSync(f, 'utf8')).findings ?? []; } catch { continue; }
    const seen = new Set<string>();
    for (const x of findings) {
      const s = refusedSite(x.url ?? '');
      if (!s || (x.provenance?.fetched_at ?? '') >= s.from || !toolOpened(x, s.host)) continue;
      const at = n.get(s.host) ?? { ...s, findings: 0, people: 0 };
      at.findings += 1;
      if (!seen.has(s.host)) { seen.add(s.host); at.people += 1; }
      n.set(s.host, at);
    }
  }
  return [...n.values()].sort((a, b) => a.host.localeCompare(b.host));
}

/** A finding both in use and set aside: some tool wrote it back without the merge. */
function setAsideProblems(root: string): { file: string; error: string }[] {
  return walkJson(join(root, 'findings')).flatMap((f) => {
    let d: { findings?: { id?: string }[]; set_aside?: { finding?: { id?: string } }[] };
    try { d = JSON.parse(readFileSync(f, 'utf8')); } catch { return []; }
    const out = new Set((d.set_aside ?? []).map((x) => x.finding?.id));
    return (d.findings ?? []).filter((x) => out.has(x.id))
      .map((x) => ({ file: relative(root, f), error: `finding ${(x.id ?? '').slice(0, 12)} is set aside and in use at once; take it out of findings` }));
  });
}

/**
 * One address on bills of two states: a builder put another bill's link into them. On 2026-12-27 fifteen Virginia and Texas
 * bills listed the text of a Pennsylvania bill (fossil-fuels step 36), and no check saw it.
 */
function otherStateLinkProblems(root: string): { file: string; error: string }[] {
  const seen = new Map<string, { scope: string; file: string }[]>();
  for (const f of walkJson(join(root, 'instruments'))) {
    let d: { scope?: string; urls?: string[] };
    try { d = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
    if (!d.scope?.startsWith('state:') || !Array.isArray(d.urls)) continue;
    for (const u of new Set(d.urls)) seen.set(u, [...(seen.get(u) ?? []), { scope: d.scope, file: relative(root, f) }]);
  }
  return [...seen].flatMap(([u, at]) => (new Set(at.map((x) => x.scope)).size < 2 ? []
    : at.map((x) => ({ file: x.file, error: `${u} is also on a bill of another state (${at.find((y) => y.scope !== x.scope)!.file}); keep it only on the bill it belongs to` }))));
}

/** How many files of the store `validateStore` reads. 0 for a folder that is missing or is not a store. */
export function storeFileCount(root: string): number {
  return ['instruments', 'people', 'jurisdictions', 'findings', 'law'].reduce((n, d) => n + walkJson(join(root, d)).length, 0)
    + (existsSync(storePaths(root).deadEnds) ? 1 : 0);
}

/** Check every file in the store against its schema. Returns one entry per problem file (or line). */
export function validateStore(root: string): { file: string; error: string }[] {
  const problems: { file: string; error: string }[] = [];
  for (const f of walkJson(join(root, 'instruments'))) checkFile(f, InstrumentSchema, problems, root);
  for (const f of walkJson(join(root, 'people'))) checkFile(f, PersonSourcesSchema, problems, root);
  for (const f of walkJson(join(root, 'jurisdictions'))) checkFile(f, JurisdictionSchema, problems, root);
  for (const f of walkJson(join(root, 'findings'))) checkFile(f, PersonFindingsSchema, problems, root);
  problems.push(...addressProblems(root));
  problems.push(...barredSiteProblems(root));
  problems.push(...voteSmartProblems(root));
  problems.push(...setAsideProblems(root));
  problems.push(...otherStateLinkProblems(root));
  for (const f of walkJson(join(root, 'law'))) checkFile(f, LawSchema, problems, root);
  const dead = storePaths(root).deadEnds;
  if (existsSync(dead)) {
    // A dead end stored twice (same fields, any `at`) is a re-run that appended again, not a new
    // finding. Key on every field but `at`, in sorted order, so field order does not hide a repeat.
    const seen = new Map<string, number>();
    readFileSync(dead, 'utf8').split('\n').forEach((line, i) => {
      if (!line.trim()) return;
      try {
        const parsed = JSON.parse(line);
        const r = DeadEndSchema.safeParse(parsed);
        if (!r.success) problems.push({ file: `dead-ends.jsonl:${i + 1}`, error: r.error.issues.map((x) => x.message).join('; ') });
        const { at: _at, ...rest } = parsed;
        const key = JSON.stringify(Object.keys(rest).sort().map((k) => [k, rest[k]]));
        const first = seen.get(key);
        if (first) problems.push({ file: `dead-ends.jsonl:${i + 1}`, error: `duplicate of line ${first} (only "at" differs, if anything)` });
        else seen.set(key, i + 1);
      } catch (e) {
        problems.push({ file: `dead-ends.jsonl:${i + 1}`, error: `invalid JSON: ${(e as Error).message}` });
      }
    });
  }
  return problems;
}
