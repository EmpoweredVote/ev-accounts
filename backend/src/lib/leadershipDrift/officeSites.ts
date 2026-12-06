/**
 * leadershipDrift/officeSites — the third kind of source: each leader's own office site, and the party conference and
 * policy sites (ruling 2026-11-29). Pure: index.ts fetches, these read.
 *
 * Every site speaks for a FEW roles only (`covers`), so each is a partial source: a role it does not name is no claim.
 * A site that cannot be read, or reads but does not name what it covers, is `blind`. Unlike the four main sources, a
 * blind office site does not stop the run: its roles lose one witness, and plan.ts holds any change to them.
 *
 * Each reader uses one structural spot the site itself maintains — the page <title>, a labelled header, the
 * leadership list — never a news headline. Names are as the site prints them; some print a surname only
 * ("Chairman Obernolte"), which `namesMatch` compares on the surname.
 *
 * Left out on purpose, because neither names its officers anywhere structural (checked 2026-11-29): dems.gov
 * (House Democratic Caucus; the chair appears only in a press headline) and rpc.senate.gov (Senate Republican
 * Policy Committee).
 *
 * Floor titles ("Democratic Leader", "Republican Leader") are turned into Majority/Minority by the chamber's own
 * official page (`majority` from senate.gov / house.gov); without it the site gives no verdict.
 */
import * as cheerio from 'cheerio';
import { canonicalTitle, type Chamber, type Party, type SourceReading } from './rules.js';

export interface OfficeSite {
  source: string;
  url: string;
  chamber: Chamber;
  /** The party section the site belongs to (null for the Speaker). */
  party: Party | null;
  /** Read the page into (label, name) pairs; an empty list means the page did not say. */
  read: ($: cheerio.CheerioAPI) => Array<{ label: string; name: string }>;
  /** Titles this site must name for its reading to count. Used to report a blind site and to hold its roles. */
  covers: string[];
}

const pageTitle = ($: cheerio.CheerioAPI) =>
  [$('title').first().text(), $('meta[property="og:title"]').attr('content') ?? '']
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

/** First capture of `re` over the page title and og:title. */
const fromTitle = (re: RegExp, label: string) => ($: cheerio.CheerioAPI) => {
  for (const t of pageTitle($)) {
    const m = re.exec(t);
    if (m) return [{ label, name: m[1].trim() }];
  }
  return [];
};

const NAME = String.raw`([A-Z][A-Za-z.'’-]+(?: [A-Z][A-Za-z.'’-]+){1,3})`;

