#!/usr/bin/env node
// WHICH CHAIR IS UP. For an at-large board, a winner list does not say which seat each winner
// takes, and our own data usually cannot say either: the body carries the race on ONE office row
// while electing two to four members, and every sitting member's term is open-ended.
//
// 🔴🔴 THE ANSWER IS IN THE COUNTY'S OWN BOOKLET, IN A COLUMN NOBODY READS. "List of Offices to be
//    Filled" prints, beside each district, the number of seats up AND the OFFICEHOLDER of each
//    one — the sitting member whose chair is on the ballot. That column is the seat assignment.
//    `CC_0557` used it for four boards; this reads it for the rest.
//
// 🔴 READ IT BY COORDINATES, NEVER BY STREAM ORDER (root CLAUDE.md, the Racine PDF). The failure
//    mode here is not a crash: it is a REAL NAME from the REAL DOCUMENT against the WRONG
//    DISTRICT, which reads as a finding. Two of this booklet's districts are called "San Gabriel"
//    and two are called "La Canada"; they are different bodies in different sections.
//
// 🔴🔴 AND BOUND THE BLOCKS BY THE DOCUMENT'S OWN STRUCTURE, NOT BY A LIST OF NAMES I THOUGHT OF.
//    A district block is "a row carrying `N Full Terms` at the terms column, until the next such
//    row or the next section heading". A blacklist of headings cannot see the heading nobody
//    thought of, and everything after it is read as part of the block before (the Nebraska
//    canvass-book rule).
//
// Usage, from backend/:
//   node data/wave3-december-calls-2026/read-seats-up.mjs [--json out.json] [--verbose]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import 'dotenv/config';
import pg from 'pg';

const require = createRequire(path.join(process.cwd(), 'package.json'));
const pdfjs = require('pdfjs-dist/legacy/build/pdf.mjs');

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const BOOKLET = path.join(HERE, 'raw', 'list-of-offices-booklet-8-14-2026-v-2.pdf');
const ji = process.argv.indexOf('--json');
const JSON_OUT = ji === -1 ? null : process.argv[ji + 1];
const VERBOSE = process.argv.includes('--verbose');

// ─── the boards this pass is for ────────────────────────────────────────────────────────────
// Each is a multi-seat at-large body with a December 2026 handover, a decided contest, and no
// seat assignment. `section` and `booklet` TOGETHER are the key: the name alone is ambiguous.
const BOARDS = [
  { label: 'La Puente Valley County Water District',  section: /County Water Districts/i,     booklet: 'La Puente Valley' },
  { label: 'Valley County Water District',            section: /County Water Districts/i,     booklet: 'Valley' },
  { label: 'Palos Verdes Library District',           section: /Library Districts/i,          booklet: 'Palos Verdes' },
  { label: 'Baldwin Park Unified Board',              section: /Unified School Districts/i,   booklet: 'Baldwin Park' },
  { label: 'Bassett Unified Board',                   section: /Unified School Districts/i,   booklet: 'Bassett' },
  { label: 'Beverly Hills Unified Board',             section: /Unified School Districts/i,   booklet: 'Beverly Hills' },
  { label: 'La Canada Unified Board',                 section: /Unified School Districts/i,   booklet: 'La Canada' },
  { label: 'Palos Verdes Peninsula Unified Board',    section: /Unified School Districts/i,   booklet: 'Palos Verdes Peninsula' },
  { label: 'San Gabriel Unified Board',               section: /Unified School Districts/i,   booklet: 'San Gabriel' },
  { label: 'Wiseburn Unified Board',                  section: /Unified School Districts/i,   booklet: 'Wiseburn' },
  { label: 'Lennox Board',                            section: /Elementary School Districts/i, booklet: 'Lennox' },
  { label: 'Mountain View Elementary Board',          section: /Elementary School Districts/i, booklet: 'Mountain View' },
  { label: 'Valle Lindo Elementary Board',            section: /Elementary School Districts/i, booklet: 'Valle Lindo' },
  { label: 'Westside Union Elementary Board',         section: /Elementary School Districts/i, booklet: 'Westside Union' },
];

