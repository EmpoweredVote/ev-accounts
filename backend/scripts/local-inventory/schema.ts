/**
 * schema.ts — the shape of one local-inventory file, and its cross-field checks.
 *
 * A local inventory is a topic-blind list of what one city's council acted on and what local outlets
 * reported, for one window of time. It counts and tags; it never judges a stance. Design:
 * docs/superpowers/specs/2026-11-24-local-stance-research-design.md (Phase 1).
 *
 * Pure: no db.js import, no network, no filesystem.
 */
import { z } from 'zod';
import { holdsWord, personKey, resolveMember, seatedOn, surnameAsPrinted, type RosterFile } from './roster.js';

const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD');

export const RECORD_TYPES = ['ACTION_ITEM_NAMED', 'ACTION_ITEM_TALLY', 'CONSENT', 'OTHER'] as const;

export const ItemSchema = z.object({
  /** "<scope>:<date>:<item_no>". The same item in a full and a deep pass file carries the same id. */
  id: z.string().min(1),
  date: DateSchema,
  body: z.string().min(1),
  item_no: z.string(),
  title: z.string().min(1),
  instrument: z.enum(['ordinance', 'resolution', 'motion', 'budget', 'appointment', 'contract', 'other']),
  record_type: z.enum(RECORD_TYPES),
  /** true = at least one No; false = unanimous among those voting; null = not known. */
  split: z.boolean().nullable(),
  tally: z.string().nullable(),
  members: z.array(
    z.object({
      name: z.string().min(1),
      vote: z.enum(['yes', 'no', 'abstain', 'absent', 'recused']),
      /** true = the vote was worked out from a closing tally, not printed beside the name. */
      derived: z.boolean().optional(),
    }),
  ),
  sponsors: z.array(z.string()),
  mayor_act: z.enum(['signed', 'vetoed', 'proposed', 'none', 'unknown']),
  /** Plain words, written BEFORE topic_key, so the topic list cannot hide an issue it lacks. */
  subject: z.string(),
  /** A served topic key of the target season, or "none". */
  topic_key: z.string().min(1),
  /**
   * What the item itself does, judged from its text, not from its tally:
   *  policy    — sets or changes a general rule, a programme or a funding commitment on the subject;
   *  project   — acts on one site, one deal or one applicant (a rezoning, one company's abatement);
   *  step      — a procedural step (a fiscal plan, a preliminary approval, a direction to draft);
   *  statement — expresses a view; the body holds no lever.
   * Optional: older files and untagged items leave it out.
   */
  item_kind: z.enum(['policy', 'project', 'step', 'statement']).optional(),
  /** A record counts only once its operative text has been read. */
  text_read: z.boolean(),
  url_item: z.string().nullable(),
  url_minutes: z.string().nullable(),
  names_from: z.enum(['page text', 'pdf text', 'open data', 'reader summary', 'news']),
  notes: z.string(),
  /** The official summary or synopsis text of the item, when the source gives one. */
  summary: z.string().optional(),
  /** lead = something to chase; record = a read, quotable act of the council. Strict files carry it on every item. */
  status: z.enum(['lead', 'record']).optional(),
  /** The sentence of the record that decides the item, copied verbatim. */
  deciding_quote: z.string().optional(),
  /** Where the saved text of the record lives. */
  text_store_path: z.string().optional(),
  /** Whether the item is the council's own act, and the page that shows it. */
  own_item: z.object({ confirmed: z.boolean(), source: z.string() }).optional(),
});

export const CoverageSchema = z.object({
  outlet: z.string().min(1),
  url: z.string().min(1),
  date: DateSchema,
  headline: z.string().min(1),
  subject: z.string(),
  topic_key: z.string().min(1),
  members_quoted: z.array(z.string()),
  /** true only when a quote is attributed to a named member next to a speech verb. */
  direct_quote: z.boolean(),
});

export const InventoryFileSchema = z.object({
  city: z.object({
    name: z.string().min(1),
    state: z.string().regex(/^[A-Z]{2}$/, 'state must be a two-letter USPS code'),
    scope: z.string().regex(/^place:\d{7}$/, 'scope must be place:<7 digits>'),
  }),
  pass: z.enum(['full', 'deep']),
  window: z.object({ from: DateSchema, to: DateSchema }),
  collected_at: DateSchema,
  collector: z.string().min(1),
  portals: z.array(
    z.object({
      name: z.string().min(1),
      url: z.string().min(1),
      status: z.enum(['works', 'blocked', 'needs-browser']),
      note: z.string(),
    }),
  ),
  /** Could the council's own record be read at all? "blocked" is a gap, never a zero. */
  council_source: z.enum(['read', 'blocked']),
  items: z.array(ItemSchema),
  coverage: z.array(CoverageSchema),
  searched: z.array(z.string()),
  blocked: z.array(z.string()),
});

