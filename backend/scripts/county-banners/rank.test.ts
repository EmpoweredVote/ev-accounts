import { describe, it, expect } from 'vitest';
import { rankCandidates, selectSpread, spreadKmFor, selectDiverse, normaliseAuthor, titleKey, MAX_PER_AUTHOR, PAGE_SIZE } from './rank.js';
import type { CandidateFile } from './types.js';

const c = (title: string, width: number, height: number): CandidateFile => ({
  title, url: 'u', width, height, licence: 'CC BY 4.0', author: 'A', date: null,
  sourceCategory: 'c', lat: null, lon: null,
});

describe('rankCandidates', () => {
  it('prefers a source with vertical slack over one already at the asset ratio', () => {
    // 3.148:1 has NO slack; the operator could set neither crop lever on it.
    const flat = c('flat.jpg', 3148, 1000);
    const tall = c('tall.jpg', 3000, 2000);
    expect(rankCandidates([flat, tall])[0].title).toBe('tall.jpg');
  });

  it('prefers a larger source at equal shape', () => {
    expect(rankCandidates([c('small.jpg', 1800, 1200), c('big.jpg', 3000, 2000)])[0].title).toBe('big.jpg');
  });

  it('is a total order with no ties, so the ranking is reproducible', () => {
    const items = [c('b.jpg', 2000, 1200), c('a.jpg', 2000, 1200), c('c.jpg', 2000, 1200)];
    expect(rankCandidates(items).map((x) => x.title)).toEqual(rankCandidates([...items].reverse()).map((x) => x.title));
  });

  it('does not rank by category name', () => {
    const a = { ...c('a.jpg', 2000, 1200), sourceCategory: 'Category:Zebra' };
    const b = { ...c('b.jpg', 2000, 1200), sourceCategory: 'Category:Aardvark' };
    expect(rankCandidates([a, b]).map((x) => x.title)).toEqual(['a.jpg', 'b.jpg']);
  });

  it('does not mutate its input', () => {
    const items = [c('b.jpg', 1800, 1200), c('a.jpg', 3000, 2000)];
    rankCandidates(items);
    expect(items.map((x) => x.title)).toEqual(['b.jpg', 'a.jpg']);
  });

  it('shows five at a time', () => { expect(PAGE_SIZE).toBe(5); });
});

describe('rankCandidates — slack is a threshold, not a prize', () => {
  it('prefers an ordinary landscape over an ordinary portrait', () => {
    // Slack rises monotonically with tallness, so a naive sort puts every portrait
    // above every landscape. On a county with hundreds of candidates and a page of
    // five, that is suppression, not ordering.
    const landscape = c('landscape.jpg', 4000, 2667);
    const portrait = c('portrait.jpg', 2667, 4000);
    expect(rankCandidates([portrait, landscape])[0].title).toBe('landscape.jpg');
  });

  it('puts a tall vertical strip below an ordinary landscape', () => {
    expect(rankCandidates([c('strip.jpg', 1700, 5000), c('landscape.jpg', 4000, 2667)])[0].title).toBe('landscape.jpg');
  });

  it('still rejects a source with no slack at all in favour of one that has some', () => {
    expect(rankCandidates([c('flat.jpg', 3148, 1000), c('landscape.jpg', 4000, 2667)])[0].title).toBe('landscape.jpg');
  });
});

/**
 * 🔴 THE REGRESSION THIS GUARDS. On California 2026-12-06 both counties the operator sent
 * back had all five options inside one car park — Merced 0.37 km across (Castle Air
 * Museum), San Bernardino 0.64 km (Chino), in the largest county in the contiguous US.
 */
const at = (title: string, lat: number, lon: number): CandidateFile => ({
  title, url: 'u', width: 4000, height: 2000, licence: 'CC BY 4.0', author: 'A', date: null,
  sourceCategory: 'c', lat, lon,
});

