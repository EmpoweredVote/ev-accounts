-- CA_0809 — Tennessee: office contact details for 22 legislators who took office in November 2026.
--
-- SOURCES, READ 2026-12-28 BY curl: the 115th General Assembly directory and each member's page,
--   wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=<H|S><n>&ga=115, matched on chamber, district and surname:
--   email, Nashville office address, phone, page. A phone is written only where the directory and the member's page agree.
-- LEFT EMPTY: Jimmy Matlock's phone. His page gives (615) 741-4818 and the directory gives (615) 741-6806.
-- OUTGOING MEMBERS: none of the predecessors has a stored contact, address, email or page, so nothing is removed.
-- @profile-decision: no-newcomer — fills in contact details for people already seated
-- ROLLBACK: delete the contacts whose source ends '(CA_0809)' and the addresses of the same people.

BEGIN;

CREATE TEMP TABLE _c (pid uuid, nm text, src text, phone text, email text, web text) ON COMMIT DROP;
INSERT INTO _c VALUES
  ('01378fe3-94f4-58bd-aef7-a364be0c631e', 'Brett Giannini', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H81&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-3774', 'rep.brett.giannini@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H81&ga=115'),
  ('1bc4b66d-b6f7-534e-bfce-59a7b2f2a841', 'Mark Proctor', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H59&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-2035', 'rep.mark.proctor@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H59&ga=115'),
  ('1e0892c1-2fea-5dee-b183-9b47f3150f52', 'Jesse Huseth', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H97&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-8201', 'rep.jesse.huseth@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H97&ga=115'),
  ('21c4ed79-34a9-5809-b780-149ddabfeb1f', 'Connie Casha', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H49&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-6829', 'rep.connie.casha@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H49&ga=115'),
  ('24df4659-4772-541f-9b5d-4fd45b54956b', 'Perry Keenan', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H78&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-7477', 'rep.perry.keenan@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H78&ga=115'),
  ('2a529101-10ae-5480-86ef-f9c5b270532b', 'Andrea Bond Johnson', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H80&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-4538', 'rep.andrea.bond.johnson@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H80&ga=115'),
  ('2b8153b0-da36-5d93-9e87-6c2d03d0a031', 'Kenny Cody', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H11&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-6871', 'rep.kenny.cody@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H11&ga=115'),
  ('2ea2e0a0-e627-5bcf-a758-6624f244617c', 'Jordan Henderson', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H8&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-5481', 'rep.jordan.henderson@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H8&ga=115'),
  ('3a09d919-1320-503e-80a7-8af8ec877397', 'Matthew Szalaj', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H84&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-2189', 'rep.matthew.szalaj@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H84&ga=115'),
  ('42fbdf79-5a47-570f-9cc5-c9d2f9120c92', 'Noah Smith', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H36&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-3335', 'rep.noah.smith@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H36&ga=115'),
  ('6266c985-1534-5fd4-862a-98befe5df397', 'Bryan Goldberg', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H18&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-2287', 'rep.bryan.goldberg@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H18&ga=115'),
  ('75044d5d-8957-5117-9313-d12dd18abc69', 'Andy Swafford', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H31&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-1450', 'rep.andy.swafford@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H31&ga=115'),
  ('95bc8707-b07f-57bb-8496-7d2037ecd805', 'Gary Stidham', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H2&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-2886', 'rep.gary.stidham@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H2&ga=115'),
  ('9ef9df8f-1270-5ee8-b7a2-c8776382c84e', 'Jimmy Matlock', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=S5&ga=115, read 2026-12-28 (CA_0809)', NULL, 'sen.jimmy.matlock@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=S5&ga=115'),
  ('cf2ead1c-22d1-5255-ad3e-9d5dbd332b66', 'Jack Stockton', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H32&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-7658', 'rep.jack.stockton@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H32&ga=115'),
  ('d794272f-47b4-55b6-a303-5164d259b29e', 'Brett Windrow', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H13&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-3830', 'rep.brett.windrow@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H13&ga=115'),
  ('df0a475b-58d8-5aff-b0be-9c300f4b4756', 'Telisa Franklin', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H96&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-1920', 'rep.telisa.franklin@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H96&ga=115'),
  ('e2f34db9-3c0c-5582-86e4-13b3f86095e0', 'Brian Stewart', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H45&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-3893', 'rep.brian.stewart@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H45&ga=115'),
  ('e5457dd7-f236-57df-9ae2-9f57e4324298', 'Allie Phillips', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H75&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-6804', 'rep.allie.phillips@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H75&ga=115'),
  ('e6dd6eae-3c26-589d-a546-983c72048dc7', 'Jessica Means', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H1&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-7623', 'rep.jessica.means@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H1&ga=115'),
  ('e9563d61-c677-5514-aee9-fddbe7af7e73', 'Owen Farnsworth', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H34&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-2804', 'rep.owen.farnsworth@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H34&ga=115'),
  ('f7aab724-ea20-5eaf-9f4a-6b34aac116b5', 'John Bradley', 'wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H93&ga=115, read 2026-12-28 (CA_0809)', '(615) 741-5625', 'rep.john.bradley@capitol.tn.gov', 'https://wapp.capitol.tn.gov/apps/LegislatorInfo/Member?district=H93&ga=115');
CREATE TEMP TABLE _a (pid uuid, a1 text, a2 text, st text, zip text, phone text) ON COMMIT DROP;
INSERT INTO _a VALUES
  ('01378fe3-94f4-58bd-aef7-a364be0c631e', '425 Rep. John Lewis Way N.', 'Suite 680 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-3774'),
  ('1bc4b66d-b6f7-534e-bfce-59a7b2f2a841', '425 Rep. John Lewis Way N.', 'Suite 412 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-2035'),
  ('1e0892c1-2fea-5dee-b183-9b47f3150f52', '425 Rep. John Lewis Way N.', 'Suite 590 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-8201'),
  ('21c4ed79-34a9-5809-b780-149ddabfeb1f', '425 Rep. John Lewis Way N.', 'Suite 532 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-6829'),
  ('24df4659-4772-541f-9b5d-4fd45b54956b', '425 Rep. John Lewis Way N.', 'Suite 632 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-7477'),
  ('2a529101-10ae-5480-86ef-f9c5b270532b', '425 Rep. John Lewis Way N.', 'Suite 570 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-4538'),
  ('2b8153b0-da36-5d93-9e87-6c2d03d0a031', '425 Rep. John Lewis Way N.', 'Suite 518 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-6871'),
  ('2ea2e0a0-e627-5bcf-a758-6624f244617c', '425 Rep. John Lewis Way N.', 'Suite 530 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-5481'),
  ('3a09d919-1320-503e-80a7-8af8ec877397', '425 Rep. John Lewis Way N.', 'Suite 416 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-2189'),
  ('42fbdf79-5a47-570f-9cc5-c9d2f9120c92', '425 Rep. John Lewis Way N.', 'Suite 428 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-3335'),
  ('6266c985-1534-5fd4-862a-98befe5df397', '425 Rep. John Lewis Way N.', 'Suite 562 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-2287'),
  ('75044d5d-8957-5117-9313-d12dd18abc69', '425 Rep. John Lewis Way N.', 'Suite 534 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-1450'),
  ('95bc8707-b07f-57bb-8496-7d2037ecd805', '425 Rep. John Lewis Way N.', 'Suite 519 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-2886'),
  ('9ef9df8f-1270-5ee8-b7a2-c8776382c84e', '425 Rep. John Lewis Way N.', 'Cordell Hull Bldg.', 'TN', '37243', ''),
  ('cf2ead1c-22d1-5255-ad3e-9d5dbd332b66', '425 Rep. John Lewis Way N.', 'Suite 430 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-7658'),
  ('d794272f-47b4-55b6-a303-5164d259b29e', '425 Rep. John Lewis Way N.', 'Suite 432 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-3830'),
  ('df0a475b-58d8-5aff-b0be-9c300f4b4756', '425 Rep. John Lewis Way N.', 'Suite 420 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-1920'),
  ('e2f34db9-3c0c-5582-86e4-13b3f86095e0', '425 Rep. John Lewis Way N.', 'Suite 608 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-3893'),
  ('e5457dd7-f236-57df-9ae2-9f57e4324298', '425 Rep. John Lewis Way N.', 'Suite 660 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-6804'),
  ('e6dd6eae-3c26-589d-a546-983c72048dc7', '425 Rep. John Lewis Way N.', 'Suite 540 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-7623'),
  ('e9563d61-c677-5514-aee9-fddbe7af7e73', '425 Rep. John Lewis Way N.', 'Suite 544 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-2804'),
  ('f7aab724-ea20-5eaf-9f4a-6b34aac116b5', '425 Rep. John Lewis Way N.', 'Suite 404 Cordell Hull Bldg.', 'TN', '37243', '(615) 741-5625');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id = c.pid AND p.full_name = c.nm
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'tn'
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 22 THEN RAISE EXCEPTION 'CA_0809 P1: % of 22 people are seated in TN under this name with no contact or address yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _c;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, '', st, zip, phone, '' FROM _a;


DO $$
DECLARE n int; ph int; em int; wb int;
BEGIN
  SELECT count(*), count(phone), count(email), count(website_url) INTO n, ph, em, wb FROM essentials.politician_contacts WHERE source LIKE '%(CA_0809)';
  IF (n, ph, em, wb) IS DISTINCT FROM (22, 21, 22, 22) THEN RAISE EXCEPTION 'CA_0809 V1: % contacts, % phones, % emails, % pages; expected 22, 21, 22, 22', n, ph, em, wb; END IF;
  SELECT count(*) INTO n FROM essentials.addresses WHERE politician_id IN (SELECT pid FROM _c);
  IF n <> 22 THEN RAISE EXCEPTION 'CA_0809 V2: % addresses, expected 22', n; END IF;
  RAISE NOTICE 'CA_0809: 22 contacts and 22 addresses added';
END $$;

COMMIT;
