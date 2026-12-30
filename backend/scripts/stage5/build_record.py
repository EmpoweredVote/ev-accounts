"""The reasoning record: one JSON line per bill decision, built from finished run folders. A record says what was decided,
on which words, by which rules (with the version of each), by which model, and what is not known. It is what where_used.py
searches when a ruling, a rung or a model changes. Files only: nothing writes essentials.bill_rung_decisions (CA_0751) yet,
and every record here is a run's answer, never the accepted answer of a bill table. Not the voting record.

usage: python3 -I scripts/stage5/build_record.py --out <records.jsonl> [--run <checker run folder>]... [--method-test <proof folder>]...
                                                 [--rulings <dir>] [--root <dir>]

--run          a folder with exam.json and run/ (checker.py decide has written run/decisions.jsonl). Its rules are the
               exam's `rulings_dir`, or --rulings; refused when the exam's hash of them differs.
--method-test  the proof test of 2026-12-22 (E1b): its own k4.py combines its steps, run from its folder.
--root         the folder the run folders sit in (default: the bill-reader-calibration research folder). Records name
               their files from there.

A rebuild may add records and mark old ones replaced. It refuses to drop a record or to change what one says. It writes
only --out, never inside a run folder, and opens no answer key, no score and no sealed folder (_reclib.guard).

The reader's record (_reader_record.py, an option of the reader prompt). When a run asked for it, `changes`,
`deciding_rule`, `why_not_others` and `direction` come from it: reader 1's when the readers agree, both readers' kept in
`positions`. A malformed one is printed, kept in `positions[].record_faults`, and its fields are unknown with that reason.
When the run did not ask, those fields are unknown, as before. Every empty field has its reason in `unknown`.

Rule roles: `decides`, `also fits` (fits a change, another rule decided), `cited` (listed by a reader or the panel judge,
which one decided is not said), `set aside`. A version is the hash of the ruling's body (coder_line_hash's function)."""
import datetime, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, opts
from _reclib import *
import _models, _reader_record as rr

USAGE = 'build_record.py --out <records.jsonl> [--run <folder>]... [--method-test <folder>]... (see the file header)'


