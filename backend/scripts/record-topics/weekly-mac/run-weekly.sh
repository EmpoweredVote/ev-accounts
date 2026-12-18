#!/bin/bash
# Weekly record-topics run on Chris Andrews' Mac (launchd: vote.empowered.record-topics).
# Codes queued bills with Haiku via the claude-ev CLI login. Local-only; not in git.
# Runs from a standalone clone (launchd TCC cannot read ~/Documents git).
set -u
ROOT="$HOME/ev-record-topics"
CK="$ROOT/checkout"
LOG="$ROOT/weekly.log"
export PATH="/opt/homebrew/bin:$HOME/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export CLAUDE_CONFIG_DIR="$HOME/.claude-ev"
# 100,000 (was 20,000): the bill-history backfill queues every old bill it loads (task 1.4, ~1 state a day,
# up to ~100k bills a week). At ~18,900 bills an hour that is a run of up to ~5 h; the queue then drains each week,
# inside job-health's 9-day queue-age alert.
MAX_BILLS="${MAX_BILLS:-100000}"
note() { echo "[weekly] $(date '+%F %T') $*" | tee -a "$LOG"; }
alert() { osascript -e "display notification \"$1\" with title \"record-topics\"" >/dev/null 2>&1 || true; }

note "start"
cd "$CK" || { note "no checkout"; alert "weekly run: checkout missing"; exit 1; }
before=$(git rev-parse HEAD:backend/package-lock.json)
git pull -q --ff-only origin master || { note "git pull failed; running the code already here"; }
after=$(git rev-parse HEAD:backend/package-lock.json)
cd backend
if [ "$before" != "$after" ]; then note "lockfile changed; npm ci"; npm ci --silent >>"$LOG" 2>&1 || { note "npm ci failed"; alert "weekly run: npm ci failed"; exit 1; }; fi

# Check the database login before the run. This clone has its own backend/.env, and a Supabase password reset
# rotates `postgres` without touching it: the 2026-12-13 run died in 10 s on 28P01 and nobody saw it for 9 days.
pre=$(npx tsx scripts/record-topics/queue-count.mts 2>&1)
if ! echo "$pre" | grep -q '"n":'; then
  if echo "$pre" | grep -qE '28P01|password authentication failed'; then
    msg="DB password changed - refresh .env: cp <ev-accounts>/backend/.env $CK/backend/.env"
  else
    msg="cannot read the queue; see $LOG"
  fi
  echo "$pre" | grep -E "Error|code:" | head -4 >>"$LOG"
  note "precheck failed: $msg"; alert "weekly run: $msg"; exit 1
fi
note "precheck ok; queue $(echo "$pre" | tail -1)"

caffeinate -i bash scripts/record-topics/run-until.sh "$MAX_BILLS" 30 >>"$LOG" 2>&1
rc=$?
q=$(npx tsx scripts/record-topics/queue-count.mts 2>>"$LOG" | tail -1)
coded=$(grep 'finished:' record-topics-runs.log | tail -1 | sed 's/.*finished: //')
note "done rc=$rc; $coded; queue now $q"
n=$(echo "$q" | sed -n 's/.*"n":\([0-9]*\).*/\1/p')
if [ "$rc" -ne 0 ] || [ -z "$n" ] || [ "$n" -gt 0 ]; then alert "weekly run: rc=$rc, queue left ${n:-unknown}. See ~/ev-record-topics/weekly.log"; fi
exit $rc
