-- CA_0606_ca_former_legislators_ids.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-08 UTC.
-- APPLIED to prod 2026-12-08 ~08:00 UTC under Chris's overnight blanket yes (gate passed: 24 rows; read back 24 manual).
-- Fill then applied: openstates-import.ts CA --only-people (these 24 + Ben Allen, already held, for the new "Allen"
-- label route), sessions 20172018, 20192020, 20212022 and the three specials, routes 67/ca-routes-task67.json
-- (= 61/ca-routes-task61.json + 20,473 votes and 986 sponsorships of the name_overrides.json entries "Fong", "Allen",
-- "Kamlager-Dove"). New member votes 102,414 / 72,294 / 67,599 / 32 / 36 / 20 = 242,395; new cosponsorships 14,506;
-- primary sponsor set on 2,304 bills. Every session read back equal to the full plan; per person and session (82 pairs)
-- equal to the plan. OLD VALUES: the 2,304 bills' sponsor_id was NULL before (snapshot of all 16,219 bills compared
-- before/after; no other bill changed); list in .planning/research/bill-history/67/task67-sponsor-rollback.jsonl.
--
-- =============================================================================
-- CA_0606: trusted Open States ids for 24 former California legislators who now hold another office we track
-- (a record follows the official, ADR 0010 § 5 as amended by CA_0495)
-- =============================================================================
-- WHY: bill-history task 67 (.planning/todos/2026-12-08-bill-history-67-ca-people-leads.md). The CA load (PR #1972)
-- skipped these people's 2017-2024 votes and sponsorships as "not held": none had an Open States row in the id map.
-- Same pattern as CA_0579 (SD), CA_0581 (CO), CA_0582 (HI), CA_0584 (MN).
--
-- PROOF (fetched 2026-12-08 UTC with curl, one page with Playwright where curl was refused; pages saved in
-- .planning/research/bill-history/67/pages/). A name match alone is never a link (ADR 0009). For each person, (a) the
-- Legislature's own member table (PUBINFO LEGISLATOR_TBL) gives the same chamber and district as the Open States
-- record's memberships, and (b) an official page of the person's CURRENT office states the legislative service. Each
-- row's `source` names both. Family members and namesakes that share a surname are other PUBINFO rows with other first
-- names and are other Open States people: Mia Bonta (AD18 from 2021), Akilah Weber Pierson (AD79 from 2021), Mike Fong
-- (AD49 from 2020), Robert Rivas (AD30/AD29), Beth Gaines (Assembly), Stephanie Nguyen (AD10), Timothy Grayson (AD14).
-- Two rows rest on our own seat history instead of a biography: Aisha Wahab and James Gallagher hold State Senate 10 /
-- Assembly 3 terms in essentials.office_terms (they were the seated members in our database), and the House Clerk's
-- vacancy page names each as the member who succeeded to CA-14 / CA-1. Their house.gov pages carry no biography yet.
-- WEAKER: Tony Thurmond. cde.ca.gov refuses scripts (Radware captcha); the link is the Secretary of State's certified
-- candidate list for the 2018 primary ("TONY K. THURMOND ... Educator/State Legislator") plus PUBINFO, where he is the
-- only Thurmond in any session 2015-2026.
--
-- REFUSED (no row here): Jimmy Gomez — the House Clerk lists CA-34 vacant, "Resigned December 03, 2026", so he holds no
-- office now (our database still seats him: a separate fix). Jim Cooper (Sacramento County Sheriff) — no official page
-- read by script states his Assembly service (sacsheriff.com has no biography; others refused). Every other not-held
-- member in the task-40 dry runs holds no office we track (by name; .planning/research/bill-history/67/namematch.tsv).
--
-- NOT HERE: LegiScan ids (several already hold one, e.g. Wahab, Gallagher; the 2023-2024 regular session stays
-- LegiScan's). Bare labels "Fong", "Allen", "Kamlager-Dove" are linked by name_overrides.json (task 67), not here.
--
-- WHAT THIS DOES: inserts 24 'openstates' rows (match_method 'manual', source names the pages). Overwrites nothing.
-- Idempotent: a re-run writes 0 rows and the gate passes.
--
-- GATE: before — each uuid is the named person; no id is linked to someone else; each person holds a current office;
-- nobody already holds a different Open States id. After — all 24 rows trusted.

BEGIN;

CREATE TEMP TABLE ca0606_rows (pid uuid, full_name text, id_type text, id_value text, src text) ON COMMIT DROP;
INSERT INTO ca0606_rows VALUES
  ('1b473093-b86b-4b39-990b-19859d163080', 'Adam Gray', 'openstates', 'ocd-person/fd14f876-4b18-4101-8ad4-d45d8586683a', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD21 2015-2022; https://gray.house.gov/about: represents CA-13 (Merced); "spent 10 years representing Merced and Stanislaus Counties in the California State Assembly" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('e30ddde5-a722-477b-837b-056fdc7e2d6b', 'Adrin Nazarian', 'openstates', 'ocd-person/19c64d24-6578-4a4c-bf71-3f3ea51ce505', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD46 2015-2022; https://cd2.lacity.gov/about/Adrin-Nazarian: Los Angeles Council District 2; "until 2022, he proudly represented California''s 46th Assembly District" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('bec15428-f2c6-45a2-9bf0-ae91e6fabe70', 'Aisha Wahab', 'openstates', 'ocd-person/295965df-6c71-4e11-806f-2b7d5be5d45c', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Senate SD10 2023-2026; https://clerk.house.gov/Members/ViewVacancies: CA-14, "Rep. Aisha Wahab Oath of Office on September 02, 2026"; our own seat history (essentials.office_terms) holds her in State Senate District 10 2022-12-05 to 2026-09-01, the same dates as the Open States membership (read 2026-12-08) = the Open States record (CA_0606)'),
  ('59b9f70a-b67d-4ff9-a99a-829442300178', 'Dave Min', 'openstates', 'ocd-person/393d31b9-3336-4e2a-b397-fe12898052c2', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Senate SD37 2021-2024; https://min.house.gov/about: CA-47; "previously served as a California State Senator from 2020-2024" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('86c12b33-cb76-41da-bdf0-6b58a0cbbed6', 'David Chiu', 'openstates', 'ocd-person/322fc0ac-b105-4e36-8fab-cf74b0a4e87e', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD17 2015-2022; https://www.sf.gov/profile-david-chiu: San Francisco City Attorney; "later represented eastern San Francisco in the California State Assembly. Voters elected him in 2014, 2016, 2018, and 2020" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('57bb4752-993a-403b-b7a9-fd5a50f28705', 'Edwin P. Chau', 'openstates', 'ocd-person/7a8deb33-ca1f-4c20-93b5-a16cd9536cc2', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD49 sessions 2015-16 to 2021-22 (Open States: to 2021-12-10); https://www.gov.ca.gov/2021/11/29/governor-newsom-announces-judicial-appointments-11-29-21/: "Edwin P. Chau ... appointed to serve as a Judge in the Los Angeles County Superior Court. Chau has served as a State Assemblymember representing the 49th Assembly District since his election in 2012" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('fc5fda5f-f5bb-49bd-b7b3-b56eeaa6bb50', 'Holly J. Mitchell', 'openstates', 'ocd-person/025cca94-9d25-4bba-8a1b-6a70aa954451', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Senate SD30 2015-2020; https://mitchell.lacounty.gov/supervisor-holly-j-mitchell/: LA County Supervisor; "serving in the State Assembly from 2010 to 2013 and the State Senate from 2013 to 2020" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('0a283c28-344c-40c9-ae48-bb2dcf1c7c4d', 'James Gallagher', 'openstates', 'ocd-person/5d93a1cb-7a01-43ab-a26c-a2abecdee135', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD03 2015-2026; https://clerk.house.gov/Members/ViewVacancies: CA-1, "Rep. James Gallagher Oath of Office on June 10, 2026"; our own seat history (essentials.office_terms) holds him in Assembly District 3 2014-12-01 to 2026-06-09 (resigned) (read 2026-12-08) = the Open States record (CA_0606)'),
  ('347da039-8904-42b7-b4c8-76a8cf8891e9', 'Janet Nguyen', 'openstates', 'ocd-person/c6471995-41db-497c-8953-dd3ea5871870', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Senate SD34 2015-2018, Assembly AD72 2021-2022, Senate SD36 2023-2024; https://bos1.ocgov.com: Orange County First District Supervisor; "served the communities of the First District over the last 20 years as Councilmember, Supervisor, Assemblymember, and Senator" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('18db5d61-6bce-4f55-ad45-bed01f329548', 'Jay Obernolte', 'openstates', 'ocd-person/0c2304ce-468c-421d-9c48-8715aeae4f96', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD33 2015-2020; https://obernolte.house.gov/about: "served as a member of the California State Legislature representing the state''s 33rd Assembly District" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('ea521b54-7b19-459a-9993-4ce70a84d592', 'Jose Medina', 'openstates', 'ocd-person/3b14d4a7-73fa-4c85-b6fd-d84a9dd60a47', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD61 2015-2022; https://rivcodistrict1.org/supervisor-staff (Playwright; curl refused): Riverside County District 1 Supervisor; "elected to the California State Assembly, representing the 61st Assembly District ... five successful terms" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('645a79be-ad06-461f-b2d6-3f811a0c48ee', 'Kevin Kiley', 'openstates', 'ocd-person/35eec890-026c-412f-8bcf-27e24206a608', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD06 2017-2022; https://kiley.house.gov/about: "first elected to the California State Assembly in 2016, where he remained until being elected to Congress in 2022" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('b89b09f0-6a9f-46e5-9193-8a9de99867b0', 'Kevin McCarty', 'openstates', 'ocd-person/723bd312-e1c3-490c-9a8c-65388f834092', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD07 2015-2022, AD06 2023-2024; https://www.cityofsacramento.gov/mayor-council/mayor/biography-of-mayor-mccarty: Mayor of Sacramento; "From 2014 to 2024, McCarty represented Sacramento in the California State Assembly" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('9c880377-7e1f-4994-91b3-82d9cb15bbb4', 'Kevin Mullin', 'openstates', 'ocd-person/a9171d37-d00b-4d46-98ca-a066bce640e5', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD22 2015-2022; https://kevinmullin.house.gov/about/: "represented San Mateo County in the California State Assembly from 2012-2022" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('e099da71-f9d9-445d-96d9-179952bd539c', 'Laura Friedman', 'openstates', 'ocd-person/e4fdea57-14a2-4fa7-a40c-92cf06c07edd', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD43 2017-2022, AD44 2023-2024; https://friedman.house.gov/about/about: "represented the 44th district in the California State Assembly" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('a1fc524b-7c90-43c0-83a7-c76664293913', 'Luz Maria Rivas', 'openstates', 'ocd-person/db75b62c-0713-4075-89cb-1437a9648b00', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD39 2017-2022, AD43 2023-2024 (Luz M. Rivas; Robert Rivas is another member, AD30/AD29); https://rivas.house.gov/about: "served in the California State Assembly for six years ... San Fernando Valley" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('bab3379b-d64e-423b-b62e-4efa04cee750', 'Ricardo Lara', 'openstates', 'ocd-person/a5f23dc3-1bbc-4c37-8e94-b9ab279107d4', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Senate SD33 sessions 2015-16 to 2019-20; https://www.insurance.ca.gov/0500-about-us/01-commissioner/index.cfm: Insurance Commissioner; "As State Senator he authored ..."; SoS certified candidate list, 2018 primary (elections.cdn.sos.ca.gov): RICARDO LARA, Insurance Commissioner, "California Senator" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('8b183a30-3afb-4d9e-aa40-aa2ad2c674aa', 'Rob Bonta', 'openstates', 'ocd-person/1529b892-b3da-4958-bb3a-5bf04d7b5e0c', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD18 sessions 2015-16 to 2021-22 (Rob; Mia Bonta holds AD18 from 2021, another person); https://oag.ca.gov/about: Attorney General; "spent more than eight years serving in the State Assembly" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('4ba62f32-dd20-48ce-8d84-d09bb129ad59', 'Shirley N. Weber', 'openstates', 'ocd-person/c8e67d27-47c2-4565-8e29-79bc78ae9495', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD79 sessions 2015-16 to 2021-22 (Shirley N.; Akilah Weber holds AD79 from 2021, another person); https://www.sos.ca.gov/administration/about: Secretary of State; "served four terms as an Assemblymember representing California''s 79th Assembly District" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('a2c6adc7-7689-49b9-964f-8f2aeb243a83', 'Sydney Kamlager-Dove', 'openstates', 'ocd-person/93b85e3f-af14-4792-ae2e-06bcdaf04aa1', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD54 2018-2021 (printed Kamlager-Dove and Kamlager), Senate SD30 2021-2022; https://kamlager-dove.house.gov/about: "successfully ran for California State Assembly in 2018 and California State Senate in 2021" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('fc97cf9f-3695-4c2d-9219-9a9ff6378db4', 'Ted Gaines', 'openstates', 'ocd-person/46db361f-f166-459b-a026-5692bf634796', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Senate SD01 sessions 2015-16 to 2019-20 (Ted; Beth Gaines sat in the Assembly, another person); https://www.boe.ca.gov/members/board.htm: Board of Equalization First District; "Prior to his election to the Board, Ted served 12 years in the State Legislature"; SoS certified candidate list, 2018 primary: TED GAINES, Board of Equalization 1, "Taxpayer Advocate/Senator" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('a975b943-f3e0-492a-bd26-9f5993a5c094', 'Todd Gloria', 'openstates', 'ocd-person/1465de6a-ec39-4986-b3e4-e30ef7a47c20', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD78 2017-2020; https://www.sandiego.gov/mayor/about: Mayor of San Diego; "elected to the California State Assembly, where he represented the 78th Assembly District" (read 2026-12-08) = the Open States record (CA_0606)'),
  ('f8808ac0-8a9d-4657-8bf7-2ae60d96399c', 'Tony Thurmond', 'openstates', 'ocd-person/9d883430-8c56-438f-bd8a-7c6eb5c34092', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD15 2015-2018 (the only Thurmond in PUBINFO 2015-2026); SoS certified candidate list, 2018 primary (https://elections.cdn.sos.ca.gov/statewide-elections/2018-primary/cert-list-candidates.pdf): TONY K. THURMOND, Superintendent of Public Instruction, "Educator/State Legislator". WEAKER: cde.ca.gov refuses scripts (Radware captcha), so no page of the office itself was read (read 2026-12-08) = the Open States record (CA_0606)'),
  ('e228243c-4d7c-4a61-87c9-2e3f7a9d6afd', 'Vince Fong', 'openstates', 'ocd-person/3dc86015-2733-405e-ba6b-715006f4ab19', 'PUBINFO LEGISLATOR_TBL (downloads.leginfo.legislature.ca.gov, the Legislature''s own member table; copy synced 2026-11-20): Assembly AD34 2017-2022, AD32 2023-2024 (Vince; Mike Fong AD49 from 2020 is another person); https://fong.house.gov/about: "In 2016, Vince was elected to the California State Assembly, where he served until 2024" (read 2026-12-08) = the Open States record (CA_0606)');

DO $$
DECLARE v_bad text;
BEGIN
  SELECT string_agg(r.pid || ' is ' || coalesce(p.full_name, 'missing') || ', not ' || r.full_name, ', ') INTO v_bad
    FROM ca0606_rows r LEFT JOIN essentials.politicians p ON p.id = r.pid
   WHERE p.full_name IS DISTINCT FROM r.full_name;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0606 PRE: wrong person: %', v_bad; END IF;

  SELECT string_agg(r.id_type || ' ' || r.id_value || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0606_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0606 PRE: id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(DISTINCT r.full_name, ', ') INTO v_bad FROM ca0606_rows r
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_current_holder och WHERE och.politician_id = r.pid);
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0606 PRE: no current office: %', v_bad; END IF;

  SELECT string_agg(r.full_name || ' ' || m.id_value, ', ') INTO v_bad
    FROM ca0606_rows r JOIN essentials.legislative_politician_id_map m ON m.politician_id = r.pid AND m.id_type = 'openstates'
   WHERE m.id_value <> r.id_value;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0606 PRE: person already holds another Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, r.id_type, r.id_value, now(), r.src, 'manual'
  FROM ca0606_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = r.id_type AND m.id_value = r.id_value);

DO $$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0606_rows r
    JOIN essentials.legislative_politician_id_map m ON m.id_type = r.id_type AND m.id_value = r.id_value AND m.politician_id = r.pid
   WHERE m.match_method = 'manual';
  IF v_n <> 24 THEN RAISE EXCEPTION 'CA_0606 POST: % of 24 rows trusted', v_n; END IF;
  RAISE NOTICE 'CA_0606 OK: 24 Open States ids trusted for 24 former CA legislators';
END $$;

COMMIT;
