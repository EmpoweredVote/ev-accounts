#!/usr/bin/env node
/**
 * Fail on a "has this term started?" filter on office_terms that drops undated terms.
 *
 * Most seated officeholders have no term_start (start_precision = 'unknown'): 8,039 of 12,442 on
 * 2026-12-03. A filter like `ot.term_start <= CURRENT_DATE` is false for a NULL, so it drops every
 * one of them and nothing errors. Reading `essentials.office_current_holder` brought Maryland's
 * House of Delegates from 11 to 141 seated members.
 *
 * Read current holders through `essentials.office_current_holder` (ADR 0002). If you must filter
 * office_terms by date yourself, write `(t.term_start IS NULL OR t.term_start <= <date>)` on ONE
 * line. A deliberate exception carries `@term-start-ok: <reason>` on the same line.
 *
 * Flags, outside comment lines:
 *   - `term_start <`, `term_start <=`              (column on the left)
 *   - `<date> >= x.term_start`, `<date> > x.term_start`  (column on the right, date on the left)
 * Does not flag `term_start >=` / `>`: those ask "seated after a date" (new winners, future rows).
 *
 * Limit: it reads one line at a time, so an `IS NULL OR` on the line ABOVE is not seen. Put the
 * whole condition on one line.
 *
 *   node backend/scripts/check-term-start-filter.mjs              scan the repo, exit 1 on any hit
 *   node backend/scripts/check-term-start-filter.mjs --selftest   plant good and bad lines, prove
 *                                                                  the scan flags only the bad ones
 */
import { readdirSync, readFileSync, statSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, relative, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ROOTS = ['backend/src', 'backend/scripts', 'backend/data', 'admin/src', 'app/src', '.claude/skills'];
const EXTS = new Set(['.ts', '.tsx', '.mjs', '.js', '.sql', '.py']);
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.git']);
const SELF = 'backend/scripts/check-term-start-filter.mjs';

const DATE = String.raw`(?:CURRENT_DATE|current_date|now\(\)|NOW\(\)|DATE\s+'[^']*'|\$\d+(?:::date)?|:\w+|%s)`;
const LEFT = /\bterm_start\s*<=?(?!>)/;
const RIGHT = new RegExp(String.raw`${DATE}\s*>=?\s*\w+\.term_start\b`);
const GUARDED = /term_start\s+IS\s+NULL\s+OR\b/i;
const COMMENT = /^\s*(\/\/|--|\*|\/\*|#)/;

export function scanText(text) {
  const hits = [];
  text.split('\n').forEach((line, i) => {
    if (COMMENT.test(line) || line.includes('@term-start-ok:') || GUARDED.test(line)) return;
    if (LEFT.test(line) || RIGHT.test(line)) hits.push({ line: i + 1, text: line.trim() });
  });
  return hits;
}

function* walk(dir) {
  let entries;
  try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) yield* walk(p);
    else if (EXTS.has(extname(name))) yield p;
  }
}

export function scanTree(base, roots) {
  const found = [];
  let files = 0;
  for (const r of roots) {
    for (const f of walk(join(base, r))) {
      const rel = relative(base, f);
      if (rel === SELF) continue;
      files += 1;
      for (const h of scanText(readFileSync(f, 'utf8'))) found.push({ file: rel, ...h });
    }
  }
  return { found, files };
}

function selftest() {
  const bad = [
    "  AND t.term_start <= DATE '2026-11-02'",
    'WHERE ot.term_start < now()',
    "  and ot.term_start<=current_date",
    'AND CURRENT_DATE >= ot.term_start',
    'where %s >= t.term_start',
  ];
  const good = [
    '  AND (ot.term_start IS NULL OR ot.term_start <= CURRENT_DATE)',
    '  AND t.term_start >= e.election_date',
    '  WHERE t.term_start > CURRENT_DATE',
    '  -- a bare term_start <= D drops undated terms',
    '      p_term_start       => s.term_start,',
    "  AND t.term_start <= DATE '2026-01-01' -- @term-start-ok: as-of history read",
    '  JOIN essentials.office_current_holder och ON och.office_id = o.id',
  ];
  const dir = mkdtempSync(join(tmpdir(), 'term-start-selftest-'));
  try {
    writeFileSync(join(dir, 'planted.sql'), [...good, ...bad].join('\n'));
    // The plant must be on disk, or a pass below proves nothing.
    if (!readFileSync(join(dir, 'planted.sql'), 'utf8').includes(bad[0])) throw new Error('plant missing');
    const { found, files } = scanTree(dir, ['.']);
    const flagged = found.map((h) => h.text);
    const want = bad.map((s) => s.trim());
    const missed = want.filter((s) => !flagged.includes(s));
    const extra = flagged.filter((s) => !want.includes(s));
    console.log(`selftest: scanned ${files} file(s), flagged ${found.length}, expected ${bad.length}`);
    for (const h of found) console.log(`  flagged line ${h.line}: ${h.text}`);
    if (files !== 1 || missed.length || extra.length) {
      console.error(`selftest FAILED. missed: ${JSON.stringify(missed)} extra: ${JSON.stringify(extra)}`);
      process.exit(1);
    }
    console.log('selftest OK');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--selftest')) selftest();
  else {
    const { found, files } = scanTree(REPO, ROOTS);
    if (files === 0) { console.error('check-term-start-filter: scanned 0 files; refusing a verdict'); process.exit(1); }
    if (found.length) {
      console.error(`check-term-start-filter: ${found.length} filter(s) drop office terms with no start date.`);
      for (const h of found) console.error(`  ${h.file}:${h.line}: ${h.text}`);
      console.error('Read essentials.office_current_holder, or write (x.term_start IS NULL OR x.term_start <= …) on one line.');
      process.exit(1);
    }
    console.log(`check-term-start-filter: OK (${files} files scanned)`);
  }
}
