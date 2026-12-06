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
# Every run's output is appended to record-topics-runs.log in the current directory.
set -u
TARGET=${1:?usage: run-until.sh <bills> [wait-minutes]}
WAIT=$(( ${2:-30} * 60 ))
done_total=0
while [ "$done_total" -lt "$TARGET" ]; do
  left=$(( TARGET - done_total ))
  echo "[run-until] $(date '+%F %T') starting a run for up to $left bills ($done_total done so far)" | tee -a record-topics-runs.log
  out=$(RECORD_TOPICS_CALLER=cli RECORD_TOPICS_MODEL_PUBLISH=1 RECORD_TOPICS_MAX_MODEL_CALLS=$left \
        RECORD_TOPICS_CONCURRENCY=${RECORD_TOPICS_CONCURRENCY:-4} npx tsx scripts/record-topics/run.ts 2>&1)
  echo "$out" >> record-topics-runs.log
  last=$(echo "$out" | grep '^{' | tail -1)
  if [ -z "$last" ]; then echo "[run-until] run crashed; see record-topics-runs.log" | tee -a record-topics-runs.log; exit 1; fi
  by=$(echo "$last" | node -e "process.stdout.write(String(JSON.parse(require('fs').readFileSync(0,'utf8')).byModel))")
  limit=$(echo "$last" | node -e "process.stdout.write(JSON.parse(require('fs').readFileSync(0,'utf8')).usageLimit ? 'yes' : '')")
  done_total=$(( done_total + by ))
  echo "[run-until] $(date '+%F %T') run coded $by; total $done_total of $TARGET; limit hit: ${limit:-no}" | tee -a record-topics-runs.log
  if [ -n "$limit" ]; then sleep "$WAIT"; continue; fi
  if [ "$by" -eq 0 ]; then echo "[run-until] nothing left to code" | tee -a record-topics-runs.log; break; fi
done
echo "[run-until] $(date '+%F %T') finished: $done_total bills coded" | tee -a record-topics-runs.log
