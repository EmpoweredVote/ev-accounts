/**
 * gen-migration.mjs — writes migrations/CC_0555 from plan.json. Run from backend/.
 *   node data/seed-in-legislature-2026/contacts-2027/gen-migration.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const plan = JSON.parse(readFileSync(join(HERE, 'plan.json'), 'utf8'));
const N = plan.length, NE = plan.filter((p) => p.email).length;
if (N !== 150) throw new Error(`${N} rows`);
const esc = (s) => String(s).replace(/'/g, "''");
const arr = (a) => (a == null ? 'NULL' : `ARRAY[${a.map((x) => `'${esc(x)}'`).join(', ')}]::text[]`);
const values = plan.map((p) => `  ('${p.politician_id}'::uuid, '${esc(p.name)}', '${p.seat}', '${p.iga_page}', ${p.email ? `'${p.email}'` : 'NULL'}, ${arr(p.prior_urls)}, ${arr(p.prior_emails)})`).join(',\n');
const priorLines = plan.filter((p) => (p.prior_urls ?? []).length || (p.prior_emails ?? []).length)
  .map((p) => `--   ${p.seat.padEnd(6)} ${p.name.padEnd(20)} email_addresses ${JSON.stringify(p.prior_emails)}\n--          urls ${JSON.stringify(p.prior_urls)}`).join('\n');
const nullUrls = plan.filter((p) => p.prior_urls == null).length, emptyUrls = plan.filter((p) => Array.isArray(p.prior_urls) && !p.prior_urls.length).length;
const nullEm = plan.filter((p) => p.prior_emails == null).length, emptyEm = plan.filter((p) => Array.isArray(p.prior_emails) && !p.prior_emails.length).length;
const already = plan.filter((p) => p.email && (p.prior_emails ?? []).some((e) => e.toLowerCase() === p.email)).map((p) => p.seat);

const sql = `-- CC_0555 — the legislature's own member page for all 150 Indiana legislators, and 54 verified official emails.
-- Indiana legislature deep seed.
--
-- WHY. 135 of the 150 sitting Indiana legislators carried no web page and 136 no email. Operator request
-- 2026-11-28: "Add the email and web page for all 150."
--
-- 🔴 ANTIPARTISAN (operator, 2026-11-28: "Our platform is antipartisan, we don't celebrate any political
-- parties"). So the WEB PAGE written is the General Assembly's own member page — iga.in.gov, the state's
-- site, no party branding — never a caucus site. No contact-form URL is written: every member's form is
-- hosted on a party caucus site. Party itself is not written anywhere (it lives on races.primary_party).
--
-- WEB PAGE (${N} of ${N}). https://iga.in.gov/legislative/2027/legislators/<lpid>, from the General Assembly's
-- 2027 roster (iga.in.gov/api/getLegislators?session_lpid=session_2027, read 2026-11-28, 150 rows), joined
-- to our seat holders on (chamber, district) with a surname check: 150 of 150 (House 62 "Amy Oliver" is the
-- roster's "Amy Huffman Oliver"). Prepended to politicians.urls, so it is the first link shown.
--
-- EMAIL (${NE}). Official state addresses, h<district>@iga.in.gov, for the 54 House members whose caucus
-- member page prints one. A page was accepted only when it named the member, named the same House district
-- as the roster, and printed h<that district>@iga.in.gov (the pages also quote other members' addresses
-- in news posts; only the member's own district address is taken). 54 of 54 accepted. The page each was
-- read from is in data/seed-in-legislature-2026/contacts-2027/plan.json; it is NOT written to the profile.
--   ⚠ COVERAGE IS UNEVEN, AND THE OPERATOR CHOSE IT KNOWINGLY (2026-11-28). Only that one caucus prints
--   member emails; the other House caucus and both Senate caucuses publish contact forms only, and the
--   General Assembly's API carries a busemail for 26 members, mostly personal or campaign addresses
--   (Gmail, AOL, campaign domains), which were NOT used. No address was composed from the h##/s##
--   pattern: the operator ruled "store only what an official page shows" over "fill by pattern".
--   ${already.length} of the 54 already held the same address (${already.join(', ')}): no change for them.
--
-- 🔴 PRIOR VALUES (an UPDATE is final). Measured on production 2026-11-28. urls: ${nullUrls} NULL, ${emptyUrls} '{}',
-- the rest as listed. email_addresses: ${nullEm} NULL, ${emptyEm} '{}', the rest as listed. Every prior value is
-- also in this file's VALUES list (prior_urls, prior_emails) and the post-verify asserts each survives
-- unchanged after the new value: this file only PREPENDS, it removes and reorders nothing.
${priorLines}
--
-- ⚠ NOT TOUCHED, worth a separate look: Senate 31 Kerry Forestal still carries the Marion County Sheriff's
-- office email and links (above) from when he held that office.
--
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0555_in_legislature_member_pages_and_emails.sql

BEGIN;

CREATE TEMP TABLE cc_0555_plan (politician_id uuid PRIMARY KEY, name text, seat text, iga_page text NOT NULL, email text,
  prior_urls text[], prior_emails text[]) ON COMMIT DROP;
INSERT INTO cc_0555_plan VALUES
${values};

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cc_0555_plan;
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0555 pre: plan holds % rows, expected ${N}', n; END IF;
  -- each person is still the named holder of an Indiana legislative seat
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id AND x.full_name = p.name
   WHERE EXISTS (SELECT 1 FROM essentials.office_current_holder och JOIN essentials.offices o ON o.id = och.office_id
                   JOIN essentials.districts d ON d.id = o.district_id
                  WHERE och.politician_id = x.id AND lower(d.state) = 'in' AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER'));
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0555 pre: % of ${N} are the named sitting Indiana legislators', n; END IF;
  -- the arrays are still what this header records, or already carry this file's values on top (a re-run)
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id
   WHERE coalesce(x.urls, '{}') NOT IN (coalesce(p.prior_urls, '{}'), ARRAY[p.iga_page] || coalesce(p.prior_urls, '{}'))
      OR coalesce(x.email_addresses, '{}') NOT IN (coalesce(p.prior_emails, '{}'), ARRAY[p.email] || coalesce(p.prior_emails, '{}'));
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0555 pre: % rows changed since 2026-11-28 — re-measure before writing', n; END IF;
END $$;

UPDATE essentials.politicians x
   SET urls = ARRAY[p.iga_page] || coalesce(x.urls, '{}')
  FROM cc_0555_plan p
 WHERE x.id = p.politician_id
   AND NOT (p.iga_page = ANY (coalesce(x.urls, '{}')));

UPDATE essentials.politicians x
   SET email_addresses = ARRAY[p.email] || coalesce(x.email_addresses, '{}')
  FROM cc_0555_plan p
 WHERE x.id = p.politician_id AND p.email IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(x.email_addresses, '{}')) e WHERE lower(e) = p.email);

DO $$
DECLARE n int;
BEGIN
  -- 1. every legislator's first link is their iga.in.gov member page, and the page appears once
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id
   WHERE x.urls[1] = p.iga_page AND array_length(array_positions(x.urls, p.iga_page), 1) = 1;
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0555: % of ${N} lead with their iga.in.gov member page exactly once', n; END IF;

  -- 2. nothing removed or reordered: after the member page, urls are exactly the prior urls
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id
   WHERE x.urls[2:] IS DISTINCT FROM coalesce(p.prior_urls, '{}') AND NOT (cardinality(x.urls) = 1 AND coalesce(cardinality(p.prior_urls), 0) = 0);
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0555: % rows lost or reordered a prior url', n; END IF;

  -- 3. the 54 carry their verified address exactly once (case-insensitive)
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id
   WHERE p.email IS NOT NULL AND (SELECT count(*) FROM unnest(x.email_addresses) e WHERE lower(e) = p.email) = 1;
  IF n <> ${NE} THEN RAISE EXCEPTION 'CC_0555: % of ${NE} carry their verified email exactly once', n; END IF;

  -- 4. emails: nothing removed, and nobody outside the 54 changed
  SELECT count(*) INTO n FROM cc_0555_plan p JOIN essentials.politicians x ON x.id = p.politician_id
   WHERE NOT (coalesce(p.prior_emails, '{}') <@ coalesce(x.email_addresses, '{}'))
      OR (p.email IS NULL AND coalesce(x.email_addresses, '{}') IS DISTINCT FROM coalesce(p.prior_emails, '{}'));
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0555: % rows lost a prior email or changed without a verified one', n; END IF;

  -- 5. no party site was written as a profile link by this file
  SELECT count(*) INTO n FROM cc_0555_plan p WHERE p.iga_page NOT LIKE 'https://iga.in.gov/legislative/2027/legislators/legislator\\_%';
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0555: % member pages are not iga.in.gov member pages', n; END IF;

  RAISE NOTICE 'CC_0555 ok: ${N} member pages, ${NE} verified emails, prior values intact';
END
$$;

COMMIT;
`;
const dest = join(HERE, '../../../migrations/CC_0555_in_legislature_member_pages_and_emails.sql');
writeFileSync(dest, sql);
console.log(dest);
