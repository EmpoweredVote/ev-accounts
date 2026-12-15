/**
 * season:ready's approval page (spec 2026-12-12 §9.1): `<out>/SEASON.md` (one page) and `<out>/topics/<key>.md`.
 * Local only: the topic pages name people, and every name comes from a file under the research root (topics.ts
 * names()); a seat with no name there is shown by its id. The page never proposes taking a not-ready topic out of the
 * season (§9.0 Q2): it lists why the topic is not ready, nothing more.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Item } from '../rulings/waiting.js';
import { draw, ensureSeed, METHOD } from './sample.js';
import type { SeasonState, TopicState } from './topics.js';

/** The draft-read checks (CLAUDE.md "Voters must not see draft rows"): both open the database or the source tree, so
 * this tool only names them. Run from the repo root. */
export const DRAFT_READ_CHECKS = [
  'npm test --prefix backend -- src/lib/draftSeasonWrites.test.ts',
  'npm run check:answer-seasons --prefix backend',
];

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + ' …' : s).replace(/\s+/g, ' ').trim();
const who = (name: string | null, id: string) => (name ? `${name} (${id})` : id);
const counts = (r: Record<string, number>) => Object.entries(r).sort().map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
const itemLine = (i: Item) => `- ${i.id} · ${i.blocks === 'none' ? 'stays blank this season' : `blocks ${i.blocks}`} · ${i.kind} · answer: ${i.answer_with}`;

function topicLine(t: TopicState): string {
  return t.ready ? `- **${t.key}: ready** (pin ${t.pin})` : `- **${t.key}: not ready**\n${t.reasons.map((r) => `  - ${r}`).join('\n')}`;
}

export function renderSeasonPage(s: SeasonState): string {
  const by = (k: string) => s.topics.filter((t) => t.decision?.decision === k);
  const other = s.topics.filter((t) => !t.decision || !['keep', 'change', 'add'].includes(t.decision.decision));
  const L: string[] = [
    `# Season ${s.season.number}: ready to open?`, '',
    s.ready ? '**Ready.** Every topic in the draft season is ready, and the season-wide checks hold.'
      : '**Not ready.** The reasons are listed under each topic and under "Season-wide" below.', '',
    `Season id ${s.season.id}. Opening is Chris's press of **Open season** in the admin; no tool calls the open route.`, '',
    `Kept ${by('keep').length} · changed ${by('change').length} · added ${by('add').length} · retired ${s.retired.length + by('retire').length}`, '',
    '## Topics', '',
    '### Kept (Stage 5 for new people only; the pin carries)', '', ...(by('keep').map(topicLine).length ? by('keep').map(topicLine) : ['- none']), '',
    '### Changed (Stages 1–4, then a full Stage 5)', '', ...(by('change').map(topicLine).length ? by('change').map(topicLine) : ['- none']), '',
    '### Added', '', ...(by('add').map(topicLine).length ? by('add').map(topicLine) : ['- none']), '',
  ];
  if (other.length) L.push('### No answered decision', '', ...other.map(topicLine), '');
  L.push('### Retired', '', ...(s.retired.length ? s.retired.map((r) => `- ${r.key} (by ${r.decision.by}, ${r.decision.at}): not in the draft season`) : ['- none']), '');
  if (s.outside.length) {
    L.push('### Not in the draft season', '', ...s.outside.map((o) => `- ${o.key}: a ${o.decision.decision} decision, and no pin in the draft season · removed by: not recorded`), '');
  }
  L.push('## Season-wide', '');
  L.push(...(s.reasons.length ? s.reasons.map((r) => `- ${r}`) : ['- the list reads; the scorecard has a row for every topic in the season']));
  L.push('');
  L.push('## Checks you confirm by eye', '',
    'season:ready does **not** run these and does **not** gate on them. Run each on master before you press Open season:', '',
    ...DRAFT_READ_CHECKS.map((c) => `- \`${c}\``), '');
  const sc = s.scorecard;
  L.push('## Scorecard', '', sc
    ? `**Chris's items this season: ${sc.chrisItems}** (questions ${sc.questions} + proposals ${sc.proposals}, each proposal once) · runs ${sc.rows} · waits of 5 min or more ${sc.waits} · cost ${sc.weightedUnits.toFixed(1)} weighted units · ${sc.hours.toFixed(1)} hours`
    : 'No scorecard file.', '');
  if (sc) L.push(...Object.entries(sc.byTopic).sort().map(([k, n]) => `- ${k}: ${n} run(s)`), '');
  const bills = s.topics.flatMap((t) => t.facts.readerBills.map((b) => ({ t: t.key, b })));
  L.push('## Bills the readers decided', '', ...(bills.length
    ? bills.map(({ t, b }) => `- ${t} · ${b.bill} · ${b.answered} (see topics/${fileKey(t)}.md for both quotes)`)
    : ['- none']), '');
  const open = [...new Map(s.items.map((i) => [i.id, i])).values()];
  L.push(`## The list: ${open.length} open, ${open.filter((i) => i.blocks !== 'none').length} blocking`, '', ...(open.length ? open.map(itemLine) : ['- nothing waits']), '');
  return L.join('\n');
}

