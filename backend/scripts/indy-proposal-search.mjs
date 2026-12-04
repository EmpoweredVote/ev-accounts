#!/usr/bin/env node
/**
 * indy-proposal-search.mjs — keyword-search the Indianapolis council record and
 * print FULL proposal detail, for stance research.
 *
 * Why this exists, and why you must not read the search response directly:
 *
 *  🔴🔴 `indy_find_proposals` TRUNCATES `digest` to ~70 characters and appends
 *  " ...". Measured 2026-12-03: across all 381 proposals of 2025, not one
 *  returned digest contains the word "homeless" — yet proposal 19218's real
 *  digest is "approves an additional appropriation totaling $20,000,000 in the
 *  2025 Budget of the Departments of Metropolitan Development and Public Works
 *  and the Office of Public Health and Safety ... for the purpose of funding
 *  homelessness initiatives and the design of public infrastructure
 *  improvements". Scanning search results for a topic word finds NOTHING and
 *  looks like a clean negative result.
 *
 *  The `keywords` parameter, however, is matched SERVER-SIDE against the full
 *  text, so it finds what the response then hides. This script therefore always
 *  re-reads each hit through `indy_proposal_details`, which returns the digest
 *  in full.
 *
 *  🔴 `status` is NOT an outcome. 1,113 of 1,194 proposals read
 *  "Cancelled Business", including ones whose action_list says "Adopted 24-0-1".
 *  It is an agenda bucket. The outcome lives in `action_list` and nowhere else.
 *
 * Usage:
 *   node backend/scripts/indy-proposal-search.mjs --years 2024,2025,2026 \
 *     --keywords "homeless,encampment,mental health"
 *   node backend/scripts/indy-proposal-search.mjs --years 2025 --initiator "Office of the Mayor"
 *   node backend/scripts/indy-proposal-search.mjs --id 19218          # one proposal, in full
 *   node backend/scripts/indy-proposal-search.mjs --years 2026 --councillor Hart --full
 *
 * `--json <file>` also writes the full records for scripted use.
 */

import fs from 'node:fs';

const API = 'https://www.indy.gov/api/v1';
const UA = 'empowered-vote-research/1.0 (civic data; contact via empowered.vote)';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? fallback : v;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(endpoint, params) {
  const url = `${API}/${endpoint}?${new URLSearchParams(params)}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': UA },
        signal: AbortSignal.timeout(90_000),
      });
      const text = await res.text();
      if (!text.trim().startsWith('{')) throw new Error(`non-JSON (${res.status}): ${text.slice(0, 100)}`);
      return JSON.parse(text);
    } catch (err) {
      if (attempt === 3) {
        console.error(`FAIL ${url}: ${err.message}`);
        process.exit(1);
      }
      await sleep(1500 * attempt);
    }
  }
  return null;
}

async function details(id) {
  const j = await api('indy_proposal_details', { id });
  return j && j.data ? j.data : null;
}

function show(r) {
  const ord = r.ordinance_number ? `, Ordinance No. ${r.ordinance_number}` : '';
  const year = String(r.introduced || '').slice(0, 4);
  console.log(`\n── ${r.proposal_type} · Proposal No. ${r.proposal_number}, ${year}${ord}  (id ${r.id})`);
  console.log(`   introduced : ${r.introduced}`);
  console.log(`   committee  : ${r.committee_name || '-'}`);
  console.log(`   initiator  : ${r.initiator || '-'}`);
  console.log(`   sponsors   : ${String(r.sponsors || '-').replace(/<br\s*\/?>|\n/gi, ' · ')}`);
  const actions = r.action_list || [];
  console.log(`   actions    : ${actions.length ? actions.map((a) => `${a.action_date} ${a.action_description}`).join(' | ') : '(none recorded)'}`);
  console.log(`   DIGEST     : ${r.digest || '(empty)'}`);
  for (const d of r.document_list || []) {
    console.log(`   PDF        : https://www.indy.gov${d.content_link}`);
  }
}

async function main() {
  const oneId = arg('id');
  const out = arg('json');
  const collected = [];

  if (oneId) {
    const r = await details(oneId);
    if (!r) {
      console.error(`no proposal ${oneId}`);
      process.exit(1);
    }
    show(r);
    collected.push(r);
  } else {
    const years = arg('years', '2024,2025,2026').split(',').map((s) => s.trim()).filter(Boolean);
    const keywords = (arg('keywords', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
    const initiator = arg('initiator');
    const councillor = arg('councillor');
    const type = arg('type');
    if (!keywords.length && !initiator && !councillor && !type) {
      console.error('need --keywords, --initiator, --councillor, --type or --id');
      process.exit(1);
    }

    const seen = new Set();
    for (const year of years) {
      const queries = keywords.length ? keywords.map((k) => ({ keywords: k })) : [{}];
      for (const q of queries) {
        const params = { year, ...q };
        if (initiator) params.initiator = initiator;
        if (councillor) params.councillor = councillor;
        if (type) params.proposal_type = type;
        const j = await api('indy_find_proposals', params);
        const rows = j.data || [];
        const label = Object.entries(params).map(([k, v]) => `${k}=${v}`).join(' ');
        console.log(`\n[${label}] -> ${rows.length} hit(s)`);
        for (const row of rows) {
          if (seen.has(row.id)) {
            console.log(`   (id ${row.id} already shown)`);
            continue;
          }
          seen.add(row.id);
          // ALWAYS re-read: the search response's digest is truncated.
          const full = await details(row.id);
          show(full || row);
          collected.push(full || row);
          await sleep(300);
        }
        await sleep(300);
      }
    }
    console.log(`\n${seen.size} distinct proposal(s).`);
  }

  if (out) {
    fs.writeFileSync(out, JSON.stringify(collected, null, 1));
    console.log(`Wrote ${out}`);
  }
}

main();
