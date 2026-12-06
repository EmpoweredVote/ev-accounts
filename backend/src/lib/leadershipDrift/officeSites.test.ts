import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { OFFICE_SITES, readOfficeSite } from './officeSites.js';

const fx = (source: string) => readFileSync(new URL(`./__fixtures__/office/${source}-2026-11-29.html`, import.meta.url), 'utf8');
const site = (source: string) => OFFICE_SITES.find((s) => s.source === source)!;
const MAJ = { house: 'Republican', senate: 'Republican' } as const;
const read = (source: string, html = fx(source)) => readOfficeSite(site(source), html, MAJ[site(source).chamber]);

describe('office sites on the real pages of 2026-11-29', () => {
  it.each([
    ['speaker.gov', [['Speaker of the House', 'Mike Johnson']]],
    ['majorityleader.gov', [['House Majority Leader', 'Steve Scalise']]],
    ['majoritywhip.gov', [['House Majority Whip', 'Tom Emmer']]],
    ['democraticleader.house.gov', [['House Minority Leader', 'Hakeem Jeffries']]],
    ['democraticwhip.house.gov', [['House Minority Whip', 'Katherine Clark']]],
    ['assistantdemocraticleader.house.gov', [['Assistant House Minority Leader', 'Joe Neguse']]],
    ['gop.gov', [['House Republican Conference Chair', 'LISA McCLAIN']]],
    ['republicanpolicy.house.gov', [['House Republican Policy Committee Chair', 'Obernolte']]],
    ['republican.senate.gov', [['Senate Republican Conference Chair', 'Tom Cotton']]],
    ['republicanleader.senate.gov', [['Senate Majority Leader', 'Thune']]],
  ])('%s', (source, want) => {
    const r = read(source);
    expect(r.blind).toBeUndefined();
    expect(r.official ?? true).toBe(true);
    expect(r.roles.map((x) => [x.title, x.holder.name])).toEqual(want);
  });

  it('democrats.senate.gov: the whole "Our Leadership" list, every label mapped', () => {
    const r = read('democrats.senate.gov');
    expect(r.blind).toBeUndefined();
    expect(r.unmapped).toEqual([]);
    expect(r.roles.map((x) => [x.title, x.holder.name])).toEqual([
      ['Senate Minority Leader', 'Chuck Schumer'],
      ['Senate Minority Whip', 'Dick Durbin'],
      ['Senate Democratic Steering Committee Chair', 'Amy Klobuchar'],
      ['Senate Democratic Strategic Communications Committee Chair', 'Cory Booker'],
      ['Senate Democratic Conference Vice Chair', 'Elizabeth Warren'],
      ['Senate Democratic Conference Vice Chair', 'Mark Warner'],
      ['Senate Democratic Outreach Chair', 'Bernie Sanders'],
      ['Senate Democratic Conference Secretary', 'Tammy Baldwin'],
      ['Senate Democratic Outreach Vice Chair', 'Catherine Cortez Masto'],
      ['Senate Democratic Conference Deputy Secretary', 'Brian Schatz'],
      ['Senate Democratic Conference Deputy Secretary', 'Chris Murphy'],
    ]);
  });
});

// Positive controls: a site that does not say what it covers gives no verdict; it is never read as "nobody".
describe('controls', () => {
  it.each(OFFICE_SITES.map((s) => s.source))('%s: an error page with HTTP 200 → blind', (source) => {
    const r = read(source, '<html><head><title>Access Denied</title></head><body>Request blocked.</body></html>');
    expect(r.blind).toMatch(/did not name its officer/);
    expect(r.roles).toEqual([]);
  });

  it('democraticleader.house.gov with the chamber majority unknown → blind, not guessed', () => {
    const r = readOfficeSite(site('democraticleader.house.gov'), fx('democraticleader.house.gov'), null);
    expect(r.blind).toMatch(/majority unknown/);
    expect(r.roles).toEqual([]);
    expect(r.unmapped).toEqual([]); // a missing majority is not an unknown title
  });

  it('a successor named on the page is read as the successor', () => {
    const html = fx('speaker.gov').replace(/Speaker of the House Mike Johnson/g, 'Speaker of the House Pat Example');
    expect(html).not.toBe(fx('speaker.gov'));
    expect(read('speaker.gov', html).roles.map((x) => x.holder.name)).toEqual(['Pat Example']);
  });
});
