"""Checks every reasoning record (build_record.py) against its shape, the limits of table CA_0751 and the files it was made
from. Exit 0 = all good, 1 = a fault, 2 = nothing could be checked.

usage: python3 -I scripts/stage5/check_record.py --records <jsonl> [--rulings <dir>] [--root <dir>]
       ... --controls     tamper with a copy in memory, one change at a time: each check must catch its own (exit 1 when one
                          does not). A tamper no record can carry (no replaced record, say) is printed as not run.
       ... --coverage     how many records hold each field, by kind

--rulings and --root as in build_record.py. A quote or rule a reader got wrong is not a fault here when the record says so
(words_in_text, quote_in_rule, result_named_by_rule, positions[].record_faults): the record must be true to its source."""
import collections, copy, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
from _reclib import *
import _models
from build_record import answer_named, blank

USAGE = 'check_record.py --records <jsonl> [--controls | --coverage] (see the file header)'
KEYS = set(blank('x', 'x', 'x', 'x', None))
ANSWER = re.compile(r'^(rung [1-9]|no-rung)$'); KEY = re.compile(r'^[A-Z]{2}-[A-Z0-9]+-[A-Z0-9-]+-[0-9]{4}$'); UID = re.compile(r'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
ONE_OF = {'direction': ('restricting', 'loosening'), 'confidence': ('high', 'medium', 'low'), 'method': ('panel', 'checker', 'stop1'), 'status': ('draft', 'published', 'superseded'),
          'record_kind': ('decision', 'method-test'), 'outcome': ('answered', 'held')}
NOT_NULL = ('topic_id', 'bill_key', 'answer', 'decisive_clause', 'explanation', 'rulings', 'confidence', 'positions', 'method', 'status', 'decided_at')   # NOT NULL in CA_0751
MAY_BE_EMPTY = {'bill_id', 'outcome_why', 'held_by', 'superseded_by', 'rules_altered', 'proposed_answer', 'direction_basis'}   # empty has one plain meaning


class Files:
    """What the records were made from, each file read once."""
    def __init__(s, root, given=None): s.root, s.given = root, given; s.v, s.t, s.l, s.h, s.r, s.e, s.revs = {}, {}, {}, {}, {}, {}, {}
    def _once(s, d, k, f):
        if k not in d: d[k] = f()
        return d[k]
    def path(s, p): return os.path.join(s.root, p)
    def text(s, r): return s._once(s.t, r['bill_text']['path'], lambda: bill_section(rd(s.path(r['bill_text']['path']))))
    def views(s, r): return s._once(s.v, r['bill_text']['path'], lambda: views(s.text(r)))
    def rules(s, r):
        k = r['run'].get('rules_file'); p = k or r['bill_text']['path']
        return s._once(s.l, (k, p), lambda: rd(s.path(p)) if k else rules_part(rd(s.path(p))))
    def sha(s, p): return s._once(s.h, p, lambda: fsha(s.path(p)))
    def exam(s, i): return s._once(s.e, i, lambda: js(s.path(f'{i}/exam.json')) if os.path.exists(guard(s.path(f'{i}/exam.json'))) else None)
    def rev(s, topic): return s._once(s.revs, topic, lambda: revision(topic))
    def store(s, r):
        i = r['run']['id']
        def load():
            if r['record_kind'] != 'method-test': return run_store(s.exam(i), s.given)
            e1, _ = proof_tools(s.path(i)); return {**run_store(js(f'{e1.W7}/exam.json'), s.given), **run_only(e1)}
        return s._once(s.r, i, load)


def blocks(r):
    """Why this record cannot be loaded in CA_0751 today."""
    out = [f'{k} is unknown' for k in NOT_NULL if r[k] is None]
    if r['record_only']: out.append('record only: a run answer, not an accepted one')
    if r['record_kind'] == 'method-test': out.append('a test of a method')
    return out


def one(r, F):
    """[(check, what is wrong)] for one record."""
    bad = []; no = lambda c, w: bad.append((c, w))
    if set(r) != KEYS: no('shape', f'fields missing {sorted(KEYS - set(r))}, not known {sorted(set(r) - KEYS)}'); return bad
    if SEALED.search(json.dumps(r['run'])) or SEALED.search('/' + r['bill_text']['path']): no('sealed', 'the record names a sealed folder'); return bad
    for k in ('id', 'topic_id'):
        if not UID.match(r[k] or '') and not (k == 'topic_id' and r[k] is None): no('limits', f'{k} is not a uuid')
    if not KEY.match(r['bill_key']): no('limits', f'bill_key {r["bill_key"]!r}')
    for k in ('answer', 'proposed_answer', 'earlier_answer'):
        if r[k] is not None and not ANSWER.match(r[k]) and not (k == 'proposed_answer' and r[k] in ('ask-chris', 'cannot-read')): no('limits', f'{k} {r[k]!r}')
    for k, ok in ONE_OF.items():
        if r[k] is not None and r[k] not in ok: no('limits', f'{k} {r[k]!r}')
    if (r['status'] == 'superseded') != (r['superseded_by'] is not None): no('limits', 'status superseded and superseded_by do not go together')
    if not isinstance(r['positions'], list) or not isinstance(r['rulings'], list): no('limits', 'positions and rulings are lists')
    for k in KEYS - MAY_BE_EMPTY - {'unknown'}:
        e = r[k] in (None, []) and not isinstance(r[k], bool)
        if e and k not in r['unknown'] and k != 'positions': no('unknown', f'{k} is empty and no reason is given')
        if not e and k in r['unknown']: no('unknown', f'{k} has a value and is also called unknown')
    if r['record_only'] is not True or r['accepted'] is not False: no('record-only', 'a run answer is marked as accepted')
    if (r['outcome'] == 'answered') != (r['answer'] is not None): no('record-only', 'held and answered are mixed: a held bill has no answer')
    if r['current'] != (r['record_kind'] == 'decision' and r['status'] != 'superseded'): no('current', 'current must be exactly: a decision that is not replaced')
    E = F.exam(r['run']['id'])
    if not E: no('source', f'no exam.json for run {r["run"]["id"]}'); return bad
    # the text it read, and its quotes
    if r['bill_text']['sha256'] != sha(F.text(r)): no('bill-text', 'the hash is not the hash of the bill text on file')
    v = F.views(r); told = any(p.get('record_faults') for p in r['positions'])   # the source got something wrong and the record says so
    if r['decisive_clause'] is not None and found(r['decisive_clause'], v) != r['decisive_clause_in_text']: no('quote', f'deciding words: recorded {r["decisive_clause_in_text"]!r}, found {found(r["decisive_clause"], v)!r}')
    if r['decisive_clause_in_text'] is False and r['run'].get('quote_check') is None: no('quote', 'the deciding words are not in the bill and the run did not check them')
    R = F.rules(r); L = rule_lines(R); store = F.store(r); lad = ladder_ref(R, F.rev(r['topic_key']))
    if r['ladder'] != lad: no('ladder', 'revision or rung hashes are not those of the ladder this run showed')
    # rules and their versions
    allr = r['rules'] + [q for c in r['changes'] or [] for q in c['rules']] + ([r['opposite']['rule']] if r['opposite'] else [])
    for q in allr:
        i = q['id']
        if i == 'ladder': want = lad['rung_sha256'].get(q.get('rung') or '') or (lad['question_sha256'] if q['role'] != 'set aside' else None)
        else:
            if i not in store and i not in L and q['role'] != 'set aside': no('rule-id', f'{i} is not a rule of this run'); continue
            want = rule_ref(i, L, store, q['role'], q['by'])['version']
        if q['version'] is None and not str(q['version_basis']).startswith('unknown: '): no('version', f'{i}: no version and no reason')
        elif q['version'] != want: no('version', f'{i}: version {str(q["version"])[:12]}, this run used {str(want)[:12]}')
    if [i for i in r['rulings'] if i not in {q['id'] for q in r['rules']}]: no('rule-id', 'rulings names a rule that rules does not')
    if r['deciding_rule'] and not any(q['id'] == r['deciding_rule'] and q['role'] == 'decides' for q in allr): no('rule-id', f'deciding_rule {r["deciding_rule"]} decides nothing in rules')
    # the answer against what the rules say
    for c in r['changes'] or []:
        d = [q for q in c['rules'] if q['role'] == 'decides']; n = c['change']
        if (c['result'] == 'NO RULE') != (not d): no('result', f'change {n}: result {c["result"]} with {len(d)} deciding rules'); continue
        if len(d) > 1: no('result', f'change {n}: two rules decide')
        if found(c['words'], v) != c['words_in_text'] or not (c['words_in_text'] or told): no('quote', f'change {n}: its words are not in the bill')
        for q in c['rules']:
            if q['role'] == 'set aside': continue
            if q['id'] == 'ladder' and c['result'].startswith('rung') and c['result'][5:] != q['rung']: no('result', f'change {n}: {c["result"]}, but rung {q["rung"]} is quoted'); continue
            w = rule_text(R, L, q['id'], f'rung {q["rung"]}' if q.get('rung') else 'none')
            said = (True if q['rung'] else None) if q['id'] == 'ladder' else fits(c['result'], stated(w))
            if said != q['result_named_by_rule']: no('result', f'change {n}: {c["result"]}, but {q["id"]} says {sorted(stated(w))}')
            if bool(found(q['quote'], [fold(w)])) != q['quote_in_rule']: no('rule-quote', f'change {n}: the quoted rule words are not in {q["id"]}')
    if answer_named(r, L) != r['answer_named_by_rules']: no('result', f'{r["answer"] or r["proposed_answer"]}: the rules it rests on name another result')
    # where it came from
    for p in r['run']['prompts'] + [{'path': r['run'][a], 'sha256': r['run'][b]} for a, b in (('decisions_file', 'decisions_sha256'), ('rules_file', 'rules_sha256')) if a in r['run']]:
        if F.sha(p['path']) != p['sha256']: no('source', f'{p["path"]} is not the file this record names')
    ran = _models.named_in(E) or _models.DEFAULT
    if not r['models'] or any(m['model'] not in {*ran.values(), 'program'} for m in r['models']): no('model', 'a step has no model, or one the run did not use')
    return bad


def together(R):
    bad = []; ids = collections.Counter(r['id'] for r in R); by = {r['id']: r for r in R}
    bad += [('one-current', f'id {i} is used {n} times') for i, n in ids.items() if n > 1]
    cur = collections.Counter((r['topic_key'], r['bill_key']) for r in R if r['current']); dec = {(r['topic_key'], r['bill_key']) for r in R if r['record_kind'] == 'decision'}
    bad += [('one-current', f'{b}: {n} current records') for (_, b), n in cur.items() if n > 1] + [('one-current', f'{b}: no current record') for _, b in dec - set(cur)]
    for r in R:
        if r['superseded_by']:
            n = by.get(r['superseded_by'])
            if not n or n['bill_key'] != r['bill_key'] or n['decided_at'] <= r['decided_at']: bad.append(('chain', f'{r["bill_key"]}: replaced by a record that is missing, older or about another bill'))
    return bad


def check(R, F): return [(r['bill_key'], c, w) for r in R for c, w in one(r, F)] + [('-', c, w) for c, w in together(R)]


def controls(R, F):
    """Each tamper changes one thing in a copy. It must be really there, and it must set off its own check; what else fires is printed."""
    pick = lambda f: next((i for i, r in enumerate(R) if f(r)), None)
    ruled = lambda c: any(q['role'] == 'decides' and q['id'] != 'ladder' and q['result_named_by_rule'] for q in c['rules'])
    dec = pick(lambda r: r['current'] and r['decisive_clause_in_text'] == 'exact' and (r['answer'] or '').startswith('rung') and r['answer_named_by_rules'] and r['rulings'] and r['rules'][0]['version'])
    chg = pick(lambda r: r['outcome'] == 'answered' and any(map(ruled, r['changes'] or []))); test = pick(lambda r: r['record_kind'] == 'method-test')
    rep = pick(lambda r: r['superseded_by']); held = pick(lambda r: r['outcome'] == 'held' and ANSWER.match(r['proposed_answer'] or ''))
    k = next(i for i, c in enumerate(R[chg]['changes']) if ruled(c)) if chg is not None else None
    dq = lambda r: next(q for q in r['changes'][k]['rules'] if q['role'] == 'decides')
    differs = lambda r, ids: next(x for x in ('rung 1', 'rung 5', 'rung 2', 'rung 3', 'rung 4') if x not in stated(' '.join(' '.join(rule_lines(F.rules(r)).get(i, [])) for i in ids)) | {c['result'] for c in r['changes'] or []})
    CANNON = 'No person may own a cannon after the first day of March.'
    T = [('a quote that is not in the bill', 'quote', dec, lambda r: r.update(decisive_clause=CANNON)),
         ('one word of the quote changed', 'quote', dec, lambda r: r.update(decisive_clause=' '.join(r['decisive_clause'].split()[:-2] + ['zebra'] + r['decisive_clause'].split()[-1:]))),
         ('the words of one change are not in the bill', 'quote', chg, lambda r: r['changes'][k].update(words=CANNON)),
         ('an unknown ruling id', 'rule-id', dec, lambda r: (r['rules'][0].update(id='gun-policy.s5-made-up'), r.update(rulings=['gun-policy.s5-made-up']))),
         ('a deciding rule that decides nothing', 'rule-id', chg, lambda r: r.update(deciding_rule='gun-policy.s5-made-up', unknown={a: b for a, b in r['unknown'].items() if a != 'deciding_rule'})),
         ('a change: result differs from its rule', 'result', chg, lambda r: r['changes'][k].update(result=differs(r, [dq(r)['id']]))),
         ('a bill: answer differs from its rules', 'result', dec, lambda r: r.update(answer=differs(r, r['rulings']))),
         ('NO RULE with a deciding rule', 'result', chg, lambda r: r['changes'][k].update(result='NO RULE')),
         ('the quoted rule words are not in the rule', 'rule-quote', chg, lambda r: dq(r).update(quote='A cannon is always rung one')),
         ('a missing version', 'version', dec, lambda r: r['rules'][0].update(version=None)),
         ('a version of another text', 'version', dec, lambda r: r['rules'][0].update(version=sha('another text'))),
         ('two current records for one bill', 'one-current', rep, lambda r: r.update(current=True, status='draft', superseded_by=None)),
         ('no current record for a bill', 'one-current', dec, lambda r: r.update(current=False, status='superseded', superseded_by=r['id'])),
         ('replaced by a record of another bill', 'chain', rep, lambda r: r.update(superseded_by=R[dec]['id'])),
         ('replaced by itself', 'chain', dec, lambda r: r.update(current=False, status='superseded', superseded_by=r['id'])),
         ('replaced, but by nothing', 'limits', dec, lambda r: r.update(current=False, status='superseded')),
         ('a run answer marked accepted', 'record-only', dec, lambda r: r.update(accepted=True)),
         ('a held bill given its proposed answer', 'record-only', held, lambda r: r.update(answer=r['proposed_answer'], unknown={a: b for a, b in r['unknown'].items() if a != 'answer'})),
         ('a method test made current', 'current', test, lambda r: r.update(current=True)),
         ('a current decision called not current', 'current', dec, lambda r: r.update(current=False)),
         ('an answer the table does not allow', 'limits', dec, lambda r: r.update(answer='3')),
         ('a confidence the table does not allow', 'limits', dec, lambda r: r.update(confidence='sure', unknown={a: b for a, b in r['unknown'].items() if a != 'confidence'})),
         ('an unknown value with no reason', 'unknown', dec, lambda r: r['unknown'].pop('confidence', None)),
         ('a field left out', 'shape', dec, lambda r: r.pop('direction_basis')),
         ('another bill text', 'bill-text', dec, lambda r: r['bill_text'].update(sha256=sha('x'))),
         ('another rung wording', 'ladder', dec, lambda r: r['ladder']['rung_sha256'].update({'3': sha('x')})),
         ('a model the run did not use', 'model', dec, lambda r: r['models'][0].update(model='claude-opus-4-1')),
         ('another prompt', 'source', dec, lambda r: r['run']['prompts'][0].update(sha256=sha('x'))),
         ('a sealed folder', 'sealed', dec, lambda r: r['run'].update(path='x/live-audit-2026-12-21/run-p1'))]
    base = check(R, F); out = [f'untouched: {len(R)} records, {len(base)} faults']; ok = not base and dec is not None; reached = set(); skipped = 0
    for name, want, i, f in T:
        if i is None: skipped += 1; out.append(f'not run | {name} | no record here can carry it'); continue
        r = copy.deepcopy(R[i]); f(r); there = r != R[i]; got = [c for c, _ in one(r, F)] + [c for c, _ in together(R[:i] + [r] + R[i + 1:])]
        good = there and want in got; ok &= good; reached |= {want} if good else set()
        out.append(f'{"caught" if good else "MISSED"} | {name} | applied: {there} | expected: {want} | fired: {", ".join(sorted(set(got))) or "nothing"} | {R[i]["bill_key"]}')
    for p in ('run-p1/x.json', 'run-p2/x.json', 'shadow/ledger.jsonl', 'x/../run-p1/x.json'):
        try: rd(os.path.join(F.root, 'live-audit-2026-12-21', p)); good = False
        except Refused: good = True
        ok &= good; out.append(f'{"caught" if good else "MISSED"} | reading live-audit-2026-12-21/{p} | refused before opening: {good}')
    try: guard(os.path.join(F.root, 'live-audit-plan-2026-12-21', 'x')); out.append('allowed | a folder with a near name is not refused')
    except Refused: ok = False; out.append('MISSED | a folder with a near name is refused too')
    never = (set(re.findall(r"no\('([a-z-]+)'", open(__file__).read())) | {'one-current', 'chain'}) - reached
    out.append(f'checks no control reached: {", ".join(sorted(never)) or "none"}')
    return ok, '\n'.join(out + [f'{len(T) - skipped} tampers + 4 sealed paths: {"ALL CAUGHT" if ok else "NOT ALL CAUGHT"}' + (f'; {skipped} not run' if skipped else '')])


def coverage(R):
    has = lambda r, k: r[k] not in (None, []); dv = lambda r: [q for q in r['rules'] if q['role'] != 'set aside']
    F = [(k, lambda r, k=k: has(r, k)) for k in ('answer', 'decisive_clause', 'explanation', 'why_not_others', 'direction', 'confidence', 'method', 'proposed_rule', 'earlier_answer', 'bill_id', 'rulings', 'deciding_rule', 'changes', 'bill_text', 'positions', 'decided_at')]
    F += [('deciding words found in the bill', lambda r: bool(r['decisive_clause_in_text'])), ('a rule or rung used', lambda r: bool(dv(r))), ('a version for every rule used', lambda r: bool(dv(r)) and all(q['version'] for q in dv(r))),
          ('ladder revision', lambda r: r['ladder']['revision'] is not None), ('a model for every step', lambda r: all(m['model'] for m in r['models'])), ('could load in CA_0751 but for being record only', lambda r: len(blocks(r)) == 1)]
    G = [(n, [r for r in R if f(r)]) for n, f in (('answered', lambda r: r['current'] and r['outcome'] == 'answered'), ('held', lambda r: r['current'] and r['outcome'] == 'held'),
         ('replaced', lambda r: r['status'] == 'superseded'), ('method tests', lambda r: r['record_kind'] == 'method-test'))]
    out = ['field | ' + ' | '.join(f'{n} ({len(L)})' for n, L in G)] + [f'{n} | ' + ' | '.join(str(sum(map(f, L))) for _, L in G) for n, f in F]
    C = [c for r in R for c in r['changes'] or []]
    out.append(f'changes: {len(C)}; their words in the bill {sum(bool(c["words_in_text"]) for c in C)}; no rule {sum(c["result"] == "NO RULE" for c in C)}; every fitting rule asked for {sum(c["all_fitting_rules_listed"] for c in C)}')
    say = lambda L: ', '.join(L) or 'none'
    out.append('answers the cited rules do not name (a warning, not a fault): ' + say([f'{r["bill_key"]} ({r["answer"]})' for r in R if r['current'] and r['answer'] and r['answer_named_by_rules'] is False]))
    out.append('deciding words not found in the bill by this check: ' + say([f'{r["bill_key"]} (the run\'s own check: {r["run"].get("quote_check")})' for r in R if r['decisive_clause_in_text'] is False]))
    return '\n'.join(out)


def main():
    R = jl(opt('--records', required=True, usage=USAGE)); F = Files(os.path.abspath(opt('--root', ROOT)), opt('--rulings'))
    if not R: print('no records: nothing was checked'); return 2
    if '--controls' in sys.argv: ok, t = controls(R, F); print(t); return 0 if ok else 1
    if '--coverage' in sys.argv: print(coverage(R)); return 0
    bad = check(R, F); [print(*b, sep=' | ') for b in bad]; print(f'{len(R)} records checked ({sum(r["current"] for r in R)} current), {len(bad)} faults'); return 1 if bad else 0


if __name__ == '__main__':
    try: sys.exit(main())
    except Refused as e: print(f'REFUSED: {e}', file=sys.stderr); sys.exit(2)
