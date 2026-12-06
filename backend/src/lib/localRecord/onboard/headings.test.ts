import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { agendaHeadings, minutesHeadings } from './headings.js';

const fixture = (name: string) =>
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'headings', name), 'utf8');

/** A two-column minutes line: body text, then the margin cell starting at column 70. */
const two = (body: string, margin: string) => (margin ? body.padEnd(70) + margin : body);

describe('minutesHeadings', () => {
  it('reads a margin heading with a wrapped title', () => {
    const found = minutesHeadings(fixture('minutes-2021-02-03.txt'));
    expect(found).toEqual([
      {
        itemNumber: 'Ord 21-05',
        form: 'margin',
        title:
          'To Amend Title 8 of the Bloomington Municipal Code Entitled "Historic Preservation and Protection" To Establish a Historic District - Re: The Boxman-Mitchell Building Historic District',
        line: 'Ordinance 21-05 - To Amend Title 8 of the Bloomington Municipal Code Entitled "Historic Preservation and Protection" To Establish a Historic District - Re: The Boxman-Mitchell Building Historic District [8:33pm]',
      },
    ]);
  });

  it('reads a numbered heading and the next paragraph as title', () => {
    const found = minutesHeadings(fixture('minutes-2025-11-05.txt'));
    expect(found[0]).toEqual({
      itemNumber: 'Ord 2025-41',
      form: 'numbered',
      title:
        'To Amend Title 20 (Unified Development Ordinance) of The Bloomington Municipal Code – Re: Use Table Amendment- “Single Room Occupancy”',
      line: '6.1. Ordinance 2025-41',
    });
    expect(found.map((h) => [h.itemNumber, h.title])).toEqual([
      ['Ord 2025-41', expect.any(String)],
      ['Ord 2025-45', 'To Fix The Salaries of All Elected City Officials For The City of Bloomington For The Year 2026'],
      [
        'Ord 2025-42',
        'To Amend Title 2 of the Bloomington Municipal Code Entitled “Administration and Personnel” – Re: Amending BMC 2.04.380 (Order of Business at Regular Sessions)',
      ],
    ]);
  });

  it('ignores continuation headings', () => {
    const text = [
      two('  Volan asked for clarification on when the building first had an', "Ordinance 21-05  (cont'd)"),
      two('  address.', ''),
      '',
      two('  Volan asked again.', "Ordinance 21-05 (cont'd) - To Amend Title 8"),
      '',
      "6.1. Ordinance 2025-41 (cont'd)",
      'To Amend Title 20',
    ].join('\n');
    expect(minutesHeadings(text)).toEqual([]);
    expect(agendaHeadings("   B. Ordinance 2026-39 (cont'd)\n      To Amend Title 10\n")).toEqual([]);
  });

  it('ignores vote margin headings', () => {
    const text = [
      two('  The motion to adopt Ordinance 21-05 received a roll call vote of', 'Vote to adopt Ordinance 21-05 [9:41pm]'),
      two('  Ayes: 0, Nays: 9, Abstain: 0. FAILED.', ''),
      '',
      two('  The motion to adopt Ordinance 21-06 received a roll call vote of', 'Vote to adopt Ordinance 21-06 -'),
      two('  Ayes: 9, Nays: 0, Abstain: 0.', 'To Amend Title 8 [9:50pm]'),
    ].join('\n');
    expect(minutesHeadings(text)).toEqual([]);
  });

  // A margin heading cut by a page footer or a margin note may be missing words (real 2021-2022 minutes show
  // such cuts), so it gives no title; the footer or note text is never read into the heading.
  it('stops the margin title at a footer or a margin note', () => {
    const note = [
      two('Flaherty moved and it was seconded that Ordinance 21-05 be read', 'Ordinance 21-05 - To Amend Title'),
      two('by title and synopsis only.', '8 of the Bloomington Municipal Code'),
      two('Sgambelluri asked a question.', 'Council questions:'),
      two('Skoby answered it.', 'Public comment: [8:40pm]'),
    ].join('\n');
    expect(minutesHeadings(note)).toEqual([
      {
        itemNumber: 'Ord 21-05',
        form: 'margin',
        title: null,
        line: 'Ordinance 21-05 - To Amend Title 8 of the Bloomington Municipal Code',
      },
    ]);

    const footer = [
      two('Flaherty moved and it was seconded that Ordinance 21-05 be read', 'Ordinance 21-05 - To Amend Title'),
      two('by title and synopsis only.', '8 of the Bloomington Municipal Code'),
      ' p. 6 Meeting Date: 02-03-21',
      two('  Volan asked for clarification.', 'Entitled "Historic Preservation" [8:40pm]'),
    ].join('\n');
    expect(minutesHeadings(footer)).toEqual([
      expect.objectContaining({ itemNumber: 'Ord 21-05', title: null, line: 'Ordinance 21-05 - To Amend Title 8 of the Bloomington Municipal Code' }),
    ]);

    const indented = [
      two('Flaherty moved and it was seconded that Ordinance 21-05 be read', 'Ordinance 21-05 - To Amend Title'),
      two('by title and synopsis only.', '8 of the Bloomington Municipal Code'),
      '                                                                                 Meeting Date: 02-03-21 p. 9',
      two('Flaherty moved again.', 'Entitled "Historic Preservation" [8:40pm]'),
    ].join('\n');
    expect(minutesHeadings(indented)[0]).toEqual(expect.objectContaining({ title: null }));

    // A whole heading (ended by its time stamp) with a note right after it keeps its title, without the note.
    const stamped = [
      two('Flaherty moved and it was seconded that Ordinance 21-05 be read', 'Ordinance 21-05 - To Amend Title'),
      two('by title and synopsis only.', '8 of the Bloomington Municipal Code [8:33pm]'),
      two('Sgambelluri asked a question.', 'Council questions:'),
    ].join('\n');
    expect(minutesHeadings(stamped)[0].title).toBe('To Amend Title 8 of the Bloomington Municipal Code');
  });

  it('stops the margin title at the next item heading', () => {
    const text = [
      two('Flaherty moved and it was seconded that Ordinance 21-05 be read', 'Ordinance 21-05 - To Amend Title 8'),
      two('by title and synopsis only.', 'Resolution 21-06 - To Approve a Plan'),
      two('More words.', '[8:40pm]'),
    ].join('\n');
    expect(minutesHeadings(text).map((h) => [h.itemNumber, h.title])).toEqual([
      ['Ord 21-05', null],
      ['Res 21-06', 'To Approve a Plan'],
    ]);
  });

  it('keeps a title line that starts with another item number', () => {
    const text = [
      two('Stosberg moved and Ruff seconded that Resolution 2024-02 be', 'Resolution 2024-02 - To Amend'),
      two('introduced and read by title and synopsis only.', 'Resolution 23-22, Which Approved a Plan'),
      two('More words.', '[7:05pm]'),
    ].join('\n');
    expect(minutesHeadings(text)).toEqual([
      expect.objectContaining({ itemNumber: 'Res 2024-02', title: 'To Amend Resolution 23-22, Which Approved a Plan' }),
    ]);
  });

  it('gives no title for a margin heading with signs of a bad text layer', () => {
    const text = [
      two('Volan moved.', 'Ordinance 23-02 - To Amend Title 2 Entitled'),
      two('More words.', '"Administration and PersonneI1\' Re: Transfer [7:47pn'),
      '',
      two('Volan moved.', 'Ordinance 21-39 -An Ordinanc.\'.\'.) to Amend [8:01pm]'),
    ].join('\n');
    expect(minutesHeadings(text).map((h) => [h.itemNumber, h.title])).toEqual([
      ['Ord 23-02', null],
      ['Ord 21-39', null],
    ]);
    const strayNumber = [
      two('Volan moved.', 'Appropriation Ordinance 21-05 - To Specially'),
      two('More words.', 'Appropriate Expenditures Not 3'),
      two('More words.', 'Otherwise Appropriated [7:12pm]'),
    ].join('\n');
    expect(minutesHeadings(strayNumber)[0]).toEqual(expect.objectContaining({ itemNumber: 'App Ord 21-05', title: null }));
    for (const bad of [
      'To Amend T: , 8 of the Bloomington Municipal Code',
      'To Vacate a Public Parcel Between the B-Line Trail and the Deleted: . T First Alley to the West',
      'To Amend Title 20 of the Bloomington Municip;:i l Code',
      'To Amend 2.76.040 Entitled "Boundaries" t Expand the Service Area',
    ]) {
      expect(minutesHeadings(two('Volan moved.', `Ordinance 22-06 - ${bad} [7:12pm]`))[0].title).toBeNull();
    }
    // A document with a tracked-change note anywhere may print deleted words as plain text: no titles at all.
    const tracked = [
      two('Volan moved.', 'Ordinance 22-15 - To Vacate a Public Parcel [7:12pm]'),
      '',
      two('Other words.', 'Deleted: . T'),
    ].join('\n');
    expect(minutesHeadings(tracked)).toEqual([expect.objectContaining({ itemNumber: 'Ord 22-15', title: null })]);
    expect(agendaHeadings('   A. Ordinance 2026-38 - Amending Title 16\n\nFormatted: Font: Bold\n')[0].title).toBeNull();
    const realNumbers = two('Volan moved.', 'Ordinance 21-35 - To Rezone 7 Acres in District 4 Under Title 20 [7:12pm]');
    expect(minutesHeadings(realNumbers)[0].title).toBe('To Rezone 7 Acres in District 4 Under Title 20');
  });

  it('reads Appropriation Ordinance and No. in a margin heading', () => {
    const text = two('Volan moved that it be read.', 'Appropriation Ordinance No. 21-01 - To Fund a Thing [7:01pm]');
    expect(minutesHeadings(text)).toEqual([
      expect.objectContaining({ itemNumber: 'App Ord 21-01', form: 'margin', title: 'To Fund a Thing' }),
    ]);
  });

  it('no title', () => {
    const text = [
      '6. LEGISLATION FOR FIRST READINGS [7:13pm]',
      '6.1.    Ordinance 2025-41',
      'Daily moved and Piedmont-Smith seconded that Ordinance 2025-41 be introduced and read by title and',
      'synopsis only. The motion received a roll call vote of Ayes: 8, Nays: 0, Abstain: 0.',
    ].join('\n');
    expect(minutesHeadings(text)).toEqual([
      { itemNumber: 'Ord 2025-41', form: 'numbered', title: null, line: '6.1. Ordinance 2025-41' },
    ]);
  });

  it('two items on one numbered heading', () => {
    const text = [
      '6.4.    Ordinance 2026-08, Ordinance 2026-09',
      'To Amend Title 20 of the Bloomington Municipal Code',
      'Daily moved and Asare seconded that Ordinance 2026-08 be introduced.',
    ].join('\n');
    expect(minutesHeadings(text)).toEqual([
      { itemNumber: 'Ord 2026-08', form: 'numbered', title: null, line: '6.4. Ordinance 2026-08, Ordinance 2026-09' },
      { itemNumber: 'Ord 2026-09', form: 'numbered', title: null, line: '6.4. Ordinance 2026-08, Ordinance 2026-09' },
    ]);
  });

  it('gives no title when the title looks cut off or is a sentence', () => {
    const cut = ['6.1.    Ordinance 2025-41', 'To Amend Title 20 of the', '2', ''].join('\n');
    expect(minutesHeadings(cut)[0].title).toBeNull();
    const dangling = ['6.1.    Ordinance 2025-41', 'To Amend Title 20 of the', ''].join('\n');
    expect(minutesHeadings(dangling)[0].title).toBeNull();
    const sentence = ['6.1.    Ordinance 2025-41', 'There was no public comment on the ordinance.', ''].join('\n');
    expect(minutesHeadings(sentence)[0].title).toBeNull();
    const marginCut = two('Flaherty moved.', 'Ordinance 21-05 - To Amend Title 8 of the [8:01pm]');
    expect(minutesHeadings(marginCut)[0].title).toBeNull();
  });

  it('reads only a numbered line that names the item and nothing else as a heading', () => {
    // A list item in an amendment form, and a heading followed by other words: not headings.
    expect(minutesHeadings('1. Ordinance 21-06, Section 1, shall be amended to revise Chapter 2.87\n')).toEqual([]);
    expect(minutesHeadings('1. Ordinance 2024-27 shall be deleted in its entirety\n')).toEqual([]);
    expect(minutesHeadings('6.1. Ordinance 2025-41 and its amendments\nTo Amend Title 20\n')).toEqual([]);
    // A dash and a title on the heading line: a heading, but the title may wrap, so no title.
    expect(minutesHeadings('3.1.1. Ordinance 2026-26 – An Ordinance to Fix the Salaries of Appointed Officers,\nNon-Union\n')).toEqual([
      expect.objectContaining({ itemNumber: 'Ord 2026-26', title: null }),
    ]);
  });

  it('cuts a numbered title at a sponsor note printed on its last line', () => {
    const text = [
      '   6.1. Ordinance 2026-16',
      '   To Amend an Ordinance Fixing the Salaries of Officers and Employees of the Police and Fire',
      '   Departments for the City of Bloomington, Indiana for the Year 2026 Council Sponsor - N/A',
      '   Daily moved and Zulich seconded that Ordinance 2026-16 be introduced and read by title and',
    ].join('\n');
    expect(minutesHeadings(text)[0].title).toBe(
      'To Amend an Ordinance Fixing the Salaries of Officers and Employees of the Police and Fire Departments for the City of Bloomington, Indiana for the Year 2026',
    );
  });

  it('cuts a numbered title at a bare Sponsor note, and gives no title when the title repeats the number', () => {
    const sponsor = ['7.3. Ordinance 2026-23', 'UDO Amendments Related to Limited Compliance and Change in Use Standards Sponsor: CM Stosberg', ''].join('\n');
    expect(minutesHeadings(sponsor)[0].title).toBe('UDO Amendments Related to Limited Compliance and Change in Use Standards');
    const repeated = ['   7.1. Ordinance 2026-07', '', '   Ordinance 2026-07 To Amend Title 8 of the Bloomington Municipal Code', ''].join('\n');
    expect(minutesHeadings(repeated)[0].title).toBeNull();
  });

  it('reads a memorandum heading with a blank line before the title, and no title across a page number', () => {
    const memo = [' 7.2.   Appropriation Ordinance 2026-02', '', ' An Ordinance for Appropriations and Tax Rates', '', ' Daily moved.'].join('\n');
    expect(minutesHeadings(memo)[0]).toEqual(
      expect.objectContaining({ itemNumber: 'App Ord 2026-02', title: 'An Ordinance for Appropriations and Tax Rates' }),
    );
    const paged = ['7.6.    Ordinance 2025-36', '', '6', '        Meeting Date: September 30, 2025', '   An Ordinance Authorizing Things'].join('\n');
    expect(minutesHeadings(paged)[0].title).toBeNull();
  });

  it('reads a numbered heading with a time stamp', () => {
    expect(minutesHeadings('7.1. Resolution 2025-20 [7:40pm]\nTo Approve a Plan\nDaily moved and Asare seconded.\n')).toEqual([
      expect.objectContaining({ itemNumber: 'Res 2025-20', title: 'To Approve a Plan' }),
    ]);
  });
});

