#!/usr/bin/env node
/**
 * gen-migration.mjs <SLOT> <counties/NNNNN-name.json>... — write migrations/<SLOT>_in_county_rosters_<names>.sql
 * seating every elected county office in each listed Indiana county: today's holder (from the county's own
 * pages, as recorded in the county file) and, where the November 2026 general elected someone else, that
 * person from 2027-01-01 (from ./roster.json, the state's results).
 *
 * THE SHAPE is the existing Indiana counties' (Owen, Jackson, Morgan, Monroe — CA_0208 / CA_0232): one chamber
 * per seat, grouped by name_formal ('<C> County Board of Commissioners', '<C> County Council', '<C> County
 * Countywide Elected Officials'); commissioners, at-large council seats and officers on the county's G4020
 * outline (Indiana commissioners are elected county-wide from residency districts); district council seats on
 * the X0062 boundaries load-indiana-wayeo-council-boundaries.ts loaded (geo_id '18<fips3>0000N'). Titles,
 * normalized_position_name, description and policy_engagement_level are Owen County's, verbatim.
 *
 * WHAT THE GENERATOR REFUSES (exit 1, nothing written):
 *   - a county seat in roster.json that the county file does not seat, or the reverse;
 *   - a holder who is NOT the seat's last election winner, unless the county file says how they arrived
 *     ("how": "appointed" — Indiana fills a vacancy by party caucus) and quotes the evidence ("quote");
 *   - a 2026 winner whose identity with the holder is ambiguous (same surname, different first name).
 * Every same-person decision it makes is printed into the migration header, for review.
 *
 * IDS are deterministic (a SHA-1 name-based UUID of '<fips>|<role>|<key>'), so regenerating a file yields
 * the same ids and the migration stays idempotent. Party is never stored (CC_0527 convention).
 *
 * Usage (from backend/): node data/in-county-deep-dive/gen-migration.mjs CC_0540 data/in-county-deep-dive/counties/18057-hamilton.json
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const BACKEND = join(HERE, '..', '..');
const [slot, ...files] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!/^CC_\d{4}$/.test(slot ?? '') || !files.length) { console.error('usage: gen-migration.mjs CC_NNNN <county.json>...'); process.exit(2); }
const die = (m) => { console.error(`❌ ${m}`); process.exit(1); };

const roster = JSON.parse(readFileSync(join(HERE, 'roster.json'), 'utf8'));
const template = readFileSync(join(BACKEND, 'migrations', '_templates', 'office_terms_incumbency_guard.sql'), 'utf8');
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) die(`template: cannot find ${a}`); return s.slice(i, j + b.length); };
const PLAN = `${slot.toLowerCase()}_plan`;
const blockA = (decision) => between(template, '-- ▼▼ BLOCK A', '-- ▲▲ END OF BLOCK A ▲▲')
  .replace(/^-- @incumbency-decision:.*$/m, `-- @incumbency-decision: gated — ${decision}`)
  .replace('FROM my_plan);   -- ⚠ REPLACE with your plan table', `FROM ${PLAN});`);
const blockB = between(template, '-- ▼▼ BLOCK B', '-- ▲▲ END OF BLOCK B ▲▲').replace('FROM my_plan;   -- ⚠ REPLACE with your plan table', `FROM ${PLAN};`);
if (/my_plan/.test(blockA('x') + blockB)) die('template: a my_plan reference was not replaced');

const uid = (key) => {
  const h = createHash('sha1').update(`ev-accounts|in-county-deep-dive|${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const q = (s) => (s == null ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`);
const arr = (a) => `ARRAY[${(a ?? []).map(q).join(', ')}]::text[]`;

/** Owen County's office text, verbatim. */
const KIND = {
  assessor:   { title: 'Assessor', npn: 'County Assessor//Property Appraiser', pel: 'none', desc: 'The County Assessor or County Appraiser is responsible for determining the value of property within the county.' },
  auditor:    { title: 'Auditor', npn: 'County Auditor', pel: 'none', desc: 'The County Auditor is the chief accountant for the county. County Auditor duties include preparing and administering accounting records for county funds, overseeing audits of county departments, and regulating the budget.' },
  clerk:      { title: 'Circuit Court Clerk', npn: 'County Court Clerk', pel: 'none', desc: 'The County Court Clerk is responsible for maintaining court records, authenticating court orders and judgements, and administering oaths to witnesses and jurors.' },
  coroner:    { title: 'Coroner', npn: 'County Coroner//Medical Examiner', pel: 'none', desc: 'The County Coroner or Medical Examiner is responsible for inquiring into the cause and manner of death of a citizen in their jurisdiction. The County Coroner or Medical Examiner is also responsible for completing test results, documenting evidence, completing autopsies, and providing testimonies.' },
  prosecutor: { title: 'Prosecuting Attorney', npn: 'District Attorney', pel: 'full', desc: 'The District Attorney is the chief legal representative of the district.' },
  recorder:   { title: 'Recorder', npn: 'County Recorder//Register of Deeds//Register of Mesne Conveyance', pel: 'none', desc: 'The County Recorder, Register of Deeds, or Register of Mesne Conveyance is the officer responsible for keeping records of vital statistics, notarized deeds of trust, and other deeds affecting real property.' },
  sheriff:    { title: 'Sheriff', npn: 'County Sheriff', pel: 'full', desc: 'The County Sheriff is the chief law enforcement official of the county and is responsible for ensuring that all local, state, and federal laws are followed.' },
  surveyor:   { title: 'Surveyor', npn: 'County Surveyor', pel: 'none', desc: 'The County Surveyor is responsible for administering the county land survey records, re-establishing and maintaining the official government survey monuments, and reviewing property boundaries surveys and subdivision plans.' },
  treasurer:  { title: 'Treasurer', npn: 'County Treasurer//Finance Officer', pel: 'none', desc: 'The County Treasurer or Finance Officer is responsible for the safekeeping of public funds as well as receiving and distributing the revenue and public funds of the county. The County Treasurer or Finance Officer oversees the financial and budgetary administration ensuring regulation is followed in accounting matters as well as county purchasing.' },
  commissioner: { npn: 'County Legislature//Executive Board', pel: 'full', desc: 'The County Legislature or Executive Board is the governing body of the county and exercises broad policy-making authority. The Board is charged with implementing policy and overseeing the county budget process and allocation.' },
  council:      { npn: 'County Legislative Fiscal Authority Board', pel: 'full', desc: "The County Legislative Fiscal Authority Board is responsible for evaluating the county government's expenditure and tax policy. Typically, the council does not have the ability to set policy, but rather provides advice to the government and public on the economic effects of government budgets and policy proposals." },
};
const OFFICERS = ['auditor', 'clerk', 'recorder', 'treasurer', 'sheriff', 'coroner', 'surveyor', 'assessor', 'prosecutor'];

