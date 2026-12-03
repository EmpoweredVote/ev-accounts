/**
 * Rules for public names (sign-up redesign D11-D13): shape, blocklist, generator.
 * Pure functions, no database. The database parts (taken, held, official names) are in pseudonymService.ts.
 */
import { randomInt } from 'node:crypto';
import { QUALITIES, NATURE, ANIMALS } from './pseudonymWords.js';

export const NAME_MIN = 5;
export const NAME_MAX = 24;

const SHAPE = new RegExp(`^[A-Za-z0-9_-]{${NAME_MIN},${NAME_MAX}}$`);

/** D13: 5-24 characters; letters, digits, '-' and '_'. Capitals are kept as typed. */
export function checkNameShape(name: string): 'ok' | 'bad_shape' {
  return SHAPE.test(name) ? 'ok' : 'bad_shape';
}

/** Letter swaps people use to dodge a filter. */
const LEET: Record<string, string> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i', '+': 't',
};

/** Lower-case, undo letter swaps, drop separators. "F_u-C4" -> "fuca". */
export function flatten(name: string): string {
  let out = '';
  for (const ch of name.toLowerCase()) {
    const m = LEET[ch];
    if (m) out += m;
    else if (/[a-z]/.test(ch)) out += ch;
  }
  return out;
}

/**
 * Terms that block when they appear ANYWHERE in the flattened name. Only terms long and specific enough that
 * they almost never occur inside an innocent word (and ALLOWED_WORDS below covers the ones that do).
 * Each letter of a term also matches a run of itself, so "fuuuck" and "niggg" are caught.
 */
const SUBSTRING_TERMS = [
  // profanity and sexual terms
  'fuck', 'shit', 'bitch', 'cunt', 'whore', 'slut', 'dick', 'pussy', 'penis', 'vagina', 'boob', 'tits',
  'asshole', 'bastard', 'piss', 'wank', 'porn', 'rapist', 'molest', 'pedo', 'blowjob', 'handjob',
  'cumshot', 'jizz', 'fcuk', 'phuck', 'fvck', 'dildo', 'orgasm', 'horny', 'nude', 'naked', 'sexy', 'incest', 'cocksucker',
  // slurs and hate
  'nigg', 'fagg', 'faggot', 'dyke', 'tranny', 'retard', 'chink', 'kike', 'wetback', 'gook', 'beaner',
  'raghead', 'towelhead', 'nazi', 'hitler', 'heil', 'kkk', 'whitepower', 'swastika', 'jihad',
  // violence and self harm
  'killer', 'killing', 'murder', 'suicide', 'bomb', 'terror', 'shooter', 'massacre',
  // impersonating staff or Empowered Vote
  'admin', 'moderat', 'empower', 'evstaff', 'evteam', 'evadmin', 'support', 'official', 'staffmember',
  'webmaster', 'sysop',
  // looks like an address or contact
  'http', 'www', 'dotcom', 'dotorg', 'dotnet', 'gmail', 'yahoo', 'hotmail', 'outlook',
];

/** Terms that block only when they ARE the name (after flattening) or a whole separated part of it. */
const WHOLE_WORD_TERMS = [
  'ass', 'cum', 'sex', 'fag', 'gay', 'tit', 'dik', 'fck', 'wtf', 'stfu', 'god', 'mod', 'ev', 'root', 'null',
  'anal', 'kill', 'cock', 'rape', 'coon', 'spic', 'paki', 'isis',
];

/** Innocent words that contain a blocked substring. Blanked out before the substring terms are tried. */
const ALLOWED_WORDS = [
  'peninsula', 'peacock', 'woodcock', 'hancock', 'sussex', 'essex', 'middlesex', 'cocktail', 'shiitake', 'shitake',
  'document', 'analyst', 'analysis', 'dickens', 'dickinson', 'pissarro', 'raccoon', 'hellish', 'skilled', 'assistant',
  'tithe', 'title', 'titan', 'official-', 'nudge', 'bombay', 'superb',
  // Phase 6: real words and surnames the dictionary run showed blocked by mistake
  'therapist', 'scunthorpe', 'dickson', 'dickerson', 'heilman', 'torpedo', 'penistone', 'moderate', 'moderately',
  'immoderate', 'supporter', 'supporters', 'supportive',
];

const SUBSTRING_RES = SUBSTRING_TERMS.map(
  (t) => new RegExp([...t].map((c) => `${c}+`).join('')),
);

function scrub(flat: string): string {
  let out = flat;
  for (const w of ALLOWED_WORDS) {
    const k = w.replace(/[^a-z]/g, '');
    if (k) out = out.split(k).join('.');
  }
  return out;
}

/** Countable digits: a run that looks like a phone number. */
function looksLikePhone(name: string): boolean {
  return (name.match(/[0-9]/g) ?? []).length >= 7;
}

export function isBlockedName(name: string): boolean {
  if (looksLikePhone(name)) return true;
  const flat = flatten(name);
  const scrubbed = scrub(flat);
  if (SUBSTRING_RES.some((re) => re.test(scrubbed))) return true;
  // whole-word terms: the whole flattened name, or any separator-delimited part of the original
  const parts = name.toLowerCase().split(/[-_]/).map(flatten).filter(Boolean);
  const whole = new Set([flat, ...parts]);
  return WHOLE_WORD_TERMS.some((t) => [...whole].some((w) => new RegExp(`^${[...t].map((c) => `${c}+`).join('')}$`).test(w)));
}

function pick<T>(list: readonly T[], rng: (n: number) => number): T {
  return list[rng(list.length)] as T;
}

/**
 * A generated name: three CamelCase words, e.g. "SwiftCedarOtter" (D11). Always passes the shape rule and the
 * blocklist (a draw that does not is thrown away and redrawn). `rng(n)` returns an integer in [0, n).
 */
export function generateName(rng: (n: number) => number = randomInt): string {
  for (let i = 0; i < 100; i++) {
    const name = `${pick(QUALITIES, rng)}${pick(NATURE, rng)}${pick(ANIMALS, rng)}`;
    if (checkNameShape(name) === 'ok' && !isBlockedName(name)) return name;
  }
  throw new Error('generateName: no acceptable name in 100 draws');
}

/** How many distinct names the lists can make before any number is added (measured, not claimed). */
export function poolSize(): number {
  return QUALITIES.length * NATURE.length * ANIMALS.length;
}
