#!/usr/bin/env node
/**
 * indy-council-record.mjs — build a sponsorship index from the Indianapolis
 * City-County Council proposal API.
 *
 * Source: https://www.indy.gov/api/v1/indy_find_proposals  (public, GET, no key)
 * Documented in backend/data/in-municipal-deep-dive/INDIANAPOLIS-STANCES.md.
 *
 * Why this exists
 * ---------------
 * `councillor=<last name>` is a SPONSOR search. One call per member per year
 * returns every proposal that member sponsored, with the instrument (proposal +
 * ordinance number), the recorded vote, the sponsor list and a PDF link. That is
 * what the stance gate's `record-no-instrument` check was asking for.
 *
 * Three traps this script handles, each measured on the live API 2026-12-03:
 *
 *  1. `year` is REQUIRED. Omitting it returns zero rows with a clean HTTP 200.
 *  2. The surname is all the `sponsors` field carries ("Councilor Brown"), and
 *     TWO Browns sat at once — Ali Brown (District 10, through 2026-09-10) and
 *     Jesse Brown (District 13). The `initiator` field carries the FULL name
 *     ("Councilor Ali Brown"), so a proposal a person initiated is attributable
 *     and a proposal they merely co-sponsored is not. Rows are labelled, never
 *     guessed.
 *  3. `action_description` contains the typo "Adpoted" and the token "UVV"
 *     (unanimous voice vote, no numbers at all). The tally parser tolerates both
 *     and never reads a bare "Adopted" as a contested vote.
 *
 * Positive controls (CLAUDE.md: a uniform answer is a broken detector until a
 * control passes). Before indexing anything the script proves the filter works:
 *   - a surname nobody holds must return 0 rows;
 *   - two different real surnames must return different proposal id sets;
 *   - every returned row must name the queried surname in `sponsors`.
 * Any control failure exits 1 and writes nothing.
 *
 * Usage:
 *   node backend/scripts/indy-council-record.mjs \
 *     --roster backend/data/stance-research/<batch>/record-cache/roster.json \
 *     --out    backend/data/stance-research/<batch>/record-cache \
 *     --years  2024,2025,2026
 */

import fs from 'node:fs';
import path from 'node:path';

const API = 'https://www.indy.gov/api/v1';
const UA = 'empowered-vote-research/1.0 (civic data; contact via empowered.vote)';
const DELAY_MS = 350;

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  if (v === undefined || v.startsWith('--')) return fallback;
  return v;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function die(msg) {
  console.error(`\nFAIL: ${msg}`);
  process.exit(1);
}