/** Name identity: surname (suffix and punctuation stripped) equal, and first names equal or one a prefix of the other. */
const SUFFIX = /\b(jr|sr|ii|iii|iv)\b\.?/gi;
const parts = (n) => {
  const s = n.replace(/\([^)]*\)/g, ' ').replace(/"[^"]*"/g, ' ').replace(SUFFIX, ' ').replace(/[.,]/g, ' ').toLowerCase().split(/\s+/).filter(Boolean);
  return { first: s[0] ?? '', last: s[s.length - 1] ?? '' };
};
const nick = (n) => (n.match(/\(([^)]+)\)|"([^"]+)"/)?.slice(1).find(Boolean) ?? '').toLowerCase();
// 🔴 Two DIFFERENT generational suffixes are two people. Stripping the suffix before comparing put Dearborn County's
// surveyor "Dennis A. Kraus Jr." on his father "Dennis Kraus Sr."'s council row (repaired by CC_0550). A name with no
// suffix still matches either, because sources drop it freely.
const suffixOf = (n) => (n.match(/\b(jr|sr|ii|iii|iv)\b/i)?.[1] ?? '').toLowerCase();
function sameName(a, b) {
  const x = parts(a), y = parts(b);
  if (x.last !== y.last) return false;
  if (suffixOf(a) && suffixOf(b) && suffixOf(a) !== suffixOf(b)) return false;
  const firsts = (n, p) => [p.first, nick(n)].filter(Boolean);
  return firsts(a, x).some((f) => firsts(b, y).some((g) => f === g || f.startsWith(g) || g.startsWith(f)));
}
// The main name's suffix rules over its alternates: "Dennis Kraus Sr." also listed a suffix-free "Dennis A Kraus",
// which on its own would still have matched "Dennis A. Kraus Jr.".
const isPerson = (holder, alts, name) =>
  !(suffixOf(holder) && suffixOf(name) && suffixOf(holder) !== suffixOf(name))
  && [holder, ...(alts ?? [])].some((h) => sameName(h, name));

/** Several counties report names to the state in capitals ('KYLE S NELSON'). Title-case a name with no lower-case
 *  letter: each word and each hyphen/apostrophe part capitalised, 'Mc' + capital, Roman numerals kept, JR/SR -> Jr./Sr. */
