import { describe, it, expect } from 'vitest';
import { isPlaceSubject, demotionReason, isUsableSubject } from './subject.js';

/**
 * 🔴 THE CONTROLS ARE THE POINT OF THIS FILE, not the positive cases.
 *
 * A subject rule is cheap to write and expensive to get wrong: it fails silently, by
 * removing a county's best photograph before anyone sees it, and nothing downstream can
 * tell that from a county that simply has no good photograph. Two terms were already
 * written, measured against 213,188 titles and removed — `quadrangle` and `logo`.
 */

/** Titles that MUST survive both tiers. Each is a real place with a dangerous word in it. */
const MUST_SURVIVE = [
  // The worst error available: Cook County is the largest county in the batch.
  'File:Sears Tower from Lake Michigan.jpg',
  'File:Willis Tower (Sears Tower) Chicago skyline.jpg',
  'File:Target Field, Minneapolis.jpg',
  'File:Subway entrance at Times Square.jpg',
  // Six of these are in the corpus; none is a topographic map.
  'File:Bridges Auditorium, viewed across Marston Quadrangle.jpg',
  'File:Riverside City College Quadrangle Interior.jpg',
  // A surname is not a term.
  'File:Vaqueros Sandstone Sanborn County Park.jpg',
  'File:Gray M. Sanborn Elementary School.jpg',
  // `logo` caught all of these before it was removed.
  'File:Pacific Southwest Building & Holiday Inn Fresno Downtown with the new logo.jpg',
  'File:Shaw Butte School Hawks Logo, 2012 - panoramio.jpg',
  'File:Logo Signs Loop 202 Chandler.jpg',
  // The argument rank.ts makes: the county whose airfield IS the landmark.
  'File:Chino Airport aircraft, San Bernardino County.jpg',
  'File:Castle Air Museum, Atwater California.jpg',
  'File:ISS Museum exhibit, Indianapolis.jpg',
  // A right-of-way, with no drawing attached.
  'File:Cowboy Trail right-of-way near Rushville, NE.jpg',
  // Ordinary civic photographs that the batch is FOR.
  'File:Washington from the Cathedral - panoramio.jpg',
  'File:Downtown Phoenix Skyline 1 (6408553527).jpg',
  'File:Logan County Courthouse, Nebraska.jpg',
  'File:Cruise ship at the Port of Miami.jpg',
];

describe('Tier A — isPlaceSubject deletes, so it must be nearly empty', () => {
  it.each(MUST_SURVIVE)('keeps %s', (title) => {
    expect(isPlaceSubject(title)).toBe(true);
  });

  it('drops the scanned railway drawing that reached rank 3 in Connecticut', () => {
    expect(isPlaceSubject('File:Right-of-Way and Track Map, South Manchester Railroad, November, 1932 (reconstructed).jpg')).toBe(false);
  });

  it('drops architectural drawings uploaded as photographs', () => {
    expect(isPlaceSubject('File:Upper Floor Plan - Eli Whitney Armory, Barn, Hamden, CT HAER.jpg')).toBe(false);
    expect(isPlaceSubject('File:Site plan and floor plan - Titan One Missile Complex 2A.jpg')).toBe(false);
    expect(isPlaceSubject('File:Garage floor plan, sheet A-6. - Sainsevain Property.jpg')).toBe(false);
  });

  it('drops the studio graphics that ranked 4th and 18th for Maricopa County', () => {
    expect(isPlaceSubject('File:Social Media Mixed Icons - Banner (28018096810).jpg')).toBe(false);
    expect(isPlaceSubject('File:Google Android Figure - Banner (27904467960).jpg')).toBe(false);
  });

  // 🔴 The file extension rule could not see any of the above: they are all .jpg.
  it('catches what the file-extension rule cannot, because these are all .jpg', () => {
    const drawings = [
      'File:Right-of-Way and Track Map, South Manchester Railroad.jpg',
      'File:Upper Floor Plan - Eli Whitney Armory.jpg',
      'File:Social Media Mixed Icons - Banner.jpg',
    ];
    expect(drawings.every((t) => t.endsWith('.jpg'))).toBe(true);
    expect(drawings.filter(isPlaceSubject)).toEqual([]);
  });
});

