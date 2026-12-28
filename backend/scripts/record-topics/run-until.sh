#!/usr/bin/env bash
# Run the record-topics job through the local Claude Code CLI until TARGET bills are model-coded or the queue is
# empty, waiting out the plan's usage limit between runs (the job stops cleanly at the limit; see cliCall.ts).
#
#   cd backend && caffeinate -i bash scripts/record-topics/run-until.sh 50000 [wait-minutes, default 30]
#
# It calls the plain `claude` CLI, logged in as whatever CLAUDE_CONFIG_DIR points at (the default login if unset).
# Federal bills only (ruling 2026-12-01):
#   RECORD_TOPICS_JURISDICTIONS=federal caffeinate -i bash scripts/record-topics/run-until.sh 180000
# (Chris Andrews' machine adds CLAUDE_CONFIG_DIR=$HOME/.claude-ev to use his claude-ev login; elsewhere leave it unset.)
#
# Every run's output is appended to record-topics-runs.log in the current directory, as it is written (so a run that
# is stopped or crashes keeps its lines).
#
# A run that crashes (no result line) is started again after RUN_UNTIL_CRASH_WAIT seconds (default 120), up to
# RUN_UNTIL_MAX_CRASHES in a row (default 5); a run that finishes resets the count. Coded bills leave the queue as each
# page is written, so a restart loses at most the page in hand. A wrong database password (28P01) is not retried: it
# does not heal by waiting (refresh backend/.env; see weekly-mac/README.md). The 2026-12-16 catch-up died after ~5 h on
# one network drop (EADDRNOTAVAIL, then a connection timeout) and sat idle until someone looked.
set -u
TARGET=${1:?usage: run-until.sh <bills> [wait-minutes]}
WAIT=$(( ${2:-30} * 60 ))
CRASH_WAIT=${RUN_UNTIL_CRASH_WAIT:-120}
MAX_CRASHES=${RUN_UNTIL_MAX_CRASHES:-5}
LOGF=record-topics-runs.log
done_total=0
crashes=0
runout=$(mktemp -t record-topics-run)
trap 'rm -f "$runout"' EXIT
while [ "$done_total" -lt "$TARGET" ]; do
  left=$(( TARGET - done_total ))
  echo "[run-until] $(date '+%F %T') starting a run for up to $left bills ($done_total done so far)" | tee -a "$LOGF"
  RECORD_TOPICS_CALLER=cli RECORD_TOPICS_MODEL_PUBLISH=1 RECORD_TOPICS_MAX_MODEL_CALLS=$left \
    RECORD_TOPICS_CONCURRENCY=${RECORD_TOPICS_CONCURRENCY:-4} npx tsx scripts/record-topics/run.ts 2>&1 \
    | tee -a "$LOGF" > "$runout"
  last=$(grep '^{' "$runout" | tail -1)
  if [ -z "$last" ]; then
    crashes=$(( crashes + 1 ))
    if grep -qE '28P01|password authentication failed' "$runout"; then
      echo "[run-until] run crashed: database password refused (28P01); not retrying. Refresh backend/.env." | tee -a "$LOGF"; exit 1
    fi
    if [ "$crashes" -ge "$MAX_CRASHES" ]; then
      echo "[run-until] run crashed $crashes times in a row; giving up. See $LOGF" | tee -a "$LOGF"; exit 1
    fi
    echo "[run-until] $(date '+%F %T') run crashed ($crashes in a row); retrying in ${CRASH_WAIT}s" | tee -a "$LOGF"
    sleep "$CRASH_WAIT"; continue
  fi
  crashes=0
  by=$(echo "$last" | node -e "process.stdout.write(String(JSON.parse(require('fs').readFileSync(0,'utf8')).byModel))")
  limit=$(echo "$last" | node -e "process.stdout.write(JSON.parse(require('fs').readFileSync(0,'utf8')).usageLimit ? 'yes' : '')")
  done_total=$(( done_total + by ))
  echo "[run-until] $(date '+%F %T') run coded $by; total $done_total of $TARGET; limit hit: ${limit:-no}" | tee -a "$LOGF"
  if [ -n "$limit" ]; then sleep "$WAIT"; continue; fi
  if [ "$by" -eq 0 ]; then echo "[run-until] nothing left to code" | tee -a "$LOGF"; break; fi
done
echo "[run-until] $(date '+%F %T') finished: $done_total bills coded" | tee -a "$LOGF"