function nameCase(n) {
  const s = n.trim().replace(/\s+/g, ' ');
  if (/[a-z]/.test(s)) return s;
  return s.toLowerCase().replace(/[a-z]+/g, (w) => {
    if (/^(ii|iii|iv)$/.test(w)) return w.toUpperCase();
    if (/^(jr|sr)$/.test(w)) return w[0].toUpperCase() + w[1];
    if (/^mc[a-z]/.test(w)) return 'Mc' + w[2].toUpperCase() + w.slice(3);
    return w[0].toUpperCase() + w.slice(1);
  }).replace(/\b(Jr|Sr)\b(?!\.)/g, '$1.');
}
for (const r of roster) for (const k of ['elected_holder', 'incoming_2027', 'lost_2026']) for (const p of r[k] ?? []) p.name = nameCase(p.name);
const sameText = (a, b) => a.toLowerCase().replace(/[^a-z]/g, '') === b.toLowerCase().replace(/[^a-z]/g, '');
const splitName = (full) => {
  const clean = full.replace(SUFFIX, '').replace(/,\s*$/, '').replace(/\s+,/g, ',').replace(/,$/, '').trim().replace(/,$/, '');
  const w = clean.replace(/,/g, '').split(/\s+/);
  return { first: w[0], last: w[w.length - 1] };
};

