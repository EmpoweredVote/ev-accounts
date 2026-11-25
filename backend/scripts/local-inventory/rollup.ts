/**
 * rollup.ts — turn local-inventory files into one city x topic table.
 *
 *   npx tsx scripts/local-inventory/rollup.ts --topics <abs topics.json> --out <abs REPORT-table.md>
 *     [--roster <abs roster.json>]... [--confirmations <abs confirmations.json>]... <abs file>...
 *
 * The table shows where evidence exists and from which kind of record. It seats nobody.
 * Record columns count `status: "record"` items only; everything else is a lead (its own column).
 * An item's kind decides how it counts (LR2): a policy record counts once, a project record feeds
 * patterns only, a step counts nowhere, a statement is listed apart.
 *
 * Things it refuses to hide:
 *  - a council record that could not be read prints "blocked", never 0;
 *  - an item whose operative text was not read is not a named record (its own column);
 *  - a pattern (LR3) needs 5 votes cast, always prints its count, and is provisional until every
 *    worked-out vote under it is confirmed from the minutes;
 *  - a pattern belongs to a roster PERSON (resolveMember on each vote's date), never to a printed name: a
 *    city given no --roster still gets its patterns, each provisional with "no roster: grouped by printed
 *    name", and a vote whose name the roster cannot resolve makes its pattern provisional too;
 *  - a uniform answer (every vote unanimous, or nothing found where the record was read) prints a
 *    warning, because a uniform answer may be a broken collector.
 */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateInventory, type InventoryFile, type InventoryItem } from './schema.js';
import { ConfirmationsSchema, confirmedVotes, countsUnderLocalRule, type Confirmations } from './confirm.js';
import { checkArgs } from './cliFlags.js';
import { personKey, printedForm, resolveMember, RosterFileSchema, type RosterFile } from './roster.js';

/** The fewest votes a member must have cast for a pattern to exist (LR3). Never tuned. */
export const PATTERN_MINIMUM = 5;

export interface Cell {
  city: string;
  topic_key: string;
  /** Named, text-read records of kind policy (or untagged) with at least one No. Project, step and statement records are not here. */
  named_split: number;
  named_unanimous: number;
  /** Named record whose split is unknown (null). */
  named_unknown: number;
  /** Policy records: one vote is a record (LR2). */
  records_policy: number;
  /** Records whose item_kind is "statement": listed apart (LR5). */
  statements: number;
  /** Members with a pattern on this topic (project votes, LR3). */
  patterns_members: number;
  /** Items that are not records: leads to chase, consent items among them (LR4). */
  leads: number;
  tally_only: number;
  consent: number;
  /** ACTION_ITEM_NAMED or _TALLY whose operative text was not read: a lead, not a record. */
  text_not_read: number;
  /** Distinct members who voted yes, no or abstain on a named, text-read record. */
  members_with_named_record: number;
  coverage_items: number;
  direct_quote_items: number;
}

export interface Rollup {
  cells: Cell[];
  none_subjects: { city: string; subject: string; items: number }[];
  city_notes: { city: string; council: 'read' | 'blocked'; warnings: string[] }[];
  /** Patterns (LR3), from project records. Each carries its count. */
  patterns: Pattern[];
  /** Confirmation rows that disagree with the inventory: a G1-class fault, to be explained before trust. */
  confirmation_mismatches: string[];
}

export interface Pattern {
  city: string;
  /** The city's scope ("place:<7 digits>"): two cities can share a name. */
  scope: string;
  topic_key: string;
  /** The roster name of the person (or, with no roster, the first printed spelling). */
  member: string;
  /** The roster seat(s) the votes were cast from, in the order first seen, joined by "/". "" without a roster. */
  seat: string;
  yes: number;
  no: number;
  /** yes + no. Absent, abstain and recused votes are not cast. */
  cast: number;
  /** Cast votes that sit on an item whose worked-out votes are not confirmed. */
  unconfirmed: number;
  provisional: boolean;
  /** Why it is provisional, beyond unconfirmed votes: no roster, or a name the roster could not resolve. */
  reasons: string[];
}

