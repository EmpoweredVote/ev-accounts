-- CA_0807 — Pennsylvania: office contact details for 29 legislators whose terms began 2026-12-01.
--
-- SOURCES, READ 2026-12-28 BY curl: www.palegis.us/{house,senate}/members/bio/<n>, matched on chamber, district number and
--   surname: Capitol address, page, and for senators the Capitol phone. The site shows no email, and no district offices yet.
-- LEFT EMPTY: a postal code the page prints wrongly (Christopher Thomas "-3024", Ce-Ce Gerlach "19120-2022").
-- OUTGOING MEMBERS: none of the predecessors has a stored contact, address, email or page, so nothing is removed.
-- @profile-decision: no-newcomer — fills in contact details for people already seated
-- ROLLBACK: delete the contacts whose source ends '(CA_0807)' and the addresses of the same people.

BEGIN;

CREATE TEMP TABLE _c (pid uuid, nm text, src text, phone text, email text, web text) ON COMMIT DROP;
INSERT INTO _c VALUES
  ('07dc74ca-98b1-5170-a251-41574831da8d', 'Dave Nissley', 'www.palegis.us/house/members/bio/2070/rep-nissley, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2070/rep-nissley'),
  ('125429a1-751f-5c56-8fd0-51f70ecca001', 'Sara Agerton', 'www.palegis.us/house/members/bio/2071/rep-agerton, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2071/rep-agerton'),
  ('2f948232-670e-5ffb-beac-372f7b1a9d89', 'Nicky Woods', 'www.palegis.us/house/members/bio/2078/rep-woods, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2078/rep-woods'),
  ('2fe2b8ba-1ea3-5a60-92f6-4c8534c1d77d', 'Hadley B. Haas', 'www.palegis.us/house/members/bio/2089/rep-haas, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2089/rep-haas'),
  ('354e4c10-44c5-5620-bbf4-57a4ded51b26', 'Megan Griffin-Shelley', 'www.palegis.us/house/members/bio/2072/rep-griffin-shelley, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2072/rep-griffin-shelley'),
  ('3951f2ba-ede0-5d9a-9922-c2e0d519ab63', 'Bryan Allen', 'www.palegis.us/house/members/bio/2080/rep-allen, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2080/rep-allen'),
  ('42ee0eb0-d613-5316-a41d-d64624b5fd29', 'Rachel Cuevas', 'www.palegis.us/house/members/bio/2079/rep-cuevas, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2079/rep-cuevas'),
  ('450cbb5f-ee78-50d6-869a-5eff2574b60b', 'Madelyn G. Alvarino', 'www.palegis.us/house/members/bio/2087/rep-alvarino, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2087/rep-alvarino'),
  ('59913e3d-e2fe-53bd-892f-241903245f03', 'Eileen Hartnett Albillar', 'www.palegis.us/senate/members/bio/2092/sen-hartnett-albillar, read 2026-12-28 (CA_0807)', '(717) 787-5072', NULL, 'https://www.palegis.us/senate/members/bio/2092/sen-hartnett-albillar'),
  ('5e7a7084-f1dc-5331-a99c-5c8fa84957c7', 'Jessica McClay', 'www.palegis.us/house/members/bio/2077/rep-mcclay, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2077/rep-mcclay'),
  ('61381908-b935-563c-8d7e-e6b4ed9b8d9f', 'Sierra McNeil', 'www.palegis.us/house/members/bio/2073/rep-s-mcneil, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2073/rep-s-mcneil'),
  ('652e13e3-28c6-59a3-83cb-54ec4abc0d05', 'Christopher Thomas', 'www.palegis.us/senate/members/bio/2094/sen-thomas, read 2026-12-28 (CA_0807)', '(717) 787-3110', NULL, 'https://www.palegis.us/senate/members/bio/2094/sen-thomas'),
  ('7b1ae36d-a6c9-54d3-b404-48d9a2946897', 'Brian Wrightson', 'www.palegis.us/senate/members/bio/2093/sen-wrightson, read 2026-12-28 (CA_0807)', '(717) 787-6123', NULL, 'https://www.palegis.us/senate/members/bio/2093/sen-wrightson'),
  ('7cc6057a-08f0-5dad-a9c2-c81cca9f9e4a', 'Ben Humble', 'www.palegis.us/house/members/bio/2068/rep-humble, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2068/rep-humble'),
  ('8578a035-f27c-5351-a6e3-450a51580ec5', 'Melissa G. Brewer', 'www.palegis.us/house/members/bio/2069/rep-brewer, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2069/rep-brewer'),
  ('86dba51e-957f-56e6-83ff-16e0679f7fc7', 'Margaret Burke', 'www.palegis.us/house/members/bio/2082/rep-burke, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2082/rep-burke'),
  ('9d2c3de9-040f-4c49-b10e-bb7596f4cf37', 'Tom Jones', 'www.palegis.us/senate/members/bio/1957/sen-jones, read 2026-12-28 (CA_0807)', '(717) 787-4420', NULL, 'https://www.palegis.us/senate/members/bio/1957/sen-jones'),
  ('a9e1385c-5281-5305-a04a-e3224ff44b13', 'Brittany M. Bloam', 'www.palegis.us/house/members/bio/2081/rep-bloam, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2081/rep-bloam'),
  ('b100b17f-cc70-5cab-bb53-3181ab56146b', 'Ce-Ce Gerlach', 'www.palegis.us/house/members/bio/2075/rep-gerlach, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2075/rep-gerlach'),
  ('b5314d6f-81bd-5c20-af01-599788f0326c', 'Christopher M. Johnson', 'www.palegis.us/house/members/bio/2088/rep-johnson, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2088/rep-johnson'),
  ('d088838a-ee28-5323-a9dc-0469e2261b53', 'Elizabeth R. Moro', 'www.palegis.us/house/members/bio/2083/rep-moro, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2083/rep-moro'),
  ('d1ab418f-99e0-5cbb-8965-829b33c2e54c', 'Kristin Egan', 'www.palegis.us/house/members/bio/2090/rep-egan, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2090/rep-egan'),
  ('e1b4a190-aefe-54d5-9a22-c1220d65c41c', 'Meriam H. Sabih', 'www.palegis.us/house/members/bio/2091/rep-sabih, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2091/rep-sabih'),
  ('e94e052a-8676-53fd-904c-e8c66e383196', 'Jeff Warren', 'www.palegis.us/house/members/bio/2086/rep-j-warren, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2086/rep-j-warren'),
  ('ed69a568-2e66-536d-8741-22304f347055', 'Tim Hayes', 'www.palegis.us/house/members/bio/2074/rep-hayes, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2074/rep-hayes'),
  ('efb8449e-b260-5e33-8d4c-4c3d55677f2e', 'Judy Trombetta', 'www.palegis.us/house/members/bio/2085/rep-trombetta, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2085/rep-trombetta'),
  ('f4b15198-88d8-5254-b5c9-8c3d6f422c97', 'Scott R. Timko', 'www.palegis.us/house/members/bio/2076/rep-timko, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2076/rep-timko'),
  ('f5cbf6b3-cdb5-5bec-81dd-864a3a1b9366', 'Mark Pinsley', 'www.palegis.us/senate/members/bio/2095/sen-pinsley, read 2026-12-28 (CA_0807)', '(717) 787-1349', NULL, 'https://www.palegis.us/senate/members/bio/2095/sen-pinsley'),
  ('fb2c4c3e-5384-5455-8798-768156558b68', 'Brad Chambers', 'www.palegis.us/house/members/bio/2084/rep-chambers, read 2026-12-28 (CA_0807)', NULL, NULL, 'https://www.palegis.us/house/members/bio/2084/rep-chambers');
