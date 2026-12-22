"""Which bill decisions rest on a ruling, a rung, a model or a bill, and which of them used an older version than today's.
Run it when a ruling is edited, a rung is reworded or a model is retired: what it lists is what to read again. It reads the
reasoning records (build_record.py) and decides nothing. "OLDER" means look again, not wrong.

usage: python3 -I scripts/stage5/where_used.py --records <jsonl> <one question> [--ref <git ref> | --rulings <dir>]
  --ruling <id>                          a short id works when only one ruling ends with it
  --rung <1-9> [--text "<today's wording>"]   without --text, whether the wording changed is not known
  --model <name>                         e.g. claude-opus-5-6
  --bill <key>
  --changed                              every ruling that has changed since a record used it

Today's rules are read from git at --ref (default origin/master, as last fetched), or from the folder --rulings.
Every answer ends with what the records cannot tell: how many decisions name no rule at all, and the bills no record can
show. Exit 0 = answered (also when nothing rests on it), 2 = the thing asked for is not known, or nothing could be read."""
import collections, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
from _reclib import *

USAGE = 'where_used.py --records <jsonl> --ruling <id> | --rung <n> | --model <name> | --bill <key> | --changed (see the file header)'
USED = ('decides', 'also fits', 'cited')


def used(r): return [q for q in r['rules'] if q['role'] in USED]
def kind(r): return 'test' if r['record_kind'] == 'method-test' else 'replaced' if r['status'] == 'superseded' else 'current'


def age(q, today):
    """same | OLDER | gone | not known, for one rule of one record against today's store."""
    if q['id'] == 'ladder': return 'not known'
    t = today.get(q['id'])
    if not t or t['status'] != 'active': return 'gone' if q['version'] or t else 'not known'   # a rule never in the store has not left it
    if not q['version']: return 'not known'
    return 'same' if (q['version'], q['line_version']) == (t['version'], t['line_version']) else 'OLDER'


def rungs(r): return {x for x in [r['answer'], r['proposed_answer'], *(c['result'] for c in r['changes'] or []), (r['opposite'] or {}).get('result')] if x and x.startswith('rung')}
def line(r, note): return f'{kind(r):8} | {r["bill_key"]:18} | {r["outcome"]:8} | {(r["answer"] or (r["proposed_answer"] or "none") + " (proposed)"):20} | {r["run"]["id"]} {r["run"]["stage"]} | {note}'


def ask(R, today, what, val, text=None):
    """-> (records with a note, extra lines). KeyError when the thing asked for is not known."""
    hit, more = [], []
    if what == 'ruling':
        ids = set(today) | {q['id'] for r in R for q in r['rules'] if q['id'] != 'ladder'}
        m = [i for i in ids if i == val] or [i for i in ids if i.endswith('.' + val) or i.endswith('.s5-' + val)]
        if len(m) != 1: raise KeyError(f'{val}: {"no such ruling in the store or in any record" if not m else "more than one: " + ", ".join(sorted(m))}')
        val = m[0]; more.append(f'ruling {val}: ' + ('in today\'s store' if val in today else 'NOT in today\'s store'))
        for r in R:
            q = next((q for q in used(r) if q['id'] == val), None)
            if q: hit.append((r, f'{q["role"]}; version: {age(q, today)}'))
        aside = {r['bill_key'] for r in R if any(q['id'] == val and q['role'] == 'set aside' for q in r['rules'])} - {r['bill_key'] for r, _ in hit}
        more.append(f'set aside, not used, in {len(aside)} more bill(s): {", ".join(sorted(aside)) or "none"}')
    elif what == 'rung':
        if not any(val in r['ladder']['rung_sha256'] for r in R): raise KeyError(f'{val}: no ladder in these records has this rung')
        for r in R:
            if f'rung {val}' in rungs(r):
                h = r['ladder']['rung_sha256'].get(val); hit.append((r, f'ladder revision {r["ladder"]["revision"]}; wording: ' + ('not known' if text is None else 'same' if h == sha(text.strip()) else 'OLDER')))
        n = sum(kind(r) == 'current' and not rungs(r) and r['answer'] == 'no-rung' for r in R)
        more.append(f'not listed: {n} current no-rung answers. They were read against every rung, so a wider rung {val} could reach them.')
    elif what == 'model':
        val = val.replace('anthropic/', '')
        for r in R:
            s = [m['step'] for m in r['models'] if m['model'] == val]
            if s: hit.append((r, 'as ' + ', '.join(s)))
        if not hit: raise KeyError(f'{val}: no record names this model. Known: {", ".join(sorted({str(m["model"]) for r in R for m in r["models"]}))}')
    elif what == 'bill':
        for r in R:
            if r['bill_key'] == val: hit.append((r, '; '.join(f'{q["id"]} {q["role"]} ({age(q, today)})' for q in used(r)) or 'no rule recorded'))
        if not hit: raise KeyError(f'{val}: no record of this bill. That is not the same as "not decided": only the runs given to build_record.py are recorded.')
    elif what == 'changed':
        for r in R:
            old = [q for q in used(r) if age(q, today) in ('OLDER', 'gone')]
            if old: hit.append((r, '; '.join(f'{q["id"]} {age(q, today)}' for q in old)))
    return hit, more