export type InventoryFile = z.infer<typeof InventoryFileSchema>;
export type InventoryItem = z.infer<typeof ItemSchema>;

/** A real calendar date written YYYY-MM-DD: "2026-02-30" and "2026-13-01" are not. */
export function isRealDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

/**
 * Reads one file from the city's source store, by a path relative to the store root. Returns its text, or why
 * it could not (missing, empty path, a path that escapes the root). The caller owns the filesystem; this
 * module stays pure.
 */
export type StoreReader = (relPath: string) => { text: string; real?: string } | { error: string };

/**
 * The least real text a record's saved file must hold once its deciding quote and its title are taken out.
 * It guards against a "saved text" that is only the caption and the quote copied from the agenda line (a file
 * made from the title, never a fetched document): the quote is then found in it, and nothing was read.
 */
export const MIN_TEXT_BEYOND_QUOTE = 200;

export interface ValidateOptions {
  roster?: RosterFile;
  /** Apply the trust gates (G1): status, deciding quote, item kind, own item, roster match, saved text. */
  strict?: boolean;
  /** The city's source store (`<city>/store-staging`). Required with strict: every record's text is read. */
  readStore?: StoreReader;
}

/** Whitespace collapsed to single spaces and trimmed: how a quote is looked for in its saved text. */
export const collapseWs = (s: string): string => s.replace(/\s+/g, ' ').trim();
/** Whitespace collapsed and case folded: how a quote, a title and a saved text are compared. */
const folded = (s: string): string => collapseWs(s).toLowerCase();
const removeAll = (hay: string, needle: string): string => (needle === '' ? hay : hay.split(needle).join(' '));

/** The quote must be the operative sentence, never the caption: not the title, not part of it, not only it. */
function quoteIsTitle(quote: string, title: string): boolean {
  const q = folded(quote);
  const t = folded(title);
  if (q === '' || t === '') return false;
  return t.includes(q) || !/[\p{L}\p{N}]/u.test(removeAll(q, t));
}

/** Characters of the saved text left once the quote and the title are taken out (whitespace collapsed). */
function textBeyond(text: string, quote: string, title: string): number {
  return collapseWs(removeAll(removeAll(folded(text), folded(quote)), folded(title))).length;
}

export interface RealTextRule {
  /** The verbatim line(s) the text must hold (whitespace collapsed): a record's deciding_quote, a minutes quote. */
  quote?: string;
  /** What the quote is called in an error ("deciding_quote", "quote"). */
  quoteName?: string;
  /** The item's title: removed with the quote before the remaining text is counted. */
  title: string;
  /** Printed names whose surname (as printed) the text must hold: the members a minutes text is cited for. */
  names?: string[];
}

/**
 * The one real-text rule, for every saved text a verdict rests on: a record's text, a hidden item's text, the
 * minutes a hand-read meeting, a confirmation or a known vote rests on. The text is not empty; it holds the quote
 * (whitespace collapsed) when there is one; it holds at least MIN_TEXT_BEYOND_QUOTE characters once the quote and
 * the title are taken out (so a caption, or a caption with the quote pasted under it, is refused); and it holds the
 * surname of every name it is cited for. Returns each problem, without a path (the caller names the file).
 */
export function realTextProblems(text: string, rule: RealTextRule): string[] {
  if (text.trim() === '') return ['the saved text is empty'];
  const quote = rule.quote?.trim() ? rule.quote : '';
  if (quote && !collapseWs(text).includes(collapseWs(quote))) return [`${rule.quoteName ?? 'quote'} is not in the saved text`];
  const out: string[] = [];
  const beyond = textBeyond(text, quote, rule.title);
  if (beyond < MIN_TEXT_BEYOND_QUOTE) {
    out.push(`the saved text holds only ${beyond} characters beyond ${quote ? 'the quote and the title' : 'the title'} (at least ${MIN_TEXT_BEYOND_QUOTE}): save the full text, not the caption`);
  }
  const missing = [...new Set((rule.names ?? []).map(surnameAsPrinted).filter((w) => w !== '' && !holdsWord(text, w)))];
  if (missing.length > 0) out.push(`the saved text does not hold the surname(s) ${missing.map((w) => `"${w}"`).join(', ')} of the member(s) it is cited for`);
  return out;
}

