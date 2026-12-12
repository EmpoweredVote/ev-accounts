// MCCSC detailed agendas (PRINT-AgendaDetailed). Raw counts by grep over the file: `class="motion finalresolution"`
// blocks and "Action (Consent)" items.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseBoardAgenda } from './agenda.js';

const fx = (f: string) => readFileSync(new URL(`./__fixtures__/${f}`, import.meta.url), 'utf8');

describe('parseBoardAgenda: 2026-10-27', () => {
  const html = fx('agenda-2026-10-27.html');
  const a = parseBoardAgenda(html);

  it('reads the 16 motion blocks the file holds (grep) as 7 votes', () => {
    expect(html.match(/class="motion finalresolution"/g)).toHaveLength(16);
    // 9 consent copies (3.01-3.09) are one vote; 5.05 and 5.06 print the same block and are read as one (agenda.ts header).
    expect(a.votes.map((v) => v.items.join(','))).toEqual(['3.01,3.02,3.03,3.04,3.05,3.06,3.07,3.08,3.09', '4.01', '5.01', '5.02', '5.03', '5.04', '5.05,5.06']);
    expect(a.votes[0].consent).toBe(true);
    expect(a.problems).toEqual([]);
  });

  it('reads mover, seconder, result and each name from the block, not the item body', () => {
    expect(a.votes[1]).toMatchObject({ title: 'Donations - President Cooperman', mover: 'Ross Grimes', seconder: 'Erin Wyatt', outcome: 'passed' });
    expect(a.votes[1].votes).toHaveLength(7);
  });

  it('lists every item, with its type', () => {
    expect(a.items).toHaveLength(35);
    expect(a.items.filter((i) => i.type === 'Action (Consent)')).toHaveLength(9);
  });
});

describe('parseBoardAgenda: 2026-07-28 (a pasted "Final Resolution" in an item body)', () => {
  const html = fx('agenda-2026-07-28.html');
  const a = parseBoardAgenda(html);

  it('reads blocks only: the pasted text in an item body is not a vote', () => {
    const texts = (html.match(/Final Resolution: Motion Carries/g) ?? []).length;
    const blocks = (html.match(/class="motion finalresolution"/g) ?? []).length;
    expect(texts).toBeGreaterThan(blocks); // the tamper this test is about is really in the file
    expect(a.votes.reduce((n, v) => n + v.items.length, 0)).toBe(blocks);
  });

  it('reads the split vote on item 6.05: Hennessey Nay, Pirani Abstain', () => {
    const v = a.votes.find((x) => x.items.includes('6.05'))!;
    expect(v.votes.filter((x) => x.vote !== 'yes')).toEqual([
      { nameAsPrinted: 'April Hennessey', vote: 'no' },
      { nameAsPrinted: 'Ashley Pirani', vote: 'abstain' },
    ]);
  });
});

describe('parseBoardAgenda: consent copies that differ', () => {
  it('are reported, not merged', () => {
    const block = (yea: string) =>
      `<div class="container item"><dl class="row"><dt>Subject</dt><dd>3.0X Item</dd></dl><dl class="row"><dt>Type</dt><dd>Action (Consent)</dd></dl>` +
      `<div class="motion finalresolution"><div>Motion by A B, second by C D.</div><div>Final Resolution: Motion Carries</div><div>Yea: ${yea}</div></div></div>`;
    const a = parseBoardAgenda(block('A B, C D') + block('A B'));
    expect(a.votes).toHaveLength(2);
    expect(a.problems).toHaveLength(1);
    expect(a.problems[0]).toMatch(/prints a different vote/);
  });
});
