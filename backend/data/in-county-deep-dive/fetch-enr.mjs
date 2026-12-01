#!/usr/bin/env node
/**
 * fetch-enr.mjs — download Indiana's county-office general-election results (2022, 2024, 2026) from the
 * Election Division's results sites into ./enr/<year>/OffCatC_<id>.json, plus each site's settings and
 * office-category index. Read-only against the state; writes only to this directory.
 *
 *   2022  https://enr.indianavoters.in.gov/archive/2022General/   (certified)
 *   2024  https://enr.indianavoters.in.gov/archive/2024General/   (certified)
 *   2026  https://enr.indianavoters.in.gov/site/                   (live site; check settings.Certified)
 *
 * Each site names its data files with a version suffix taken from settings.VersionType ("A" on the two
 * archives, "B" on the live site when read 2026-11-28) — a file asked for without it is a 404 blob error.
 *
 * Usage: node data/in-county-deep-dive/fetch-enr.mjs        (from backend/)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SITES = {
  2022: 'https://enr.indianavoters.in.gov/archive/2022General',
  2024: 'https://enr.indianavoters.in.gov/archive/2024General',
  2026: 'https://enr.indianavoters.in.gov/site',
};
/** County-level offices, by category NAME (ids are re-checked against each year's index). */
const WANTED = new Set([
  'County Commissioner', 'County Council Member', 'County Auditor', 'County Recorder', 'County Treasurer',
  'County Sheriff', 'County Coroner', 'County Surveyor', 'County Assessor', 'Clerk of the Circuit Court',
  'Prosecuting Attorney',
]);

async function getJson(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const text = (await r.text()).replace(/^﻿/, '');
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}: ${text.slice(0, 120)}`);
  let j;
  try { j = JSON.parse(text); } catch { throw new Error(`${url}: HTTP ${r.status} but not JSON (${text.length} bytes)`); }
  return { j: j.Root ?? j, text };
}

for (const [year, base] of Object.entries(SITES)) {
  const dir = join(HERE, 'enr', year);
  mkdirSync(dir, { recursive: true });
  const { j: settings, text: st } = await getJson(`${base}/data/settings.json`);
  writeFileSync(join(dir, 'settings.json'), st);
  const v = settings.VersionType;
  const { j: index, text: it } = await getJson(`${base}/data/statewideElectionsC_${v}.json`);
  writeFileSync(join(dir, 'statewideElectionsC.json'), it);
  const cats = [];
  for (const h of index.List) {
    const items = h.Items?.Item ? [].concat(h.Items.Item) : [];
    for (const i of items) if (WANTED.has(i.OFFICE_CATEGORY_NAME)) cats.push(i);
  }
  const missing = [...WANTED].filter((w) => !cats.some((c) => c.OFFICE_CATEGORY_NAME === w));
  console.log(`${year}: election ${settings.CurrentElection}, certified=${settings.Certified}, version ${v}; ` +
              `${cats.length} categories${missing.length ? `; not on this ballot: ${missing.join(', ')}` : ''}`);
  for (const c of cats) {
    const { j, text } = await getJson(`${base}/data/OffCatC_${c.OFFICECATEGORYID}_${v}.json`);
    writeFileSync(join(dir, `OffCatC_${c.OFFICECATEGORYID}.json`), text);
    const races = [].concat(j.StatewideSummary?.Race ?? []);
    console.log(`  ${c.OFFICECATEGORYID} ${c.OFFICE_CATEGORY_NAME.padEnd(28)} ${races.length} races`);
  }
}
