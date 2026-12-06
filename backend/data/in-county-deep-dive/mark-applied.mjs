#!/usr/bin/env node
// mark-applied.mjs <migration.sql> "<status text>" — insert a STATUS block above the migration's "Apply with" line.
import { readFileSync, writeFileSync } from 'node:fs';
const [file, text] = process.argv.slice(2);
const s = readFileSync(file, 'utf8');
const anchor = '-- Apply with: node scripts/apply-migration-file.mjs ';
if (!s.includes(anchor)) { console.error('no Apply-with line'); process.exit(1); }
if (s.includes('-- STATUS: APPLIED')) { console.log('already marked'); process.exit(0); }
const block = ('STATUS: APPLIED to prod ' + text + ' 🔴 APPLIED: do not regenerate this file; a county change is a new migration.')
  .match(/.{1,112}(\s|$)/g).map((l, i) => (i ? '--   ' : '-- ') + l.trim()).join('\n') + '\n';
writeFileSync(file, s.replace(anchor, block + anchor));
console.log('marked', file);
