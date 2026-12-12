#!/usr/bin/env bash
# Watch each gate of the MCCSC term migration fail, one tamper per run, on a scratch Postgres (fixture.sql), and
# the untampered file pass. Usage: PGHOST=<socket dir> PGPORT=<port> bash run.sh
# Each control names the gate it must fail on; a control that fails on another gate, or passes, is reported.
set -uo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
mig="$here/../../../../migrations/CA_0737_mccsc_board_term_dates.sql"
work=$(mktemp -d)
fails=0

# run <name> <expected gate text or PASS> <fixture tamper SQL> <sed expression on the migration, or ''>
run() {
  local name=$1 want=$2 seed=$3 sedx=$4
  psql -q -U postgres -c "DROP DATABASE IF EXISTS ctl" -c "CREATE DATABASE ctl" >/dev/null 2>&1
  psql -q -U postgres -d ctl -v ON_ERROR_STOP=1 -f "$here/fixture.sql" >/dev/null 2>&1 || { echo "FIXTURE FAILED: $name"; fails=$((fails+1)); return; }
  [ -n "$seed" ] && psql -q -U postgres -d ctl -v ON_ERROR_STOP=1 -c "$seed" >/dev/null
  cp "$mig" "$work/m.sql"
  if [ -n "$sedx" ]; then
    sed -i "$sedx" "$work/m.sql"
    # A tamper that did not apply proves nothing: require the file to differ.
    if cmp -s "$mig" "$work/m.sql"; then echo "TAMPER DID NOT APPLY: $name"; fails=$((fails+1)); return; fi
  fi
  local out; out=$(psql -U postgres -d ctl -v ON_ERROR_STOP=1 -f "$work/m.sql" 2>&1); local rc=$?
  if [ "$want" = PASS ]; then
    if [ $rc -eq 0 ]; then echo "ok    $name: passed"; else echo "WRONG $name: expected a pass"; echo "$out" | grep -E 'ERROR|NOTICE' ; fails=$((fails+1)); fi
  else
    local err; err=$(echo "$out" | grep -m1 'ERROR' | cut -c1-160)
    if [ $rc -ne 0 ] && echo "$out" | grep -q "ERROR:.*$want"; then echo "ok    $name: failed on $want"; else echo "WRONG $name: expected $want, got rc=$rc ${err:-no error}"; fails=$((fails+1)); fi
  fi
  [ "$want" = PASS ] && echo "$out" | grep -E 'NOTICE' | sed 's/^/      /'
}

D7=d3e11729-0df8-424a-a777-d4bf655a0e84
run "untampered"                        PASS ""  ""
run "P1 one seat in another chamber"     "P1:" "UPDATE essentials.offices SET chamber_id = '22222222-2222-2222-2222-222222222222' WHERE id = 'a8fb059c-7060-47f2-9268-1e9071e437f6'" ""
run "P2 one term already dated"         "P2:" "UPDATE essentials.office_terms SET term_start = '2023-01-01', start_precision = 'day' WHERE office_id = 'a8fb059c-7060-47f2-9268-1e9071e437f6'" ""
run "P3 D7 holder still named Shurr"    "P3:" "UPDATE essentials.politicians SET full_name = 'Brandon Shurr' WHERE id = 'b3799cb0-d361-4405-b82e-59031c5ffe73'" ""
run "P4 D2 lost its position name"      "P4:" "UPDATE essentials.offices SET normalized_position_name = NULL WHERE id = 'c64405e2-814c-4ec0-8fc2-2285c5974b54'" ""
run "P5 a Shurr row exists"             "P5:" "INSERT INTO essentials.politicians (id, full_name, last_name) VALUES (gen_random_uuid(), 'Brandon Shurr', 'Shurr')" ""
run "guard Wyatt dated after the 2026 election" "incumbency guard: 1 race row" "" "0,/('D1', '8a8393ca-57af-46ce-b13e-d3e936640b85', '760e1b7d-022c-4c70-b605-07b6fea2384b', 'Erin Wyatt', DATE '2023-01-01'/s//('D1', '8a8393ca-57af-46ce-b13e-d3e936640b85', '760e1b7d-022c-4c70-b605-07b6fea2384b', 'Erin Wyatt', DATE '2026-12-01'/"
run "V1 D6 left undated"                "V1:" "" "s/ WHERE t.office_id = a.office_id AND t.politician_id = a.pid AND t.term_start IS NULL;/ WHERE t.office_id = a.office_id AND t.politician_id = a.pid AND t.term_start IS NULL AND a.seat <> 'D6';/"
run "V2 Shurr's term not marked resigned" "V2:" "" "s/'day', 'elected', 'resigned', k.shurr_src/'day', 'elected', 'unknown', k.shurr_src/"
run "V3 Jester dated in the future"     "V3:" "" "s/'Aja Jester', DATE '2025-04-22'/'Aja Jester', DATE '2027-04-22'/"
run "V4 Shurr written as Branson"       "V4:" "" "s/SELECT k.shurr, 'Brandon Shurr', 'Brandon', 'Shurr'/SELECT k.shurr, 'Branson Shurr', 'Branson', 'Shurr'/"
run "V5 D3 position name not set"       "V5:" "" "s/ WHERE o.id = a.office_id AND a.seat IN ('D1','D3','D7') AND coalesce/ WHERE o.id = a.office_id AND a.seat IN ('D1','D7') AND coalesce/"
run "V6 an unrelated office loses its term" "V6:" "" "s/^-- V1-V6: the end state.$/DELETE FROM essentials.office_terms WHERE office_id = '44444444-4444-4444-4444-444444444444';\n-- V1-V6: the end state./"
# Idempotence: the file run twice. The second run must refuse at P2 (terms are dated now), changing nothing.
psql -q -U postgres -c "DROP DATABASE IF EXISTS ctl" -c "CREATE DATABASE ctl" >/dev/null 2>&1
psql -q -U postgres -d ctl -f "$here/fixture.sql" >/dev/null 2>&1
psql -q -U postgres -d ctl -v ON_ERROR_STOP=1 -f "$mig" >/dev/null 2>&1
second=$(psql -U postgres -d ctl -v ON_ERROR_STOP=1 -f "$mig" 2>&1)
if echo "$second" | grep -q 'ERROR:.*P2:'; then echo "ok    second run: refused at P2"; else echo "WRONG second run did not refuse at P2"; fails=$((fails+1)); fi
psql -q -U postgres -c "DROP DATABASE IF EXISTS ctl" >/dev/null 2>&1
rm -rf "$work"
echo "$fails wrong"
exit $((fails > 0))
