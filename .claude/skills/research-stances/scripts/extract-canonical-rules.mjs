import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const OTR = process.env.OTR_ROOT || resolve(here, '..', '..', '..', '..', '..', 'on-the-record');  // sibling checkout
const SPANS = {
  gates: resolve(OTR, '.claude/skills/audit-quotes/CHECKS.md'),
  deid:  resolve(OTR, '.claude/skills/publish-quotes/EDITORIAL.md'),
  note:  resolve(OTR, '.claude/skills/publish-quotes/EDITORIAL.md'),
};

export function extractSpan(name) {
  const file = SPANS[name];
  if (!file) throw new Error(`unknown span: ${name}`);
  const src = readFileSync(file, 'utf8');
  const re = new RegExp(`<!--\\s*inject:${name}:start\\s*-->([\\s\\S]*?)<!--\\s*inject:${name}:end\\s*-->`);
  const m = src.match(re);
  if (!m) throw new Error(`span '${name}' not found in ${file} — is the inject fence present?`);
  return m[1].trim();
}

// 🔴 Compare real file URLs, never `file://` + a raw path. On Windows argv[1] is
// `C:\…`, so the old string form produced `file://C:\…` while import.meta.url is
// `file:///C:/…`: the guard never matched, main never ran, and the script printed
// NOTHING and exited 0. A caller pasting the result got three EMPTY rule blocks and
// no error — the silent no-op this repo's verification rules warn about. Measured on
// Windows 2026-12-03.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const names = process.argv.slice(2);
  if (names.length === 0) {
    console.error('usage: extract-canonical-rules.mjs <gates|deid|note> [...]');
    process.exit(2);
  }
  for (const n of names) console.log(`### INJECT: ${n}\n\n${extractSpan(n)}\n`);
}
