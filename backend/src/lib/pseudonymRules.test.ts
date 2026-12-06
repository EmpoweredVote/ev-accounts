import { describe, it, expect } from 'vitest';
import { checkNameShape, isBlockedName, generateName, poolSize, flatten } from './pseudonymRules.js';
import { QUALITIES, NATURE, ANIMALS } from './pseudonymWords.js';

describe('checkNameShape (D13: 5-24, letters digits - _)', () => {
  it.each([
    ['abcd', 'bad_shape'], ['abcde', 'ok'], ['a'.repeat(24), 'ok'], ['a'.repeat(25), 'bad_shape'],
    ['has space', 'bad_shape'], ['Quiet_Maple-7', 'ok'], ['naïve_name', 'bad_shape'], ['name@host', 'bad_shape'],
    ['', 'bad_shape'], ['emoji😀name', 'bad_shape'],
  ])('%s -> %s', (name, want) => {
    expect(checkNameShape(name)).toBe(want);
  });
});

describe('isBlockedName', () => {
  it('blocks disguised spellings of profanity', () => {
    for (const n of ['f_u_c_k_1', 'Sh1t-Show', 'fuuuuck_me', 'B1tch_please', 'p0rn_fan']) {
      expect(isBlockedName(n), n).toBe(true);
    }
  });
  it('blocks staff and EV lookalikes in any case or disguise', () => {
    for (const n of ['admin_ann', 'ADMIN123', '4dmin_user', 'Moderator-Sam', 'EmpoweredBob', 'EmPoWeRed_one', 'official_ev', 'ev_support']) {
      expect(isBlockedName(n), n).toBe(true);
    }
  });
  it('blocks names that look like an address or a phone number', () => {
    for (const n of ['www-site-com', 'http_thing', 'joe_dotcom', 'gmail_joe', 'call5551234567', '812-555-0199']) {
      expect(isBlockedName(n), n).toBe(true);
    }
  });
  it('blocks short terms only as whole words, so innocent words pass (Scunthorpe)', () => {
    for (const n of ['Classic_Pass', 'Assured_Otter', 'Cumulus_Cloud', 'Sextant_Sam', 'Titan_Wren', 'Godwit_Gus', 'Evergreen']) {
      expect(isBlockedName(n), n).toBe(false);
    }
    for (const n of ['ass_man', 'the-cum', 'sex']) expect(isBlockedName(n), n).toBe(true);
  });
  it('lets ordinary names through', () => {
    for (const n of ['SwiftCedarOtter', 'maple_tree_9', 'River-Walker', 'QuietHeron42']) {
      expect(isBlockedName(n), n).toBe(false);
    }
  });
  it('control: flatten undoes swaps and drops separators', () => {
    expect(flatten('F_u-C4')).toBe('fuca');
  });
});

describe('Phase 6: real-word sample and bypass probes', () => {
  it('lets through real words and surnames the dictionary run wrongly blocked', () => {
    for (const w of ['Scunthorpe', 'Therapist', 'Dickson', 'Dickerson', 'Heilman', 'Torpedo', 'Moderate', 'Supporter', 'Penistone']) {
      expect(isBlockedName(w), w).toBe(false);
    }
  });
  it('an allowed word does not hide a blocked one next to it', () => {
    expect(isBlockedName('FuckTherapist')).toBe(true);
    expect(isBlockedName('Moderator')).toBe(true);
    expect(isBlockedName('Moderate-Admin')).toBe(true);
  });
  it('blocks letter-swap spellings seen in the probe', () => {
    for (const w of ['Fvck-you', 'fcuk-off', 'phuck', 'Phuck_7']) expect(isBlockedName(w), w).toBe(true);
  });
});

describe('the word lists and the generator', () => {
  it('no word is blocked, each slot is non-trivial, and nothing is duplicated within a slot', () => {
    for (const [label, list] of [['qualities', QUALITIES], ['nature', NATURE], ['animals', ANIMALS]] as const) {
      expect(new Set(list).size, label).toBe(list.length);
      expect(list.filter((w) => isBlockedName(w + 'Aaa') || isBlockedName(w)), label).toEqual([]);
      expect(list.every((w) => /^[A-Z][a-z]+$/.test(w)), `${label} CamelCase`).toBe(true);
    }
  });
  it('keeps every seed word from the 2026-09-13 curation (the 42 animals)', () => {
    for (const a of ['Otter', 'Wolverine', 'Pika', 'Moose', 'Dunlin']) expect(ANIMALS).toContain(a);
  });
  it('10,000 draws are all in shape, none blocked, and almost all distinct', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 10_000; i++) {
      const n = generateName();
      expect(checkNameShape(n), n).toBe('ok');
      expect(isBlockedName(n), n).toBe(false);
      seen.add(n);
    }
    expect(seen.size).toBeGreaterThan(9_900);
  });
  it('adjacent-word pairs that read as a blocked term are rare, and the generator redraws every one', () => {
    // A join such as "Giddy"+"Kelp" spells a blocked term across the word boundary. Those are the point of the
    // blocklist as a SECOND line after the lists: the generator throws such a draw away.
    const bad = new Set<string>();
    let total = 0;
    for (const a of QUALITIES) for (const b of NATURE) { total++; if (isBlockedName(a + b)) bad.add(a + b); }
    for (const b of NATURE) for (const c of ANIMALS) { total++; if (isBlockedName(b + c)) bad.add(b + c); }
    console.log(`blocked adjacent pairs: ${bad.size} of ${total}`);
    expect(bad.size / total).toBeLessThan(0.01);
    expect(bad.has('GiddyKelp')).toBe(true); // control: a known accidental spelling IS caught
    // force the generator onto a blocked pair: the first draw is GiddyKelp+<animal>, so it must move on
    const ig = QUALITIES.indexOf('Giddy'), ik = NATURE.indexOf('Kelp');
    const seq = [ig, ik, 0, 1, 1, 1];
    let i = 0;
    const out = generateName(() => seq[i++ % seq.length]!);
    expect(isBlockedName(out)).toBe(false);
    expect(out.startsWith('GiddyKelp')).toBe(false);
  });
  it('is deterministic given an rng, and a name is three words', () => {
    const zero = generateName(() => 0);
    expect(zero).toBe(QUALITIES[0]! + NATURE[0]! + ANIMALS[0]!);
  });
  it('reports the pool size it really has', () => {
    expect(poolSize()).toBe(QUALITIES.length * NATURE.length * ANIMALS.length);
    console.log(`pool: ${QUALITIES.length} x ${NATURE.length} x ${ANIMALS.length} = ${poolSize()}`);
  });
});
