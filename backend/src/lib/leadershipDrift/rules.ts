/**
 * leadershipDrift/rules — the reading and comparing half of the weekly congressional leadership check (job
 * `leadership-drift`). What may be written is decided in plan.ts.
 *
 * Reads each source into one shape, maps every printed title onto the titles our table uses, and compares. No
 * network, no database: src/lib/leadershipDrift/index.ts does the fetching and the mail. Kept pure so every rule
 * can be tested against the real pages saved in __fixtures__/.
 *
 * Titles: `essentials.legislative_leadership_roles.title` holds congress-legislators' own titles (CA_0444), so
 * that file needs no mapping. The official pages print other words ("Democratic Whip", "Chair of Outreach",
 * "Republican Conference Chairman"); `canonicalTitle` maps them, and a label it cannot map is reported, never
 * dropped, so a renamed or new role cannot vanish from the check.
 *
 * Party campaign committees (NRSC, DSCC, NRCC, DCCC) are left out on purpose, as CA_0444 leaves them out: they
 * elect a party's candidates and hold no office in the chamber. They are listed in the log as excluded.
 */
import * as cheerio from 'cheerio';
import { load as yamlLoad } from 'js-yaml';

export type Chamber = 'house' | 'senate';
export type Party = 'Republican' | 'Democratic';

export interface Holder {
  bioguide: string | null;
  /** Display name, first-name-first. */
  name: string;
  /** Other spellings of the same person (official name, nickname), all first-name-first. */
  alt: string[];
  /** congress-legislators only: the party of the latest term ("Independent" for Sanders). Used ONLY to word a
   *  party-free public title ("their party's" vs "their caucus's"); never stored or shown. */
  party?: string;
}

export interface SourceRole {
  chamber: Chamber;
  /** Canonical title: the one our table uses. */
  title: string;
  holder: Holder;
  /** The words the source printed. */
  label: string;
  /** congress-legislators only: the role's `start` (YYYY-MM-DD). */
  start?: string;
}

export interface SourceReading {
  /** Short name used in reports, e.g. 'congress-legislators', 'senate.gov'. */
  source: string;
  url: string;
  /** Chambers this source speaks for. */
  chambers: Chamber[];
  /** true: a role absent here is a claim that nobody holds it. false: a partial panel; only what it lists counts. */
  complete: boolean;
  roles: SourceRole[];
  excluded: SourceRole[];
  unmapped: Array<{ chamber: Chamber; label: string; name: string }>;
  /** Set when the source could not be read or did not look like a leadership list: the check has no verdict from it. */
  blind?: string;
}

export interface OurRow {
  chamber: Chamber;
  title: string;
  bioguide: string | null;
  fullName: string;
}

/**
 * A disagreement a person has checked and accepted, so the weekly mail does not repeat it. It suppresses only the
 * EXACT reading named: the source still listing exactly these holders (by bioguide) for this role. When the source
 * changes, the entry stops matching and is reported as stale, so it gets removed rather than kept forever.
 * Bioguide-less (official page) readings cannot be accepted; only congress-legislators has ids.
 */
export interface AcceptedDisagreement {
  chamber: Chamber;
  title: string;
  source: string;
  holds: string[];
  reason: string;
}

export const ACCEPTED_DISAGREEMENTS: AcceptedDisagreement[] = [
  {
    chamber: 'house',
    title: 'House Republican Policy Committee Chair',
    source: 'congress-legislators',
    holds: ['H001082'],
    reason:
      'congress-legislators still lists Kevin Hern. Jay Obernolte replaced him on 2026-04-15 (house.gov, ' +
      'clerk.house.gov, republicanpolicy.house.gov; CA_0444 header). Accepted 2026-11-29; remove when the file is fixed.',
  },
];

// ---------------------------------------------------------------------------------------------------------------
// Names

const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv']);

/** Tokens of a name, first-name-first: accents folded, punctuation and initials and suffixes dropped. */
export function nameTokens(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^(rep|sen|senator|representative)\.?\s+/, '')
    .replace(/[^a-z\s-]/g, ' ')
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !SUFFIXES.has(t));
}

