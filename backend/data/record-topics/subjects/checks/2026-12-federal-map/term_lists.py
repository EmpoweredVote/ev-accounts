"""Term stability (Haiku x3 vs Opus) and the three term lists: auto-confirm, fix, operator decision.
usage: python3 term_lists.py <backend> <results.json> <haiku-terms-prefix> <out.json>"""
import json, sys, glob, collections
B, RES, HPRE, OUT = sys.argv[1:5]
op = {r['subject']: r for r in json.load(open(f'{B}/data/record-topics/crs-subject-map/proposals-2026-12-01.json'))['rows']}
H = [{r['subject']: r['proposal'] for r in json.load(open(f))['rows']} for f in sorted(glob.glob(f'{HPRE}-run*.json'))]
R = json.load(open(RES)); T = {t['term']: t for t in R['terms']}
sl = json.load(open(f'{B}/data/record-topics/subjects/subject-list.json')); cat = {s['key']: s['category'] for s in sl['subjects']}

def target(p):
    if not p: return 'error'
    if p['ceremonial']: return 'ceremonial'
    if p['none']: return 'none'
    if p['subjects']: return 'subject:' + ','.join(sorted(p['subjects']))
    if p['categories']: return 'other:' + ','.join(sorted(p['categories']))
    return 'none'
def kind(t): return t.split(':')[0]

# ceremonial terms, from the bills that carry both a subject and a ceremonial term (judge: is the bill ceremonial?)
cer = collections.defaultdict(lambda: [0, 0])
for c in R['ceremonial']:
    for t in c['ceremonial_terms']: cer[t][0] += c['judge_ceremonial']; cer[t][1] += 1
rows = []
stab = collections.Counter()
for term, r in op.items():
    o = target(r['proposal']); hs = [target(h.get(term)) for h in H]
    self_agree = len(set(hs)) == 1
    with_opus = sum(h == o for h in hs)
    kind_with_opus = sum(kind(h) == kind(o) for h in hs)
    stab['haiku_self_exact'] += self_agree; stab['haiku_all_equal_opus'] += with_opus == len(hs)
    stab['haiku_majority_equal_opus'] += with_opus * 2 > len(hs); stab['kind_majority_equal_opus'] += kind_with_opus * 2 > len(hs)
    s = T.get(term, {'right': 0, 'wrong': 0, 'examples': []})
    rows.append({'term': term, 'bills': r['bills'], 'opus': o, 'haiku': hs, 'haiku_self_agree': self_agree,
                 'haiku_equal_opus': with_opus, 'right': s['right'], 'wrong': s['wrong'], 'examples': s['examples'],
                 'note': r['proposal']['note']})
n = len(rows)
lists = {'auto_confirm': [], 'fix': [], 'operator': [], 'unsettled': []}
for x in rows:
    stable = x['haiku_self_agree'] and x['haiku_equal_opus'] == len(H)
    judged = x['right'] + x['wrong']
    gives_subject = kind(x['opus']) == 'subject'
    ok, seen = cer.get(x['term'], [0, 0])
    x['ceremonial_check'] = f'{ok}/{seen} judged ceremonial' if seen else None
    if kind(x['opus']) == 'ceremonial' and seen - ok >= 2 and ok / seen < 0.5:
        x['proposed'] = 'none (not reliably ceremonial; a ceremonial term removes every other tag)'
        lists['fix'].append(x); continue
    if gives_subject and x['wrong'] >= 3 and x['right'] / judged <= 0.25:
        k = x['opus'].split(':')[1].split(',')
        x['proposed'] = 'Other: ' + ', '.join(sorted({cat[s] for s in k}))
        lists['fix'].append(x)
    elif stable and x['wrong'] == 0 and (not gives_subject or x['right'] >= 2):
        # A subject term is confirmed only when the sample saw it right at least twice: the overall subject precision
        # is about half, so "no error seen" on an untested subject term is no evidence. A none / Other box /
        # ceremonial term cannot put a wrong subject on a bill, so stability is enough for those.
        lists['auto_confirm'].append(x)
    elif gives_subject and judged >= 4 and 0.25 < x['right'] / judged < 0.6:
        lists['operator'].append(x)
    else:
        lists['unsettled'].append(x)
for k in lists: lists[k].sort(key=lambda x: -x['bills'])
summary = {'terms': n, 'haiku_runs': len(H), **{k: round(v / n, 3) for k, v in stab.items()},
           **{f'n_{k}': len(v) for k, v in lists.items()},
           'auto_confirm_by_kind': dict(collections.Counter(kind(x['opus']) for x in lists['auto_confirm']))}
json.dump({'summary': summary, **lists}, open(OUT, 'w'), indent=1)
print(json.dumps(summary, indent=1))
