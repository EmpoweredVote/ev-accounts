-- CA_0808 — South Carolina: office contact details for 19 legislators who took office in November 2026.
--
-- SOURCES, READ 2026-12-28 BY curl: www.scstatehouse.gov/member.php?code=<n>, matched on chamber, district number and
--   surname: Columbia address, page, and James Burns's State House phone. The site shows no email address.
-- LEFT OUT ON PURPOSE: the home addresses the same pages print.
-- OUTGOING MEMBERS: none of the predecessors has a stored contact, address, email or page, so nothing is removed.
-- @profile-decision: no-newcomer — fills in contact details for people already seated
-- ROLLBACK: delete the contacts whose source ends '(CA_0808)' and the addresses of the same people.

BEGIN;

CREATE TEMP TABLE _c (pid uuid, nm text, src text, phone text, email text, web text) ON COMMIT DROP;
INSERT INTO _c VALUES
  ('0b340610-4ec0-5ce8-a930-445154251eda', 'Michele Demery', 'www.scstatehouse.gov/member.php?code=0472585170, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=0472585170'),
  ('0dab6e97-d3e5-4214-b1a3-0606a14b1bb9', 'Richard L. Shealy', 'www.scstatehouse.gov/member.php?code=1680113435, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=1680113435'),
  ('16b1fe3d-40e5-5dab-9d4b-8fdce9628676', 'Malcolm Taylor', 'www.scstatehouse.gov/member.php?code=1811647510, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=1811647510'),
  ('1e736c31-045c-551e-a3fc-0ca5fb07d1a7', 'Cynthia O. Ford', 'www.scstatehouse.gov/member.php?code=0590340838, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=0590340838'),
  ('22709360-e294-5fd4-ba59-1010d4ec86ce', 'Nick Uricchio', 'www.scstatehouse.gov/member.php?code=1856817960, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=1856817960'),
  ('25fe43f7-1ca8-5268-8219-a99be17e811f', 'Clay Middleton', 'www.scstatehouse.gov/member.php?code=0811789675, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=0811789675'),
  ('2f4dad86-7790-510a-8cdf-be314146e3d1', 'Hunter N. Hackett', 'www.scstatehouse.gov/member.php?code=0733735708, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=0733735708'),
  ('348cf307-b837-5e5d-8d16-1feb71bb8eb6', 'Clay C. Counts', 'www.scstatehouse.gov/member.php?code=0415056768, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=0415056768'),
  ('41d30eb3-5f0c-5d1b-92e1-c1ffc2be695f', 'Sidney M. "Montez" Aiken', 'www.scstatehouse.gov/member.php?code=0006818182, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=0006818182'),
  ('51046a25-bf08-58d9-83d0-d3b2dbaeeee6', 'Tommy Paradise', 'www.scstatehouse.gov/member.php?code=1443696560, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=1443696560'),
  ('76f60a22-7fee-59e3-acab-bf372f5a201a', 'Joseph "Joe" Madge', 'www.scstatehouse.gov/member.php?code=1128693047, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=1128693047'),
  ('77fc9292-25a4-52d7-acbd-dec60eb63b87', 'Heather Hart', 'www.scstatehouse.gov/member.php?code=0772727181, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=0772727181'),
  ('8b253307-7d21-5a64-8660-ebf104ed0d95', 'James Burns', 'www.scstatehouse.gov/member.php?code=0230113610, read 2026-12-28 (CA_0808)', '(803) 212-6132', NULL, 'https://www.scstatehouse.gov/member.php?code=0230113610'),
  ('9359f42c-95e8-5f7d-88de-a22e6b4f1ec2', 'Sonja Ogletree Satani', 'www.scstatehouse.gov/member.php?code=1427272557, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=1427272557'),
  ('96f7587d-e5d7-5e55-9aec-2808e96e6814', 'Shannon N. DeLoach', 'www.scstatehouse.gov/member.php?code=0467329489, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=0467329489'),
  ('d6872795-3615-58a0-8869-3606e90d85ba', 'Jumelle T Brooks', 'www.scstatehouse.gov/member.php?code=0244034062, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=0244034062'),
  ('d96fee3c-c3d2-5f61-97d0-948640ffae04', 'Byron D. Walters', 'www.scstatehouse.gov/member.php?code=1893181592, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=1893181592'),
  ('ee755546-ede3-53c6-8ec7-32c040c3d7fb', 'Jarrod K. Brooks', 'www.scstatehouse.gov/member.php?code=0230113609, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=0230113609'),
  ('f90b07ec-d0de-5104-a633-60042f0bbac4', 'Korey L. Williams', 'www.scstatehouse.gov/member.php?code=1940340676, read 2026-12-28 (CA_0808)', NULL, NULL, 'https://www.scstatehouse.gov/member.php?code=1940340676');
