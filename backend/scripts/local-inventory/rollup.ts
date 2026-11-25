/**
 * rollup.ts — turn local-inventory files into one city x topic table.
 *
 *   npx tsx scripts/local-inventory/rollup.ts --out <abs REPORT-table.md> <abs file>...
 *
 * The table shows where evidence exists and from which kind of record. It seats nobody.
 *
 * Three things it refuses to hide:
 *  - a council record that could not be read prints "blocked", never 0;
 *  - an item whose operative text was not read is not a named record (its own column);
 *  - a uniform answer (every vote unanimous, or nothing found where the record was read) prints a
 *    warning, because a uniform answer may be a broken collector.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { InventoryFileSchema, type InventoryFile, type InventoryItem } from './schema.js';

export interface Cell {
  city: string;
  topic_key: string;
  named_split: number;
  named_unanimous: number;
  /** Named records where at least 10% of the votes cast (yes + no) were No: the stance programme's rule C46. */
  named_ten_pct_against: number;
  /** Named records whose item_kind is "policy": the item itself sets a policy on the subject, whatever the tally. */
  named_policy: number;
  /** Named record whose split is unknown (null). */
  named_unknown: number;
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
  /**
   * A member's votes across single-project items on one topic. One project vote says little; the count
   * across many is the record. Always carries the denominator: yes and no, out of the project items held.
   */
  patterns: { city: string; topic_key: string; member: string; yes: number; no: number; project_items: number }[];
}

const cityLabel = (f: InventoryFile) => `${f.city.name}`;

export function rollup(files: InventoryFile[]): Rollup {
  const byCity = new Map<string, InventoryFile[]>();
  for (const f of files) {
    const k = cityLabel(f);
    byCity.set(k, [...(byCity.get(k) ?? []), f]);
  }

  const cells: Cell[] = [];
  const none_subjects: Rollup['none_subjects'] = [];
  const city_notes: Rollup['city_notes'] = [];
  const patterns: Rollup['patterns'] = [];

  for (const [city, cityFiles] of byCity) {
    // De-duplicate items by id (full and deep passes may overlap) and coverage by url.
    const items = new Map<string, InventoryItem>();
    for (const f of cityFiles) for (const it of f.items) if (!items.has(it.id)) items.set(it.id, it);
    const coverage = new Map<string, InventoryFile['coverage'][number]>();
    for (const f of cityFiles) for (const c of f.coverage) if (!coverage.has(c.url)) coverage.set(c.url, c);

    // A city is "read" if any pass read the council record.
    const council: 'read' | 'blocked' = cityFiles.some((f) => f.council_source === 'read') ? 'read' : 'blocked';

    const perTopic = new Map<string, Cell & { _members: Set<string> }>();
    const get = (topic: string) => {
      let c = perTopic.get(topic);
      if (!c) {
        c = {
          city, topic_key: topic, named_split: 0, named_unanimous: 0, named_ten_pct_against: 0, named_policy: 0, named_unknown: 0, tally_only: 0,
          consent: 0, text_not_read: 0, members_with_named_record: 0, coverage_items: 0,
          direct_quote_items: 0, _members: new Set(),
        };
        perTopic.set(topic, c);
      }
      return c;
    };

    const pat = new Map<string, { yes: number; no: number }>();
    const projN = new Map<string, number>();
    const noneCount = new Map<string, number>();
    let namedTotal = 0;
    let namedSplit = 0;

    for (const it of items.values()) {
      const c = get(it.topic_key);
      if (it.topic_key === 'none') noneCount.set(it.subject, (noneCount.get(it.subject) ?? 0) + 1);
      if (it.record_type === 'CONSENT') { c.consent += 1; continue; }
      if (it.record_type === 'OTHER') continue;
      if (!it.text_read) { c.text_not_read += 1; continue; }
      if (it.record_type === 'ACTION_ITEM_TALLY') { c.tally_only += 1; continue; }
      namedTotal += 1;
      if (it.split === true) { c.named_split += 1; namedSplit += 1; }
      else if (it.split === false) c.named_unanimous += 1;
      else c.named_unknown += 1;
      const yes = it.members.filter((m) => m.vote === 'yes').length;
      const no = it.members.filter((m) => m.vote === 'no').length;
      if (yes + no > 0 && no / (yes + no) >= 0.1) c.named_ten_pct_against += 1;
      if (it.item_kind === 'policy') c.named_policy += 1;
      if (it.item_kind === 'project' && it.topic_key !== 'none') {
        projN.set(it.topic_key, (projN.get(it.topic_key) ?? 0) + 1);
        for (const m of it.members) {
          if (m.vote !== 'yes' && m.vote !== 'no') continue;
          const k = `${it.topic_key}\u0000${m.name}`;
          const p = pat.get(k) ?? { yes: 0, no: 0 };
          p[m.vote] += 1;
          pat.set(k, p);
        }
      }
      for (const m of it.members) {
        if (m.vote === 'yes' || m.vote === 'no' || m.vote === 'abstain') c._members.add(m.name);
      }
    }
    for (const cv of coverage.values()) {
      const c = get(cv.topic_key);
      c.coverage_items += 1;
      if (cv.direct_quote) c.direct_quote_items += 1;
    }

    for (const c of perTopic.values()) {
      const { _members, ...rest } = c;
      cells.push({ ...rest, members_with_named_record: _members.size });
    }
    for (const [subject, n] of noneCount) none_subjects.push({ city, subject, items: n });
    for (const [k, p] of pat) {
      const [topic_key, member] = k.split('\u0000');
      patterns.push({ city, topic_key, member, yes: p.yes, no: p.no, project_items: projN.get(topic_key) ?? 0 });
    }

    const warnings: string[] = [];
    if (council === 'read' && items.size === 0) warnings.push('council record read but zero items');
    if (namedTotal > 0 && namedSplit === 0) warnings.push('all named votes unanimous');
    if (council === 'read' && items.size > 0 && namedTotal === 0) warnings.push('items found but no named, text-read record');
    if (coverage.size === 0) warnings.push('no coverage collected');
    city_notes.push({ city, council, warnings: warnings.filter((w) => w !== 'no coverage collected' || council === 'read') });
  }

  cells.sort((a, b) => a.city.localeCompare(b.city) || a.topic_key.localeCompare(b.topic_key));
  none_subjects.sort((a, b) => a.city.localeCompare(b.city) || b.items - a.items || a.subject.localeCompare(b.subject));
  patterns.sort((a, b) => a.city.localeCompare(b.city) || a.topic_key.localeCompare(b.topic_key) || a.member.localeCompare(b.member));
  return { cells, none_subjects, city_notes, patterns };
}