/**
 * One saved file may back several records only when it holds each one's title and each has its own
 * deciding_quote; otherwise one fetched page is passing for several reads. Items are de-duplicated by id
 * (a full and a deep copy of one record share their file by design). Files are grouped by their real path
 * when the reader gives it.
 */
export function sharedTextErrors(items: InventoryItem[], readStore: StoreReader): string[] {
  const byId = new Map<string, InventoryItem>();
  for (const it of items) if (isRecord(it) && it.text_store_path?.trim() && !byId.has(it.id)) byId.set(it.id, it);
  const groups = new Map<string, { path: string; text: string; items: InventoryItem[] }>();
  for (const it of byId.values()) {
    const got = readStore(it.text_store_path!);
    if ('error' in got) continue;
    const key = got.real ?? it.text_store_path!.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\.\//, '');
    const g = groups.get(key) ?? { path: it.text_store_path!, text: folded(got.text), items: [] };
    g.items.push(it);
    groups.set(key, g);
  }
  const errors: string[] = [];
  for (const g of groups.values()) {
    if (g.items.length < 2) continue;
    const quotes = g.items.map((it) => folded(it.deciding_quote ?? ''));
    const missingTitle = g.items.filter((it) => !g.text.includes(folded(it.title))).map((it) => it.id);
    const sameQuote = new Set(quotes).size !== quotes.length;
    if (missingTitle.length === 0 && !sameQuote) continue;
    const why = [missingTitle.length > 0 ? `it does not hold the title of ${missingTitle.join(', ')}` : '', sameQuote ? 'two of them give the same deciding_quote' : ''].filter(Boolean).join('; ');
    errors.push(`text_store_path ${g.path} backs ${g.items.length} records (${g.items.map((it) => it.id).join(', ')}): one file may back several records only when it holds each one's title and each has its own deciding_quote — ${why}`);
  }
  return errors;
}

export function isRecord(it: InventoryItem): boolean {
  return it.status === 'record';
}

const PLAIN_TALLY = /^\s*(\d+)\s*-\s*(\d+)\s*$/;
/** The meeting date inside an id "<scope>:<date>:<item_no>": the first colon-delimited YYYY-MM-DD part. */
const ID_DATE = /:(\d{4}-\d{2}-\d{2})(?::|$)/;

/** The strict (G1) rules for one item. Every error names the item id. */
function strictItemErrors(it: InventoryItem, roster: RosterFile | undefined, readStore: StoreReader | undefined): string[] {
  const errors: string[] = [];
  const onTopic = it.topic_key !== 'none';
  const record = isRecord(it);
  if (it.status === undefined) errors.push(`${it.id}: status is missing — mark it "lead" or "record"`);
  // The id "<scope>:<date>:<item_no>" carries the meeting date: a date typed or pasted from another row must not disagree.
  const idDate = ID_DATE.exec(it.id)?.[1];
  if (idDate !== undefined && idDate !== it.date) errors.push(`${it.id}: date ${it.date} is not the date in its id (${idDate})`);
  if (record) {
    if (!it.deciding_quote?.trim()) errors.push(`${it.id}: a record needs a deciding_quote`);
    if (!it.text_store_path?.trim()) errors.push(`${it.id}: a record needs a text_store_path`);
    if (!it.text_read) errors.push(`${it.id}: a record needs text_read true`);
    // Rule 9: the saved text exists, is not empty, and holds the deciding quote (whitespace collapsed).
    if (readStore && it.text_store_path?.trim()) {
      const got = readStore(it.text_store_path);
      if ('error' in got) errors.push(`${it.id}: text_store_path ${it.text_store_path}: ${got.error}`);
      else if (got.text.trim() === '') errors.push(`${it.id}: text_store_path ${it.text_store_path}: the saved text is empty`);
      else if (it.deciding_quote?.trim()) {
        for (const p of realTextProblems(got.text, { quote: it.deciding_quote, quoteName: 'deciding_quote', title: it.title })) errors.push(`${it.id}: text_store_path ${it.text_store_path}: ${p}`);
      }
    }
    if (it.deciding_quote?.trim() && quoteIsTitle(it.deciding_quote, it.title)) {
      errors.push(`${it.id}: deciding_quote is the item's title (or part of it): quote the operative sentence of the text, never the caption`);
    }
    if (onTopic && it.item_kind === undefined) errors.push(`${it.id}: an on-topic record needs an item_kind`);
    if (onTopic && it.record_type === 'ACTION_ITEM_NAMED' && !(it.own_item?.confirmed === true && it.own_item.source.trim() !== '')) {
      errors.push(`${it.id}: an on-topic named record needs own_item confirmed with a source`);
    }
  }
  if (it.status === 'lead' && it.item_kind !== undefined) errors.push(`${it.id}: a lead must not carry an item_kind`);
  if (!onTopic && it.item_kind !== undefined) errors.push(`${it.id}: a "none" item must not carry an item_kind`);
  if (it.record_type === 'CONSENT' && it.status !== undefined && it.status !== 'lead') {
    errors.push(`${it.id}: a CONSENT item is a lead, never a record`);
  }
  if (it.item_kind === 'statement' && it.sponsors.length === 0 && !/sponsors not found:\s*\S/.test(it.notes)) {
    errors.push(`${it.id}: a statement needs sponsors, or notes saying "sponsors not found: <reason>"`);
  }
  // Rule 7: every listed voter, on any item that lists members, is a roster person seated on the date.
  if (roster && it.members.length > 0) {
    const matched = new Set<string>();
    for (const m of it.members) {
      const r = resolveMember(roster, m.name, it.date);
      if ('error' in r) errors.push(`${it.id}: ${r.error}`);
      else if (matched.has(personKey(r.member))) errors.push(`${it.id}: "${m.name}" is ${r.member.name}, who is already listed on this item`);
      else matched.add(personKey(r.member));
    }
    if (it.record_type === 'ACTION_ITEM_NAMED') {
      if (!/partial roll call:/.test(it.notes)) {
        for (const s of seatedOn(roster, it.date)) {
          if (!matched.has(personKey(s))) {
            errors.push(`${it.id}: seated member ${s.name} is missing from the roll call (add "partial roll call:" to notes if the record is partial)`);
          }
        }
      }
    }
  }
  if (it.members.some((m) => m.derived === true)) {
    const plain = PLAIN_TALLY.exec(it.tally ?? '');
    const yes = it.members.filter((m) => m.vote === 'yes').length;
    const no = it.members.filter((m) => m.vote === 'no').length;
    if (!plain || Number(plain[1]) !== yes || Number(plain[2]) !== no) {
      errors.push(`${it.id}: derived votes need a plain tally that closes with the members listed (tally ${JSON.stringify(it.tally)}, ${yes} yes, ${no} no)`);
    }
  }
  return errors;
}

