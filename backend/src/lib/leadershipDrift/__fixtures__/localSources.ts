/**
 * The local bodies' sources as saved on 2026-11-29 (tests only). The two agendas are trimmed to their cover page
 * (embedded fonts and the agenda items removed); the listing page and the OnBoard roster are whole.
 */
import { readFileSync } from 'node:fs';
import { BLOOMINGTON_ONBOARD_URL, LA_AGENDAS_URL } from '../localBodies.js';

const fx = (f: string) => readFileSync(new URL(`./local/${f}`, import.meta.url), 'utf8');
const KC = 'https://assets-us-01.kc-usercontent.com/0234f496-d2b7-00b6-17a4-b43e949b70a2';

export const LA_DEC1_URL = `${KC}/1d6c10f9-3fba-430c-89f4-ca269a001eea/120126_Agenda.html`;
export const LA_NOV24_URL = `${KC}/21e82c6f-c1e9-4d42-bfc2-bc45c9fc2351/112426_Agenda.html`;

export const LOCAL_PAGES: Record<string, string> = {
  [LA_AGENDAS_URL]: fx('bos-agendas-2026-11-29.html'),
  [LA_DEC1_URL]: fx('bos-agenda-2026-12-01.html'),
  [LA_NOV24_URL]: fx('bos-agenda-2026-11-24.html'),
  [BLOOMINGTON_ONBOARD_URL]: fx('onboard-committee-1-members-2026-11-29.json'),
};

/** Our five local rows as they stood in production on 2026-11-29 (CA_0442). */
export const LOCAL_OURS = [
  { id: '092609b5-901e-44e9-82e5-21a6d2ce38a5', politicianId: 'f1f3e6ca-5532-4f33-8ec2-64791b08f59b', title: 'Board of Supervisors Chair', source: 'legistar | CA_0442', fullName: 'Hilda L. Solis' },
  { id: '4e5badef-4adb-4c0d-b9ec-6b02d7647ac3', politicianId: 'fc5fda5f-f5bb-49bd-b7b3-b56eeaa6bb50', title: 'Board of Supervisors Chair Pro Tem', source: 'legistar | CA_0442', fullName: 'Holly J. Mitchell' },
  { id: 'b7932119-09dd-4f5d-8b2d-b52948be78d9', politicianId: '43fd01ea-c039-4b26-87aa-49cddcb54835', title: 'Common Council Parliamentarian', source: 'onboard-scrape | CA_0442', fullName: 'Courtney Daily' },
  { id: 'b21208e1-2665-4bd5-8a5e-6bf7bf8bbd22', politicianId: '2b280bdf-bf17-48ad-853d-a4f0a854c548', title: 'Common Council President', source: 'onboard-scrape | CA_0442', fullName: 'Isak Asare' },
  { id: 'fda833a1-16e8-4357-9394-828395f7320f', politicianId: '0ed5eea3-27a1-4ed9-8f4b-409247322745', title: 'Common Council Vice President', source: 'onboard-scrape | CA_0442', fullName: 'Sydney Zulich' },
];

/** The seated members of each body in production on 2026-11-29 (office_current_holder). */
export const LOCAL_HOLDERS = new Map<'la-county-bos' | 'bloomington-council', Array<{ politicianId: string; fullName: string }>>([
  ['la-county-bos', [
    { politicianId: 'f1f3e6ca-5532-4f33-8ec2-64791b08f59b', fullName: 'Hilda L. Solis' },
    { politicianId: 'fc5fda5f-f5bb-49bd-b7b3-b56eeaa6bb50', fullName: 'Holly J. Mitchell' },
    { politicianId: '81dfcf88-c739-4461-9d16-931f8d51a8c5', fullName: 'Lindsey P. Horvath' },
    { politicianId: '6640a2dd-0f1d-4f3e-a794-23e3cc716ae6', fullName: 'Janice Hahn' },
    { politicianId: '122f1897-2dae-4f21-bee0-1c02c95e9e3a', fullName: 'Kathryn Barger' },
  ]],
  ['bloomington-council', [
    { politicianId: '2b280bdf-bf17-48ad-853d-a4f0a854c548', fullName: 'Isak Asare' },
    { politicianId: '0ed5eea3-27a1-4ed9-8f4b-409247322745', fullName: 'Sydney Zulich' },
    { politicianId: '43fd01ea-c039-4b26-87aa-49cddcb54835', fullName: 'Courtney Daily' },
    { politicianId: '7dc7e4a1-9e52-4287-a100-6e1d715b5085', fullName: 'Matt Flaherty' },
    { politicianId: 'ec5eefcb-8f41-4bdd-8782-8751f1ed3fb6', fullName: 'Andy Ruff' },
    { politicianId: '91f6d45d-5e7e-48f6-aab1-9476d81946b5', fullName: 'Isabel Piedmont-Smith' },
    { politicianId: '4aa0dadf-a3c0-41e9-a5de-66582a393622', fullName: 'Kate Rosenbarger' },
    { politicianId: '73457c02-d058-44cb-ac56-c5120284553b', fullName: 'Hopi H Stosberg' },
    { politicianId: '85741f19-1c12-43ad-8504-d615522725d7', fullName: 'David R Rollo' },
  ]],
]);

export const localFetcher = (pages: Record<string, string> = LOCAL_PAGES) => async (url: string) =>
  url in pages ? { status: 200, text: pages[url] } : { status: 404, text: 'not found' };

/** The local half on a quiet week: sources agree with ours, Bloomington's week-ago reading agrees too. */
export const LOCAL_QUIET = {
  fetcher: localFetcher(),
  ourRows: LOCAL_OURS,
  holders: LOCAL_HOLDERS,
  priors: { 'bloomington-council': { finishedAt: '2026-11-23T13:31:00.000Z', officers: { President: 'Isak Nti Asare', 'Vice President': 'Sydney Zulich', Parliamentarian: 'Courtney Daily' } } },
  execute: async () => { throw new Error('a quiet week writes nothing'); },
};
