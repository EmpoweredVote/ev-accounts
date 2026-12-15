#!/usr/bin/env bash
# Watch each gate of the Ellettsville council-seats migration fail, one tamper per run, on a scratch Postgres
# (fixture.sql), and the untampered file pass. Usage: PGHOST=<socket dir> PGPORT=<port> bash run.sh
# Each control names the gate it must fail on; a control that fails on another gate, or passes, is reported.
# When the Mac takes the slot, point mig= at backend/migrations/CA_NNNN_ellettsville_council_seats.sql.
set -uo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
mig="$here/../../../../migrations/CA_0741_ellettsville_council_seats.sql"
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

W2=c309930d-b795-45e8-9db0-2e6deabbebd3
W4=7616b007-4e0d-4617-a80f-037ad30fc55a
run "untampered"                           PASS  "" ""
run "P1 a sixth office on the district"     "P1:" "INSERT INTO essentials.offices (id, district_id, title) VALUES (gen_random_uuid(), 'cdd8f0ed-f579-4c5c-b65b-3a4398c6137a', 'Clerk-Treasurer')" ""
run "P1 Ward 4 already has a chamber"       "P1:" "UPDATE essentials.offices SET chamber_id = '22222222-2222-2222-2222-222222222222' WHERE id = '$W4'" ""
run "P2 Ward 3 chamber in another government" "P2:" "UPDATE essentials.chambers SET government_id = gen_random_uuid() WHERE id = '11eef2c3-f51e-4f72-9092-983a1adb5fdf'" ""
run "P2 a second office in the Ward 2 chamber" "P2:" "INSERT INTO essentials.offices (id, district_id, chamber_id, title) VALUES (gen_random_uuid(), '33333333-3333-3333-3333-333333333333', 'fc01b9d0-c45e-4dca-bb35-dd99917be421', 'stray')" ""
run "P3 Ward 2 term already dated"          "P3:" "UPDATE essentials.office_terms SET term_start = '2020-01-01', start_precision = 'year' WHERE office_id = '$W2'" ""
run "P4 Ward 4 term not the CA_0517 one"    "P4:" "UPDATE essentials.office_terms SET term_end = '2027-12-31' WHERE office_id = '$W4'" ""
run "P5 Ward 3 holder renamed"              "P5:" "UPDATE essentials.politicians SET full_name = 'Scott Oldam' WHERE id = 'b350d009-1533-4829-a88f-ac3387a43bb1'" ""
run "P6 Ward 4 already has a position"      "P6:" "UPDATE essentials.offices SET normalized_position_name = 'Town Council' WHERE id = '$W4'" ""
run "guard Sager dated after the 2026 election" "incumbency guard: 1 race row" "" "s/DATE '2020-01-01' AS start_123/DATE '2026-12-01' AS start_123/"
run "V1 Ward 3 not moved"                   "V1:" "" "s/ WHERE o.id = a.office_id AND o.chamber_id IS DISTINCT FROM k.chamber;/ WHERE o.id = a.office_id AND o.chamber_id IS DISTINCT FROM k.chamber AND a.ward <> 3;/"
run "V2 Ward 1 written at day precision"    "V2:" "" "s/SET term_start = k.start_123, start_precision = 'year'/SET term_start = k.start_123, start_precision = 'day'/"
run "V3 Ward 5 term closed by the write"    "V3:" "" "s/^-- V1-V6: the end state.\$/UPDATE essentials.office_terms SET term_end = DATE '2026-01-01' WHERE office_id = 'adccb33f-579b-4378-975a-c6762fd47eb0';\n-- V1-V6: the end state./"
run "V4 Ward 5 position not set"            "V4:" "" "s/ WHERE o.id = a.office_id AND a.ward >= 4 AND o.normalized_position_name IS NULL;/ WHERE o.id = a.office_id AND a.ward = 4 AND o.normalized_position_name IS NULL;/"
run "V5 an outside office moved into the chamber" "V5:" "" "s/^-- V1-V6: the end state.\$/UPDATE essentials.offices SET chamber_id = 'b7146e4d-eb32-4cca-aaca-d9e33206cdc9' WHERE id = '44444444-4444-4444-4444-444444444444';\n-- V1-V6: the end state./"
run "V6 an unrelated office loses its term" "V6:" "" "s/^-- V1-V6: the end state.\$/DELETE FROM essentials.office_terms WHERE office_id = '44444444-4444-4444-4444-444444444444';\n-- V1-V6: the end state./"
# Idempotence: the file run twice. The second run must refuse at P1 (offices have moved), changing nothing.
psql -q -U postgres -c "DROP DATABASE IF EXISTS ctl" -c "CREATE DATABASE ctl" >/dev/null 2>&1
psql -q -U postgres -d ctl -f "$here/fixture.sql" >/dev/null 2>&1
psql -q -U postgres -d ctl -v ON_ERROR_STOP=1 -f "$mig" >/dev/null 2>&1
second=$(psql -U postgres -d ctl -v ON_ERROR_STOP=1 -f "$mig" 2>&1)
if echo "$second" | grep -q 'ERROR:.*P1:'; then echo "ok    second run: refused at P1"; else echo "WRONG second run did not refuse at P1"; fails=$((fails+1)); fi
psql -q -U postgres -c "DROP DATABASE IF EXISTS ctl" >/dev/null 2>&1
rm -rf "$work"
echo "$fails wrong"
exit $((fails > 0))
