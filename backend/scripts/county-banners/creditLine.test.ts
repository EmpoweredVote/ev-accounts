import { describe, it, expect } from 'vitest';
import {
  stripHtml, countyKey, titleOf, creditLine, parseCreditLine, explainCreditLine, splitFirst, UnshippableCredit,
  type BannerRow,
} from './creditLine';

const row = (over: Partial<BannerRow> = {}): BannerRow => ({
  countyName: 'Adams County',
  stateUsps: 'NE',
  commonsTitle: 'File:Elgin, Nebraska 2nd from Cedar 1.JPG',
  author: '<a href="//commons.wikimedia.org/wiki/User:Someone" title="User:Someone">Someone</a>',
  licence: 'CC BY-SA 4.0',
  width: 3941,
  height: 2954,
  verticalAnchor: 0.35,
  ...over,
});

describe('stripHtml', () => {
  it('takes the visible text of an anchor', () => {
    expect(stripHtml('<a href="/x" title="y">SharonPapierdreams</a>')).toBe('SharonPapierdreams');
  });

  // 🔴 the redlink shape: the &amp; entities live in the href, never in the visible text
  it('drops a redlink anchor without letting its href leak', () => {
    const raw = '<a href="//commons.wikimedia.org/w/index.php?title=User:X&amp;action=edit&amp;redlink=1"'
      + ' class="new" title="User:X (page does not exist)">X</a>';
    expect(stripHtml(raw)).toBe('X');
  });

  it('leaves plain text alone', () => {
    expect(stripHtml('Amy Huser')).toBe('Amy Huser');
  });

  it('keeps a name with brackets and punctuation', () => {
    expect(stripHtml('<a href="/f">inkknife_2000 (7.5 million views +)</a>'))
      .toBe('inkknife_2000 (7.5 million views +)');
  });

  it('decodes entities that DO reach the visible text', () => {
    expect(stripHtml('<a href="/f">Bill &amp; Ben</a>')).toBe('Bill & Ben');
    expect(stripHtml('Caf&#233; Society')).toBe('Café Society');
    expect(stripHtml('A&#x26;B')).toBe('A&B');
  });

  // 🔴🔴 THE ORDER CONTROL. Decoding before stripping would turn `&lt;b&gt;` into a tag and
  // then eat it; this asserts the visible text survives, which only the right order gives.
  it('strips tags BEFORE decoding, so escaped markup survives as text', () => {
    expect(stripHtml('a &lt;b&gt; c')).toBe('a <b> c');
    expect(stripHtml('<i>a</i> &lt;b&gt;')).toBe('a <b>');
  });

  it('collapses whitespace and trims', () => {
    expect(stripHtml('  <a>  Two   Words  </a> ')).toBe('Two Words');
  });

  it('returns empty for markup with no text, so the caller can refuse it', () => {
    expect(stripHtml('<a href="/x"></a>')).toBe('');
  });
});

describe('countyKey', () => {
  it('matches the live Indiana keys', () => {
    expect(countyKey('Adams County', 'IN')).toBe('adams-county-in');
    expect(countyKey('St. Joseph County', 'IN')).toBe('st-joseph-county-in');
    expect(countyKey('DeKalb County', 'IN')).toBe('dekalb-county-in');
    expect(countyKey('LaPorte County', 'IN')).toBe('laporte-county-in');
  });
  it('handles Nebraska two-word names', () => {
    expect(countyKey('Box Butte County', 'NE')).toBe('box-butte-county-ne');
    expect(countyKey('Scotts Bluff County', 'NE')).toBe('scotts-bluff-county-ne');
    expect(countyKey('Keya Paha County', 'NE')).toBe('keya-paha-county-ne');
  });
  // ⚠ not every county is a County
  it('does not assume the word County', () => {
    expect(countyKey('Orleans Parish', 'LA')).toBe('orleans-parish-la');
    expect(countyKey('North Slope Borough', 'AK')).toBe('north-slope-borough-ak');
  });
  it('never leaves a space, which would steal the title', () => {
    expect(countyKey("O'Brien County", 'IA')).toBe('o-brien-county-ia');
    expect(countyKey('Doña Ana County', 'NM')).toBe('dona-ana-county-nm');
  });
});

describe('titleOf', () => {
  it('drops the File: prefix and the extension', () => {
    expect(titleOf('File:Elgin, Nebraska 2nd from Cedar 1.JPG')).toBe('Elgin, Nebraska 2nd from Cedar 1');
  });
  it('keeps a hyphen inside the title', () => {
    expect(titleOf('File:Muensterberg Plaza and Clock Tower - June 2015 02.jpg'))
      .toBe('Muensterberg Plaza and Clock Tower - June 2015 02');
  });
  it('turns underscores into spaces', () => {
    expect(titleOf('File:Cedar_River_at_Hwy_56.JPG')).toBe('Cedar River at Hwy 56');
  });
  it('does not eat a dot that is not an extension', () => {
    expect(titleOf('File:St. Paul church 1.jpg')).toBe('St. Paul church 1');
  });
});