// 🔴 THE ONE THAT IS NOT IN THE BOOKLET, AND WHY — recorded here rather than left as a silent gap.
// Santa Monica-Malibu Unified is absent, and so is Santa Monica Community College: the booklet's
// Unified list runs San Marino -> Snowline Joint, and its Community College list runs Rio Hondo ->
// Santa Clarita. Both Santa Monica bodies are missing, which is a pattern and not a dropped row,
// and the booklet's own subtitle says what it covers: "General and School Districts". Santa Monica
// is a charter city that runs its own election. ▶ We do not need the booklet for it: four of its
// seven chairs already carry a term ending 2026-12-10 in our data, so its seat assignment is known.
const NOT_IN_BOOKLET = ['Santa Monica-Malibu Unified Board'];

const Y_TOL = 3;
const X_DISTRICT = 110;   // a district or section name starts left of this
const X_OFFICEHOLDER = 380; // the OFFICEHOLDER column starts right of this
const TERMS_RE = /^(\d+)\s+(Full|Short|Unexpired)\s+Term/i;

// 🔴 THREE NAMES THE BOOKLET AND OUR ROSTER SPELL DIFFERENTLY, LISTED ONE BY ONE RATHER THAN
//    DISSOLVED INTO A FUZZY MATCHER. A looser rule would also pair people who are not the same
//    person, and this is a file whose whole job is deciding whose chair is whose. Each of these
//    was checked against the body's own term history before it was written down.
const ALIAS = new Map([
  // Lennox: the booklet's August list still names Vargas, who resigned on 2026-08-30. Our row for
  // that chair therefore has no CURRENT holder and carries is_vacant — matching his LAST term is
  // the correct read, and it is the chair the 2026 election fills.
  ['julio|vargas', 'Julio C. Vargas'],
  // Lennox: "Maria de Los Angeles Gonzalez" is our "Angeles Gonzalez" — a compound given name, so
  // first-token matching fails. Her chair (04f8783a) was filled 2022-12-01, which is the cycle the
  // booklet says is up.
  ['maria|gonzalez', 'Angeles Gonzalez'],
  // Valle Lindo: "Rudolph Martinez" is our "Rudy Martinez", chair d0bbd636, filled 2022-12-01.
  ['rudolph|martinez', 'Rudy Martinez'],
]);

// 🔴 A CHAIR THAT COMES UP EARLY FOR A REASON, WITH THE REASON. The cycle cross-check below asks
//    whether a chair was last filled in 2022; a chair filled in 2024 that is nonetheless on the
//    2026 ballot is a disagreement between our data and the county, and it has to be RESOLVED
//    rather than suppressed. This one was, against the county's own 2024 results page.
const EARLY_CHAIR = new Map([
  // Baldwin Park chair 0c40cf49 (Norma Olmos, from 2024-12-01). LA County's November 5, 2024
  // results page (results.lavote.gov/text-results/4324) carries a contest of its own:
  //   "BALDWIN PARK UNIFIED SCHOOL DISTRICT SPECIAL ELECTION — Governing Board Member
  //    (Unexpired term ending December 11, 2026) — NORMA OLMOS 8,332 / ANNALYNN C. APOLINARIO 6,479"
  // So she was elected to somebody else's unexpired term, which expires at this handover. (The
  // losing candidate was the sitting appointee: BPUSD appointed Annalynn C. Apolinario to a
  // provisional term beginning 2024-02-15.) The booklet is right and our four-year assumption is
  // what was wrong.
  ['0c40cf49-6d98-4255-9af7-132491047e9f',
   'elected 2024-11-05 to an UNEXPIRED TERM ENDING 2026-12-11 (LA County 2024 results, Baldwin Park USD special election) — so the chair is up on schedule'],
]);

