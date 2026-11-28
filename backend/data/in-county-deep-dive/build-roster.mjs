#!/usr/bin/env node
/**
 * build-roster.mjs — turn ./enr/<year>/OffCatC_*.json into ./roster.json: for every Indiana county (by FIPS)
 * and every elected county seat, who WON it in 2022 / 2024 (the term now running) and in 2026 (the term that
 * begins 2027-01-01), with party and the state's own race title.
 *
 * 🔴 AN ELECTION RESULT IS NOT A FACT ABOUT WHO HOLDS THE SEAT (backend/migrations/CLAUDE.md, "Sourcing a seat").
 *    This table is the EXPECTATION each county's own roster is checked against, never the seat itself:
 *    people resign, die and are replaced by caucus between elections. A 2022/2024 winner is "elected_holder";
 *    whether they still sit is settled per county, against the county's own page.
 *
 * Counties are keyed by the region's MAP_FIPS, never by parsing the race title — 7 auditor titles and
 * others carry no county name at all ("County Auditor"), and one 2022 assessor race is titled with the
 * candidate's own name.
 *
 * Usage: node data/in-county-deep-dive/build-roster.mjs   (from backend/)
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (p) => JSON.parse(readFileSync(p, 'utf8').replace(/^﻿/, '')).Root;

/** Category name -> our seat kind. Category ids differ between years (sheriff 1045 / 1046), names do not. */
const KIND = {
  'County Commissioner': 'commissioner', 'County Council Member': 'council', 'County Auditor': 'auditor',
  'County Recorder': 'recorder', 'County Treasurer': 'treasurer', 'County Sheriff': 'sheriff',
  'County Coroner': 'coroner', 'County Surveyor': 'surveyor', 'County Assessor': 'assessor',
  'Clerk of the Circuit Court': 'clerk', 'Prosecuting Attorney': 'prosecutor',
};

/** The district part of a commissioner / council title: '1'..'9', 'At Large', or a named district. */
function districtOf(kind, title) {
  if (kind !== 'commissioner' && kind !== 'council') return '';
  const t = title.replace(/\s+/g, ' ');
  if (/at[- ]?large/i.test(t)) return 'At Large';
  const m = /(?:District|Dist\.?)\s*#?\s*(\d+)/i.exec(t) ?? /(\d+)(?:st|nd|rd|th)\s+District/i.exec(t) ?? /^Dist\.?\s*(\d+)/i.exec(t);
  if (m) return String(Number(m[1]));
  // Named and lettered districts: 'District Northern', 'District Upper', 'District Center', St. Joseph's 'District A'..'I'.
  const named = /District\s+([A-Za-z]+)\s*$/i.exec(t) ?? /\b(?!County\b)([A-Za-z]+)\s+Dist(?:rict)?\b/i.exec(t);
  if (named) return named[1].replace(/^./, (c) => c.toUpperCase());
  return '?';
}