export const OFFICE_SITES: OfficeSite[] = [
  {
    source: 'speaker.gov', url: 'https://www.speaker.gov/', chamber: 'house', party: null,
    covers: ['Speaker of the House'],
    read: fromTitle(new RegExp(String.raw`Speaker of the House ${NAME}`), 'Speaker of the House'),
  },
  {
    source: 'majorityleader.gov', url: 'https://www.majorityleader.gov/', chamber: 'house', party: null,
    covers: ['House Majority Leader'],
    read: fromTitle(new RegExp(String.raw`^Majority Leader\s*[|–-]\s*${NAME}$`), 'Majority Leader'),
  },
  {
    source: 'majoritywhip.gov', url: 'https://www.majoritywhip.gov/', chamber: 'house', party: null,
    covers: ['House Majority Whip'],
    read: fromTitle(new RegExp(String.raw`^House Majority Whip ${NAME}$`), 'Majority Whip'),
  },
  {
    source: 'democraticleader.house.gov', url: 'https://democraticleader.house.gov/', chamber: 'house', party: 'Democratic',
    covers: ['House Minority Leader'],
    read: fromTitle(new RegExp(String.raw`^Democratic Leader ${NAME}(?:\s*\||$)`), 'Democratic Leader'),
  },
  {
    source: 'democraticwhip.house.gov', url: 'https://democraticwhip.house.gov/', chamber: 'house', party: 'Democratic',
    covers: ['House Minority Whip'],
    read: fromTitle(new RegExp(String.raw`^${NAME} Democratic Whip\b`), 'Democratic Whip'),
  },
  {
    source: 'assistantdemocraticleader.house.gov', url: 'https://assistantdemocraticleader.house.gov/', chamber: 'house', party: 'Democratic',
    covers: ['Assistant House Minority Leader'],
    read: fromTitle(new RegExp(String.raw`^Assistant Democratic Leader ${NAME}(?:\s*\||$)`), 'Assistant Democratic Leader'),
  },
  {
    // Header strip: <div class="info"> Conference Chair <span class="chair-name">LISA McCLAIN</span> </div>
    source: 'gop.gov', url: 'https://www.gop.gov/', chamber: 'house', party: 'Republican',
    covers: ['House Republican Conference Chair'],
    read: ($) => {
      const info = $('header .info').first();
      const name = info.find('.chair-name').first().text().replace(/\s+/g, ' ').trim();
      const label = info.clone().children().remove().end().text().replace(/\s+/g, ' ').trim();
      return name && /^conference chair(man|woman)?$/i.test(label) ? [{ label: 'Chair of the Conference', name }] : [];
    },
  },
  {
    // Site menu: a link to the chair's own House site labelled "Chairman <Surname>".
    source: 'republicanpolicy.house.gov', url: 'https://republicanpolicy.house.gov/', chamber: 'house', party: 'Republican',
    covers: ['House Republican Policy Committee Chair'],
    read: ($) => {
      const out: Array<{ label: string; name: string }> = [];
      $('a[href*=".house.gov"] .link-title').each((_, el) => {
        const m = /^Chair(?:man|woman)? ([A-Z][A-Za-z'’-]+)$/.exec($(el).text().trim());
        if (m) out.push({ label: 'Policy Committee Chair', name: m[1] });
      });
      return out.length === 1 ? out : [];
    },
  },
  {
    // og:description: "The Senate Republican Conference is a leadership office chaired by Senator Tom Cotton of Arkansas."
    source: 'republican.senate.gov', url: 'https://www.republican.senate.gov/', chamber: 'senate', party: 'Republican',
    covers: ['Senate Republican Conference Chair'],
    read: ($) => {
      const d = ($('meta[property="og:description"]').attr('content') ?? '').replace(/\s+/g, ' ');
      const m = new RegExp(String.raw`Senate Republican Conference is a leadership office chaired by Senator ${NAME} of [A-Z]`).exec(d);
      return m ? [{ label: 'Chair of the Conference', name: m[1] }] : [];
    },
  },
  {
    // Menu: "About Leader <Surname>" → /about-leader-<surname>/
    source: 'republicanleader.senate.gov', url: 'https://www.republicanleader.senate.gov/', chamber: 'senate', party: 'Republican',
    covers: ['Senate Majority Leader'],
    read: ($) => {
      const names = new Set<string>();
      $('a[href*="/about-leader-"]').each((_, el) => {
        const m = /^About Leader ([A-Z][A-Za-z'’-]+)$/.exec($(el).text().trim());
        if (m) names.add(m[1]);
      });
      return names.size === 1 ? [{ label: 'Republican Leader', name: [...names][0] }] : [];
    },
  },
  {
    // "Our Leadership": <a class="FeaturedLeadership__memberLink">Name</a> <span class="FeaturedLeadership__memberTitle">Title</span>
    source: 'democrats.senate.gov', url: 'https://www.democrats.senate.gov/', chamber: 'senate', party: 'Democratic',
    covers: [
      'Senate Minority Leader', 'Senate Minority Whip', 'Senate Democratic Steering Committee Chair',
      'Senate Democratic Strategic Communications Committee Chair', 'Senate Democratic Conference Vice Chair',
      'Senate Democratic Outreach Chair', 'Senate Democratic Outreach Vice Chair', 'Senate Democratic Conference Secretary',
      'Senate Democratic Conference Deputy Secretary',
    ],
    read: ($) => {
      const out: Array<{ label: string; name: string }> = [];
      $('.FeaturedLeadership__memberItem').each((_, el) => {
        const name = $(el).find('.FeaturedLeadership__memberLink').first().text().replace(/\s+/g, ' ').trim();
        const label = $(el).find('.FeaturedLeadership__memberTitle').first().text().replace(/\s+/g, ' ').trim();
        if (name && label) out.push({ label, name });
      });
      return out;
    },
  },
];

/**
 * Read one office site. `majority` is the chamber's majority party as its official page states it (needed only to
 * turn "Democratic Leader" into Majority or Minority Leader).
 */
export function readOfficeSite(site: OfficeSite, html: string, majority: Party | null): SourceReading {
  const reading: SourceReading = {
    source: site.source, url: site.url, chambers: [site.chamber], complete: false, roles: [], excluded: [], unmapped: [],
    covers: site.covers,
  };
  const $ = cheerio.load(html);
  const pairs = site.read($);
  for (const { label, name } of pairs) {
    const t = canonicalTitle(site.chamber, site.party, label, majority);
    const holder = { bioguide: null, name, alt: [] };
    if (t === null) {
      // Without the chamber's majority a floor title cannot be placed; that is the blind reason below, not a new title.
      if (!majority && canonicalTitle(site.chamber, site.party, label, 'Republican')) continue;
      reading.unmapped.push({ chamber: site.chamber, label, name });
    }
    else if ('excluded' in t) reading.excluded.push({ chamber: site.chamber, title: label, holder, label });
    else if ('title' in t) reading.roles.push({ chamber: site.chamber, title: t.title, holder, label });
  }
  const named = new Set(reading.roles.map((r) => r.title));
  const missing = site.covers.filter((t) => !named.has(t));
  if (missing.length) {
    reading.blind = pairs.length
      ? `named ${[...named].join(', ') || 'no known role'} but not ${missing.join(', ')}${majority ? '' : ' (chamber majority unknown)'}`
      : 'the page did not name its officer where it used to';
  }
  return reading;
}
