import { describe, it, expect } from 'vitest';
import { HOUSE_ALSO, RECORD_READS, readCertifiedEntry, unMojibake } from './me-member-lists.js';

describe('Maine member lists — the House roster', () => {
  it('puts back UTF-8 that was read as Latin-1, and leaves a clean name alone', () => {
    // Open States' 2026-11 extract spells Owen Casás "CasÃ¡s"
    expect(unMojibake('Owen D. CasÃ¡s')).toBe('Owen D. Casás');
    expect(unMojibake('Owen D. Casás')).toBe('Owen D. Casás');
    expect(unMojibake('Tiffany Roberts')).toBe('Tiffany Roberts');
    // the shape of double encoding that does not decode is an error, not a name passed on
    expect(() => unMojibake('CasÃ\u0080\u0080s')).toThrow(/does not decode/);
  });

  it('sources every alternate name from the House\'s own member profile, as an archived copy', () => {
    for (const a of HOUSE_ALSO) {
      expect(a.source).toMatch(/^https:\/\/web\.archive\.org\/web\/\d{14}id_\/http:\/\/legislature\.maine\.gov(?::80)?\/house\/house\/MemberProfiles\/Details\/\d+$/);
      expect(a.legislatures.every((l) => l >= 128 && l <= 130)).toBe(true);
    }
  });
});

describe('Maine member lists — the 127th, from the certified list in the Record', () => {
  it('reads an entry by its shape: a word the scan ran together is split, a bare initial gets its period, a suffix kept', () => {
    expect(readCertifiedEntry('Hickman, Craig V., Winthrop')).toEqual({ name: 'Craig V. Hickman', family: 'Hickman' });
    expect(readCertifiedEntry('Babbidge, ChristopherW, Kennebunk').name).toBe('Christopher W. Babbidge');
    expect(readCertifiedEntry('Kinney, MaryAnne, Knox').name).toBe('MaryAnne Kinney');
    expect(readCertifiedEntry('Davis, Paul T., Sr., Sangerville').name).toBe('Paul T. Davis, Sr.');
    expect(readCertifiedEntry('Kumiega, Walter A., III, Deer Isle').name).toBe('Walter A. Kumiega, III');
    expect(readCertifiedEntry('Breen, Catherine, Falmouth*').name).toBe('Catherine Breen');
    expect(readCertifiedEntry('Hymanson, Patricia, York .').name).toBe('Patricia Hymanson');
  });

  it('refuses what the scan garbled instead of guessing, unless RECORD_READS says how it is read', () => {
    expect(() => readCertifiedEntry('Duchesne, Robert 8., Hudson')).toThrow(/given name the reader cannot read/);
    expect(() => readCertifiedEntry('Duchesne Robert B. Hudson')).toThrow(/not in its shape/);
    expect(() => readCertifiedEntry('Duch3sne, Robert B., Hudson')).toThrow(/family name the reader cannot read/);
    expect(() => readCertifiedEntry('Davis, Paul T., Esq., Sangerville')).toThrow(/suffix the reader cannot read/);
    for (const r of RECORD_READS) {
      expect(() => readCertifiedEntry(r.printed)).toThrow();
      expect(readCertifiedEntry(r.read).name).not.toMatch(/\d/);
    }
  });
});