export const NO_ROSTER = 'no roster: grouped by printed name';

/**
 * Who a printed vote name is, for counting: the roster person when the city has a roster, else the printed name
 * with every token kept (`printedForm`, so "A. Smith" and "B. Smith" stay two), which the caller must mark
 * provisional. `unresolved` carries the resolver's error.
 */
function who(roster: RosterFile | undefined, name: string, date: string): { key: string; member: string; seat: string; unresolved?: string } {
  if (!roster) return { key: `printed:${printedForm(name)}`, member: name, seat: '' };
  const r = resolveMember(roster, name, date);
  if ('error' in r) return { key: `unresolved:${printedForm(name)}`, member: name, seat: '', unresolved: r.error };
  return { key: `person:${personKey(r.member)}`, member: r.member.name, seat: r.member.seat };
}

const rosterFor = (rosters: RosterFile[], scope: string): RosterFile | undefined => rosters.find((r) => r.city.scope === scope);

/** Group by scope, never by name: two cities can share a name. Returns city label -> de-duplicated items. */
function itemsByCity(files: InventoryFile[]): Map<string, { files: InventoryFile[]; items: Map<string, InventoryItem> }> {
  const byScope = new Map<string, InventoryFile[]>();
  for (const f of files) byScope.set(f.city.scope, [...(byScope.get(f.city.scope) ?? []), f]);
  const nameCount = new Map<string, number>();
  for (const fs of byScope.values()) nameCount.set(fs[0].city.name, (nameCount.get(fs[0].city.name) ?? 0) + 1);
  const out = new Map<string, { files: InventoryFile[]; items: Map<string, InventoryItem> }>();
  for (const fs of byScope.values()) {
    const c = fs[0].city;
    // De-duplicate items by id (full and deep passes may overlap); keep the copy whose text was read.
    const items = new Map<string, InventoryItem>();
    for (const f of fs) {
      for (const it of f.items) {
        const held = items.get(it.id);
        if (!held || (!held.text_read && it.text_read)) items.set(it.id, it);
      }
    }
    out.set((nameCount.get(c.name) ?? 0) > 1 ? `${c.name}, ${c.state}` : c.name, { files: fs, items });
  }
  return out;
}

/**
 * Per-member patterns (LR3): one member's Yes/No votes across project items on one topic, each of which
 * passes the local rule (LR1, LR4). Emitted only at PATTERN_MINIMUM votes cast. Provisional while any of
 * its votes sits on an item whose worked-out votes are not confirmed (a mismatch counts as unconfirmed).
 */
export function patterns(files: InventoryFile[], conf: Confirmations | null, rosters: RosterFile[] = []): Pattern[] {
  const acc = new Map<string, Pattern>();
  for (const [city, { files: cityFiles, items }] of itemsByCity(files)) {
    const scope = cityFiles[0].city.scope;
    const roster = rosterFor(rosters, scope);
    for (const it of items.values()) {
      if (it.item_kind !== 'project' || !countsUnderLocalRule(it)) continue;
      const confirmed = confirmedVotes(it, conf, roster ?? null).confirmed;
      for (const m of it.members) {
        if (m.vote !== 'yes' && m.vote !== 'no') continue;
        const w = who(roster, m.name, it.date);
        const k = `${scope}\u0000${it.topic_key}\u0000${w.key}`;
        const p = acc.get(k) ?? { city, scope, topic_key: it.topic_key, member: w.member, seat: '', yes: 0, no: 0, cast: 0, unconfirmed: 0, provisional: false, reasons: [] };
        if (w.seat && !p.seat.split('/').includes(w.seat)) p.seat = p.seat ? `${p.seat}/${w.seat}` : w.seat;
        if (!roster && !p.reasons.includes(NO_ROSTER)) p.reasons.push(NO_ROSTER);
        if (w.unresolved && !p.reasons.some((x) => x.startsWith('name not resolved'))) p.reasons.push(`name not resolved on the roster: ${w.unresolved}`);
        p[m.vote] += 1;
        p.cast += 1;
        if (!confirmed) p.unconfirmed += 1;
        p.provisional = p.unconfirmed > 0 || p.reasons.length > 0;
        acc.set(k, p);
      }
    }
  }
  return [...acc.values()]
    .filter((p) => p.cast >= PATTERN_MINIMUM)
    .sort((a, b) => a.city.localeCompare(b.city) || a.topic_key.localeCompare(b.topic_key) || a.member.localeCompare(b.member));
}