const roster = {}; // fips -> { county, seats: { key -> { kind, district, title{year}, won{year}: [...] } } }
const anomalies = [];
for (const year of ['2022', '2024', '2026']) {
  const dir = join(HERE, 'enr', year);
  for (const f of readdirSync(dir).filter((f) => f.startsWith('OffCatC_'))) {
    const j = read(join(dir, f));
    const kind = KIND[j.OfficeCategory.OFFICE_CATEGORY_NAME];
    if (!kind) throw new Error(`${year}/${f}: unknown category ${j.OfficeCategory.OFFICE_CATEGORY_NAME}`);
    for (const reg of [].concat(j.OfficeCategory.Regions?.Region ?? [])) {
      const fips = reg.MAP_FIPS;
      if (!/^18\d{3}$/.test(fips)) { anomalies.push(`${year} ${kind}: region FIPS ${fips} (${reg.MAP_JURISDICTION_NAME})`); continue; }
      const c = (roster[fips] ??= { county: reg.MAP_JURISDICTION_NAME, seats: {} });
      for (const race of [].concat(reg.RegionSummary?.Race ?? [])) {
        let district = districtOf(kind, race.OFFICE_TITLE);
        if (district === '?') anomalies.push(`${year} ${c.county} ${kind}: no district in title ${JSON.stringify(race.OFFICE_TITLE)}`);
        // A prosecutor's circuit can span counties; the race is listed under each — keep it per county.
        // A title with no district ('County Council Member') must not merge with its siblings: key it by the state's
        // OFFICEID, which is stable across a county's elections only by accident — such seats are matched by hand.
        // Hand corrections of the state's race titles, each a typo measured 2026-11-28 against the county's own district count.
        const FIX = {
          '18011|council|36': '3',   // Boone 2022 "Dist 36": Boone has four council districts; Kevin VanHorn holds District 3
          // Titles with NO district, keyed by the state's OFFICEID. Within a county the ids keep their order from 2022 to 2026
          // and the winners line up (Clinton D1 1689->1636 ... D4 1028->1023; Daviess Holder 1990->1914, Meredith 4770->4491).
          '18023|commissioner|?3244': '3', '18023|commissioner|?3098': '3',   // Clinton: the only district missing (1, 2 are titled)
          '18115|council|?3381': '2', '18115|council|?3242': '2',             // Ohio: the only council district missing (1, 3, 4 titled)
          '18115|council|?1723': 'At Large',                                  // Ohio 2024 'Ohio County Council', 3 seats
          '18115|commissioner|?2616': '2',                                    // Ohio 2024: the only commissioner district missing
          '18027|council|?5313': '3', '18027|council|?5009': '3',             // Daviess: Mike Myers's county profile: District 3
          // Daviess: no source states the other three districts; paired across years by id order, seated nowhere (omitted)
          '18027|council|?1990': 'unknown-a', '18027|council|?1914': 'unknown-a',
          '18027|council|?2870': 'unknown-b', '18027|council|?2748': 'unknown-b',
          '18027|council|?4770': 'unknown-c', '18027|council|?4491': 'unknown-c',
        };
        const fixed = FIX[`${fips}|${kind}|${district}`] ?? (district === '?' ? FIX[`${fips}|${kind}|?${race.OFFICEID}`] : undefined);
        if (fixed) { anomalies.push(`${year} ${c.county} ${kind}: district ${district === '?' ? '?' + race.OFFICEID : district} set to ${fixed}`); district = fixed; }
        const key = district === '?' ? `${kind}|?${race.OFFICEID}` : `${kind}|${district}`;
        const seat = (c.seats[key] ??= { kind, district, title: {}, seats: {}, won: {}, lost: {} });
        if (seat.title[year] && seat.title[year] !== race.OFFICE_TITLE) {
          anomalies.push(`${year} ${c.county} ${key}: two races map to one seat: ${JSON.stringify(seat.title[year])} / ${JSON.stringify(race.OFFICE_TITLE)}`);
        }
        seat.title[year] = race.OFFICE_TITLE;
        seat.seats[year] = Number(race.NumofSeats);
        const cands = [].concat(race.Candidates?.Candidate ?? []);
        let winners = cands.filter((x) => x.isWinner === 'T');
        // A district seat elects ONE (at-large: three). Several 2022 county files carry NumofSeats 7 or 9 on a district
        // race and flag two "winners" (St. Joseph A/B/E/H, Pulaski, Spencer, Washington) — measured 2026-11-28. Keep the
        // top vote-getter(s) among the flagged winners and record the correction; never silently.
        const seatsHere = kind === 'council' && district === 'At Large' ? 3 : (kind === 'commissioner' || kind === 'council') && district !== '?' && !key.includes('|?') ? 1 : Number(race.NumofSeats);
        if (winners.length !== seatsHere) {
          const pool = winners.length > seatsHere ? winners : cands;
          const kept = [...pool].sort((a, b) => Number(b.TOTAL) - Number(a.TOTAL)).slice(0, seatsHere);
          anomalies.push(`${year} ${c.county} ${key}: ${winners.length} flagged winner(s) for ${race.NumofSeats} stated seat(s) in ${JSON.stringify(race.OFFICE_TITLE)} — kept top ${seatsHere} by votes: ${kept.map((x) => `${x.NAME_ON_BALLOT} ${x.TOTAL}`).join(', ')}`);
          winners = kept;
        }
        const person = (x) => ({ name: x.NAME_ON_BALLOT, party: x.PARTY, votes: x.TOTAL });
        seat.won[year] = [...(seat.won[year] ?? []), ...winners.map(person)];
        seat.lost[year] = [...(seat.lost[year] ?? []), ...cands.filter((x) => x.isWinner !== 'T').map(person)];
      }
    }
  }
}

// Current term = the most recent of 2022 / 2024 that elected the seat; incoming = 2026.
const out = [];
for (const [fips, c] of Object.entries(roster).sort()) {
  for (const s of Object.values(c.seats)) {
    const lastYear = s.won['2024'] ? '2024' : s.won['2022'] ? '2022' : null;
    out.push({
      fips, county: c.county, kind: s.kind, district: s.district,
      elected_year: lastYear, elected_holder: lastYear ? s.won[lastYear] : [],
      incoming_2027: s.won['2026'] ?? null, lost_2026: s.lost['2026'] ?? [], title_2026: s.title['2026'] ?? null,
      title_elected: lastYear ? s.title[lastYear] : null,
    });
  }
}
writeFileSync(join(HERE, 'roster.json'), JSON.stringify(out, null, 1));
const counties = new Set(out.map((r) => r.fips));
const byKind = {};
for (const r of out) byKind[r.kind] = (byKind[r.kind] ?? 0) + (r.kind === 'council' && r.district === 'At Large' ? 3 : 1);
console.log(`${out.length} seats-rows across ${counties.size} counties; seats by kind (at-large counted as 3):`, byKind);
console.log(`seats never elected 2022/2024 in these files: ${out.filter((r) => !r.elected_year).length}`);
console.log(`\n${anomalies.length} anomalies:`);
for (const a of anomalies) console.log('  ' + a);
