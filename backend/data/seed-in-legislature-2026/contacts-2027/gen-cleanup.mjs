/**
 * gen-cleanup.mjs — writes migrations/CC_0556 from cleanup-plan.json. Run from backend/.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const plan = JSON.parse(readFileSync(join(HERE, 'cleanup-plan.json'), 'utf8'));
const N = plan.length, DROP = plan.reduce((a, p) => a + p.dropped_urls, 0);
const esc = (s) => String(s).replace(/'/g, "''");
const arr = (a) => (a == null ? 'NULL' : `ARRAY[${a.map((x) => `'${esc(x)}'`).join(', ')}]::text[]`);
const values = plan.map((p) => `  ('${p.id}'::uuid, '${esc(p.name)}',\n   ${arr(p.prior_urls)},\n   ${arr(p.new_urls)},\n   ${arr(p.prior_emails)}, ${arr(p.new_emails)})`).join(',\n');
const prior = plan.map((p) => `--   ${p.name}: urls ${JSON.stringify(p.prior_urls)}; email_addresses ${JSON.stringify(p.prior_emails)}`).join('\n');

const sql = `-- CC_0556 — take party caucus websites off Indiana legislators' profiles, and remove Kerry Forestal's former
-- Marion County Sheriff office contacts. Indiana legislature deep seed.
--
-- WHY (1). The platform is antipartisan (operator, 2026-11-28: "Our platform is antipartisan, we don't celebrate
-- any political parties"; then "Remove the caucus links"). ${N - 1} sitting Indiana legislators carried links to a party
-- caucus website in politicians.urls — the member page and the caucus-hosted contact form on
-- indianahouserepublicans.com, indianahousedemocrats.org, indianasenaterepublicans.com or
-- indianasenatedemocrats.org — from an earlier import. Each still leads with the General Assembly's own member
-- page (iga.in.gov, CC_0555). Every other link (Wikipedia, LinkedIn, social accounts) is kept, in order.
--   Measured: essentials.politician_contacts holds no caucus URL for any Indiana legislator; web_form_url holds
--   none either. So politicians.urls is the only place this file changes for them.
--
-- WHY (2). Kerry Forestal left the Marion County Sheriff's office on 2026-11-03 (office_terms: term_end
-- 2026-11-03, how_ended 'resigned') and has held Indiana Senate District 31 since 2026-11-04 (CA_0396, CA_0397).
-- His profile still showed the sheriff's office: three links (the office's indy.gov page, its Facebook and its X
-- account), the office email ContactMCSO@indy.gov, and two politician_contacts rows — that email, and phone
-- 317-327-1700, which is the sheriff's office number (MuckRock's agency record and a sheriff's office Nixle alert
-- both list it; indy.gov's own agency page did not print it when read 2026-11-28). All are removed.
--   ⚠ KEPT: his campaign contact row, info@forestalforsheriff.com (contact_type 'campaign', source 'person'). It
--   is a personal campaign address, not the office's, and nothing shows it has stopped working.
--
-- 🔴 PRIOR VALUES (measured on production 2026-11-28; also in VALUES below, and asserted before any write):
${prior}
--   politician_contacts deleted (Forestal):
--     9d1ef43e-5bd7-46b6-9d2f-145e914065b7  contact_type 'office',  source 'officeholder', email '', phone '317-327-1700'
--     eb29ce5b-04a2-4ea1-a1ae-a12e8389e692  contact_type 'primary', source 'officeholder', email 'ContactMCSO@indy.gov', phone ''
--
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0556_in_legislature_drop_caucus_links_and_forestal_sheriff.sql

BEGIN;

CREATE TEMP TABLE cc_0556_plan (id uuid PRIMARY KEY, name text, prior_urls text[], new_urls text[], prior_emails text[], new_emails text[]) ON COMMIT DROP;
INSERT INTO cc_0556_plan VALUES
${values};

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cc_0556_plan;
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0556 pre: plan holds % rows, expected ${N}', n; END IF;
  -- each row is the named person, holding either the recorded prior values or this file's result (a re-run)
  SELECT count(*) INTO n FROM cc_0556_plan p JOIN essentials.politicians x ON x.id = p.id AND x.full_name = p.name
   WHERE x.urls IN (p.prior_urls, p.new_urls) AND coalesce(x.email_addresses, '{}') IN (coalesce(p.prior_emails, '{}'), coalesce(p.new_emails, '{}'));
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0556 pre: % of ${N} rows hold the recorded values — re-measure', n; END IF;
  -- the two Forestal contact rows are exactly the ones recorded (or already gone)
  SELECT count(*) INTO n FROM essentials.politician_contacts
   WHERE (id = '9d1ef43e-5bd7-46b6-9d2f-145e914065b7' AND NOT (politician_id = '71ee4905-3eac-4b8b-8890-322edcad7517' AND phone = '317-327-1700' AND coalesce(email, '') = ''))
      OR (id = 'eb29ce5b-04a2-4ea1-a1ae-a12e8389e692' AND NOT (politician_id = '71ee4905-3eac-4b8b-8890-322edcad7517' AND email = 'ContactMCSO@indy.gov'));
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0556 pre: a Forestal contact row no longer holds the recorded value'; END IF;
END $$;

UPDATE essentials.politicians x SET urls = p.new_urls
  FROM cc_0556_plan p WHERE x.id = p.id AND x.urls IS DISTINCT FROM p.new_urls;
UPDATE essentials.politicians x SET email_addresses = p.new_emails
  FROM cc_0556_plan p WHERE x.id = p.id AND p.prior_emails IS DISTINCT FROM p.new_emails AND x.email_addresses IS DISTINCT FROM p.new_emails;
DELETE FROM essentials.politician_contacts
 WHERE id IN ('9d1ef43e-5bd7-46b6-9d2f-145e914065b7', 'eb29ce5b-04a2-4ea1-a1ae-a12e8389e692')
   AND politician_id = '71ee4905-3eac-4b8b-8890-322edcad7517';

DO $$
DECLARE n int;
BEGIN
  -- 1. no sitting Indiana legislator carries a caucus website in urls or web_form_url
  SELECT count(*) INTO n FROM essentials.politicians x
   WHERE x.id IN (SELECT och.politician_id FROM essentials.office_current_holder och JOIN essentials.offices o ON o.id = och.office_id
                    JOIN essentials.districts d ON d.id = o.district_id
                   WHERE lower(d.state) = 'in' AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER'))
     AND (EXISTS (SELECT 1 FROM unnest(x.urls) u WHERE u ~* '(indianahouserepublicans|indianahousedemocrats|indianasenaterepublicans|indianasenatedemocrats)\\.')
          OR coalesce(x.web_form_url, '') ~* '(indianahouserepublicans|indianahousedemocrats|indianasenaterepublicans|indianasenatedemocrats)\\.');
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0556: % Indiana legislators still carry a caucus link', n; END IF;

  -- 2. exactly the planned links went: each row now holds its planned array, and lost ${DROP} links in total
  SELECT count(*) INTO n FROM cc_0556_plan p JOIN essentials.politicians x ON x.id = p.id
   WHERE x.urls = p.new_urls AND coalesce(x.email_addresses, '{}') = coalesce(p.new_emails, '{}');
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0556: % of ${N} rows hold their planned urls and emails', n; END IF;
  SELECT sum(cardinality(prior_urls) - cardinality(new_urls)) INTO n FROM cc_0556_plan;
  IF n <> ${DROP} THEN RAISE EXCEPTION 'CC_0556: the plan drops % links, expected ${DROP}', n; END IF;

  -- 3. every one still leads with its iga.in.gov member page
  SELECT count(*) INTO n FROM cc_0556_plan p JOIN essentials.politicians x ON x.id = p.id
   WHERE x.urls[1] LIKE 'https://iga.in.gov/legislative/2027/legislators/legislator\\_%';
  IF n <> ${N} THEN RAISE EXCEPTION 'CC_0556: % of ${N} lead with their iga.in.gov member page', n; END IF;

  -- 4. Forestal: no sheriff's-office contact left anywhere; his campaign row kept
  SELECT count(*) INTO n FROM essentials.politicians x
   WHERE x.id = '71ee4905-3eac-4b8b-8890-322edcad7517'
     AND (EXISTS (SELECT 1 FROM unnest(x.urls) u WHERE u ~* '(marion-county-sheriff|MarionCountySheriff|MCSO_IN)')
          OR EXISTS (SELECT 1 FROM unnest(coalesce(x.email_addresses, '{}')) e WHERE e ILIKE '%MCSO%'));
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0556: Forestal still carries a sheriff''s-office link or email'; END IF;
  SELECT count(*) INTO n FROM essentials.politician_contacts
   WHERE politician_id = '71ee4905-3eac-4b8b-8890-322edcad7517' AND (email ILIKE '%MCSO%' OR phone = '317-327-1700');
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0556: % sheriff''s-office contact rows remain on Forestal', n; END IF;
  SELECT count(*) INTO n FROM essentials.politician_contacts
   WHERE politician_id = '71ee4905-3eac-4b8b-8890-322edcad7517' AND email = 'info@forestalforsheriff.com';
  IF n <> 1 THEN RAISE EXCEPTION 'CC_0556: Forestal''s campaign contact row is missing (% rows)', n; END IF;

  RAISE NOTICE 'CC_0556 ok: ${DROP} links removed from ${N} legislators, no caucus link left, Forestal''s sheriff contacts gone';
END
$$;

COMMIT;
`;
writeFileSync(join(HERE, '../../../migrations/CC_0556_in_legislature_drop_caucus_links_and_forestal_sheriff.sql'), sql);
console.log(N, DROP);
