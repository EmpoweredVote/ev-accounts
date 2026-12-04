#!/usr/bin/env node
/**
 * indy-person-rows.mjs — build one politician's full 60-row payload for
 * stance-csv-upsert.mjs, from a hand-written "seated" map plus truthful,
 * person-specific blank reasons for everything else.
 *
 * WHY A GENERATOR, AND WHAT IT MUST NEVER DO
 * ------------------------------------------
 * Every topic in the person's level block needs a row: a topic the office holds
 * no lever on is a blank row WITH THE REASON (spec §4.9), not a skipped topic.
 * For Indianapolis that means 60 rows per person, of which — measured over the
 * whole council record — only a handful can be seated. Writing 60 rows by hand
 * for 33 people invites copy errors; writing the blanks from a template does
 * not, PROVIDED the template is parameterised with what was ACTUALLY examined
 * for that person.
 *
 * 🔴 The blank reason is a factual claim about the research that was done. The
 * `examined` block below is therefore built from the real sponsorship index
 * (counts by evidence class, read from record-cache/sponsorship-index.json) and
 * from flags the caller sets only when that work really happened. A template
 * that overstates what was examined is a lie in 60 places at once.
 *
 * 🔴 Seated rows are NEVER generated. They are written by hand in the person's
 * `--seated` file, each with its own reasoning, sources and verbatim snippets,
 * and this script only passes them through after checking they are complete.
 *
 * Usage:
 *   node backend/scripts/indy-person-rows.mjs \
 *     --batch backend/data/stance-research/2026-12-03-indianapolis \
 *     --person "Leroy Robinson" \
 *     --seated path/to/robinson-seated.json \
 *     --out    path/to/robinson-rows.json
 *
 * The --seated file:
 *   {
 *     "searched": ["news coverage of Proposal No. 232, 2025 (youth curfew)"],
 *     "notes": "optional extra clause appended to lever-topic blanks",
 *     "research": [ { "topic_key": "...", "value": "2", "evidence_type": "statement",
 *                     "reasoning": "...", "source_url_1": "...", ... } ],
 *     "evidence": [ { "topic_key": "...", "source_url": "...", "snippet": "...",
 *                     "snippet_index": "1" } ]
 *   }
 */

import fs from 'node:fs';
import path from 'node:path';

const RESEARCH_COLS = [
  'full_name', 'topic_key', 'value', 'evidence_type', 'reasoning',
  'source_url_1', 'source_url_2', 'source_url_3',
  'quote_text', 'quote_deidentified', 'editor_note',
];

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? fallback : v;
}

function die(msg) {
  console.error(`\nFAIL: ${msg}`);
  process.exit(1);
}

