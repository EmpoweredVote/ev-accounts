/** Every source as saved on 2026-11-29, by URL, and read the way index.ts reads them (tests only). */
import { readFileSync } from 'node:fs';
import { OFFICE_SITES, readOfficeSite } from '../officeSites.js';
import {
  CLERK_URL,
  CONGRESS_LEGISLATORS_URL,
  HOUSE_URL,
  SENATE_URL,
  linkToRoster,
  readClerkPage,
  readCongressLegislators,
  readHousePage,
  readSenatePage,
  type SourceReading,
} from '../rules.js';

const fx = (f: string) => readFileSync(new URL(`./${f}`, import.meta.url), 'utf8');

export const PAGES: Record<string, string> = {
  [CONGRESS_LEGISLATORS_URL]: fx('legislators-current-2026-11-29.yaml'),
  [SENATE_URL]: fx('senate-2026-11-29.html'),
  [HOUSE_URL]: fx('house-2026-11-29.html'),
  [CLERK_URL]: fx('clerk-2026-11-29.html'),
  ...Object.fromEntries(OFFICE_SITES.map((s) => [s.url, fx(`office/${s.source}-2026-11-29.html`)])),
};

/** All 15 readings, office sites included, the way readAllSources builds them. */
export function readAllFixtures(over: Partial<Record<string, string>> = {}): SourceReading[] {
  const page = (url: string) => over[url] ?? PAGES[url];
  const main = [
    readCongressLegislators(page(CONGRESS_LEGISLATORS_URL)),
    readSenatePage(page(SENATE_URL)),
    readHousePage(page(HOUSE_URL)),
    readClerkPage(page(CLERK_URL)),
  ];
  const majority = { senate: main[1].majority ?? null, house: main[2].majority ?? null };
  return linkToRoster([...main, ...OFFICE_SITES.map((s) => ({ ...readOfficeSite(s, page(s.url), majority[s.chamber]), official: true }))]);
}
