-- A minimal copy of the tables and views the MCCSC term migration reads and writes, seeded with what Chris's
-- production lookup of 2026-12-12 printed (PR #2220). NOT the production schema: columns the migration does not
-- touch are left out, and office_terms / the views copy 1458 and 1462. For watching the migration's gates fail
-- (run.sh), never for deciding whether it is right: the Mac dry run against production is that.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE SCHEMA essentials;
CREATE TABLE essentials.chambers (id uuid PRIMARY KEY, slug text NOT NULL);
CREATE TABLE essentials.districts (id uuid PRIMARY KEY, geo_id text);
CREATE TABLE essentials.offices (
  id uuid PRIMARY KEY, district_id uuid, chamber_id uuid, title text, normalized_position_name text,
  is_vacant boolean NOT NULL DEFAULT false, vacant_since timestamptz);
CREATE TABLE essentials.politicians (
  id uuid PRIMARY KEY, full_name text, first_name text, last_name text, is_active boolean, source text, data_source text,
  external_id text);
CREATE TABLE essentials.office_terms (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  office_id       uuid NOT NULL REFERENCES essentials.offices(id) ON DELETE CASCADE,
  politician_id   uuid          REFERENCES essentials.politicians(id),
  term_start      date,
  term_end        date,
  start_precision text NOT NULL DEFAULT 'day' CHECK (start_precision IN ('day','month','year','unknown')),
  how_started     text CHECK (how_started IN ('elected','appointed','succeeded','redistricted','unknown')),
  how_ended       text CHECK (how_ended IN ('term_expired','resigned','defeated','retired','died','recalled','removed','redistricted','unknown')),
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

INSERT INTO essentials.chambers VALUES ('11111111-1111-1111-1111-111111111111', 'monroe-county-community-school-corporation'),
                                       ('22222222-2222-2222-2222-222222222222', 'some-other-chamber');
INSERT INTO essentials.districts VALUES ('9bdc2b0f-6e27-4480-854b-be820d99013a', '1800630'), ('33333333-3333-3333-3333-333333333333', 'x');
INSERT INTO essentials.offices (id, district_id, chamber_id, title, normalized_position_name) VALUES
  ('8a8393ca-57af-46ce-b13e-d3e936640b85', '9bdc2b0f-6e27-4480-854b-be820d99013a', '11111111-1111-1111-1111-111111111111', 'District 1', NULL),
  ('c64405e2-814c-4ec0-8fc2-2285c5974b54', '9bdc2b0f-6e27-4480-854b-be820d99013a', '11111111-1111-1111-1111-111111111111', 'District 2', 'Local School Board'),
  ('a8fb059c-7060-47f2-9268-1e9071e437f6', '9bdc2b0f-6e27-4480-854b-be820d99013a', '11111111-1111-1111-1111-111111111111', 'District 3', ''),
  ('ad1ec584-a73c-4b02-bebc-eef60448d86a', '9bdc2b0f-6e27-4480-854b-be820d99013a', '11111111-1111-1111-1111-111111111111', 'District 4', 'Local School Board'),
  ('677b48eb-5b51-4d00-b2c2-6dbf94cf34b3', '9bdc2b0f-6e27-4480-854b-be820d99013a', '11111111-1111-1111-1111-111111111111', 'District 5', 'Local School Board'),
  ('0e6e40f2-0aab-457f-b5b7-723fa24ad3ce', '9bdc2b0f-6e27-4480-854b-be820d99013a', '11111111-1111-1111-1111-111111111111', 'District 6', 'Local School Board'),
  ('d3e11729-0df8-424a-a777-d4bf655a0e84', '9bdc2b0f-6e27-4480-854b-be820d99013a', '11111111-1111-1111-1111-111111111111', 'District 7', NULL),
  ('44444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'Unrelated seat', 'X');
INSERT INTO essentials.politicians (id, full_name, last_name, external_id) VALUES
  ('760e1b7d-022c-4c70-b605-07b6fea2384b', 'Erin Wyatt', 'Wyatt', NULL),
  ('2bf43cdc-5580-4288-ad1e-2c2bd1d40511', 'April Hennessey', 'Hennessey', NULL),
  ('556a7d23-3acb-4068-a7bc-cecf5194296c', 'Ashley Pirani', 'Pirani', NULL),
  ('a167974b-4419-4346-acfb-606842ed963d', 'Tiana Williams Iruoje', 'Iruoje', NULL),
  ('e0714c0f-5691-4f55-99b0-8ca5f72777ab', 'Erin Cooperman', 'Cooperman', NULL),
  ('c062b964-c7bb-4258-8b3f-462f4d5527ae', 'Ross Grimes', 'Grimes', NULL),
  ('b3799cb0-d361-4405-b82e-59031c5ffe73', 'Aja Jester', 'Jester', '437675'),
  ('55555555-5555-5555-5555-555555555555', 'Unrelated Person', 'Person', NULL),
  ('66666666-6666-6666-6666-666666666666', 'A Challenger', 'Challenger', NULL);
INSERT INTO essentials.office_terms (office_id, politician_id, term_start, start_precision, how_started, source)
SELECT o.id, p.id, NULL, 'unknown', 'unknown', 'CA_0286 backfill' FROM (VALUES
  ('8a8393ca-57af-46ce-b13e-d3e936640b85'::uuid, '760e1b7d-022c-4c70-b605-07b6fea2384b'::uuid),
  ('c64405e2-814c-4ec0-8fc2-2285c5974b54', '2bf43cdc-5580-4288-ad1e-2c2bd1d40511'),
  ('a8fb059c-7060-47f2-9268-1e9071e437f6', '556a7d23-3acb-4068-a7bc-cecf5194296c'),
  ('ad1ec584-a73c-4b02-bebc-eef60448d86a', 'a167974b-4419-4346-acfb-606842ed963d'),
  ('677b48eb-5b51-4d00-b2c2-6dbf94cf34b3', 'e0714c0f-5691-4f55-99b0-8ca5f72777ab'),
  ('0e6e40f2-0aab-457f-b5b7-723fa24ad3ce', 'c062b964-c7bb-4258-8b3f-462f4d5527ae'),
  ('d3e11729-0df8-424a-a777-d4bf655a0e84', 'b3799cb0-d361-4405-b82e-59031c5ffe73'),
  ('44444444-4444-4444-4444-444444444444', '55555555-5555-5555-5555-555555555555')) v(oid, pid)
  JOIN essentials.offices o ON o.id = v.oid JOIN essentials.politicians p ON p.id = v.pid;
-- One race in the incumbency guard's one-year window: District 1 on 2026-11-03, Wyatt the incumbent.
INSERT INTO essentials.elections VALUES ('77777777-7777-7777-7777-777777777777', DATE '2026-11-03');
INSERT INTO essentials.races VALUES ('88888888-8888-8888-8888-888888888888', '77777777-7777-7777-7777-777777777777', '8a8393ca-57af-46ce-b13e-d3e936640b85', 1);
INSERT INTO essentials.race_candidates (race_id, politician_id, is_incumbent) VALUES
  ('88888888-8888-8888-8888-888888888888', '760e1b7d-022c-4c70-b605-07b6fea2384b', true),
  ('88888888-8888-8888-8888-888888888888', '66666666-6666-6666-6666-666666666666', false);
