"""The permanent set (step C, trail D132-D135): bills with a known answer, read again after each change of a rule, the prompt
or the model, to see what the change did. It shows CHANGE, NOT ACCURACY: every bill in it has been seen. It never prints
an overall figure. Its data stays outside the repo and is passed by path.

usage: python3 -I scripts/stage5/core_set.py prepare --size CORE|FULL --set <set.tsv> --key <key.tsv> --reasons <core-reasons.jsonl>
                    --map <map.json> --profile <json> --pre <dir of pre-stop-1 tables> --out <new run folder>
                    --opus <model id> --sonnet <model id> [--with-record] [--rulings <dir>] [--store --ds --dates --saved-root]
       python3 -I scripts/stage5/core_set.py compare --base <run> --new <run> --set <set.tsv> --reasons <core-reasons.jsonl>
                    [--stage readers|final]

prepare  runs no model. checker.replay_prepare writes the reader prompts through bill_readers.py, each bill and its twins hidden whole
         (_hide.py; the twins are map.json's), the reader's record on or off; then exam.json is written and the token estimate printed.
         FULL holds CORE. Stops when set.tsv and the key disagree, and when anything of core-reasons.jsonl or map.json is in
         a prompt or in the run folder: those two files hold the answers and their reasons.
compare  bill by bill, better | worse | same against `expected` (core-reasons.jsonl; for a bill with no written reason yet, the
         key), and counts by kind of past mistake. Right beats held, held beats wrong. "unsettled": holding is right. A bill
         that needs a rule its readers did not see (not filed yet, or hidden because it names the bill) stands APART and is
         never counted as worse. It reads <run>/run/decisions.jsonl when both runs have it, else the two readers' answers.

Exit 0 = done (compare: also when something got worse), 2 = refused."""
import contextlib, csv, io, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
from _reclib import Refused, guard, jl, js, rd, fsha, rulings_sha, rule_lines, rules_part
import _hide, _models, _reader_record as rr

USAGE = 'core_set.py prepare|compare ... (see the file header)'
WARNING = 'CHANGE, NOT ACCURACY: these bills have been seen, so this shows what a change did, never how often the readers are right on new bills.'
SECRET_FILES = ('core-reasons.jsonl', 'map.json', 'set.tsv')


def need(k): return opt(k, required=True, usage=USAGE)
def tsv(p): return list(csv.DictReader(io.StringIO(rd(p)), delimiter='\t'))
def is_past(r): return r['reason'] == 'past' or 'past' in r['also']


def load_set(path):
    S = {r['bill']: r for r in tsv(path)}
    if not S or any(r['size'] not in ('CORE', 'FULL') for r in S.values()): raise Refused(f'{path}: no bills, or a size that is not CORE or FULL')
    return S


# ---- prepare ----

def flat(t): return re.sub(r'\s+', ' ', t)


def private_words(reasons, packets):
    """What only core-reasons.jsonl and map.json hold: the writers' own sentences, the field names, the packet codes' form, the file names."""
    prose = [x for r in reasons for x in (r['reason'], r['why_not_others'], r['weak_point'], *(c.get(k) or '' for c in r['changes'] for k in ('before', 'after')))]
    out = {s.strip() for x in prose for s in re.split(r'(?<=[.!?]) ', flat(x)) if len(s.strip()) >= 50}
    out |= {f'"{k}"' for r in reasons for k in r if '_' in k} | {f'"{k}"' for p in packets.values() for k in p if '_' in k} | {f'# Packet {c}' for c in packets} | {p['sha256'] for p in packets.values() if p.get('sha256')}
    return sorted(out | set(SECRET_FILES[:2]))