CREATE TEMP TABLE _a (pid uuid, a1 text, a2 text, st text, zip text, phone text) ON COMMIT DROP;
INSERT INTO _a VALUES
  ('07dc74ca-98b1-5170-a251-41574831da8d', '411 Irvis Office Building', 'PO Box 202100', 'PA', '17120-2100', ''),
  ('125429a1-751f-5c56-8fd0-51f70ecca001', 'PO Box 202088', '', 'PA', '17120-2088', ''),
  ('2f948232-670e-5ffb-beac-372f7b1a9d89', 'PO Box 202098', '', 'PA', '17120-2098', ''),
  ('2fe2b8ba-1ea3-5a60-92f6-4c8534c1d77d', 'PO Box 202044', '', 'PA', '17120-2044', ''),
  ('354e4c10-44c5-5620-bbf4-57a4ded51b26', 'PO Box 202148', '', 'PA', '17120-2148', ''),
  ('3951f2ba-ede0-5d9a-9922-c2e0d519ab63', 'PO Box 202018', '', 'PA', '17120-2018', ''),
  ('42ee0eb0-d613-5316-a41d-d64624b5fd29', 'PO Box 202187', '', 'PA', '17120-2187', ''),
  ('450cbb5f-ee78-50d6-869a-5eff2574b60b', 'PO Box 202013', '', 'PA', '17120-2013', ''),
  ('59913e3d-e2fe-53bd-892f-241903245f03', '457 Main Capitol', 'Senate Box 203006', 'PA', '17120-3006', '(717) 787-5072'),
  ('5e7a7084-f1dc-5331-a99c-5c8fa84957c7', 'PO Box 202121', '', 'PA', '17120-2121', ''),
  ('61381908-b935-563c-8d7e-e6b4ed9b8d9f', 'PO Box 202195', '', 'PA', '17120-2195', ''),
  ('652e13e3-28c6-59a3-83cb-54ec4abc0d05', '168 Main Capitol', 'Senate Box 203024', 'PA', '', '(717) 787-3110'),
  ('7b1ae36d-a6c9-54d3-b404-48d9a2946897', '366 Main Capitol', 'Senate Box 203040', 'PA', '17120-3040', '(717) 787-6123'),
  ('7cc6057a-08f0-5dad-a9c2-c81cca9f9e4a', 'PO Box 202050', '', 'PA', '17120-2050', ''),
  ('8578a035-f27c-5351-a6e3-450a51580ec5', 'PO Box 202130', '', 'PA', '17120-2130', ''),
  ('86dba51e-957f-56e6-83ff-16e0679f7fc7', 'PO Box 202147', '', 'PA', '17120-2147', ''),
  ('9d2c3de9-040f-4c49-b10e-bb7596f4cf37', '543 Main Capitol', 'Senate Box 203036', 'PA', '17120-3036', '(717) 787-4420'),
  ('a9e1385c-5281-5305-a04a-e3224ff44b13', 'PO Box 202045', '', 'PA', '17120-2045', ''),
  ('b100b17f-cc70-5cab-bb53-3181ab56146b', 'PO Box 202022', '', 'PA', '', ''),
  ('b5314d6f-81bd-5c20-af01-599788f0326c', 'PO Box 202200', '', 'PA', '17120-2200', ''),
  ('d088838a-ee28-5323-a9dc-0469e2261b53', 'PO Box 202160', '', 'PA', '17120-2160', ''),
  ('d1ab418f-99e0-5cbb-8965-829b33c2e54c', 'PO Box 202142', '', 'PA', '17120-2142', ''),
  ('e1b4a190-aefe-54d5-9a22-c1220d65c41c', 'PO Box 202131', '', 'PA', '17120-2131', ''),
  ('e94e052a-8676-53fd-904c-e8c66e383196', 'PO Box 202137', '', 'PA', '17120-2137', ''),
  ('ed69a568-2e66-536d-8741-22304f347055', 'PO Box 202143', '', 'PA', '17120-2143', ''),
  ('efb8449e-b260-5e33-8d4c-4c3d55677f2e', 'PO Box 202166', '', 'PA', '17120-2166', ''),
  ('f4b15198-88d8-5254-b5c9-8c3d6f422c97', 'PO Box 202012', '', 'PA', '17120-2012', ''),
  ('f5cbf6b3-cdb5-5bec-81dd-864a3a1b9366', '463 Main Capitol', 'Senate Box 203016', 'PA', '17120-3016', '(717) 787-1349'),
  ('fb2c4c3e-5384-5455-8798-768156558b68', 'PO Box 202041', '', 'PA', '17120-2041', '');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id = c.pid AND p.full_name = c.nm
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'pa'
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 29 THEN RAISE EXCEPTION 'CA_0807 P1: % of 29 people are seated in PA under this name with no contact or address yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _c;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, '', st, zip, phone, '' FROM _a;


DO $$
DECLARE n int; ph int; em int; wb int;
BEGIN
  SELECT count(*), count(phone), count(email), count(website_url) INTO n, ph, em, wb FROM essentials.politician_contacts WHERE source LIKE '%(CA_0807)';
  IF (n, ph, em, wb) IS DISTINCT FROM (29, 5, 0, 29) THEN RAISE EXCEPTION 'CA_0807 V1: % contacts, % phones, % emails, % pages; expected 29, 5, 0, 29', n, ph, em, wb; END IF;
  SELECT count(*) INTO n FROM essentials.addresses WHERE politician_id IN (SELECT pid FROM _c);
  IF n <> 29 THEN RAISE EXCEPTION 'CA_0807 V2: % addresses, expected 29', n; END IF;
  RAISE NOTICE 'CA_0807: 29 contacts and 29 addresses added';
END $$;

COMMIT;