describe('agendaHeadings', () => {
  it('reads a packet agenda line', () => {
    const found = agendaHeadings(fixture('packet-2026-11-18.txt'));
    expect(found).toEqual([
      {
        itemNumber: 'Ord 2026-38',
        form: 'agenda',
        title:
          'Amending Title 16 of the Bloomington Municipal Code to update the Residential Rental Unit and Lodging Establishment Inspection Program and add a new section on Short Term Rentals',
        line: 'A. Ordinance 2026-38 - Amending Title 16 of the Bloomington Municipal Code to update the Residential Rental Unit and Lodging Establishment Inspection Program and add a new section on Short Term Rentals',
      },
      {
        itemNumber: 'Ord 2026-39',
        form: 'agenda',
        title: 'To Amend Title 10 Of The Bloomington Municipal Code Titled “Wastewater” Regarding Fats, Oils, And Grease',
        line: 'B. Ordinance 2026-39 - To Amend Title 10 Of The Bloomington Municipal Code Titled “Wastewater” Regarding Fats, Oils, And Grease',
      },
    ]);
    expect(found[0].title?.startsWith('Amending Title 16 of the')).toBe(true);
  });

  it('stops an agenda title at a blank line, a sponsor line or the next item', () => {
    const text = [
      '   A. Resolution 2026-24 - To Affirm The City',
      '      as Welcoming',
      '   B. Ordinance 2026-27 - To Fix the Salaries',
      '',
      '         i.   Proposed Amendment 01 to Ordinance 2026-27',
      '   C. Ordinance 2026-31 - UDO Amendments',
      '      Council Sponsor: CM Stosberg',
      '7. Legislation for Second Readings',
    ].join('\n');
    expect(agendaHeadings(text).map((h) => [h.itemNumber, h.title])).toEqual([
      ['Res 2026-24', 'To Affirm The City as Welcoming'],
      ['Ord 2026-27', 'To Fix the Salaries'],
      ['Ord 2026-31', 'UDO Amendments'],
    ]);
  });

  it('gives no title for an agenda line with no dash or a cut-off title', () => {
    const text = ['   A. Ordinance 2026-38', '      Council Sponsor: CM Rollo', '   B. Ordinance 2026-39 - To Amend Title 10 of the', ''].join('\n');
    expect(agendaHeadings(text).map((h) => [h.itemNumber, h.title])).toEqual([
      ['Ord 2026-38', null],
      ['Ord 2026-39', null],
    ]);
    const pageNote = [
      '       C.  Ordinance 2025-27 – To Amend Title 20 (Unified Development Ordinance) of the',
      '           Bloomington Municipal Code Re: Use Table Amendment- “Vehicle Fuel Station”',
      '      *Members of the public may speak on matters of community concern not listed on the agenda at one of the two',
    ].join('\n');
    expect(agendaHeadings(pageNote)).toEqual([expect.objectContaining({ itemNumber: 'Ord 2025-27', title: null })]);
    expect(agendaHeadings('   A. Ordinance 2026-38 - Amending Title 16 Council Sponsor: CM Rollo\n')[0].title).toBe('Amending Title 16');
  });
});

