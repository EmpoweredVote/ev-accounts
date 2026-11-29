-- CC_0556 — take party caucus websites off Indiana legislators' profiles, and remove Kerry Forestal's former
-- Marion County Sheriff office contacts. Indiana legislature deep seed.
--
-- WHY (1). The platform is antipartisan (operator, 2026-11-28: "Our platform is antipartisan, we don't celebrate
-- any political parties"; then "Remove the caucus links"). 13 sitting Indiana legislators carried links to a party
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
--   Justin Moed: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_justin_moed_908","https://www.indianahousedemocrats.org/members/justin-moed","https://www.linkedin.com/in/justin-moed-4365b53/","https://en.wikipedia.org/wiki/Justin_Moed","https://www.indianahousedemocrats.org/share-an-opinion-with-rep-moed"]; email_addresses ["h97@iga.in.gov"]
--   Gregory W Porter: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_gregory_porter_115","https://www.indianahousedemocrats.org/members/greg-porter","https://www.linkedin.com/in/greg-porter-336b942a/","https://www.indianahousedemocrats.org/share-an-opinion-with-rep-porter","https://en.wikipedia.org/wiki/Greg_Porter"]; email_addresses ["h96@iga.in.gov"]
--   Shelli Yoder: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_shelli_yoder_1","https://indianasenatedemocrats.org/senator/s40/","https://www.linkedin.com/in/shelliyoder/","https://indianasenatedemocrats.org/member/contact-yoder/","https://www.facebook.com/Shellitg","https://x.com/SenatorYoder","https://www.instagram.com/senatoryoder/","https://en.wikipedia.org/wiki/Shelli_Yoder"]; email_addresses ["s40@iga.in.gov"]
--   Greg Taylor: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_greg_taylor_976","https://indianasenatedemocrats.org/senator/s33/","https://www.linkedin.com/in/gregory-g-taylor-07570714/","https://indianasenatedemocrats.org/member/contact-taylor/","https://www.facebook.com/GregTylrz","https://x.com/sen_gregtaylor","https://en.wikipedia.org/wiki/Greg_Taylor_(politician)"]; email_addresses ["s33@iga.in.gov"]
--   Kerry J Forestal: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_kerry_forestal_1","https://www.indy.gov/agency/marion-county-sheriffs-office","https://www.facebook.com/MarionCountySheriff/","https://twitter.com/MCSO_IN"]; email_addresses ["ContactMCSO@indy.gov"]
--   Matt Pierce: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_matthew_pierce_708","https://www.indianahousedemocrats.org/members/matt-pierce","https://en.wikipedia.org/wiki/Matt_Pierce","https://www.indianahousedemocrats.org/share-an-opinion-with-rep-pierce"]; email_addresses ["h61@iga.in.gov"]
--   Vanessa J Summers: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_vanessa_summers_231","https://www.indianahousedemocrats.org/members/vanessa-summers","https://en.wikipedia.org/wiki/Vanessa_Summers","https://www.linkedin.com/in/vanessa-summers-95902b14b/","https://www.indianahousedemocrats.org/share-an-opinion-with-rep-summers"]; email_addresses ["h99@iga.in.gov"]
--   Bob Heaton: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_robert_heaton_1030","https://www.indianahouserepublicans.com/members/leadership/bob-heaton/","https://www.linkedin.com/in/bob-heaton-a4460110/","https://www.indianahouserepublicans.com/members/leadership/bob-heaton/","https://en.wikipedia.org/wiki/Bob_Heaton"]; email_addresses ["h46@iga.in.gov"]
--   Robert B Johnson: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_blake_johnson_1","https://www.indianahousedemocrats.org/members/blake-johnson","https://www.indianahousedemocrats.org/blake-johnson-need-help","https://www.linkedin.com/in/blake-johnson-31aa1510","https://www.facebook.com/RBlakeJohnson/","https://www.instagram.com/indyblakej/","https://en.wikipedia.org/wiki/Blake_Johnson"]; email_addresses ["h100@iga.in.gov"]
--   Chris D May: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_chris_may_1","https://www.indianahouserepublicans.com/members/general/chris-may/","https://www.indianahouserepublicans.com/members/general/chris-may/","https://www.facebook.com/RepChrisMay/","https://en.wikipedia.org/wiki/Christopher_May","https://www.linkedin.com/in/chris-may-a587b4274/"]; email_addresses ["h65@iga.in.gov"]
--   Eric A Koch: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_eric_koch_1","https://www.indianasenaterepublicans.com/koch","https://en.wikipedia.org/wiki/Eric_Koch_(politician)","https://www.indianasenaterepublicans.com/contact-me-s44","https://www.facebook.com/EricKochforIndiana/"]; email_addresses ["Senator.Koch@iga.in.gov"]
--   Rodric D Bray: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_rodric_bray_1106","https://www.indianasenaterepublicans.com/bray","https://www.linkedin.com/in/rod-bray-63338316/","https://www.indianasenaterepublicans.com/contact-me-s37","https://en.wikipedia.org/wiki/Rodric_Bray","https://x.com/bray_rodric"]; email_addresses ["Senator.Bray@iga.in.gov"]
--   Robin Shackleford: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_robin_shackleford_1128","https://www.indianahousedemocrats.org/members/robin-shackleford","https://www.linkedin.com/in/robinshackleford/","https://www.indianahousedemocrats.org/share-an-opinion-with-rep-shackleford","https://en.wikipedia.org/wiki/Robin_Shackleford"]; email_addresses ["h98@iga.in.gov"]
--   Peggy Mayfield: urls ["https://iga.in.gov/legislative/2027/legislators/legislator_peggy_mayfield_1121","https://www.indianahouserepublicans.com/members/general/peggy-mayfield/","https://www.linkedin.com/in/peggy-mayfield-37313549/","https://www.indianahouserepublicans.com/members/general/peggy-mayfield/","https://www.facebook.com/p/Peggy-Mayfield-State-Representative-District-60-100057860719512/","https://en.wikipedia.org/wiki/Peggy_Mayfield"]; email_addresses ["h60@iga.in.gov"]
--   politician_contacts deleted (Forestal):
--     9d1ef43e-5bd7-46b6-9d2f-145e914065b7  contact_type 'office',  source 'officeholder', email '', phone '317-327-1700'
--     eb29ce5b-04a2-4ea1-a1ae-a12e8389e692  contact_type 'primary', source 'officeholder', email 'ContactMCSO@indy.gov', phone ''
--
-- STATUS: APPLIED to prod 2026-11-28. Dry run OK; tamper controls: skipping one member fired gate 1, keeping the
--   sheriff phone row fired gate 4. 🔴 APPLIED: do not regenerate this file.
-- Apply with: node scripts/apply-migration-file.mjs migrations/CC_0556_in_legislature_drop_caucus_links_and_forestal_sheriff.sql

BEGIN;

CREATE TEMP TABLE cc_0556_plan (id uuid PRIMARY KEY, name text, prior_urls text[], new_urls text[], prior_emails text[], new_emails text[]) ON COMMIT DROP;
INSERT INTO cc_0556_plan VALUES
  ('3b8cd30f-9602-4669-b93a-f8bc582aa4cd'::uuid, 'Justin Moed',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_justin_moed_908', 'https://www.indianahousedemocrats.org/members/justin-moed', 'https://www.linkedin.com/in/justin-moed-4365b53/', 'https://en.wikipedia.org/wiki/Justin_Moed', 'https://www.indianahousedemocrats.org/share-an-opinion-with-rep-moed']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_justin_moed_908', 'https://www.linkedin.com/in/justin-moed-4365b53/', 'https://en.wikipedia.org/wiki/Justin_Moed']::text[],
   ARRAY['h97@iga.in.gov']::text[], ARRAY['h97@iga.in.gov']::text[]),
  ('4357b09a-6018-4e61-9147-23a0a184fa67'::uuid, 'Gregory W Porter',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_gregory_porter_115', 'https://www.indianahousedemocrats.org/members/greg-porter', 'https://www.linkedin.com/in/greg-porter-336b942a/', 'https://www.indianahousedemocrats.org/share-an-opinion-with-rep-porter', 'https://en.wikipedia.org/wiki/Greg_Porter']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_gregory_porter_115', 'https://www.linkedin.com/in/greg-porter-336b942a/', 'https://en.wikipedia.org/wiki/Greg_Porter']::text[],
   ARRAY['h96@iga.in.gov']::text[], ARRAY['h96@iga.in.gov']::text[]),
  ('5aa536e1-faaa-485c-b6d8-0e4d99d16361'::uuid, 'Shelli Yoder',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_shelli_yoder_1', 'https://indianasenatedemocrats.org/senator/s40/', 'https://www.linkedin.com/in/shelliyoder/', 'https://indianasenatedemocrats.org/member/contact-yoder/', 'https://www.facebook.com/Shellitg', 'https://x.com/SenatorYoder', 'https://www.instagram.com/senatoryoder/', 'https://en.wikipedia.org/wiki/Shelli_Yoder']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_shelli_yoder_1', 'https://www.linkedin.com/in/shelliyoder/', 'https://www.facebook.com/Shellitg', 'https://x.com/SenatorYoder', 'https://www.instagram.com/senatoryoder/', 'https://en.wikipedia.org/wiki/Shelli_Yoder']::text[],
   ARRAY['s40@iga.in.gov']::text[], ARRAY['s40@iga.in.gov']::text[]),
  ('6b6368a1-354d-4f28-9232-a6ec70198ab8'::uuid, 'Greg Taylor',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_greg_taylor_976', 'https://indianasenatedemocrats.org/senator/s33/', 'https://www.linkedin.com/in/gregory-g-taylor-07570714/', 'https://indianasenatedemocrats.org/member/contact-taylor/', 'https://www.facebook.com/GregTylrz', 'https://x.com/sen_gregtaylor', 'https://en.wikipedia.org/wiki/Greg_Taylor_(politician)']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_greg_taylor_976', 'https://www.linkedin.com/in/gregory-g-taylor-07570714/', 'https://www.facebook.com/GregTylrz', 'https://x.com/sen_gregtaylor', 'https://en.wikipedia.org/wiki/Greg_Taylor_(politician)']::text[],
   ARRAY['s33@iga.in.gov']::text[], ARRAY['s33@iga.in.gov']::text[]),
  ('71ee4905-3eac-4b8b-8890-322edcad7517'::uuid, 'Kerry J Forestal',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_kerry_forestal_1', 'https://www.indy.gov/agency/marion-county-sheriffs-office', 'https://www.facebook.com/MarionCountySheriff/', 'https://twitter.com/MCSO_IN']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_kerry_forestal_1']::text[],
   ARRAY['ContactMCSO@indy.gov']::text[], ARRAY[]::text[]),
  ('72dd5219-490f-48bb-986e-183a6098d602'::uuid, 'Matt Pierce',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_matthew_pierce_708', 'https://www.indianahousedemocrats.org/members/matt-pierce', 'https://en.wikipedia.org/wiki/Matt_Pierce', 'https://www.indianahousedemocrats.org/share-an-opinion-with-rep-pierce']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_matthew_pierce_708', 'https://en.wikipedia.org/wiki/Matt_Pierce']::text[],
   ARRAY['h61@iga.in.gov']::text[], ARRAY['h61@iga.in.gov']::text[]),
  ('7427f323-978d-4f43-9c00-6cd976647f9b'::uuid, 'Vanessa J Summers',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_vanessa_summers_231', 'https://www.indianahousedemocrats.org/members/vanessa-summers', 'https://en.wikipedia.org/wiki/Vanessa_Summers', 'https://www.linkedin.com/in/vanessa-summers-95902b14b/', 'https://www.indianahousedemocrats.org/share-an-opinion-with-rep-summers']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_vanessa_summers_231', 'https://en.wikipedia.org/wiki/Vanessa_Summers', 'https://www.linkedin.com/in/vanessa-summers-95902b14b/']::text[],
   ARRAY['h99@iga.in.gov']::text[], ARRAY['h99@iga.in.gov']::text[]),
  ('77261f08-6172-4a58-a5d6-446c2b84a50e'::uuid, 'Bob Heaton',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_robert_heaton_1030', 'https://www.indianahouserepublicans.com/members/leadership/bob-heaton/', 'https://www.linkedin.com/in/bob-heaton-a4460110/', 'https://www.indianahouserepublicans.com/members/leadership/bob-heaton/', 'https://en.wikipedia.org/wiki/Bob_Heaton']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_robert_heaton_1030', 'https://www.linkedin.com/in/bob-heaton-a4460110/', 'https://en.wikipedia.org/wiki/Bob_Heaton']::text[],
   ARRAY['h46@iga.in.gov']::text[], ARRAY['h46@iga.in.gov']::text[]),
  ('8c12dbdc-8afa-409a-8681-928c2e23e93e'::uuid, 'Robert B Johnson',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_blake_johnson_1', 'https://www.indianahousedemocrats.org/members/blake-johnson', 'https://www.indianahousedemocrats.org/blake-johnson-need-help', 'https://www.linkedin.com/in/blake-johnson-31aa1510', 'https://www.facebook.com/RBlakeJohnson/', 'https://www.instagram.com/indyblakej/', 'https://en.wikipedia.org/wiki/Blake_Johnson']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_blake_johnson_1', 'https://www.linkedin.com/in/blake-johnson-31aa1510', 'https://www.facebook.com/RBlakeJohnson/', 'https://www.instagram.com/indyblakej/', 'https://en.wikipedia.org/wiki/Blake_Johnson']::text[],
   ARRAY['h100@iga.in.gov']::text[], ARRAY['h100@iga.in.gov']::text[]),
  ('8e050c00-d5d8-447a-8a50-3af1688c7aea'::uuid, 'Chris D May',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_chris_may_1', 'https://www.indianahouserepublicans.com/members/general/chris-may/', 'https://www.indianahouserepublicans.com/members/general/chris-may/', 'https://www.facebook.com/RepChrisMay/', 'https://en.wikipedia.org/wiki/Christopher_May', 'https://www.linkedin.com/in/chris-may-a587b4274/']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_chris_may_1', 'https://www.facebook.com/RepChrisMay/', 'https://en.wikipedia.org/wiki/Christopher_May', 'https://www.linkedin.com/in/chris-may-a587b4274/']::text[],
   ARRAY['h65@iga.in.gov']::text[], ARRAY['h65@iga.in.gov']::text[]),
  ('8f1088b4-48b5-40ed-95e6-16d8dabd2d33'::uuid, 'Eric A Koch',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_eric_koch_1', 'https://www.indianasenaterepublicans.com/koch', 'https://en.wikipedia.org/wiki/Eric_Koch_(politician)', 'https://www.indianasenaterepublicans.com/contact-me-s44', 'https://www.facebook.com/EricKochforIndiana/']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_eric_koch_1', 'https://en.wikipedia.org/wiki/Eric_Koch_(politician)', 'https://www.facebook.com/EricKochforIndiana/']::text[],
   ARRAY['Senator.Koch@iga.in.gov']::text[], ARRAY['Senator.Koch@iga.in.gov']::text[]),
  ('97c61094-b962-48b2-b6ef-de96b5f9bb7a'::uuid, 'Rodric D Bray',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_rodric_bray_1106', 'https://www.indianasenaterepublicans.com/bray', 'https://www.linkedin.com/in/rod-bray-63338316/', 'https://www.indianasenaterepublicans.com/contact-me-s37', 'https://en.wikipedia.org/wiki/Rodric_Bray', 'https://x.com/bray_rodric']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_rodric_bray_1106', 'https://www.linkedin.com/in/rod-bray-63338316/', 'https://en.wikipedia.org/wiki/Rodric_Bray', 'https://x.com/bray_rodric']::text[],
   ARRAY['Senator.Bray@iga.in.gov']::text[], ARRAY['Senator.Bray@iga.in.gov']::text[]),
  ('be502033-c0b7-42b7-be14-5e41bdd4532f'::uuid, 'Robin Shackleford',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_robin_shackleford_1128', 'https://www.indianahousedemocrats.org/members/robin-shackleford', 'https://www.linkedin.com/in/robinshackleford/', 'https://www.indianahousedemocrats.org/share-an-opinion-with-rep-shackleford', 'https://en.wikipedia.org/wiki/Robin_Shackleford']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_robin_shackleford_1128', 'https://www.linkedin.com/in/robinshackleford/', 'https://en.wikipedia.org/wiki/Robin_Shackleford']::text[],
   ARRAY['h98@iga.in.gov']::text[], ARRAY['h98@iga.in.gov']::text[]),
  ('f84421ea-eb49-44c3-a6a7-a3cfaf5dc745'::uuid, 'Peggy Mayfield',
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_peggy_mayfield_1121', 'https://www.indianahouserepublicans.com/members/general/peggy-mayfield/', 'https://www.linkedin.com/in/peggy-mayfield-37313549/', 'https://www.indianahouserepublicans.com/members/general/peggy-mayfield/', 'https://www.facebook.com/p/Peggy-Mayfield-State-Representative-District-60-100057860719512/', 'https://en.wikipedia.org/wiki/Peggy_Mayfield']::text[],
   ARRAY['https://iga.in.gov/legislative/2027/legislators/legislator_peggy_mayfield_1121', 'https://www.linkedin.com/in/peggy-mayfield-37313549/', 'https://www.facebook.com/p/Peggy-Mayfield-State-Representative-District-60-100057860719512/', 'https://en.wikipedia.org/wiki/Peggy_Mayfield']::text[],
   ARRAY['h60@iga.in.gov']::text[], ARRAY['h60@iga.in.gov']::text[]);

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM cc_0556_plan;
  IF n <> 14 THEN RAISE EXCEPTION 'CC_0556 pre: plan holds % rows, expected 14', n; END IF;
  -- each row is the named person, holding either the recorded prior values or this file's result (a re-run)
  SELECT count(*) INTO n FROM cc_0556_plan p JOIN essentials.politicians x ON x.id = p.id AND x.full_name = p.name
   WHERE x.urls IN (p.prior_urls, p.new_urls) AND coalesce(x.email_addresses, '{}') IN (coalesce(p.prior_emails, '{}'), coalesce(p.new_emails, '{}'));
  IF n <> 14 THEN RAISE EXCEPTION 'CC_0556 pre: % of 14 rows hold the recorded values — re-measure', n; END IF;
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
     AND (EXISTS (SELECT 1 FROM unnest(x.urls) u WHERE u ~* '(indianahouserepublicans|indianahousedemocrats|indianasenaterepublicans|indianasenatedemocrats)\.')
          OR coalesce(x.web_form_url, '') ~* '(indianahouserepublicans|indianahousedemocrats|indianasenaterepublicans|indianasenatedemocrats)\.');
  IF n <> 0 THEN RAISE EXCEPTION 'CC_0556: % Indiana legislators still carry a caucus link', n; END IF;

  -- 2. exactly the planned links went: each row now holds its planned array, and lost 29 links in total
  SELECT count(*) INTO n FROM cc_0556_plan p JOIN essentials.politicians x ON x.id = p.id
   WHERE x.urls = p.new_urls AND coalesce(x.email_addresses, '{}') = coalesce(p.new_emails, '{}');
  IF n <> 14 THEN RAISE EXCEPTION 'CC_0556: % of 14 rows hold their planned urls and emails', n; END IF;
  SELECT sum(cardinality(prior_urls) - cardinality(new_urls)) INTO n FROM cc_0556_plan;
  IF n <> 29 THEN RAISE EXCEPTION 'CC_0556: the plan drops % links, expected 29', n; END IF;

  -- 3. every one still leads with its iga.in.gov member page
  SELECT count(*) INTO n FROM cc_0556_plan p JOIN essentials.politicians x ON x.id = p.id
   WHERE x.urls[1] LIKE 'https://iga.in.gov/legislative/2027/legislators/legislator\_%';
  IF n <> 14 THEN RAISE EXCEPTION 'CC_0556: % of 14 lead with their iga.in.gov member page', n; END IF;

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

  RAISE NOTICE 'CC_0556 ok: 29 links removed from 14 legislators, no caucus link left, Forestal''s sheriff contacts gone';
END
$$;

COMMIT;