export function renderMarkdown(r: Rollup): string {
  const blocked = new Set(r.city_notes.filter((n) => n.council === 'blocked').map((n) => n.city));
  const out: string[] = [];
  out.push('## City x topic', '');
  out.push('| City | Topic | Members with a named record | Named records | of those: unanimous | split | 10%+ against | sets a policy | Tally only | Consent | Text not read | Coverage items | With a direct quote |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const c of r.cells) {
    // A blocked council record is a gap, never a zero.
    const council = blocked.has(c.city)
      ? ['blocked', 'blocked', 'blocked', 'blocked', 'blocked', 'blocked', 'blocked', 'blocked', 'blocked']
      : [c.members_with_named_record, c.named_split + c.named_unanimous + c.named_unknown, c.named_unanimous, c.named_split, c.named_ten_pct_against, c.named_policy, c.tally_only, c.consent, c.text_not_read];
    out.push(`| ${c.city} | ${c.topic_key} | ${council.join(' | ')} | ${c.coverage_items} | ${c.direct_quote_items} |`);
  }
  for (const city of blocked) {
    if (!r.cells.some((c) => c.city === city)) {
      out.push(`| ${city} | (all) | blocked | blocked | blocked | blocked | blocked | blocked | blocked | blocked | blocked | 0 | 0 |`);
    }
  }
  out.push('', '## Subjects that fit no topic', '');
  out.push('| City | Subject | Items |', '|---|---|---|');
  for (const n of r.none_subjects) out.push(`| ${n.city} | ${n.subject} | ${n.items} |`);
  out.push('', '## Patterns: votes on single-project items', '');
  out.push('| City | Topic | Member | Voted yes | Project items in the file |', '|---|---|---|---|---|');
  for (const p of r.patterns) out.push(`| ${p.city} | ${p.topic_key} | ${p.member} | ${p.yes} of ${p.yes + p.no} | ${p.project_items} |`);
  out.push('', '## City notes', '');
  out.push('| City | Council record | Warnings |', '|---|---|---|');
  for (const n of r.city_notes) out.push(`| ${n.city} | ${n.council} | ${n.warnings.join('; ') || 'none'} |`);
  return out.join('\n') + '\n';
}

function main(argv: string[]): number {
  const i = argv.indexOf('--out');
  if (i === -1 || !argv[i + 1]) {
    console.error('usage: rollup.ts --out <REPORT-table.md> <file>...');
    return 2;
  }
  const paths = argv.filter((_, n) => n !== i && n !== i + 1);
  if (paths.length === 0) {
    console.error('no inventory files given');
    return 2;
  }
  const files = paths.map((p) => InventoryFileSchema.parse(JSON.parse(readFileSync(p, 'utf8'))));
  const r = rollup(files);
  writeFileSync(argv[i + 1], renderMarkdown(r));
  console.log(`${files.length} file(s), ${r.city_notes.length} city(ies), ${r.cells.length} city x topic row(s) -> ${argv[i + 1]}`);
  for (const n of r.city_notes) for (const w of n.warnings) console.log(`WARNING ${n.city}: ${w}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