export function renderTopicPage(t: TopicState, sample: { seed: string; seats: string[]; summaries: string[] }): string {
  const f = t.facts;
  const d = t.decision;
  const seats = new Map(f.seats.map((x) => [x.id, x]));
  const sums = new Map(f.summaries.map((x) => [x.id, x]));
  const L: string[] = [
    `# ${t.key}: ${t.ready ? 'ready' : 'not ready'}`, '',
    ...(t.ready ? [] : ['Why not:', '', ...t.reasons.map((r) => `- ${r}`), '']),
    `- Decision: ${d ? `${d.decision}, by ${d.by}, ${d.at}: "${d.words}"` : 'none answered'}${f.auditLine ? ` · audit: ${f.auditLine}` : ''}`,
    `- Pin in the draft season: ${t.pin ?? 'none'}`,
    `- Seat rate before (Season 2, Stage 0a): ${f.seatRateBefore ?? 'not on file'} · now (stage5/report.md): ${f.seatRateNow ?? 'not on file'}`,
    `- Draft-season outcomes: ${counts(f.outcomes)} · held (people in open items) ${f.held} · on the roster ${f.roster ?? 'no roster'}`,
    `- Review rows in the draft season: ${counts(f.review)}`,
    `- Early check: ${f.earlyCheck} · full report: ${f.fullReport ? 'stage5/report.md' : 'not written'} · doesn't-fit share: ${f.doesntFitShare ?? 'not on file'}`,
    `- Full report's recommendation: ${f.recommendation ?? 'none in stage5/report.md'}`,
    `- Blind check for own-words seats: ${f.blindCheck}`,
    `- Audit (audit-chair-evidence.mjs): ${f.audit}`, '',
    '## Stage 5 queue', '', ...(f.noNewPeople ? [`- no new people (queue empty): ${f.noNewPeopleWhy}`] : f.units.length ? f.units.map((u) => `- ${u.unit}: ${u.status}`) : ['- no queue']), '',
    '## Bills the readers decided', '',
    ...(f.readerBills.length ? f.readerBills.flatMap((b) => [
      `- ${b.bill} (${b.table}): ${b.answered}; rung ${b.rung ?? 'none'}`,
      `  - reader 1: "${clip(b.quotes[0], 400)}"`, `  - reader 2: "${clip(b.quotes[1], 400)}"`,
    ]) : ['- none']), '',
    'Overturn one with `bill_table.py settle <table> <id> --answer "<his words>" --by "<Chris Andrews|Chris Cantrell>"`.', '',
    '## Sample', '',
    `Seed \`${sample.seed}\` (\`${fileKey(t.key)}.sample-seed.txt\`). Method: ${METHOD}.`, '',
    `### ${sample.seats.length} of ${f.seats.length} seats`, '',
    ...(sample.seats.length ? sample.seats.map((id) => {
      const s = seats.get(id)!;
      return `- ${who(s.name, s.id)} · rung ${s.rung}\n  - "${clip(s.quote, 600)}"\n  - sources: ${s.sources.length ? s.sources.join(' · ') : 'none found in a write batch'}`;
    }) : ['- no seat in the draft season']), '',
    `### ${sample.summaries.length} of ${f.summaries.length} checked summaries`, '',
    ...(sample.summaries.length ? sample.summaries.map((id) => {
      const s = sums.get(id)!;
      return `- ${who(s.name, s.pid)} (${s.batch})\n  - ${clip(s.text, 1200)}`;
    }) : ['- no summary with two passing checks']), '',
    '## Open list items', '', ...(f.openItems.length ? f.openItems.map(itemLine) : ['- none']), '',
  ];
  return L.join('\n');
}

/** Writes the pages; each topic's seed is written (or kept) BEFORE its draw. */
/** A topic key as a file name: a key such as `medicare/aid` must not become a folder. */
export const fileKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

export function writePages(s: SeasonState, out: string): { season: string; topics: string[] } {
  mkdirSync(join(out, 'topics'), { recursive: true });
  const topics = s.topics.map((t) => {
    const seed = ensureSeed(join(out, 'topics', `${fileKey(t.key)}.sample-seed.txt`));
    const sample = { seed, seats: draw(seed, t.facts.seats.map((x) => x.id)), summaries: draw(seed, t.facts.summaries.map((x) => x.id)) };
    const p = join(out, 'topics', `${fileKey(t.key)}.md`);
    writeFileSync(p, renderTopicPage(t, sample));
    return p;
  });
  const season = join(out, 'SEASON.md');
  writeFileSync(season, renderSeasonPage(s));
  return { season, topics };
}
