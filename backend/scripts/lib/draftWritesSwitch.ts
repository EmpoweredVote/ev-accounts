// Reader of the draft-writes switch: the status of the ruling `process.draft-writes-free` in the rulings store.
// ok only when the front matter says `status: active`. STAGE5_SWITCH_FILE overrides the path ONLY in test mode
// (STAGE5_TEST=1, or under vitest); outside it a set override is ignored and `why` says so.
// Python twin: scripts/stage5/_switch.py.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..', '..');
const RULING = join('.claude', 'skills', 'season-topic-prep', 'rulings', 'process.draft-writes-free.md');

export const testMode = (): boolean => process.env.STAGE5_TEST === '1' || !!process.env.VITEST;

export function draftWritesFree(repoRoot?: string): { ok: boolean; why: string } {
  const override = process.env.STAGE5_SWITCH_FILE;
  const path = override && testMode() ? override : join(repoRoot ?? REPO, RULING);
  const note = override && !testMode() ? ' (STAGE5_SWITCH_FILE is set but ignored outside test mode)' : '';
  const r = readStatus(path);
  return { ok: r.ok, why: r.why + note };
}

function readStatus(path: string): { ok: boolean; why: string } {
  let text: string;
  try { text = readFileSync(path, 'utf8'); } catch { return { ok: false, why: `ruling file missing: ${path}` }; }
  const lines = text.split('\n');
  if (lines[0]?.trim() !== '---') return { ok: false, why: `no front matter in ${path}` };
  let end = -1;
  for (let i = 1; i < lines.length; i++) if (lines[i].trim() === '---') { end = i; break; }
  if (end < 0) return { ok: false, why: `front matter not closed in ${path}` };
  for (const ln of lines.slice(1, end)) {
    const m = /^status:\s*(\S+)\s*$/.exec(ln);
    if (m) return m[1] === 'active'
      ? { ok: true, why: 'process.draft-writes-free is active' }
      : { ok: false, why: `process.draft-writes-free status is ${m[1]}, not active` };
  }
  return { ok: false, why: `no status line in ${path}` };
}
