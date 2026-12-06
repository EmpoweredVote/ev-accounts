/**
 * leadershipDrift/titling — how a new leadership row is worded (rule 2). Pure.
 *
 * A chamber office (Speaker, floor leaders, whips, President pro tempore) is shown under its own title, which names
 * no party, and carries no public_title. A party role is shown under a party-free public_title built BY PATTERN from
 * the official title (ruling 2026-11-29):
 *
 *   "[House|Senate] <Party> (Conference|Caucus) <Office>"   → "<Office> of {their} <Chamber> caucus"
 *   "[House|Senate] <Party> <X> Committee <Office>"         → "<Office> of {their} <Chamber> <x> committee"
 *
 * `{their}` is "their party's", or "their caucus's" for an independent who sits with a caucus (Sanders).
 *
 * Three titles CA_0444 worded are NOT what those patterns give, and are kept as named exceptions rather than bent into
 * a looser pattern: congress-legislators shortens the Senate Democrats' "Steering and Policy Committee" to "Steering
 * Committee", and names the outreach roles with no "Committee" at all. `titling.test.ts` checks every title in CA_0443
 * and CA_0444 against the exact public_title those migrations wrote.
 *
 * A title that matches no pattern, or whose result would still name a party (CA_0443's CHECK), is not worded here:
 * the caller holds it for a person.
 */

export type RoleKind = 'chamber_office' | 'party_caucus';

export type Wording =
  | { roleKind: 'chamber_office'; template: null }
  | { roleKind: 'party_caucus'; template: string /* with a {their} slot */ }
  | { held: string };

export const CHAMBER_OFFICES = new Set([
  'Speaker of the House',
  'House Majority Leader',
  'House Majority Whip',
  'House Minority Leader',
  'House Minority Whip',
  'Assistant House Majority Leader',
  'Assistant House Minority Leader',
  'President Pro Tempore of the Senate',
  'Senate Majority Leader',
  'Senate Majority Whip',
  'Senate Minority Leader',
  'Senate Minority Whip',
]);

/** CA_0444's wording where the official title and the patterns part company. */
export const WORDING_EXCEPTIONS: Record<string, string> = {
  'Senate Democratic Steering Committee Chair': 'Chair of {their} Senate steering and policy committee',
  'Senate Democratic Outreach Chair': 'Chair of {their} Senate outreach committee',
  'Senate Democratic Outreach Vice Chair': 'Vice Chair of {their} Senate outreach committee',
};

/**
 * JavaScript port of CA_0443's CHECK legislative_leadership_roles_shown_title_no_party (Postgres `~*` with \m \M).
 * Keep the word list in step with that migration.
 */
export const PARTY_NAME_RE =
  /\b(democrat|democrats|democratic|republican|republicans|gop|dfl|libertarian|green party|working families|conservative party|progressive party|reform party|constitution party)\b/i;

const OFFICE = String.raw`((?:Deputy |Vice |Assistant )?(?:Chair|Secretary|Leader|Whip))`;
const CAUCUS_RE = new RegExp(String.raw`^(House|Senate) (Republican|Democratic) (?:Conference|Caucus) ${OFFICE}$`);
const COMMITTEE_RE = new RegExp(String.raw`^(House|Senate) (Republican|Democratic) ((?:[A-Z][a-z]+ )+?)Committee ${OFFICE}$`);

export function wordTitle(title: string): Wording {
  if (CHAMBER_OFFICES.has(title)) return { roleKind: 'chamber_office', template: null };
  let template: string | null = WORDING_EXCEPTIONS[title] ?? null;
  if (!template) {
    const c = CAUCUS_RE.exec(title);
    if (c) template = `${c[3]} of {their} ${c[1]} caucus`;
  }
  if (!template) {
    const m = COMMITTEE_RE.exec(title);
    if (m) template = `${m[4]} of {their} ${m[1]} ${m[3].trim().toLowerCase()} committee`;
  }
  if (!template) return { held: `"${title}" matches no wording pattern; a person must choose its role_kind and public title` };
  if (PARTY_NAME_RE.test(template.replace('{their}', ''))) {
    return { held: `"${title}" would be shown as "${template}", which names a party (CA_0443's CHECK)` };
  }
  return { roleKind: 'party_caucus', template };
}

/** "their party's" for a party member, "their caucus's" for an independent who sits with a caucus (Sanders). */
export function theirWord(party: string | undefined): string | null {
  if (!party) return null;
  if (/^independent$/i.test(party)) return "their caucus's";
  if (/^(republican|democrat|democratic)$/i.test(party)) return "their party's";
  return null;
}

/** Fill a template for one holder; null when the holder's party cannot be placed. Re-checks the CHECK on the result. */
export function fillTitle(template: string, party: string | undefined): string | null {
  const their = theirWord(party);
  if (!their) return null;
  const shown = template.replace('{their}', their);
  return PARTY_NAME_RE.test(shown) ? null : shown;
}
