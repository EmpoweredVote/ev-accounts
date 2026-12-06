#!/usr/bin/env node
// splice-guard.mjs <migration.sql> <plan_table> "<decision line>" — replace @@BLOCK_A@@ / @@BLOCK_B@@ in a hand-written
// migration with the incumbency guard blocks copied verbatim from migrations/_templates/office_terms_incumbency_guard.sql.
import { readFileSync, writeFileSync } from 'node:fs';
const [file, plan, decision] = process.argv.slice(2);
const t = readFileSync(new URL('../../migrations/_templates/office_terms_incumbency_guard.sql', import.meta.url), 'utf8');
const cut = (a, b) => { const i = t.indexOf(a), j = t.indexOf(b, i); if (i < 0 || j < 0) throw new Error('template'); return t.slice(i, j + b.length); };
const A = cut('-- ▼▼ BLOCK A', '-- ▲▲ END OF BLOCK A ▲▲')
  .replace(/^-- @incumbency-decision:.*$/m, `-- @incumbency-decision: gated — ${decision}`)
  .replace('FROM my_plan);   -- ⚠ REPLACE with your plan table', `FROM ${plan});`);
const B = cut('-- ▼▼ BLOCK B', '-- ▲▲ END OF BLOCK B ▲▲').replace('FROM my_plan;   -- ⚠ REPLACE with your plan table', `FROM ${plan};`);
if (/my_plan/.test(A + B)) throw new Error('plan not replaced');
let s = readFileSync(file, 'utf8');
if (!s.includes('@@BLOCK_A@@') || !s.includes('@@BLOCK_B@@')) throw new Error('markers missing');
s = s.replace('@@BLOCK_A@@', () => A).replace('@@BLOCK_B@@', () => B);
writeFileSync(file, s);
console.log('spliced', file);
