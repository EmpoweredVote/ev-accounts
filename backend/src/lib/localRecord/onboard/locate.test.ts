import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  amendmentSynopsis, documentPage, layoutText, locateFindings, pageOfLine, pdfLayout, sentencePages, type PdfLayout,
} from './locate.js';
import { minutesTextFromPdf, stripMargin } from './minutes.js';
import { packetSponsorSentences } from './packets.js';
import { sponsorSentencesFromDocument } from './sponsors.js';

const fixture = (p: string) => readFileSync(new URL(`./__fixtures__/${p}`, import.meta.url));
const text = (p: string) => fixture(p).toString('utf8');
/** A layout from layout text, cut into pages of `per` lines (page numbers from 1). */
const paged = (t: string, per: number): PdfLayout => {
  const lines = t.split('\n');
  const pages: PdfLayout['pages'] = [];
  for (let i = 0; i < lines.length; i += per) pages.push({ page: pages.length + 1, lines: lines.slice(i, i + per) });
  return { pages };
};
const pages = (...ps: string[][]): PdfLayout => ({ pages: ps.map((lines, k) => ({ page: k + 1, lines })) });

describe('pdfLayout', () => {
  it('joined page by page, it is exactly minutesTextFromPdf (so a line index names its page)', async () => {
    const bytes = new Uint8Array(fixture('minutes/2026-10-07.pdf'));
    const layout = await pdfLayout(bytes);
    expect(layout.pages.map((p) => p.page)).toEqual([1, 2, 3, 4]);
    expect(layoutText(layout)).toBe(await minutesTextFromPdf(bytes));
  });
});

describe('pageOfLine', () => {
  const layout = pages(['a', 'b'], ['c'], ['d', 'e', 'f']);
  it('maps an index of layoutText to its page', () => {
    expect([0, 1, 2, 3, 5].map((l) => pageOfLine(layout, l))).toEqual([1, 1, 2, 3, 3]);
  });
  it('is null out of range', () => {
    expect(pageOfLine(layout, 6)).toBeNull();
    expect(pageOfLine(layout, -1)).toBeNull();
  });
});

describe('documentPage', () => {
  const layout = pages(
    ['Agenda', 'Council Sponsor: CM Rollo'],
    ['Amendment 01 Synopsis: This amendment is sponsored by', 'Cm. Flaherty. It fixes a typo.', '', 'Council Sponsor: CM Rollo'],
    ['Submitted by: Cm. Asare'],
  );
  it('gives the one page a sentence is printed on, whatever its line wrapping', () => {
    expect(documentPage(layout, { sentence: 'This amendment is sponsored by Cm. Flaherty.' })).toBe(2);
    expect(documentPage(layout, { sentence: 'Submitted by: Cm. Asare' })).toBe(3);
  });
  it('is null when the sentence is printed on two pages, or on none', () => {
    expect(sentencePages(layout, 'Council Sponsor: CM Rollo')).toEqual([1, 2]);
    expect(documentPage(layout, { sentence: 'Council Sponsor: CM Rollo' })).toBeNull();
    expect(documentPage(layout, { sentence: 'Council Sponsor: CM Volan' })).toBeNull();
  });
  it('with a line, uses that line, and only when it holds the sentence', () => {
    expect(documentPage(layout, { sentence: 'Council Sponsor: CM Rollo', line: 5 })).toBe(2);
    expect(documentPage(layout, { sentence: 'Council Sponsor: CM Rollo', line: 1 })).toBe(1);
    expect(documentPage(layout, { sentence: 'Council Sponsor: CM Rollo', line: 0 })).toBeNull();
  });
  it('finds a minutes sentence through the margin column (the text the reader quotes is margin-stripped)', () => {
    const t = text('minutes/2021-05-05.txt');
    const s = sponsorSentencesFromDocument(stripMargin(t)).find((x) => x.label === 'Amendment 02')!;
    expect(documentPage(paged(t, 60), s)).toBe(1);
    expect(documentPage(paged(t, 20), s)).toBe(2);
  });
});

