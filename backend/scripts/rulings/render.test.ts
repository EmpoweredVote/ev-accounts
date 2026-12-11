/**
 * RULINGS.md is generated from the store. These tests pin the render: exact reproduction, ordering by `order`,
 * and that only live rulings reach the page.
 */
import { describe, it, expect } from 'vitest';
import { GENERATED_BANNER, renderRulingsMd } from './render.js';
import type { Ruling } from './store.js';

function mk(id: string, over: Partial<Ruling> = {}): Ruling {
  return {
    id,
    title: id.toUpperCase(),
    question: `Question ${id}?`,
    kind: 'coding',
    section: 'coding-rulings',
    order: 1,
    scope: { topics: 'all' },
    roles: ['drafter'],
    names_instruments: false,
    names_people: false,
    status: 'active',
    body: `- **Ruling:** body of ${id}.\n\n`,
    root: 'repo',
    path: `${id}.md`,
    ...over,
  };
}

const FRAME = '# Page\n\nIntro.\n\n## Coding rulings\n\nSection prose.\n\n<!-- entries: coding-rulings -->\n## Next\n\nTail.\n';

describe('renderRulingsMd', () => {
  it('render reproduces a three-entry fixture exactly', () => {
    const rs = [mk('a', { order: 1 }), mk('b', { order: 2 }), mk('c', { order: 3 })];
    const expected =
      GENERATED_BANNER + '\n' +
      '# Page\n\nIntro.\n\n## Coding rulings\n\nSection prose.\n\n' +
      '### A\n- **Ruling:** body of a.\n\n' +
      '### B\n- **Ruling:** body of b.\n\n' +
      '### C\n- **Ruling:** body of c.\n\n' +
      '## Next\n\nTail.\n';
    expect(renderRulingsMd(FRAME, rs)).toBe(expected);
  });

  it('render orders by order, not file name', () => {
    const rs = [mk('a', { order: 3 }), mk('b', { order: 1 }), mk('c', { order: 2 })];
    const out = renderRulingsMd(FRAME, rs);
    expect(out.indexOf('### B')).toBeLessThan(out.indexOf('### C'));
    expect(out.indexOf('### C')).toBeLessThan(out.indexOf('### A'));
  });

  it('render omits proposed and refused rulings', () => {
    const rs = [
      mk('a', { order: 1 }),
      mk('b', { order: 2, status: 'proposed' }),
      mk('c', { order: 3, status: 'refused' }),
      mk('d', { order: 4, status: 'waiting', takes_effect_with: 'x' }),
      mk('e', { order: 5, status: 'replaced', replaced_by: 'a' }),
    ];
    const out = renderRulingsMd(FRAME, rs);
    expect(out).toContain('### A\n');
    expect(out).not.toContain('### B\n');
    expect(out).not.toContain('### C\n');
    expect(out).toContain('### D\n');
    expect(out).toContain('### E\n');
  });

  it('refuses a ruling whose section has no marker in the frame', () => {
    expect(() => renderRulingsMd(FRAME, [mk('a', { section: 'nowhere' })])).toThrow(/nowhere/);
  });
});
