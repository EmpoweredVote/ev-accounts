/**
 * The coordinate lane, and the two publishers that would otherwise swamp it.
 *
 * Measured 2026-12-02 against Commons, counted against our own G4020 polygons:
 *   Allen County   shortlist 5  ->  542 real photographs inside the county, never swept
 *   Pulaski County shortlist 5  ->   65
 *   Pike County    shortlist 2  ->   23   (its geometry lane had found nothing at all)
 * Pike's first fourteen raw hits were aerial survey tiles and ISS frames. Without the exclusion
 * below the lane would have reported 99 new candidates for a county that had none.
 */
import { describe, it, expect } from 'vitest';
import { geosearchCounty, isPlacePhotograph, tiles, CELL_DEGREES } from './geosearch.js';
import type { ApiFn } from './sweep.js';

describe('isPlacePhotograph', () => {
  it('rejects USDA NAIP aerial survey tiles, which pass every other test this pipeline has', () => {
    expect(isPlacePhotograph('File:M 3808745 se 16 060 20200607.tif')).toBe(false);
    expect(isPlacePhotograph('File:M 4008601 ne 16 h 20160613.tif')).toBe(false);
  });

  it('rejects ISS photographs of Earth, which are geotagged below the SPACECRAFT', () => {
    // The same frame is "in" Pike County, Indiana and in a county in Kansas.
    expect(isPlacePhotograph('File:ISS047-E-26819 - View of Earth.jpg')).toBe(false);
    expect(isPlacePhotograph('File:ISS023-E-48671 - View of Earth.jpg')).toBe(false);
  });

  it('rejects SHUTTLE and SKYLAB frames too — ISS was never the only programme', () => {
    // 🔴 Every one of these was ADMITTED by the ISS-only pattern and reached a real shortlist.
    // Measured on Nebraska 2026-12-05: 12 frames, 11 counties, 5 at option 0, and the only
    // option at all in Arthur (31005) and Logan (31113).
    for (const t of [
      'File:STS122-E-9476 - View of Earth.jpg',   // Arthur 31005, option 0 of 1
      'File:STS131-E-13828 - View of Earth.jpg',  // Logan 31113, option 0 of 1
      'File:STS131-E-13834 - View of Earth.jpg',  // Nuckolls 31129 — outranked the operator's pick
      'File:STS126-E-21318 - View of Earth.jpg',  // Gosper 31073, option 0 of 2
      'File:STS133-E-13713 - View of Earth.jpg',
      'File:SL2-13-220 - View of Earth.jpg',      // Skylab: no `E-` segment at all
      'File:SL2-10-128 - View of Earth.jpg',
      'File:SL2-11-123 - View of Earth.jpg',
      'File:AS16-113-18339.jpg',                  // Apollo, the same numbering
    ]) {
      expect(isPlacePhotograph(t), t).toBe(false);
    }
  });

  it('catches a NASA frame from a programme this list has never met', () => {
    // The programme list names what we have SEEN. The title convention catches the next one.
    expect(isPlacePhotograph('File:ARTEMIS99-E-12345 - View of Earth.jpg')).toBe(false);
    expect(isPlacePhotograph('File:Some Future Mission - View of Earth.jpg')).toBe(false);
  });

  it('keeps the ordinary civic photographs this lane exists to find', () => {
    for (const t of ['File:Francesville Carnegie Library.jpg', 'File:Busch Bldg 6326.jpg',
      'File:Bridge 246 at Patoka, northern portal.jpg', 'File:Robert M. Feustel House.jpg']) {
      expect(isPlacePhotograph(t)).toBe(true);
    }
  });

  it('does not reject a photograph merely for starting with M or mentioning a mission', () => {
    // The exclusion is by publisher, narrow on purpose — it is not a quality filter.
    expect(isPlacePhotograph('File:Monroe County Courthouse.jpg')).toBe(true);
    expect(isPlacePhotograph('File:ISS Museum exhibit, Indianapolis.jpg')).toBe(true);
  });
});

