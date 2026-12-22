-- CA_PENDING — contact details for the four people seated by CA_0759 and CA_0760, and removal of the office details the
-- people they replaced no longer have. Also one office description that no county supervisor could show.
--
-- SOURCES, READ 2026-12-22 BY curl
--   * sandiego.gov/citycouncil/cd2, /cd4 and /cd8: each names the new member and gives the office phone. None publishes a
--     member email address, so none is written.
--   * mariaelenadurazo.lacounty.gov (home and district-info-contact-us/): phone (213) 974-4111,
--     FirstDistrict@bos.lacounty.gov, and three offices with street addresses.
--   * senate.ca.gov/senators: (213) 483-9300 is the State Senate District 26 district office, held by Durazo until
--     2026-12-06 and by Sara Hernandez since. It was stored on Jasmeet Kaur Bains, who represented Assembly District 35.
--
-- DELETES (prior values, read 2026-12-22)
--   politician_contacts b9e462c1-242f-4f79-81d8-ea73a02680cd  Jennifer Campbell: office, (619) 236-6622, no email,
--     https://www.sandiego.gov/citycouncil/cd2, civicpatch:928579c0, synced 2025-07-17 03:15:38+00
--   politician_contacts cf5e8061-3f2b-4958-884c-bace59ca2f5d  Henry L. Foster III: office, (619) 236-6644,
--     HenryFoster@sandiego.gov, https://www.sandiego.gov/citycouncil/cd4, civicpatch:928579c0, synced 2025-07-17 03:15:38+00
--   politician_contacts cbef764a-6252-420e-abf9-0a916034cd57  Vivian Moreno: office, (619) 236-6688,
--     vivianmoreno@sandiego.gov, https://www.sandiego.gov/citycouncil/cd8, civicpatch:928579c0, synced 2025-07-17 03:15:38+00
--   politician_contacts 53a72861-c1f9-4f1a-9cff-83668ad8e5e2  Hilda L. Solis: district, 213-974-4111, scraped
--   politician_contacts f5a59fea-8f56-4e57-b6d3-49ce417b9846  Hilda L. Solis: office_website, https://bos.lacounty.gov, scraped
--   politician_contacts 93b1bd29-dd68-4288-82cf-da1108485ad1  Jasmeet Kaur Bains: office, (213) 483-9300, scraped
--   addresses 4e91c473-2bcb-4a23-97c7-060799c85dcd  Hilda L. Solis: 856 Kenneth Hahn Hall of Administration / 500 West
--     Temple Street / Room 856, CA 90012, (213) 974-4111
--   addresses d7072167-3e0e-48b3-b379-8caddd6650ef  Hilda L. Solis: 4801 East Third Street, CA 90022, (323) 881-4601,
--     (626) 350-4500
-- OVERWRITES: Hilda L. Solis politicians.email_addresses {firstdistrict@bos.lacounty.gov} -> NULL. Her urls value
--   (https://hildalsolis.org/) is left as it is.
-- ROLLBACK: re-insert the rows above; delete the contacts whose source ends in the slot, Durazo's three addresses, and the
--   ('Supervisor', 'COUNTY') description.

BEGIN;

CREATE TEMP TABLE _pend_drop (id uuid, pid uuid, phone text) ON COMMIT DROP;
INSERT INTO _pend_drop VALUES
  ('b9e462c1-242f-4f79-81d8-ea73a02680cd', 'c6d7ea83-d6ee-4d08-a183-effd36f6a2cc', '(619) 236-6622'),
  ('cf5e8061-3f2b-4958-884c-bace59ca2f5d', '296b5d71-954a-46db-8055-17299abb86fa', '(619) 236-6644'),
  ('cbef764a-6252-420e-abf9-0a916034cd57', '0b16443e-fec4-4f33-abbc-eb1331e3b42d', '(619) 236-6688'),
  ('53a72861-c1f9-4f1a-9cff-83668ad8e5e2', 'f1f3e6ca-5532-4f33-8ec2-64791b08f59b', '213-974-4111'),
  ('f5a59fea-8f56-4e57-b6d3-49ce417b9846', 'f1f3e6ca-5532-4f33-8ec2-64791b08f59b', ''),
  ('93b1bd29-dd68-4288-82cf-da1108485ad1', '539874fc-489f-4643-9b1a-923aca6cc2c1', '(213) 483-9300');

DO $$
DECLARE n int;
BEGIN
  -- P1: nobody whose office details are removed holds a seat today.
  SELECT count(*) INTO n FROM essentials.office_current_holder och WHERE och.politician_id IN (SELECT pid FROM _pend_drop);
  IF n <> 0 THEN RAISE EXCEPTION 'CA_PENDING P1: % outgoing person/people still hold a seat', n; END IF;
  -- P2: the four newcomers hold their seats and have no contact row yet.
  SELECT count(*) INTO n FROM essentials.office_current_holder och
   WHERE (och.office_id, och.politician_id) IN (
     ('18804061-5bb7-4810-8a10-7cc3e8af4c04'::uuid, 'd3b1f0c6-5a72-4e19-8c4d-2f6e9b7a1c02'::uuid),
     ('26f8f90f-62dd-4c0c-93f2-1ea4f04adcd4'::uuid, '7e94a2d8-1b3c-4f65-9a0e-c5d8f2b61704'::uuid),
     ('16a66628-b084-4208-81ed-6bfc55c7d906'::uuid, 'a16c5e37-90fd-4b28-b7e1-3d4f8a2c6e08'::uuid),
     ('ab608cce-5d63-4cda-904c-8ae105e9a77e'::uuid, 'c7dc9c50-84c6-4bde-af06-e7f9d5167e93'::uuid))
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts c WHERE c.politician_id = och.politician_id);
  IF n <> 4 THEN RAISE EXCEPTION 'CA_PENDING P2: % of 4 newcomers are seated with no contact row', n; END IF;

  DELETE FROM essentials.politician_contacts c USING _pend_drop d
   WHERE c.id = d.id AND c.politician_id = d.pid AND coalesce(c.phone, '') = d.phone;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 6 THEN RAISE EXCEPTION 'CA_PENDING: deleted % contact rows, expected 6', n; END IF;

  DELETE FROM essentials.addresses
   WHERE politician_id = 'f1f3e6ca-5532-4f33-8ec2-64791b08f59b'
     AND id IN ('4e91c473-2bcb-4a23-97c7-060799c85dcd', 'd7072167-3e0e-48b3-b379-8caddd6650ef');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_PENDING: deleted % addresses, expected 2', n; END IF;

  UPDATE essentials.politicians SET email_addresses = NULL
   WHERE id = 'f1f3e6ca-5532-4f33-8ec2-64791b08f59b' AND email_addresses = ARRAY['firstdistrict@bos.lacounty.gov'];
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_PENDING: Solis email_addresses is not as the header records'; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at) VALUES
  (gen_random_uuid(), 'd3b1f0c6-5a72-4e19-8c4d-2f6e9b7a1c02', 'sandiego.gov/citycouncil/cd2, read 2026-12-22 (CA_PENDING)', NULL, '(619) 236-6622', NULL, 'office', 'https://www.sandiego.gov/citycouncil/cd2', now()),
  (gen_random_uuid(), '7e94a2d8-1b3c-4f65-9a0e-c5d8f2b61704', 'sandiego.gov/citycouncil/cd4, read 2026-12-22 (CA_PENDING)', NULL, '(619) 236-6644', NULL, 'office', 'https://www.sandiego.gov/citycouncil/cd4', now()),
  (gen_random_uuid(), 'a16c5e37-90fd-4b28-b7e1-3d4f8a2c6e08', 'sandiego.gov/citycouncil/cd8, read 2026-12-22 (CA_PENDING)', NULL, '(619) 236-6688', NULL, 'office', 'https://www.sandiego.gov/citycouncil/cd8', now()),
  (gen_random_uuid(), 'c7dc9c50-84c6-4bde-af06-e7f9d5167e93', 'mariaelenadurazo.lacounty.gov, read 2026-12-22 (CA_PENDING)', 'FirstDistrict@bos.lacounty.gov', '(213) 974-4111', '(213) 613-1739', 'office', 'https://mariaelenadurazo.lacounty.gov/', now());

INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2) VALUES
  ('c7dc9c50-84c6-4bde-af06-e7f9d5167e93', '856 Kenneth Hahn Hall of Administration', '500 West Temple Street', '', 'CA', '90012', '(213) 974-4111', ''),
  ('c7dc9c50-84c6-4bde-af06-e7f9d5167e93', '4801 East Third Street', '', '', 'CA', '90022', '(323) 881-4601', ''),
  ('c7dc9c50-84c6-4bde-af06-e7f9d5167e93', '1441 N. Santa Anita Avenue', '', '', 'CA', '91733', '(626) 350-4500', '');

-- The same text the LOCAL row already carries ("...the governing board of a county or local jurisdiction...").
INSERT INTO essentials.position_descriptions (normalized_position_name, district_type, description, source)
SELECT normalized_position_name, 'COUNTY', description, source FROM essentials.position_descriptions
 WHERE normalized_position_name = 'Supervisor' AND district_type = 'LOCAL'
   AND NOT EXISTS (SELECT 1 FROM essentials.position_descriptions WHERE normalized_position_name = 'Supervisor' AND district_type = 'COUNTY');

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politician_contacts WHERE source LIKE '%(CA_PENDING)' AND phone <> '' AND website_url LIKE 'https://%';
  IF n <> 4 THEN RAISE EXCEPTION 'CA_PENDING V1: % new contact rows, expected 4', n; END IF;
  SELECT count(*) INTO n FROM essentials.addresses WHERE politician_id = 'c7dc9c50-84c6-4bde-af06-e7f9d5167e93';
  IF n <> 3 THEN RAISE EXCEPTION 'CA_PENDING V2: Durazo has % addresses, expected 3', n; END IF;
  SELECT count(*) INTO n FROM essentials.position_descriptions WHERE normalized_position_name = 'Supervisor' AND district_type = 'COUNTY' AND description <> '';
  IF n <> 1 THEN RAISE EXCEPTION 'CA_PENDING V3: % county supervisor descriptions, expected 1', n; END IF;
  RAISE NOTICE 'CA_PENDING: 4 contacts and 3 addresses added, 6 contacts and 2 addresses removed, 1 description added';
END $$;

COMMIT;
