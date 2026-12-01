"""Draft landing as coverage.txt measured it: subjects outrank ceremonial, ceremonial outranks the Other box.
Policy-area 'topic' rows: Taxation -> taxes, Economics and Public Finance -> Other box (Economic Policy and Labor).
usage: land.py <backend> <pairs.json> <out.json>"""
import json, sys, collections
B, P, OUT = sys.argv[1:4]
D = f'{B}/data/record-topics/subjects/checks/2026-12-federal-map'
prop = {r['subject']: r['proposal'] for r in json.load(open(f'{B}/data/record-topics/crs-subject-map/proposals-2026-12-01.json'))['rows']}
pa = {r['subject']: r for r in json.load(open(f'{D}/pa.json'))}
sl = json.load(open(f'{B}/data/record-topics/subjects/subject-list.json'))
cat_of = {s['key']: s['category'] for s in sl['subjects']}
bills = collections.defaultdict(lambda: {'terms': [], 'pa': None})
for bid, ispa, subj in json.load(open(P)):
    if ispa: bills[bid]['pa'] = subj
    else: bills[bid]['terms'].append(subj)
out = {}
for bid, b in bills.items():
    subj = collections.defaultdict(list); cats = collections.defaultdict(list); cer = []
    for t in b['terms']:
        p = prop.get(t)
        if not p: continue
        if p['ceremonial']: cer.append(t); continue
        if p['none']: continue
        for k in p['subjects']: subj[k].append(t)
        for c in p['categories']: cats[c].append(t)
    r = pa.get(b['pa'])
    if r:
        tag = 'PA:' + b['pa']
        if r['target_kind'] == 'ceremonial': cer.append(tag)
        elif r['target_kind'] == 'category': cats[r['category']].append(tag)
        elif b['pa'] == 'Taxation': subj['taxes'].append(tag)
        elif b['pa'] == 'Economics and Public Finance': cats['Economic Policy and Labor'].append(tag)
    covered = {cat_of[k] for k in subj}
    cats = {c: v for c, v in cats.items() if c not in covered}
    kind = 'subject' if subj else 'ceremonial' if cer else 'other' if cats else 'nothing'
    out[bid] = {'kind': kind, 'pa': b['pa'], 'terms': sorted(b['terms']), 'subjects': dict(subj),
                'categories': cats if kind != 'ceremonial' else {}, 'ceremonial': cer}
c = collections.Counter(v['kind'] for v in out.values())
print(len(out), dict(c), {k: round(100 * n / len(out), 1) for k, n in c.items()})
print('subject bills also carrying a ceremonial term:', sum(1 for v in out.values() if v['kind'] == 'subject' and v['ceremonial']))
json.dump(out, open(OUT, 'w'))