describe('creditLine', () => {
  it('produces the Indiana shape exactly', () => {
    expect(creditLine(row({
      countyName: 'Adams County', stateUsps: 'IN',
      commonsTitle: 'File:Muensterberg Plaza and Clock Tower - June 2015 02.jpg',
      author: 'Amy Huser', licence: 'Public domain',
      width: 3941, height: 2954, verticalAnchor: 0.35,
    }))).toBe('  //   adams-county-in - Muensterberg Plaza and Clock Tower - June 2015 02 | Amy Huser | Public domain (3941x2954, anchor 0.35)');
  });

  it('omits the anchor when there is none, rather than writing a wrong one', () => {
    const line = creditLine(row({ verticalAnchor: null }));
    expect(line).toContain('(3941x2954)');
    expect(line).not.toContain('anchor');
  });

  // 🔴 the refusals — each must throw, or the credit vanishes into `uncredited` in silence
  it('refuses a pipe in the author', () => {
    expect(() => creditLine(row({ author: 'A | B' }))).toThrow(UnshippableCredit);
  });
  it('refuses a pipe in the title', () => {
    expect(() => creditLine(row({ commonsTitle: 'File:A | B.jpg' }))).toThrow(UnshippableCredit);
  });
  it('refuses an author that was markup with no text', () => {
    expect(() => creditLine(row({ author: '<a href="/x"></a>' }))).toThrow(/no author/);
  });
  it('refuses a missing licence', () => {
    expect(() => creditLine(row({ licence: '   ' }))).toThrow(/no licence/);
  });
  it('refuses unusable dimensions', () => {
    expect(() => creditLine(row({ width: 0 }))).toThrow(/dimensions/);
  });
});

describe('parseCreditLine — read it back the way the generator does', () => {
  it('round-trips a line this module wrote', () => {
    const r = row({ author: 'Amy Huser', licence: 'Public domain' });
    const got = parseCreditLine(creditLine(r));
    expect(got).toEqual({
      key: 'adams-county-ne',
      title: 'Elgin, Nebraska 2nd from Cedar 1',
      author: 'Amy Huser',
      licence: 'Public domain',
    });
  });

  it('round-trips a title that contains the key separator', () => {
    const line = creditLine(row({
      commonsTitle: 'File:Muensterberg Plaza and Clock Tower - June 2015 02.jpg',
      author: 'Amy Huser', licence: 'Public domain',
    }));
    expect(parseCreditLine(line)?.title).toBe('Muensterberg Plaza and Clock Tower - June 2015 02');
  });

  // 🔴🔴 THE CONTROL THE WHOLE FILE EXISTS FOR, and it must name the rule that fired.
  // Asserting only "returns null" let a tamper on the key rule pass unnoticed: the line also
  // fails the three-fields rule, so the suite stayed green with the key rule broken.
  it('rejects the shape that lands in `uncredited`, ON THE KEY RULE', () => {
    const r = explainCreditLine('  //   EvansvilleSkyline.jpg | Vasiliymeshko | CC BY-SA 4.0');
    expect(r.ok).toBe(false);
    expect(r).toMatchObject({ why: 'no key separator' });
  });
  it('rejects a line with too few fields, ON THE FIELD-COUNT RULE', () => {
    expect(explainCreditLine('  //   a-county-in - Title | Author')).toMatchObject({ why: 'expected 3 fields, found 2' });
  });
  it('rejects a line with too many fields, ON THE FIELD-COUNT RULE', () => {
    expect(explainCreditLine('  //   a-county-in - Title | A | B | C')).toMatchObject({ why: 'expected 3 fields, found 4' });
  });
  // ⚠ there is no 'empty key' case to test: the regex eats the leading whitespace, so a line
  // written with nothing before the dash arrives with no ' - ' in it and is refused on the key
  // rule. Asserting the rule it ACTUALLY fires on is how that was discovered.
  it('a line with nothing before the dash fails on the key rule, not a separate one', () => {
    expect(explainCreditLine('  //    - Title | Author | CC0')).toMatchObject({ why: 'no key separator' });
  });
  it('rejects an empty author, ON THE AUTHOR RULE', () => {
    expect(explainCreditLine('  //   a-county-in - Title |  | CC0')).toMatchObject({ why: 'empty author' });
  });
  it('rejects a line that is not a comment', () => {
    expect(explainCreditLine("'18001': { state: 'IN' },")).toMatchObject({ why: 'not a comment line' });
  });
  // ⚠ a note beside a credit must not read as one
  it('rejects an aside', () => {
    expect(explainCreditLine('  // ⚠ anchored low because the roof sits high')).toMatchObject({ why: 'no key separator' });
  });
  it('every rejection names a rule, so no two rules can hide each other', () => {
    const bad = [
      "'18001': {}", '  //   no-dash-here | a | b', '  //    - t | a | l',
      '  //   k - t | a', '  //   k - t | | l', '  //   k - | a | l',
    ];
    const whys = bad.map((l) => (explainCreditLine(l) as { why: string }).why);
    expect(whys.every((w) => typeof w === 'string' && w.length > 0)).toBe(true);
    expect(new Set(whys).size).toBeGreaterThan(3);
  });
});

describe('splitFirst', () => {
  it('splits once, at the first separator', () => {
    expect(splitFirst('a - b - c', ' - ')).toEqual(['a', 'b - c']);
  });
  it('returns the whole string when the separator is absent', () => {
    expect(splitFirst('abc', ' - ')).toEqual(['abc', '']);
  });
});