describe('fix round 1: cut or continued titles give no title', () => {
  it('a wrapped numbered title line that starts with a number is not a heading', () => {
    const text = ['6.1. Ordinance 2025-41', 'To Amend Title', '2 Entitled "Administration and Personnel"', 'Daily moved and Asare seconded.'].join('\n');
    expect(minutesHeadings(text)[0].title).toBe('To Amend Title 2 Entitled "Administration and Personnel"');
    const acres = ['6.1. Ordinance 2025-41', 'To Rezone', '12 Acres of Property', 'Daily moved and Asare seconded.'].join('\n');
    expect(minutesHeadings(acres)[0].title).toBe('To Rezone 12 Acres of Property');
    // A numbered line that is not a real heading (no item type, not upper case) right under a title: no title.
    const unclear = ['6.1. Ordinance 2025-41', 'To Amend Title', '2. Entitled things', 'Daily moved.'].join('\n');
    expect(minutesHeadings(unclear)[0].title).toBeNull();
    // A real heading still ends the title.
    const real = ['6.1. Ordinance 2025-41', 'To Amend Title 20', '7. LEGISLATION FOR SECOND READINGS [7:15pm]'].join('\n');
    expect(minutesHeadings(real)[0].title).toBe('To Amend Title 20');
  });

  it('a wrapped agenda title line that starts like a lettered item gives no cut title', () => {
    const walnut = ['   A. Ordinance 2026-38 - To Approve Improvements Along', '      S. Walnut Street (City, Petitioner)', '      Council Sponsor: CM Rollo'].join('\n');
    expect(agendaHeadings(walnut)[0].title).toBeNull();
    const cory = ['   A. Ordinance 2025-46 - To Zone Property Re: 2005', '      W. Cory Drive (William Wamathai, Petitioner)', ''].join('\n');
    expect(agendaHeadings(cory)[0].title).toBeNull();
    // A real next item still ends the title.
    const next = ['   A. Ordinance 2026-38 - To Approve Improvements', '   B. A Memo from Clerk Bolden', ''].join('\n');
    expect(agendaHeadings(next)[0].title).toBe('To Approve Improvements');
  });

  it("a title ending in (cont'd) gives no title", () => {
    expect(agendaHeadings("   A. Ordinance 2026-40 - To Amend Title 16 (cont'd)\n")).toEqual([
      expect.objectContaining({ itemNumber: 'Ord 2026-40', title: null }),
    ]);
    expect(minutesHeadings("6.1. Ordinance 2025-41\nTo Amend Title 20 (cont'd)\n")[0].title).toBeNull();
  });

  it('a title that runs over a page break gives no title', () => {
    const numbered = ['6.1. Ordinance 2025-41', 'To Amend Title 20 of the Bloomington Municipal Code', '   Meeting Date: November 05, 2025', 'Re: Use Table'].join('\n');
    expect(minutesHeadings(numbered)[0].title).toBeNull();
    const numberedBlank = ['6.1. Ordinance 2025-41', 'To Amend Title 20 of the Bloomington Municipal Code', '', '2', 'Re: Use Table'].join('\n');
    expect(minutesHeadings(numberedBlank)[0].title).toBeNull();
    const agenda = ['   A. Ordinance 2026-38 - Amending Title 16 of the Bloomington Municipal Code', '', '1', '   on Short Term Rentals'].join('\n');
    expect(agendaHeadings(agenda)[0].title).toBeNull();
    const agendaFooter = ['   A. Ordinance 2026-38 - Amending Title 16 of the Bloomington Municipal Code', 'Meeting Date: November 18, 2026', '   on Short Term Rentals'].join('\n');
    expect(agendaHeadings(agendaFooter)[0].title).toBeNull();
  });

  it('a title with ~ ^ _ = # or @ gives no title', () => {
    for (const ch of ['~', '^', '_', '=', '#', '@']) {
      expect(minutesHeadings(`6.1. Resolution 21-35\nTo Modify ${ch} Local Income Tax\nDaily moved.\n`)[0].title).toBeNull();
    }
  });
});

