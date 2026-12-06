import { describe, it, expect } from 'vitest';

// ⚠⚠ THIS FILE LIVES IN scripts/ ON PURPOSE — same reason as
//    load-state-tiger-boundaries-refresh.test.ts. CI's backend job runs `npm run test:unit`,
//    which is `vitest run src scripts`. A test under test/ is never executed by it.

// Import-safe: main() only auto-runs when import.meta.url matches process.argv[1].
import { resolveLayerName } from './load-state-tiger-boundaries.js';

/**
 * WHICH TIGER FIELD BECOMES `essentials.geofence_boundaries.name`.
 *
 * TIGER's PLACE shapefile ships BOTH fields for every place:
 *     NAME     = "Tucson"        NAMELSAD = "Tucson city"
 *     NAME     = "Fishers"       NAMELSAD = "Fishers city"
 * The loader took NAMELSAD, so a voter read "Tucson city" — measured 2026-12-02,
 * 13,038 of 13,604 place rows in production carried that suffix.
 *
 * 🔴 THE FIX IS TO READ THE CENSUS'S OWN UNSUFFIXED FIELD, NOT TO STRIP A SUFFIX.
 * A trailing-token regex over NAMELSAD disagrees with TIGER NAME on 15 of those
 * 13,604 rows, and one of them is Nevada's capital: "Carson City" is LSAD 00, its
 * NAMELSAD *is* "Carson City", and the regex yields "Carson". Nevada is a
 * place-loaded state, so that would have been live. The others are Alaska's three
 * "city and borough" rows, Utah's five "metro township" rows, and the consolidated
 * governments. A lookup table cannot have a false positive; a regex can, and would.
 *
 * ⚠ ONLY the place layer changes. County names come from NAMELSAD on purpose —
 * "Marion County" is the right thing for a county, and slugifyName() strips the
 * "County" token when it builds an OCD-ID from it.
 */
describe('resolveLayerName — place takes TIGER NAME, every other layer keeps NAMELSAD', () => {
  const tucson = { GEOID: '0477000', NAME: 'Tucson', NAMELSAD: 'Tucson city', LSAD: '25' };

  it('place reads NAME, so the LSAD suffix never reaches the database', () => {
    expect(resolveLayerName('place', tucson)).toBe('Tucson');
  });

  it('county still reads NAMELSAD, because "Marion County" is the right county name', () => {
    expect(
      resolveLayerName('county', { NAME: 'Marion', NAMELSAD: 'Marion County' }),
    ).toBe('Marion County');
  });

  it.each(['cd', 'sldu', 'sldl', 'aiannh'])('%s still reads NAMELSAD', (layer) => {
    expect(resolveLayerName(layer, { NAME: 'X', NAMELSAD: 'X district' })).toBe('X district');
  });

  it('leaves a consolidated place alone, because TIGER writes its NAME that way too', () => {
    // Indianapolis is LSAD 00: NAME === NAMELSAD === "Indianapolis city (balance)".
    // Reading NAME cannot fix this row — PLACE_DISPLAY_NAMES in essentialsService is what does.
    expect(
      resolveLayerName('place', {
        NAME: 'Indianapolis city (balance)',
        NAMELSAD: 'Indianapolis city (balance)',
      }),
    ).toBe('Indianapolis city (balance)');
  });

  it('does NOT strip a suffix word that is part of the real name', () => {
    // 25 Indiana places are legitimately named this way. A trailing-token strip over
    // NAMELSAD ("Michigan City city") happens to survive, but over NAME it would not,
    // and "Carson City" below is the case where the regex genuinely breaks.
    expect(
      resolveLayerName('place', { NAME: 'Michigan City', NAMELSAD: 'Michigan City city' }),
    ).toBe('Michigan City');
    expect(
      resolveLayerName('place', { NAME: 'Carson City', NAMELSAD: 'Carson City' }),
    ).toBe('Carson City');
    expect(
      resolveLayerName('place', { NAME: 'Lake Village', NAMELSAD: 'Lake Village CDP' }),
    ).toBe('Lake Village');
  });

  it('follows TIGER vintage column drift on the NAME field, as it already does for NAMELSAD', () => {
    expect(resolveLayerName('place', { NAME20: 'Fishers', NAMELSAD20: 'Fishers city' })).toBe('Fishers');
    expect(resolveLayerName('place', { NAME10: 'Fishers', NAMELSAD10: 'Fishers city' })).toBe('Fishers');
  });

  it('falls back to NAMELSAD for a place record that ships no NAME at all', () => {
    expect(resolveLayerName('place', { NAMELSAD: 'Somewhere city' })).toBe('Somewhere city');
  });

  it('falls back to NAME when a layer ships no NAMELSAD (the unsd case)', () => {
    expect(resolveLayerName('unsd', { NAME: 'Fishers Schools' })).toBe('Fishers Schools');
  });

  it('throws rather than silently writing an empty name when neither field is present', () => {
    expect(() => resolveLayerName('place', { GEOID: '1823278' })).toThrow();
  });
});
