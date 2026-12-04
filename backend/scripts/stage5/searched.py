"""The people in a list who have NO search logged in the source store for this topic in this season: the ones a
search-everyone run still has to brief. Why (2026-12-02): the first full federal finish found 11 people with a search
logged and no outcome yet, and briefing everyone in the list would have searched them again.

usage: python3 -I scripts/stage5/searched.py --ids <file> --topic <key> --season <N> --store <source-store dir> --out <file>

A search counts only when its record names this topic_key AND this season number: another topic's search (even one
whose subjects name this topic) and an earlier season's search do not. Neither does an identity check (subjects only
"roll calls" / "sponsor lists"): it matched the person to votes and never looked for their own words. This is
searchedFor() in scripts/lib/sourceStore.ts, which `topic:stage5-find next` uses; change both together.
Writes the ids still to search, one per line, in the list's order, and prints both counts.
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt

USAGE = 'searched.py --ids <file> --topic <key> --season <N> --store <source-store dir> --out <file>'
IDENTITY_CHECK_SUBJECTS = {'roll calls', 'sponsor lists'}   # sourceStore.ts IDENTITY_CHECK_SUBJECTS


def identity_check(s): return bool(s.get('subjects')) and set(s['subjects']) <= IDENTITY_CHECK_SUBJECTS


def searched(store, pid, topic, season):
    """Has the store logged a search of this person for this topic in this season?"""
    p = os.path.join(store, 'findings', f'{pid}.json')
    if not os.path.exists(p): return False
    return any(s.get('topic_key') == topic and str(s.get('season')) == str(season) and not identity_check(s)
               for s in json.load(open(p)).get('searches', []))


def main():
    ids = list(dict.fromkeys(open(opt('--ids', required=True, usage=USAGE)).read().split()))
    topic, season, store = opt('--topic', required=True, usage=USAGE), opt('--season', required=True, usage=USAGE), opt('--store', required=True, usage=USAGE)
    left = [p for p in ids if not searched(store, p, topic, season)]
    out = opt('--out', required=True, usage=USAGE); os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    open(out, 'w').write(''.join(p + '\n' for p in left))
    print(f'already searched {len(ids) - len(left)}; to search {len(left)} ({out})')
    return 0


if __name__ == '__main__':
    sys.exit(main())