def leaks(X, reasons, packets):
    """[problem]: a prompt (or any file a reader's job can reach) that holds something of the two private files."""
    words, bad = private_words(reasons, packets), []
    for d, _, fs in os.walk(X):
        for f in fs:
            p = os.path.join(d, f); n = os.path.relpath(p, X)
            if f in SECRET_FILES: bad.append(f'{n}: a private file of the set is in the run folder')
            elif f.endswith('.md'):
                t = flat(open(p, encoding='utf-8').read()); w = next((w for w in words if w in t), None)
                if w: bad.append(f'{n} holds words of the set\'s private files ("{w[:80]}")')
    return bad


def prepare():
    import checker as ck
    size, X = need('--size').upper(), os.path.abspath(guard(need('--out')))
    if size not in ('CORE', 'FULL'): raise Refused('--size is CORE or FULL')
    S = load_set(need('--set')); K = {r['bill']: r['chris_answer_value'] for r in tsv(need('--key'))}; reasons = jl(need('--reasons')); packets = js(need('--map'))['packets']
    off = [b for b, r in S.items() if K.get(b) != r['key_answer']] + [r['bill'] for r in reasons if K.get(r['bill']) != r['key_answer']]
    if off: raise Refused(f'the set and the key disagree on {len(off)} bill(s), e.g. {off[0]}: they are not of one version')
    bills = sorted(b for b, r in S.items() if size == 'FULL' or r['size'] == 'CORE')
    tw = {p['bill']: p['twins_hidden'] for p in packets.values()}; gone = [b for b in bills if b not in tw]
    if gone: raise Refused(f'map.json does not name {gone[0]}: its twins are not known')
    if os.path.isdir(X) and os.listdir(X): raise Refused(f'{X} is not empty: a run is written once')
    models = _models.named_in({'models': {'opus': need('--opus'), 'sonnet': need('--sonnet')}}, '--opus/--sonnet')
    prof, rungs = ck.profile(); RD = os.path.abspath(opt('--rulings', ck.RULINGS)); sheet = os.path.join(prof['stage5'], 'coder-rulings.md')
    os.makedirs(os.path.join(X, 'run')); tf = os.path.join(X, 'twins-given.json'); json.dump({b: tw[b] for b in bills}, open(tf, 'w'), indent=1)
    sys.argv += [_hide.FLAG] * (_hide.FLAG not in sys.argv) + [_hide.TWINS, tf]
    with contextlib.redirect_stdout(io.StringIO()) as said:   # its "next" lines are for a scored replay, which this is not
        ck.replay_prepare(prof, rungs, X, {b: {'unit': b[:2].lower()} for b in bills}, os.path.abspath(need('--pre')))
    for f in ('jobs.tsv', 'jobs-pilot.tsv', 'jobs-rest.tsv'): os.remove(os.path.join(X, 'run', f))
    for f in ('pilot.txt', 'rest.txt', 'twins-given.json'): os.remove(os.path.join(X, f))
    bad = leaks(X, reasons, packets)
    if bad: raise Refused(f'{len(bad)} problem(s): no jobs file and no exam written. ' + '; '.join(bad[:3]))
    order = open(os.path.join(X, 'order.txt')).read().split(); jobs = [(b, n, os.path.join(X, 'run', b, f'reader-{n}.md')) for b in order for n in (1, 2)]; jobs = [j for j in jobs if os.path.exists(j[2])]
    ex = {'kind': 'permanent set (trail D132): shows change, not accuracy; never a score', 'topic_key': prof['topic_key'], 'size': size, 'bills': bills, 'independence': 'claude-only', 'models': models,
          'seed': int(opt('--seed', str(ck.SEED))), rr.KEY: bool(rr.exam_fields(os.path.join(X, 'run'))), _hide.KEY: bool(_hide.exam_fields(os.path.join(X, 'run'))), 'rulings_dir': RD,
          'inputs': {'rulings': rulings_sha(RD), 'coder_sheet': fsha(sheet)}, 'set': {k: fsha(need('--' + k)) for k in ('set', 'key', 'reasons', 'map')},
          'prompt_sha256': {f'{b}/reader-{n}.md': fsha(p) for b, n, p in jobs}}
    with open(os.path.join(X, 'exam.json'), 'x') as f: json.dump(ex, f, indent=1, ensure_ascii=False)
    with open(os.path.join(X, 'run', 'jobs.tsv'), 'w') as f: f.write('\n'.join(['name\tprompt_file\tmodel\ttools'] + [f'read-{b}-{n}\t{p}\topus\tWrite' for b, n, p in jobs]) + '\n')
    lo = [js(os.path.join(X, 'run', b, 'leave-out.json')) for b in bills]; est = sum(tokens(len(rd(p))) for *_, p in jobs)
    print(next((l for l in said.getvalue().splitlines() if l.startswith('twins to hide')), ''))
    print(f'{size}: {len(bills)} bills, {len(jobs)} prompts; the reader\'s record is {"ON" if ex[rr.KEY] else "OFF"}; hidden whole: {sum(len(r["cut_to"]) for r in lo)} example(s) cut, '
          f'{sum(len(r["dropped_lines"]) for r in lo)} rule line(s) dropped, {sum(len(r["not_cut_cleanly"]) for r in lo)} of them because the example could not be cut cleanly.')
    for b in bills:
        if not os.path.exists(os.path.join(X, 'run', b, 'reader-1.md')): print(f'no prompt: {b} (a text fault; it counts as held)')
    print(f'no word of core-reasons.jsonl or map.json in any prompt ({len(private_words(reasons, packets))} phrases looked for)')
    print(f'TOKEN ESTIMATE: about {est:,} raw tokens for the two readers ({est // max(1, len(bills)):,} a bill), {"with" if ex[rr.KEY] else "without"} the reader\'s record. The gates after them cost more.')
    print(f'Next (it spends those tokens): python3 -I scripts/stage5/wave.py {X}/run/jobs.tsv --out {X}/run/wave --add-dir {X}/run\n{WARNING}')


