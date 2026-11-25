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
import { matchMember, seatedOn, type RosterFile } from './roster.js';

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

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export interface ValidateOptions {
  roster?: RosterFile;
  /** Apply the trust gates (G1): status, deciding quote, item kind, own item, roster match. */
  strict?: boolean;
}

export function isRecord(it: InventoryItem): boolean {
  return it.status === 'record';
}

const PLAIN_TALLY = /^\s*(\d+)\s*-\s*(\d+)\s*$/;

/** The strict (G1) rules for one item. Every error names the item id. */
function strictItemErrors(it: InventoryItem, roster: RosterFile | undefined): string[] {
  const errors: string[] = [];
  const onTopic = it.topic_key !== 'none';
  const record = isRecord(it);
  if (it.status === undefined) errors.push(`${it.id}: status is missing — mark it "lead" or "record"`);
  if (record) {
    if (!it.deciding_quote?.trim()) errors.push(`${it.id}: a record needs a deciding_quote`);
    if (!it.text_store_path?.trim()) errors.push(`${it.id}: a record needs a text_store_path`);
    if (!it.text_read) errors.push(`${it.id}: a record needs text_read true`);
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
  if (it.record_type === 'ACTION_ITEM_NAMED') {
    if (roster) {
      const matched = new Set<string>();
      for (const m of it.members) {
        const r = matchMember(roster, m.name, it.date);
        if ('error' in r) errors.push(`${it.id}: ${r.error}`);
        else matched.add(r.member.name + '|' + r.member.seat);
      }
      if (!/partial roll call:/.test(it.notes)) {
        for (const s of seatedOn(roster, it.date)) {
          if (!matched.has(s.name + '|' + s.seat)) {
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
    if (opts.strict) errors.push(...strictItemErrors(it, opts.roster));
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
  f.coverage.forEach((c, i) => {
    if (!allowed.has(c.topic_key)) errors.push(`coverage[${i}] ${c.url}: topic_key "${c.topic_key}" is not a served topic key or "none"`);
  });

  return { ok: errors.length === 0, errors };
}
