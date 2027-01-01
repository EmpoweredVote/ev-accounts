/**
 * menuText.ts — is this passage only a web page's title and menu?
 *
 * The Stage 5 tools cut a passage around the first place a page prints the person's name, which is usually the page
 * title with the site's menu after it. 1,011 passages of the Season 3 draft were menus (DE-256, 2026-12-26), and the
 * public citations page prints a passage as the evidence. Tuned over all 65,966 draft passages, not on examples.
 * `furniture` below holds the shapes that rule missed (145 healthcare quotes, 2027-01-01): a news site's list of sections, a campaign
 * footer, a voter guide's header, a council's contact list. Tuned over 97,163 passages; every passage it newly flags was read.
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
/** Sections a news site or a campaign site lists. They are also words of real text, so more of them are needed (see `furniture`). */
const SECTIONS = new Set(('politics elections economy weather sports business entertainment lifestyle opinion obituaries environment crime science health '
  + 'education housing culture local national world puzzles recipes features careers advertise staff register classified classifieds priorities priority '
  + 'legislation voting involved sponsor sponsors jobs tech finance space technology investigations traffic latest topics linkedin pinterest tumblr '
  + 'tiktok flickr threads x español english member members partners faqs courts arts').split(' '));
const CONTROL = /\b(?:sign in|sign up|log ?in|subscribe|donate|search|menu|newsletters?|get involved|watch now|shop|read more|contact us|about us|advertise)\b/i;
const FOOTER = /paid for(?: and authorized)? by|privacy policy|all rights reserved|terms (?:of|&|and) |powered by|©|site design by|bottom of page/gi;
const CONTACT = [/\(?\b\d{3}\)?[ .\-–]{1,2}\d{3}[-.–]\d{4}\b/, /\S+@\S+\.\w/, /\bP\.? ?O\.? Box\b/i, /\bsend email\b/i, /\b[A-Z][A-Za-z]+,? [A-Z]{2} \d{5}\b/];
const GUIDE = /\b(?:voter|election) guide (?:20\d\d )?(?:voter guide|.{0,30}election results)/i;
/** The person speaks, or a headline quotes them. */
const OWN_WORDS = /\bI(?:['’](?:m|ve|ll|d))?\b(?!\.)|\b[Bb]elieves?\b|['‘"“][^'’"”]{15,}['’"”]/;
const ABBREVIATION = /\b(P\.? ?O|St|Dr|Mr|Ms|Mrs|Rep|Sen|Gov|Lt|U\.S|No|Ste|Ave|[A-Z])\./g;
const STRETCH = 15;
/** A longer passage holds more than the menu it starts in. The tools cut about 30 words. */
const MAX_WORDS = 45;

function busiest(words: string[], size: number, count: (part: string[]) => number): number {
  let best = 0;
  for (let i = 0; i < Math.max(1, words.length - size + 1); i++) best = Math.max(best, count(words.slice(i, i + size)));
  return best;
}

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[a-zñ][a-zñ'’-]*/g) ?? [];

/** A sentence of the page itself: at least `min` words up to a full stop, with no furniture among them. */
function hasSentence(text: string, min: number): boolean {
  const parts = text.replace(ABBREVIATION, '$1').match(/[^.!?]+[.!?](?=\s|["”’]|$)/g) ?? [];
  return parts.some((s) => wordsOf(s).length >= min && s.search(FOOTER) < 0 && !CONTROL.test(s));
}

/** The shapes of 2027-01-01. Real words beside the furniture always win: an untidy quote is better than a lost one. */
function furniture(text: string, words: string[]): boolean {
  if (hasSentence(text, 8)) return false;
  if (GUIDE.test(text)) return true;
  const sentence = busiest(words, 12, (p) => p.filter((w) => SENTENCE_WORDS.has(w)).length);
  const footers = new Set((text.match(FOOTER) ?? []).map((m) => m.toLowerCase())).size;
  const contacts = CONTACT.filter((c) => c.test(text)).length;
  if (footers > 0 && footers + contacts >= 2 && sentence <= 5 && !hasSentence(text, 4)) return true;
  // A signature block has a phone number too, but no numbered districts.
  if (contacts > 0 && (text.match(/\b\d+(?:st|nd|rd|th) district\b/gi) ?? []).length >= 3) return true;
  if (OWN_WORDS.test(text)) return false;
  const entries = busiest(words, STRETCH, (p) => new Set(p.filter((w) => ENTRIES.has(w) || SECTIONS.has(w))).size);
  if (entries >= 6 && sentence <= 3) return true;
  return CONTROL.test(text) && entries >= 4 && sentence <= (entries === 4 ? 4 : entries === 5 ? 5 : 7);
}

/** True when a passage of about 30 words is a page's title and menu, with none of the person's words or acts. */
export function menuLike(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z][a-z'’-]*/g) ?? [];
  if (words.length > MAX_WORDS) return false;
  if (FURNITURE.test(text)) return true;
  const entries = busiest(words, STRETCH, (p) => new Set(p.filter((w) => ENTRIES.has(w))).size);
  const sentence = busiest(words, 12, (p) => p.filter((w) => SENTENCE_WORDS.has(w)).length);
  if (entries >= 4 && sentence <= (entries === 4 ? 4 : 7)) return true;
  return furniture(text, words);
}
