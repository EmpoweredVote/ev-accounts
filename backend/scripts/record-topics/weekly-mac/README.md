# Weekly record-topics run on the operator's Mac

Render's `record-topics` step runs with `RECORD_TOPICS_MAX_MODEL_CALLS=0`, so new and changed bills wait in
`essentials.bill_topic_queue`. Model work uses the Claude subscription through the local CLI (ruling 2026-11-29/30),
so this run lives on the Mac that holds the `claude-ev` login. These are copies of the installed files.

- `run-weekly.sh` → `~/ev-record-topics/run-weekly.sh`. Pulls master in a standalone clone, runs `../run-until.sh 20000`
  under `caffeinate`, logs to `~/ev-record-topics/weekly.log`, and sends a macOS notification if it fails or leaves
  bills queued. `CLAUDE_CONFIG_DIR=$HOME/.claude-ev` is set here only, never in code.
- `vote.empowered.record-topics.plist` → `~/Library/LaunchAgents/`. Sundays 18:00 local; a missed slot runs on wake.
  Load: `launchctl bootstrap gui/$(id -u) <plist>`. Run now: `launchctl kickstart gui/$(id -u)/vote.empowered.record-topics`.

Setup: `git clone --depth 1 <repo> ~/ev-record-topics/checkout`, `npm ci` in `backend/`, copy `backend/.env` in.
Run from a standalone clone, not a worktree and not `~/Documents` (launchd cannot read it).

Proven 2026-12-02: one re-queued bill (`reread:weekly-run-proof`) was coded by a launchd run, queue 1 → 0.
Open: `job-health` check for a queue older than 9 days; a `pmset` wake before the run; `pg_stat_statements` check
after the first Sunday run.
