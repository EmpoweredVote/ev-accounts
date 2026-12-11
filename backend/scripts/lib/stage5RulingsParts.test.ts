import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GENERATED_BANNER } from '../rulings/render.js';
import { BRIEF_SECTIONS, briefIncludesEntry, rulingsParts, rulingsPartsText } from './stage5RulingsParts.js';

const rulingsPath = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'RULINGS.md');
const real = readFileSync(rulingsPath, 'utf8');
const lines = real.split('\n');
const slice = (p: { from: number; to: number }) => lines.slice(p.from - 1, p.to).join('\n');

const FIXTURE = [
  '# Rulebook', 'opening line', '', '## The ladder rulebook', 'L1', '', '## Coding rulings', '### Gating', 'gate text', '',
  '## Census and test-set rulings', 'census text', '', '## Stage 5 rulings', '### S5', 's5 text', '',
  '## Topic-scoped readings', 'intro', '', '### gun-policy — A', 'gun A', '', '### voting-rights — B', 'vote B', '',
  '### gun-policy — C', 'gun C', '', '## How to add a ruling', 'how',
].join('\n') + '\n';

describe('rulingsParts', () => {
  it('keeps the opening, coding, Stage 5 and only this topic\'s readings (fixture)', () => {
    const p = rulingsParts(FIXTURE, 'gun-policy');
    const text = p.map((x) => FIXTURE.split('\n').slice(x.from - 1, x.to).join('\n')).join('\n');
    for (const keep of ['opening line', 'gate text', 's5 text', 'intro', 'gun A', 'gun C']) expect(text).toContain(keep);
    for (const drop of ['L1', 'census text', 'vote B', 'how']) expect(text).not.toContain(drop);
  });

  it('throws when a needed section is renamed (positive control)', () => {
    expect(() => rulingsParts(FIXTURE.replace('## Stage 5 rulings', '## Stage five rulings'), 'gun-policy')).toThrow(/Stage 5 rulings/);
  });

  it('briefIncludesEntry agrees with rulingsParts on every ### entry of the fixture', () => {
    const fl = FIXTURE.split('\n');
    const p = rulingsParts(FIXTURE, 'gun-policy');
    let section = '';
    let n = 0;
    fl.forEach((l, i) => {
      if (l.startsWith('## ')) section = l.slice(3).trim();
      if (!l.startsWith('### ')) return;
      n++;
      const inPart = p.some((x) => i + 1 >= x.from && i + 1 <= x.to);
      expect(briefIncludesEntry(section, l.slice(4).trim(), 'gun-policy'), l).toBe(inPart);
    });
    expect(n).toBe(5);
    expect(BRIEF_SECTIONS).toEqual(['Coding rulings', 'Stage 5 rulings', 'Topic-scoped readings']);
  });

  it('says so when a topic has no topic-scoped reading', () => {
    expect(rulingsPartsText(FIXTURE, 'abortion')).toMatch(/no topic-scoped reading for abortion/);
  });

  it('on the real rulebook: every Stage 5 and coding heading is inside a part, no census or other-topic heading is', () => {
    const parts = rulingsParts(real, 'gun-policy');
    const inside = (n: number) => parts.some((p) => n >= p.from && n <= p.to);
    let section = '';
    lines.forEach((l, i) => {
      if (l.startsWith('## ')) section = l.slice(3).trim();
      if (!l.startsWith('### ')) return;
      const n = i + 1;
      if (section === 'Coding rulings' || section === 'Stage 5 rulings') expect(inside(n), l).toBe(true);
      else if (section === 'Topic-scoped readings') expect(inside(n), l).toBe(l.startsWith('### gun-policy — '));
      else expect(inside(n), l).toBe(false);
    });
    // RULINGS.md is generated: line 1 is exactly the build's banner (required), line 2 the page title.
    expect(lines[0]).toBe(GENERATED_BANNER);
    expect(lines[1]).toMatch(/^# Standing rulebook/);
    // The banner is for people editing the page, never for a coder: no part contains it.
    for (const p of parts) expect(slice(p)).not.toContain(GENERATED_BANNER);
    expect(slice(parts[0])).toMatch(/^# Standing rulebook/);
  });
});