/** Shape check, then the cross-field rules. Every item error names the item id. */
export function validateInventory(file: unknown, topicKeys: string[], opts: ValidateOptions = {}): ValidationResult {
  const parsed = InventoryFileSchema.safeParse(file);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    };
  }
  const f = parsed.data;
  const errors: string[] = [];
  const allowed = new Set([...topicKeys, 'none']);

  if (opts.strict && !opts.roster) errors.push('strict validation needs a roster — none was given');
  if (opts.strict && !opts.readStore) errors.push('strict validation needs a store root (the saved texts) — none was given');
  if (f.window.from > f.window.to) errors.push(`window: from ${f.window.from} is after to ${f.window.to}`);
  if (f.council_source === 'blocked' && f.items.length > 0) {
    errors.push(`council_source: "blocked" but ${f.items.length} item(s) present — set it to "read"`);
  }

  if (f.council_source === 'read' && f.items.length === 0) {
    errors.push('council_source: "read" but the file holds no items — collect them, or set it to "blocked"');
  }

  const seen = new Set<string>();
  for (const it of f.items) {
    if (seen.has(it.id)) errors.push(`${it.id}: duplicate id in this file`);
    seen.add(it.id);
    if (!allowed.has(it.topic_key)) errors.push(`${it.id}: topic_key "${it.topic_key}" is not a served topic key or "none"`);
    if (it.subject.trim() === '') errors.push(`${it.id}: subject is empty`);
    if (it.date < f.window.from || it.date > f.window.to) {
      errors.push(`${it.id}: date ${it.date} is outside the window ${f.window.from}..${f.window.to}`);
    }
    if (opts.strict) errors.push(...strictItemErrors(it, opts.roster, opts.readStore));
    if (it.record_type === 'ACTION_ITEM_NAMED') {
      if (it.members.length === 0) errors.push(`${it.id}: ACTION_ITEM_NAMED needs members`);
      const yes = it.members.filter((m) => m.vote === 'yes').length;
      const no = it.members.filter((m) => m.vote === 'no').length;
      if (it.members.length > 0 && it.split !== null && it.split !== no > 0) {
        errors.push(`${it.id}: split is ${it.split} but the members show ${no} No vote(s)`);
      }
      // A plain "Y-N" tally must agree with the members listed, or the list is partial.
      const plain = PLAIN_TALLY.exec(it.tally ?? '');
      if (plain && it.members.length > 0 && (Number(plain[1]) !== yes || Number(plain[2]) !== no)) {
        errors.push(`${it.id}: tally "${it.tally}" does not match the members listed (${yes} yes, ${no} no)`);
      }
      if (it.names_from === 'reader summary' || it.names_from === 'news') {
        errors.push(`${it.id}: names_from "${it.names_from}" cannot support ACTION_ITEM_NAMED — re-read the record`);
      }
    }
  }
  if (opts.strict && opts.readStore) errors.push(...sharedTextErrors(f.items, opts.readStore));
  f.coverage.forEach((c, i) => {
    if (!allowed.has(c.topic_key)) errors.push(`coverage[${i}] ${c.url}: topic_key "${c.topic_key}" is not a served topic key or "none"`);
  });

  return { ok: errors.length === 0, errors };
}

