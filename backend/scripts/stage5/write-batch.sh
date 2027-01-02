#!/bin/zsh
# write-batch — run topic:stage5-write for one batch, leaving out its held and moved people (STAGE5 step 7).
#
#   zsh scripts/stage5/write-batch.sh <stage5 dir> <batch dir> <topic> <units> [N]    # dry run N (default 0)
#   zsh scripts/stage5/write-batch.sh <stage5 dir> <batch dir> <topic> <units> apply  # 🛑 only after the runner's yes
#
# Writes <batch>/skip-ids.txt (every id in <batch>/held.txt and <batch>/moved.txt, either may be absent, and every person
# a one-person seat case holds: one_person.py held; exit 6 when that file cannot be read) and passes it
# to the writer as --skip-ids, so those people are left out without touching <stage5>/codes. (Until 2026-11-12 their
# code files were moved aside and back, which a session's permission check refused in mo-01, and which another
# session's run could catch half done.) Runs the writer from this worktree's backend (its .env must link to
# ev-accounts/backend/.env). A dry run writes <batch>/research-stage5-N.csv and dry-run-N.txt; apply writes
# stage5-write-apply.txt. Exit 3 with "WROTE" in the apply output is fine. Every run also writes
# <batch>/pids-write.txt (pids.txt minus held and moved ids), the list readback.ts reads after the write. The writer gets it
# as --batch-ids: a person coded in the unit after moved.txt was made is named in a dry run, and stops an apply.
set -u
S=${1:?stage5 dir}; W=${2:?batch dir}; T=${3:?topic}; U=${4:?units, e.g. state:in}; M=${5:-0}
BACKEND=${0:A:h:h:h}
# One-person seat cases (spec 6.4): every person the hold keeps out (one_person.py held) is skipped too, even with a
# code file on disk. An unreadable cases or release file stops the write.
if ! oneperson=$(python3 -I ${0:A:h}/one_person.py held --stage5 $S); then
  print -u2 "REFUSED: one-person cases could not be read (one_person.py held, above); nothing written. Fix $S/one-person-cases.tsv or one-person-released.tsv."
  exit 6
fi
ids=( ${(f)"$( { cat $W/held.txt $W/moved.txt 2>/dev/null; print -r -- $oneperson | cut -f1; } | sed '/^[[:space:]]*$/d' | sort -u)"} )
print -l -- $ids > $W/skip-ids.txt
if [[ -f $W/pids.txt ]]; then
  if (( ${#ids} )); then grep -vxF -f $W/skip-ids.txt $W/pids.txt > $W/pids-write.txt; else cp $W/pids.txt $W/pids-write.txt; fi
fi
cd $BACKEND
export ADMIN_INGEST_TOKEN=placeholder
# LegiScan from the datasets on disk when the unit's state has them (as run_recipe.py does; _onfile.py). The live API
# only with the runner's yes: LEGISCAN_LIVE=1.
if [[ -z ${LEGISCAN_DATASETS:-} && ${LEGISCAN_LIVE:-} != 1 && $U == state:* ]]; then
  ST=${(U)U#state:}
  # Through the one door: a session that is not on this computer comes back first. A stop here writes nothing.
  if ! have=$(python3 -I ${0:A:h}/_onfile.py ${S:A} $ST); then
    print -u2 "REFUSED: a stored session of $ST could not be brought back (above); nothing written."; exit 7
  fi
  if [[ -n $have ]]; then
    export LEGISCAN_DATASETS=${S:A}/legiscan/ds LEGISCAN_DATASET_STATES=$ST
    print "LegiScan: reading the datasets on disk ($LEGISCAN_DATASETS, $ST); no API call"
  fi
fi
skip=(--skip-ids ${W:A}/skip-ids.txt)
[[ -f $W/pids.txt ]] && skip+=(--batch-ids ${W:A}/pids-write.txt)
[[ -f $W/browser-pages.json ]] && skip+=(--browser-pages ${W:A}/browser-pages.json)   # pages that load empty; checked against the saved copy
if [[ $M == apply && ${STAGE5_NO_DB_WRITE:-} == 1 ]]; then
  print -u2 "REFUSED: write-batch.sh apply. STAGE5_NO_DB_WRITE=1: this is a slim session, which never writes the database. Stop and hand the write to the desk session."
  exit 5
fi
if [[ $M == apply ]]; then
  npx tsx --env-file=.env scripts/topic-stage5-write.ts --topic $T --research ${S:A:h} --season draft --units $U $skip --apply > $W/stage5-write-apply.txt 2>&1
else
  npx tsx --env-file=.env scripts/topic-stage5-write.ts --topic $T --research ${S:A:h} --season draft --units $U $skip --csv-out ${W:A}/research-stage5-$M.csv > $W/dry-run-$M.txt 2>&1
fi
rc=$?
print "writer exit $rc (left out ${#ids} held/moved id(s); output in ${W:t}/$([[ $M == apply ]] && print stage5-write-apply.txt || print dry-run-$M.txt))"
exit $rc