def silent(R):
    """What the records cannot tell. Printed with every answer, so that an empty list is not read as 'nothing affected'."""
    C = [r for r in R if kind(r) == 'current']; n = lambda f: sum(map(f, C)); T = [r for r in R if kind(r) != 'current']
    gap = [r for r in C if any(c['result'] == 'NO RULE' for c in r['changes'] or [])]
    return [f'LIMITS. Of {len(C)} current decisions: {n(lambda r: not used(r))} have NO rule recorded; {n(lambda r: any(not q["version"] for q in used(r)))} have a rule with NO version; '
            f'{n(lambda r: not r["deciding_rule"])} do not say which rule decided; {n(lambda r: not r["changes"])} do not list the changes one by one; {n(lambda r: any(not m["model"] for m in r["models"]))} have a step with no model.',
            f'Of {len(T)} other records (replaced or tests): {sum(not used(r) for r in T)} have no rule, {sum(any(not q["version"] for q in used(r)) for r in T)} a rule with no version.',
            *([f'{len(gap)} current decision(s) hold a change for which the reader found NO RULE: {", ".join(r["bill_key"] for r in gap)}'] if gap else []),
            'A NEW rule, or a wider one, can also reach bills that never cited it: no record can show those. The live bill tables are not covered.']


def main():
    A = sys.argv[1:]; what = [k for k in ('ruling', 'rung', 'model', 'bill', 'changed') if '--' + k in A]
    if len(what) != 1 or (what[0] != 'changed' and not opt('--' + what[0])): print('usage: ' + USAGE, file=sys.stderr); return 2
    R = jl(opt('--records', required=True, usage=USAGE))
    if not R: print('no records on file: nothing can be said'); return 2
    if opt('--rulings'): today, src = folder_store(opt('--rulings')), opt('--rulings')
    else: ref = opt('--ref', 'origin/master'); c, today = git_store(ref); src = f'{ref} {c[:9]}'
    print(f'{len(R)} records; today\'s rules: {src}, {len(today)} rulings')
    try: hit, more = ask(R, today, what[0], opt('--' + what[0]), opt('--text'))
    except KeyError as e: print(f'NOT KNOWN: {e.args[0]}'); print(*silent(R), sep='\n'); return 2
    order = {'current': 0, 'replaced': 1, 'test': 2}; hit.sort(key=lambda h: (order[kind(h[0])], h[0]['bill_key'], h[0]['run']['stage']))
    for r, note in hit: print(line(r, note))
    c = collections.Counter(kind(r) for r, _ in hit); old = sum('OLDER' in n or ' gone' in n for r, n in hit if kind(r) == 'current')
    print(f'FOUND: {c["current"]} current decisions, {c["replaced"]} replaced, {c["test"]} method tests.' + ('' if what[0] == 'model' else f' Current ones on an older version than today\'s: {old}.' if what[0] != 'rung' or opt('--text') else ' Whether the wording is older: not known, give --text.'))
    print(*more, *silent(R), sep='\n'); return 0


if __name__ == '__main__':
    try: sys.exit(main())
    except Refused as e: print(f'REFUSED: {e}', file=sys.stderr); sys.exit(2)
