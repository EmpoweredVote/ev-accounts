"""What to read again after a change (step D): the list of bill decisions, each with its reason. It decides nothing and writes
to no table. The search is where_used.py's; this adds NEW rulings, a rung's neighbours, a new model and the live bill tables.

usage: python3 -I scripts/stage5/recheck.py --records <jsonl> <one change> [--tables <stage5 dir>] [--out <tsv>] [--ref <git ref> | --rulings <dir>]
  --ruling <id>        edited or withdrawn: decisions that cite it (it decided, also fitted, or was listed)
  --changed            the same, for every ruling edited or withdrawn since a decision used it
  --new <file> [--id <id>]   a ruling not in the store yet, in the store's format (one or more in the file, also inside a ```yaml block):
                       decisions that cite any ruling in its `nearest` list, those on a bill it names, those that name no
                       rule, and those with a change marked NO RULE
  --rung <1-9> [--text "<new wording>"]      reworded: decisions on it and on the rungs beside it
  --model <name>       a new model: decisions with a step another model, or an unknown one, did

--tables covers the live bill-table-<xx>.json files. A row counts for a ruling only when the row itself names the ruling's
full id (its `history` does not count). For a rung, the row's own rung counts. Every answer prints how many rows name no rule.

--out holds one line per decision. An old decision is kept: after the new read, build_record.py adds its record and marks the
old one replaced, and a table row goes through `bill_table.py reopen`, which keeps the row's history. Nothing is erased.
Where `checker.py reverse` already does the job, the answer says so.

Exit 0 = answered (also with an empty list), 2 = the change is not known, or nothing could be read."""
import collections, csv, glob, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
from _reclib import Refused, folder_store, git_store, guard, jl, js, rd, scalar
import where_used as wu

USAGE = 'recheck.py --records <jsonl> --ruling <id> | --changed | --new <file> | --rung <n> | --model <name> [--tables <dir>] [--out <tsv>] (see the file header)'
KINDS = ('ruling', 'changed', 'new', 'rung', 'model')
COLS = ('bill', 'where', 'decision', 'answer_now', 'why_read_again')
BILL = re.compile(r'\b[A-Z]{2}-[A-Z]+(?:\d+-)?-?\d+-\d{4}\b')
NONE = 'names no rule, so it is not known whether the new one fits'


def drafts(path):
    """[(id, status, [nearest ids], {bills its front matter names})] of every ruling in the file."""
    t = rd(path); out = []
    for m in re.finditer(r'(?ms)^---[ \t]*\n(.*?)\n---[ \t]*$', t):
        fm = m[1]; i = scalar(fm, 'id')
        if not i: continue
        n = re.search(r'(?m)^( *)nearest:[ \t]*\n((?:\1[ ]*[- ].*\n?|[ \t]*\n)*)', fm + '\n')
        out.append((i, scalar(fm, 'status'), re.findall(r'(?m)^\s*- (?:id:\s*)?["\']?([a-z0-9-]+\.[\w.-]+)["\']?\s*$', n[2]) if n else [], set(BILL.findall(fm))))
    if not out: raise Refused(f'{path}: no ruling in the store\'s format')
    return out


def for_new(R, today, near, bills):
    """{record id: (record, [reasons])} for a new ruling, and lines to print."""
    got, say = {}, []
    for i in near:
        try: hit, _ = wu.ask(R, today, 'ruling', i)
        except KeyError as e: say.append(f'nearest {e.args[0]}: no decision can be found through it'); continue
        for r, note in hit: got.setdefault(r['id'], (r, []))[1].append(f'cites {i}, near the new one ({note.split(";")[0]})')
    for r in R:
        if r['bill_key'] in bills: got.setdefault(r['id'], (r, []))[1].append('the new ruling names this bill')
        if not wu.used(r): got.setdefault(r['id'], (r, []))[1].append(NONE)
        elif any(c['result'] == 'NO RULE' for c in r['changes'] or []): got.setdefault(r['id'], (r, []))[1].append('its reader found NO RULE for one of its changes')
    if not near: say.append('it lists no nearest ruling: only decisions that name no rule can be found')
    return got, say


# ---- the live bill tables ----

