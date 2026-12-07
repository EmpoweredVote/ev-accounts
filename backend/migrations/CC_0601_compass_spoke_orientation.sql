-- CC_0601_compass_spoke_orientation.sql
-- Per-user, per-topic compass spoke orientation (flipped or not), stored apart from answers.
--
-- Orientation used to live on inform.compass_responses.inverted. That column is dead data:
-- compass_responses is unique on (user_id, topic_id, season_id), so anything stored on an
-- answer row belongs to one season and is re-randomised at the next rollover. A spoke a user
-- flipped by hand would silently un-flip itself. Orientation is a standing setting, not an
-- answer, so it gets its own table.
--
-- SHAPE NOTES:
--
-- 🔴 THERE IS NO SEASON COLUMN, AND THAT IS THE POINT. Keyed on (owner_id, topic_id) alone, a
-- row survives every season rollover untouched. Adding season_id here would rebuild the exact
-- bug this table exists to fix.
--
-- THERE IS NO FK ON topic_id, matching 1849_compass_user_lenses.sql. A retired topic's
-- orientation row is harmless — nothing reads it — and a cascade from the topics table would
-- delete rows for a reason that has nothing to do with orientation. owner_id does cascade
-- from public.users: that row IS the user's data and goes when the user goes.
--
-- PROTECTION is NOT row level security. RLS is enabled here with no policies, but the
-- backend connects as ev_api, which bypasses it, so RLS protects nothing on the real path.
-- What protects the data is (1) the route's `WHERE owner_id = $1` predicate and (2) the
-- absence of any anon/authenticated grant, so PostgREST cannot reach the table. Only ev_api
-- is granted. Do not add a policy: it would imply a grant that deliberately does not exist.
--
-- The primary key on (owner_id, topic_id) is also the ON CONFLICT target for the upsert.
--
-- Additive + idempotent (safe to re-run).

create table if not exists inform.compass_spoke_orientation (
  owner_id   uuid        not null references public.users(id) on delete cascade,
  topic_id   uuid        not null,
  inverted   boolean     not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, topic_id)
);
create index if not exists compass_spoke_orientation_owner_idx
  on inform.compass_spoke_orientation (owner_id);
alter table inform.compass_spoke_orientation enable row level security;
grant select, insert, update, delete on inform.compass_spoke_orientation to ev_api;

comment on table inform.compass_spoke_orientation is
  'Per-user spoke orientation, deliberately season-less so a hand flip survives every season rollover. '
  'Server-only: protected by the route''s owner_id predicate and the absence of anon/authenticated grants, not by RLS (ev_api bypasses it); topic_id is intentionally un-FKd.';