const out = { header: [], pre: [], gov: [], chambers: [], districts: [], offices: [], people: [], terms: [], seat: [], post: [], plan: new Set(), namesakes: [], existing: [], names: [] };
const names = [];
for (const file of files) {
  const c = JSON.parse(readFileSync(file, 'utf8'));
  const C = c.county, fips = c.fips, fips3 = fips.slice(2);
  names.push(C.toLowerCase().replace(/[^a-z]+/g, '_'));
  const govId = uid(`${fips}|government`);
  const ocd = `ocd-division/country:us/state:in/county:${C.toLowerCase().replace(/^de kalb$/, 'dekalb').replace(/ /g, '_')}`;
  const want = roster.filter((r) => r.fips === fips);
  if (!want.length) die(`${C}: no roster rows for ${fips}`);
  const decisions = [];
  for (const x of c.namesakes ?? []) { if (!x.id || !x.name || !x.why) die(`${C}: a namesake entry needs id, name and why`); out.namesakes.push(x); decisions.push(`namesake: ${x.name} (${x.id}) is a different person — ${x.why}`); }

  // Every roster seat is seated, and every seated seat is in the roster.
  const atLarge = c.seats.filter((s) => s.kind === 'council' && s.district === 'At Large');
  // "omit": a seat no county page names a holder for. It is NOT created — an office with no holder is neither a
  // guess nor a vacancy, and creating it would assert one or the other. The reason goes in the header.
  for (const o of c.omit ?? []) {
    if (!o.kind || !o.why) die(`${C}: an omit entry needs kind and why`);
    decisions.push(`OMITTED ${o.kind} ${o.district ?? ''}: not created — ${o.why}`);
  }
  const omitted = (r) => (c.omit ?? []).filter((o) => o.kind === r.kind && (o.district ?? '') === r.district).length;
  for (const r of want) {
    const n = c.seats.filter((s) => s.kind === r.kind && (s.district ?? '') === r.district).length;
    const need = (r.kind === 'council' && r.district === 'At Large' ? 3 : 1) - omitted(r);
    if (n !== need) die(`${C}: roster seat ${r.kind} ${r.district || ''} is seated ${n} time(s) in ${basename(file)}, expected ${need}`);
  }
  for (const s of c.seats) {
    if (!want.some((r) => r.kind === s.kind && r.district === (s.district ?? ''))) die(`${C}: ${s.kind} ${s.district ?? ''} is not a seat in roster.json`);
  }
  const wantAtLarge = (want.some((r) => r.kind === 'council' && r.district === 'At Large') ? 3 : 0)   // St. Joseph: none
    - (c.omit ?? []).filter((o) => o.kind === 'council' && o.district === 'At Large').length;
  if (atLarge.length !== wantAtLarge) die(`${C}: ${atLarge.length} at-large seats, expected ${wantAtLarge}`);

  out.pre.push(`  -- ${C}
  SELECT count(*) INTO n FROM essentials.governments WHERE (state = 'IN' AND geo_id = '${fips}') AND id <> '${govId}';
  IF n <> 0 THEN RAISE EXCEPTION '${slot} pre: another government holds ${C} County (${fips})'; END IF;
  SELECT count(*) INTO n FROM essentials.geofence_boundaries WHERE mtfcc = 'G4020' AND geo_id = '${fips}';
  IF n <> 1 THEN RAISE EXCEPTION '${slot} pre: ${C} County outline ${fips}/G4020: % row(s)', n; END IF;
  SELECT count(*) INTO n FROM essentials.geofence_boundaries WHERE mtfcc = 'X0062' AND geo_id LIKE '${fips}0000_';
  IF n <> ${want.filter((r) => r.kind === 'council' && r.district !== 'At Large').length} THEN RAISE EXCEPTION '${slot} pre: ${C} council boundaries (X0062): % — run load-indiana-wayeo-council-boundaries.ts', n; END IF;`);
  out.gov.push(`  ('${govId}'::uuid, ${q(`${C} County, Indiana, US`)}, '${fips}')`);

  const officeRows = [];   // for post-verify
  const people = new Map(); // normalized key -> {id, full, alts}
  // 🔴 TWO DEFECTS FIXED AFTER THE RUN (CC_0549 repaired the data they made):
  //   1. The match was ONE-WAY: a new name was compared with an earlier person's name and alts, never with the new
  //      person's OWN alts. St. Joseph's commissioner winner "Bill Redman" was met first; the sheriff holder "William
  //      Redman" (alt "Bill Redman") came second and became a second row. Both directions are compared now.
  //   2. Any two matching names in a county were one person. That is right for "holds X today, won Y for 2027" and
  //      WRONG for two different 2026 winners: Delaware County elected a Republican David Williams to council D1 and a
  //      Democrat David Williams as sheriff, and both seats landed on one row. A second 2026 win now stops the run.
  const person = (full, alts, src, existingId, win2026) => {
    for (const p of people.values()) {
      if (!(isPerson(p.full, p.alts, full) || (alts ?? []).some((a) => isPerson(p.full, p.alts, a)))) continue;
      if (win2026 && p.win2026) die(`${C}: "${full}" would win two 2026 seats (${p.win2026} and ${win2026}) as one person — two winners of one election are two people unless a source says otherwise`);
      p.alts = [...new Set([...p.alts, ...(alts ?? [])])];
      if (win2026) p.win2026 = win2026;
      return p;
    }
    // existing_id: this person is ALREADY a politician row (e.g. a sitting officeholder who ran for another seat). Reuse it;
    // the INSERT below skips an existing id, and a precondition asserts the row still carries this name.
    const p = { id: existingId ?? uid(`${fips}|person|${full.toLowerCase()}`), full, alts: [...(alts ?? [])], src, existing: !!existingId, win2026 };
    if (existingId) out.existing.push({ id: existingId, name: full });
    people.set(full.toLowerCase(), p); return p;
  };

  let atIdx = 0;
  for (const s of c.seats) {
    const r = want.find((x) => x.kind === s.kind && x.district === (s.district ?? ''));
    const k = KIND[s.kind];
    let chamber, nf, title, dLabel, dId, mtfcc, geo, dKey;
    const dn = s.district;
    if (s.kind === 'commissioner') {
      title = chamber = `Commission - District ${dn}`; nf = `${C} County Board of Commissioners`;
      dLabel = `District ${dn}`; dId = dn; mtfcc = 'G4020'; geo = fips; dKey = `commission|${dn}`;
    } else if (s.kind === 'council' && s.district === 'At Large') {
      title = chamber = 'Council - At Large'; nf = `${C} County Council`;
      dLabel = 'At-Large'; dId = 'At Large'; mtfcc = 'G4020'; geo = fips; dKey = 'council|at-large';
    } else if (s.kind === 'council') {
      // A county that names its districts by letter (St. Joseph A-I) maps each to the X0062 number in "council_map",
      // taken from the state layer's own CountyCouncil field; the title keeps the county's letter.
      const num = /^\d$/.test(s.district) ? s.district : c.council_map?.[s.district];
      if (!num || !/^\d$/.test(num)) die(`${C}: council district ${s.district} is not a digit and "council_map" does not map it to an X0062 number`);
      title = chamber = `Council - District ${s.district}`; nf = `${C} County Council`;
      dLabel = `District ${s.district}`; dId = s.district; mtfcc = 'X0062'; geo = `${fips}0000${num}`; dKey = `council|${s.district}`;
    } else {
      title = chamber = k.title; nf = `${C} County Countywide Elected Officials`;
      dLabel = `${C} County ${k.title}`; dId = ''; mtfcc = 'G4020'; geo = fips; dKey = `officer|${s.kind}`;
    }
    const chamberId = uid(`${fips}|chamber|${chamber}`);
    const districtId = uid(`${fips}|district|${dKey}`);
    const officeId = uid(`${fips}|office|${s.kind}|${s.district ?? ''}|${s.district === 'At Large' ? ++atIdx : 0}`);
    if (!out.chambers.some((x) => x.includes(chamberId))) out.chambers.push(`  ('${chamberId}'::uuid, '${govId}'::uuid, ${q(chamber)}, ${q(nf)}, '${k.pel}')`);
    if (!out.districts.some((x) => x.includes(districtId))) {
      out.districts.push(`  ('${districtId}'::uuid, ${q(dLabel)}, ${q(dId)}, ${s.district === 'At Large' ? 3 : 1}, '${mtfcc}', '${geo}', ${q(ocd)})`);
    }
    out.offices.push(`  ('${officeId}'::uuid, '${chamberId}'::uuid, '${districtId}'::uuid, ${q(title)}, ${s.district === 'At Large' ? 3 : 1}, ${q(k.npn)}, ${q(k.desc)})`);

    // Today's holder: must be the last winner, or explain how they arrived.
    const elected = r.elected_holder ?? [];
    const wasElected = elected.some((w) => isPerson(s.holder, s.alt, w.name));
    if (!wasElected && !s.how) die(`${C} ${s.kind} ${s.district ?? ''}: holder ${s.holder} is not the ${r.elected_year} winner (${elected.map((w) => w.name).join(' / ')}); add "how" and "quote"`);
    if (!wasElected && !s.quote) die(`${C} ${s.kind} ${s.district ?? ''}: "how": ${s.how} needs a "quote"`);
    const how = s.how ?? 'elected';
    const hp = person(s.holder, [...(s.alt ?? []), ...elected.filter((w) => isPerson(s.holder, s.alt, w.name) && w.name !== s.holder).map((w) => w.name.trim())], c.sources[s.src], s.existing_id);
    out.plan.add(hp.id);
    decisions.push(`${(s.kind + ' ' + (s.district ?? '')).trim()}: ${s.holder} — ${wasElected ? `the ${r.elected_year} winner` : `NOT the ${r.elected_year} winner (${elected.map((w) => w.name).join(' / ')}); ${how}: ${s.quote}`}`);
    const src = `${c.website.replace(/^https?:\/\//, '')} (read ${c.read}): ${c.sources[s.src]}${s.quote ? `; ${s.quote}` : ''}.${wasElected ? ` Elected ${r.elected_year} (Indiana Election Division, certified).` : ''} Start of tenure not dated. (${slot})`;
    // A start date only when the county's own page states one ("start" + "start_quote"); otherwise open-ended, 'unknown'.
    if (s.start && (!/^\d{4}-\d{2}-\d{2}$/.test(s.start) || !s.start_quote)) die(`${C} ${s.kind}: "start" must be YYYY-MM-DD with a "start_quote"`);
    const termSrc = s.start ? src.replace('Start of tenure not dated.', `Term start from the county page: ${s.start_quote}.`) : src;
    out.terms.push(`  ('${officeId}'::uuid, '${hp.id}'::uuid, ${s.start ? `DATE '${s.start}'` : 'NULL::date'}, '${s.start ? 'day' : 'unknown'}', ${q(how)}, ${q(termSrc)})`);

    // January 2027: the 2026 winner, if someone else.
    let next = null;
    if (r.incoming_2027 && s.district !== 'At Large') {
      if (r.incoming_2027.length !== 1) die(`${C} ${s.kind} ${s.district}: ${r.incoming_2027.length} 2026 winners`);
      const w = r.incoming_2027[0];
      const surnameOnly = parts(w.name).last === parts(s.holder).last && !isPerson(s.holder, s.alt, w.name);
      // "incoming_same_person": true|false settles a surname-only match by hand, with "incoming_note" saying why.
      if (surnameOnly && typeof s.incoming_same_person !== 'boolean') die(`${C} ${s.kind} ${s.district ?? ''}: 2026 winner ${w.name} shares a surname with holder ${s.holder} — decide by hand (incoming_same_person)`);
      if (surnameOnly) decisions.push(`  2026 winner ${w.name} vs holder ${s.holder}: decided by hand, ${s.incoming_same_person ? 'SAME' : 'DIFFERENT'} person — ${s.incoming_note ?? '(no note)'}`);
      if (s.incoming_same_person === true || (s.incoming_same_person !== false && isPerson(s.holder, s.alt, w.name))) {
        decisions.push(`  2026: ${w.name} re-elected — same holder, nothing written`);
        if (!hp.alts.some((a) => sameText(a, w.name)) && !sameText(w.name, hp.full)) hp.alts.push(w.name);
      } else {
        const np = person(w.name.trim().replace(/\s+/g, ' '), [], 'Indiana Election Division, 2026 general', undefined, `${s.kind} ${s.district ?? ''}`.trim());
        out.plan.add(np.id);
        const lost = (r.lost_2026 ?? []).some((l) => isPerson(s.holder, s.alt, l.name));
        const votes = `${w.name.trim()} ${w.votes.toLocaleString('en-US')}` + ((r.lost_2026 ?? []).length ? `, ${(r.lost_2026).map((l) => `${l.name.trim()} ${l.votes.toLocaleString('en-US')}`).join(', ')}` : ' (unopposed)');
        out.seat.push(`SELECT essentials.seat_officeholder('${officeId}'::uuid, '${np.id}'::uuid, DATE '2027-01-01',
  ${q(`Elected 2026-11-03, ${r.title_2026}: ${votes} (Indiana Election Division results site, read ${c.read}; the state site reads certified=F). Indiana county officers take office on January 1 after the election. (${slot})`)},
  'elected', 'day', '${lost ? 'defeated' : 'term_expired'}', false);`);
        decisions.push(`  2026: ${w.name.trim()} elected — seated 2027-01-01; ${s.holder} ${lost ? 'lost (defeated)' : 'was not on the ballot (term_expired)'}`);
        next = np.full;
      }
    }
    officeRows.push({ officeId, title, chamberId, holder: hp.full, next, mtfcc, geo });
  }

  for (const p of people.values()) {
    const { first, last } = splitName(p.full);
    out.names.push({ first, last });
    out.people.push(`  ('${p.id}'::uuid, ${q(p.full)}, ${q(first)}, ${q(last)}, ${arr(p.alts.filter((a, i, all) => !sameText(a, p.full) && all.findIndex((b) => sameText(a, b)) === i))}, ${q(`${p.src} (${slot}, ${C} County IN)`)})`);
  }

  out.header.push(`-- ${C} County (${fips}) — ${c.website}, read ${c.read}. ${officeRows.length} offices.\n` +
    Object.entries(c.sources).map(([k, v]) => `--   ${k}: ${v}`).join('\n') + '\n' + decisions.map((d) => `--   ${d}`).join('\n'));

  const nDistrictSeats = officeRows.filter((o) => o.mtfcc === 'X0062').length;
  if (!nDistrictSeats) die(`${C}: no council district seat is seated, so the reach test has no district to stand in`);
  out.post.push(`  -- ${C}: every office holds today the person the county lists; the queued successor is the 2026 winner
  SELECT string_agg(v.title || ' -> ' || coalesce(p.full_name, 'NULL') || ' / next ' || coalesce(np.full_name, '-'), '; ') INTO bad
    FROM (VALUES
${officeRows.map((o) => `      ('${o.officeId}'::uuid, ${q(o.title)}, ${q(o.holder)}, ${q(o.next)}, '${o.chamberId}'::uuid)`).join(',\n')}
    ) AS v(id, title, holder, nxt, chamber)
    LEFT JOIN essentials.offices o ON o.id = v.id
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
    LEFT JOIN essentials.office_next_term ont ON ont.office_id = o.id
    LEFT JOIN essentials.politicians np ON np.id = ont.politician_id
   WHERE o.id IS NULL OR o.title <> v.title OR o.chamber_id <> v.chamber
      OR p.full_name IS DISTINCT FROM v.holder OR np.full_name IS DISTINCT FROM v.nxt
      OR (v.nxt IS NOT NULL AND ont.term_start <> DATE '2027-01-01');
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot} post: ${C} office/holder mismatch: %', bad; END IF;
  SELECT count(*) INTO n FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id WHERE ch.government_id = '${govId}';
  IF n <> ${officeRows.length} THEN RAISE EXCEPTION '${slot} post: ${C} has % offices, expected ${officeRows.length}', n; END IF;
  -- a point inside council District 1 reaches every county-wide office and exactly one district seat
  SELECT count(DISTINCT o.id), count(DISTINCT o.id) FILTER (WHERE d.mtfcc = 'X0062') INTO n, m
    FROM essentials.geofence_boundaries gb
    JOIN essentials.districts d ON d.geo_id = gb.geo_id AND d.mtfcc = gb.mtfcc
    JOIN essentials.offices o ON o.district_id = d.id
    JOIN essentials.chambers ch ON ch.id = o.chamber_id AND ch.government_id = '${govId}'
   WHERE public.ST_Covers(gb.geometry, (SELECT public.ST_PointOnSurface(geometry) FROM essentials.geofence_boundaries
                                          WHERE mtfcc = 'X0062' AND geo_id = '${officeRows.find((o) => o.mtfcc === 'X0062')?.geo ?? fips + '00001'}'));
  IF n <> ${officeRows.length - nDistrictSeats + 1} OR m <> 1 THEN RAISE EXCEPTION '${slot} post: ${C} District 1 point reaches % offices (% district seats), expected ${officeRows.length - nDistrictSeats + 1} (1)', n, m; END IF;`);
}