export function rollup(files: InventoryFile[], conf: Confirmations | null = null, rosters: RosterFile[] = []): Rollup {
  const byCity = itemsByCity(files);
  const allPatterns = patterns(files, conf, rosters);

  const cells: Cell[] = [];
  const none_subjects: Rollup['none_subjects'] = [];
  const city_notes: Rollup['city_notes'] = [];
  const confirmation_mismatches: string[] = [];

  for (const [city, { files: cityFiles, items }] of byCity) {
    const roster = rosterFor(rosters, cityFiles[0].city.scope);
    const coverage = new Map<string, InventoryFile['coverage'][number]>();
    for (const f of cityFiles) for (const c of f.coverage) if (!coverage.has(c.url)) coverage.set(c.url, c);

    // A city is "read" if any pass read the council record.
    const council: 'read' | 'blocked' = cityFiles.some((f) => f.council_source === 'read') ? 'read' : 'blocked';

    const perTopic = new Map<string, Cell & { _members: Set<string> }>();
    const get = (topic: string) => {
      let c = perTopic.get(topic);
      if (!c) {
        c = {
          city, topic_key: topic, named_split: 0, named_unanimous: 0, named_unknown: 0, records_policy: 0, statements: 0,
          patterns_members: 0, leads: 0, tally_only: 0, consent: 0, text_not_read: 0, members_with_named_record: 0,
          coverage_items: 0, direct_quote_items: 0, _members: new Set(),
        };
        perTopic.set(topic, c);
      }
      return c;
    };

    const noneCount = new Map<string, number>();
    // For the uniform-answer warnings: every named, text-read record, whatever its kind.
    let namedTotal = 0;
    let namedSplit = 0;
    let namedUnknown = 0;

    for (const it of items.values()) {
      const c = get(it.topic_key);
      if (it.topic_key === 'none') noneCount.set(it.subject, (noneCount.get(it.subject) ?? 0) + 1);
      if (it.record_type === 'CONSENT') c.consent += 1;
      if (it.members.some((m) => m.derived === true)) confirmation_mismatches.push(...confirmedVotes(it, conf, roster ?? null).mismatch);
      // Only a record counts. Anything else (older files carry no status) is a lead.
      if (it.status !== 'record') { c.leads += 1; continue; }
      if (it.record_type === 'CONSENT') { c.leads += 1; continue; }
      if (it.record_type === 'OTHER') continue;
      if (!it.text_read) { c.text_not_read += 1; continue; }
      if (it.record_type === 'ACTION_ITEM_TALLY') { c.tally_only += 1; continue; }
      namedTotal += 1;
      if (it.split === true) namedSplit += 1;
      else if (it.split === null) namedUnknown += 1;
      // LR2: a step counts nowhere; a project feeds patterns only; a statement is listed apart.
      if (it.item_kind === 'step' || it.item_kind === 'project') continue;
      if (it.item_kind === 'statement') { c.statements += 1; continue; }
      if (it.split === true) c.named_split += 1;
      else if (it.split === false) c.named_unanimous += 1;
      else c.named_unknown += 1;
      if (it.item_kind === 'policy') c.records_policy += 1;
      for (const m of it.members) {
        if (m.vote === 'yes' || m.vote === 'no' || m.vote === 'abstain') c._members.add(who(roster, m.name, it.date).key);
      }
    }
    for (const cv of coverage.values()) {
      const c = get(cv.topic_key);
      c.coverage_items += 1;
      if (cv.direct_quote) c.direct_quote_items += 1;
    }
    for (const p of allPatterns) if (p.city === city) get(p.topic_key).patterns_members += 1;

    for (const c of perTopic.values()) {
      const { _members, ...rest } = c;
      cells.push({ ...rest, members_with_named_record: _members.size });
    }
    for (const [subject, n] of noneCount) none_subjects.push({ city, subject, items: n });

    const warnings: string[] = [];
    if (council === 'read' && items.size === 0) warnings.push('council record read but zero items');
    if (namedTotal > 0 && namedSplit === 0 && namedUnknown === 0) warnings.push('all named votes unanimous');
    if (council === 'read' && items.size > 0 && namedTotal === 0) warnings.push('items found but no named, text-read record');
    if (coverage.size === 0) warnings.push('no coverage collected');
    city_notes.push({ city, council, warnings: warnings.filter((w) => w !== 'no coverage collected' || council === 'read') });
  }

  cells.sort((a, b) => a.city.localeCompare(b.city) || a.topic_key.localeCompare(b.topic_key));
  none_subjects.sort((a, b) => a.city.localeCompare(b.city) || b.items - a.items || a.subject.localeCompare(b.subject));
  return { cells, none_subjects, city_notes, patterns: allPatterns, confirmation_mismatches };
}

