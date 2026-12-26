/**
 * menuText.ts — is this passage only a web page's title and menu?
 *
 * The Stage 5 tools cut a passage around the first place a page prints the person's name, which is usually the page
 * title with the site's menu after it. 1,011 passages of the Season 3 draft were menus (DE-256, 2026-12-26), and the
 * public citations page prints a passage as the evidence. Tuned over all 65,966 draft passages, not on examples.
 *
 * Used by verifiableWindow (scripts/stage5/lib.ts), build_evidence.py and add_fallback.py (through window-check.ts)
 * to pick real text first, and by researchEvidenceService.accumulateEvidence, which never publishes a menu. Pure.
 */

/** Words a site prints only as page furniture. */
const FURNITURE = /contribute now|skip to (?:main |footer|navigation)|skip to content|skip navigation|jump to content|main menu|main navigation|toggle (?:navigation|submenu)|open (?:dropdown )?menu|close menu|navigation menu/i;
/** Menu entries. DIFFERENT ones are counted, so a sponsor list repeating "District" is not a menu. */
const ENTRIES = new Set(('home about contact contacts donate subscribe login search menu newsletter newsletters newsroom news press releases issues '
  + 'biography meet volunteer privacy facebook twitter instagram youtube bluesky email media events photos videos video gallery committees caucuses '
  + 'endorsements shop store resources blog podcast podcasts close toggle navigation submenu constituent').split(' '));
/** Words real sentences are full of and menus are not. */
const SENTENCE_WORDS = new Set(('the a an of to and in that is was were are be been for on with as at by from it its he she they we i you his her their our my '
  + 'your this these those not but or if who which when what have has had will would should can could do did does said so than there about into '
  + 'because no all more').split(' '));
const STRETCH = 15;
/** A longer passage holds more than the menu it starts in. The tools cut about 30 words. */
const MAX_WORDS = 45;

function busiest(words: string[], size: number, count: (part: string[]) => number): number {
  let best = 0;
  for (let i = 0; i < Math.max(1, words.length - size + 1); i++) best = Math.max(best, count(words.slice(i, i + size)));
  return best;
}

/** True when a passage of about 30 words is a page's title and menu, with none of the person's words or acts. */
export function menuLike(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z][a-z'’-]*/g) ?? [];
  if (words.length > MAX_WORDS) return false;
  if (FURNITURE.test(text)) return true;
  const entries = busiest(words, STRETCH, (p) => new Set(p.filter((w) => ENTRIES.has(w))).size);
  if (entries < 4) return false;
  const sentence = busiest(words, 12, (p) => p.filter((w) => SENTENCE_WORDS.has(w)).length);
  return sentence <= (entries === 4 ? 4 : 7);
}
