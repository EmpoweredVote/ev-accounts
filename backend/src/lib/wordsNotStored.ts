/**
 * wordsNotStored.ts — does a placement on own words store the words its explanation quotes?
 *
 * The verifier publishes only a passage with the person's name within 500 characters. The words of a letter, a questionnaire or a long
 * page often stand further away, so they get `name_not_present` and only the header or the list of names is stored: 290 people in eight
 * topics of the Season 3 draft (DE-338, 2026-12-28). The name rule stays, because it keeps out another person's words; this rule makes
 * the loss visible. Used by stage5/check-explained.ts (WORDS NOT STORED) and by resolveResearchReview at approval. Pure.
 */
export const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const words = (s: string) => s.split(' ').length;
/** "That matches “…”", "which meets “…”": this quotes our own answer, never the person. */
const OWN_ANSWER = /\b(?:match(?:es|ing)?|fit(?:s|ting)?|meet(?:s|ing)?)\s+[“"][^”"]+[”"]/g;
/** Fewer words than this inside a quotation could stand anywhere. */
const MIN_STRETCH = 5;

/** The stretches the explanation quotes, without our own answer; a quotation shortened with "..." gives its pieces. */
function quotations(reasoning: string): string[] {
  return [...reasoning.replace(OWN_ANSWER, ' ').matchAll(/[“"]([^”"]+)[”"]/g)].flatMap((m) => m[1].split(/\.{3}|…/)).map(plain).filter(Boolean);
}

/**
 * Does one of these passages hold a stretch the explanation quotes (3 words or more)? null: the explanation quotes nothing that long, so
 * the passages cannot be tied to it. Also used by stanceRefresh.ts, to tell whether an explanation still quotes the words a repair stored.
 */
export function quotesStored(reasoning: string | null | undefined, snippets: string[]): boolean | null {
  const all = quotations(reasoning ?? '');
  const quoted = all.filter((q) => words(q) >= 3);
  if (!quoted.length) return null;
  const stored = snippets.map(plain);
  // 40 characters from the start: a stored passage may end before a long quotation does. Or 40 from 20 on: it may start a word later.
  const parts = (q: string) => [q.slice(0, 40).trim(), ...(q.length >= 60 ? [q.slice(20, 60).trim()] : [])];
  if (quoted.some((q) => parts(q).some((w) => stored.some((s) => s.includes(w))))) return true;
  // The stored passage can also be a stretch of the quotation.
  if (stored.some((s) => words(s) >= MIN_STRETCH && quoted.some((q) => ` ${q} `.includes(` ${s} `)))) return true;
  // A short answer ("None") says something only right after its question.
  const answers = snippets.flatMap((s) => s.split('?').slice(1)).map((s) => ` ${plain(s)} `);
  return all.some((q) => words(q) < 3 && answers.some((a) => a.startsWith(` ${q} `)));
}

/** Placed on own words, and no stretch the explanation quotes (3 words or more) is in a stored quote: the row shows page furniture. */
export function wordsNotStored(r: { outcome: string; statement: boolean; reasoning?: string | null; snippets: string[] }): boolean {
  if (r.outcome !== 'seated' || !r.statement || !r.snippets.length) return false;
  return quotesStored(r.reasoning, r.snippets) === false;
}
