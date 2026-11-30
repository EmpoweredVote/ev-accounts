-- Migration {{SLOT_A}}_record_subjects: the subject list, the Compass-topic mapping, subject tags and question links
--
-- WHY: items were tagged with Compass topic keys (CA_0440), and Compass topics change every season, so tags went stale
--   and every change meant re-reading items. Ruling 2026-11-30 (Chris Andrews), design §9b of
--   docs/superpowers/specs/2026-11-29-record-topic-tags-design.md, evidence in
--   docs/superpowers/specs/2026-11-30-record-tagging-evaluation.md: items carry SUBJECTS from our own list, which only
--   grows; Compass topics POINT AT subjects; stance research judges candidate items against the question and caches
--   the judgement per topic version. Plan: docs/superpowers/plans/2026-11-30-record-subjects.md §2a.
-- WHAT (all in essentials):
--   record_subjects         the list: 130 rows from backend/data/record-topics/subjects/subject-list.json
--                           (56 carried from codebook v2 under the same keys, 74 new). A trigger
--                           refuses DELETE, TRUNCATE and any change of key or category: a subject is only ever added or
--                           has its wording clarified, so a tag on an item never goes stale.
--   compass_topic_subjects  which subjects each Compass topic points at. Seeded 1:1 for the carried subjects, plus
--                           voting-rights -> election-administration (measured in the evaluation, test 3).
--   bill_subject_tags       an item's subjects; a category_id row is that category's Other box. method subject_map |
--                           model | manual | carried. Filled by {{SLOT_B}} (carry-over) and the record-topics job.
--   bill_question_links     stance research's cache: does a vote on this item bear on topic T at version V. NOT a
--                           stance and never evidence for a chair (spec §10, risk 3).
--   record_subject_map      gains target_kind 'subject' and a subject_key column, so a source term maps to a subject.
-- CHANGES TO CA_0440 OBJECTS (no data overwritten): record_subject_map's target_kind CHECK is replaced by one that also
--   allows 'subject'; its unique index record_subject_map_target_uq is replaced by record_subject_map_target_uq2,
--   which adds subject_key (the old index would let only one 'subject' row exist per source term). Old definitions:
--     CHECK (target_kind IN ('topic', 'category', 'none', 'ceremonial'))
--     UNIQUE (source, subject, target_kind, coalesce(topic_id, category_id, '00000000-0000-0000-0000-000000000000'))
-- NOT a stance: a subject says what an item is ABOUT. No party data anywhere (antipartisan rule).
-- ACCESS: none of these is readable by anon or authenticated. On essentials the default privileges grant
--   anon/authenticated SELECT on every new table, so this file REVOKEs them and enables RLS with policies only for
--   service_role and ev_api (same block as CA_0440). The post-verify proves its own privilege check can fail.
-- APPLY WITH {{SLOT_B}} IN THE SAME SESSION: once this exists, the API reads subjects, and until {{SLOT_B}} copies
--   the existing tags every item reads as classified with no subjects.
-- Slot: {{SLOT_A}}, reserved from the allocator by the owner. Idempotent.

BEGIN;

DO $$ BEGIN
  IF '{{SLOT_A}}' LIKE '{{%' THEN RAISE EXCEPTION 'replace {{SLOT_A}} with the reserved slot before running'; END IF;
END $$;

