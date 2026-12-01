"""Seeded sample: 5 bills per draft subject, 60 Other-box only, 60 nothing, 60 subject+ceremonial conflicts."""
import json, random, sys, collections
L = json.load(open(sys.argv[1])); rng = random.Random(20261201)
ids = sorted(L)
by = collections.defaultdict(list)
for i in ids:
    v = L[i]
    for k in v['subjects']: by[k].append(i)
picked = {}
for k in sorted(by):
    for i in rng.sample(by[k], min(5, len(by[k]))): picked.setdefault(i, []).append('subject:' + k)
def take(pred, n, why):
    pool = [i for i in ids if pred(L[i]) and i not in picked]
    for i in rng.sample(pool, n): picked[i] = [why]
take(lambda v: v['kind'] == 'other', 60, 'other-only')
take(lambda v: v['kind'] == 'nothing' and v['terms'], 40, 'nothing')   # has CRS terms, none mapped to a tag
take(lambda v: v['kind'] == 'nothing' and not v['terms'], 20, 'nothing')  # no CRS terms at all
take(lambda v: v['kind'] == 'subject' and v['ceremonial'], 60, 'subject+ceremonial')
print(len(by), 'subjects;', len(picked), 'bills', collections.Counter(w[0].split(':')[0] for w in picked.values()))
json.dump({'seed': 20261201, 'bills': [{'bill_id': i, 'why': w, **L[i]} for i, w in sorted(picked.items())]}, open(sys.argv[2], 'w'), indent=1)
