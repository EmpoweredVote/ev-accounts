import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Finding } from '../lib/sourceStore.js';
import { buildSummary } from '../lib/stage5Summary.js';
import { readFileSync } from 'node:fs';
import { BILL_TEXT_CAP, billTextBlock, billTextWithReading, readBillSubjects, capFindings, checkerFacts, gateLabel, checkerPrompt, seatLine, main, markersOf, peopleOption, selectPeople, writerPersonBlock, writerPrompt } from './summary-inputs.js';

const TOPIC = 'gun-policy';
const RUNG_TEXT = 'Limit who may have a gun, such as by court orders that take guns from a person found dangerous';
const pid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function finding(n: number, over: Partial<Finding> = {}): Finding {
  return {
    id: `f${n}`.padEnd(64, '0'), kind: 'record', url: `https://example.gov/bill/${n}`, date: `2024-01-${String(n % 28 + 1).padStart(2, '0')}`,
    date_precision: 'day', act: 'yea', instrument_id: `PA-HB-${n}-2024`, motion: `final passage ${n}`,
    note: `Voted yea on HB ${n}, a bill about extreme risk orders.`, subjects: ['erpo'], topic_keys: [TOPIC],
    provenance: { fetched_by: 't', fetched_at: '2026-01-01T00:00:00Z', method: 'webfetch' }, ...over,
  } as Finding;
}

function code(id: string, outcome: string, ids: string[] = [], value?: number) {
  return {
    politician_id: id, topic_key: TOPIC, season: 3, season_id: 's', revision_id: 'r', outcome, ...(value ? { value } : {}),
    reasoning: `That is rung 3, '${RUNG_TEXT}'.`, tags: [], finding_ids: ids, codebook: '0.6', coded_by: 'stage5-coder', coded_at: '2026-10-31T00:00:00Z',
  };
}

function world(people: { n: number; outcome: string; findings: Finding[]; state?: string; value?: number }[]) {
  const dir = mkdtempSync(join(tmpdir(), 'summary-inputs-'));
  const stage5 = join(dir, 'stage5'); const store = join(dir, 'store');
  mkdirSync(join(stage5, 'codes'), { recursive: true }); mkdirSync(join(store, 'findings'), { recursive: true });
  const rows = ['politician_id\tfull_name\toffice_id\tlevel\tstate\tscope\tleaving\trace_ids\toffice'];
  for (const p of people) {
    const id = pid(p.n);
    rows.push(`${id}\tPerson ${p.n}\to\tstate\t${p.state ?? 'pa'}\tsitting\tunknown\t\tState Representative`);
    writeFileSync(join(stage5, 'codes', `${id}.json`), JSON.stringify(code(id, p.outcome, p.findings.slice(0, 1).map((f) => f.id), p.value)));
    writeFileSync(join(store, 'findings', `${id}.json`), JSON.stringify({ politician_id: id, findings: p.findings, searches: [] }));
  }
  writeFileSync(join(stage5, 'roster.tsv'), rows.join('\n') + '\n');
  return { stage5, store };
}

describe('selectPeople', () => {
  it('includes only seated and doesnt-fit people with ≥1 topic finding', () => {
    const { stage5, store } = world([
      { n: 1, outcome: 'seated', value: 3, findings: [finding(1)] },
      { n: 2, outcome: 'doesnt-fit', findings: [finding(2)] },
      { n: 3, outcome: 'no-stance', findings: [finding(3)] },
      { n: 4, outcome: 'seated', value: 3, findings: [finding(4, { topic_keys: ['taxes'] })] },
      { n: 5, outcome: 'seated', value: 2, findings: [finding(5)], state: 'ca' },
    ]);
    const all = selectPeople({ stage5, store, topicKey: TOPIC });
    expect(all.selected.map((p) => p.politician_id)).toEqual([pid(1), pid(2), pid(5)]);
    expect(all.skipped.map((s) => s.why).sort()).toEqual(['no finding on the topic', 'no-stance']);
    expect(selectPeople({ stage5, store, topicKey: TOPIC, state: 'ca' }).selected.map((p) => p.politician_id)).toEqual([pid(5)]);
    expect(selectPeople({ stage5, store, topicKey: TOPIC, people: [pid(2)] }).selected.map((p) => p.politician_id)).toEqual([pid(2)]);
  });
});