describe('selectSpread', () => {
  // A museum cluster: ten strong candidates within ~400 m, then real places further out.
  const museum = Array.from({ length: 10 }, (_, i) => at(`plane${i}.jpg`, 37.368 + i * 0.0005, -120.579));
  const elsewhere = [
    at('house.jpg', 37.47, -120.85),
    at('campus.jpg', 37.36, -120.42),
    at('reservoir.jpg', 37.06, -121.07),
    at('town.jpg', 37.30, -120.48),
  ];

  it('refuses to fill the page from one cluster', () => {
    const page = selectSpread(rankCandidates([...museum, ...elsewhere]), 5);
    const planes = page.filter((f) => f.title.startsWith('plane'));
    expect(planes).toHaveLength(1);
    expect(page).toHaveLength(5);
  });

  it('keeps the top-ranked candidate, cluster or not — it narrows, it does not overrule', () => {
    const ranked = rankCandidates([...museum, ...elsewhere]);
    expect(selectSpread(ranked, 5)[0].title).toBe(ranked[0].title);
  });

  it('returns the page in rank order, not in the order spreading happened to find it', () => {
    const ranked = rankCandidates([...museum, ...elsewhere]);
    const page = selectSpread(ranked, 5);
    const positions = page.map((f) => ranked.findIndex((r) => r.title === f.title));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('never ships a short page: a county genuinely all in one town still gets five', () => {
    const page = selectSpread(rankCandidates(museum), 5);
    expect(page).toHaveLength(5);
  });

  it('scales the rule to the county, so a small county can still offer five', () => {
    // Everything inside ~3 km, as a dense city county would be.
    const city = Array.from({ length: 12 }, (_, i) => at(`c${i}.jpg`, 37.75 + i * 0.002, -122.44));
    expect(selectSpread(rankCandidates(city), 5)).toHaveLength(5);
  });

  it('passes a short list straight through', () => {
    const three = elsewhere.slice(0, 3);
    expect(selectSpread(rankCandidates(three), 5)).toHaveLength(3);
  });

  it('does not drop a candidate that has no coordinates', () => {
    const noGeo = c('caption-found.jpg', 4000, 2000);
    const page = selectSpread(rankCandidates([...museum, noGeo]), 5);
    expect(page).toHaveLength(5);
  });
});

// ──────────────────────────────────────────────────────────────────────────────────────
// Added 2026-12-09, after the operator asked why the metro batch was storefronts and cars.
// ──────────────────────────────────────────────────────────────────────────────────────

const ca = (
  title: string,
  author: string,
  lat: number | null = null,
  lon: number | null = null,
): CandidateFile => ({
  title, url: 'u', width: 3000, height: 2000, licence: 'CC BY 4.0', author, date: null,
  sourceCategory: 'c', lat, lon,
});

describe('normaliseAuthor', () => {
  it('sees one person behind Commons HTML', () => {
    expect(normaliseAuthor('<a href="//commons.wikimedia.org/wiki/User:Treegrow">treegrow</a>'))
      .toBe(normaliseAuthor('treegrow'));
  });
  it('does not merge two different people', () => {
    expect(normaliseAuthor('<a>Ammodramus</a>')).not.toBe(normaliseAuthor('<a>Treegrow</a>'));
  });
});

describe('titleKey', () => {
  it('collapses the four re-uploads of one District of Columbia frame', () => {
    const variants = [
      'File:DC People and Places 03728-HDR (25760603770).jpg',
      'File:DC People and Places 03728-HDR-Edit-Edit (26007539166).jpg',
      'File:DC People and Places 03728-HDR-Edit-Edit-Edit (26007545286).jpg',
      'File:DC People and Places 03728-HDR-Edit-Edit-Edit-Edit (25428728844).jpg',
    ];
    expect(new Set(variants.map(titleKey)).size).toBe(1);
  });

  it('collapses parenthesised sequence numbers of one junction', () => {
    expect(titleKey('File:Loop 202 and US 60 Interchange (3) (6155827029).jpg'))
      .toBe(titleKey('File:Loop 202 and US 60 Interchange (7) (6156366820).jpg'));
  });

  // 🔴 THE CONTROL THAT DECIDED THE RULE: a BARE trailing number is never stripped.
  it('keeps two different roads apart', () => {
    expect(titleKey('File:Interstate 5 in Oregon.jpg')).not.toBe(titleKey('File:Interstate 80 in Oregon.jpg'));
    expect(titleKey('File:Nebraska Highway 14.jpg')).not.toBe(titleKey('File:Nebraska Highway 44.jpg'));
  });
});

describe('selectDiverse', () => {
  it('breaks up the one photographer who owned Jefferson County, Colorado', () => {
    // Ten by one person at car shows, then three other people elsewhere in the county.
    const pool = [
      ...Array.from({ length: 10 }, (_, i) => ca(`Car ${i}, Golden Super Cruise.jpg`, 'Jeffrey Beall', 39.7 + i * 0.001, -105.2)),
      ca('Red Rocks Amphitheatre.jpg', 'Ammodramus', 39.665, -105.205),
      ca('Golden, Colorado downtown.jpg', 'Xnatedawgx', 39.755, -105.222),
      ca('South Table Mountain.jpg', 'Hustvedt', 39.74, -105.19),
    ];
    const page = selectDiverse(rankCandidates(pool), 5);
    const authors = new Set(page.map((f) => normaliseAuthor(f.author)));
    expect(authors.size).toBe(4);
    // Demotion did the other half of the work: the cars are last, not first.
    expect(page[0].title).not.toMatch(/Super Cruise/);
  });

  /**
   * 🔴🔴 THE RULE MUST RELAX. Measured before it was written: 88 of 253 stored pools hold
   * fewer than five photographers, and 52 already had all five options from one person.
   * Indiana's median county has 25 files by 5 people. A strict rule would have cut those
   * counties to a single option and reported it as if the county had nothing.
   */
  it('still fills the page for a county with exactly one photographer', () => {
    const pool = Array.from({ length: 12 }, (_, i) => ca(`Nebraska scene ${i}.JPG`, 'Ammodramus', 41.0 + i * 0.3, -100.0 + i * 0.3));
    const page = selectDiverse(rankCandidates(pool), 5);
    expect(page).toHaveLength(5);
    expect(new Set(page.map((f) => f.title)).size).toBe(5);
  });

  /**
   * 🔴 THIS IS THE TEST THAT ACTUALLY HOLDS THE RELAXING PASSES. Its first version did not:
   * removing them left the suite green, because the last pass fills the page from rank order
   * and the fixture had no near-duplicates for it to pick up. One photographer, four
   * re-uploads of one scene at the top of the ranking, and four other scenes below — the
   * last pass alone would hand back the same picture four times.
   */
  it('does not hand a single-photographer county the same picture four times', () => {
    const pool = [
      ca('Scene A (111111111).jpg', 'Ammodramus'),
      ca('Scene A-Edit (222222222).jpg', 'Ammodramus'),
      ca('Scene A-Edit-Edit (333333333).jpg', 'Ammodramus'),
      ca('Scene A-Edit-Edit-Edit (444444444).jpg', 'Ammodramus'),
      ca('Scene B.jpg', 'Ammodramus'),
      ca('Scene C.jpg', 'Ammodramus'),
      ca('Scene D.jpg', 'Ammodramus'),
      ca('Scene E.jpg', 'Ammodramus'),
    ];
    const page = selectDiverse(rankCandidates(pool), 5);
    expect(page).toHaveLength(5);
    expect(new Set(page.map((f) => titleKey(f.title))).size).toBe(5);
  });

  it('never ships a short page, however thin the county', () => {
    for (const n of [1, 2, 3, 4, 6, 20]) {
      const pool = Array.from({ length: n }, (_, i) => ca(`f${i}.jpg`, 'One Person'));
      expect(selectDiverse(rankCandidates(pool), 5)).toHaveLength(Math.min(n, 5));
    }
  });

  it('prefers a different photograph over a near-duplicate by the same hand', () => {
    const pool = [
      ca('Scene 03728-HDR (111111111).jpg', 'treegrow'),
      ca('Scene 03728-HDR-Edit-Edit (222222222).jpg', 'treegrow'),
      ca('Courthouse square.jpg', 'Someone Else'),
    ];
    const page = selectDiverse(rankCandidates(pool), 2);
    expect(new Set(page.map((f) => titleKey(f.title))).size).toBe(2);
  });
});

describe('rankCandidates — demotion', () => {
  it('puts a car show behind a landscape of identical geometry', () => {
    const show = c('1970 Chevrolet Chevelle, Golden Super Cruise 2026-10-03.jpg', 3000, 2000);
    const land = c('South Table Mountain.jpg', 3000, 2000);
    expect(rankCandidates([show, land]).map((x) => x.title)[0]).toBe('South Table Mountain.jpg');
  });

  it('puts a chain store behind an ordinary building of identical geometry', () => {
    const shop = c('Kmart Birmingham, AL (7727899364).jpg', 3000, 2000);
    const civic = c('Birmingham skyline.jpg', 3000, 2000);
    expect(rankCandidates([shop, civic]).map((x) => x.title)[0]).toBe('Birmingham skyline.jpg');
  });

  /**
   * 🔴 DEMOTION SITS BELOW THE SLACK KEY ON PURPOSE. An uncroppable landscape is not a
   * better offer than a croppable high street: the operator could move neither lever on it.
   */
  it('does not promote an uncroppable photograph over a croppable demoted one', () => {
    const flatLand = c('Panorama with no slack.jpg', 3148, 1000);
    const tallShop = c('Kmart Birmingham, AL.jpg', 3000, 2000);
    expect(rankCandidates([flatLand, tallShop])[0].title).toBe('Kmart Birmingham, AL.jpg');
  });

  it('still never deletes: everything in, everything out', () => {
    const items = [
      c('Kmart Birmingham, AL.jpg', 3000, 2000),
      c('1970 Chevrolet Chevelle, Golden Super Cruise.jpg', 3000, 2000),
      c('Birmingham skyline.jpg', 3000, 2000),
    ];
    expect(rankCandidates(items)).toHaveLength(3);
  });
});

describe('selectDiverse — the photographer cap is 2, not 1', () => {
  /**
   * 🔴 THE POLK COUNTY REGRESSION, as a test. Two panoramas by one photographer at the top of
   * the ranking, then weaker options by three other people. A cap of 1 kept one panorama and
   * filled the rest of the page with the weaker options; a cap of 2 keeps both.
   */
  it('keeps a photographer\'s SECOND photograph ahead of a stranger\'s fourth-best', () => {
    const pool = [
      ca('Bartow Thompson Cigar Factory pano01.jpg', 'Ebyabe'),
      ca('Davenport Hist Dist City Hall pano01.jpg', 'Ebyabe'),
      ca('Haines City Police FL - dodge Charger.jpg', 'Someone'),
      ca('Burlington Coat Factory - Lakeland Square Mall.jpg', 'Another'),
      ca('Legoland Florida 14 (6827665345).jpg', 'Third'),
      ca('Fantasy of Flight Golden Hill.jpg', 'Fourth'),
    ];
    const page = selectDiverse(rankCandidates(pool), 5).map((f) => f.title);
    expect(page).toContain('Davenport Hist Dist City Hall pano01.jpg');
    expect(page).toContain('Bartow Thompson Cigar Factory pano01.jpg');
  });

  /**
   * 🔴 THE FIXTURE MUST PUT THE PROLIFIC PHOTOGRAPHER AT THE TOP OF THE RANKING, or the cap is
   * not what the test is reading. Its first version gave every file identical geometry, so the
   * TITLE TIEBREAK decided the order — "Courthouse" sorts above "Scene 0" — and the three
   * strangers came first whether a cap existed or not. Removing the cap entirely left it green.
   * Here the prolific one's files are larger, so without a cap they take all five slots.
   */
  it('still refuses to let one photographer own the page', () => {
    const big = (title: string, author: string) => ({ ...ca(title, author), width: 4000, height: 2600 });
    const small = (title: string, author: string) => ({ ...ca(title, author), width: 1800, height: 1180 });
    const pool = [
      ...Array.from({ length: 10 }, (_, i) => big(`Scene ${i} by the prolific one.jpg`, 'Prolific')),
      small('Courthouse.jpg', 'B'), small('Riverfront.jpg', 'C'), small('Main Street.jpg', 'D'),
    ];
    // The control: the prolific photographer really does hold the top of the ranking.
    expect(rankCandidates(pool).slice(0, 5).every((f) => normaliseAuthor(f.author) === 'prolific')).toBe(true);

    const page = selectDiverse(rankCandidates(pool), 5);
    const fromProlific = page.filter((f) => normaliseAuthor(f.author) === 'prolific').length;
    expect(fromProlific).toBe(MAX_PER_AUTHOR);
    expect(new Set(page.map((f) => normaliseAuthor(f.author))).size).toBe(4);
  });

  /** ⚠ The cap must never cost a county its page; the relaxing passes still run. */
  it('fills the page from one photographer when there is nobody else', () => {
    const pool = Array.from({ length: 9 }, (_, i) => ca(`Scene ${i}.jpg`, 'Only One'));
    expect(selectDiverse(rankCandidates(pool), 5)).toHaveLength(5);
  });
});
