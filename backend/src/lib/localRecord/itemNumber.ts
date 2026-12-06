import { normaliseItemNumber } from './sponsorships.js';

/** Two item numbers name the same item when they match after the four-digit-year form. */
export const sameItem = (a: string, b: string): boolean => normaliseItemNumber(a) === normaliseItemNumber(b);

/** The item-number forms a bill may be stored under: as read, four-digit year, two-digit year. */
export const itemNumberForms = (n: string): string[] => [
  ...new Set([n, normaliseItemNumber(n), n.replace(/^(Ord|Res|App Ord) 20(\d{2})-(\d+)$/, '$1 $2-$3')]),
];

/** The form a bill is stored under: two-digit year through 2023, four-digit from 2024. */
export const storedForm = (n: string): string => {
  const four = normaliseItemNumber(n);
  const m = /^(Ord|Res|App Ord) (\d{4})-(\d+)$/.exec(four);
  if (!m) return n;
  return Number(m[2]) <= 2023 ? `${m[1]} ${m[2].slice(2)}-${m[3]}` : four;
};