CREATE TABLE IF NOT EXISTS essentials.record_subjects (
  key          text PRIMARY KEY CHECK (key ~ '^[a-z0-9][a-z0-9/-]*$'),
  label        text NOT NULL CHECK (length(btrim(label)) > 0),
  category_id  uuid NOT NULL REFERENCES inform.compass_categories(id),
  include      text NOT NULL CHECK (length(btrim(include)) > 0),
  not_this     text,
  origin       text NOT NULL,
  list_version text NOT NULL,
  added_at     timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION essentials.record_subjects_only_grow() RETURNS trigger
LANGUAGE plpgsql AS $f$
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
    RAISE EXCEPTION 'record_subjects only grows: a subject is never removed (design §9b)';
  END IF;
  IF NEW.key IS DISTINCT FROM OLD.key OR NEW.category_id IS DISTINCT FROM OLD.category_id THEN
    RAISE EXCEPTION 'record_subjects: a subject keeps its key and category for good (design §9b); add a new subject instead';
  END IF;
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS record_subjects_only_grow ON essentials.record_subjects;
CREATE TRIGGER record_subjects_only_grow BEFORE UPDATE OR DELETE ON essentials.record_subjects
  FOR EACH ROW EXECUTE FUNCTION essentials.record_subjects_only_grow();
DROP TRIGGER IF EXISTS record_subjects_no_truncate ON essentials.record_subjects;
CREATE TRIGGER record_subjects_no_truncate BEFORE TRUNCATE ON essentials.record_subjects
  FOR EACH STATEMENT EXECUTE FUNCTION essentials.record_subjects_only_grow();

CREATE TABLE IF NOT EXISTS essentials.compass_topic_subjects (
  topic_id    uuid NOT NULL REFERENCES inform.compass_topics(id),
  subject_key text NOT NULL REFERENCES essentials.record_subjects(key),
  note        text,
  created_by  text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (topic_id, subject_key)
);
CREATE INDEX IF NOT EXISTS compass_topic_subjects_subject_idx ON essentials.compass_topic_subjects (subject_key);

CREATE TABLE IF NOT EXISTS essentials.bill_subject_tags (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id     uuid NOT NULL REFERENCES essentials.legislative_bills(id) ON DELETE CASCADE,
  subject_key text REFERENCES essentials.record_subjects(key),
  category_id uuid REFERENCES inform.compass_categories(id),
  method      text NOT NULL CHECK (method IN ('subject_map', 'model', 'manual', 'carried')),
  basis       text,
  status      text NOT NULL CHECK (status IN ('published', 'held', 'suppressed')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK ((subject_key IS NULL) <> (category_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS bill_subject_tags_bill_tag_uq
  ON essentials.bill_subject_tags (bill_id, coalesce(subject_key, category_id::text));
CREATE INDEX IF NOT EXISTS bill_subject_tags_subject_idx ON essentials.bill_subject_tags (subject_key) WHERE subject_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS bill_subject_tags_other_idx ON essentials.bill_subject_tags (category_id) WHERE category_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS essentials.bill_question_links (
  bill_id       uuid NOT NULL REFERENCES essentials.legislative_bills(id) ON DELETE CASCADE,
  topic_id      uuid NOT NULL REFERENCES inform.compass_topics(id),
  topic_version int  NOT NULL CHECK (topic_version >= 1),
  verdict       text NOT NULL CHECK (verdict IN ('speaks', 'does_not')),
  reason        text NOT NULL CHECK (length(btrim(reason)) > 0),
  method        text NOT NULL CHECK (method IN ('model', 'manual')),
  model         text,
  judged_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bill_id, topic_id, topic_version)
);
CREATE INDEX IF NOT EXISTS bill_question_links_topic_idx ON essentials.bill_question_links (topic_id, topic_version);

COMMENT ON TABLE essentials.record_subjects IS
  'What legislative items can be ABOUT (design §9b). Only grows: a trigger refuses removal and any change of key or category. {{SLOT_A}}.';
COMMENT ON TABLE essentials.bill_subject_tags IS
  'Subjects an item is ABOUT, for the record page and for finding stance-research candidates. Not a stance and never evidence for a Compass chair. {{SLOT_A}}.';
COMMENT ON TABLE essentials.bill_question_links IS
  'Whether a vote on an item bears on a Compass question at one topic version: a lead for stance research, never itself evidence for a chair; the researcher reads and cites the item. {{SLOT_A}}.';

-- record_subject_map: allow a subject target.
ALTER TABLE essentials.record_subject_map ADD COLUMN IF NOT EXISTS subject_key text REFERENCES essentials.record_subjects(key);
DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'essentials.record_subject_map'::regclass AND contype = 'c'
              AND pg_get_constraintdef(oid) LIKE '%target_kind = ANY%' AND pg_get_constraintdef(oid) NOT LIKE '%subject''%' LOOP
    EXECUTE format('ALTER TABLE essentials.record_subject_map DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE essentials.record_subject_map DROP CONSTRAINT IF EXISTS record_subject_map_target_kind_v2;
ALTER TABLE essentials.record_subject_map ADD CONSTRAINT record_subject_map_target_kind_v2
  CHECK (target_kind IN ('topic', 'category', 'none', 'ceremonial', 'subject'));
ALTER TABLE essentials.record_subject_map DROP CONSTRAINT IF EXISTS record_subject_map_subject_key_ck;
ALTER TABLE essentials.record_subject_map ADD CONSTRAINT record_subject_map_subject_key_ck
  CHECK ((target_kind = 'subject') = (subject_key IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS record_subject_map_target_uq2
  ON essentials.record_subject_map (source, subject, target_kind,
      coalesce(topic_id, category_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(subject_key, ''));
DROP INDEX IF EXISTS essentials.record_subject_map_target_uq;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['record_subjects', 'compass_topic_subjects', 'bill_subject_tags', 'bill_question_links'] LOOP
    EXECUTE format('ALTER TABLE essentials.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON essentials.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON essentials.%I TO service_role', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON essentials.%I TO ev_api', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON essentials.%I', t || '_service', t);
    EXECUTE format('CREATE POLICY %I ON essentials.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t || '_service', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON essentials.%I', t || '_api', t);
    EXECUTE format('CREATE POLICY %I ON essentials.%I FOR ALL TO ev_api USING (true) WITH CHECK (true)', t || '_api', t);
  END LOOP;
END $$;

-- Seed: the subject list (2026-11-30-v1.1).
INSERT INTO essentials.record_subjects (key, label, category_id, include, not_this, origin, list_version)
SELECT v.key, v.label, (SELECT id FROM inform.compass_categories WHERE title = v.category),
       v.include, v.not_this, v.origin, '2026-11-30-v1.1'
  FROM (VALUES
    ('border-security', 'Border Security', 'Civil Rights and Social Policy', 'Controlling entry at the national border: barriers, border patrol, asylum and entry processing, unlawful entry.', 'Deporting people already living in the US (deportation); local police cooperation with ICE (local-immigration).', 'codebook-v2-topic'),
    ('civil-rights', 'Civil Rights', 'Civil Rights and Social Policy', 'Racial and social inequality: anti-discrimination law, hate crimes, reparations, DEI in government, civil-rights enforcement.', 'Religious exemptions (religious-freedom); school equity programs (education-equity-programs); same-sex marriage.', 'codebook-v2-topic'),
    ('deportation', 'Deportation', 'Civil Rights and Social Policy', 'Removing or protecting undocumented immigrants already in the country: removal priorities, detention, DACA, legal status.', 'Border crossing (border-security); city or county police and ICE (local-immigration).', 'codebook-v2-topic'),
    ('local-immigration', 'Local Immigration Enforcement', 'Civil Rights and Social Policy', 'Whether state or local police and jails cooperate with federal immigration enforcement: sanctuary policies, 287(g), detainers.', 'Federal removal policy (deportation).', 'codebook-v2-topic'),
    ('same-sex-marriage', 'Same-Sex Marriage', 'Civil Rights and Social Policy', 'Legal recognition of same-sex marriage or unions.', 'Other LGBTQ items (civil-rights, trans-athletes, education-gender-identity).', 'codebook-v2-topic'),
    ('trans-athletes', 'Trans Athletes', 'Civil Rights and Social Policy', 'Eligibility of transgender athletes for sports teams.', 'Names and pronouns at school (education-gender-identity).', 'codebook-v2-topic'),
    ('education-equity-programs', 'School Equity Programs', 'Civil Rights and Social Policy', 'School programs that address gaps between groups of students: DEI offices in schools, targeted funding, discipline disparities.', 'Curriculum content (education-curriculum); general school funding (education-school-budget).', 'codebook-v2-topic'),
    ('education-gender-identity', 'Student Gender Identity', 'Civil Rights and Social Policy', 'Schools and students'' names, pronouns or gender identity, including notifying parents.', 'Sports eligibility (trans-athletes).', 'codebook-v2-topic'),
    ('religious-freedom', 'Religious Freedom', 'Civil Rights and Social Policy', 'Religious exemptions and the balance between religious liberty and anti-discrimination law; religion in public institutions.', 'General anti-discrimination law (civil-rights).', 'codebook-v2-topic'),
    ('abortion', 'Abortion', 'Civil Rights and Social Policy', 'Abortion access, limits, funding, or related reproductive-rights law (including IVF where framed as reproductive rights).', 'General maternal health (category: Healthcare ''Other'').', 'codebook-v2-topic'),
    ('homelessness', 'Homelessness (public camping)', 'Civil Rights and Social Policy', 'Rules or penalties for sleeping or camping in public spaces; encampment clearing.', 'Funding housing and services for homeless people (homelessness-response).', 'codebook-v2-topic'),
    ('economic-development', 'Economic Development Incentives', 'Economic Policy and Labor', 'Tax breaks, grants, TIF districts, abatements or other incentives to attract or keep businesses; local income tax shares for economic development.', 'General tax rates (taxes); data center incentives (data-centers).', 'codebook-v2-topic'),
    ('growth-and-development', 'Growth and Development Pace', 'Economic Policy and Labor', 'How fast a place grows: annexation policy, growth limits, comprehensive and land-use plans.', 'Housing density rules (residential-zoning); environment vs development trade-offs (local-environment). Routine annexation fiscal plans are ''No Compass topic fits'' unless they set growth policy.', 'codebook-v2-topic'),
    ('housing', 'Affordable Housing', 'Economic Policy and Labor', 'Making housing affordable: subsidies, housing authorities, housing trust funds, first-time buyer help, affordable-housing requirements.', 'Rent limits and tenant protections (rent-regulation); zoning density (residential-zoning).', 'codebook-v2-topic'),
    ('minimum-wage', 'Minimum Wage', 'Economic Policy and Labor', 'Minimum or living wage levels and who they cover.', 'Pay of public employees (none, or category ''Other'').', 'codebook-v2-topic'),
    ('rent-regulation', 'Rent Regulation', 'Economic Policy and Labor', 'Rent control or stabilization, eviction rules, tenant protections, landlord duties.', 'Affordable-housing funding (housing).', 'codebook-v2-topic'),
    ('residential-zoning', 'Residential Zoning', 'Economic Policy and Labor', 'Rules on housing density and type: single-family zoning, accessory dwellings, single-room occupancy, development-code changes to residential uses.', 'Purely technical code corrections (''No Compass topic fits'').', 'codebook-v2-topic'),
    ('tariffs', 'Tariffs', 'Economic Policy and Labor', 'Tariffs, import duties and trade agreements.', 'Domestic business regulation (category ''Other'').', 'codebook-v2-topic'),
    ('taxes', 'Taxes and Public Spending', 'Economic Policy and Labor', 'Tax rates, tax credits and deductions, overall budgets and appropriations, property-tax levies, debt limits.', 'Business incentives (economic-development); school levies and budgets (education-school-budget).', 'codebook-v2-topic'),
    ('childcare', 'Childcare', 'Economic Policy and Labor', 'Cost and availability of childcare and early childhood care; pre-K when framed as childcare.', 'K-12 schooling (Education).', 'codebook-v2-topic'),
    ('social-security', 'Social Security', 'Economic Policy and Labor', 'Social Security benefits, funding, eligibility, payroll tax for it, and taxation of benefits.', 'Public-employee pensions (category ''Other'').', 'codebook-v2-topic'),
    ('data-centers', 'Data Centers', 'Economic Policy and Labor', 'Siting, incentives, energy and water use, or utility costs of large data centers.', 'General AI rules (ai-regulation).', 'codebook-v2-topic'),
    ('education-charter-authorization', 'Charter Schools', 'Education and Schools', 'Creating, authorizing, funding or closing charter schools.', 'Vouchers for private schools (school-vouchers).', 'codebook-v2-topic'),
    ('education-curriculum', 'Curriculum Content', 'Education and Schools', 'What schools must or must not teach on contested subjects (race, gender, history, sex education, religion).', 'Required non-contested subjects like financial literacy (category ''Other''); library books (education-library-books).', 'codebook-v2-topic'),
    ('education-library-books', 'School Library Books', 'Education and Schools', 'Challenges to, removal of, or rules for books and materials in school or public libraries.', 'Curriculum standards (education-curriculum).', 'codebook-v2-topic'),
    ('education-school-budget', 'School Budget', 'Education and Schools', 'School funding levels, school funding formulas, school levies and referendums, teacher pay as a budget item.', 'Vouchers (school-vouchers); charter funding (education-charter-authorization).', 'codebook-v2-topic'),
    ('climate-change', 'Clean Energy', 'Environment and Climate Policy', 'Expanding clean or renewable energy, emissions limits, climate goals, EV incentives, energy efficiency.', 'Oil, gas and coal policy (fossil-fuels).', 'codebook-v2-topic'),
    ('fossil-fuels', 'Fossil Fuels', 'Environment and Climate Policy', 'Oil, gas and coal: drilling, pipelines, fracking, leases, fuel taxes and subsidies.', 'Renewable energy (climate-change).', 'codebook-v2-topic'),
    ('local-environment', 'Environmental Protection vs. Development', 'Environment and Climate Policy', 'Protecting land, trees, wetlands or open space against development; environmental review of projects.', 'Statewide water or wildlife law with no development trade-off (Environment ''Other'').', 'codebook-v2-topic'),
    ('transportation-priorities', 'Transportation Priorities', 'Environment and Climate Policy', 'Where transportation money goes: roads, transit, rail, bike and pedestrian infrastructure, transportation budgets and funds.', 'Parking zones, traffic rules and speed limits (Public Safety ''Other'' or ''No Compass topic fits'').', 'codebook-v2-topic'),
    ('defense-spending', 'Defense Spending', 'Foreign Policy and National Security', 'Military budgets, defense authorization, weapons procurement, size of the armed forces.', 'Veterans'' benefits (Foreign Policy ''Other'').', 'codebook-v2-topic'),
    ('israel-military-aid', 'Israel Military Aid', 'Foreign Policy and National Security', 'US military aid, arms sales or security cooperation with Israel; state measures on Israel such as boycott (BDS) laws.', 'Other Middle East policy (Foreign Policy ''Other'').', 'codebook-v2-topic'),
    ('military-intervention', 'Military Intervention', 'Foreign Policy and National Security', 'Using US military force abroad: war powers, authorizations for use of force, troop deployments.', 'Defense budgets (defense-spending).', 'codebook-v2-topic'),
    ('ukraine-support', 'Ukraine Support', 'Foreign Policy and National Security', 'Military or financial support for Ukraine; sanctions on Russia over the war.', 'Other foreign aid (Foreign Policy ''Other'').', 'codebook-v2-topic'),
    ('2020-election', '2020 Election', 'Governance, Democracy, and Institutional Reform', 'Items specifically about the 2020 presidential election: its certification, audits of it, or claims about its outcome.', 'General election rules (voting-rights, Governance ''Other'').', 'codebook-v2-topic'),
    ('campaign-finance', 'Campaign Finance', 'Governance, Democracy, and Institutional Reform', 'Rules on money in campaigns: contribution limits, disclosure, public financing, PACs, dark money.', 'Ethics rules for officials unrelated to campaigns (Governance ''Other'').', 'codebook-v2-topic'),
    ('ranked-choice-voting', 'Ranked-Choice Voting', 'Governance, Democracy, and Institutional Reform', 'How votes are cast and counted: ranked-choice, runoffs, approval voting, primaries'' format.', 'Voter ID and eligibility (voting-rights).', 'codebook-v2-topic'),
    ('redistricting', 'Redistricting', 'Governance, Democracy, and Institutional Reform', 'Drawing legislative, congressional or council district lines; redistricting commissions.', 'Precinct administration (Governance ''Other'').', 'codebook-v2-topic'),
    ('voting-rights', 'Voting Rights', 'Governance, Democracy, and Institutional Reform', 'Who may vote and how eligibility is checked: voter ID, registration, proof of citizenship, voter-roll maintenance, mail and early voting access, felon voting.', 'Counting method (ranked-choice-voting); district lines (redistricting).', 'codebook-v2-topic'),
    ('school-vouchers', 'School Vouchers', 'Education and Schools', 'Vouchers, education savings accounts, tax-credit scholarships and other public money for private or home schooling.', 'Charter schools (education-charter-authorization).', 'codebook-v2-topic'),
    ('misinformation', 'Misinformation', 'Governance, Democracy, and Institutional Reform', 'Online misinformation, platform content moderation, deepfakes in elections, rules on social-media speech.', 'Data privacy and children''s online safety (Technology ''Other'').', 'codebook-v2-topic'),
    ('healthcare', 'Healthcare Access', 'Healthcare and Social Safety Nets', 'Access to and cost of health care and insurance: coverage mandates, ACA, insurance rules, hospital and provider access, prescription drug costs.', 'Medicare and Medicaid specifically (medicare/aid); abortion.', 'codebook-v2-topic'),
    ('homelessness-response', 'Homelessness Funding', 'Healthcare and Social Safety Nets', 'Spending on shelters, supportive housing and services to reduce homelessness.', 'Penalties for public camping (homelessness).', 'codebook-v2-topic'),
    ('medicare/aid', 'Medicare / Medicaid', 'Healthcare and Social Safety Nets', 'Medicare or Medicaid funding, eligibility, expansion, work requirements, CHIP.', 'Private insurance (healthcare).', 'codebook-v2-topic'),
    ('judicial-access-to-justice', 'Court Access', 'Judicial & Legal', 'How easy it is to use the courts: court fees, legal aid, public defenders'' funding, self-help and language access.', 'Judges'' conduct in individual cases (not used for bills).', 'codebook-v2-topic'),
    ('judicial-criminal-justice', 'Criminal Justice Approach', 'Judicial & Legal', 'How the system responds to lawbreaking: sentencing levels, bail and pretrial release, diversion, reentry, expungement, death penalty.', 'Creating a new crime (Public Safety ''Other''); jail building (jail-capacity).', 'codebook-v2-topic'),
    ('judicial-transparency', 'Legal Transparency', 'Judicial & Legal', 'Public access to court proceedings and records: cameras in court, sealing and openness of court records.', 'Public records of other agencies (Governance ''Other'').', 'codebook-v2-topic'),
    ('cannabis-policy', 'Cannabis Policy', 'Public Safety and Law Enforcement', 'Legalizing, decriminalizing, regulating or taxing cannabis, medical marijuana, hemp-derived THC.', 'Other drugs (Public Safety ''Other'').', 'codebook-v2-topic'),
    ('city-sanitation', 'City Sanitation', 'Public Safety and Law Enforcement', 'Street cleaning, litter, trash collection services, public restrooms, graffiti.', 'Recycling and waste law at state level (Environment ''Other'').', 'codebook-v2-topic'),
    ('gun-policy', 'Gun Policy', 'Public Safety and Law Enforcement', 'Regulating firearms: permits and carry, background checks, red-flag laws, assault weapons, where guns may be carried.', 'Hunting seasons (Environment ''Other'').', 'codebook-v2-topic'),
    ('judicial-police-accountability', 'Police Accountability', 'Public Safety and Law Enforcement', 'Oversight and discipline of police and other officials accused of misconduct: body cameras, civilian review boards, qualified immunity, use-of-force rules.', 'Police budgets and staffing (public-safety-approach).', 'codebook-v2-topic'),
    ('public-safety-approach', 'Public Safety Approach', 'Public Safety and Law Enforcement', 'How public safety is funded and run: police and fire budgets and staffing, alternative responders, crime-prevention programs.', 'Individual crimes and penalties (Public Safety ''Other''); misconduct oversight (judicial-police-accountability).', 'codebook-v2-topic'),
    ('education-school-police', 'Police in Schools', 'Education and Schools', 'School resource officers, armed staff and police presence in schools.', 'General school safety drills (Education ''Other'').', 'codebook-v2-topic'),
    ('jail-capacity', 'Jail Capacity', 'Judicial & Legal', 'Jail and prison capacity, new jails or prisons, overcrowding, alternatives to incarceration as a capacity measure.', 'Sentencing policy (judicial-criminal-justice).', 'codebook-v2-topic'),
    ('ai-regulation', 'AI Oversight', 'Technology, Data, and Innovation', 'Rules for developing or using artificial intelligence: disclosure, safety testing, automated decisions, government use of AI.', 'AI in classrooms (education-ai); election deepfakes (misinformation).', 'codebook-v2-topic'),
    ('education-ai', 'AI in Schools', 'Education and Schools', 'Use of AI in classrooms, schoolwork and school operations.', 'General AI rules (ai-regulation).', 'codebook-v2-topic'),
    ('disability-rights', 'Disability rights', 'Civil Rights and Social Policy', 'Rights of and accommodations for people with disabilities: ADA compliance and transition plans, accessibility rules, independent-living centers, disability discrimination.', 'Disability benefits and care services (disability-and-elder-services).', 'new-2026-11-30'),
    ('legal-immigration', 'Legal immigration and citizenship', 'Civil Rights and Social Policy', 'Visas, green cards, work permits for foreign workers, refugee admission, naturalization and citizenship rules.', 'Border entry and asylum processing (border-security); removal of people already here (deportation); local police and ICE (local-immigration).', 'new-2026-11-30'),
    ('tribal-affairs', 'Tribal nations and Native American affairs', 'Civil Rights and Social Policy', 'Tribal sovereignty, tribal lands and claims, services and programs for Native Americans and Alaska Natives.', NULL, 'new-2026-11-30'),
    ('immigrant-benefits', 'Immigrants'' access to public benefits and services', 'Civil Rights and Social Policy', 'Whether and which immigrants may receive public benefits and services: eligibility rules by immigration status for health coverage, food aid, cash aid, housing, in-state tuition, driver''s licences.', 'The benefit programs themselves (healthcare, food-assistance, welfare-and-cash-assistance); visas and citizenship (legal-immigration).', 'ruling-2026-11-30'),
    ('speech-and-assembly', 'Free speech, press and assembly', 'Civil Rights and Social Policy', 'Rules on speech, protest, assembly and the press, including campus speech and reporters'' privilege.', 'Religious exemptions (religious-freedom); online content moderation (misinformation).', 'new-2026-11-30'),
    ('unions-and-collective-bargaining', 'Unions and collective bargaining', 'Economic Policy and Labor', 'Union organizing, recognition, collective bargaining agreements, right-to-work, public-sector bargaining.', NULL, 'new-2026-11-30'),
    ('workplace-standards', 'Workplace rules and benefits', 'Economic Policy and Labor', 'Rules on work other than the minimum wage: overtime, paid and family leave, worker safety, child labor, hiring rules, employer-provided benefits.', 'Minimum and living wage levels (minimum-wage); government employees'' pay (government-workforce).', 'new-2026-11-30'),
    ('job-training', 'Job training and unemployment', 'Economic Policy and Labor', 'Workforce training programs, apprenticeships, unemployment insurance, programs to get people into jobs.', 'Career and technical education in schools (career-technical-education).', 'new-2026-11-30'),
    ('banking-and-finance', 'Banking, credit and financial markets', 'Economic Policy and Labor', 'Banks, credit unions, lending, securities, financial regulators, payday lending, debt collection, bankruptcy.', 'Consumer product rules (consumer-protection); insurance (insurance).', 'new-2026-11-30'),
    ('consumer-protection', 'Consumer protection', 'Economic Policy and Labor', 'Protecting buyers: deceptive practices, product safety, warranties, pricing rules, consumer complaints.', 'Consumer data privacy (data-privacy); lending (banking-and-finance).', 'new-2026-11-30'),
    ('insurance', 'Insurance regulation', 'Economic Policy and Labor', 'Regulation of insurers and insurance products other than health insurance: home, auto, life, property, crop and flood insurance.', 'Health insurance (healthcare).', 'new-2026-11-30'),
    ('small-business', 'Small business and commerce', 'Economic Policy and Labor', 'Support for and rules on small and local businesses, business formation, corporate law, retail and commerce generally.', 'Incentives to attract a specific business (economic-development); licensing (business-licensing).', 'new-2026-11-30'),
    ('business-licensing', 'Business and professional licensing', 'Economic Policy and Labor', 'Licensing, permits and background checks for occupations and businesses: contractors, towing, cosmetology, licensing boards.', 'Health professions licensing (health-workforce); teacher licensing (teacher-workforce).', 'new-2026-11-30'),
    ('agriculture', 'Agriculture and farming', 'Economic Policy and Labor', 'Farm programs, crop and livestock rules, farm subsidies and credit, agricultural markets and research.', 'Farm pollution and conservation (pollution-and-toxics or water); food assistance (food-assistance).', 'new-2026-11-30'),
    ('utility-regulation', 'Utility rates and service', 'Economic Policy and Labor', 'Regulation of utilities as businesses: electric, gas and water rates, utility customer assistance, shutoffs, public utility commissions.', 'Generating electricity and the grid (electricity-and-grid); city water and sewer systems (water).', 'new-2026-11-30'),
    ('short-term-rentals', 'Short-term rentals', 'Economic Policy and Labor', 'Rules on short-term and vacation rentals: permits and registration, caps and bans, taxes and fees on them, platform duties.', 'Long-term tenancy and rent rules (rent-regulation); what may be built (residential-zoning).', 'ruling-2026-11-30'),
    ('gambling', 'Gambling and lotteries', 'Economic Policy and Labor', 'Casinos, sports betting, lotteries, gaming taxes and regulation.', NULL, 'new-2026-11-30'),
    ('higher-education', 'Colleges and universities', 'Education and Schools', 'Public colleges and universities, student aid and loans, tuition, campus rules.', 'Speech on campus (speech-and-assembly).', 'new-2026-11-30'),
    ('teacher-workforce', 'Teachers and school staff', 'Education and Schools', 'Teacher training, licensure, recruitment and evaluation; school staff roles.', 'Teacher pay levels (education-school-budget).', 'new-2026-11-30'),
    ('academic-standards-and-testing', 'Academic standards and testing', 'Education and Schools', 'Learning standards, required subjects in general, standardized tests, graduation requirements, school accountability ratings.', 'Contested content such as race, gender or sex education (education-curriculum).', 'new-2026-11-30'),
    ('special-education', 'Special education', 'Education and Schools', 'Services for students with disabilities, IEPs, special-education funding.', NULL, 'new-2026-11-30'),
    ('early-childhood-education', 'Preschool and early learning', 'Education and Schools', 'Public preschool and pre-K programs run as education, early literacy.', 'Childcare cost and availability (childcare).', 'new-2026-11-30'),
    ('career-technical-education', 'Career and technical education', 'Education and Schools', 'Vocational and technical programs in schools and community colleges.', 'Adult job training programs (job-training).', 'new-2026-11-30'),
    ('school-operations', 'School operations and student services', 'Education and Schools', 'How schools run day to day: attendance rules, school meals, school health services, transportation, calendars, facilities, safety drills.', 'School police (education-school-police); funding levels (education-school-budget).', 'new-2026-11-30'),
    ('water', 'Water, sewers and stormwater', 'Environment and Climate Policy', 'Drinking water, water quality, water supply and rights, wastewater and sewer systems, stormwater, rivers and flood control.', NULL, 'new-2026-11-30'),
    ('parks-and-recreation', 'Parks and recreation', 'Environment and Climate Policy', 'Parks, trails, recreation areas and programs, park bonds.', 'Wilderness and national forests (public-lands).', 'new-2026-11-30'),
    ('public-lands', 'Public lands and forests', 'Environment and Climate Policy', 'Federal and state lands, national forests, wilderness, land transfers, mining and grazing on public land.', 'Oil and gas leasing (fossil-fuels).', 'new-2026-11-30'),
    ('wildlife-and-fisheries', 'Wildlife, hunting and fishing', 'Environment and Climate Policy', 'Wildlife conservation, endangered species, fisheries, hunting and fishing rules.', NULL, 'new-2026-11-30'),
    ('pollution-and-toxics', 'Pollution and toxic substances', 'Environment and Climate Policy', 'Air pollution, hazardous waste, toxic chemicals, mercury, PFAS, pesticide rules, environmental cleanup.', 'Greenhouse-gas limits (climate-change).', 'new-2026-11-30'),
    ('solid-waste-and-recycling', 'Landfills and recycling', 'Environment and Climate Policy', 'Landfills, recycling and waste-diversion rules, tire and waste facility regulation.', 'City trash pickup and street cleaning (city-sanitation).', 'new-2026-11-30'),
    ('electricity-and-grid', 'Electricity and the power grid', 'Environment and Climate Policy', 'Power generation and transmission, the grid, nuclear power, energy supply and prices in general.', 'Renewables and climate goals (climate-change); oil, gas, coal (fossil-fuels); rates charged to customers (utility-regulation).', 'new-2026-11-30'),
    ('animal-welfare', 'Animals and animal welfare', 'Environment and Climate Policy', 'Animal cruelty, pets, animal control, animal welfare standards.', 'Wildlife conservation and hunting (wildlife-and-fisheries); livestock farming (agriculture).', 'new-2026-11-30'),
    ('historic-preservation', 'Historic and cultural sites', 'Environment and Climate Policy', 'Historic sites, landmarks, heritage areas, museums and cultural property.', NULL, 'new-2026-11-30'),
    ('veterans', 'Veterans', 'Foreign Policy and National Security', 'Veterans'' health care, benefits, pensions, housing, education and employment; the VA.', NULL, 'new-2026-11-30'),
    ('military-personnel', 'Military personnel and bases', 'Foreign Policy and National Security', 'Service members'' pay, benefits and families, military bases, the National Guard and reserves, military justice.', 'Overall military budgets (defense-spending).', 'new-2026-11-30'),
    ('diplomacy-and-foreign-aid', 'Diplomacy and foreign aid', 'Foreign Policy and National Security', 'Relations with other countries, embassies, treaties, international organizations, foreign and humanitarian aid, sanctions.', 'Aid to Ukraine (ukraine-support); military aid to Israel (israel-military-aid).', 'new-2026-11-30'),
    ('human-rights-abroad', 'Human rights abroad', 'Foreign Policy and National Security', 'Human-rights conditions in other countries, statements on foreign governments'' treatment of their people, ceasefire and humanitarian appeals.', NULL, 'new-2026-11-30'),
    ('terrorism-and-homeland-security', 'Terrorism and homeland security', 'Foreign Policy and National Security', 'Counterterrorism, homeland security programs, critical infrastructure protection.', 'Border control (border-security).', 'new-2026-11-30'),
    ('arms-control', 'Nuclear weapons and arms control', 'Foreign Policy and National Security', 'Nuclear, chemical and biological weapons, nonproliferation and arms-control agreements.', 'Arms sales to a named ally (israel-military-aid).', 'new-2026-11-30'),
    ('intelligence-and-surveillance', 'Intelligence and government surveillance', 'Foreign Policy and National Security', 'Intelligence agencies, government surveillance programs, classified information.', 'Private companies'' use of data (data-privacy).', 'new-2026-11-30'),
    ('government-workforce', 'Government employees', 'Governance, Democracy, and Institutional Reform', 'Pay, pensions, benefits, hiring and personnel rules for public employees, including salary ordinances.', 'Teachers (teacher-workforce); police and fire staffing (public-safety-approach).', 'new-2026-11-30'),
    ('ethics-and-transparency', 'Government ethics and open records', 'Governance, Democracy, and Institutional Reform', 'Ethics rules, conflicts of interest, lobbying, open-records and open-meetings law.', 'Campaign money (campaign-finance).', 'new-2026-11-30'),
    ('election-administration', 'Running elections', 'Governance, Democracy, and Institutional Reform', 'Election dates, polling places, election workers, ballots and counting procedures, election security.', 'Who may vote (voting-rights); voting method such as ranked choice (ranked-choice-voting).', 'new-2026-11-30'),
    ('direct-democracy', 'Ballot initiatives and referendums', 'Governance, Democracy, and Institutional Reform', 'Rules for citizen initiatives, referendums, recalls and ballot measures.', NULL, 'new-2026-11-30'),
    ('legislative-operations', 'Legislative operations', 'Governance, Democracy, and Institutional Reform', 'How a legislature or council runs itself: rules, members'' pay, sessions, staff, legislative oversight powers.', NULL, 'new-2026-11-30'),
    ('government-structure', 'Government structure and powers', 'Governance, Democracy, and Institutional Reform', 'Creating, merging or reorganizing agencies and offices; powers of state and local governments; interlocal agreements; postal and public services administration.', NULL, 'new-2026-11-30'),
    ('public-debt-and-budget-rules', 'Public debt and budget rules', 'Governance, Democracy, and Institutional Reform', 'Government borrowing, bonds and debt limits in general, balanced-budget rules, the budget process itself.', 'Tax rates and whole budgets (taxes); a bond for a named purpose (that purpose).', 'new-2026-11-30'),
    ('mental-health-and-addiction', 'Mental health and addiction', 'Healthcare and Social Safety Nets', 'Mental and behavioral health services, substance-use treatment, overdose prevention, opioid settlement spending.', NULL, 'new-2026-11-30'),
    ('public-health', 'Public health', 'Healthcare and Social Safety Nets', 'Disease prevention and control, vaccination, tobacco and vaping rules, health departments and labs, health monitoring.', NULL, 'new-2026-11-30'),
    ('prescription-drugs', 'Prescription drugs and medical products', 'Healthcare and Social Safety Nets', 'Drug prices, drug approval and safety, medical devices, pharmacies.', NULL, 'new-2026-11-30'),
    ('health-workforce', 'Health professionals and facilities', 'Healthcare and Social Safety Nets', 'Licensing and scope of practice for health professions, hospitals and clinics, medical education.', 'Insurance coverage (healthcare).', 'new-2026-11-30'),
    ('food-assistance', 'Food assistance', 'Healthcare and Social Safety Nets', 'SNAP, WIC, food banks and other food aid.', 'School meals (school-operations).', 'new-2026-11-30'),
    ('welfare-and-cash-assistance', 'Welfare and anti-poverty programs', 'Healthcare and Social Safety Nets', 'Cash assistance, TANF, anti-poverty programs, energy assistance, community action agencies.', NULL, 'new-2026-11-30'),
    ('child-welfare', 'Child welfare and foster care', 'Healthcare and Social Safety Nets', 'Child protective services, foster care, adoption, family services.', NULL, 'new-2026-11-30'),
    ('disability-and-elder-services', 'Disability and elder care services', 'Healthcare and Social Safety Nets', 'Long-term care, home care, nursing homes, services for older adults and people with disabilities, elder abuse prevention.', 'Disability rights and accessibility (disability-rights).', 'new-2026-11-30'),
    ('reproductive-health', 'Maternal and reproductive health', 'Healthcare and Social Safety Nets', 'Maternal health care, contraception and family planning, fertility services other than IVF limits.', 'Abortion and IVF limits (abortion).', 'new-2026-11-30'),
    ('civil-law-and-liability', 'Lawsuits and civil liability', 'Judicial & Legal', 'Who can sue whom and for what: tort law, liability shields, damages, arbitration.', NULL, 'new-2026-11-30'),
    ('courts-and-procedure', 'Courts and legal procedure', 'Judicial & Legal', 'Court organization, judgeships, jurisdiction, rules of evidence and procedure, grand juries, statutes of limitation, service of process.', 'Fees and legal aid (judicial-access-to-justice); court openness (judicial-transparency).', 'new-2026-11-30'),
    ('family-law', 'Family law', 'Judicial & Legal', 'Marriage and divorce rules, custody, child support, guardianship.', 'Same-sex marriage recognition (same-sex-marriage).', 'new-2026-11-30'),
    ('crime-victims', 'Crime victims', 'Judicial & Legal', 'Victims'' rights, victim compensation and services.', NULL, 'new-2026-11-30'),
    ('juvenile-justice', 'Juvenile justice', 'Judicial & Legal', 'How the justice system treats minors: juvenile courts, youth records, youth detention.', NULL, 'new-2026-11-30'),
    ('emergency-management', 'Emergencies and disasters', 'Public Safety and Law Enforcement', 'Disaster preparedness, emergency management agencies, hazard mitigation plans, emergency alerts, disaster relief.', NULL, 'new-2026-11-30'),
    ('fire-and-ems', 'Firefighters and emergency medical services', 'Public Safety and Law Enforcement', 'Fire departments, fire prevention, EMS and ambulance services, 911 systems, first-responder benefits.', 'Police (public-safety-approach).', 'new-2026-11-30'),
    ('traffic-and-vehicles', 'Traffic safety and vehicles', 'Public Safety and Law Enforcement', 'Traffic laws, road safety goals, speed limits, driver''s licences, vehicle registration and equipment.', 'Road and transit funding (transportation-priorities).', 'new-2026-11-30'),
    ('domestic-and-sexual-violence', 'Domestic violence and sexual assault', 'Public Safety and Law Enforcement', 'Domestic violence, protection orders, sexual assault, stalking and harassment.', NULL, 'new-2026-11-30'),
    ('crimes-against-children', 'Crimes against children', 'Public Safety and Law Enforcement', 'Child abuse, child sexual exploitation, online enticement of minors.', 'Foster care and child protective services (child-welfare).', 'new-2026-11-30'),
    ('drug-enforcement', 'Drug crimes and enforcement', 'Public Safety and Law Enforcement', 'Drug trafficking, controlled-substance scheduling and penalties, drug enforcement agencies.', 'Cannabis (cannabis-policy); treatment (mental-health-and-addiction).', 'new-2026-11-30'),
    ('fraud-and-financial-crime', 'Fraud and financial crime', 'Public Safety and Law Enforcement', 'Fraud, scams, money laundering, identity fraud as crimes.', 'Cybersecurity of systems (cybersecurity).', 'new-2026-11-30'),
    ('alcohol-regulation', 'Alcohol', 'Public Safety and Law Enforcement', 'Alcohol sales, licences, drinking age, drunk driving.', NULL, 'new-2026-11-30'),
    ('code-enforcement', 'Building codes and nuisance rules', 'Public Safety and Law Enforcement', 'Building and fire codes, property maintenance, nuisance, noise and false-alarm ordinances.', 'Zoning of what may be built (residential-zoning).', 'new-2026-11-30'),
    ('data-privacy', 'Data privacy', 'Technology, Data, and Innovation', 'Who may collect, use and share personal data: consumer data privacy, genetic data, location tracking, children''s data.', 'Government surveillance (intelligence-and-surveillance).', 'new-2026-11-30'),
    ('cybersecurity', 'Cybersecurity', 'Technology, Data, and Innovation', 'Security of computer systems and networks, data breaches, identity theft prevention.', NULL, 'new-2026-11-30'),
    ('broadband-and-telecom', 'Broadband and telecommunications', 'Technology, Data, and Innovation', 'Internet access and broadband buildout, phone service, broadcasting, the FCC.', NULL, 'new-2026-11-30'),
    ('science-and-research', 'Science, research and space', 'Technology, Data, and Innovation', 'Public research funding and agencies, technology transfer, space programs.', 'Medical research (public-health or prescription-drugs).', 'new-2026-11-30')
  ) AS v(key, label, category, include, not_this, origin)
ON CONFLICT (key) DO NOTHING;

-- Seed: each carried subject is pointed at by the Compass topic of the same key; voting-rights also points at
-- election-administration (evaluation test 3: 96 -> 98 of 100 cited bills found).
INSERT INTO essentials.compass_topic_subjects (topic_id, subject_key, note, created_by)
SELECT t.id, s.key, 'carried: the subject keeps the topic''s key (design §9b)', '{{SLOT_A}}'
  FROM inform.compass_topics t
  JOIN essentials.record_subjects s ON s.key = t.topic_key AND s.origin = 'codebook-v2-topic'
ON CONFLICT DO NOTHING;
INSERT INTO essentials.compass_topic_subjects (topic_id, subject_key, note, created_by)
SELECT t.id, 'election-administration', 'evaluation 2026-11-30, test 3', '{{SLOT_A}}'
  FROM inform.compass_topics t WHERE t.topic_key = 'voting-rights'
ON CONFLICT DO NOTHING;

-- Post-verify.
DO $$
DECLARE n int; t text; ok boolean;
BEGIN
  -- Control: the privilege check below must be able to fail. A table made here without the access block is readable
  -- by anon through the schema's default privileges; if the check cannot see that, it is blind.
  -- The control table is made inside a sub-block that always ends in an exception, so it is rolled back with no DROP
  -- (scripts/apply-migration-file.mjs refuses a file that drops a real table).
  ok := false;
  BEGIN
    CREATE TABLE essentials.record_subjects_access_control (x int);
    IF NOT has_table_privilege('anon', 'essentials.record_subjects_access_control', 'SELECT') THEN
      RAISE EXCEPTION 'control: anon cannot read a table made without the access block, so the check below proves nothing here';
    END IF;
    RAISE EXCEPTION 'control_rollback';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'control_rollback' THEN RAISE; END IF;
    ok := true;
  END;
  IF NOT ok THEN RAISE EXCEPTION 'control did not run'; END IF;
  IF to_regclass('essentials.record_subjects_access_control') IS NOT NULL THEN
    RAISE EXCEPTION 'control: the control table outlived its sub-block';
  END IF;

  FOREACH t IN ARRAY ARRAY['record_subjects', 'compass_topic_subjects', 'bill_subject_tags', 'bill_question_links'] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('essentials.' || t)::regclass) THEN
      RAISE EXCEPTION '%: RLS is off', t;
    END IF;
    IF has_table_privilege('anon', 'essentials.' || t, 'SELECT')
       OR has_table_privilege('authenticated', 'essentials.' || t, 'SELECT')
       OR has_table_privilege('anon', 'essentials.' || t, 'INSERT')
       OR has_table_privilege('authenticated', 'essentials.' || t, 'INSERT') THEN
      RAISE EXCEPTION '%: anon/authenticated can read or write', t;
    END IF;
    IF NOT has_table_privilege('ev_api', 'essentials.' || t, 'SELECT') THEN
      RAISE EXCEPTION '%: ev_api cannot read', t;
    END IF;
  END LOOP;

  SELECT count(*) INTO n FROM essentials.record_subjects;
  IF n <> 130 THEN RAISE EXCEPTION 'expected 130 subjects, found %', n; END IF;
  SELECT count(*) INTO n FROM essentials.record_subjects WHERE origin = 'codebook-v2-topic';
  IF n <> 56 THEN RAISE EXCEPTION 'expected 56 carried subjects, found %', n; END IF;
  -- Every carried subject names a live Compass topic, and is pointed at by it.
  SELECT count(*) INTO n FROM essentials.record_subjects s
   WHERE s.origin = 'codebook-v2-topic'
     AND NOT EXISTS (SELECT 1 FROM essentials.compass_topic_subjects m
                       JOIN inform.compass_topics t ON t.id = m.topic_id
                      WHERE m.subject_key = s.key AND t.topic_key = s.key);
  IF n <> 0 THEN RAISE EXCEPTION '% carried subjects have no Compass topic of the same key pointing at them', n; END IF;
  SELECT count(*) INTO n FROM essentials.compass_topic_subjects;
  IF n <> 57 THEN RAISE EXCEPTION 'expected 57 topic-to-subject rows, found %', n; END IF;

  -- Control: the trigger refuses a removal and a re-key (each in a sub-block whose effect is rolled back).
  ok := false;
  BEGIN
    DELETE FROM essentials.record_subjects WHERE key = 'taxes';
  EXCEPTION WHEN raise_exception THEN ok := true;
  END;
  IF NOT ok THEN RAISE EXCEPTION 'control: record_subjects allowed a DELETE'; END IF;
  ok := false;
  BEGIN
    UPDATE essentials.record_subjects SET key = 'taxes-renamed' WHERE key = 'taxes';
  EXCEPTION WHEN raise_exception THEN ok := true;
  END;
  IF NOT ok THEN RAISE EXCEPTION 'control: record_subjects allowed a key change'; END IF;
END $$;

COMMIT;