describe('tiles', () => {
  it('covers the whole box and never runs past its edges', () => {
    const box = { north: 38.55224, south: 38.23094, west: -87.46301, east: -87.07217 };
    const cells = tiles(box).map((c) => c.split('|').map(Number));
    expect(cells.length).toBeGreaterThan(10);
    for (const [n, w, s, e] of cells) {
      expect(n).toBeLessThanOrEqual(box.north + 1e-9);
      expect(e).toBeLessThanOrEqual(box.east + 1e-9);
      expect(s).toBeGreaterThanOrEqual(box.south - 1e-9);
      expect(w).toBeGreaterThanOrEqual(box.west - 1e-9);
      expect(n).toBeGreaterThan(s);
    }
    // Commons refuses a county-sized box with `toobig`, so a county must become many cells.
    expect(tiles(box)).toHaveLength(tiles(box, CELL_DEGREES).length);
  });

  it('returns nothing for a degenerate or inverted box instead of looping for ever', () => {
    expect(tiles({ north: 1, south: 1, west: 0, east: 1 })).toEqual([]);
    expect(tiles({ north: 0, south: 1, west: 0, east: 1 })).toEqual([]);
    expect(tiles({ north: 1, south: 0, west: 1, east: 0 })).toEqual([]);
  });
});

const BOX = { north: 40.1, south: 40.0, west: -86.1, east: -86.0 };
const page = (title: string, over: Record<string, unknown> = {}) => ({
  title,
  imageinfo: [{ url: `https://u/${title}`, width: 3000, height: 2000,
    extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: 'A Photographer' } } }],
  coordinates: [{ lat: 40.05, lon: -86.05 }],
  ...over,
});

describe('geosearchCounty', () => {
  it('drops survey and orbital imagery and keeps the photographs', async () => {
    const api: ApiFn = async () => ({ query: { pages: [
      page('File:M 3808745 se 16 060 20200607.tif'),
      page('File:ISS047-E-26819 - View of Earth.jpg'),
      page('File:Francesville Carnegie Library.jpg'),
    ] } });
    const out = await geosearchCounty(BOX, { api });
    expect(out.map((f) => f.title)).toEqual(['File:Francesville Carnegie Library.jpg']);
    expect(out[0]).toMatchObject({ lat: 40.05, lon: -86.05, sourceCategory: 'geosearch', licence: 'CC BY-SA 4.0' });
  });

  it('returns each file once however many cells it appears in', async () => {
    const api: ApiFn = async () => ({ query: { pages: [page('File:Same.jpg')] } });
    const out = await geosearchCounty(BOX, { api });
    expect(tiles(BOX).length).toBeGreaterThan(1);   // the file WAS offered more than once
    expect(out).toHaveLength(1);
  });

  it('counts what it asked and what it kept, so an empty county is not mistaken for an unsearched one', async () => {
    let stats: { cells: number; hits: number; kept: number } | null = null;
    const api: ApiFn = async () => ({ query: { pages: [page('File:M 1234567 se 16 060 20200607.tif')] } });
    await geosearchCounty(BOX, { api, onStats: (s) => { stats = s; } });
    expect(stats!.cells).toBe(tiles(BOX).length);
    expect(stats!.hits).toBeGreaterThan(0);          // Commons answered
    expect(stats!.kept).toBe(0);                     // and every answer was survey imagery
  });

  it('loses one refused cell, not the county', async () => {
    let n = 0;
    const failed: string[] = [];
    const api: ApiFn = async () => {
      n += 1;
      if (n === 1) throw new Error('toobig');
      return { query: { pages: [page(`File:Photo${n}.jpg`)] } };
    };
    const out = await geosearchCounty(BOX, { api, onError: (cell) => failed.push(cell) });
    expect(failed).toHaveLength(1);
    expect(out.length).toBeGreaterThan(0);
  });
});
