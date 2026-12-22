-- CA_0766 — California: correct the office phone of 14 sitting Assembly members, remove one from a member who has left, and add
-- contact details for the six members seated by CA_0765 (apply that first). Approved by Chris Andrews. Running list: DE-44.
--
-- SOURCES, READ 2026-12-22 BY curl: each member's page on assembly.ca.gov; senate.ca.gov/senators. The new phone is the
--   member's Capitol office. The old numbers (source 'scraped') are on none of the 29 member pages compared.
--
-- OVERWRITES politician_contacts: phone as below; website_url '' or NULL -> the member's site; source 'scraped' -> the page.
--   b62be3fe-b43a-4b77-87d2-f7e3986dd43c  Juan Carrillo (Assembly 39): (760) 244-5277 -> (916) 319-2039
--   ef1da8c1-7c99-4820-b760-a70634562f70  Jesse Gabriel (Assembly 46): (818) 346-4521 -> (916) 319-2046
--   15dfb082-148d-4c91-a444-493182809234  Mike Fong (Assembly 49): (323) 264-4949 -> (916) 319-2049
--   7e21924c-9534-4d1f-8abc-889d3ffcf3bb  Rick Chavez Zbur (Assembly 51): (310) 450-0041 -> (916) 319-2051
--   c2c78507-6a89-4ca5-9059-fb3a17df1c33  Josh Lowenthal (Assembly 69): (562) 429-0470 -> (916) 319-2069
--   ff3bc113-d163-4d88-a577-bf0f7af01d07  Catherine Stefani (Assembly 19): (626) 430-2499 -> (916) 319-2019
--   e86bc0d4-321d-413b-b158-1c53a2cc6e84  Patrick J. Ahrens (Assembly 26): (310) 318-6994 -> (916) 319-2026
--   14415e4a-b78f-45df-bd29-c5884e62c46f  James C. Ramos (Assembly 45): (818) 409-0400 -> (916) 319-2045
--   1588b8bc-e8df-4518-b4ff-c582a89eb49c  Steve Bennett (Assembly 38): (909) 335-0271 -> (916) 319-2038
--   8f642da5-1a94-4d38-9282-84dd5c359af2  Phillip Chen (Assembly 59): (562) 406-1001 -> (916) 319-2059
--   1524c734-7cd3-44e9-abae-1728f6c840c7  Gregg Hart (Assembly 37): (818) 876-3352 -> (916) 319-2037
--   efdf0283-41dc-48ad-98df-77a1a31bccbd  Dr. Corey A. Jackson (Assembly 60): (714) 558-3785 -> (916) 319-2060
--   d2a58a4c-d894-4f70-8e2b-a2ab39b9cb9a  Liz Ortega (Assembly 20): (310) 514-8573 -> (916) 319-2020
--   b69b7533-f538-4db0-b8fd-d62e6a1dc302  Robert Garcia (Assembly 50): (310) 297-5201 -> (916) 319-2050
-- DELETES politician_contacts 84cf423b-7064-4471-a51e-948df53f7417  Alexandra M. Macedo (8566674a-3a3b-4c88-bba0-c9f42e4ff810): office, (562) 256-7921, scraped.
-- ROLLBACK: restore the phones above with source 'scraped', re-insert the deleted row, delete the six rows added.

BEGIN;

