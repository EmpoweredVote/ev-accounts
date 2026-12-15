/**
 * Fixtures for the season:ready tests: a research root in a temp folder, never the real
 * ~/Documents/GitHub/.planning/research. Each helper writes the file the way the tool that owns it writes it.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Item } from '../rulings/waiting.js';

export const SEASON = { id: '11111111-1111-4111-8111-111111111111', number: 3 };
export const REV = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`;
export const TOPIC_ID = (n: number) => `bbbbbbbb-bbbb-4bbb-8bbb-${String(n).padStart(12, '0')}`;
export const PID = (n: number) => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`;

export function tempRoot(prefix = 'season-ready-') {
  const base = mkdtempSync(join(tmpdir(), prefix));
  const research = join(base, 'research');
  const repoRoot = join(base, 'repo-rulings');
  mkdirSync(research, { recursive: true });
  mkdirSync(repoRoot, { recursive: true });
  return { base, research, out: join(base, 'out'), repoRoot };
}

export function put(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

export const json = (path: string, v: unknown) => put(path, JSON.stringify(v, null, 2));

export function decision(research: string, key: string, d: string, over: Record<string, unknown> = {}) {
  json(join(research, `s3-prep-${key}`, `season-${SEASON.number}-decision.json`), {
    decision: d, by: 'Chris Andrews', at: '2026-12-12T10:00:00Z', words: 'yes', audit: { revision_id: REV(1) }, ...over,
  });
}

/** A Stage 4 apply record (the "APPLIED …" header line the recipe writes) naming a new revision id. */
export function applied(research: string, key: string, rev: string, date = '2026-12-01', folder = 'stage4') {
  put(join(research, `s3-prep-${key}`, folder, `CA_0999_${key}_revision.sql`),
    `-- CA_0999\n-- APPLIED: ${date} on production, on yes #2 from Chris Andrews. New revision ${rev} (v3, approved)\nSELECT 1;\n`);
}

export function queue(research: string, key: string, units: string[]) {
  const rows = units.map((xx, i) => `| ${i + 1} | State ${xx} | ${xx} | profile | 30 sitting |`);
  put(join(research, `s3-prep-${key}`, 'stage5', 'STATE-QUEUE.md'),
    ['# State queue', '', '| Order | State | xx | Reader | People |', '|---|---|---|---|---|', ...rows, ''].join('\n'));
}

/** A written and approved batch of this season: write, read-back, approve, audit and publish report all clean. */
export function batch(research: string, key: string, name: string, o: { approved?: boolean; season?: string; audit?: string; publish?: unknown[]; names?: Record<string, string> } = {}) {
  const b = join(research, `s3-prep-${key}`, 'stage5', 'write', name);
  json(join(b, 'season.json'), { id: o.season ?? SEASON.id, number: SEASON.number, name: 'Season 3', status: 'draft' });
  put(join(b, 'stage5-write-apply.txt'), 'outcomes: 3 (seated 2, doesnt-fit 1, no-stance 0)\n');
  if (o.approved !== false) put(join(b, 'approve.txt'), 'DONE\n');
  put(join(b, 'audit-output.txt'), o.audit ?? 'OK: all 2 seated rows cite evidence for their chair\n');
  json(join(b, 'publish-report.json'), o.publish ?? [{ full_name: 'x', value: 3, verified_sources: ['https://example.org/a'] }]);
  if (o.names) json(join(b, 'politicians.json'), Object.entries(o.names).map(([politician_id, full_name]) => ({ politician_id, full_name })));
  return b;
}

/** A Stage 5 report (topic-stage5-report.ts): doesn't fit is `df` of `of` people with on-topic evidence. */
export function report(research: string, key: string, df = 23, of = 164, file = 'report.md') {
  put(join(research, `s3-prep-${key}`, 'stage5', file),
    `# Stage 5 report — ${key}\n\n**Continue.** Doesn't fit is ${df} of ${of} people with on-topic evidence (${((100 * df) / of).toFixed(1)}%); no theme is over 1 in 10.\n\n` +
    'Seated 141, doesn\'t fit 28, no stance found 1, not yet researched 0.\nSeat rate: 82.9% of everyone researched; 83.4% of everyone with any on-topic evidence.\n');
}

export function earlyCheck(research: string, key: string, xx: string, verdict: 'Continue' | 'STOP') {
  put(join(research, `s3-prep-${key}`, 'stage5', `early-check-${xx}1.md`),
    `# Stage 5 early check — ${key} (state:${xx})\n\n**${verdict === 'Continue' ? 'Continue.' : 'STOP: over the bar.'}** Doesn't fit is 1 of 20.\n`);
}

export function code(research: string, key: string, pid: string, o: { outcome?: string; value?: string; season?: string; reasoning?: string } = {}) {
  json(join(research, `s3-prep-${key}`, 'stage5', 'codes', `${pid}.json`), {
    politician_id: pid, topic_key: key, season: '3', season_id: o.season ?? SEASON.id, revision_id: REV(1),
    outcome: o.outcome ?? 'seated', value: o.value ?? '3', reasoning: o.reasoning ?? `Yea on HB 1 for ${pid}: 'the words'`,
    tags: '[]', finding_ids: '[]', evidence_basis: 'record', codebook: '0.6', coded_by: 'stage5-coder', coded_at: '2026-12-01T00:00:00Z',
  });
}

export function item(id: string, over: Partial<Item> = {}): Item {
  const [kind, topic] = id.split('.');
  return {
    id, kind, topic, unit: null, blocks: 'none', what: `what ${id}`, answer_with: `answer ${id}`, people: [], bills: [],
    at: '2026-12-10T12:00:00Z', age_days: 2, source: 'test', ...over,
  };
}

export const snapTopic = (key: string, n: number, rev = REV(1), outcomes: Record<string, number> = { seated: 2, 'doesnt-fit': 1 }, review: Record<string, number> = { resolved: 3 }) =>
  ({ topic_id: TOPIC_ID(n), key, revision_id: rev, outcomes, review });