describe('amendmentSynopsis', () => {
  it('reads "<label> Synopsis:" verbatim, margin column dropped and wrapped lines joined', () => {
    const t = text('minutes/2021-05-05.txt');
    const s = sponsorSentencesFromDocument(stripMargin(t)).find((x) => x.label === 'Amendment 02')!;
    expect(amendmentSynopsis(paged(t, 60), s)).toBe(
      'This amendment is sponsored by Councilmembers Piedmont-Smith and Sims. It presents a compromise by allowing some '
      + 'carefully reviewed duplexes in residential neighborhoods. The text amends the allowed use table to allow '
      + '"Dwelling, duplex" as a conditional use in the R1, R2, and R3 zoning districts. It also makes changes to the '
      + 'conditional use permit process to require that conditional use permit petitions for the "Dwelling, duplex" use '
      + 'in the R1, R2, or R3 zones include a pre-submittal neighborhood meeting and are reviewed by the Board of Zoning '
      + 'Appeals.',
    );
  });

  it('is null when the paragraph stops before its sentence ends (a list follows: 2022-05-04 Amendment 01)', () => {
    const t = text('minutes/2022-05-04.txt');
    const s = sponsorSentencesFromDocument(stripMargin(t)).find((x) => x.label === 'Amendment 01')!;
    expect(s).toBeDefined();
    expect(amendmentSynopsis(paged(t, 400), s)).toBeNull();
  });

  it('is null when a page footer splits the paragraph (2021-04-07 Reasonable Condition 04 revised)', () => {
    const t = text('minutes/2021-04-07.txt');
    const s = sponsorSentencesFromDocument(stripMargin(t)).find((x) => x.label === 'Reasonable Condition 4')!;
    expect(amendmentSynopsis(paged(t, 2000), s)).toBeNull();
  });

  it('reads a packet form\'s own "Synopsis" below its names line (meeting file 17675)', () => {
    const t = text('packets/17675.txt');
    const s = packetSponsorSentences(t).found.find((x) => x.origin === 'form')!;
    expect(s.line).toBeTypeOf('number');
    expect(amendmentSynopsis(paged(t, 500), s)).toBe(
      'This amendment, sponsored by Councilmember Piedmont-Smith, corrects a rounding error in Section 1, Item 2, and '
      + 'reformats Section 1, Item 5 of the resolution to correct the percentage of the Juvenile Services LIT Special '
      + 'Tax and to improve readability through reformatting.',
    );
  });

  it('reads a form\'s "Synopsis and Intent" heading with a blank line under it (meeting file 10926)', () => {
    const t = text('packets/10926.txt');
    const s = packetSponsorSentences(t).found.find((x) => x.origin === 'form')!;
    expect(amendmentSynopsis(paged(t, 500), s)).toMatch(/^This amendment is sponsored by Cm\. Sgambelluri and would reduce the Jack Hopkins Fund \(#9508\), .* Jack Hopkins Fund\.$/);
  });

  it('is null when the form\'s synopsis runs onto the next page', () => {
    const t = text('packets/17675.txt');
    const s = packetSponsorSentences(t).found.find((x) => x.origin === 'form')!;
    const synAt = t.split('\n').findIndex((l) => /^Synopsis/.test(l.trim()));
    expect(amendmentSynopsis(paged(t, synAt + 2), s)).toBeNull();
  });

  it('is null for an item row, a nested label, two different paragraphs, or a motion glued on', () => {
    const one = pages(['Amendment 01 Synopsis: This amendment is sponsored by Cm. Rollo. It does A.']);
    expect(amendmentSynopsis(one, { label: null, sentence: 'This amendment is sponsored by Cm. Rollo.' })).toBeNull();
    expect(amendmentSynopsis(one, { label: 'Amendment 01', sentence: 'This amendment is sponsored by Cm. Rollo.' }))
      .toBe('This amendment is sponsored by Cm. Rollo. It does A.');
    // Another amendment's paragraph is never taken.
    expect(amendmentSynopsis(one, { label: 'Amendment 02', sentence: 'This amendment is sponsored by Cm. Rollo.' })).toBeNull();
    const nested = pages(['Amendment A to Amendment 01 Synopsis: This amendment is sponsored by Cm. Rollo. It does A.']);
    expect(amendmentSynopsis(nested, { label: 'Amendment 01', sentence: 'This amendment is sponsored by Cm. Rollo.' })).toBeNull();
    const two = pages(
      ['Amendment 01 Synopsis: This amendment is sponsored by Cm. Rollo. It does A.', ''],
      ['Amendment 01 Synopsis: This amendment is sponsored by Cm. Rollo. It does B.'],
    );
    expect(amendmentSynopsis(two, { label: 'Amendment 01', sentence: 'This amendment is sponsored by Cm. Rollo.' })).toBeNull();
    const motion = pages(['Amendment 01 Synopsis: This amendment is sponsored by Cm. Rollo. It does A.', 'Piedmont-Smith moved and Zulich seconded.']);
    expect(amendmentSynopsis(motion, { label: 'Amendment 01', sentence: 'This amendment is sponsored by Cm. Rollo.' })).toBeNull();
  });

  it('the same paragraph printed twice is one synopsis', () => {
    const twice = pages(
      ['Amendment 01 Synopsis: This amendment is sponsored by Cm. Rollo. It does A.', ''],
      ['Amendment 01 Synopsis: This amendment is sponsored by Cm. Rollo. It does A.'],
    );
    expect(amendmentSynopsis(twice, { label: 'Amendment 01', sentence: 'This amendment is sponsored by Cm. Rollo.' }))
      .toBe('This amendment is sponsored by Cm. Rollo. It does A.');
  });
});

describe('locateFindings', () => {
  const layout = pages(['Council Sponsor: CM Rollo'], ['Council Sponsor: CM Rollo']);
  const f: { label: string | null; found: { sentence: string; line: number }; documentPage?: number | null; synopsis?: string | null } =
    { label: null, found: { sentence: 'Council Sponsor: CM Rollo', line: 1 } };
  it('trusts a line only when the findings were read from this very text', () => {
    expect(locateFindings(layout, layoutText(layout), [f])[0].documentPage).toBe(2);
    expect(locateFindings(layout, 'other text', [f])[0].documentPage).toBeNull();
  });
  it('sets no synopsis on an item', () => {
    expect(locateFindings(layout, layoutText(layout), [f])[0].synopsis).toBeNull();
  });
});