describe('title edges: separator dashes and footnote marks', () => {
  it('drops every separator dash between the number and the title', () => {
    expect(agendaHeadings('   D. Ordinance 22-35 --To Amend the Traffic Calming Standards\n')[0].title).toBe('To Amend the Traffic Calming Standards');
    expect(agendaHeadings('   D. Ordinance 22-35 – — To Amend the Traffic Calming Standards\n')[0].title).toBe('To Amend the Traffic Calming Standards');
    expect(agendaHeadings('   A. Ordinance 2026-38 - Amending Title 16\n')[0].title).toBe('Amending Title 16');
    expect(minutesHeadings(`${two('', 'Ordinance 21-05 -- To Amend Title 8 of the Code [8:33pm]')}\n`)[0].title).toBe('To Amend Title 8 of the Code');
    expect(minutesHeadings(`${two('', 'Resolution 23-23 -A Resolution Approving a Thing [8:33pm]')}\n`)[0].title).toBe('A Resolution Approving a Thing');
  });

  it('strips trailing footnote asterisks only', () => {
    const numbered = '3.1. Resolution 2026-23\nA Resolution Reallocating Funds (Without Changing Other Allocations)**\n\nDaily moved.\n';
    expect(minutesHeadings(numbered)[0].title).toBe('A Resolution Reallocating Funds (Without Changing Other Allocations)');
    expect(agendaHeadings('   A. Ordinance 2026-38 - Amending Title 16 *\n')[0].title).toBe('Amending Title 16');
    expect(agendaHeadings('   A. Ordinance 2026-38 - Amending *Title* 16\n')[0].title).toBe('Amending *Title* 16');
    expect(agendaHeadings('   A. Ordinance 2026-38 - **\n')[0].title).toBeNull();
  });

  it('ignores a heading whose year has three digits', () => {
    expect(minutesHeadings('Ordinance 202-41 - To Amend Title 8 of the Code')).toEqual([]);
  });
});