CREATE TEMP TABLE _a (pid uuid, a1 text, a2 text, st text, zip text, phone text) ON COMMIT DROP;
INSERT INTO _a VALUES
  ('0b340610-4ec0-5ce8-a930-445154251eda', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('0dab6e97-d3e5-4214-b1a3-0606a14b1bb9', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('16b1fe3d-40e5-5dab-9d4b-8fdce9628676', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('1e736c31-045c-551e-a3fc-0ca5fb07d1a7', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('22709360-e294-5fd4-ba59-1010d4ec86ce', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('25fe43f7-1ca8-5268-8219-a99be17e811f', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('2f4dad86-7790-510a-8cdf-be314146e3d1', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('348cf307-b837-5e5d-8d16-1feb71bb8eb6', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('41d30eb3-5f0c-5d1b-92e1-c1ffc2be695f', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('51046a25-bf08-58d9-83d0-d3b2dbaeeee6', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('76f60a22-7fee-59e3-acab-bf372f5a201a', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('77fc9292-25a4-52d7-acbd-dec60eb63b87', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('8b253307-7d21-5a64-8660-ebf104ed0d95', '508 Gressette Bldg.', '', 'SC', '29202', '(803) 212-6132'),
  ('9359f42c-95e8-5f7d-88de-a22e6b4f1ec2', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('96f7587d-e5d7-5e55-9aec-2808e96e6814', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('d6872795-3615-58a0-8869-3606e90d85ba', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('d96fee3c-c3d2-5f61-97d0-948640ffae04', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('ee755546-ede3-53c6-8ec7-32c040c3d7fb', 'P.O. Box 11867', '', 'SC', '29211', ''),
  ('f90b07ec-d0de-5104-a633-60042f0bbac4', 'P.O. Box 11867', '', 'SC', '29211', '');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id = c.pid AND p.full_name = c.nm
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'sc'
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 19 THEN RAISE EXCEPTION 'CA_0808 P1: % of 19 people are seated in SC under this name with no contact or address yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _c;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, a1, a2, '', st, zip, phone, '' FROM _a;


DO $$
DECLARE n int; ph int; em int; wb int;
BEGIN
  SELECT count(*), count(phone), count(email), count(website_url) INTO n, ph, em, wb FROM essentials.politician_contacts WHERE source LIKE '%(CA_0808)';
  IF (n, ph, em, wb) IS DISTINCT FROM (19, 1, 0, 19) THEN RAISE EXCEPTION 'CA_0808 V1: % contacts, % phones, % emails, % pages; expected 19, 1, 0, 19', n, ph, em, wb; END IF;
  SELECT count(*) INTO n FROM essentials.addresses WHERE politician_id IN (SELECT pid FROM _c);
  IF n <> 19 THEN RAISE EXCEPTION 'CA_0808 V2: % addresses, expected 19', n; END IF;
  RAISE NOTICE 'CA_0808: 19 contacts and 19 addresses added';
END $$;

COMMIT;
