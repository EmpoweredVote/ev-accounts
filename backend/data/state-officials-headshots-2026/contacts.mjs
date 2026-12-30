/**
 * contacts.mjs — office contact details for incoming state officials.
 *   node contacts.mjs verify <get.sh>     fetch every page; every phone, email, street and postcode must be ON it
 *   node contacts.mjs migration <a|b> CC_NNNN
 * `need` strings are looked for in the page text; the phone is compared on its digits.
 */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const people = JSON.parse(readFileSync(join(HERE, 'sources.json'), 'utf8'));
// key: [group, page, phone, email, website, address1, address2, city, postcode, strings that must be on the page]
const LA = ['https://lpsc.louisiana.gov/Contact', '(225) 342-4999', null];
const C = {
  atkins: ['a', ...LA, 'https://lpsc.louisiana.gov/District5', '602 North Fifth Street', '12th Floor', 'Baton Rouge', '70802', ['602 North Fifth Street', '12th Floor', '70802', 'receptionist desk']],
  hilferty: ['a', ...LA, 'https://lpsc.louisiana.gov/District1', '602 North Fifth Street', '12th Floor', 'Baton Rouge', '70802', ['602 North Fifth Street', '12th Floor', '70802', 'receptionist desk']],
  savit: ['a', 'https://www.michigan.gov/ag', '(517) 335-7622', null, 'https://www.michigan.gov/ag', '525 W. Ottawa St.', '', 'Lansing', '48906', ['525 W. Ottawa St', '48906']],
  filipovich: ['a', 'https://www.osa.state.mn.us/about/contact-us/contact-osa-staff/', '(651) 296-2551', 'state.auditor@osa.state.mn.us', 'https://www.osa.state.mn.us/', '525 Park Street', 'Suite 500', 'St. Paul', '55103', ['525 Park Street', 'Suite 500', '55103']],
  lauzen: ['a', 'https://treasurer.delaware.gov/contact/', '(302) 672-6700', null, 'https://treasurer.delaware.gov/', '820 Silver Lake Boulevard', 'Suite 100', 'Dover', '19904', ['820 Silver Lake Boulevard', 'Suite 100', '19904', 'Main Phone']],
  foulkes: ['a', 'https://governor.ri.gov/contact', '(401) 222-2080', null, 'https://governor.ri.gov/', '82 Smith Street', '', 'Providence', '02903', ['82 Smith Street', '02903']],
  ahern: ['a', 'https://riag.ri.gov/contact-us', '(401) 274-4400', null, 'https://riag.ri.gov/', '150 South Main Street', '', 'Providence', '02903', ['150 South Main Street', '02903']],
  haggar: ['a', 'https://puc.sd.gov/contact/', '(605) 773-3201', null, 'https://puc.sd.gov/', '500 E. Capitol Ave.', 'Capitol Building, 1st floor', 'Pierre', '57501', ['500 E. Capitol Ave', '1st floor', '57501']],
  croke: ['b', 'https://illinoiscomptroller.gov/about/contact-us/', '(217) 782-6000', null, 'https://illinoiscomptroller.gov/', '325 West Adams Street', '', 'Springfield', '62704', ['325 West Adams Street', '62704']],
  russo: ['b', 'https://www.ohiosos.gov/', '(614) 466-2655', null, 'https://www.ohiosos.gov/', null, null, null, null, []],
  acton: ['b', 'https://governor.ohio.gov/contact', '(614) 644-4357', null, 'https://governor.ohio.gov/', '77 South High Street', '30th Floor', 'Columbus', '43215', ['77 South High Street', '30th Floor', '43215']],
  boles: ['b', 'https://oklahoma.gov/occ.html', '(405) 521-2211', null, 'https://oklahoma.gov/occ.html', '2401 North Lincoln Blvd.', '', 'Oklahoma City', '73105', ['2401 North Lincoln Blvd', '73105']],
  byrd: ['b', 'https://oklahoma.gov/treasurer/contact-us.html', '(405) 521-3191', null, 'https://oklahoma.gov/treasurer.html', '2300 N. Lincoln Blvd.', 'Room 217', 'Oklahoma City', '73105', ['2300 N. Lincoln Blvd', 'Room 217', '73105']],
  echols: ['b', 'https://oklahoma.gov/oag/about/contact.html', '(405) 521-3921', null, 'https://oklahoma.gov/oag.html', '313 NE 21st Street', '', 'Oklahoma City', '73105', ['313 NE 21st Street', '73105']],
  mazzei: ['b', 'https://oklahoma.gov/governor/contact.html', '(405) 521-2342', null, 'https://oklahoma.gov/governor.html', '2300 N. Lincoln Blvd.', 'Suite 212', 'Oklahoma City', '73105', ['2300 N. Lincoln Blvd', 'Suite 212', '73105']],
  bottoms: ['b', 'https://gov.georgia.gov/contact-us', '(404) 656-1776', null, 'https://gov.georgia.gov/', '206 Washington Street', '111 State Capitol', 'Atlanta', '30334', ['206 Washington Street', '111 State Capitol', '30334']],
  waites: ['b', 'https://oci.georgia.gov/about-us', '(404) 656-2070', null, 'https://oci.georgia.gov/', '2 Martin Luther King Jr. Dr.', 'West Tower, Suite 702', 'Atlanta', '30334', ['2 Martin Luther King Jr. Dr.', 'West Tower, Suite 702', '30334']],
  powell: ['b', 'https://gadoe.org/contact/', null, 'askdoe@gadoe.org', 'https://gadoe.org/', null, null, null, null, []],
  reynolds: ['b', 'https://sos.ga.gov/', '(404) 656-2881', null, 'https://sos.ga.gov/', '214 State Capitol', '', 'Atlanta', '30334', ['214 State Capitol', '30334']],
  sand: ['b', 'https://governor.iowa.gov/contact-us', '(515) 281-5211', null, 'https://governor.iowa.gov/', '1007 East Grand Avenue', '', 'Des Moines', '50319', ['1007 East Grand Avenue', '50319']],
  stumbo: ['b', 'https://www.scag.gov/', '(803) 734-3970', null, 'https://www.scag.gov/', '1000 Assembly Street', 'Rembert Dennis Building', 'Columbia', '29201', ['1000 Assembly Street', 'Rembert Dennis', '29201', 'General Information']],
};
const DAY = '2026-12-30';
const [mode, a1, a2] = process.argv.slice(2);
if (mode === 'verify') {
  const tmp = mkdtempSync(join(tmpdir(), 'ct-')), cache = {};
  const get = (u) => (cache[u] ??= (() => {
    const f = join(tmp, `${Object.keys(cache).length}.html`).replaceAll('\\', '/');
    const status = execFileSync('bash', [a1, u, f], { encoding: 'utf8' }).trim();
    const raw = readFileSync(f, 'utf8');
    const dec = raw.replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#64;/g, '@');
    return { status, raw: dec, text: dec.replace(/<script[^>]*>[\s\S]*?<\/script>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ') };
  })());
  const out = []; let bad = 0;
  for (const [key, [group, page, phone, email, website, address1, address2, city, zip, need]] of Object.entries(C)) {
    const p = people.find((x) => x.key === key), pg = get(page), site = get(website), miss = [];
    if (!p) throw new Error(key);
    if (!pg.status.startsWith('200')) miss.push('page ' + pg.status);
    if (!site.status.startsWith('200')) miss.push('website ' + site.status);
    // The Ohio governor's page draws its address from a script block, so fall back to the raw page.
    const has = (s) => pg.text.includes(s) || pg.raw.includes(s);
    for (const s of need) if (!has(s)) miss.push(s);
    if (phone) { const d = phone.replace(/\D/g, ''); if (!new RegExp(d.slice(0, 3) + '\\D{1,3}' + d.slice(3, 6) + '\\D{1,2}' + d.slice(6)).test(pg.raw)) miss.push(phone); }
    if (email && !has(email)) miss.push(email);
    if (miss.length) { bad++; console.log('MISSING', key, miss.join(' | ')); }
    out.push({ key, group, id: p.id, name: p.name, state: p.state, office: p.office, page, read: DAY, phone, email, website, address1, address2, city, zip, verified: !miss.length });
  }
  writeFileSync(join(HERE, 'contacts.json'), JSON.stringify(out, null, 1) + '\n');
  console.log(`verified ${out.length - bad} of ${out.length}; control: absent phone found = ${/202\D{1,3}555\D{1,2}0199/.test(Object.values(cache).map((c) => c.raw).join())}`);
  process.exit(bad ? 1 : 0);
}
if (mode === 'migration') {
  const rows = JSON.parse(readFileSync(join(HERE, 'contacts.json'), 'utf8')).filter((r) => r.group === a1);
  if (!rows.length || rows.some((r) => !r.verified)) throw new Error('unverified rows');
  const slot = a2, lc = slot.toLowerCase(), N = rows.length, addr = rows.filter((r) => r.address1), A = addr.length;
  const when = a1 === 'a' ? 'January 1 to 5' : 'January 11 to 13', from = a1 === 'a' ? '2027-01-05' : '2027-01-13';
  const q = (s) => (s == null ? 'NULL' : `'${s.replaceAll("'", "''")}'`);
  const file = `${slot}_state_officials_contacts_${a1 === 'a' ? 'jan01_05' : 'jan11_13'}.sql`;
  const sql = `-- ${file}
-- ${slot}: office contact details for ${N} new state officials who take office ${when}, 2027.
--
-- 🔴 DO NOT APPLY BEFORE ${from}. These are the OFFICE's details, and until each person's start date they still
-- reach the outgoing official. P1 refuses the whole file unless every person holds the stated state's seat today.
-- (The database clock is UTC, so a date begins at 4pm Pacific the day before.)
--
-- SOURCES: each office's own page, read ${DAY}. A script required every phone, email, street and postcode below to be
-- on that page. Rows and pages: backend/data/state-officials-headshots-2026/contacts.json.
${rows.map((r) => `--   ${r.name} (${r.state}): ${r.page}`).join('\n')}
-- The city is held in address3, as existing rows do, because the table has no city column.
-- Campaign and transition contacts are deliberately not here: they are not the office's.
${a1 === 'a' ? '-- NOT INCLUDED: Eric Barlow and Robert Short (WY): the state sites answered 503, so nothing could be read.' : '-- NOT INCLUDED: T. W. Shannon (OK Lieutenant Governor): no contact page found. Katherine Juhan-Arnold and Nikki Porcher\n-- (GA): not read to this standard.'}
--
-- OVERWRITES: nothing. P2 refuses if any of these people already has a contact or address row.
-- STATUS: SCHEDULED by CC_0640 (pg_cron). Do not apply by hand unless that job is unscheduled first.
-- By hand, only if the job failed: node scripts/apply-migration-file.mjs migrations/${file}
-- ROLLBACK: delete the contacts whose source ends '(${slot})' and the addresses of the same people.
BEGIN;

CREATE TEMP TABLE ${lc}_in (pid uuid, name text, st text, page text, phone text, email text, web text,
  a1 text, a2 text, city text, zip text) ON COMMIT DROP;
INSERT INTO ${lc}_in VALUES
${rows.map((r) => `  (${[r.id, r.name, r.state, r.page, r.phone, r.email, r.website, r.address1, r.address2, r.city, r.zip].map(q).join(', ')})`).join(',\n')};

DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM ${lc}_in;
  IF n <> ${N} THEN RAISE EXCEPTION '${slot} P0: % rows, expected ${N}', n; END IF;

  SELECT string_agg(t.name, ', ') INTO bad FROM ${lc}_in t
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder h
       JOIN essentials.offices o   ON o.id = h.office_id
       JOIN essentials.districts d ON d.id = o.district_id
       JOIN essentials.politicians p ON p.id = h.politician_id
      WHERE h.politician_id = t.pid AND upper(d.state) = t.st AND p.full_name = t.name
        AND h.term_start BETWEEN DATE '2027-01-01' AND CURRENT_DATE);
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot} P1: not in office yet: %', bad; END IF;

  SELECT string_agg(t.name, ', ') INTO bad FROM ${lc}_in t
   WHERE EXISTS (SELECT 1 FROM essentials.politician_contacts c WHERE c.politician_id = t.pid)
      OR EXISTS (SELECT 1 FROM essentials.addresses a WHERE a.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot} P2: already has contact details: %', bad; END IF;
END $$;

INSERT INTO essentials.politician_contacts (politician_id, source, email, phone, contact_type, website_url, contact_synced_at)
SELECT pid, page || ', read ${DAY} (${slot})', email, phone, 'office', web, now() FROM ${lc}_in;

INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, city, st, zip, phone, '' FROM ${lc}_in WHERE a1 IS NOT NULL;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ${lc}_in t JOIN essentials.politician_contacts c ON c.politician_id = t.pid
   WHERE c.contact_type = 'office' AND c.website_url = t.web AND c.phone IS NOT DISTINCT FROM t.phone
     AND c.email IS NOT DISTINCT FROM t.email AND coalesce(c.phone, c.email) IS NOT NULL;
  IF n <> ${N} THEN RAISE EXCEPTION '${slot} V1: % contact rows right, expected ${N}', n; END IF;
  SELECT count(*) INTO n FROM ${lc}_in t JOIN essentials.addresses a ON a.politician_id = t.pid
   WHERE a.address1 = t.a1 AND a.address3 = t.city AND a.state = t.st AND a.postal_code = t.zip;
  IF n <> ${A} THEN RAISE EXCEPTION '${slot} V2: % addresses right, expected ${A}', n; END IF;
  RAISE NOTICE '${slot} OK: ${N} office contacts and ${A} addresses added';
END $$;

COMMIT;
`;
  writeFileSync(join(HERE, '../../migrations', file), sql);
  console.log('written', file, N, A);
}