def tokens(chars): return round(2 * (6905 + .351 * chars) + 2600)   # one read: two turns. Within 3% of 41 W7 reads (2026-12-22)


# ---- compare ----

def answers(X, bills, stage):
    """{bill: 'rung N' | 'no-rung' | 'held' | None (not read)}"""
    import bill_readers as br
    R = os.path.join(X, 'run'); out = dict.fromkeys(bills)
    if stage == 'final':
        for d in jl(os.path.join(R, 'decisions.jsonl')):
            if d['bill'] in out: out[d['bill']] = br_norm(d['answer']) if d['result'] == 'apply' else 'held'
        return out
    for b in bills:
        D = os.path.join(R, b)
        if os.path.exists(os.path.join(D, br.TEXT_FAULT_FILE)): out[b] = 'held'; continue
        if not all(os.path.exists(os.path.join(D, f'reader-{n}.json')) for n in (1, 2)): continue
        a = [br_norm(js(os.path.join(D, f'reader-{n}.json')).get('answer')) for n in (1, 2)]
        out[b] = a[0] if a[0] == a[1] and re.fullmatch(r'rung [1-9]|no-rung', a[0]) else 'held'
    return out


def br_norm(a): a = str(a or '').strip(); return f'rung {a}' if re.fullmatch(r'[1-9]', a) else a


def rank(a, want): return 2 if a == want or (want == 'unsettled' and a == 'held') else 1 if a == 'held' else 0


def judge(a, z, want):
    """(better | worse | same, in words)"""
    x, y = rank(a, want), rank(z, want); w = ('wrong', 'held', 'right')
    if x != y: return ('better' if y > x else 'worse'), f'{w[x]} -> {w[y]}'
    return 'same', f'still {w[y]}' + ('' if a == z else ', another answer')


def unseen(needs, X, b):
    """The needed rules the new run's readers did not see on their page."""
    p = os.path.join(X, 'run', b, 'reader-1.md')
    if not needs: return []
    return sorted(set(needs) - set(rule_lines(rules_part(rd(p))))) if os.path.exists(p) else sorted(needs)