function main() {
  const batch = arg('batch');
  const person = arg('person');
  const seatedFile = arg('seated');
  const outFile = arg('out');
  if (!batch || !person || !outFile) die('need --batch, --person and --out');

  const topics = JSON.parse(fs.readFileSync(path.join(batch, 'topics.json'), 'utf8'));
  const people = JSON.parse(fs.readFileSync(path.join(batch, 'politicians.json'), 'utf8'));
  const index = JSON.parse(fs.readFileSync(path.join(batch, 'record-cache', 'sponsorship-index.json'), 'utf8'));
  const bios = JSON.parse(fs.readFileSync(path.join(batch, 'record-cache', 'biographies.json'), 'utf8'));

  if (!people.some((p) => p.full_name === person)) {
    die(`"${person}" is not in politicians.json — copy full_name exactly as it appears there`);
  }

  const seated = seatedFile ? JSON.parse(fs.readFileSync(seatedFile, 'utf8')) : { research: [], evidence: [] };
  const seatedRows = seated.research || [];
  const seatedEvidence = seated.evidence || [];

  // ---- what was actually examined, from the real data ----
  const rec = index.index[person];
  const bio = (bios.people || []).find(
    (b) => b.name === person || b.name === `Councilor ${person}` || (b.name || '').endsWith(person),
  );

  let recordClause;
  // 🔴 A SHARED SURNAME MAKES THE GENERATED COUNTS A LIE. The index is built from a sponsor search
  // on the surname, and Ali Brown (District 10, to 2026-09-10) sat alongside Jesse Brown (District
  // 13) for the whole window, so "Jesse Brown" carries BOTH Browns' proposals. Writing "6 they
  // initiated themselves" into 59 blank rows would assert Ali's work as his, 59 times. When the
  // index marks the surname shared, the caller must supply the clause by hand or the run stops.
  if (rec && rec.surname_shared && !seated.record_clause) {
    die(
      `"${person}" shares a surname with another member, so the sponsorship counts in the index are not theirs alone.\n` +
      `  Supply "record_clause" in the --seated file, describing only the proposals confirmed as this person's.`,
    );
  }
  if (seated.record_clause) {
    recordClause = seated.record_clause;
  } else if (!rec) {
    recordClause = 'The City-County Council proposal record holds no sponsored proposals for this person for 2024-2026';
  } else {
    const c = rec.counts;
    const bits = [];
    if (c.by_class['initiated-substantive']) bits.push(`${c.by_class['initiated-substantive']} they initiated themselves`);
    if (c.by_class['contested-vote']) bits.push(`${c.by_class['contested-vote']} decided on a divided vote`);
    if (c.by_class['administrative-rezoning']) bits.push(`${c.by_class['administrative-rezoning']} routine district rezonings, which are procedural and carry no position`);
    if (c.by_class['initiated-ceremonial']) bits.push(`${c.by_class['initiated-ceremonial']} courtesy resolutions`);
    if (c.by_class['co-sponsored']) bits.push(`${c.by_class['co-sponsored']} where they are one name on a sponsor block they did not initiate`);
    recordClause = c.total === 0
      ? 'Their council record holds no sponsored proposals for 2024-2026'
      : `Their whole council record for 2024-2026 was read - ${c.total} proposals: ${bits.join(', ')}`;
  }

  const bioClause = bio && bio.biography && bio.biography.length > 50
    ? 'their official indy.gov biography, which sets out career and priority areas but states no position on this question'
    : 'the indy.gov officials directory, which carries no biography for them';

  const extraSearches = (seated.searched || []).length
    ? `, and ${seated.searched.join(', ')}`
    : '';
  // `notes` is a map of topic_key -> an extra clause for THAT topic only. It is
  // deliberately not a single global string: a note that is true of
  // `public-safety-approach` ("their curfew ordinance is a prevention measure
  // that matches no stance here") is simply false on `housing`, and a global
  // note would assert it on all 36 lever topics at once.
  const notes = seated.notes || {};
  if (typeof notes !== 'object' || Array.isArray(notes)) {
    die('`notes` must be an object mapping topic_key -> clause, not a single string');
  }
  for (const k of Object.keys(notes)) {
    if (!topics.some((t) => t.topic_key === k)) die(`notes names a topic_key not in the bundle: ${k}`);
  }

  // "…and none of it addresses this question" is nonsense when there is no record
  // to refer back to, and that case is real: Jaclyn Fries was appointed 2026-11-23,
  // and no county row officer sponsors council proposals at all.
  const hasRecord = Boolean(rec && rec.counts && rec.counts.total > 0) || Boolean(seated.record_clause);
  const recordJoin = hasRecord ? ', and none of it addresses this question' : '';

  const leverBlank = (topicKey) =>
    `${recordClause}${recordJoin}. Also examined: ${bioClause}${extraSearches}. ` +
    `No source examined places them on one of the five stances rather than another, so no value is recorded.` +
    (notes[topicKey] ? ` ${notes[topicKey]}` : '');

  const ownWordsBlank =
    `This question has no local lever, so only this person's own words could seat a stance. Examined: ${bioClause}${extraSearches}. ` +
    `No statement of their position on it was found, so no value is recorded.`;

  // ---- build the 60 rows ----
  const seatedByTopic = new Map(seatedRows.map((r) => [r.topic_key, r]));
  const research = [];
  let seatedCount = 0;

  for (const t of topics) {
    const hand = seatedByTopic.get(t.topic_key);
    if (hand) {
      for (const c of RESEARCH_COLS) if (c !== 'full_name' && !(c in hand)) die(`seated row ${t.topic_key} missing column "${c}"`);
      if (!String(hand.reasoning || '').trim()) die(`seated row ${t.topic_key} has empty reasoning`);
      if (hand.value !== '' && !hand.evidence_type) die(`seated row ${t.topic_key} has a value but no evidence_type`);
      research.push({ ...hand, full_name: person });
      seatedByTopic.delete(t.topic_key);
      seatedCount++;
      continue;
    }
    const ownWords = (t.own_words_levels || []).includes('local');
    research.push({
      full_name: person,
      topic_key: t.topic_key,
      value: '',
      evidence_type: '',
      reasoning: ownWords ? ownWordsBlank : leverBlank(t.topic_key),
      source_url_1: '', source_url_2: '', source_url_3: '',
      quote_text: '', quote_deidentified: '', editor_note: '',
    });
  }

  if (seatedByTopic.size) {
    die(`seated file names topic_key(s) not in the bundle: ${[...seatedByTopic.keys()].join(', ')}`);
  }
  if (research.length !== topics.length) die(`built ${research.length} rows, want ${topics.length}`);

  const evidence = seatedEvidence.map((e) => ({ ...e, full_name: person }));

  fs.writeFileSync(outFile, JSON.stringify({ research, evidence }, null, 1));
  console.log(`${person}: ${research.length} rows (${seatedCount} seated, ${research.length - seatedCount} blank), ${evidence.length} evidence rows`);
  console.log(`  record clause: ${recordClause.slice(0, 120)}…`);
  console.log(`  wrote ${outFile}`);
}

main();
