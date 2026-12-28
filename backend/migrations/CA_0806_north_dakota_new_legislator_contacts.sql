-- CA_0806 — North Dakota: office contact details for 30 legislators who took office 2026-12-01.
--
-- SOURCES, READ 2026-12-28 BY curl: ndlegis.gov/biography/<name>, matched on chamber, district number and surname: email, page.
-- LEFT OUT ON PURPOSE: the phone numbers. The pages list members' home, cell and employer ("Work") numbers, none of them a
--   legislative office.
-- OUTGOING MEMBERS: none of the predecessors has a stored contact, address, email or page, so nothing is removed.
-- @profile-decision: no-newcomer — fills in contact details for people already seated
-- ROLLBACK: delete the contacts whose source ends '(CA_0806)' and the addresses of the same people.

BEGIN;

CREATE TEMP TABLE _c (pid uuid, nm text, src text, phone text, email text, web text) ON COMMIT DROP;
INSERT INTO _c VALUES
  ('047cdaa8-5080-5c26-87bf-aaee6b40734d', 'Kevin Wolsky', 'ndlegis.gov/biography/kevin-wolsky, read 2026-12-28 (CA_0806)', NULL, 'kwolsky@ndlegis.gov', 'https://ndlegis.gov/biography/kevin-wolsky'),
  ('1112a57d-99c7-45cf-8976-45f67f96d1a2', 'Jayme Davis', 'ndlegis.gov/biography/jayme-davis, read 2026-12-28 (CA_0806)', NULL, 'jdavis@ndlegis.gov', 'https://ndlegis.gov/biography/jayme-davis'),
  ('1504ccf5-b888-593b-957d-22d03a1e46c4', 'Timothy Mihalick', 'ndlegis.gov/biography/timothy-mihalick, read 2026-12-28 (CA_0806)', NULL, 'tmihalick@ndlegis.gov', 'https://ndlegis.gov/biography/timothy-mihalick'),
  ('15690411-9bb3-5b68-aeb1-8d5a8a743541', 'Jon Lee', 'ndlegis.gov/biography/jon-lee, read 2026-12-28 (CA_0806)', NULL, 'jonlee@ndlegis.gov', 'https://ndlegis.gov/biography/jon-lee'),
  ('1d9d846d-eefa-56ec-ad2d-9325f57083fb', 'Nicole Derenne', 'ndlegis.gov/biography/nicole-derenne, read 2026-12-28 (CA_0806)', NULL, 'nderenne@ndlegis.gov', 'https://ndlegis.gov/biography/nicole-derenne'),
  ('1e3e8c44-a608-5eb9-9c25-8f75449e951b', 'Reed M. Johnson', 'ndlegis.gov/biography/reed-m-johnson, read 2026-12-28 (CA_0806)', NULL, 'rjohnson@ndlegis.gov', 'https://ndlegis.gov/biography/reed-m-johnson'),
  ('2b0de354-5cdc-5b23-a88a-7fb42bc91fed', 'Kristin Kenner', 'ndlegis.gov/biography/kristin-kenner, read 2026-12-28 (CA_0806)', NULL, 'kkenner@ndlegis.gov', 'https://ndlegis.gov/biography/kristin-kenner'),
  ('2c360688-133c-542b-94b9-774c347b074c', 'Stacy Heidenreich', 'ndlegis.gov/biography/stacy-heidenreich, read 2026-12-28 (CA_0806)', NULL, 'sheidenreich@ndlegis.gov', 'https://ndlegis.gov/biography/stacy-heidenreich'),
  ('2e72ad9e-f775-547b-a1fc-84ec5d03441a', 'Doug Sharbono', 'ndlegis.gov/biography/doug-sharbono, read 2026-12-28 (CA_0806)', NULL, 'dsharbono@ndlegis.gov', 'https://ndlegis.gov/biography/doug-sharbono'),
  ('4d15b339-6e34-51f2-a71d-c4ab720d51e6', 'Laurie Garbel', 'ndlegis.gov/biography/laurie-garbel, read 2026-12-28 (CA_0806)', NULL, 'lgarbel@ndlegis.gov', 'https://ndlegis.gov/biography/laurie-garbel'),
  ('5bb5d331-0830-5606-8cd2-02d4be75a4ad', 'Greg Vetter', 'ndlegis.gov/biography/greg-vetter, read 2026-12-28 (CA_0806)', NULL, 'gvetter@ndlegis.gov', 'https://ndlegis.gov/biography/greg-vetter'),
  ('6c1487ed-91c0-5fae-bb62-625ef679b1d6', 'Blaine DesLauriers', 'ndlegis.gov/biography/blaine-deslauriers, read 2026-12-28 (CA_0806)', NULL, 'bdeslauriers@ndlegis.gov', 'https://ndlegis.gov/biography/blaine-deslauriers'),
  ('73ed623a-b1a9-58ee-93a0-15fe5878a523', 'Shawn Kessel', 'ndlegis.gov/biography/shawn-kessel, read 2026-12-28 (CA_0806)', NULL, 'skessel@ndlegis.gov', 'https://ndlegis.gov/biography/shawn-kessel'),
  ('851347cc-2568-5de3-bc65-7274c03351f2', 'Corey A. Johnson', 'ndlegis.gov/biography/corey-a-johnson, read 2026-12-28 (CA_0806)', NULL, 'cjohnson@ndlegis.gov', 'https://ndlegis.gov/biography/corey-a-johnson'),
  ('8743d980-0699-5bd9-93ee-1d93e83b51a8', 'Corry G. Kenner', 'ndlegis.gov/biography/corry-g-kenner, read 2026-12-28 (CA_0806)', NULL, 'ckenner@ndlegis.gov', 'https://ndlegis.gov/biography/corry-g-kenner'),
  ('8978e14e-118e-5a24-ae39-712bc2ce58ba', 'Mary Adams', 'ndlegis.gov/biography/mary-adams, read 2026-12-28 (CA_0806)', NULL, 'madams@ndlegis.gov', 'https://ndlegis.gov/biography/mary-adams'),
  ('89d33c3d-1054-5108-a1cd-16975a4b7032', 'Steve Sauter', 'ndlegis.gov/biography/steve-sauter, read 2026-12-28 (CA_0806)', NULL, 'ssauter@ndlegis.gov', 'https://ndlegis.gov/biography/steve-sauter'),
  ('8ad12e35-94dd-5d8e-9784-1a58bf5147f6', 'Chris Tiongson', 'ndlegis.gov/biography/chris-tiongson, read 2026-12-28 (CA_0806)', NULL, 'ctiongson@ndlegis.gov', 'https://ndlegis.gov/biography/chris-tiongson'),
  ('9593e006-87a3-5c5c-98da-69bcf849da94', 'Tyler York', 'ndlegis.gov/biography/tyler-york, read 2026-12-28 (CA_0806)', NULL, 'tyork@ndlegis.gov', 'https://ndlegis.gov/biography/tyler-york'),
  ('a172ab5c-32ca-5466-b035-c9e4ed4e35f4', 'Terry Goerger', 'ndlegis.gov/biography/terry-goerger, read 2026-12-28 (CA_0806)', NULL, 'tgoerger@ndlegis.gov', 'https://ndlegis.gov/biography/terry-goerger'),
  ('a99ebeed-b4cc-59bf-9b79-7cab4630805e', 'Kylan Klauzer', 'ndlegis.gov/biography/kylan-klauzer, read 2026-12-28 (CA_0806)', NULL, 'kklauzer@ndlegis.gov', 'https://ndlegis.gov/biography/kylan-klauzer'),
  ('ac141507-823e-5948-a320-c9c3ed864a82', 'Anastassiya Andrianova', 'ndlegis.gov/biography/anastassiya-andrianova, read 2026-12-28 (CA_0806)', NULL, 'aandrianova@ndlegis.gov', 'https://ndlegis.gov/biography/anastassiya-andrianova'),
  ('b27ab421-12e8-532d-a60b-e644010fed87', 'Duane Poitra', 'ndlegis.gov/biography/duane-poitra, read 2026-12-28 (CA_0806)', NULL, 'dpoitra@ndlegis.gov', 'https://ndlegis.gov/biography/duane-poitra'),
  ('bad72bec-b05e-4aab-91d3-85ebb023c7bb', 'Jay Fisher', 'ndlegis.gov/biography/jay-fisher, read 2026-12-28 (CA_0806)', NULL, 'jayfisher@ndlegis.gov', 'https://ndlegis.gov/biography/jay-fisher'),
  ('cc6f2f1a-ddf1-5b4f-bf30-9c6f7242d2d9', 'Lukas Arthur Maughan', 'ndlegis.gov/biography/lukas-arthur-maughan, read 2026-12-28 (CA_0806)', NULL, 'lmaughan@ndlegis.gov', 'https://ndlegis.gov/biography/lukas-arthur-maughan'),
  ('d022a889-8d86-5d74-9930-6f8f6197fabd', 'Roger Brabandt', 'ndlegis.gov/biography/roger-brabandt, read 2026-12-28 (CA_0806)', NULL, 'rbrabandt@ndlegis.gov', 'https://ndlegis.gov/biography/roger-brabandt'),
  ('e8c2611c-d6cf-5bb4-80eb-50e98bd12415', 'Mike Heger', 'ndlegis.gov/biography/mike-heger, read 2026-12-28 (CA_0806)', NULL, 'mheger@ndlegis.gov', 'https://ndlegis.gov/biography/mike-heger'),
  ('eb5adb0e-6248-5f2a-ad62-471df9f5a9fe', 'Brent Schwan', 'ndlegis.gov/biography/brent-schwan, read 2026-12-28 (CA_0806)', NULL, 'bschwan@ndlegis.gov', 'https://ndlegis.gov/biography/brent-schwan'),
  ('f688caa7-8ae7-420f-b7f2-333125752ea9', 'Mary Schneider', 'ndlegis.gov/biography/mary-schneider, read 2026-12-28 (CA_0806)', NULL, 'mschneider@ndlegis.gov', 'https://ndlegis.gov/biography/mary-schneider'),
  ('fdaa15ef-e8c5-5666-8449-bacceea296df', 'Laura Dronen', 'ndlegis.gov/biography/laura-dronen, read 2026-12-28 (CA_0806)', NULL, 'ldronen@ndlegis.gov', 'https://ndlegis.gov/biography/laura-dronen');