describe('Tier B — demotionReason orders, and must never delete', () => {
  it.each(MUST_SURVIVE)('does not demote %s', (title) => {
    expect(demotionReason(title)).toBeNull();
  });

  it('demotes all ten of the car-show titles that owned Jefferson County, Colorado', () => {
    const jefferson = [
      'File:1956 Chevrolet Bel Air Nomad, right side, DQ Littleton Car Show 2026-07-12.jpg',
      'File:1969 Chevrolet Camaro SS 350, blue, left side, DQ Littleton Car Show 2026-08-01.jpg',
      'File:1970 Chevrolet Chevelle, green, right side, Golden Super Cruise 2026-10-03.jpg',
      'File:1965 Ford Mustang hardtop, red, Golden Super Cruise 2026-10-03.jpg',
      'File:Chevrolet Corvette Z06 C8, white, Golden Super Cruise 2026-07-04.jpg',
      'File:1971 Chevrolet Monte Carlo SS 454, red & black, Golden Super Cruise 2026-10-03.jpg',
      'File:1969 Ford Mustang SportsRoof, 351, red, Golden Super Cruise 2026-09-05.jpg',
      'File:1970 Dodge Challenger TA, purple, Golden Super Cruise 2026-05-02.jpg',
      'File:1968 Chevrolet Impala Custom SS, rear left side, Carmody Middle School Car Show.jpg',
      'File:1965 Ford Mustang GT, Coffee & Cars – Littleton 2016-07-04.jpg',
    ];
    expect(jefferson.map(demotionReason)).toEqual(Array(10).fill('event'));
  });

  // 🔴 The rule reads the EVENT, never the make or the year. A rule that read those would
  // reject the Lincoln Highway and the Ford County Courthouse.
  it('reads the event, never the make or the year', () => {
    expect(demotionReason('File:1920 Lincoln Highway marker, Nebraska.jpg')).toBeNull();
    expect(demotionReason('File:Ford County Courthouse, Kansas.jpg')).toBeNull();
    expect(demotionReason('File:Dodge City, Kansas Front Street.jpg')).toBeNull();
  });

  it('demotes the chain storefronts that filled the Birmingham page', () => {
    expect(demotionReason('File:Woolco Wal-Mart Fairfield, AL (7728171792).jpg')).toBe('retail');
    expect(demotionReason('File:Kmart Birmingham, AL (7727899364).jpg')).toBe('retail');
    expect(demotionReason('File:Whole Foods Market & Mile High Wine and Spirits, Lakewood, CO.jpg')).toBe('retail');
    expect(demotionReason('File:Lord & Taylor Dicks Best Buy - Meriden Mall Meriden, CT June 2016.jpg')).toBe('retail');
  });

  /**
   * ⚠ A KNOWN HOLE, ASSERTED SO IT CANNOT BE FORGOTTEN.
   *
   * `Target - Enfield Square` was rank 2 for Connecticut's Capitol Planning Region and is
   * NOT demoted, because the term that would catch it also catches Target Field. The same
   * trade was made for Sears and for Subway. Three chains therefore sail through.
   *
   * 🔴 THIS IS NOT A BUG TO FIX BY ADDING THE TERM. It is the limit of reading titles, and
   * it is the case for looking at the rendered frame instead. Until that exists, these
   * reach the operator.
   */
  it('does NOT demote the three chains whose names are also landmarks, by design', () => {
    expect(demotionReason('File:Target - Enfield Square Enfield, CT May 2018.jpg')).toBeNull();
    expect(demotionReason('File:Sears at the mall, Chicago.jpg')).toBeNull();
    expect(demotionReason('File:Subway sandwich shop, Main Street.jpg')).toBeNull();
    // …and that is the price of these three staying visible:
    expect(isPlaceSubject('File:Sears Tower from Lake Michigan.jpg')).toBe(true);
    expect(demotionReason('File:Target Field, Minneapolis.jpg')).toBeNull();
    expect(demotionReason('File:Subway entrance at Times Square.jpg')).toBeNull();
  });

  it('demotes building sites and car parks', () => {
    expect(demotionReason('File:The new Intermountain Health Lutheran Hospital, under construction 2023-03-30.jpg')).toBe('site_works');
    expect(demotionReason('File:Oakland Bay Bridge Demolition 45728.jpg')).toBe('site_works');
    expect(demotionReason('File:Parking garage at Hayward station, March 2018.JPG')).toBe('site_works');
  });

  // 🟢 The difference between Tier A and Tier B, asserted rather than described.
  it('keeps everything it demotes, because a demoted photograph is still a real place', () => {
    const demoted = [
      'File:Kmart Birmingham, AL (7727899364).jpg',
      'File:1956 Chevrolet Bel Air Nomad, DQ Littleton Car Show 2026-07-12.jpg',
      'File:Parking garage at Hayward station, March 2018.JPG',
    ];
    expect(demoted.every((t) => demotionReason(t) !== null)).toBe(true);
    expect(demoted.every(isPlaceSubject)).toBe(true);
  });
});

describe('isUsableSubject — the screen the category lane never had', () => {
  it('drops the TIFF that reached Arapahoe County', () => {
    const t = 'File:4219 South Alton Street in Greenwood Village, Colorado (3 June 2024).tif';
    expect(isUsableSubject(t)).toBe(false);
    // 🔴 Tier A alone would have let it through: it is not a drawing and not a graphic.
    expect(isPlaceSubject(t)).toBe(true);
  });

  it('drops aerial survey tiles and orbital frames on this lane too', () => {
    expect(isUsableSubject('File:M 3808745 se 16 060 20200607.tif')).toBe(false);
    expect(isUsableSubject('File:ISS047-E-26819 - View of Earth.jpg')).toBe(false);
  });

  it('still drops what Tier A drops', () => {
    expect(isUsableSubject('File:Right-of-Way and Track Map, South Manchester Railroad.jpg')).toBe(false);
  });

  it.each(MUST_SURVIVE)('keeps %s', (title) => {
    expect(isUsableSubject(title)).toBe(true);
  });
});