/** "Cortez Masto, Catherine" → "Catherine Cortez Masto". Leaves a first-name-first name alone. */
export function firstNameFirst(name: string): string {
  const s = name.replace(/\s+/g, ' ').trim();
  const i = s.indexOf(',');
  if (i < 0) return s;
  return `${s.slice(i + 1).trim()} ${s.slice(0, i).trim()}`.trim();
}

/** Same person by name: same first token and the same surname (the last token, or the last two for compounds). */
export function namesMatch(a: string, b: string): boolean {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (!ta.length || !tb.length) return false;
  if (ta[0] !== tb[0]) return false;
  return ta[ta.length - 1] === tb[tb.length - 1];
}

export function samePerson(x: Holder, y: Holder): boolean {
  if (x.bioguide && y.bioguide) return x.bioguide === y.bioguide;
  const xs = [x.name, ...x.alt];
  const ys = [y.name, ...y.alt];
  return xs.some((a) => ys.some((b) => namesMatch(a, b)));
}

export const showHolder = (h: Holder) => (h.bioguide ? `${h.name} (${h.bioguide})` : h.name);

// ---------------------------------------------------------------------------------------------------------------
// Titles

const CHAMBER_WORD: Record<Chamber, string> = { house: 'House', senate: 'Senate' };

/** Caucus roles: normalised role words (party removed, "X of Y" turned round) → the tail of our title. */
const CAUCUS_ROLES: Record<string, string> = {
  'conference chair': 'Conference Chair',
  'caucus chair': 'Caucus Chair',
  'conference vice chair': 'Conference Vice Chair',
  'caucus vice chair': 'Caucus Vice Chair',
  'conference secretary': 'Conference Secretary',
  'conference deputy secretary': 'Conference Deputy Secretary',
  'policy committee chair': 'Policy Committee Chair',
  'steering and policy committee chair': 'Steering Committee Chair',
  'steering committee chair': 'Steering Committee Chair',
  'strategic communications committee chair': 'Strategic Communications Committee Chair',
  'outreach chair': 'Outreach Chair',
  'outreach vice chair': 'Outreach Vice Chair',
};

/** Party campaign committees: never compared (CA_0444 leaves them out on purpose). */
export function isCampaignCommittee(label: string): boolean {
  return /senatorial|campaign|congressional committee|\b(nrsc|dscc|nrcc|dccc)\b/i.test(label) ||
    /^senate republican committee chair$/i.test(label.trim()); // congress-legislators' name for the NRSC chair
}

export type TitleResult = { title: string } | { excluded: true } | { ignored: true } | null;

/**
 * Map a printed label onto our title. `party` is the section the label sits under (null for chamber officers).
 * `majority` is the party the page itself calls the majority (from a "Majority Leader" label in a party section),
 * so "Democratic Leader" becomes Minority Leader only because the same page says Republicans are the majority.
 * Returns null when the label is not understood: the caller reports it.
 */