DO $$
DECLARE n int;
BEGIN
  SELECT count(DISTINCT c.pid) INTO n FROM _c c
    JOIN essentials.politicians p ON p.id = c.pid AND p.full_name = c.nm
    JOIN essentials.office_current_holder h ON h.politician_id = c.pid
    JOIN essentials.offices o ON o.id = h.office_id JOIN essentials.districts d ON d.id = o.district_id
   WHERE lower(d.state) = 'nd'
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_contacts x WHERE x.politician_id = c.pid)
     AND NOT EXISTS (SELECT 1 FROM essentials.addresses x WHERE x.politician_id = c.pid);
  IF n <> 30 THEN RAISE EXCEPTION 'CA_0806 P1: % of 30 people are seated in ND under this name with no contact or address yet', n; END IF;
END $$;

INSERT INTO essentials.politician_contacts (id, politician_id, source, email, phone, fax, contact_type, website_url, contact_synced_at)
SELECT gen_random_uuid(), pid, src, email, phone, NULL, 'office', web, now() FROM _c;


DO $$
DECLARE n int; ph int; em int; wb int;
BEGIN
  SELECT count(*), count(phone), count(email), count(website_url) INTO n, ph, em, wb FROM essentials.politician_contacts WHERE source LIKE '%(CA_0806)';
  IF (n, ph, em, wb) IS DISTINCT FROM (30, 0, 30, 30) THEN RAISE EXCEPTION 'CA_0806 V1: % contacts, % phones, % emails, % pages; expected 30, 0, 30, 30', n, ph, em, wb; END IF;
  RAISE NOTICE 'CA_0806: 30 contacts and 0 addresses added';
END $$;

COMMIT;