/**
 * The item fields that only say where a copy was collected from, so a full and a deep copy of one id may differ
 * in them: the pages it was read from, how the names were read, the collector's notes and where its text was
 * saved. Every other field (and every member's vote and `derived` mark) is read by a gate, the second reader,
 * the census or a pattern, and must be the same in both copies. (G6 reads `notes` on every copy, not a merge.)
 */
export const COPY_PROVENANCE_FIELDS = ['url_item', 'url_minutes', 'names_from', 'notes', 'text_store_path'] as const;

/**
 * G1 across files: the same id in a full and a deep pass file is one item, so both copies must be the same item.
 * Readers prefer different copies (G6 and G8 the later one, the census the text-read one), so any difference
 * would let two gates judge two different items. Every field outside COPY_PROVENANCE_FIELDS is compared, and
 * each difference is an error naming the id and the field.
 *
 * Members: with a roster, every printed name in both copies is turned into a roster person by resolveMember on
 * that copy's date and the copies are compared person -> vote (field `members`) and person -> derived mark (field
 * `derived`); a name that does not resolve is an error naming it. Without one, names are compared exactly as
 * printed (trimmed, case-folded, whitespace collapsed). Never by a key that collapses to the surname: "A. Smith"
 * and "B. Smith" swapping votes must show.
 */
export function compareCopies(files: InventoryFile[], roster?: RosterFile): string[] {
  const errors: string[] = [];
  const skip = new Set<string>([...COPY_PROVENANCE_FIELDS, 'members']);
  const seen = new Map<string, { pass: string; item: InventoryItem; votes: string | null; derived: string | null }>();
  const keysOf = (it: InventoryItem, pass: string): { votes: string | null; derived: string | null } => {
    const votes: string[] = [];
    const derived: string[] = [];
    let ok = true;
    for (const m of it.members) {
      let who: string;
      if (!roster) who = m.name.trim().toLowerCase().replace(/\s+/g, ' ');
      else {
        const r = resolveMember(roster, m.name, it.date);
        if ('error' in r) {
          errors.push(`${it.id}: in the ${pass} copy, ${r.error}`);
          ok = false;
          continue;
        }
        who = `${r.member.name} [${personKey(r.member)}]`;
      }
      votes.push(`${who}=${m.vote}`);
      derived.push(`${who}=${m.derived === true ? 'derived' : 'printed'}`);
    }
    return ok ? { votes: votes.sort().join(', '), derived: derived.sort().join(', ') } : { votes: null, derived: null };
  };
  const show = (v: unknown): string => (v === undefined ? '(absent)' : JSON.stringify(v));
  for (const f of files) {
    for (const it of f.items) {
      const k = `${f.city.scope}\u0000${it.id}`;
      const keys = keysOf(it, f.pass);
      const held = seen.get(k);
      if (!held) {
        seen.set(k, { pass: f.pass, item: it, ...keys });
        continue;
      }
      const a = held.item as Record<string, unknown>;
      const b = it as Record<string, unknown>;
      const fields = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((x) => !skip.has(x)).sort();
      for (const field of fields) {
        if (JSON.stringify(a[field]) !== JSON.stringify(b[field])) errors.push(`${it.id}: the ${held.pass} and ${f.pass} copies differ in ${field} (${show(a[field])} vs ${show(b[field])})`);
      }
      if (held.votes === null || keys.votes === null) continue;
      if (held.votes !== keys.votes) errors.push(`${it.id}: the ${held.pass} and ${f.pass} copies' members or votes differ ([${held.votes}] vs [${keys.votes}])`);
      else if (held.derived !== keys.derived) errors.push(`${it.id}: the ${held.pass} and ${f.pass} copies differ in derived ([${held.derived}] vs [${keys.derived}])`);
    }
  }
  return errors;
}
