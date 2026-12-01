#!/usr/bin/env node
// show.mjs <fips>... — print a county's expected roster from roster.json (holder as elected; 2026 winner).
import { readFileSync } from 'node:fs';
const r = JSON.parse(readFileSync(new URL('./roster.json', import.meta.url), 'utf8'));
for (const f of process.argv.slice(2)) for (const s of r.filter((x) => x.fips === f).sort((a, b) => (a.kind + a.district).localeCompare(b.kind + b.district)))
  console.log(s.county.padEnd(11), (s.kind + ' ' + s.district).padEnd(18), String(s.elected_year).padEnd(5),
    s.elected_holder.map((p) => p.name.trim()).join('; ').padEnd(58), '| 2027:', s.incoming_2027 ? s.incoming_2027.map((p) => p.name.trim()).join('; ') : '—');
