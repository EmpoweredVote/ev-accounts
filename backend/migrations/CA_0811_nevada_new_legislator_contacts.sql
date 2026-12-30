-- CA_0811 — Nevada: office contact details for 14 legislators who took office 2026-11-04.
--
-- SOURCES, READ 2026-12-28 BY curl: www.leg.state.nv.us/App/Legislator/A/<Assembly|Senate>/Current/<n>, matched on chamber,
--   district number and surname: Carson City phone, email, page. Danielle Gallant's page shows no email address.
-- OUTGOING MEMBERS: none of the predecessors has a stored contact, address, email or page, so nothing is removed.
-- @profile-decision: no-newcomer — fills in contact details for people already seated
-- ROLLBACK: delete the contacts whose source ends '(CA_0811)' and the addresses of the same people.

BEGIN;

CREATE TEMP TABLE _c (pid uuid, nm text, src text, phone text, email text, web text) ON COMMIT DROP;
INSERT INTO _c VALUES
  ('0192e29f-f555-4537-9d6f-7a38c56aa3dd', 'Alex J. Pereszlenyi', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/29, read 2026-12-28 (CA_0811)', '(775) 684-8855', 'alex.pereszlenyi@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/29'),
  ('1ef65d9d-663b-4e0c-b2f6-99080588aef7', 'Kamilah Bywaters', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/2, read 2026-12-28 (CA_0811)', '(775) 684-8827', 'kamilah.bywaters@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/2'),
  ('23d205ae-9a2c-4ff9-a669-8e9e96818ec2', 'Daniel Andrews', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/13, read 2026-12-28 (CA_0811)', '(775) 684-8853', 'daniel.andrews@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/13'),
  ('35bff896-c959-4b6d-b886-d052655db8ea', 'Denise Daniels Fanning', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/23, read 2026-12-28 (CA_0811)', '(775) 684-8503', 'denise.fanning@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/23'),
  ('37fbc68b-ec78-47cb-8a57-cf748ee08401', 'Julie A. Butler', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/40, read 2026-12-28 (CA_0811)', '(775) 684-8825', 'julie.butler@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/40'),
  ('40d42063-72d1-49e3-a927-3766c5d3364a', 'Miguel Dávila', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/15, read 2026-12-28 (CA_0811)', '(775) 684-8835', 'miguel.davila@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/15'),
  ('6cffc86c-7d40-4fd9-8690-51d6d33ff1e4', 'Danielle Gallant', 'www.leg.state.nv.us/App/Legislator/A/Senate/Current/20, read 2026-12-28 (CA_0811)', '(775) 684-1420', NULL, 'https://www.leg.state.nv.us/App/Legislator/A/Senate/Current/20'),
  ('7fa43c49-867d-4469-b338-970fb2121217', 'Cameron Miller', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/7, read 2026-12-28 (CA_0811)', '(775) 684-8587', 'ch.miller@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/7'),
  ('b8b63078-c451-4956-8c73-6eed933d1358', 'Joe Spica', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/35, read 2026-12-28 (CA_0811)', '(775) 684-8573', 'joe.spica@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/35'),
  ('c7a1f3e2-5b84-4d96-a0e7-3f81d2c6b459', 'Shenea Booth', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/22, read 2026-12-28 (CA_0811)', '(775) 684-8823', 'shenea.booth@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/22'),
  ('cf10bc97-9e95-4999-ae4b-150efd546516', 'Eileen Eady', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/4, read 2026-12-28 (CA_0811)', '(775) 684-8829', 'eileen.eady@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/4'),
  ('d6515b86-0c09-4dfe-af25-fd2d7885ad6e', 'Vinny Spotleson', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/41, read 2026-12-28 (CA_0811)', '(775) 684-8821', 'vinny.spotleson@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/41'),
  ('d7fc5a2d-7512-4db8-ae39-6dfc5e540244', 'Ryan Hampton', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/9, read 2026-12-28 (CA_0811)', '(775) 684-8549', 'ryan.hampton@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/9'),
  ('e7945f1f-901f-42c6-aa26-24df1d75ec07', 'Alexis Elizabeth Esparza', 'www.leg.state.nv.us/App/Legislator/A/Assembly/Current/1, read 2026-12-28 (CA_0811)', '(775) 684-8509', 'alexis.esparza@asm.state.nv.us', 'https://www.leg.state.nv.us/App/Legislator/A/Assembly/Current/1');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id = c.pid AND p.full_name = c.nm
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'nv'
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 14 THEN RAISE EXCEPTION 'CA_0811 P1: % of 14 people are seated in NV under this name with no contact or address yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _c;


DO $$
DECLARE n int; ph int; em int; wb int;
BEGIN
  SELECT count(*), count(phone), count(email), count(website_url) INTO n, ph, em, wb FROM essentials.politician_contacts WHERE source LIKE '%(CA_0811)';
  IF (n, ph, em, wb) IS DISTINCT FROM (14, 14, 13, 14) THEN RAISE EXCEPTION 'CA_0811 V1: % contacts, % phones, % emails, % pages; expected 14, 14, 13, 14', n, ph, em, wb; END IF;
  RAISE NOTICE 'CA_0811: 14 contacts and 0 addresses added';
END $$;

COMMIT;
