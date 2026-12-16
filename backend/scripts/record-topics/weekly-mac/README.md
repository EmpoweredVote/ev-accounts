# Weekly record-topics run on the operator's Mac

Render's `record-topics` step runs with `RECORD_TOPICS_MAX_MODEL_CALLS=0`, so new and changed bills wait in
`essentials.bill_topic_queue`. Model work uses the Claude subscription through the local CLI (ruling 2026-11-29/30),
so this run lives on the Mac that holds the `claude-ev` login. These are copies of the installed files.

- `run-weekly.sh` → `~/ev-record-topics/run-weekly.sh`. Pulls master in a standalone clone, runs `../run-until.sh 100000`
  under `caffeinate`, logs to `~/ev-record-topics/weekly.log`, and sends a macOS notification if it fails or leaves
  bills queued. `CLAUDE_CONFIG_DIR=$HOME/.claude-ev` is set here only, never in code.
- `vote.empowered.record-topics.plist` → `~/Library/LaunchAgents/`. Sundays 18:00 local; a missed slot runs on wake.
  Load: `launchctl bootstrap gui/$(id -u) <plist>`. Run now: `launchctl kickstart gui/$(id -u)/vote.empowered.record-topics`.

Setup: `git clone --depth 1 <repo> ~/ev-record-topics/checkout`, `npm ci` in `backend/`, copy `backend/.env` in.
Run from a standalone clone, not a worktree and not `~/Documents` (launchd cannot read it).

🔴 **After a database password reset, copy `backend/.env` into the clone again.** The clone's `.env` is a copy, so a
Supabase reset of `postgres` leaves it on the old password. The 2026-12-13 run died in 10 s on `28P01` and job-health's
9-day queue alert found it on 2026-12-16 (~432k bills waiting). Refresh and prove it:
`cp <ev-accounts>/backend/.env ~/ev-record-topics/checkout/backend/.env`, then `cmp` the two and run
`npx tsx scripts/record-topics/queue-count.mts` in the clone's `backend/` (expect `{"n":…}`). Since then `run-weekly.sh`
checks the login before the run and names this fix in its notification and log.

Proven 2026-12-02: one re-queued bill (`reread:weekly-run-proof`) was coded by a launchd run, queue 1 → 0.
Open: `job-health` check for a queue older than 9 days; a `pmset` wake before the run; `pg_stat_statements` check
after the first Sunday run.

Bill-history backfill (task 1.4, 2026-12-05): the Open States importer queues every bill it loads (reason
`openstates-backfill`), so a Phase 4 week can add up to ~100k bills. The cap went from 20,000 to 100,000 for that.
🔴 The launchd job runs the INSTALLED copy, not the clone's: after this file changes, copy it to
`~/ev-record-topics/run-weekly.sh` again. To code a big load at once instead of waiting for Sunday:
`cd ~/ev-record-topics/checkout/backend && CLAUDE_CONFIG_DIR=$HOME/.claude-ev caffeinate -i bash scripts/record-topics/run-until.sh 200000`.