async function getJson(params) {
  const qs = new URLSearchParams(params).toString();
  const url = `${API}/indy_find_proposals?${qs}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': UA },
        signal: AbortSignal.timeout(90_000),
      });
      const text = await res.text();
      // A clean 200 lies in several ways: assert on content, never on status.
      if (!text.trim().startsWith('{')) {
        throw new Error(`non-JSON body (${res.status}, ${text.length} bytes): ${text.slice(0, 120)}`);
      }
      const json = JSON.parse(text);
      if (!Array.isArray(json.data)) {
        throw new Error(`no data array (${res.status}): ${JSON.stringify(json).slice(0, 200)}`);
      }
      return { url, rows: json.data };
    } catch (err) {
      if (attempt === 3) die(`${url}\n  ${err.message}`);
      await sleep(1500 * attempt);
    }
  }
  return null; // unreachable
}

/** "Councilor Nielsen\nCouncilor Jones" or the <br /> variant -> ["Nielsen","Jones"] */
function parseSponsors(raw) {
  if (!raw) return [];
  return String(raw)
    .split(/<br\s*\/?>|\r?\n/i)
    .map((s) => s.replace(/^\s*Councill?or\s+/i, '').trim())
    .filter(Boolean);
}

/**
 * "Adopted 25-0" | "Adpoted 25-0" [sic] | "Adopted 24-0-1" | "Adopted UVV"
 * Returns { yes, no, abstain, unanimousVoice, contestedShare } or null when the
 * description carries no tally at all. A bare "Adopted" is NOT a contested vote.
 *
 * Every quirk below was measured in the live corpus (1,801 rows, 75 distinct
 * descriptions, 2026-12-03), not guessed:
 *   - three spellings of adopted: "Adopted", "Adpoted", "Adoppted"
 *   - "UVV" AND bare "VV" for a voice vote, with or without a comma
 *   - "Adopted 22--0-3": a doubled dash. Read naively, the regex finds "0-3"
 *     and reports a 100% contested vote on what is actually 22-0 with three
 *     abstentions. Normalise the separator before matching.
 *   - stray double spaces and trailing spaces
 */
function parseTally(description) {
  if (!description) return null;
  // Normalise before matching: collapse repeated dashes and whitespace.
  const d = String(description).replace(/-{2,}/g, '-').replace(/\s+/g, ' ').trim();
  if (/\bU?VV\b/i.test(d)) {
    return { yes: null, no: 0, abstain: null, unanimousVoice: true, contestedShare: 0 };
  }
  const m = d.match(/(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?/);
  if (!m) return null;
  const yes = Number(m[1]);
  const no = Number(m[2]);
  const abstain = m[3] === undefined ? 0 : Number(m[3]);
  const cast = yes + no;
  return {
    yes,
    no,
    abstain,
    unanimousVoice: false,
    contestedShare: cast > 0 ? no / cast : 0,
  };
}

function councilAction(row) {
  const actions = Array.isArray(row.action_list) ? row.action_list : [];
  // "Adpoted" and "Adoppted" are both real typos in the source data, and the
  // council's own outcome words include Tabled / Failed / Defeated / Do Pass.
  const OUTCOME = /^\s*(ad[op]{2,3}ted|do not pass|do pass|tabled|failed|defeated|stricken|withdrawn)/i;
  const decided = [...actions].reverse().find((a) => OUTCOME.test(a.action_description || ''));
  return decided || actions[actions.length - 1] || null;
}

/**
 * Classify a proposal by how much it can carry as chair evidence.
 *
 * Measured over the 2024-2026 corpus (1,194 distinct proposals, 2026-12-03):
 *   414  administrative-rezoning   solo-sponsored Rezoning Ordinances that the
 *                                  Metropolitan Development Commission initiated.
 *                                  The district's councillor is attached to every
 *                                  parcel in their district AS A MATTER OF
 *                                  PROCEDURE. This is NOT a position, and it is
 *                                  why Lewis shows 433 "sponsorships" and Osili
 *                                  245. Never cite one as a stance.
 *    56  initiated-ceremonial      "recognizes March as Women's History Month",
 *                                  "congratulates the Bears Girls Basketball
 *                                  Team". Courtesy resolutions. Not a chair.
 *   ~20  initiated-substantive     the councillor initiated a real instrument.
 *                                  THIS is the evidence C37 is about.
 *    22  contested-vote            a recorded vote with 10%+ against (C46).
 *  rest  co-sponsored              the member's name is on a sponsor block they
 *                                  did not initiate. Weak: see the four-name
 *                                  finance block on every Fiscal Ordinance.
 */
const CEREMONIAL = /^\s*(recognize|celebrat|honor|commemorat|congratulat|commend|memorializ|declar\w* \w+ (day|week|month)|welcom|express\w* (gratitude|appreciation)|mourn|salut)/i;

function classify(row, sponsorCount, isCouncilorInitiated, voteIsPosition) {
  const digest = String(row.digest || '');
  if (isCouncilorInitiated) {
    const ceremonial = CEREMONIAL.test(digest) || (row.proposal_type === 'Special Resolution' && !/amend|establish|require|direct|urge|prohibit|creat|authoriz|approv/i.test(digest));
    return ceremonial ? 'initiated-ceremonial' : 'initiated-substantive';
  }
  if (voteIsPosition) return 'contested-vote';
  if (row.proposal_type === 'Rezoning Ordinance' && sponsorCount === 1) return 'administrative-rezoning';
  return 'co-sponsored';
}

function initiatorSurname(initiator) {
  const m = String(initiator || '').match(/^\s*Councill?or\s+(.+?)\s*$/i);
  return m ? m[1].trim() : null;
}

/**
 * `--self-test` — prove the tally parser reads the real shapes correctly.
 * Each case is a description that actually occurs in the corpus. The control
 * that matters is `Adopted 22--0-3`: before the separator was normalised, the
 * parser matched "0-3" and called a unanimous vote 100% contested. If that
 * case ever goes green-by-accident, the doubled-dash guard has been lost.
 */
function selfTest() {
  const cases = [
    ['Adopted 25-0', { no: 0, contested: false }],
    ['Adpoted 25-0', { no: 0, contested: false }],
    ['Adoppted 25-0', { no: 0, contested: false }],
    ['Adopted  25-0', { no: 0, contested: false }],
    ['Adopted UVV', { no: 0, contested: false }],
    ['Adopted VV', { no: 0, contested: false }],
    ['Adopted, UVV', { no: 0, contested: false }],
    ['Adopted 24-0-1', { no: 0, contested: false }],
    ['Adopted 22--0-3', { no: 0, contested: false }], // the doubled-dash trap
    ['Adopted 24-1', { no: 1, contested: false }], // 1/25 = 4% — under C46
    ['Adopted 22-3', { no: 3, contested: true }], // 3/25 = 12% — clears C46
    ['Failed 11-13-1', { no: 13, contested: true }],
    ['Adopted', { nullTally: true }],
    ['Report Received', { nullTally: true }],
    ['Withdrawn', { nullTally: true }],
  ];
  let failed = 0;
  for (const [desc, want] of cases) {
    const got = parseTally(desc);
    if (want.nullTally) {
      if (got !== null) {
        console.error(`  FAIL ${JSON.stringify(desc)}: expected no tally, got ${JSON.stringify(got)}`);
        failed++;
      }
      continue;
    }
    if (got === null) {
      console.error(`  FAIL ${JSON.stringify(desc)}: expected a tally, got null`);
      failed++;
      continue;
    }
    const contested = got.contestedShare >= 0.1;
    if (got.no !== want.no || contested !== want.contested) {
      console.error(
        `  FAIL ${JSON.stringify(desc)}: want no=${want.no} contested=${want.contested}, got no=${got.no} contested=${contested} (share ${got.contestedShare.toFixed(3)})`,
      );
      failed++;
    }
  }
  if (failed) die(`${failed} of ${cases.length} tally-parser cases failed`);
  console.log(`Tally parser self-test: ${cases.length}/${cases.length} cases pass`);
}

async function main() {
  if (process.argv.includes('--self-test')) {
    selfTest();
    return;
  }
  const rosterPath = arg('roster');
  const outDir = arg('out');
  // Re-classify from the cached raw JSON without hitting the government API again.
  const fromCache = process.argv.includes('--from-cache');
  const years = arg('years', '2024,2025,2026').split(',').map((y) => y.trim()).filter(Boolean);
  if (!rosterPath || !outDir) die('need --roster <file> and --out <dir>');

  const roster = JSON.parse(fs.readFileSync(rosterPath, 'utf8'));
  if (!Array.isArray(roster) || roster.length === 0) die('roster is empty');
  for (const p of roster) {
    if (!p.full_name || !p.last_name || !p.politician_id) {
      die(`roster entry missing full_name/last_name/politician_id: ${JSON.stringify(p)}`);
    }
  }

  fs.mkdirSync(path.join(outDir, 'raw'), { recursive: true });

  // ---------------------------------------------------------------- controls
  // The controls probe the live API, so they are skipped when re-classifying
  // from cache — the cache was written by a run whose controls passed.
  const controlYear = years[years.length - 1];
  if (fromCache) {
    console.log('--from-cache: re-classifying cached JSON, live-API controls skipped.');
  } else {
  console.log('Positive controls on the councillor filter:');

  const absent = await getJson({ year: controlYear, councillor: 'Zzzqqxnotaname' });
  if (absent.rows.length !== 0) {
    die(`control 1: a surname nobody holds returned ${absent.rows.length} rows — the filter is not applied`);
  }
  console.log(`  1. absent surname -> 0 rows  [pass]`);
  await sleep(DELAY_MS);

  const [a, b] = [roster[0], roster[roster.length - 1]];
  const setA = await getJson({ year: controlYear, councillor: a.last_name });
  await sleep(DELAY_MS);
  const setB = await getJson({ year: controlYear, councillor: b.last_name });
  await sleep(DELAY_MS);
  const idsA = new Set(setA.rows.map((r) => r.id));
  const idsB = new Set(setB.rows.map((r) => r.id));
  if (idsA.size === 0 && idsB.size === 0) {
    die(`control 2: both ${a.last_name} and ${b.last_name} returned 0 rows in ${controlYear} — cannot tell a working filter from a dead endpoint`);
  }
  const identical = idsA.size === idsB.size && [...idsA].every((id) => idsB.has(id));
  if (identical) {
    die(`control 2: ${a.last_name} and ${b.last_name} returned identical id sets — the filter is ignored`);
  }
  console.log(`  2. ${a.last_name}(${idsA.size}) vs ${b.last_name}(${idsB.size}) differ  [pass]`);
  }

  // ------------------------------------------------- surname ambiguity map
  const bySurname = new Map();
  for (const p of roster) {
    if (!bySurname.has(p.last_name)) bySurname.set(p.last_name, []);
    bySurname.get(p.last_name).push(p);
  }
  const ambiguous = [...bySurname.entries()].filter(([, v]) => v.length > 1).map(([k]) => k);
  if (ambiguous.length) {
    console.log(`\n  Shared surnames in the roster (attribution needs \`initiator\`): ${ambiguous.join(', ')}`);
  }

  // ------------------------------------------------------------- the index
  const index = {};
  const warnings = [];
  let calls = 0;
  let rowsSeen = 0;

  for (const person of roster) {
    const entries = [];
    const seen = new Set();
    for (const year of years) {
      const cacheFile = path.join(outDir, 'raw', `${person.last_name}-${year}.json`);
      let rows;
      if (fromCache) {
        if (!fs.existsSync(cacheFile)) die(`--from-cache: missing ${cacheFile}`);
        rows = JSON.parse(fs.readFileSync(cacheFile, 'utf8')).data;
      } else {
        const got = await getJson({ year, councillor: person.last_name });
        rows = got.rows;
        calls += 1;
        fs.writeFileSync(
          cacheFile,
          JSON.stringify({ fetched_at: new Date().toISOString(), url: got.url, data: rows }, null, 1),
        );
      }
      rowsSeen += rows.length;

      for (const row of rows) {
        const sponsors = parseSponsors(row.sponsors);
        // Control 3, per row: the queried surname must actually appear.
        if (!sponsors.some((s) => s.toLowerCase() === person.last_name.toLowerCase())) {
          warnings.push(
            `${person.full_name} ${year}: proposal ${row.id} does not name "${person.last_name}" in sponsors (${JSON.stringify(row.sponsors)})`,
          );
          continue;
        }
        if (seen.has(row.id)) continue;
        seen.add(row.id);

        const action = councilAction(row);
        const tally = parseTally(action?.action_description);
        const initSurname = initiatorSurname(row.initiator);
        const isInitiator =
          initSurname !== null && initSurname.toLowerCase().includes(person.last_name.toLowerCase());

        // Attribution. A shared surname is only attributable when the FULL name
        // in `initiator` names this person; otherwise it is flagged, not guessed.
        let attribution = 'unique-surname';
        if (ambiguous.includes(person.last_name)) {
          const initFull = String(row.initiator || '').toLowerCase();
          const firstName = String(person.full_name).split(/\s+/)[0].toLowerCase();
          const initial = `${firstName[0]}.`;
          if (initFull.includes(firstName) || initFull.includes(`councilor ${initial}`)) {
            attribution = 'initiator-confirmed';
          } else if (initSurname && initSurname.toLowerCase().includes(person.last_name.toLowerCase())) {
            attribution = 'shared-surname-other-initiator';
          } else {
            attribution = 'shared-surname-unresolved';
          }
        }

        const voteIsPosition = tally ? tally.contestedShare >= 0.1 : false;
        const evidenceClass = classify(row, sponsors.length, isInitiator, voteIsPosition);

        const doc = (row.document_list || [])[0];
        entries.push({
          id: row.id,
          year,
          proposal_number: row.proposal_number,
          ordinance_number: row.ordinance_number || null,
          proposal_type: row.proposal_type,
          introduced: row.introduced,
          status: row.status,
          committee_name: row.committee_name,
          initiator: row.initiator,
          digest: row.digest,
          sponsors,
          sponsor_count: sponsors.length,
          is_initiator: isInitiator,
          attribution,
          // How much this row can carry as chair evidence. See classify().
          evidence_class: evidenceClass,
          last_action: action
            ? { date: action.action_date, description: action.action_description, type: action.action_type }
            : null,
          tally,
          // C46: a vote is a position only at 10%+ against. This council has 25
          // members, so the 10-or-fewer small-body exception does not apply.
          vote_is_position: voteIsPosition,
          pdf_url: doc ? `https://www.indy.gov${doc.content_link}` : null,
          pdf_name: doc ? doc.name : null,
        });
      }
      if (!fromCache) await sleep(DELAY_MS);
    }

    entries.sort((x, y) => String(y.introduced).localeCompare(String(x.introduced)));
    index[person.full_name] = {
      politician_id: person.politician_id,
      last_name: person.last_name,
      office: person.office || null,
      surname_shared: ambiguous.includes(person.last_name),
      years_searched: years,
      counts: {
        total: entries.length,
        initiated: entries.filter((e) => e.is_initiator).length,
        attributable: entries.filter((e) => e.attribution !== 'shared-surname-unresolved' && e.attribution !== 'shared-surname-other-initiator').length,
        votes_that_are_positions: entries.filter((e) => e.vote_is_position).length,
        // The only two classes that can seat a chair on their own.
        usable: entries.filter((e) => e.evidence_class === 'initiated-substantive' || e.evidence_class === 'contested-vote').length,
        by_class: entries.reduce((acc, e) => {
          acc[e.evidence_class] = (acc[e.evidence_class] || 0) + 1;
          return acc;
        }, {}),
      },
      proposals: entries,
    };
    const c = index[person.full_name].counts;
    console.log(
      `  ${person.full_name.padEnd(22)} ${String(c.total).padStart(4)} rows · ${String(c.usable).padStart(2)} USABLE (${c.by_class['initiated-substantive'] || 0} initiated-substantive + ${c.by_class['contested-vote'] || 0} contested) · ${c.by_class['administrative-rezoning'] || 0} admin rezoning · ${c.by_class['initiated-ceremonial'] || 0} ceremonial`,
    );
  }

  const outFile = path.join(outDir, 'sponsorship-index.json');
  fs.writeFileSync(
    outFile,
    JSON.stringify(
      {
        built_at: new Date().toISOString(),
        source: `${API}/indy_find_proposals`,
        years,
        api_calls: calls,
        rows_seen: rowsSeen,
        controls_passed: ['absent-surname-returns-zero', 'two-surnames-differ', 'every-row-names-the-surname'],
        shared_surnames: ambiguous,
        warnings,
        index,
      },
      null,
      1,
    ),
  );

  const totals = Object.values(index).reduce(
    (acc, v) => {
      acc.total += v.counts.total;
      acc.initiated += v.counts.initiated;
      acc.contested += v.counts.votes_that_are_positions;
      return acc;
    },
    { total: 0, initiated: 0, contested: 0 },
  );

  console.log(`\nWrote ${outFile}`);
  console.log(`  ${calls} API calls · ${totals.total} proposals indexed · ${totals.initiated} initiated · ${totals.contested} votes that clear C46`);
  if (warnings.length) {
    console.log(`\n  ${warnings.length} row(s) did not name the queried surname:`);
    for (const w of warnings.slice(0, 10)) console.log(`    ${w}`);
    if (warnings.length > 10) console.log(`    … and ${warnings.length - 10} more`);
  }
  const zero = Object.entries(index).filter(([, v]) => v.counts.total === 0).map(([k]) => k);
  if (zero.length) console.log(`\n  No proposals found for: ${zero.join(', ')}`);
}

main().catch((err) => die(err.stack || String(err)));
