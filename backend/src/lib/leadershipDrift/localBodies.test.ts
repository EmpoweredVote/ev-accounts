import { describe, expect, it } from 'vitest';
import { LOCAL_PAGES, LA_DEC1_URL, LA_NOV24_URL } from './__fixtures__/localSources.js';
import {
  BLOOMINGTON_ONBOARD_URL,
  LA_AGENDAS_URL,
  LOCAL_BODIES,
  listRegularAgendas,
  ownsLocalRow,
  readAgendaCover,
  readOnboardRoster,
} from './localBodies.js';

const LA = LOCAL_BODIES[0];
const BLOOM = LOCAL_BODIES[1];
const DEC1 = LOCAL_PAGES[LA_DEC1_URL];

describe('listRegularAgendas', () => {
  it('lists the regular agendas newest first, skipping supplemental agendas and translations', () => {
    const list = listRegularAgendas(LOCAL_PAGES[LA_AGENDAS_URL]);
    expect(list.slice(0, 2)).toEqual([
      { url: LA_DEC1_URL, meeting: '2026-12-01' },
      { url: LA_NOV24_URL, meeting: '2026-11-24' },
    ]);
    expect(list.every((a) => !/Supplemental|lang=/.test(a.url))).toBe(true);
    expect(list.length).toBeGreaterThanOrEqual(8);
  });
});