export function canonicalTitle(chamber: Chamber, party: Party | null, label: string, majority: Party | null): TitleResult {
  const raw = label.replace(/\s+/g, ' ').trim();
  if (isCampaignCommittee(raw)) return { excluded: true };
  let s = raw.toLowerCase().replace(/&/g, 'and').replace(/\bchairman\b|\bchairwoman\b/g, 'chair').replace(/\s+/g, ' ');
  const C = CHAMBER_WORD[chamber];
  s = s.replace(new RegExp(`^${C.toLowerCase()} `), '');

  if (chamber === 'senate' && s === 'vice president') return { ignored: true }; // not a member of the Senate
  if (chamber === 'house' && /^speaker( of the house)?$/.test(s)) return { title: 'Speaker of the House' };
  if (chamber === 'senate' && /^president pro tempore( of the senate)?$/.test(s)) {
    return { title: 'President Pro Tempore of the Senate' };
  }

  const side = (p: Party | null): 'Majority' | 'Minority' | null =>
    p && majority ? (p === majority ? 'Majority' : 'Minority') : null;

  let m = /^(assistant )?(majority|minority) (leader|whip)$/.exec(s);
  if (m) {
    const sideWord = m[2] === 'majority' ? 'Majority' : 'Minority';
    if (m[1]) return m[3] === 'leader' ? { title: `Assistant ${C} ${sideWord} Leader` } : null;
    return { title: `${C} ${sideWord} ${m[3] === 'leader' ? 'Leader' : 'Whip'}` };
  }
  // "Democratic Leader", "Democratic Leader Chair of the Conference", "Assistant Democratic Leader", "Democratic Whip"
  m = /^(assistant )?(republican|democratic) (leader|whip)\b/.exec(s);
  if (m) {
    const labelParty: Party = m[2] === 'republican' ? 'Republican' : 'Democratic';
    const sd = side(labelParty);
    if (!sd) return null;
    if (m[1]) return m[3] === 'leader' ? { title: `Assistant ${C} ${sd} Leader` } : null;
    return { title: `${C} ${sd} ${m[3] === 'leader' ? 'Leader' : 'Whip'}` };
  }

  if (!party) return null;
  // Caucus roles: drop the party word, turn "chair of the conference" into "conference chair".
  let r = s.replace(/\b(republican|democratic)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const of = /^(vice chair|chair|deputy secretary|secretary) of (the )?(.+)$/.exec(r);
  if (of) r = `${of[3]} ${of[1]}`;
  const dep = /^deputy (.+) secretary$/.exec(r);
  if (dep) r = `${dep[1]} deputy secretary`;
  const tail = CAUCUS_ROLES[r];
  return tail ? { title: `${C} ${party} ${tail}` } : null;
}

// ---------------------------------------------------------------------------------------------------------------
// Readers. Each returns a SourceReading; a page that does not look like a leadership list comes back `blind`.

function emptyReading(source: string, url: string, chambers: Chamber[], complete: boolean): SourceReading {
  return { source, url, chambers, complete, roles: [], excluded: [], unmapped: [] };
}

function place(reading: SourceReading, chamber: Chamber, party: Party | null, label: string, holder: Holder, majority: Party | null) {
  const t = canonicalTitle(chamber, party, label, majority);
  if (t === null) reading.unmapped.push({ chamber, label, name: holder.name });
  else if ('excluded' in t) reading.excluded.push({ chamber, title: label, holder, label });
  else if ('title' in t) reading.roles.push({ chamber, title: t.title, holder, label });
}

/** The party a page calls the majority: the section whose labels say "Majority". */
function majorityOf(entries: Array<{ party: Party | null; label: string }>): Party | null {
  const ps = new Set(entries.filter((e) => e.party && /\bmajority\b/i.test(e.label)).map((e) => e.party as Party));
  return ps.size === 1 ? [...ps][0] : null;
}

const partyOf = (text: string): Party | null =>
  /\bRepublican\b/i.test(text) ? 'Republican' : /\bDemocratic\b/i.test(text) ? 'Democratic' : null;

export const CONGRESS_LEGISLATORS_URL =
  'https://raw.githubusercontent.com/unitedstates/congress-legislators/main/legislators-current.yaml';

/** congress-legislators: current `leadership_roles` (no `end`). Titles are already ours. */
export function readCongressLegislators(text: string, url = CONGRESS_LEGISLATORS_URL): SourceReading {
  const reading = emptyReading('congress-legislators', url, ['house', 'senate'], true);
  let doc: unknown;
  try {
    doc = yamlLoad(text);
  } catch (e) {
    reading.blind = `YAML did not parse: ${(e as Error).message.split('\n')[0]}`;
    return reading;
  }
  if (!Array.isArray(doc)) {
    reading.blind = 'not a list of legislators';
    return reading;
  }
  type Yaml = {
    id?: { bioguide?: string };
    terms?: Array<{ party?: string }>;
    name?: { first?: string; last?: string; nickname?: string; official_full?: string };
    leadership_roles?: Array<{ title?: string; chamber?: string; start?: string; end?: string }>;
  };
  for (const p of doc as Yaml[]) {
    for (const r of p?.leadership_roles ?? []) {
      if (r.end) continue;
      const chamber = r.chamber as Chamber;
      if (chamber !== 'house' && chamber !== 'senate') continue;
      const n = p.name ?? {};
      const name = n.official_full ?? [n.first, n.last].filter(Boolean).join(' ');
      const alt = [
        [n.first, n.last].filter(Boolean).join(' '),
        n.nickname ? `${n.nickname} ${n.last}` : '',
      ].filter(Boolean);
      const party = p.terms?.[p.terms.length - 1]?.party;
      const holder: Holder = { bioguide: p.id?.bioguide ?? null, name, alt, ...(party ? { party } : {}) };
      const title = String(r.title ?? '');
      const start = typeof r.start === 'string' ? r.start : undefined;
      if (isCampaignCommittee(title)) reading.excluded.push({ chamber, title, holder, label: title });
      else reading.roles.push({ chamber, title, holder, label: title, ...(start ? { start } : {}) });
    }
  }
  // Assert it looks like the file: both chambers' top officers present. A wrong file, or a truncated one, is blind.
  const titles = new Set(reading.roles.map((r) => r.title));
  if (!titles.has('Speaker of the House') || !titles.has('Senate Majority Leader') || reading.roles.length < 15) {
    reading.blind = `does not look like legislators-current.yaml (${reading.roles.length} current roles; Speaker or Senate Majority Leader missing)`;
  }
  return reading;
}

export const SENATE_URL = 'https://www.senate.gov/senators/leadership.htm';

/**
 * senate.gov: each card has a bioguide photo (the id), an <i> label and "Last, First" alt text. Read only the two
 * sections the page itself names with anchors, "constitutionally-mandated-officers" and "political-party-leaders",
 * so the committee chairs further down (same card shape) are never read as leadership.
 */
export function readSenatePage(html: string, url = SENATE_URL): SourceReading {
  const reading = emptyReading('senate.gov', url, ['senate'], true);
  const $ = cheerio.load(html);
  if (!/leadership/i.test($('title').text()) || !/current leadership/i.test($('body').text())) {
    reading.blind = `page does not look like the leadership list (title "${$('title').text().trim().slice(0, 80)}")`;
    return reading;
  }
  const entries: Array<{ party: Party | null; label: string; holder: Holder }> = [];
  let section: string | null = null;
  let party: Party | null = null;
  $('a[name], b, img[src*="bioguide/photo/"]').each((_, el) => {
    const e = $(el);
    if (el.tagName === 'a') {
      section = e.attr('name') ?? null;
      party = null;
      return;
    }
    if (el.tagName === 'b') {
      const p = partyOf(e.text());
      if (p && /leadership/i.test(e.text())) party = p;
      return;
    }
    if (section !== 'constitutionally-mandated-officers' && section !== 'political-party-leaders') return;
    const bioguide = /photo\/[A-Z]\/([A-Z]\d{6})\./.exec(e.attr('src') ?? '')?.[1] ?? null;
    const card = e.parent().parent();
    const label = card.find('i').first().text().replace(/\s+/g, ' ').trim();
    const name = firstNameFirst(e.attr('alt') ?? '');
    entries.push({ party, label, holder: { bioguide, name, alt: [] } });
  });
  const majority = majorityOf(entries);
  for (const en of entries) place(reading, 'senate', en.party, en.label, en.holder, majority);
  if (reading.roles.length < 10 || !reading.roles.some((r) => r.title === 'President Pro Tempore of the Senate')) {
    reading.blind = `parsed ${reading.roles.length} roles; expected 10+ including the President Pro Tempore`;
  }
  return reading;
}

export const HOUSE_URL = 'https://www.house.gov/leadership';

/** house.gov: a Speaker block, then one `.leadership` column per party: <p><a>Label</a><br>Rep. Name<br>... */
export function readHousePage(html: string, url = HOUSE_URL): SourceReading {
  const reading = emptyReading('house.gov', url, ['house'], true);
  const $ = cheerio.load(html);
  const entries: Array<{ party: Party | null; label: string; holder: Holder }> = [];
  $('.leadership').each((_, col) => {
    const c = $(col);
    const h2 = c.find('h2').first().text().replace(/\s+/g, ' ').trim();
    const h3 = c.find('h3').first().text().trim();
    if (/speaker/i.test(h2) && h3) {
      entries.push({ party: null, label: h2, holder: { bioguide: null, name: h3.replace(/^Rep\.\s*/, ''), alt: [] } });
      return;
    }
    const party = partyOf(h2);
    c.find('p').each((__, p) => {
      const pe = $(p);
      const label = pe.find('a').first().text().replace(/\s+/g, ' ').trim();
      const nameLine = /Rep\.\s+([^\n<]+?)\s*(?:<br|$)/.exec(pe.html() ?? '')?.[1];
      if (!label || !nameLine) return;
      entries.push({ party, label, holder: { bioguide: null, name: cheerio.load(nameLine).text().trim(), alt: [] } });
    });
  });
  const majority = majorityOf(entries);
  for (const en of entries) place(reading, 'house', en.party, en.label, en.holder, majority);
  if (reading.roles.length < 8 || !reading.roles.some((r) => r.title === 'Speaker of the House')) {
    reading.blind = `parsed ${reading.roles.length} roles; expected 8+ including the Speaker`;
  }
  return reading;
}

export const CLERK_URL = 'https://clerk.house.gov/';

/** clerk.house.gov home page: a Leadership panel of links labelled "Rep. Name, Title" under a party heading. Partial. */
export function readClerkPage(html: string, url = CLERK_URL): SourceReading {
  const reading = emptyReading('clerk.house.gov', url, ['house'], false);
  const $ = cheerio.load(html);
  const entries: Array<{ party: Party | null; label: string; holder: Holder }> = [];
  $('ul[aria-label$="leadership"]').each((_, ul) => {
    const u = $(ul);
    const party = partyOf(u.find('h3').first().text());
    u.find('a[aria-label^="Rep. "]').each((__, a) => {
      const al = ($(a).attr('aria-label') ?? '').replace(/^Rep\.\s+/, '');
      const i = al.lastIndexOf(', ');
      if (i < 0) return;
      entries.push({ party, label: al.slice(i + 2).trim(), holder: { bioguide: null, name: al.slice(0, i).trim(), alt: [] } });
    });
  });
  const majority = majorityOf(entries);
  for (const en of entries) place(reading, 'house', en.party, en.label, en.holder, majority);
  if (reading.roles.length < 5 || !reading.roles.some((r) => r.title === 'Speaker of the House')) {
    reading.blind = `parsed ${reading.roles.length} roles from the Leadership panel; expected 5+ including the Speaker`;
  }
  return reading;
}

// ---------------------------------------------------------------------------------------------------------------
// Comparison

export type FindingKind =
  | 'ours-not-in-source' // (1) we hold a role a source does not list
  | 'source-not-ours' // (2) a source lists a role we do not hold
  | 'sources-disagree' // (3) congress-legislators and an official page disagree
  | 'source-unreadable'
  | 'unmapped-label'
  | 'stale-acceptance';

export interface Finding {
  kind: FindingKind;
  chamber?: Chamber;
  title?: string;
  text: string;
}

export interface ComparedRow {
  chamber: Chamber;
  title: string;
  ours: Holder[];
  cells: Array<{ source: string; holders: Holder[] | null /* null = not listed by a partial source, or blind */ }>;
  verdict: 'agree' | 'differs' | 'accepted';
}

export interface Comparison {
  rows: ComparedRow[];
  findings: Finding[];
  accepted: string[];
}

const PRIMARY = 'congress-legislators';
const key = (c: Chamber, t: string) => `${c}|${t}`;
const list = (hs: Holder[]) => (hs.length ? hs.map(showHolder).join(', ') : 'nobody');

function missingFrom(a: Holder[], b: Holder[]): Holder[] {
  return a.filter((x) => !b.some((y) => samePerson(x, y)));
}

export function compare(ours: OurRow[], sources: SourceReading[], accepted = ACCEPTED_DISAGREEMENTS): Comparison {
  const findings: Finding[] = [];
  const acceptedLines: string[] = [];
  const usedAcceptances = new Set<AcceptedDisagreement>();

  for (const s of sources) {
    if (s.blind) findings.push({ kind: 'source-unreadable', text: `${s.source} (${s.url}) gave no verdict: ${s.blind}` });
    for (const u of s.unmapped) {
      findings.push({
        kind: 'unmapped-label',
        chamber: u.chamber,
        text: `${s.source} lists "${u.label}" (${u.name}), a title this check does not know. Add it to canonicalTitle, or exclude it on purpose.`,
      });
    }
  }
  const live = sources.filter((s) => !s.blind);

  const keys = new Map<string, { chamber: Chamber; title: string }>();
  for (const r of ours) keys.set(key(r.chamber, r.title), { chamber: r.chamber, title: r.title });
  for (const s of live) for (const r of s.roles) keys.set(key(r.chamber, r.title), { chamber: r.chamber, title: r.title });

  const sorted = [...keys.values()].sort((a, b) => a.chamber.localeCompare(b.chamber) || a.title.localeCompare(b.title));
  const rows: ComparedRow[] = [];

  for (const { chamber, title } of sorted) {
    const ourHolders: Holder[] = ours
      .filter((r) => r.chamber === chamber && r.title === title)
      .map((r) => ({ bioguide: r.bioguide, name: r.fullName, alt: [] }));

    const readings = new Map<string, Holder[] | null>();
    for (const s of sources) {
      if (!s.chambers.includes(chamber)) continue;
      if (s.blind) {
        readings.set(s.source, null);
        continue;
      }
      const hs = s.roles.filter((r) => r.chamber === chamber && r.title === title).map((r) => r.holder);
      readings.set(s.source, hs.length || s.complete ? hs : null);
    }

    // An accepted disagreement silences one source on one role, only while it reads exactly as accepted.
    const silenced = new Set<string>();
    for (const a of accepted) {
      if (a.chamber !== chamber || a.title !== title) continue;
      const hs = readings.get(a.source);
      if (!hs) continue;
      const ids = hs.map((h) => h.bioguide ?? '?').sort();
      if (ids.length === a.holds.length && [...a.holds].sort().every((id, i) => id === ids[i])) {
        silenced.add(a.source);
        usedAcceptances.add(a);
        acceptedLines.push(`${title}: ${a.source} lists ${list(hs)} — accepted: ${a.reason}`);
      }
    }

    const local: Finding[] = [];
    for (const [src, hs] of readings) {
      if (!hs || silenced.has(src)) continue;
      for (const h of missingFrom(ourHolders, hs)) {
        local.push({ kind: 'ours-not-in-source', chamber, title, text: `${title}: we show ${showHolder(h)}; ${src} lists ${list(hs)}.` });
      }
      for (const h of missingFrom(hs, ourHolders)) {
        local.push({ kind: 'source-not-ours', chamber, title, text: `${title}: ${src} lists ${showHolder(h)}; we show ${list(ourHolders)}.` });
      }
    }
    const primary = readings.get(PRIMARY);
    if (primary && !silenced.has(PRIMARY)) {
      for (const [src, hs] of readings) {
        if (src === PRIMARY || !hs) continue;
        if (missingFrom(primary, hs).length || missingFrom(hs, primary).length) {
          local.push({
            kind: 'sources-disagree',
            chamber,
            title,
            text: `${title}: ${PRIMARY} lists ${list(primary)}; ${src} lists ${list(hs)}.`,
          });
        }
      }
    }
    findings.push(...local);
    rows.push({
      chamber,
      title,
      ours: ourHolders,
      cells: [...readings].map(([source, holders]) => ({ source, holders })),
      verdict: local.length ? 'differs' : silenced.size ? 'accepted' : 'agree',
    });
  }

  for (const a of accepted) {
    if (usedAcceptances.has(a)) continue;
    const src = sources.find((s) => s.source === a.source);
    if (!src || src.blind) continue; // cannot tell while that source is unreadable
    findings.push({
      kind: 'stale-acceptance',
      chamber: a.chamber,
      title: a.title,
      text: `The accepted disagreement "${a.title}: ${a.source} lists ${a.holds.join(', ')}" no longer matches what ${a.source} says. Remove it from ACCEPTED_DISAGREEMENTS (src/lib/leadershipDrift/rules.ts).`,
    });
  }

  return { rows, findings, accepted: acceptedLines };
}

export const KIND_LABEL: Record<FindingKind, string> = {
  'ours-not-in-source': '(1) we hold a role the source does not list',
  'source-not-ours': '(2) the source lists a role we do not hold',
  'sources-disagree': '(3) the sources disagree with each other',
  'source-unreadable': 'a source could not be read',
  'unmapped-label': 'a title the check does not know',
  'stale-acceptance': 'an accepted disagreement is out of date',
};

/** One line per compared role, every role, so a passing run shows its evidence too. */
export function formatRow(r: ComparedRow): string {
  const cells = r.cells.map((c) => `${c.source}: ${c.holders === null ? '(not listed / no verdict)' : list(c.holders)}`);
  return `${r.verdict.toUpperCase().padEnd(8)} ${r.chamber.padEnd(6)} ${r.title} | ours: ${list(r.ours)} | ${cells.join(' | ')}`;
}