def table_rows(d):
    """[(state, file, bill, row)] of the live tables, and the ids each row names now."""
    fs = [f for f in sorted(glob.glob(os.path.join(guard(d), 'bill-table-*.json'))) if re.fullmatch(r'bill-table-[a-z]{2}\.json', os.path.basename(f))]
    if not fs: raise Refused(f'{d}: no bill-table-<xx>.json')
    out = []
    for f in fs:
        t = js(f); rx = re.compile(rf'(?<![\w.-]){re.escape(t["topic_key"])}\.[A-Za-z0-9](?:[\w.-]*\w)?')
        for b, r in t['bills'].items():
            now = ' '.join(str(v) for k, v in r.items() if k != 'history'); past = str(r.get('history') or '')
            out.append((os.path.basename(f)[11:13], f, b, r, set(rx.findall(now)), set(rx.findall(past))))
    return out


def label(r): return 'no-rung' if r.get('rung') is None else f'rung {r["rung"]}'


def in_tables(T, ids=(), rungs=(), bills=()):
    """[(bill, state, row, why)]"""
    out = []
    for xx, f, b, r, now, _ in T:
        w = [f'the row names {i}' for i in sorted(now & set(ids))] + ([f'the row is on rung {r["rung"]}'] if r.get('rung') in rungs else []) + (['the new ruling names this bill'] if b in bills else [])
        if w: out.append((b, xx, r, '; '.join(w)))
    return out


def table_lines(T, hit, what, ids):
    n = len(T); none = sum(not x[4] for x in T); past = sum(bool(x[5] & set(ids)) and not x[4] & set(ids) for x in T); mine = [h for h in hit if h[2].get('settled_by') == 'checker']; flagged = sum(bool((h[2].get('flag') or '').strip()) for h in hit)
    yield f'LIVE TABLES: {n} rows; {len(hit)} on the list ({flagged} of them already flagged as open).'
    if what in ('ruling', 'changed', 'new'):
        yield f'NOT COMPLETE: {none} of {n} rows name no rule at all. A row that rests on this rule without naming it is not on the list.' + (f' {past} more row(s) name it only in their history.' if past else '')
        yield f'checker.py reverse already does the job for {len(mine)} of these rows.'
    elif what == 'rung': yield f'{sum(x[3].get("rung") is None for x in T)} rows have no rung and are not listed: a wider rung could reach them. {none} of {n} rows name no rule.'
    else: yield f'No row says which model decided it, so none of the {n} can be listed.'


# ---- one change ----

def one(R, today, T, what, val, near=(), bills=()):
    """(rows for the list, lines to print)"""
    say, got = [], {}
    if what == 'new': got, say = for_new(R, today, near, bills); ids = near
    elif what == 'rung':
        n = int(val); top = max(int(k) for r in R for k in r['ladder']['rung_sha256']); ids = ()
        if n not in range(1, top + 1): raise KeyError(f'{val}: no ladder in these records has this rung')
        beside = [x for x in (n - 1, n + 1) if 1 <= x <= top]
        for x in [n, *beside]:
            hit, more = wu.ask(R, today, 'rung', str(x), opt('--text') if x == n else None)
            for r, note in hit: got.setdefault(r['id'], (r, []))[1].append(f'rests on rung {x}' + (f' ({note.split("; ")[1]})' if x == n else f', beside rung {n}'))
            if x == n: say += more
    elif what == 'model':
        val = val.replace('anthropic/', ''); ids = ()
        for r in R:
            o = sorted({m['model'] or 'a model not recorded' for m in r['models'] if m['model'] != val and m['step'] != 'k4'})
            if o: got[r['id']] = (r, [f'read by {", ".join(o)}'])
    else:
        hit, more = wu.ask(R, today, what, val); say += more; ids = {i for r in R for i in [q['id'] for q in wu.used(r) if wu.age(q, today) in ('OLDER', 'gone')]} if what == 'changed' else {more[0].split()[1].rstrip(':')}
        for r, note in hit: got[r['id']] = (r, [f'{"cites " + next(iter(ids)) + ": " if what == "ruling" else ""}{note}'])
    now = [(r, w) for r, w in got.values() if wu.kind(r) == 'current']; c = collections.Counter(wu.kind(r) for r, _ in got.values())
    rows = [(r['bill_key'], f'record {r["run"]["id"]}', r['id'], r['answer'] or f'held ({r["proposed_answer"] or "no answer"} proposed)', '; '.join(w)) for r, w in now]
    hit = []
    if T is not None:
        hit = in_tables(T, ids, (n, *beside) if what == 'rung' else (), bills)
        rows += [(b, f'table {xx}', f'bill-table-{xx}.json', label(r), w) for b, xx, r, w in hit]
    say.insert(0, f'READ AGAIN: {c["current"]} current decision(s) in the records' + (f' and {len(hit)} live table row(s)' if T is not None else '') + f', {len({x[0] for x in rows})} different bill(s). '
                  f'Not listed: {c["replaced"]} replaced, {c["test"]} method test(s).')
    if what == 'new':
        e = [w for _, w in now]; say.insert(1, f'why: {sum(any(x.startswith("cites") for x in w) for w in e)} cite a nearest ruling; {sum('the new ruling names this bill' in w for w in e)} are on a bill it names; {sum(NONE in w for w in e)} name no rule; {sum(any(x.startswith("its reader") for x in w) for w in e)} hold a change marked NO RULE.')
    if T is not None: say += table_lines(T, hit, what, ids)
    return sorted(rows), say