describe('readAgendaCover', () => {
  it('reads the 2026-12-01 cover: Solis Chair, Mitchell Chair Pro Tem, posted 2026-11-24', () => {
    expect(readAgendaCover(DEC1, LA_DEC1_URL)).toEqual({
      what: 'agenda for 2026-12-01 (posted 2026-11-24)',
      url: LA_DEC1_URL,
      officers: { Chair: 'Hilda L. Solis', 'Chair Pro Tem': 'Holly J. Mitchell' },
      asOf: '2026-11-24',
    });
  });

  it('reads the 2026-11-24 cover the same way', () => {
    const r = readAgendaCover(LOCAL_PAGES[LA_NOV24_URL], LA_NOV24_URL);
    expect('officers' in r && r.officers).toEqual({ Chair: 'Hilda L. Solis', 'Chair Pro Tem': 'Holly J. Mitchell' });
  });

  it('pairs a name with its role by position, not by the order the lines appear in the file', () => {
    // Move Mitchell's name line to the very end of the cover block: stream order now puts Horvath's name directly
    // before Mitchell's role. Coordinates still say Mitchell.
    const line = DEC1.match(/<div class="stl_01" style="left:9\.6125em;top:15\.8125em;">[\s\S]*?<\/div>\n?/)![0];
    const moved = DEC1.replace(line, '').replace(/(<div class="stl_01"[^>]*>\s*<span[^>]*>Executive Of)/, `${line}$1`);
    expect(moved).not.toBe(DEC1);
    expect(moved.indexOf('Holly J. Mitchell')).toBeGreaterThan(moved.indexOf('Lindsey P. Horvath'));
    const r = readAgendaCover(moved, LA_DEC1_URL);
    expect('officers' in r && r.officers['Chair Pro Tem']).toBe('Holly J. Mitchell');
  });

  it('follows a rotation: the role under a different name is read as that person', () => {
    const rotated = DEC1.replace('>Chair Pro Tem &nbsp;<', '>Supervi<span class="stl_08">sor &nbsp;</span><')
      .replace(/(left:36\.7292em;top:16\.875em;"><span class="stl_07 stl_10">)Supervi<span class="stl_08">sor &nbsp;<\/span>/, '$1Chair Pro Tem &nbsp;');
    expect(rotated).not.toBe(DEC1);
    const r = readAgendaCover(rotated, LA_DEC1_URL);
    expect('officers' in r && r.officers).toEqual({ Chair: 'Hilda L. Solis', 'Chair Pro Tem': 'Lindsey P. Horvath' });
  });

  it.each([
    ['a page that is not an agenda', (h: string) => h.replace(/<title>[^<]*<\/title>/, '<title>404</title>'), /title/],
    ['a cover with no Chair Pro Tem', (h: string) => h.replace('>Chair Pro Tem &nbsp;<', '>Supervi<span class="stl_08">sor &nbsp;</span><'), /both a Chair and a Chair Pro Tem/],
    ['a cover naming two Chairs', (h: string) => h.replace('>Chair Pro Tem &nbsp;<', '>Chair &nbsp;<'), /two people as Chair/],
    ['a cover with a role word we do not know', (h: string) => h.replace('>Chair Pro Tem &nbsp;<', '>Vice Chair &nbsp;<'), /4 member roles/],
    ['a cover missing its address line', (h: string) => h.replace('LOS ANGELES, CALIFORNIA 90012', 'LOS ANGELES'), /cover not found/],
    ['a name line moved out of reach', (h: string) => h.replace('left:9.6125em;top:15.8125em;', 'left:9.6125em;top:10.0em;'), /no name above/],
    ['a missing district line', (h: string) => h.replace('>Second District &nbsp;<', '>&nbsp;<'), /no district line/],
  ])('gives no verdict for %s', (_what, tamper, why) => {
    const h = tamper(DEC1);
    expect(h).not.toBe(DEC1);
    const r = readAgendaCover(h, LA_DEC1_URL);
    expect('blind' in r && r.blind).toMatch(why);
  });
});

describe('readOnboardRoster', () => {
  const text = LOCAL_PAGES[BLOOMINGTON_ONBOARD_URL];
  it('reads all three officers, taking OnBoard\'s "Parlimentarian" spelling', () => {
    const r = readOnboardRoster(text, BLOOMINGTON_ONBOARD_URL, BLOOM);
    expect(r.blind).toBeUndefined();
    expect(r.docs[0].officers).toEqual({ President: 'Isak Nti Asare', 'Vice President': 'Sydney Zulich', Parliamentarian: 'Courtney Daily' });
    expect(r.unmapped).toEqual([]);
  });
  it('reports an office it does not map, and writes nothing for it', () => {
    const r = readOnboardRoster(text.replace('"59|Parlimentarian"', '"59|Parlimentarian,88|Secretary"'), BLOOMINGTON_ONBOARD_URL, BLOOM);
    expect(r.unmapped).toEqual(['Secretary — Courtney Daily']);
  });
  it.each([
    ['an HTML error page', () => '<html>404</html>', /not JSON/],
    ['another committee\'s roster', () => text.replace(/"committee_name": ?"City Council"/, '"committee_name":"Plan Commission"'), /does not look like/],
    ['two Presidents', () => text.replace('"70|Vice President"', '"70|President"'), /two people as President/],
    ['no officers at all', () => text.replace(/"\d+\|[A-Za-z ]+"/g, 'null'), /no officers/],
  ])('gives no verdict for %s', (_w, make, why) => {
    const t = make();
    expect(t).not.toBe(text);
    expect(readOnboardRoster(t, BLOOMINGTON_ONBOARD_URL, BLOOM).blind).toMatch(why);
  });
});

describe('ownsLocalRow', () => {
  it('owns exactly the CA_0442 rows of its own body, and rows this job wrote', () => {
    expect(ownsLocalRow(LA, { title: 'Board of Supervisors Chair', source: 'legistar | CA_0442' })).toBe(true);
    expect(ownsLocalRow(LA, { title: 'Board of Supervisors Chair', source: 'bos.lacounty.gov agendas | leadership-drift-local 2026-12-14' })).toBe(true);
    expect(ownsLocalRow(BLOOM, { title: 'Common Council President', source: 'onboard-scrape | CA_0442' })).toBe(true);
  });
  it.each([
    ['another body\'s CA_0442 source', LA, 'Board of Supervisors Chair', 'onboard-scrape | CA_0442'],
    ['another body\'s title', LA, 'Common Council President', 'legistar | CA_0442'],
    ['a federal row of this job', LA, 'Board of Supervisors Chair', 'senate.gov | leadership-drift 2026-12-14'],
    ['a hand-written row', BLOOM, 'Common Council President', 'manual 2026-12-01'],
    ['no source', BLOOM, 'Common Council President', null],
  ])('does not own %s', (_w, body, title, source) => {
    expect(ownsLocalRow(body, { title, source })).toBe(false);
  });
});
