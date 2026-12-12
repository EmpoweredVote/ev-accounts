/**
 * Drafter exposure (C1, spec §6.2 and RULINGS.md "Exposure"): a blind drafter may read the generated
 * `sheets/drafter.md` and `sheets/drafter-rulebook.md`, never RULINGS.md. Neither may carry an instrument id.
 * Reads the real generated files in the repo; `check:rulings` keeps them equal to the store's render.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DRAFTER_READABLE } from './cli.js';
import { repoGitRoot, REPO_ROOT } from './store.js';

const SHEETS = join(repoGitRoot(), REPO_ROOT, '..', 'sheets');
const SKILL = join(repoGitRoot(), REPO_ROOT, '..');

/** Bill / roll-call id shapes: XX-HB-123(-2025), H.R., S. 12. */
export const INSTRUMENT_PATTERNS = [/\b[A-Z]{2}-[A-Z]+-\d+(-\d{4})?\b/g, /H\.R\./g, /S\. ?\d/g];
/** `<file>\t<exact text>` hits that are allowed (none yet). Keep it short and say why for each. */
const ALLOW: { file: string; text: string }[] = [];

export function instrumentHits(text: string, file: string): string[] {
  const out: string[] = [];
  text.split('\n').forEach((line, i) => {
    for (const re of INSTRUMENT_PATTERNS) {
      for (const m of line.matchAll(re)) {
        if (ALLOW.some((a) => a.file === file && line.slice(m.index).startsWith(a.text))) continue;
        out.push(`${file}:${i + 1}: "${m[0]}"`);
      }
    }
  });
  return out;
}

describe('drafter-readable generated files carry no instrument id', () => {
  it('the detector fires on each pattern (positive control) and on the full RULINGS.md', () => {
    expect(instrumentHits('a XX-HB-12-2025 b', 'x')).toHaveLength(1);
    expect(instrumentHits('a TX-SB-7 b', 'x')).toHaveLength(1);
    expect(instrumentHits('H.R. 1 and S. 12 and S.5', 'x')).toHaveLength(3);
    expect(instrumentHits(readFileSync(join(SKILL, 'RULINGS.md'), 'utf8'), 'RULINGS.md').length).toBeGreaterThan(0);
  });

  it.each(DRAFTER_READABLE)('%s', (name) => {
    expect(instrumentHits(readFileSync(join(SHEETS, name), 'utf8'), name)).toEqual([]);
  });

  it('the drafter prompt reads drafter-rulebook.md and drafter.md, never RULINGS.md', () => {
    const prompt = readFileSync(join(SKILL, 'templates', 'drafter-prompt.md'), 'utf8');
    const may = prompt.slice(prompt.indexOf('## You may read'), prompt.indexOf('## 🔴 You must not open'));
    expect(may).toContain('sheets/drafter-rulebook.md');
    expect(may).toContain('sheets/drafter.md');
    expect(may).not.toContain('RULINGS.md');
    const stage2 = readFileSync(join(SKILL, 'reference', 'stage1-2-test-set-and-drafts.md'), 'utf8');
    expect(stage2).toMatch(/forbidden list also holds[\s\S]{0,200}RULINGS\.md/);
  });

  it('the forbidden lists agree: Stage 2 reference and the drafter prompt\'s orchestrator notes', () => {
    const prompt = readFileSync(join(SKILL, 'templates', 'drafter-prompt.md'), 'utf8');
    const notes = prompt.slice(0, prompt.indexOf('## You may read')).replace(/\s+/g, ' ');
    const stage2 = readFileSync(join(SKILL, 'reference', 'stage1-2-test-set-and-drafts.md'), 'utf8').replace(/\s+/g, ' ');
    for (const [where, text] of [['orchestrator notes', notes], ['stage1-2 reference', stage2]] as const) {
      expect(text, where).toContain('`.claude/skills/season-topic-prep/RULINGS.md`');
      expect(text, where).toMatch(/every file in `\.claude\/skills\/season-topic-prep\/sheets\/` except `drafter\.md` and `drafter-rulebook\.md`/);
    }
  });
});