const norm = (s) => s
  .normalize('NFD').replace(/[̀-ͯ]/g, '')      // ñ -> n; prod has no unaccent (CLAUDE.md)
  .replace(/\(A\)/g, ' ').replace(/[.,'’]/g, ' ')
  .replace(/\s+/g, ' ').trim().toLowerCase();
const firstLast = (s) => { const t = norm(s).split(' ').filter(Boolean); return t.length < 2 ? null : `${t[0]}|${t[t.length - 1]}`; };

// ─── read the booklet by position ───────────────────────────────────────────────────────────
const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(BOOKLET)), useSystemFonts: true }).promise;
const pages = [];
for (let p = 1; p <= doc.numPages; p++) {
  const content = await (await doc.getPage(p)).getTextContent();
  const runs = content.items.filter((i) => i.str && i.str.trim())
    .map((i) => ({ x: i.transform[4], y: i.transform[5], s: i.str.replace(/\s+/g, ' ').trim() }));
  const rows = [];
  for (const r of runs.sort((a, b) => b.y - a.y || a.x - b.x)) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.y - r.y) <= Y_TOL) { last.runs.push(r); last.y = (last.y + r.y) / 2; }
    else rows.push({ y: r.y, runs: [r] });
  }
  pages.push({ page: p, rows: rows.map((rw) => ({ y: Math.round(rw.y), cells: rw.runs.sort((a, b) => a.x - b.x).map((r) => ({ x: Math.round(r.x), s: r.s })) })) });
}

// 🔴 DOCUMENT CONTROL. Every "this district is not in the booklet" below is vacuous if the parse
//    produced nothing or this is the wrong file.
const allText = pages.flatMap((p) => p.rows.map((r) => r.cells.map((c) => c.s).join(' '))).join('\n');
if (doc.numPages < 10) throw new Error(`only ${doc.numPages} pages — wrong document`);
for (const re of [/OFFICES\s+TO\s+BE\s+FILLED/i, /November\s+3,?\s+2026/i, /OFFICEHOLDER/i]) {
  if (!re.test(allText)) throw new Error(`the extracted text does not match ${re} — wrong document, or the parse produced nothing`);
}