const esc = (s: string) => s.replace(/\|/g, '\\|');

const COUNT_COLUMNS = ['Members with a named record', 'Named records', 'of those: unanimous', 'split', 'Policy records', 'Statements', 'Members with a pattern', 'Tally only', 'Consent', 'Text not read', 'Leads'];

export function renderMarkdown(r: Rollup): string {
  const blocked = new Set(r.city_notes.filter((n) => n.council === 'blocked').map((n) => n.city));
  const out: string[] = [];
  out.push('## City x topic', '');
  out.push(`| City | Topic | ${COUNT_COLUMNS.join(' | ')} | Coverage items | With a direct quote |`);
  out.push(`|${'---|'.repeat(COUNT_COLUMNS.length + 4)}`);
  for (const c of r.cells) {
    // A blocked council record is a gap, never a zero.
    const council = blocked.has(c.city)
      ? COUNT_COLUMNS.map(() => 'blocked')
      : [c.members_with_named_record, c.named_split + c.named_unanimous + c.named_unknown, c.named_unanimous, c.named_split, c.records_policy, c.statements, c.patterns_members, c.tally_only, c.consent, c.text_not_read, c.leads];
    out.push(`| ${c.city} | ${c.topic_key} | ${council.join(' | ')} | ${c.coverage_items} | ${c.direct_quote_items} |`);
  }
  for (const city of blocked) {
    if (!r.cells.some((c) => c.city === city)) {
      out.push(`| ${city} | (all) | ${COUNT_COLUMNS.map(() => 'blocked').join(' | ')} | 0 | 0 |`);
    }
  }
  out.push('', '## Subjects that fit no topic', '');
  out.push('| City | Subject | Items |', '|---|---|---|');
  for (const n of r.none_subjects) out.push(`| ${esc(n.city)} | ${esc(n.subject)} | ${n.items} |`);
  out.push('', `## Patterns: a member's votes on project items (${PATTERN_MINIMUM} or more votes cast)`, '');
  out.push('A pattern shows a side only. It never picks a position alone. Provisional means worked-out votes are not yet confirmed from the minutes.', '');
  out.push('| City | Topic | Member | Pattern |', '|---|---|---|---|');
  for (const p of r.patterns) {
    const why = [...(p.unconfirmed > 0 ? [`${p.unconfirmed} not yet confirmed`] : []), ...p.reasons];
    const note = p.provisional ? `, ${why.join('; ')} — provisional` : '';
    out.push(`| ${esc(p.city)} | ${p.topic_key} | ${esc(p.member)} | ${p.yes} of ${p.cast} Yes${note} |`);
  }
  if (r.confirmation_mismatches.length > 0) {
    out.push('', `WARNING: ${r.confirmation_mismatches.length} confirmation mismatch(es). The city's trust is withdrawn until each is explained.`, '');
    for (const m of r.confirmation_mismatches) out.push(`- ${m}`);
  }
  out.push('', '## City notes', '');
  out.push('| City | Council record | Warnings |', '|---|---|---|');
  for (const n of r.city_notes) out.push(`| ${n.city} | ${n.council} | ${n.warnings.join('; ') || 'none'} |`);
  return out.join('\n') + '\n';
}

