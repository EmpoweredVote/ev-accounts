import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { packetSponsorSentences } from './packets.js';

const packet = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/packets/${name}.txt`, import.meta.url), 'utf8');

const printed = (s: { names: { printed: string }[] }): string[] => s.names.map((n) => n.printed);

/** The one `found` entry for an item and label; fails when there is none or more than one. */
function only(name: string, itemNumber: string | null, label: string | null) {
  const { found } = packetSponsorSentences(packet(name));
  const hits = found.filter((s) => s.itemNumber === itemNumber && s.label === label);
  expect(hits).toHaveLength(1);
  return hits[0];
}

function expectOneLine(sentence: string, marker: string) {
  expect(sentence).not.toMatch(/\n/);
  expect(sentence).toContain(marker);
}

describe('packetSponsorSentences: amendment forms', () => {
  it('17393: "Ordinance #: Ordinance 2026-18" / "Submitted By: CM Asare"', () => {
    const s = only('17393', 'Ord 2026-18', 'Amendment 01');
    expect(printed(s)).toEqual(['Asare']);
    expect(s.placeholder).toBe(false);
    expectOneLine(s.sentence, 'Submitted By:');
  });

  it('17550: an appropriation ordinance form with three sponsors ("Cms. A, B, & C")', () => {
    const s = only('17550', 'App Ord 2026-02', 'Amendment 01');
    expect(printed(s)).toEqual(['Stosberg', 'Piedmont-Smith', 'Asare']);
    expectOneLine(s.sentence, 'Submitted by:');
  });

  it("17585: the form's own Ordinance #: 2026-22", () => {
    const s = only('17585', 'Ord 2026-22', 'Amendment 01');
    expect(printed(s)).toEqual(['Piedmont-Smith']);
    expectOneLine(s.sentence, 'Submitted by:');
  });

  it('17595: "CM. Stosberg"', () => {
    const s = only('17595', 'Ord 2026-21', 'Amendment 01');
    expect(printed(s)).toEqual(['Stosberg']);
    expectOneLine(s.sentence, 'Submitted by:');
  });

  it('17675: "Legislation:" / "Amendment: 01" / "Sponsor: CM Piedmont-Smith"', () => {
    const s = only('17675', 'Res 2026-23', 'Amendment 01');
    expect(printed(s)).toEqual(['Piedmont-Smith']);
    expectOneLine(s.sentence, 'Sponsor:');
  });

  it('17461: "Amendment #: Am. 05"', () => {
    const s = only('17461', 'Ord 2026-20', 'Amendment 05');
    expect(printed(s)).toEqual(['Piedmont-Smith']);
    expectOneLine(s.sentence, 'Submitted by:');
  });

  it('16029: "Am. 01 to Am. 03" is nested: nothing found, one ignored', () => {
    const { found, ignored } = packetSponsorSentences(packet('16029'));
    expect(found).toEqual([]);
    expect(ignored).toEqual([{ reason: 'nested', line: expect.stringContaining('Am. 01 to Am. 03') }]);
  });

  it('8156 (2021): "Resolution #: 21-01", a two-digit year, ties each form to Res 21-01', () => {
    const am1 = only('8156', 'Res 21-01', 'Amendment 01');
    expect(printed(am1)).toEqual(['Smith', 'Rollo']);
    expectOneLine(am1.sentence, 'Submitted By:');
    expect(printed(only('8156', 'Res 21-01', 'Amendment 02'))).toEqual(['Sgambelluri']);
    expect(packetSponsorSentences(packet('8156')).found.filter((s) => s.itemNumber === null)).toEqual([]);
  });

  it('9702 (2022): "Resolution #: 22-02" / "Amendment #: Am 01"', () => {
    const s = only('9702', 'Res 22-02', 'Amendment 01');
    expect(printed(s)).toEqual(['Flaherty']);
    expectOneLine(s.sentence, 'Submitted By:');
  });

  it('10926 (2022): "Appropriation" wrapped above "Ordinance #: 22-01" is App Ord 22-01, not Ord 22-01', () => {
    const s = only('10926', 'App Ord 22-01', 'Amendment 01');
    expect(printed(s)).toEqual(['Sgambelluri']);
    expect(packetSponsorSentences(packet('10926')).found.filter((x) => x.itemNumber === 'Ord 22-01')).toEqual([]);
  });

  it('15924 (2025): form lines behind the Symbol-font bullet U+F0B7', () => {
    const s = only('15924', 'Ord 2025-44', 'Amendment 01');
    expect(printed(s)).toEqual(['Asare']);
    expectOneLine(s.sentence, 'Submitted by:');
  });

  it('16451: a cover page gives nothing', () => {
    expect(packetSponsorSentences(packet('16451'))).toEqual({ found: [], ignored: [] });
  });
});

describe('packetSponsorSentences: reasonable-condition table', () => {
  it('16568: row 6 "CM Flaherty" is Reasonable Condition 6 of Ord 2026-06', () => {
    const s = only('16568', 'Ord 2026-06', 'Reasonable Condition 6');
    expect(printed(s)).toEqual(['Flaherty']);
    expectOneLine(s.sentence, 'CM Flaherty');
  });

  it('16568: every row of the table is read, each to its own RC number', () => {
    const { found } = packetSponsorSentences(packet('16568'));
    expect(found.map((s) => [s.label, printed(s).join('+')])).toEqual([
      ['Reasonable Condition 1', 'Stosberg'],
      ['Reasonable Condition 2', 'Stosberg'],
      ['Reasonable Condition 3', 'Ruff'],
      ['Reasonable Condition 4', 'Rosenbarger'],
      ['Reasonable Condition 5', 'Zulich'],
      ['Reasonable Condition 6', 'Flaherty'],
      ['Reasonable Condition 7', 'Flaherty'],
      ['Reasonable Condition 8', 'Flaherty'],
      ['Reasonable Condition 9', 'Flaherty'],
      ['Reasonable Condition 10', 'Flaherty'],
      ['Reasonable Condition 11', 'Flaherty'],
      ['Reasonable Condition 12', 'Flaherty'],
      ['Reasonable Condition 13', 'Rosenbarger'],
    ]);
    expect(found.every((s) => s.itemNumber === 'Ord 2026-06')).toBe(true);
  });

  it('16726: row 8, whose name wraps under "CM", is Reasonable Condition 8 of Ord 2026-06', () => {
    const s = only('16726', 'Ord 2026-06', 'Reasonable Condition 8');
    expect(printed(s)).toEqual(['Flaherty']);
    // The quote is the whole printed row (its lines trimmed and joined), so the wrapped name is in it.
    expect(s.sentence).toMatch(/^8 CM .*\bFlaherty\b/);
    expect(s.sentence).not.toMatch(/\n/);
  });

  it('16726: withdrawn rows are ignored, and a name broken mid-word ("Rosenbarg" / "er") is not read', () => {
    const { found, ignored } = packetSponsorSentences(packet('16726'));
    expect(found.map((s) => s.label)).toEqual([
      'Reasonable Condition 1',
      'Reasonable Condition 2',
      'Reasonable Condition 5',
      'Reasonable Condition 7',
      'Reasonable Condition 8',
      'Reasonable Condition 9',
      'Reasonable Condition 10',
      'Reasonable Condition 12',
      'Reasonable Condition 14',
    ]);
    expect(found.flatMap(printed)).not.toContain('Rosenbarg');
    expect(ignored.map((i) => i.reason)).toEqual(['withdrawn', 'withdrawn', 'withdrawn']);
    expect(ignored.map((i) => i.line.split(/\s+/)[0])).toEqual(['3', '6', '11']);
  });
});

describe('packetSponsorSentences: agenda lines', () => {
  it('17788: each Council Sponsor line ties to its own lettered item or amendment sub-item', () => {
    const { found } = packetSponsorSentences(packet('17788'));
    expect(found.map((s) => [s.itemNumber, s.label, printed(s).join('+')])).toEqual([
      ['Ord 2026-38', null, 'Rollo'],
      ['Ord 2026-39', null, 'Flaherty'],
      // Across the page break, past the Zoom and footnote lines.
      ['Ord 2026-41', null, 'Flaherty'],
      ['Res 2026-24', null, 'Daily+Zulich'],
      ['Ord 2026-27', 'Amendment 01', 'Stosberg'],
      ['Ord 2026-27', 'Amendment 02', 'Stosberg'],
      ['Ord 2026-31', null, 'Stosberg'],
      ['Ord 2026-31', 'Amendment 01', 'Piedmont-Smith+Rollo+Ruff'],
      ['Ord 2026-34', null, 'Asare'],
    ]);
    // Ord 2026-27 itself has no Council Sponsor line of its own: its amendments' lines give it no row.
    expect(found.some((s) => s.itemNumber === 'Ord 2026-27' && s.label === null)).toBe(false);
    const rollo = found[0];
    expect(rollo.placeholder).toBe(false);
    expectOneLine(rollo.sentence, 'Council Sponsor: CM Rollo');
  });

  it('a sponsor line under an amendment sub-item never ties to the parent item without a label', () => {
    const { found } = packetSponsorSentences(
      [
        '   B. Ordinance 2026-27 - To Fix the Salaries of All Elected City Officials',
        '      for the Year 2027',
        '',
        '               i.   Proposed Amendment 01 to Ordinance 2026-27',
        '                   Council Sponsor: CM Stosberg',
        '',
        '               ii.   Proposed Changes to Exhibit A',
        '                   Council Sponsor: CM Rollo',
      ].join('\n'),
    );
    expect(found.map((s) => [s.itemNumber, s.label, printed(s).join('+')])).toEqual([
      ['Ord 2026-27', 'Amendment 01', 'Stosberg'],
    ]);
  });

  it('17445: "Council Sponsor: N/A - Budget-related" gives no entry, and is listed as not_applicable', () => {
    const { found, ignored } = packetSponsorSentences(packet('17445'));
    expect(ignored).toEqual([
      { reason: 'not_applicable', line: 'Council Sponsor: N/A - Budget-related per B.M.C. 2.04.270' },
      { reason: 'not_applicable', line: 'Council Sponsor: N/A - Budget-related per B.M.C. 2.04.270' },
    ]);
    expect(found.some((s) => /N\/A/.test(s.sentence))).toBe(false);
  });
});

describe('packetSponsorSentences: sponsor sentences', () => {
  it('16568 (RC 05 form): "This Reasonable Condition 05 is sponsored by Councilmember Zulich."', () => {
    const { found } = packetSponsorSentences(packet('16568-rc05'));
    expect(found).toHaveLength(1);
    const s = found[0];
    expect(s.itemNumber).toBe('Ord 2026-06');
    expect(s.label).toBe('Reasonable Condition 5');
    expect(printed(s)).toEqual(['Zulich']);
    expect(s.sentence).toBe('This Reasonable Condition 05 is sponsored by Councilmember Zulich.');
  });
});

describe('packetSponsorSentences: a sentence with no item line of its own', () => {
  // Meeting file 16726: a condition form prints its item as "● Ordinance 2026-06 to Amend ...", and the nearest
  // stand-alone heading above it belongs to another item.
  it('is not tied to an unrelated heading above', () => {
    const { found } = packetSponsorSentences(
      [
        'Resolution 2026-07',
        '',
        'Bloomington Common Council Reasonable Conditions Form',
        '   ●  Ordinance 2026-06 to Amend the City of Bloomington Zoning Maps',
        '   ●  RC 01',
        '   ●  Submitted by Councilmember   Hopi Stosberg',
        'Synopsis',
        'This Reasonable Condition 01 is sponsored by Councilmember  Stosberg. It requires an',
        'updated Allowed Use Table.',
      ].join('\n'),
    );
    expect(found).toEqual([expect.objectContaining({ label: 'Reasonable Condition 1', itemNumber: null })]);
    expect(printed(found[0])).toEqual(['Stosberg']);
  });
});

describe('packetSponsorSentences: bounded item ties', () => {
  it('a sponsor line under a non-legislation agenda item never reaches the legislation item above', () => {
    const { found } = packetSponsorSentences(
      [
        '   A. Ordinance 2026-27 - To Fix the Salaries of All Elected City Officials',
        '      for the Year 2027',
        '   B. Report on X',
        '      Council Sponsor: CM Rollo',
      ].join('\n'),
    );
    expect(found.map((s) => s.itemNumber)).toEqual([]);
  });

  it('lower-case lettered and numbered lines end the walk too', () => {
    const { found } = packetSponsorSentences(
      ['   A. Ordinance 2026-27 - Title', '      a. Public Works Accreditation', '      Council Sponsor: CM Rollo', '6. Legislation', 'Council Sponsor: CM Daily'].join('\n'),
    );
    expect(found).toEqual([]);
  });

  it('a lettered item with a two-digit year is read ("A. Ordinance 21-05")', () => {
    const { found } = packetSponsorSentences('   A. Ordinance 21-05 - To Amend Title 2\n      Council Sponsor: CM Volan');
    expect(found.map((s) => [s.itemNumber, s.label, printed(s).join('+')])).toEqual([['Ord 21-05', null, 'Volan']]);
  });

  it("a form's fallback heading does not reach past another form", () => {
    const { found } = packetSponsorSentences(
      [
        'Ordinance 2026-10',
        '',
        'Ordinance #: 2026-11',
        'Amendment #: 01',
        'Submitted by: Cm. Asare',
        '',
        'Amendment #: 02',
        'Submitted by: Cm. Rollo',
      ].join('\n'),
    );
    expect(found.map((s) => [s.itemNumber, s.label])).toEqual([
      ['Ord 2026-11', 'Amendment 01'],
      [null, 'Amendment 02'],
    ]);
  });

  it('a condition table with no title does not take a heading beyond a block start', () => {
    const { found } = packetSponsorSentences(
      [
        'Ordinance 2026-06',
        '',
        '3. Staff memo on parking',
        '',
        'RC #   Council Sponsor   Topic',
        '1      CM Stosberg       Use Table',
      ].join('\n'),
    );
    expect(found.map((s) => [s.itemNumber, s.label, printed(s).join('+')])).toEqual([[null, 'Reasonable Condition 1', 'Stosberg']]);
  });

  it('a condition table with no title takes the nearest heading above when nothing is between', () => {
    const { found } = packetSponsorSentences(['Ordinance 2026-06', '', 'RC #   Council Sponsor   Topic', '1      CM Stosberg       Use Table'].join('\n'));
    expect(found.map((s) => s.itemNumber)).toEqual(['Ord 2026-06']);
  });

  it('one label and names tied to two different items in one file: only the entry proven by its own line is tied', () => {
    const { found } = packetSponsorSentences(
      [
        'Ordinance #: 2026-22',
        'Amendment #: 01',
        'Submitted by: Cm. Rollo',
        '',
        '   B. Ordinance 2026-21 - Title',
        '      i. Proposed Amendment 01 to Ordinance 2026-21',
        '         Council Sponsor: CM Rollo',
      ].join('\n'),
    );
    expect(found.map((s) => [s.itemNumber, s.label, printed(s).join('+')])).toEqual([
      ['Ord 2026-22', 'Amendment 01', 'Rollo'],
      [null, 'Amendment 01', 'Rollo'],
    ]);
  });
});

describe('packetSponsorSentences: inline cases', () => {
  it('a submitter without a council title gives nothing', () => {
    const { found, ignored } = packetSponsorSentences(
      'Ordinance #: 2026-30\nAmendment #: 02\nSubmitted by: Stephen Lucas, Council Attorney',
    );
    expect(found).toEqual([]);
    expect(ignored).toEqual([{ reason: 'no_title', line: 'Submitted by: Stephen Lucas, Council Attorney' }]);
  });

  it('a form ties to its own Ordinance line, not the heading above', () => {
    const { found } = packetSponsorSentences(
      'Ordinance 2026-22\n\nSome memo text.\n\nOrdinance #: 2026-31\nAmendment #: 01\nSubmitted by: Cm. Piedmont-Smith\n',
    );
    expect(found).toEqual([
      expect.objectContaining({ itemNumber: 'Ord 2026-31', label: 'Amendment 01', placeholder: false }),
    ]);
    expect(printed(found[0])).toEqual(['Piedmont-Smith']);
  });

  it("a form whose own text amends another kind of item with the same number has no item", () => {
    const { found } = packetSponsorSentences(
      'Ordinance #: 22-01\nAmendment #: Am 01\nSubmitted By: Cm. Rollo\nDate: October 12, 2022\nProposed Amendment:\n'
        + '1. App Ord 22-01 shall be amended by reducing $100,000.\n',
    );
    expect(found).toEqual([expect.objectContaining({ itemNumber: null, label: 'Amendment 01' })]);
  });

  it('a form whose own text names its own item keeps it', () => {
    const { found } = packetSponsorSentences(
      'Resolution #: 21-01\nAmendment #: Am 01\nSubmitted By: Cm. Rollo\nProposed Amendment:\n1. Res 21-01, Section 4 shall be amended.\n',
    );
    expect(found).toEqual([expect.objectContaining({ itemNumber: 'Res 21-01', label: 'Amendment 01' })]);
  });

  it('a form with no item line falls back to the nearest item heading above', () => {
    const { found } = packetSponsorSentences('Ordinance 2026-22\n\nAmendment #: 01\nSubmitted by: Cm. Rollo');
    expect(found).toEqual([expect.objectContaining({ itemNumber: 'Ord 2026-22', label: 'Amendment 01' })]);
  });

  it('a form with no item line and no heading above has no item', () => {
    const { found } = packetSponsorSentences('Amendment #: 01\nSubmitted by: Cm. Rollo');
    expect(found).toEqual([expect.objectContaining({ itemNumber: null, label: 'Amendment 01' })]);
    expect(printed(found[0])).toEqual(['Rollo']);
  });

  it('a name wrapped onto the next line is joined', () => {
    const { found } = packetSponsorSentences('Ordinance #: 2026-30\nAmendment #: 03\nSubmitted by: Cms. Asare and\nRollo\n');
    expect(printed(found[0])).toEqual(['Asare', 'Rollo']);
    expect(found[0].sentence).toBe('Submitted by: Cms. Asare and Rollo');
  });

  it('two forms each keep their own names', () => {
    const { found } = packetSponsorSentences(
      'Ordinance #: 2026-30\nAmendment #: 01\nSubmitted by: Cm. Asare\n\nOrdinance #: 2026-30\nAmendment #: 02\nSubmitted by: Cm. Daily\n',
    );
    expect(found.map((s) => [s.label, printed(s).join('+')])).toEqual([
      ['Amendment 01', 'Asare'],
      ['Amendment 02', 'Daily'],
    ]);
  });

  it('a form printed twice (a reprint in an addendum) gives one entry', () => {
    const form = 'Ordinance #: 2026-30\nAmendment #: 01\nSubmitted by: Cm. Asare\n\n';
    expect(packetSponsorSentences(form + form).found).toHaveLength(1);
  });

  it('a withdrawn table row gives nothing', () => {
    const { found, ignored } = packetSponsorSentences(
      [
        'Reasonable Conditions Ordinance 2026-06:',
        '',
        'RC #   Council Sponsor   Topic      Synopsis                Notes',
        '',
        '3      CM Ruff           ADUs       ADUs in the PUD shall   Withdrawn by RC Sponsor',
        '                                    be subject to the BMC',
        '',
        '4      CM Zulich         Housing    Units will follow the   Adopted',
      ].join('\n'),
    );
    expect(found.map((s) => [s.itemNumber, s.label, printed(s).join('+')])).toEqual([
      ['Ord 2026-06', 'Reasonable Condition 4', 'Zulich'],
    ]);
    expect(ignored).toEqual([{ reason: 'withdrawn', line: expect.stringMatching(/^3 CM Ruff .*Withdrawn/) }]);
  });

  it('the "Council Sponsor" column word after "CM" is never read as a name when the name wraps', () => {
    const { found } = packetSponsorSentences(
      ['Reasonable Conditions Ordinance 2026-06:', 'RC #   Council Sponsor   Topic', '8      CM                Land Use', '       Flaherty'].join('\n'),
    );
    expect(found.map(printed)).toEqual([['Flaherty']]);
  });
});

describe('packetSponsorSentences: dangling sponsor lists (F1)', () => {
  it('a name list that wraps past a blank line is joined: "Cms. Ruff &" / "" / "Rollo"', () => {
    const { found } = packetSponsorSentences('Ordinance #: 2026-30\nAmendment #: 03\nSubmitted by: Cms. Ruff &\n\nRollo\n');
    expect(found.map(printed)).toEqual([['Ruff', 'Rollo']]);
    expect(found[0].sentence).toBe('Submitted by: Cms. Ruff & Rollo');
  });

  it('a list that ends on a comma, followed by a non-name line, gives no row', () => {
    const { found } = packetSponsorSentences(
      'Ordinance #: 2026-30\nAmendment #: 03\nSubmitted by: Cms. Stosberg, Piedmont-Smith,\nDate: October 12, 2022\n',
    );
    expect(found).toEqual([]);
  });

  it('a list that ends on a bare title gives no row: "Cm. Asare and CM"', () => {
    const { found } = packetSponsorSentences('Ordinance #: 2026-30\nAmendment #: 03\nSubmitted by: Cm. Asare and CM\n');
    expect(found).toEqual([]);
  });

  it('a condition-table sponsor cell that still ends dangling gives no row', () => {
    const { found } = packetSponsorSentences(
      [
        'Reasonable Conditions Ordinance 2026-06:',
        'RC #   Council Sponsor   Topic',
        '3      CM Ruff &         ADUs',
        '4      CM Zulich         Housing',
      ].join('\n'),
    );
    expect(found.map((s) => [s.label, printed(s).join('+')])).toEqual([['Reasonable Condition 4', 'Zulich']]);
  });
});

describe('packetSponsorSentences: item lines that do not name one bill (F5, F6)', () => {
  it('an item line naming two numbers ("Ordinance #: 2024-04 / 2024-05") ties to no bill', () => {
    const { found } = packetSponsorSentences('Ordinance #: 2024-04 / 2024-05\nAmendment #: 01\nSubmitted by: Cm. Rollo\n');
    expect(found).toEqual([expect.objectContaining({ itemNumber: null, label: 'Amendment 01' })]);
  });

  it('a date as the item value ("Resolution #: 10-12-2022") is not read as Res 10-12', () => {
    const { found } = packetSponsorSentences('Resolution #: 10-12-2022\nAmendment #: 01\nSubmitted by: Cm. Rollo\n');
    expect(found).toEqual([expect.objectContaining({ itemNumber: null, label: 'Amendment 01' })]);
  });

  it('a single number followed by its title still ties ("Ordinance #: 2026-22 To Amend Title 20")', () => {
    const { found } = packetSponsorSentences('Ordinance #: 2026-22 To Amend Title 20\nAmendment #: 01\nSubmitted by: Cm. Rollo\n');
    expect(found).toEqual([expect.objectContaining({ itemNumber: 'Ord 2026-22', label: 'Amendment 01' })]);
  });
});

describe('packetSponsorSentences: same-label ties proven by the entry\'s own line (F4)', () => {
  it('13311: three Amendment 01 forms by one member, each with its own Ordinance # line, keep their bills', () => {
    const { found } = packetSponsorSentences(packet('13311'));
    expect(found.filter((s) => s.label === 'Amendment 01').map((s) => [s.itemNumber, printed(s).join('+'), s.proof])).toEqual([
      ['Ord 2024-04', 'Piedmont-Smith', 'own'],
      ['Ord 2024-05', 'Piedmont-Smith', 'own'],
      ['Ord 2024-06', 'Piedmont-Smith', 'own'],
    ]);
  });

  it('a form proven by its own line keeps its bill; the heading-tied entry with the same label and names is held', () => {
    const { found } = packetSponsorSentences(
      [
        'Ordinance #: 2026-22',
        'Amendment #: 01',
        'Submitted by: Cm. Rollo',
        '',
        '   B. Ordinance 2026-21 - Title',
        '      i. Proposed Amendment 01 to Ordinance 2026-21',
        '         Council Sponsor: CM Rollo',
        '',
        'Ordinance 2026-25',
        '',
        'Amendment #: 01',
        'Submitted by: Cm. Rollo',
      ].join('\n'),
    );
    expect(found.map((s) => [s.itemNumber, s.label, s.proof, s.held ?? null])).toEqual([
      ['Ord 2026-22', 'Amendment 01', 'own', null],
      [null, 'Amendment 01', null, 'same_label'],
      [null, 'Amendment 01', null, 'same_label'],
    ]);
  });

  it('two forms proven by their own lines for one bill and label with different names are both held in the reader (G2)', () => {
    const { found } = packetSponsorSentences(
      'Ordinance #: 2026-22\nAmendment #: 01\nSubmitted by: Cm. Rollo\n\nOrdinance #: 2026-22\nAmendment #: 01\nSubmitted by: Cm. Daily\n',
    );
    expect(found.map((s) => [s.itemNumber, printed(s).join('+'), s.held ?? null])).toEqual([
      ['Ord 2026-22', 'Rollo', 'names_differ'],
      ['Ord 2026-22', 'Daily', 'names_differ'],
    ]);
  });

  it('a condition table with its own title is proven by it; one without takes the heading as a fallback', () => {
    const titled = packetSponsorSentences(['Reasonable Conditions Ordinance 2026-06:', 'RC #   Council Sponsor   Topic', '1      CM Stosberg       Use'].join('\n'));
    expect(titled.found.map((s) => s.proof)).toEqual(['own']);
    const untitled = packetSponsorSentences(['Ordinance 2026-06', '', 'RC #   Council Sponsor   Topic', '1      CM Stosberg       Use'].join('\n'));
    expect(untitled.found.map((s) => s.proof)).toEqual(['fallback']);
  });
});

describe('packetSponsorSentences: the condition-table quote is the printed row (F9)', () => {
  it('quotes the whole row as printed, trimmed, not a rebuilt "6 CM Flaherty"', () => {
    const { found } = packetSponsorSentences(
      [
        'Reasonable Conditions Ordinance 2026-06:',
        'RC #   Council Sponsor   Topic            Synopsis',
        '6      CM Flaherty       Sustainability   All buildings shall be',
        '                                          all-electric.',
        '7      CM                Parking          No surface lots.',
        '       Rollo',
      ].join('\n'),
    );
    expect(found.map((s) => [s.label, s.sentence])).toEqual([
      ['Reasonable Condition 6', '6 CM Flaherty Sustainability All buildings shall be all-electric.'],
      ['Reasonable Condition 7', '7 CM Parking No surface lots. Rollo'],
    ]);
  });
});

describe('packetSponsorSentences: reach limits (F11)', () => {
  const filler = (n: number) => Array.from({ length: n }, (_, i) => `memo text line ${i + 1}`);

  it("a form's fallback heading is found 40 lines up, but not 41", () => {
    const at = (gap: number) => packetSponsorSentences(['Ordinance 2026-22', ...filler(gap - 1), 'Amendment #: 01', 'Submitted by: Cm. Rollo'].join('\n')).found[0].itemNumber;
    expect(at(40)).toBe('Ord 2026-22');
    expect(at(41)).toBeNull();
  });

  it("a condition table's fallback heading is found 40 lines up, but not 41", () => {
    const at = (gap: number) => packetSponsorSentences(
      ['Ordinance 2026-06', ...filler(gap - 1), 'RC #   Council Sponsor   Topic', '1      CM Stosberg       Use'].join('\n'),
    ).found[0].itemNumber;
    expect(at(40)).toBe('Ord 2026-06');
    expect(at(41)).toBeNull();
  });

  it("a fallback heading walk stops at another condition table's header", () => {
    const { found } = packetSponsorSentences(
      ['Ordinance 2026-06', '', 'RC #   Council Sponsor   Topic', 'notes', '', 'Amendment #: 01', 'Submitted by: Cm. Rollo'].join('\n'),
    );
    expect(found).toEqual([expect.objectContaining({ label: 'Amendment 01', itemNumber: null })]);
  });

  it("a fallback heading walk stops at another form's item line", () => {
    const { found } = packetSponsorSentences(
      ['Ordinance 2026-06', '', 'Resolution #: 2026-09', 'memo text', '', 'Reasonable Conditions', 'RC #   Council Sponsor   Topic', '1      CM Stosberg       Use'].join('\n'),
    );
    expect(found).toEqual([expect.objectContaining({ label: 'Reasonable Condition 1', itemNumber: null })]);
  });

  it('an agenda sponsor line reaches its item 12 non-blank lines up, but not 13', () => {
    const at = (gap: number) => packetSponsorSentences(
      ['   A. Ordinance 2026-38 - Amending Title 16', ...filler(gap - 1), '      Council Sponsor: CM Rollo'].join('\n'),
    ).found.length;
    expect(at(12)).toBe(1);
    expect(at(13)).toBe(0);
  });
});