CREATE TEMP TABLE _fix (cid uuid, pid uuid, old_phone text, phone text, web text, src text) ON COMMIT DROP;
INSERT INTO _fix VALUES
  ('b62be3fe-b43a-4b77-87d2-f7e3986dd43c', 'b959d608-5674-467e-a1c8-3572c76a729b', '(760) 244-5277', '(916) 319-2039', 'https://a39.asmdc.org/', 'assembly.ca.gov/assemblymembers/39, read 2026-12-22 (CA_0766)'),
  ('ef1da8c1-7c99-4820-b760-a70634562f70', 'f173ce9a-6941-4570-bd3f-97bc1157beaf', '(818) 346-4521', '(916) 319-2046', 'https://a46.asmdc.org/', 'assembly.ca.gov/assemblymembers/46, read 2026-12-22 (CA_0766)'),
  ('15dfb082-148d-4c91-a444-493182809234', 'cacdb3e3-f716-4914-9e32-a95cc632af42', '(323) 264-4949', '(916) 319-2049', 'https://a49.asmdc.org/', 'assembly.ca.gov/assemblymembers/49, read 2026-12-22 (CA_0766)'),
  ('7e21924c-9534-4d1f-8abc-889d3ffcf3bb', 'ff77225c-51f9-4628-acc3-020d40382d05', '(310) 450-0041', '(916) 319-2051', 'https://a51.asmdc.org/', 'assembly.ca.gov/assemblymembers/51, read 2026-12-22 (CA_0766)'),
  ('c2c78507-6a89-4ca5-9059-fb3a17df1c33', '39d99fc2-b8ab-4846-8ff3-bcb65e16bee4', '(562) 429-0470', '(916) 319-2069', 'https://a69.asmdc.org/', 'assembly.ca.gov/assemblymembers/69, read 2026-12-22 (CA_0766)'),
  ('ff3bc113-d163-4d88-a577-bf0f7af01d07', '0649630c-bd6d-40fe-8f66-e026e6f6c83e', '(626) 430-2499', '(916) 319-2019', 'https://a19.asmdc.org/', 'assembly.ca.gov/assemblymembers/19, read 2026-12-22 (CA_0766)'),
  ('e86bc0d4-321d-413b-b158-1c53a2cc6e84', 'bd4dc076-4bdd-4e10-be2c-80d998b17c50', '(310) 318-6994', '(916) 319-2026', 'https://a26.asmdc.org/', 'assembly.ca.gov/assemblymembers/26, read 2026-12-22 (CA_0766)'),
  ('14415e4a-b78f-45df-bd29-c5884e62c46f', '01dd07dc-ded1-4ba5-aff3-2dc2b386af12', '(818) 409-0400', '(916) 319-2045', 'https://a45.asmdc.org/', 'assembly.ca.gov/assemblymembers/45, read 2026-12-22 (CA_0766)'),
  ('1588b8bc-e8df-4518-b4ff-c582a89eb49c', '8c61cd23-68fb-4f1c-8a3c-60da74c86a64', '(909) 335-0271', '(916) 319-2038', 'https://a38.asmdc.org/', 'assembly.ca.gov/assemblymembers/38, read 2026-12-22 (CA_0766)'),
  ('8f642da5-1a94-4d38-9282-84dd5c359af2', 'ed32efa5-b455-4323-a12f-5fe79bc4ffd6', '(562) 406-1001', '(916) 319-2059', 'https://ad59.asmrc.org/', 'assembly.ca.gov/assemblymembers/59, read 2026-12-22 (CA_0766)'),
  ('1524c734-7cd3-44e9-abae-1728f6c840c7', '21940b7c-2424-47e9-a649-077b0f827c2c', '(818) 876-3352', '(916) 319-2037', 'https://a37.asmdc.org/', 'assembly.ca.gov/assemblymembers/37, read 2026-12-22 (CA_0766)'),
  ('efdf0283-41dc-48ad-98df-77a1a31bccbd', 'bbd7825a-6778-4cca-81c8-8ef3ded55965', '(714) 558-3785', '(916) 319-2060', 'https://a60.asmdc.org/', 'assembly.ca.gov/assemblymembers/60, read 2026-12-22 (CA_0766)'),
  ('d2a58a4c-d894-4f70-8e2b-a2ab39b9cb9a', '6730d01a-e87e-4177-9a2b-876b9c494774', '(310) 514-8573', '(916) 319-2020', 'https://a20.asmdc.org/', 'assembly.ca.gov/assemblymembers/20, read 2026-12-22 (CA_0766)'),
  ('b69b7533-f538-4db0-b8fd-d62e6a1dc302', '8bfb459b-9823-4b0d-81f4-49cb97831a80', '(310) 297-5201', '(916) 319-2050', 'https://a50.asmdc.org/', 'assembly.ca.gov/assemblymembers/50, read 2026-12-22 (CA_0766)');
CREATE TEMP TABLE _new_contact (pid uuid, src text, phone text, web text) ON COMMIT DROP;
INSERT INTO _new_contact VALUES
  ('87e1fa15-179e-44bf-9fbe-e0aef80945e1', 'senate.ca.gov/senators, read 2026-12-22 (CA_0766)', '(916) 651-4004', 'https://sr04.senate.ca.gov/'),
  ('dcb96be4-6f05-4d2c-9d6e-a23c97c6175f', 'assembly.ca.gov/assemblymembers/07, read 2026-12-22 (CA_0766)', '(916) 319-2007', 'https://a07.asmdc.org/'),
  ('e376db76-4301-416f-85f0-1f9a2a2a1d43', 'assembly.ca.gov/assemblymembers/33, read 2026-12-22 (CA_0766)', '(916) 319-2033', 'https://a33.asmdc.org/'),
  ('5a1bf5d7-6f7f-4407-83cb-546e2c84024d', 'assembly.ca.gov/assemblymembers/68, read 2026-12-22 (CA_0766)', '(916) 319-2068', 'https://a68.asmdc.org/'),
  ('033215a0-ab3e-4811-9dff-1ff8d2b36d44', 'assembly.ca.gov/assemblymembers/72, read 2026-12-22 (CA_0766)', '(916) 319-2072', 'https://a72.asmdc.org/'),
  ('ae2983e8-ed2e-41f1-bfb6-8bfcf5dec69a', 'assembly.ca.gov/assemblymembers/74, read 2026-12-22 (CA_0766)', '(916) 319-2074', 'https://a74.asmdc.org/');

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM _new_contact c JOIN essentials.office_current_holder h ON h.politician_id = c.pid
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid);
  IF n <> 6 THEN RAISE EXCEPTION 'CA_0766 P1: % of 6 new members are seated with no contact yet (apply CA_0765 first)', n; END IF;
  UPDATE essentials.politician_contacts c SET phone = f.phone, website_url = f.web, source = f.src, contact_synced_at = now()
    FROM _fix f WHERE c.id = f.cid AND c.politician_id = f.pid AND c.phone = f.old_phone AND c.source = 'scraped' AND coalesce(c.website_url, '') = '';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 14 THEN RAISE EXCEPTION 'CA_0766: corrected % phones, expected 14', n; END IF;
  DELETE FROM essentials.politician_contacts WHERE id = '84cf423b-7064-4471-a51e-948df53f7417' AND politician_id = '8566674a-3a3b-4c88-bba0-c9f42e4ff810' AND phone = '(562) 256-7921'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_current_holder h WHERE h.politician_id = '8566674a-3a3b-4c88-bba0-c9f42e4ff810');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'CA_0766: the Macedo row is not as the header records'; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, NULL, phone, NULL, 'office', web, now() FROM _new_contact;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM essentials.politician_contacts WHERE source LIKE '%(CA_0766)' AND phone LIKE '(916) %' AND website_url LIKE 'http%';
  IF n <> 20 THEN RAISE EXCEPTION 'CA_0766 V1: % rows carry the official details, expected 20', n; END IF;
  RAISE NOTICE 'CA_0766: 14 phones corrected, 1 removed, 6 contacts added';
END $$;

COMMIT;