def main():
    A = sys.argv[1:]; what = [k for k in KINDS if '--' + k in A]
    if len(what) != 1 or (what[0] != 'changed' and not opt('--' + what[0])): print('usage: ' + USAGE, file=sys.stderr); return 2
    what = what[0]; R = jl(opt('--records', required=True, usage=USAGE))
    if not R: print('no records on file: nothing can be said'); return 2
    if opt('--rulings'): today, src = folder_store(opt('--rulings')), opt('--rulings')
    else: ref = opt('--ref', 'origin/master'); c, today = git_store(ref); src = f'{ref} {c[:9]}'
    T = table_rows(opt('--tables')) if opt('--tables') else None; out = opt('--out')
    if out and T is not None and re.fullmatch(r'bill-table-.*', os.path.basename(out)): raise Refused(f'{out}: the list never goes into a bill table')
    if out and os.path.exists(out): raise Refused(f'{out} exists: a list is written once, so an earlier one stays')
    print(f'{len(R)} records; today\'s rules: {src}, {len(today)} rulings' + ('' if T is not None else '; the live bill tables are NOT covered (give --tables)')); allrows = []
    try:
        if what == 'new':
            D = [d for d in drafts(opt('--new')) if opt('--id') in (None, d[0])]
            if not D: raise KeyError(f'{opt("--id")}: not in {opt("--new")}')
            for i, status, near, bills in D:
                rows, say = one(R, today, T, 'new', i, near, bills); allrows += [(*x[:4], f'new ruling {i}: {x[4]}') for x in rows]
                print(f'\nNEW RULING {i} (status {status or "not given"}; nearest: {", ".join(near) or "none"})' + (' is in the store already: ask with --ruling' if i in today else '')); print(*say, sep='\n')
        else:
            allrows, say = one(R, today, T, what, opt('--' + what)); print(*say, sep='\n')
    except KeyError as e: print(f'NOT KNOWN: {e.args[0]}'); print(*limits(R), sep='\n'); return 2
    if out:
        with open(out, 'x', newline='') as f: w = csv.writer(f, delimiter='\t', lineterminator='\n'); w.writerow(COLS); w.writerows(allrows)
        print(f'\nlist: {out} ({len(allrows)} lines, {len({x[0] for x in allrows})} different bills)')
    else: print(); [print(' | '.join(x)) for x in allrows]
    print(*limits(R), *([REVERSE] if T is not None else []), 'Old decisions stay: build_record.py marks a record replaced when the new one is added; bill_table.py reopen keeps a row\'s history.', sep='\n'); return 0


REVERSE = ('checker.py reverse: it reopens a row the checker settled, by itself in every decide and apply, when a ruling\'s example bills no longer support its rung. '
           'It does not see new wording, a new or withdrawn rule with no example against the row, a reworded rung or a new model.')


def limits(R): return [l.replace(' The live bill tables are not covered.', '') for l in wu.silent(R)]


if __name__ == '__main__':
    try: sys.exit(main())
    except Refused as e: print(f'REFUSED: {e}', file=sys.stderr); sys.exit(2)