def norm(a): a = str(a or '').strip(); return f'rung {a}' if re.fullmatch(r'[1-9]', a) else a or None
def when(p): return datetime.datetime.fromtimestamp(os.path.getmtime(guard(p)), datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def prompt_ref(step, p, root, want=None):
    s = fsha(p)
    if want and s != want: raise Refused(f'{p}: not the prompt the exam pinned; nothing written')
    return {'step': step, 'path': os.path.relpath(os.path.realpath(p), os.path.realpath(root)), 'sha256': s}


def model(p, want):
    """The exam's model for this step, only when the step's own result file names it."""
    try: return want if want in js(p)['modelUsage'] else None
    except FileNotFoundError: return None


def who(name, models):
    """One read's exact model, and how it read when it was not a plain read: 'method/question-list@opus' was answered by this run's Opus."""
    m = name.rsplit('@', 1)[-1].replace('anthropic/', ''); return {'model': models.get(m, m), **({'method': name.split('@')[0]} if '@' in name else {})}


def blank(source, bill, stage, topic, topic_id):
    return {'id': rid(source, bill, stage), 'topic_key': topic, 'topic_id': topic_id, 'bill_key': bill, 'bill_id': None,
            'record_kind': None, 'record_only': True, 'accepted': False, 'current': False, 'outcome': None, 'held_by': None, 'outcome_why': None,
            'answer': None, 'proposed_answer': None, 'direction': None, 'direction_basis': None, 'decisive_clause': None, 'decisive_clause_in_text': None, 'explanation': None,
            'why_not_others': None, 'rulings': [], 'rules': [], 'deciding_rule': None, 'answer_named_by_rules': None, 'changes': None, 'opposite': None, 'proposed_rule': None,
            'confidence': None, 'earlier_answer': None, 'positions': [], 'method': None, 'status': 'draft', 'superseded_by': None, 'decided_at': None, 'decided_at_basis': None,
            'ladder': None, 'bill_text': None, 'models': [], 'run': None, 'rules_altered': None,
            'unknown': {'bill_id': 'not looked up: this step does not read the database', 'earlier_answer': 'the run does not record it; the answer key was not opened'}}


def finish(r):
    """Marks every empty field that has no reason yet, so an empty field is never silent."""
    for k, why in (('decided_at', 'no file to date it by'), ('direction', 'the source states none'), ('topic_id', 'no ladder revision on file for this topic')):
        if r[k] is None: r['unknown'].setdefault(k, why)
    r['unknown'] = {k: v for k, v in r['unknown'].items() if r[k] in (None, [])}
    return r


def text_ref(prompt_file, root):
    t = bill_section(rd(prompt_file))
    return {'sha256': sha(t), 'what': 'the bill section of the reader prompt, without the line that says why it was sent (e1lib.bill_section)',
            'path': os.path.relpath(os.path.realpath(prompt_file), os.path.realpath(root))}, views(t)


def named(answer, ids, lines):
    if not answer or not ids: return None
    return fits(answer, set().union(*(stated(' '.join(lines.get(i, []))) for i in ids)))


# ---- the reader's record ----

def ladder_rule(result, role, by, lad, **more):
    n = result[5:] if result.startswith('rung ') else None; h = lad['rung_sha256'].get(n) if n else lad['question_sha256']
    return {'id': 'ladder', 'rung': n, 'role': role, 'by': by, 'version': h, 'line_version': None, 'shown_sha256': h, 'version_basis': 'hash of the rung (or question) text', **more}


def reader_changes(rec, by, rules, lines, store, lad, v):
    """A well-formed reader's record as `changes`, in the shape the proof test's records have."""
    out = []
    for c in rec['changes']:
        R = []
        for q in c['rules']:
            role = 'decides' if q['id'] == c['decides'] else 'also fits'
            ok = bool(found(q['quote'], [fold(rule_text(rules, lines, q['id'], c['result']))]))
            if q['id'] == 'ladder': R.append(ladder_rule(c['result'], role, by, lad, quote=q['quote'], quote_in_rule=ok, result_named_by_rule=True if c['result'].startswith('rung') else None))
            else: R.append(rule_ref(q['id'], lines, store, role, by, quote=q['quote'], quote_in_rule=ok, result_named_by_rule=fits(c['result'], stated(' '.join(lines.get(q['id'], []))))))
        out.append({'change': c['change'], 'words': c['words'], 'more_words': [], 'words_in_text': found(c['words'], v), 'before': c['before'], 'after': c['after'], 'reaches': None,
                    'result': c['result'], 'result_after_checks': None, 'failed_check': None, 'direction': None if c['direction'] == 'neither' else c['direction'], 'rules': R,
                    'all_fitting_rules_listed': True, 'why': c['why'], 'challenge': None})
    return out


def use_reader_record(r, recs, agree, rules, lines, store, v):
    """Fills the record's own fields from the readers' records. `recs`: {reader n: (record, malformed faults)}."""
    u, say = r['unknown'], {}
    good = {n: rec for n, (rec, bad) in recs.items() if not bad}
    for n, (rec, bad) in recs.items():
        if bad: say[n] = f'reader {n}: record malformed: {"; ".join(bad)}'
    if not agree:
        why = 'the readers did not decide this bill; each reader\'s record is in positions'
        for k in ('changes', 'deciding_rule', 'why_not_others'): u[k] = why
        return []
    if 1 not in good:
        for k in ('changes', 'deciding_rule', 'why_not_others'): u[k] = say.get(1, 'reader 1 was not asked for it')
        return []
    rec = good[1]; r['changes'] = reader_changes(rec, 'reader 1', rules, lines, store, r['ladder'], v)   # reader 1's; reader 2's is in positions
    if not r['changes']: u['changes'] = 'reader 1 lists no change: it could not read the bill'
    r['why_not_others'] = ' '.join(f'{o["rung"]}: {o["why_not"]}' for o in rec['other_rungs']) or None
    if not r['why_not_others']: u['why_not_others'] = 'reader 1 names no other rung'
    d = {n: x['deciding_rule'] for n, x in good.items()}
    if len(set(d.values())) > 1: u['deciding_rule'] = f'the readers name different ones: {d[1]} (reader 1), {d[2]} (reader 2)'
    elif d[1] == rr.NO_RULE: u['deciding_rule'] = f'{rr.NO_RULE}: reader 1 found no rule that decides' if len(d) == 1 else f'{rr.NO_RULE}: both readers found no rule that decides'
    else: r['deciding_rule'] = d[1]
    if rec['direction'] in ('restricting', 'loosening'): r['direction'], r['direction_basis'] = rec['direction'], 'reader 1'
    else: u['direction'] = {'both': 'reader 1: the changes show both sides', 'neither': 'reader 1: no change shows a side'}[rec['direction']]
    # every rule either reader's record names, once, in its strongest role
    roles = {}
    for n, x in good.items():
        for c in x['changes']:
            for q in c['rules']: roles.setdefault((q['id'], c['result'] if q['id'] == 'ladder' else None), {}).setdefault('decides' if q['id'] == c['decides'] else 'also fits', []).append(f'reader {n}')
        if x['deciding_rule'] not in (rr.NO_RULE, 'ladder'): roles.setdefault((x['deciding_rule'], None), {}).setdefault('decides', []).append(f'reader {n}')
    return [(i, res, 'decides' if 'decides' in w else 'also fits', list(dict.fromkeys(w.get('decides') or w['also fits']))) for (i, res), w in roles.items()]


# ---- a checker run ----

def checker_run(folder, ctx):
    X, root = os.path.abspath(guard(folder)), ctx['root']; R = f'{X}/run'; exam = js(f'{X}/exam.json'); src = run_id(X, root)
    models = _models.named_in(exam, f'{X}/exam.json') or dict(_models.DEFAULT); opus = models['opus']; out = []
    topic = exam.get('topic_key') or exam.get('topic') or opt('--topic')
    if not topic: raise Refused(f'{X}/exam.json names no topic: give it with --topic <key>')
    rev, store, pinned = revision(topic), run_store(exam, ctx['rulings']), exam.get('prompt_sha256') or {}
    run = {'id': src, 'path': f'{src}/run', 'exam_sha256': fsha(f'{X}/exam.json')}
    early = f'{R}/decisions-through-g2.jsonl'; first = {d['bill']: d for d in jl(early)} if os.path.exists(early) else {}

    def one(d, stage, decfile):
        b = d['bill']; D = f'{R}/{b}'; r = blank(src, b, stage, topic, rev['topic_id']); u = r['unknown']; g0 = d['g0']; pn = d.get('panel'); final = stage == 'final'
        rules = rules_part(rd(f'{D}/reader-1.md')); lines = rule_lines(rules); r['record_kind'] = 'decision'
        r['run'] = {**run, 'stage': stage, 'decisions_file': f'{src}/run/{os.path.basename(decfile)}', 'decisions_sha256': fsha(decfile),
                    'prompts': [prompt_ref(f'reader {n}', f'{D}/reader-{n}.md', root, pinned.get(f'{b}/reader-{n}.md')) for n in (1, 2)]}
        r['ladder'] = ladder_ref(rules, rev); r['bill_text'], v = text_ref(f'{D}/reader-1.md', root)
        r['method'] = 'panel' if d['decided_by'] == 'panel' else 'checker'
        r['outcome'] = 'answered' if d['result'] == 'apply' else 'held'; r['held_by'], r['outcome_why'] = d['held_by'], d['why']
        a = norm(d['answer']); r['answer' if r['outcome'] == 'answered' else 'proposed_answer'] = a
        if r['outcome'] == 'held': u['answer'] = 'held: no answer was given' + (f'; {a} was proposed' if a else '')
        cited, stamp, recs = [], [], {}
        for n in (1, 2):
            j = js(f'{D}/reader-{n}.json'); m = model(f'{R}/wave/read-{b}-{n}.result.json', opus); r['models'].append({'step': f'reader {n}', 'model': m}); stamp.append(f'{D}/reader-{n}.json')
            pos = {'who': f'reader {n}', 'model': m, 'answer': j['answer'], 'argument': j.get('reasoning'), 'quote': j.get('quote'), 'rulings': j.get('rulings') or []}
            pt = rd(f'{D}/reader-{n}.md')
            if rr.asked(pt):
                bad, off = rr.problems(j, len(r['ladder']['rung_sha256']), pt); recs[n] = (j.get('record'), bad)
                pos.update(record=j.get('record'), record_faults=[f'malformed: {x}' for x in bad] + off)
                if final: ctx['faults'] += rr.report(b, {f'reader {n}': pos['record_faults']})
            r['positions'].append(pos)
            if not pn: cited += [(i, f'reader {n}') for i in pos['rulings']]
        pf = f'{D}/panel.json'
        if final and os.path.exists(pf):
            p = js(pf); stamp.append(pf); T = f'{R}/panel/{b}'; judge = (p.get('run_models') or models)['opus']
            for m in p['models']:
                o = js(f'{T}/outside/{m.replace("/", "__", 1)}.json'); r['models'].append({'step': 'panel decider', **who(m, models)})
                r['positions'].append({'who': 'panel decider', **who(m, models), 'answer': o['answer'], 'argument': o['reasoning'], 'quote': o['quote'], 'rulings': o['rulings']})
            for n, j in enumerate(p['reads'], 1):
                r['models'].append({'step': f'panel judge read {n}', 'model': judge}); r['run']['prompts'].append(prompt_ref(f'panel judge read {n}', f'{T}/judge-{n}.md', root))
                r['positions'].append({'who': f'panel judge read {n}', 'model': judge, 'answer': norm(j['answer']), 'argument': j['explanation'], 'quote': j['decisive_clause'], 'rulings': j['rulings']})
            if pn: cited = [(i, 'panel judge') for i in p['rulings']]
        for m, j in ((d.get('g3') or {}).get('answers') or {}).items():
            r['models'].append({'step': 'third check', **who(j['model'], models)})
            r['positions'].append({'who': 'third check', **who(j['model'], models), 'answer': j['answer'], 'argument': j['reasoning'], 'quote': j.get('quote'), 'rulings': j.get('rulings') or []})
        if pn:
            r.update({k: p[k] for k in ('decisive_clause', 'explanation', 'why_not_others', 'proposed_rule', 'confidence', 'direction')}); r['direction_basis'] = 'the panel judge' if p['direction'] else None
            if not p['direction']: u['direction'] = 'the panel judge gave none'
            if not p['proposed_rule']: u['proposed_rule'] = 'the panel judge proposed none'
        else:
            for k in ('why_not_others', 'proposed_rule', 'confidence'): u[k] = 'readers are not asked for it'
            if g0['kind'] == 'agree':
                j = js(f'{D}/reader-1.json'); r['decisive_clause'], r['explanation'] = j['quote'] or None, j['reasoning']   # reader 1's; reader 2's is in positions
                if side(topic, a): r['direction'], r['direction_basis'] = side(topic, a), SIDES[topic][1]
                else: u['direction'] = 'readers are not asked for it'
            else:
                u['decisive_clause'] = u['explanation'] = 'the readers did not agree, so no words decided; each reader\'s are in positions'; u['direction'] = 'no answer'
        by, extra = {}, []
        if recs and not pn: extra = use_reader_record(r, recs, g0['kind'] == 'agree', rules, lines, store, v)
        elif recs: u['changes'] = u['deciding_rule'] = 'the panel decided, and its judge is not asked for it; each reader\'s record is in positions'
        for i, w in cited: by.setdefault(i, []).append(w) if w not in by.get(i, []) else None
        have = {i for i, *_ in extra}
        r['rules'] = [ladder_rule(res, role, w, r['ladder']) if i == 'ladder' else rule_ref(i, lines, store, role, w) for i, res, role, w in extra] + \
                     [rule_ref(i, lines, store, 'cited', w) for i, w in by.items() if i not in have]
        r['rulings'] = list(by) + [i for i, _, role, _ in extra if role == 'decides' and i != 'ladder' and i not in by]
        if not r['rules']: u['rules'] = 'no ruling was cited'
        if not r['rulings']: u['rulings'] = 'no ruling was cited'
        for k, why in (('deciding_rule', 'the source lists rulings but not which one decided'), ('changes', 'the source does not list the changes one by one'),
                       ('opposite', 'the source does not record it apart')): u.setdefault(k, why)   # a reader's record gave its own reason above
        r['answer_named_by_rules'] = answer_named(r, lines)
        if r['answer_named_by_rules'] is None: u['answer_named_by_rules'] = 'no ruling cited, no answer, or the cited lines name no result this program can read'
        r['decisive_clause_in_text'] = found(r['decisive_clause'], v)
        r['run']['quote_check'] = (d.get('gq') or {}).get('result')
        if not r['decisive_clause']: u['decisive_clause_in_text'] = 'no deciding words'
        r['decided_at'], r['decided_at_basis'] = max(map(when, stamp)), 'time of the last answer file this decision rests on'
        return finish(r)

    for d in jl(f'{R}/decisions.jsonl'):
        b = d['bill']; f = first.get(b)
        if d['g0']['kind'] in ('text-fault', 'not-sent', 'no-verdict'): ctx['skipped'].append(f'{src} {b}: {d["g0"]["kind"]}: no two reader answers to record'); continue
        # The readers' hold was final until the panel read the bill: a decision that was replaced, so it is kept.
        if f and f['held_by'] == 'G0' and os.path.exists(f'{R}/{b}/panel.json'): out.append(one(f, 'readers', early))
        out.append(one(d, 'final', f'{R}/decisions.jsonl'))
    return out


def answer_named(r, lines):
    """Do the rules the answer rests on name this result at all? A record with `changes` is judged by them."""
    a = r['answer'] or r['proposed_answer']
    if r['changes'] is not None: return a in {c['result'] for c in r['changes']} | {(r['opposite'] or {}).get('result')} if (a or '').startswith('rung') else None
    return named(a, r['rulings'], lines)


# ---- the proof test (E1b) ----

def proof_run(folder, ctx):
    X, root = os.path.abspath(guard(folder)), ctx['root']; e1, k4 = proof_tools(X); src = run_id(X, root)
    exam = js(f'{X}/exam.json'); opus = exam['models']['opus']; topic = exam['topic_key']; rev = revision(topic); out = []
    base = js(f'{e1.W7}/exam.json')   # the run whose prompts and rules the test re-used
    store = {**run_store(base, ctx['rulings']), **run_only(e1)}; later = {k: js(f'{X}/built-{k}.json') for k in ('k2', 'k3')}
    gone = {t['bill']: t for t in js(f'{X}/t3-removed.json')}
    for it in js(f'{X}/items.json'):
        c, b, S = it['code'], it['bill'], it['set']; D = f'{X}/run/{c}'
        if S in ('T6P', 'T6S'): ctx['skipped'].append(f'{src} {S} {b}: a hand-written proof'); continue   # it tests the checker, it is not a decision about the bill
        rtext = rd(f'{X}/rules/{it["rules"]}.txt'); lines = rule_lines(rtext); r = blank(src, b, f'{S} {c}', topic, rev['topic_id']); u = r['unknown']; r['record_kind'] = 'method-test'
        k1, k2 = js(f'{D}/k1.json'), js(f'{D}/k2.json'); k3 = js(f'{D}/k3.json') if os.path.exists(f'{D}/k3.json') else None
        steps = [('k1', k1), ('k2', k2)] + ([('k3', k3)] if k3 else []); want = {'k1': exam['prompt_sha256'].get(f'{c}/k1.md'), **{k: x.get(c) for k, x in later.items()}}
        r['run'] = {'id': src, 'path': f'{src}/run/{c}', 'exam_sha256': fsha(f'{X}/exam.json'), 'stage': S, 'rules_file': f'{src}/rules/{it["rules"]}.txt',
                    'rules_sha256': fsha(f'{X}/rules/{it["rules"]}.txt'), 'prompts': [prompt_ref(k, f'{D}/{k}.md', root, want[k]) for k, _ in steps]}
        r['rules_altered'] = 'bill names blanked; one proposed rule added (supporting-part)' + ('; rule order shuffled' if S == 'T4B' else '') + \
            (f'; the ruling that answers this bill was removed: {", ".join(re.findall(r"^- .*?\[([^\]]+)\]", chr(10).join(gone[b]["dropped"]), re.M))}' if S == 'T3' else '')
        r['models'] = [{'step': k, 'model': model(f'{X}/run/wave/{k}-{c}.result.json', opus)} for k, _ in steps] + [{'step': 'k4', 'model': 'program'}]
        r['ladder'] = ladder_ref(rtext, rev); r['bill_text'], v = text_ref(f'{e1.W7}/run/{b}/reader-1.md', root)
        a = k4.answer(b, rtext, k1, k2, k3); ans = a['answer']; r['outcome'] = 'held' if ans == 'HOLD' else 'answered'; r['outcome_why'] = a['why']
        if ans == 'HOLD': r['held_by'] = 'k4'; u['answer'] = 'held: no answer was given'
        else: r['answer'] = ans
        verdict = {x['act']: x for x in (k3 or {}).get('verdicts', [])}; r['changes'] = []; rules = []
        for x, p, z in zip(k1['acts'], k2['proofs'], a['acts']):
            R = []
            if p.get('rule'):
                i, q = p['rule']['id'], p['rule']['quote']; ok = k4.rule_ok(p['rule'], p['result'], rtext)
                if i == 'ladder': R.append(ladder_rule(p['result'], 'decides', 'k2', r['ladder'], quote=q, quote_in_rule=ok, result_named_by_rule=True if p['result'].startswith('rung') else None))
                else: R.append(rule_ref(i, lines, store, 'decides', 'k2', quote=q, quote_in_rule=ok, result_named_by_rule=fits(p['result'], stated(' '.join(lines.get(i, []))))))
            for n in p['neighbours']:
                R.append(rule_ref(n['id'], lines, store, 'set aside', 'k2', why_not=n['why_not']) if n['id'] != 'ladder' else
                         {'id': 'ladder', 'rung': None, 'role': 'set aside', 'by': 'k2', 'version': None, 'line_version': None, 'shown_sha256': None, 'version_basis': 'unknown: the step did not say which rung', 'why_not': n['why_not']})
            t = verdict.get(x['act'])
            r['changes'].append({'change': x['act'], 'words': x['words'], 'more_words': x['more_words'], 'words_in_text': found(x['words'], v), 'before': x['before'], 'after': x['after'], 'reaches': x['reaches'],
                'result': p['result'], 'result_after_checks': z['result'], 'failed_check': z['why'], 'direction': p.get('side') or side(topic, p['result']), 'rules': R, 'all_fitting_rules_listed': False,
                'why': p['why'], 'challenge': {k: t[k] for k in ('verdict', 'quote', 'why')} if t else None})
            rules += R
        o = k2.get('opposite')
        if o:
            q = rule_ref(o['rule']['id'], lines, store, 'decides', 'k2 (opposite directions)', quote=o['rule']['quote'], quote_in_rule=k4.rule_ok(o['rule'], '', rtext), result_named_by_rule=None); rules.append(q)
            r['opposite'] = {'kind': o['kind'], 'changes': o['acts'], 'result': o['result'], 'why': o['why'], 'rule': q, 'challenge': {k: verdict['opposite'][k] for k in ('verdict', 'quote', 'why')} if 'opposite' in verdict else None}
        else: u['opposite'] = 'the source states none: the changes do not sit on both sides'
        seen = set()
        for q in rules:   # the bill-level list: each rule once per role, without the per-change words
            k = (q['id'], q.get('rung'), q['role'])
            if k not in seen: seen.add(k); r['rules'].append({x: q.get(x) for x in ('id', 'rung', 'role', 'by', 'version', 'line_version', 'shown_sha256', 'version_basis') if x != 'rung' or q['id'] == 'ladder'})
        r['rulings'] = [q['id'] for q in r['rules'] if q['role'] == 'decides' and q['id'] != 'ladder']
        if not r['rulings']: u['rulings'] = 'no ruling decided a change'
        dec = [x for x in r['changes'] if x['result'] == ans] or (r['changes'] if ans == 'no-rung' and len(r['changes']) == 1 else [])
        did = {q['id'] for x in dec for q in x['rules'] if q['role'] == 'decides'}
        if o and ans != 'HOLD': did = {o['rule']['id']}
        if len(did) == 1 and ans != 'HOLD': r['deciding_rule'] = did.pop()
        else: u['deciding_rule'] = 'held: no answer' if ans == 'HOLD' else 'several rules decide together; see changes'
        if ans != 'HOLD' and dec: r['decisive_clause'], r['decisive_clause_in_text'] = dec[0]['words'], dec[0]['words_in_text']; r['explanation'] = ' '.join(f'Change {x["change"]}: {x["why"]}' for x in dec)
        else: u['decisive_clause'] = u['decisive_clause_in_text'] = u['explanation'] = 'held: no answer' if ans == 'HOLD' else 'no single change decided; each change has its own words and reason'
        sides = {x['direction'] for x in r['changes'] if x['direction']}
        if ans == 'HOLD': u['direction'] = 'held: no answer'
        elif len(sides) == 1: r['direction'], r['direction_basis'] = sides.pop(), 'every change that shows a side shows this one'
        else: u['direction'] = 'the changes show both sides' if sides else 'no change shows a side'
        r['answer_named_by_rules'] = answer_named(r, lines)
        if r['answer_named_by_rules'] is None: u['answer_named_by_rules'] = 'the answer is not a rung'
        for k in ('why_not_others', 'proposed_rule', 'confidence'): u[k] = 'this method is not asked for it'
        u['method'] = 'CA_0751 has no value for this method'
        r['decided_at'], r['decided_at_basis'] = max(when(f'{D}/{k}.json') for k, _ in steps), 'time of the last answer file this decision rests on'
        out.append(finish(r))
    return out


def chain(R):
    """One current decision per bill: the latest. The one before it is kept and marked replaced. A method test never becomes current."""
    by = {}
    for r in R:
        r['current'], r['status'], r['superseded_by'] = False, 'draft', None
        if r['record_kind'] == 'decision': by.setdefault((r['topic_key'], r['bill_key']), []).append(r)
    for L in by.values():
        L.sort(key=lambda r: r['decided_at'])
        if any(a['decided_at'] == b['decided_at'] for a, b in zip(L, L[1:])): raise Refused(f'{L[0]["bill_key"]}: two decisions with one time; which came later is not known. Nothing written.')
        for a, b in zip(L, L[1:]): a['status'], a['superseded_by'] = 'superseded', b['id']
        L[-1]['current'] = True
    return R


def said(r): return {k: v for k, v in r.items() if k not in ('current', 'status', 'superseded_by')}


def main():
    out = os.path.abspath(guard(opt('--out', required=True, usage=USAGE))); runs, tests = opts('--run'), opts('--method-test')
    if not runs and not tests: sys.exit('usage: ' + USAGE)
    ctx = {'root': os.path.abspath(opt('--root', ROOT)), 'rulings': opt('--rulings'), 'skipped': [], 'faults': []}
    for d in runs + tests:
        if os.path.realpath(out).startswith(os.path.realpath(d) + os.sep): raise Refused(f'{out} is inside {d}: a finished run is never written in')
    new = {r['id']: r for f, L in ((checker_run, runs), (proof_run, tests)) for d in L for r in f(d, ctx)}
    if not new: raise Refused('no record built: nothing written')
    old = {r['id']: r for r in jl(out)} if os.path.exists(out) else {}
    bad = [i for i in old if i in new and said(old[i]) != said(new[i])]
    if bad: raise Refused(f'{len(bad)} record(s) on file would change what they say (first: {bad[0]}, {old[bad[0]]["bill_key"]}): nothing written. A new decision needs a new record.')
    R = chain(list({**old, **new}.values()))
    with open(out + '.tmp', 'w', encoding='utf-8') as f: f.writelines(json.dumps(r, ensure_ascii=False) + '\n' for r in R)
    os.replace(out + '.tmp', out)
    for x in ctx['faults']: print(x)
    print(f'{len(R)} records ({len(set(new) - set(old))} new, {len(old)} were on file): {sum(r["current"] for r in R)} current, {sum(r["status"] == "superseded" for r in R)} replaced, '
          f'{sum(r["record_kind"] == "method-test" for r in R)} method tests. Readers\' records with something wrong: {len(ctx["faults"])}. Not recorded: {len(ctx["skipped"])}')
    for x in ctx['skipped']: print(f'  not recorded: {x}')


if __name__ == '__main__':
    try: main()
    except Refused as e: print(f'REFUSED: {e}', file=sys.stderr); sys.exit(2)
