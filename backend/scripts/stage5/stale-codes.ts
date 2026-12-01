/**
 * stale-codes.ts — list Stage 5 codes whose person has gained on-topic findings since the code was made, so they can
 * be re-coded before a summary or a seat is written from them (`unseenFindings` in lib/stage5Ingest.ts).
 *
 *   npx tsx scripts/stage5/stale-codes.ts --profile <stage5>/topic-profile.json [--store <source-store dir>] [--records-only]
 *
 * A code made from 2026-12-01 carries `seen_finding_ids`; any on-topic finding not on it counts. An older code has no
 * list, so a finding counts only if its `provenance.fetched_at` is after `coded_at` (a finding saved later with an
 * older fetch time is missed; the report says which check each person got). `--records-only` lists only votes and
 * sponsorships. Writes `<stage5>/stale-codes.md` (per person: the code, then each unseen finding) and prints counts.
 * Reads only; never changes a code. Exit 0.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Stage5CodeSchema } from '../lib/stage5Code.js';
import { unseenFindings } from '../lib/stage5Ingest.js';
import type { Finding } from '../lib/sourceStore.js';
import { STORE, parseArgs, readPersonFindings } from './coder-io.js';

export interface StaleRow { politician_id: string; name: string; outcome: string; value?: number; coded_at: string; method: 'seen-list' | 'fetched-after'; findings: Finding[] }

export function findStale(o: { stage5: string; topicKey: string; store: string; recordsOnly?: boolean }): { rows: StaleRow[]; scanned: number; byMethod: Record<string, number> } {
  const names = new Map<string, string>();
  const roster = join(o.stage5, 'roster.tsv');
  if (existsSync(roster)) for (const l of readFileSync(roster, 'utf8').split('\n')) { const c = l.split('\t'); if (c[0] && c[1]) names.set(c[0], c[1]); }
  const dir = join(o.stage5, 'codes');
  const rows: StaleRow[] = [];
  const byMethod: Record<string, number> = { 'seen-list': 0, 'fetched-after': 0 };
  let scanned = 0;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const parsed = Stage5CodeSchema.safeParse(JSON.parse(readFileSync(join(dir, f), 'utf8')));
    if (!parsed.success || parsed.data.topic_key !== o.topicKey) continue;
    const code = parsed.data;
    const pf = readPersonFindings(o.store, code.politician_id);
    if (!pf) continue;
    scanned += 1;
    const u = unseenFindings(code, pf, o.topicKey);
    byMethod[u.method] += 1;
    const found = o.recordsOnly ? u.findings.filter((x) => x.kind === 'record') : u.findings;
    if (found.length) {
      rows.push({ politician_id: code.politician_id, name: names.get(code.politician_id) ?? code.politician_id, outcome: code.outcome,
        ...(code.value !== undefined ? { value: code.value } : {}), coded_at: code.coded_at, method: u.method, findings: found });
    }
  }
  return { rows, scanned, byMethod };
}

export function staleReport(r: ReturnType<typeof findStale>, topicKey: string): string {
  const line = (f: Finding) => `- ${f.kind}${f.act ? ` ${f.act}` : ''}${f.instrument_id ? ` ${f.instrument_id}` : ''}, ${f.date}, fetched ${f.provenance.fetched_at}: ${f.note}`;
  return [`# Codes with findings the coder did not see: ${topicKey}`, '',
    `${r.rows.length} of ${r.scanned} codes. Checked by seen list: ${r.byMethod['seen-list']}; by fetch date only (older codes, weaker): ${r.byMethod['fetched-after']}.`, '',
    ...r.rows.flatMap((x) => [`## ${x.name} (${x.politician_id})`, '',
      `Code: ${x.outcome}${x.value !== undefined ? ` ${x.value}` : ''}, coded ${x.coded_at}; check: ${x.method}.`, '', ...x.findings.map(line), ''])].join('\n');
}

function main(argv: string[]): void {
  const { flags } = parseArgs(argv);
  const profilePath = flags.get('profile')?.[0];
  if (!profilePath) { console.error('usage: stale-codes.ts --profile <topic-profile.json> [--store <dir>] [--records-only]'); process.exit(2); }
  const profile = JSON.parse(readFileSync(profilePath, 'utf8')) as { topic_key: string; stage5: string };
  const r = findStale({ stage5: profile.stage5, topicKey: profile.topic_key, store: flags.get('store')?.[0] ?? STORE, recordsOnly: flags.has('records-only') });
  writeFileSync(join(profile.stage5, 'stale-codes.md'), staleReport(r, profile.topic_key));
  console.log(`${r.rows.length} of ${r.scanned} codes have findings the coder did not see (seen list ${r.byMethod['seen-list']}, fetch date ${r.byMethod['fetched-after']}). See stale-codes.md.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
