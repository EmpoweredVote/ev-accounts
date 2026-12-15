-- A minimal copy of the tables and views the Ellettsville council-seats migration reads and writes, seeded with what
-- Chris's production lookup of 2026-12-13 printed (PR #2243). NOT the production schema: columns the migration does
-- not touch are left out, and office_terms / the views copy 1458 and 1462 as the MCCSC fixture does. For watching
-- the migration's gates fail (run.sh), never for deciding whether it is right: the Mac dry run against production is.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE SCHEMA essentials;
CREATE TABLE essentials.chambers (id uuid PRIMARY KEY, slug text NOT NULL, name text, official_count int, government_id uuid);
CREATE TABLE essentials.offices (
  id uuid PRIMARY KEY, district_id uuid, chamber_id uuid, title text, normalized_position_name text,
  is_vacant boolean NOT NULL DEFAULT false, vacant_since timestamptz);
CREATE TABLE essentials.politicians (id uuid PRIMARY KEY, full_name text, last_name text);
CREATE TABLE essentials.office_terms (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  office_id       uuid NOT NULL REFERENCES essentials.offices(id) ON DELETE CASCADE,
  politician_id   uuid          REFERENCES essentials.politicians(id),
  term_start      date,
  term_end        date,
  start_precision text NOT NULL DEFAULT 'day' CHECK (start_precision IN ('day','month','year','unknown')),
  how_started     text CHECK (how_started IN ('elected','appointed','succeeded','redistricted','unknown')),
  how_ended       text,
  source          text NOT NULL,
  CONSTRAINT office_terms_dates_sane CHECK (term_start IS NULL OR term_end IS NULL OR term_end >= term_start),
  CONSTRAINT office_terms_no_overlap EXCLUDE USING gist (office_id WITH =, daterange(term_start, term_end, '[]') WITH &&));
CREATE VIEW essentials.current_office_holders AS
SELECT office_id, politician_id, term_start, term_end, how_started, start_precision FROM essentials.office_terms
 WHERE (term_start IS NULL OR term_start <= CURRENT_DATE) AND (term_end IS NULL OR term_end >= CURRENT_DATE);
CREATE VIEW essentials.office_current_holder AS
SELECT o.id AS office_id, coh.politician_id, coh.term_start, coh.term_end, coh.how_started, (coh.office_id IS NOT NULL) AS from_office_terms
  FROM essentials.offices o LEFT JOIN essentials.current_office_holders coh ON coh.office_id = o.id;
CREATE VIEW essentials.offices_missing_terms AS
SELECT o.id AS office_id, o.title, o.is_vacant FROM essentials.offices o
 WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms t WHERE t.office_id = o.id);
CREATE TABLE essentials.elections (id uuid PRIMARY KEY, election_date date NOT NULL);
CREATE TABLE essentials.races (id uuid PRIMARY KEY, election_id uuid, office_id uuid, seats int NOT NULL DEFAULT 1);
CREATE TABLE essentials.race_candidates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), race_id uuid, politician_id uuid, is_incumbent boolean);

INSERT INTO essentials.chambers VALUES
  ('b7146e4d-eb32-4cca-aaca-d9e33206cdc9', 'ellettsville-town-council', 'Ellettsville Town Council - Ward 1', 0, '99999999-9999-9999-9999-999999999999'),
  ('fc01b9d0-c45e-4dca-bb35-dd99917be421', 'ellettsville-town-council', 'Ellettsville Town Council - Ward 2', 0, '99999999-9999-9999-9999-999999999999'),
  ('11eef2c3-f51e-4f72-9092-983a1adb5fdf', 'ellettsville-town-council', 'Ellettsville Town Council - Ward 3', 0, '99999999-9999-9999-9999-999999999999'),
  ('22222222-2222-2222-2222-222222222222', 'some-other-chamber', 'Other', 3, NULL);