// ─── walk it into blocks ────────────────────────────────────────────────────────────────────
const isSectionHeading = (cells) =>
  cells.length === 1 && cells[0].x < X_DISTRICT && !TERMS_RE.test(cells[0].s) &&
  /District|School|Board|Agenc|Authorit|Servic/i.test(cells[0].s) && !/^\(/.test(cells[0].s);

const blocks = [];
let section = '(none)';
let block = null;
for (const p of pages) {
  for (const r of p.rows) {
    const cells = r.cells;
    if (!cells.length) continue;
    if (isSectionHeading(cells)) { section = cells[0].s.replace(/\s*\(Cont\.?\)\s*$/i, ''); block = null; continue; }
    const terms = cells.find((c) => TERMS_RE.test(c.s));
    const name = cells[0].x < X_DISTRICT && !/^\(/.test(cells[0].s) ? cells[0] : null;
    if (terms && name) {                       // a new district block
      block = { section, booklet: name.s.replace(/[\^♦+*]+$/, '').trim(), page: p.page, y: r.y, stated: [], holders: [] };
      blocks.push(block);
    }
    if (terms && block) {                      // "3 Full Terms", and later "1 Unexpired Term ..."
      const m = TERMS_RE.exec(terms.s);
      block.stated.push({ n: Number(m[1]), kind: m[2], text: terms.s });
    }
    // 🔴 THE OFFICEHOLDER COLUMN ALSO CARRIES PAGE FURNITURE, AND THE FURNITURE IS WHY THE FIRST
    //    RUN OF THIS SCRIPT WENT RED ON 15 BLOCKS. Every page repeats the column header
    //    ("OFFICEHOLDER", x408) and prints a footer ("- 7 - P a g e", x486) in the same band, so a
    //    block that crosses a page break collected two extra "names"; the last block on the last
    //    content page ran on into the year calendar on page 15 and collected 32. ▶ A holder is a
    //    PERSON'S NAME: it starts with a letter and has at least two words. A page number starts
    //    with a dash, a calendar cell is digits, and a column header is one word.
    const looksLikeAName = (s) => /^[A-Za-z]/.test(s) && /\s/.test(s) && !/^(OFFICEHOLDER|DISTRICT)\b/i.test(s) && !/P\s*a\s*g\s*e/.test(s);
    const who = cells.find((c) => c.x >= X_OFFICEHOLDER && looksLikeAName(c.s));
    if (who && block) {
      const seatCell = cells.find((c) => c.x > X_DISTRICT && c.x < X_OFFICEHOLDER && /Area|Seat|Division|Ward/i.test(c.s));
      block.holders.push({ name: who.s.replace(/\s*\(A\)\s*$/, '').trim(), appointed: /\(A\)\s*$/.test(who.s), seat_label: seatCell ? seatCell.s : null });
    }
  }
}

// 🔴🔴 THE GLOBAL INVARIANT, AND IT IS THE CONTROL THAT MATTERS. The booklet states how many seats
//    each district fills and then names that many officeholders. Summed over EVERY block in the
//    document, the two numbers must agree. A y-clustering slip, a block boundary that leaks, or a
//    column read at the wrong x all break this sum — and none of them would break a single
//    district read in isolation, which is exactly how a wrong name reads as a right one.
//    ⚠ It is not expected to be exact: a seat whose incumbent has resigned prints no name. So the
//    gate is on the SHAPE of the disagreement — blocks may be short, never long.
const statedTotal = blocks.reduce((a, b) => a + b.stated.reduce((x, s) => x + s.n, 0), 0);
const heldTotal = blocks.reduce((a, b) => a + b.holders.length, 0);
const overfull = blocks.filter((b) => b.holders.length > b.stated.reduce((x, s) => x + s.n, 0));
console.log(`booklet — ${doc.numPages} pages, ${blocks.length} district blocks, ${statedTotal} seats stated, ${heldTotal} officeholders named`);
if (overfull.length) {
  for (const b of overfull) console.error(`  OVERFULL ${b.section} / ${b.booklet} p${b.page}: ${b.holders.length} names for ${b.stated.reduce((x, s) => x + s.n, 0)} seats`);
  throw new Error(`${overfull.length} block(s) name MORE officeholders than the document says there are seats — the block boundary leaked`);
}
if (heldTotal < statedTotal * 0.9) throw new Error(`only ${heldTotal} of ${statedTotal} seats carry a name — the OFFICEHOLDER column did not survive the parse`);

// 🔴 A SECOND CONTROL, ON THE KEY ITSELF. The district NAME is not unique in this booklet and the
//    section is what disambiguates it — so if the section ever stopped being carried down the
//    page, every lookup would still "work" and would silently pick whichever block came first.
//    Two names are known to be ambiguous; assert they still are, and in different sections.
for (const name of ['San Gabriel', 'La Canada']) {
  const dup = blocks.filter((b) => b.booklet === name);
  if (dup.length < 2) throw new Error(`"${name}" matched ${dup.length} block(s) — it is ambiguous in this booklet, so the section key is no longer doing its job`);
  if (new Set(dup.map((b) => b.section)).size !== dup.length) throw new Error(`the ${dup.length} "${name}" blocks are not in distinct sections — section is not a usable key`);
}

// ─── our side ───────────────────────────────────────────────────────────────────────────────
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();
const { rows: terms } = await client.query(`
  SELECT d.label AS district, o.id AS office_id, o.title, o.is_vacant,
         t.politician_id, p.full_name AS holder, t.term_start, t.term_end
    FROM essentials.districts d
    JOIN essentials.offices o ON o.district_id = d.id
    LEFT JOIN essentials.office_terms t ON t.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = t.politician_id
   WHERE d.label = ANY($1::text[])`, [[...BOARDS.map((b) => b.label), ...NOT_IN_BOOKLET]]);
await client.end();

const bodies = new Map();
for (const t of terms) {
  if (!bodies.has(t.district)) bodies.set(t.district, new Map());
  const offs = bodies.get(t.district);
  if (!offs.has(t.office_id)) offs.set(t.office_id, { office_id: t.office_id, title: t.title, is_vacant: t.is_vacant, terms: [] });
  if (t.politician_id) offs.get(t.office_id).terms.push(t);
}
// 🔴 "THE HOLDER" IS NOT "THE CURRENT HOLDER". A chair whose member resigned has no open term and
//    would match nobody — and it is still a chair this election fills. Lennox is exactly that: the
//    booklet names Julio C. Vargas, who left on 2026-08-30, and his chair now carries is_vacant.
//    Take the open term when there is one, otherwise the one that ended most recently.
const latest = (off) => off.terms.find((t) => !t.term_end)
  ?? off.terms.slice().sort((a, b) => new Date(b.term_end) - new Date(a.term_end))[0]
  ?? null;
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

// ─── pair them ──────────────────────────────────────────────────────────────────────────────
const out = [];
const problems = [];
for (const board of BOARDS) {
  const found = blocks.filter((b) => board.section.test(b.section) && b.booklet === board.booklet);
  if (found.length !== 1) { problems.push(`${board.label}: ${found.length} booklet block(s) matched ${board.booklet} in ${board.section}`); continue; }
  const blk = found[0];
  const offs = [...(bodies.get(board.label)?.values() ?? [])];
  if (!offs.length) { problems.push(`${board.label}: no offices in production`); continue; }

  const seats = [];
  for (const h of blk.holders) {
    const want = ALIAS.get(firstLast(h.name)) ?? h.name;
    const key = firstLast(want);
    const hits = offs.filter((o) => latest(o) && firstLast(latest(o).holder) === key);
    if (hits.length !== 1) {
      problems.push(`${board.label}: booklet names "${h.name}" and ${hits.length} of our ${offs.length} chairs match it`);
      seats.push({ booklet_name: h.name, appointed: h.appointed, office_id: null, holder: null, matched: false });
      continue;
    }
    const cur = latest(hits[0]);
    // 🟢 THE SECOND DERIVATION, PER SEAT RATHER THAN PER BOARD. A four-year chair filled in 2022
    //    comes up in 2026, and our own term_start says which those are — our data and the county's
    //    booklet, neither built from the other. ⚠ IT IS NOT A MAJORITY VOTE AND THE BOOKLET WINS:
    //    the county says what is on the ballot. The value of the check is that every seat it does
    //    NOT confirm has to have a reason, and the two reasons on file both make a chair come up
    //    early — an appointment to a vacancy, and an election to somebody else's unexpired term.
    const year = cur.term_start ? new Date(cur.term_start).getUTCFullYear() : null;
    const why = cur.term_start && iso(cur.term_start) >= '2026-12-01' ? `already seated for this cycle on ${iso(cur.term_start)} — nothing to write here`
      : EARLY_CHAIR.get(hits[0].office_id) ? EARLY_CHAIR.get(hits[0].office_id)
      : year !== null && year <= 2022 ? 'four-year cycle agrees'
      : h.appointed ? 'appointed to a vacancy — the booklet marks it (A), so an early chair is expected'
      : year === null ? 'our term has no start date, so the cycle cannot be checked'
      : `🔴 UNEXPLAINED — our term starts ${iso(cur.term_start)}, which is not the 2022 cycle, and the booklet does not mark it appointed`;
    seats.push({ booklet_name: h.name, appointed: h.appointed, office_id: hits[0].office_id, title: hits[0].title,
                 holder: cur.holder, politician_id: cur.politician_id, term_start: iso(cur.term_start),
                 term_end: iso(cur.term_end), chair_now_vacant: hits[0].is_vacant || !!cur.term_end,
                 matched: true, cycle_check: why });
  }
  const unexplained = seats.filter((s) => s.matched && s.cycle_check.startsWith('🔴')).length;
  out.push({ board: board.label, booklet: `${blk.section} / ${blk.booklet} (p${blk.page})`,
             stated: blk.stated.map((s) => s.text).join('; '), chairs_in_body: offs.length,
             seats, unexplained });
}

for (const label of NOT_IN_BOOKLET) {
  const offs = [...(bodies.get(label)?.values() ?? [])];
  const dated = offs.filter((o) => o.terms.some((t) => iso(t.term_end) === '2026-12-10'));
  out.push({ board: label, booklet: 'NOT IN THIS BOOKLET — see the note at the head of this file', chairs_in_body: offs.length,
             seats: dated.map((o) => { const t = o.terms.find((x) => iso(x.term_end) === '2026-12-10');
               const next = o.terms.find((x) => x.term_start && iso(x.term_start) >= '2026-12-01');
               return { booklet_name: null, office_id: o.office_id, title: o.title, holder: t.holder, politician_id: t.politician_id,
                        term_start: iso(t.term_start), term_end: iso(t.term_end), chair_now_vacant: false, matched: true,
                        cycle_check: next ? `already seated for this cycle on ${iso(next.term_start)} — nothing to write here`
                          : 'not from the booklet — this chair was already dated to 2026-12-10 in our data' }; }),
             unexplained: 0 });
}

// ─── report ─────────────────────────────────────────────────────────────────────────────────
console.log('');
for (const b of out) {
  const ok = b.seats.filter((s) => s.matched).length;
  console.log(`${b.board}  — ${ok}/${b.seats.length} chairs${b.stated ? `  [${b.stated}]` : ''}${b.unexplained ? `  🔴 ${b.unexplained} unexplained` : ''}`);
  for (const s of b.seats) {
    console.log(`     ${(s.booklet_name ?? '(our own dates)').padEnd(30)} -> ${s.matched ? `${(s.holder ?? '').padEnd(28)} ${s.office_id}` : 'NO MATCH'}`);
    if (s.matched) console.log(`        from ${s.term_start ?? '?'}${s.chair_now_vacant ? ', chair now VACANT' : ''} — ${s.cycle_check}`);
  }
}
const total = out.reduce((a, b) => a + b.seats.length, 0);
const matched = out.reduce((a, b) => a + b.seats.filter((s) => s.matched).length, 0);
const cycles = {};
for (const b of out) for (const s of b.seats) if (s.matched) { const k = s.cycle_check.startsWith('🔴') ? 'UNEXPLAINED' : s.cycle_check.split(' —')[0]; cycles[k] = (cycles[k] ?? 0) + 1; }
console.log(`\n${out.length} boards, ${matched}/${total} chairs identified`);
console.log('cycle cross-check, per chair:');
for (const [k, v] of Object.entries(cycles).sort((a, b) => b[1] - a[1])) console.log(`  ${String(v).padStart(3)}  ${k}`);
if (problems.length) { console.log(`\n🔴 ${problems.length} problem(s):`); for (const p of problems) console.log(`  ${p}`); }

if (JSON_OUT) {
  writeFileSync(JSON_OUT, `${JSON.stringify({ generated: new Date().toISOString(), booklet: path.basename(BOOKLET),
    blocks_parsed: blocks.length, seats_stated: statedTotal, officeholders_named: heldTotal, boards: out, problems }, null, 1)}\n`);
  console.log(`\nwrote ${JSON_OUT}`);
}
process.exit(problems.length ? 1 : 0);