const tag = names.join('_');
const path = join(BACKEND, 'migrations', `${slot}_in_county_rosters_${tag}.sql`);
if (existsSync(path) && !process.argv.includes('--force')) die(`${path} exists (pass --force to regenerate)`);
const sql = `-- ${slot}_in_county_rosters_${tag}.sql
-- ${slot}: Indiana county deep dive — county governments, every elected county office, today's holder, and the
-- November 2026 winner from 2027-01-01 where the seat changes hands. GENERATED by
-- backend/data/in-county-deep-dive/gen-migration.mjs from ${files.map((f) => basename(f)).join(', ')} and roster.json;
-- edit the county file and regenerate rather than editing this SQL.
--
-- SOURCES. Today's holders: each county's own pages (quoted per county below), and for prosecutors the Indiana
-- Prosecuting Attorneys Council's statewide list (in.gov/ipac/find-your-prosecutor). Each holder is checked
-- against the seat's last election (Indiana Election Division, certified 2022 and 2024 results,
-- enr.indianavoters.in.gov/archive/<year>General); a holder who is not that winner carries the evidence of how
-- they arrived. Incoming holders: the 2026 general results (enr.indianavoters.in.gov/site, read ${JSON.parse(readFileSync(files[0], 'utf8')).read};
-- the state site reads certified=F, the counties have certified). Indiana county officers' terms begin January 1
-- after the election, so the successor's term starts 2027-01-01 and seat_officeholder closes the holder's at
-- 2026-12-31.
-- DATES. Today's holders are open-ended with start_precision 'unknown' (a roster says who sits, not since when).
-- PARTY is never stored. IDS are deterministic name-based UUIDs; the file is idempotent.
-- 🔴 OVERWRITTEN VALUES: none — every row is new (the preconditions refuse an existing county government).
--
${out.header.join('\n--\n')}
--
-- Apply with: node scripts/apply-migration-file.mjs migrations/${slot}_in_county_rosters_${tag}.sql
BEGIN;

-- ─── 0. Preconditions ───
DO $$
DECLARE n int;
BEGIN
${out.pre.join('\n')}
  -- 🔴 NAMESAKES: no ACTIVE politician outside this file carries one of these names. A match is not an identity
  --    (backend/migrations/CLAUDE.md "Namesakes reach production"); resolve it in the county file first.
  SELECT count(*) INTO n FROM essentials.politicians p
   WHERE p.is_active AND (lower(p.full_name) IN (SELECT lower(x) FROM (VALUES ${[...out.people].map((r) => `(${r.match(/'[0-9a-f-]{36}'::uuid, ('(?:[^']|'')*')/)[1]})`).join(', ')}) AS v(x))
          -- the duplicate-name trigger ignores middle initials; so does this (first + last name)
          OR (lower(p.first_name), lower(p.last_name)) IN (SELECT lower(f), lower(l) FROM (VALUES ${out.names.map((x) => `(${q(x.first)}, ${q(x.last)})`).join(', ')}) AS w(f, l)))
     AND p.id NOT IN (${[...out.plan, ...out.namesakes.map((x) => x.id)].map((id) => `'${id}'::uuid`).join(', ')});
  IF n <> 0 THEN RAISE EXCEPTION '${slot} pre: % active politician(s) elsewhere share a name with this file — check them before seating', n; END IF;
${out.namesakes.map((x) => `  -- known namesake, a different person: ${x.why}
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '${x.id}'::uuid AND full_name = ${q(x.name)};
  IF n <> 1 THEN RAISE EXCEPTION '${slot} pre: the recorded namesake ${x.id} no longer reads ${x.name.replace(/'/g, "''")} — re-check it'; END IF;`).join('\n')}
${out.existing.map((x) => `  -- reused person (existing_id): the SAME person as an existing row
  SELECT count(*) INTO n FROM essentials.politicians WHERE id = '${x.id}'::uuid AND is_active AND full_name = ${q(x.name)};
  IF n <> 1 THEN RAISE EXCEPTION '${slot} pre: existing person ${x.id} is not an active row named ${x.name.replace(/'/g, "''")}'; END IF;`).join('\n')}
END $$;

-- ─── 1. Governments, chambers, districts, offices ───
INSERT INTO essentials.governments (id, name, type, state, city, geo_id, mtfcc)
SELECT v.id, v.name, 'County', 'IN', NULL, v.geo, 'G4020' FROM (VALUES
${out.gov.join(',\n')}
) AS v(id, name, geo) WHERE NOT EXISTS (SELECT 1 FROM essentials.governments g WHERE g.id = v.id);

INSERT INTO essentials.chambers (id, government_id, name, name_formal, official_count, policy_engagement_level)
SELECT v.id, v.gov, v.name, v.nf, 0, v.pel::essentials.policy_engagement_level FROM (VALUES
${out.chambers.join(',\n')}
) AS v(id, gov, name, nf, pel) WHERE NOT EXISTS (SELECT 1 FROM essentials.chambers c WHERE c.id = v.id);

INSERT INTO essentials.districts (id, label, district_type, district_id, state, num_officials, mtfcc, geo_id,
                                  is_judicial, has_unknown_boundaries, retention, representation_basis, ocd_id)
SELECT v.id, v.label, 'COUNTY', v.did, 'IN', v.n, v.mtfcc, v.geo, false, false, false, 'residency', v.ocd FROM (VALUES
${out.districts.join(',\n')}
) AS v(id, label, did, n, mtfcc, geo, ocd) WHERE NOT EXISTS (SELECT 1 FROM essentials.districts d WHERE d.id = v.id);

INSERT INTO essentials.offices (id, chamber_id, district_id, title, representing_state, seats, normalized_position_name, description,
                                partisan_type, is_appointed_position, is_vacant, faces_retention_vote, voting_powers)
SELECT v.id, v.ch, v.d, v.title, 'IN', v.seats, v.npn, v.descr, 'partisan', false, false, false, 'full' FROM (VALUES
${out.offices.join(',\n')}
) AS v(id, ch, d, title, seats, npn, descr) WHERE NOT EXISTS (SELECT 1 FROM essentials.offices o WHERE o.id = v.id);

-- ─── 2. People ───
${out.namesakes.length ? `-- Recorded namesakes above are different people (checked by id in the preconditions), so the duplicate-name trigger
-- is told so, for this transaction only.
SET LOCAL essentials.allow_duplicate_name = 'on';
` : ''}INSERT INTO essentials.politicians (id, full_name, first_name, last_name, alternate_names, is_active, source)
SELECT v.id, v.fullname, v.first, v.last, v.alts, true, v.src FROM (VALUES
${out.people.join(',\n')}
) AS v(id, fullname, first, last, alts, src) WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = v.id);