INSERT INTO essentials.offices (id, district_id, chamber_id, title, normalized_position_name) VALUES
  ('4811f04a-acc0-4345-85a7-5dce621025be', 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a', 'b7146e4d-eb32-4cca-aaca-d9e33206cdc9', 'Ellettsville Town Council - Ward 1', 'City Legislature'),
  ('c309930d-b795-45e8-9db0-2e6deabbebd3', 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a', 'fc01b9d0-c45e-4dca-bb35-dd99917be421', 'Ellettsville Town Council - Ward 2', 'City Legislature'),
  ('2494f42e-e58f-4411-8553-171788be9dc1', 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a', '11eef2c3-f51e-4f72-9092-983a1adb5fdf', 'Ellettsville Town Council - Ward 3', 'City Legislature'),
  ('7616b007-4e0d-4617-a80f-037ad30fc55a', 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a', NULL, 'Ellettsville Town Council Ward 4', NULL),
  ('adccb33f-579b-4378-975a-c6762fd47eb0', 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a', NULL, 'Ellettsville Town Council Ward 5', NULL),
  ('44444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'Unrelated seat', 'Town Board');
INSERT INTO essentials.politicians VALUES
  ('b5b48d65-8a25-4c46-a993-22372d549cc5', 'Trevor Sager', 'Sager'),
  ('039e82de-035e-4dd3-a700-fe1959e9b447', 'William Ellis', 'Ellis'),
  ('b350d009-1533-4829-a88f-ac3387a43bb1', 'Scott Oldham', 'Oldham'),
  ('7a4f6799-02c2-495b-9138-c9efca56f221', 'Dan Swafford', 'Swafford'),
  ('e2dd5485-59e2-4c95-8b87-15b2b03c534c', 'Pam Samples', 'Samples'),
  ('36564d09-119c-4a1b-bf00-559343f34bfa', 'Andrew Henry', 'Henry'),
  ('55555555-5555-5555-5555-555555555555', 'Unrelated Person', 'Person');
INSERT INTO essentials.office_terms (office_id, politician_id, term_start, term_end, start_precision, how_started, source) VALUES
  ('4811f04a-acc0-4345-85a7-5dce621025be', 'b5b48d65-8a25-4c46-a993-22372d549cc5', NULL, NULL, 'unknown', 'unknown', 'ballotready'),
  ('c309930d-b795-45e8-9db0-2e6deabbebd3', '039e82de-035e-4dd3-a700-fe1959e9b447', NULL, NULL, 'unknown', 'unknown', 'ballotready'),
  ('2494f42e-e58f-4411-8553-171788be9dc1', 'b350d009-1533-4829-a88f-ac3387a43bb1', NULL, NULL, 'unknown', 'unknown', 'ballotready'),
  ('7616b007-4e0d-4617-a80f-037ad30fc55a', '7a4f6799-02c2-495b-9138-c9efca56f221', '2023-01-01', '2026-12-31', 'day', 'elected', 'CA_0517'),
  ('adccb33f-579b-4378-975a-c6762fd47eb0', 'e2dd5485-59e2-4c95-8b87-15b2b03c534c', '2023-01-01', '2026-12-31', 'day', 'elected', 'CA_0517'),
  ('44444444-4444-4444-4444-444444444444', '55555555-5555-5555-5555-555555555555', '2020-01-01', NULL, 'day', 'elected', 'x');
-- The Ward 4 race of 2026-11-03 as the lookup read it (Henry, not incumbent), plus a planted row for Sager in a race
-- on his own seat dated 2026-11-03 and stored incumbent=true, so the incumbency guard's scope is not empty and a
-- tamper that moves his start past that day has something to contradict.
INSERT INTO essentials.elections VALUES ('77777777-7777-7777-7777-777777777777', DATE '2026-11-03');
INSERT INTO essentials.races VALUES
  ('88888888-8888-8888-8888-888888888888', '77777777-7777-7777-7777-777777777777', '7616b007-4e0d-4617-a80f-037ad30fc55a', 1),
  ('88888888-8888-8888-8888-888888888889', '77777777-7777-7777-7777-777777777777', '4811f04a-acc0-4345-85a7-5dce621025be', 1);
INSERT INTO essentials.race_candidates (race_id, politician_id, is_incumbent) VALUES
  ('88888888-8888-8888-8888-888888888888', '36564d09-119c-4a1b-bf00-559343f34bfa', false),
  ('88888888-8888-8888-8888-888888888889', 'b5b48d65-8a25-4c46-a993-22372d549cc5', true);