def settings(X):
    e = js(os.path.join(X, 'exam.json')); i = e.get('inputs') or {}; m = _models.named_in(e, X) or _models.DEFAULT
    return {'models': f'{m["opus"]} and {m["sonnet"]}', 'reader\'s record': bool(e.get(rr.KEY)), 'hiding': 'whole' if e.get(_hide.KEY) else '"[a bill]"', 'rulings': (i.get('rulings') or 'not recorded')[:12], 'rules sheet': (i.get('coder_sheet') or 'not recorded')[:12]}


def compare():
    B, N = (os.path.abspath(guard(need(k))) for k in ('--base', '--new')); S = load_set(need('--set')); reasons = {r['bill']: r for r in jl(need('--reasons'))}
    final = all(os.path.exists(os.path.join(X, 'run', 'decisions.jsonl')) for X in (B, N)); stage = opt('--stage') or ('final' if final else 'readers')
    if stage not in ('readers', 'final') or stage == 'final' and not final: raise Refused('--stage is readers or final; final needs run/decisions.jsonl in both runs')
    a, z = answers(B, S, stage), answers(N, S, stage); both = [b for b in S if a[b] and z[b]]
    if not both: raise Refused('no bill of the set was read in both runs: nothing to compare')
    out = {k: [] for k in ('better', 'worse', 'same')}; apart, kinds = [], {}
    for b in sorted(both):
        r = reasons.get(b) or {}; want = r.get('expected') or S[b]['key_answer']; hid = unseen((r.get('needs_rules_not_filed') or []) + (r.get('needs_rule_that_names_the_bill') or []), N, b)
        k, how = judge(a[b], z[b], want); kind = f'{S[b]["key_answer"]} <- {S[b]["wrong_answers_given"]}' if is_past(S[b]) else 'not a past mistake'
        line = f'{b:18} | {a[b]:8} -> {z[b]:8} | expected {want}{" (holding is right)" if want == "unsettled" else ""} | {how} | {kind}' + ('' if r else ' | no written reason yet: the key only')
        if hid: apart.append(f'{line} | its readers did not see {", ".join(hid)}'); continue
        out[k].append(line); kinds.setdefault(kind, dict.fromkeys(out, 0))[k] += 1
    s, t = settings(B), settings(N); diff = [f'{k}: {s[k]} -> {t[k]}' for k in s if s[k] != t[k]]
    print(WARNING); print(f'base {B}\nnew  {N}\nread at: {"the final decision" if stage == "final" else "the two readers (they agree, or the bill is held)"}')
    print('what differs between the runs: ' + ('; '.join(diff) or 'nothing in their exams') + ('. More than one thing changed: no single one can be named as the cause.' if len(diff) > 1 else ''))
    for k in ('better', 'worse', 'same'): print(f'\n{k.upper()} ({len(out[k])})'); print(*out[k] or ['none'], sep='\n')
    print(f'\nAPART, not counted ({len(apart)}): the answer needs a rule the new run\'s readers did not see'); print(*apart or ['none'], sep='\n')
    print('\nkind of past mistake (right answer <- wrong answer given) | better | worse | same'); [print(f'{k} | {v["better"]} | {v["worse"]} | {v["same"]}') for k, v in sorted(kinds.items())]
    lost = sorted(b for b in S if bool(a[b]) != bool(z[b])); none = sum(not a[b] and not z[b] for b in S)
    print(f'\nnot compared: {len(lost)} read in one run only{" (" + ", ".join(lost) + ")" if lost else ""}; {none} read in neither\n{WARNING}')


if __name__ == '__main__':
    try: {'prepare': prepare, 'compare': compare}.get(sys.argv[1] if len(sys.argv) > 1 else '', lambda: sys.exit('usage: ' + USAGE))()
    except Refused as e: print(f'REFUSED: {e}', file=sys.stderr); sys.exit(2)