CREATE TEMP TABLE ${PLAN} ON COMMIT DROP AS
SELECT unnest(ARRAY[${[...out.plan].map((id) => `'${id}'`).join(',')}]::uuid[]) AS politician_id;

${blockA(`opens ${out.terms.length} undated terms on brand-new offices and queues ${out.seat.length} January 2027 successors; every office is created here, so no race row can reference it`)}

-- ─── 3. Terms ───
INSERT INTO essentials.office_terms (office_id, politician_id, term_start, start_precision, how_started, source)
SELECT v.oid, v.pid, v.ts, v.prec, v.how, v.src FROM (VALUES
${out.terms.join(',\n')}
) AS v(oid, pid, ts, prec, how, src) WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = v.oid AND t.politician_id = v.pid);

${out.seat.join('\n\n')}

${blockB}

-- ─── 4. Post-verify ───
DO $$
DECLARE n int; m int; bad text;
BEGIN
${out.post.join('\n\n')}
  RAISE NOTICE '${slot} OK: ${names.length} county government(s), ${out.offices.length} offices, ${out.terms.length} seated today, ${out.seat.length} queued for 2027-01-01';
END $$;

COMMIT;
`;
writeFileSync(path, sql);
console.log(`wrote ${path}\n  ${out.offices.length} offices, ${out.people.length} people, ${out.terms.length} current terms, ${out.seat.length} January 2027 successors`);
console.log(out.header.join('\n'));