function main(argv: string[]): number {
  const checked = checkArgs('local:rollup', argv);
  if (checked.errors.length > 0) {
    console.error(`${checked.errors.join('; ')}\nusage: rollup.ts --topics <topics.json> --out <REPORT-table.md> [--roster <roster.json>]... [--confirmations <confirmations.json>]... <file>...`);
    return 2;
  }
  const take = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    if (i === -1) return undefined;
    const [, v] = argv.splice(i, 2);
    return v;
  };
  const confPaths: string[] = [];
  for (let p = take('--confirmations'); p !== undefined; p = take('--confirmations')) confPaths.push(p);
  const rosterPaths: string[] = [];
  for (let p = take('--roster'); p !== undefined; p = take('--roster')) rosterPaths.push(p);
  const out = take('--out');
  const topicsPath = take('--topics');
  if (!out || !topicsPath || argv.length === 0) {
    console.error('usage: rollup.ts --topics <topics.json> --out <REPORT-table.md> [--roster <roster.json>]... [--confirmations <confirmations.json>]... <file>...');
    return 2;
  }
  const topics: unknown = JSON.parse(readFileSync(topicsPath, 'utf8'));
  if (!Array.isArray(topics) || topics.length === 0 || !topics.every((x) => typeof x === 'string')) {
    console.error(`${topicsPath}: expected a non-empty JSON array of topic keys (strings)`);
    return 2;
  }
  const rosters: RosterFile[] = [];
  for (const p of rosterPaths) {
    const parsed = RosterFileSchema.safeParse(JSON.parse(readFileSync(p, 'utf8')));
    if (!parsed.success) {
      console.error(`FAIL  ${p}: not a valid roster`);
      return 1;
    }
    rosters.push(parsed.data);
  }
  // Never roll up a file the validator would refuse: the table would carry its faults silently.
  const files: InventoryFile[] = [];
  for (const p of argv) {
    const data: unknown = JSON.parse(readFileSync(p, 'utf8'));
    const v = validateInventory(data, topics as string[]);
    if (!v.ok) {
      console.error(`FAIL  ${p}`);
      for (const e of v.errors.slice(0, 20)) console.error(`      ${e}`);
      return 1;
    }
    files.push(data as InventoryFile);
  }
  // Several confirmation files (one per city) are merged into one list.
  let conf = null as Confirmations | null;
  for (const p of confPaths) {
    const parsed = ConfirmationsSchema.safeParse(JSON.parse(readFileSync(p, 'utf8')));
    if (!parsed.success) {
      console.error(`FAIL  ${p}`);
      for (const i of parsed.error.issues.slice(0, 20)) console.error(`      ${i.path.join('.') || '(root)'}: ${i.message}`);
      return 1;
    }
    conf = { confirmations: [...(conf?.confirmations ?? []), ...parsed.data.confirmations] };
  }
  const r = rollup(files, conf, rosters);
  writeFileSync(out, renderMarkdown(r));
  console.log(`${files.length} file(s), ${r.city_notes.length} city(ies), ${r.cells.length} city x topic row(s) -> ${out}`);
  for (const n of r.city_notes) for (const w of n.warnings) console.log(`WARNING ${n.city}: ${w}`);
  for (const m of r.confirmation_mismatches) console.log(`WARNING confirmation mismatch: ${m}`);
  const noRoster = [...new Set(files.map((f) => f.city.scope))].filter((sc) => !rosters.some((x) => x.city.scope === sc));
  for (const sc of noRoster) console.log(`WARNING ${sc}: no --roster given; its patterns are grouped by printed name and provisional`);
  console.log(`${r.patterns.length} pattern(s), ${r.patterns.filter((p) => p.provisional).length} provisional`);
  return 0;
}

// Compare real paths, so that running through a symlink still runs the CLI.
const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