describe('capFindings', () => {
  it('caps findings at --max-findings, newest and records first, and lists the count left out', () => {
    const fs = [
      finding(1, { date: '2020-01-01' }), finding(2, { date: '2024-06-01' }), finding(3, { date: '2022-01-01' }),
      finding(4, { kind: 'own-words', act: undefined, instrument_id: undefined, motion: undefined, passage: 'words', date: '2025-01-01' }),
    ];
    const r = capFindings(fs, [], 3);
    expect(r.offered.map((f) => f.id[1])).toEqual(['2', '3', '1']); // records, newest first; own-words is the one left out
    expect(r.left_out).toBe(1);
    // a finding the coder cited is kept even when it is old and the cap is tight
    const kept = capFindings(fs, [fs[0].id], 1);
    expect(kept.offered[0].id).toBe(fs[0].id);
    expect(kept.left_out).toBe(3);
  });
});

describe('writer prompt', () => {
  it("contains the seven writing rules and the person's outcome, never the rung text", () => {
    const { stage5, store } = world([{ n: 1, outcome: 'seated', value: 3, findings: [finding(1)] }]);
    const [p] = selectPeople({ stage5, store, topicKey: TOPIC }).selected;
    const block = writerPersonBlock(p, capFindings(p.findings, p.code.finding_ids, 25), '1,2,3/4,5', new Map([['PA-HB-1-2024', 'Extreme risk orders']]));
    const prompt = writerPrompt([block], { topicKey: TOPIC, topicName: 'gun policy', date: '2026-11-22', sides: '1,2,3/4,5', outFile: '/abs/drafts/1.json' });
    for (let i = 1; i <= 7; i++) expect(prompt).toContain(`\n${i}. `);
    expect(prompt).toContain('Every part after the opening line carries at least one citation, and each cited finding supports that part.');
    expect(prompt).toContain('**Do not name bill numbers in the text**');
    expect(prompt).toContain('**A vote is a vote, not a law.**');
    expect(prompt).toContain('"lead": true');
    expect(prompt).toContain('Neutral tone: the words a news wire would use ("loosen", "tighten", "expand", "limit"), no adjectives of judgement.');
    expect(prompt).toContain('seat: seated, value 3');
    expect(prompt).toContain('(Extreme risk orders)');
    expect(prompt).toContain(p.findings[0].id);
    expect(prompt).not.toContain(RUNG_TEXT);
    expect(prompt).not.toMatch(/\{\{/);
  });
});

describe('checker prompt', () => {
  // Chris, 2026-12-23: a placed person's summary names the evidence that could point to another rung and says why it
  // weighed less. Rule 3 used to fail exactly that sentence. A mention with no true reason still fails.
  it('rule 3 wants evidence for another position with its reason, and still fails it without one', () => {
    const T = join(__dirname, '../../../.claude/skills/season-topic-prep/templates');
    const flat = (f: string) => readFileSync(join(T, f), 'utf8').replace(/\s+/g, ' ');
    const checker = flat('stage5-summary-checker.md'); const writer = flat('stage5-summary-writer.md');
    for (const t of [checker, writer]) expect(t).not.toContain('nothing may point to the other side');
    expect(checker).toContain('could point to another position, and says why it weighed less');
    expect(checker).toContain('With no reason, or with a reason the findings contradict or do not show, it fails');
    expect(writer).toContain('say in the same sentence why it weighed less');
    expect(seatLine({ outcome: 'seated', value: 3 }, '1,2,3/4,5')).toContain('only with the reason it weighed less');
  });

  it("contains the summary, every cited finding's full note and URL, the outcome and the sides", () => {
    const fs = [finding(1, { note: 'A long note about HB 1 that must appear whole, including its last words.' }),
      finding(2, { kind: 'own-words', act: undefined, instrument_id: undefined, motion: undefined, passage: 'I back red flag laws.', url: 'https://example.com/speech' }),
      finding(3)];
    const draft = { politician_id: pid(1), topic_key: TOPIC, sentences: [
      { text: 'She voted for HB 1.', cites: [fs[0].id] }, { text: 'She said she backs red flag laws.', cites: [fs[1].id, fs[0].id] }] };
    const built = buildSummary(draft, fs);
    const prompt = checkerPrompt({ politician_id: pid(1), topic_key: TOPIC, text: built.text, sha256: built.sha256, sources: built.sources, cites: draft.sentences.map((s) => s.cites) },
      fs, { outcome: 'seated', value: 3 }, '1,2,3/4,5', { family: 'gpt' });
    expect(prompt).toContain(built.text);
    expect(prompt).toContain('A long note about HB 1 that must appear whole, including its last words.');
    expect(prompt).toContain('https://example.gov/bill/1');
    expect(prompt).toContain('https://example.com/speech');
    expect(prompt).toContain('I back red flag laws.');
    expect(prompt).toContain('seated, value 3; the person\'s side is 1,2,3');
    expect(prompt).toContain('`sides`: 1,2,3/4,5');
    expect(prompt).toContain(built.sha256);
    expect(prompt).toContain('"family": "gpt"');
    expect(prompt).toContain('1. She said she backs red flag laws [2, 1].'); // sentence index 1 is shown
    expect(prompt).not.toContain(fs[2].id); // an uncited finding is not shown
    expect(prompt).not.toMatch(/\{\{/);
  });

  it("shows the checker each cited instrument's title, as the writer saw it", () => {
    const f = finding(1);
    const draft = { politician_id: pid(1), topic_key: TOPIC, sentences: [{ text: 'She voted for a bill on suppressors.', cites: [f.id] }] };
    const b = buildSummary(draft, [f]);
    const titles = new Map([['PA-HB-1-2024', 'HB1: Removing the prohibition on firearm suppressors']]);
    const summary = { politician_id: pid(1), topic_key: TOPIC, text: b.text, sha256: b.sha256, sources: b.sources, cites: [[f.id]] };
    expect(checkerPrompt(summary, [f], { outcome: 'seated', value: 4 }, null, { titles }))
      .toContain('instrument: PA-HB-1-2024 (HB1: Removing the prohibition on firearm suppressors)');
    // Same words as the writer's line, so neither side sees a bill the other cannot.
    expect(writerPersonBlock({ politician_id: pid(1), name: 'P', office: '', level: '', state: 'pa', code: code(pid(1), 'seated', [f.id], 4), findings: [f] } as never,
      capFindings([f], [f.id], 25), null, titles)).toContain('instrument: PA-HB-1-2024 (HB1: Removing the prohibition on firearm suppressors)');
  });

  it("shows writer and checker each cited bill's text once, capped, so a bill is described by what it does", () => {
    const f = finding(1);
    const long = `Prohibits the manufacture of undetectable firearms. ${'x'.repeat(BILL_TEXT_CAP + 500)}`;
    const texts = new Map([['PA-HB-1-2024', long]]);
    const draft = { politician_id: pid(1), topic_key: TOPIC, sentences: [{ text: 'She voted for a ban on undetectable guns.', cites: [f.id] }] };
    const b = buildSummary(draft, [f]);
    const summary = { politician_id: pid(1), topic_key: TOPIC, text: b.text, sha256: b.sha256, sources: b.sources, cites: [[f.id]] };
    const checker = checkerPrompt(summary, [f], { outcome: 'seated', value: 4 }, null, { texts });
    const writer = writerPersonBlock({ politician_id: pid(1), name: 'P', office: '', level: '', state: 'pa', code: code(pid(1), 'seated', [f.id], 4), findings: [f] } as never,
      capFindings([f], [f.id], 25), null, new Map(), texts);
    expect(writer).toContain('- PA-HB-1-2024: Prohibits the manufacture of undetectable firearms.');
    expect(checker).toContain('bill text of PA-HB-1-2024: Prohibits the manufacture of undetectable firearms.');
    for (const out of [checker, writer]) {
      expect(out).toContain(`[cut at ${BILL_TEXT_CAP} of ${long.length} characters]`);
      expect(out).not.toContain('x'.repeat(BILL_TEXT_CAP));
    }
    expect(billTextBlock(['A', 'A'], new Map([['A', 'Does a thing.']])).match(/- A:/g)).toHaveLength(1);
    expect(billTextBlock(['A'], new Map([['A', '  ']]))).toBe('');
  });

  it('gives the writer the recorded reason for a blank, and the checker rule 12 for its closing line', () => {
    expect(seatLine({ outcome: 'doesnt-fit', open_note: 'All No votes.', blank_class: 'nay-only', tags: ['direction-only'] }, null))
      .toContain('why it fits none (for the last sentence) [nay-only, direction-only]: All No votes.');
    const f = finding(1);
    const text = `He voted for a bill [1]. That vote shows a direction only.`;
    const p = checkerPrompt({ politician_id: pid(1), topic_key: TOPIC, text, sha256: 'x', sources: [f.url], cites: [[f.id], [f.id]],
      sentences: ['He voted for a bill [1].', 'That vote shows a direction only.'], why_index: 1 }, [f], { outcome: 'doesnt-fit' }, null);
    expect(p).toContain('closing "why" line, no marker: judge it by rule 12');
    expect(p).toContain('12. The closing "why" line');
  });

  it('tells the writer when a vote is gated, and why it shows no position', () => {
    const f = finding(1, { gate_by_topic: { [TOPIC]: 'multi-subject' } } as never);
    const block = writerPersonBlock({ politician_id: pid(1), name: 'P', office: '', level: '', state: 'pa', code: code(pid(1), 'seated', [f.id], 4), findings: [f] } as never,
      capFindings([f], [f.id], 25), null, new Map());
    expect(block).toContain('gated: multi-subject (the bill covers several subjects, so this vote shows no position on the topic)');
    expect(gateLabel({ gate_by_topic: { [TOPIC]: 'none' } })).toBe('');
    expect(gateLabel({})).toBe('');
  });

  it('shows the lead line and the number of each cited finding', () => {
    const fs = [finding(1), finding(2)];
    const draft = { politician_id: pid(1), topic_key: TOPIC, sentences: [
      { text: 'She has voted for limits on guns.', lead: true },
      { parts: [{ text: 'She voted for a red flag bill', cites: [fs[0].id] }, { text: 'and a storage bill.', cites: [fs[1].id] }] }] };
    const b = buildSummary(draft, fs);
    const prompt = checkerPrompt({ politician_id: pid(1), topic_key: TOPIC, text: b.text, sha256: b.sha256, sources: b.sources, cites: b.cites, sentences: b.sentences },
      fs, { outcome: 'seated', value: 2 }, '1,2,3/4,5');
    expect(prompt).toContain('0. She has voted for limits on guns.\n   opening line, no marker: judge it against every finding the summary cites');
    expect(prompt).toContain('1. She voted for a red flag bill [1] and a storage bill [2].\n   cites findings: [1] ' + fs[0].id + ', [2] ' + fs[1].id);
  });

  it('prints each finding and its bill text under the sentence that cites it, the bill text once per sentence', () => {
    const vote = finding(1); const sponsor = finding(2, { act: 'sponsor', motion: 'co sponsor', instrument_id: 'PA-HB-1-2024', url: vote.url });
    const other = finding(3);
    const texts = new Map([['PA-HB-1-2024', 'Bars the sale of a thing.'], ['PA-HB-3-2024', 'Requires a lock.']]);
    const draft = { politician_id: pid(1), topic_key: TOPIC, sentences: [
      { text: 'She has voted for limits on guns.', lead: true },
      { text: 'She co-sponsored and voted for a bill to bar the sale of a thing.', cites: [vote.id, sponsor.id] },
      { text: 'She voted for a bill to require a lock.', cites: [other.id] }] };
    const b = buildSummary(draft, [vote, sponsor, other]);
    const prompt = checkerPrompt({ politician_id: pid(1), topic_key: TOPIC, text: b.text, sha256: b.sha256, sources: b.sources, cites: b.cites, sentences: b.sentences },
      [vote, sponsor, other], { outcome: 'seated', value: 2 }, '1,2,3/4,5', { texts });
    const s1 = prompt.slice(prompt.indexOf('### Sentence 1'), prompt.indexOf('### Sentence 2'));
    const s2 = prompt.slice(prompt.indexOf('### Sentence 2'), prompt.indexOf('## What to check'));
    expect(s1).toContain(`[1] finding ${vote.id}`); expect(s1).toContain(`[1] finding ${sponsor.id}`);
    expect(s1.match(/bill text of PA-HB-1-2024: Bars the sale of a thing\./g)).toHaveLength(1);
    expect(s1).toContain('bill text of PA-HB-1-2024: printed above');
    expect(s1).not.toContain(other.id);
    expect(s2).toContain(`[2] finding ${other.id}`); expect(s2).toContain('bill text of PA-HB-3-2024: Requires a lock.');
    expect(prompt).toContain('### Sentence 0\n\n> She has voted for limits on guns.\n\nThe opening line: judge it against every finding under the other sentences.');
    expect(prompt).not.toMatch(/\{\{/);
  });

  it('states, per marker, what a script can read: vote or sponsorship, and whether every finding is gated', () => {
    const gate = (g: string) => ({ gate_by_topic: { [TOPIC]: g } }) as never;
    const gatedVote = finding(1, gate('multi-subject'));
    const sponsorOfSame = finding(2, { act: 'sponsor', motion: 'co sponsor', instrument_id: 'PA-HB-1-2024', url: gatedVote.url });
    const loneGated = finding(3, gate('near-unanimous'));
    const plainVote = finding(4, gate('none'));
    const words = finding(5, { kind: 'own-words', act: undefined, instrument_id: undefined, motion: undefined, passage: 'I back it.', url: 'https://example.com/s' });
    const num = (id: string) => ({ [gatedVote.id]: 1, [sponsorOfSame.id]: 1, [loneGated.id]: 2, [plainVote.id]: 3, [words.id]: 4 })[id]!;
    const ms = markersOf([gatedVote, sponsorOfSame, loneGated, plainVote, words], num);
    expect(ms.map((m) => m.line)).toEqual([
      '[1] PA-HB-1-2024: vote (yea), GATED: multi-subject; sponsorship (co sponsor). A non-gated finding on the same bill is also cited.',
      '[2] PA-HB-3-2024: vote (yea), GATED: near-unanimous. No sponsorship finding. Every finding cited for this marker is gated.',
      '[3] PA-HB-4-2024: vote (yea). No sponsorship finding.',
      '[4] statement: own words (a statement, not a vote or sponsorship).',
    ]);
    expect(ms.map((m) => m.gatedOnly)).toEqual([false, true, false, false]);
    // The opening line is told which markers the lean may not rest on, and only when there is one.
    expect(checkerFacts([[], ms])).toContain('Opening line: the lean may not rest on these markers, whose every finding is gated: [2]. Markers that may count: [1], [3], [4].');
    expect(checkerFacts([[], ms.filter((m) => !m.gatedOnly)])).not.toContain('Opening line:');
    expect(markersOf([finding(6, { act: 'sponsor', motion: 'prime sponsor' })], () => 1)[0].line).toBe('[1] PA-HB-6-2024: sponsorship (prime sponsor). No vote finding.');
    expect(markersOf([finding(7, { against_bill: true } as never)], () => 1)[0].line).toContain('vote (yea, against_bill: a vote AGAINST the bill)');
  });

  it('does not gate an act from an earlier office, except on a judicial topic (codebook 0.7, V5)', () => {
    const at = (topic: string) => markersOf([finding(8, { gate_by_topic: { [topic]: 'pre-seating' } } as never)], () => 1)[0];
    expect(at(TOPIC).line).not.toContain('GATED');
    expect(at(TOPIC).gatedOnly).toBe(false);
    expect(at('judicial-interpretation').line).toContain('GATED: pre-seating');
  });

  it("puts the bill reading's subject lines before the stored excerpt, and drops a line that names a rung", () => {
    const dir = mkdtempSync(join(tmpdir(), 'subjects-'));
    writeFileSync(join(dir, 'subjects.json'), JSON.stringify({ 'XX-HB-1-2024': ['ends the permit to carry', 'rung 5 repeal'], 'XX-HB-2-2024': ['on the ladder'], 'XX-HB-3-2024': 'not a list' }));
    const subjects = readBillSubjects(dir);
    expect(subjects.get('XX-HB-1-2024')).toEqual(['ends the permit to carry']);
    expect(subjects.has('XX-HB-2-2024')).toBe(false); expect(subjects.has('XX-HB-3-2024')).toBe(false);
    expect(readBillSubjects(join(dir, 'missing')).size).toBe(0);
    expect(billTextWithReading('Section 9: four sections are repealed.', subjects.get('XX-HB-1-2024')))
      .toBe('Our reading of the full bill: ends the permit to carry. Stored excerpt of the bill: Section 9: four sections are repealed.');
    expect(billTextWithReading('Only the excerpt.', undefined)).toBe('Only the excerpt.');
    expect(billTextWithReading('', ['bars a thing'])).toBe('Our reading of the full bill: bars a thing.');
  });

  it('refuses cites that do not match the sentences', () => {
    const f = finding(1);
    const b = buildSummary({ politician_id: pid(1), topic_key: TOPIC, sentences: [{ text: 'One.', cites: [f.id] }, { text: 'Two.', cites: [f.id] }] }, [f]);
    expect(() => checkerPrompt({ politician_id: pid(1), topic_key: TOPIC, text: b.text, sha256: b.sha256, sources: b.sources, cites: [[f.id]] }, [f], { outcome: 'doesnt-fit' }, null)).toThrow(/sentences/);
  });
});

describe('coder-written summaries, switched on in coder-config.json', () => {
  it('uses the saved summary as the draft and gives the writer only the people without one', () => {
    const a = finding(1); const b = finding(2);
    const { stage5, store } = world([{ n: 1, outcome: 'seated', value: 3, findings: [a] }, { n: 2, outcome: 'seated', value: 3, findings: [b] },
      { n: 3, outcome: 'doesnt-fit', findings: [finding(3)] }]);
    const profile = join(stage5, 'topic-profile.json');
    writeFileSync(profile, JSON.stringify({ topic_key: TOPIC, topic_name: 'gun policy', stage5, sides: '1,2,3/4,5' }));
    const sentences = [{ text: 'She voted for a red flag bill.', cites: [a.id] }];
    mkdirSync(join(stage5, 'coded-summaries'));
    writeFileSync(join(stage5, 'coded-summaries', `${pid(1)}.json`), JSON.stringify({ politician_id: pid(1), topic_key: TOPIC, outcome: 'seated', value: 3, batch: 'pa-01', sentences }));
    // Person 2's summary was written for another seat: stale, so the writer writes it.
    writeFileSync(join(stage5, 'coded-summaries', `${pid(2)}.json`), JSON.stringify({ politician_id: pid(2), topic_key: TOPIC, outcome: 'seated', value: 4, batch: 'pa-01', sentences }));

    // Off: no coder-config.json, so everyone goes to the writer and no coder draft is written.
    main(['--profile', profile, '--batch', 'off', '--store', store]);
    expect(existsSync(join(stage5, 'summaries', 'off', 'drafts', 'coder.json'))).toBe(false);
    expect(readFileSync(join(stage5, 'summaries', 'off', 'writer', '1.md'), 'utf8')).toContain(pid(1));

    writeFileSync(join(stage5, 'coder-config.json'), JSON.stringify({ coder_summaries: true }));
    main(['--profile', profile, '--batch', 'on', '--store', store]);
    const drafts = JSON.parse(readFileSync(join(stage5, 'summaries', 'on', 'drafts', 'coder.json'), 'utf8'));
    expect(drafts).toEqual([{ politician_id: pid(1), topic_key: TOPIC, sentences }]);
    const writer = readFileSync(join(stage5, 'summaries', 'on', 'writer', '1.md'), 'utf8');
    expect(writer).not.toContain(`politician_id ${pid(1)}`); expect(writer).toContain(pid(2)); expect(writer).toContain(pid(3));
    const people = JSON.parse(readFileSync(join(stage5, 'summaries', 'on', 'people.json'), 'utf8')) as { politician_id: string; draft_file: string }[];
    expect(people).toHaveLength(3);
    expect(people.find((p) => p.politician_id === pid(1))?.draft_file).toBe('drafts/coder.json');
  });
});

describe('CLI', () => {
  it('writes writer prompts of --per-file people and people.json, and nothing for the checker', () => {
    const { stage5, store } = world([1, 2, 3].map((n) => ({ n, outcome: 'seated', value: 3, findings: [finding(n), finding(n + 10)] })));
    const profile = join(stage5, 'topic-profile.json');
    writeFileSync(profile, JSON.stringify({ topic_key: TOPIC, topic_name: 'gun policy', stage5, sides: '1,2,3/4,5' }));
    main(['--profile', profile, '--batch', 'pa-01', '--state', 'pa', '--per-file', '2', '--max-findings', '1', '--store', store]);
    const out = join(stage5, 'summaries', 'pa-01');
    expect(readFileSync(join(out, 'writer', '1.md'), 'utf8')).toContain(`politician_id ${pid(2)}`);
    expect(readFileSync(join(out, 'writer', '2.md'), 'utf8')).toContain(`politician_id ${pid(3)}`);
    const people = JSON.parse(readFileSync(join(out, 'people.json'), 'utf8'));
    expect(people).toHaveLength(3);
    expect(people[0]).toMatchObject({ outcome: 'seated', value: 3, left_out: 1, writer_file: 'writer/1.md' });
    expect(people[0].finding_ids).toHaveLength(1);
  });
});

describe('peopleOption', () => {
  it('no --people means everyone; a list means those ids', () => {
    expect(peopleOption(undefined)).toBeUndefined();
    expect(peopleOption('a, b')).toEqual(['a', 'b']);
  });
  it('an empty --people is refused: read as everyone, it wrote 476 prompts and cost 2.2 million tokens (2026-12-23)', () => {
    for (const v of ['', ' ', ',', 'true']) expect(() => peopleOption(v)).toThrow(/--people is empty/);
  });
});
