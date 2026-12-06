"""Score candidate gates on the judged draft tags: which tags survive, and how many are right.
usage: python3 gates.py <backend> <landing.json> <results.json> <out.json>"""
import json, sys, collections
B, LAND, RES, OUT = sys.argv[1:5]
L = json.load(open(LAND)); R = json.load(open(RES))
pa = {r['subject']: r for r in json.load(open(f'{B}/data/record-topics/subjects/checks/2026-12-federal-map/pa.json'))}
sl = json.load(open(f'{B}/data/record-topics/subjects/subject-list.json')); cat = {s['key']: s['category'] for s in sl['subjects']}
def pa_cat(p): return 'Economic Policy and Labor' if p in ('Taxation', 'Economics and Public Finance') else (pa.get(p) or {}).get('category')
def pa_match(p): b = L[p['bill_id']]; return cat[p['subject']] == pa_cat(b['pa'])
def n_terms(p): return len(p['terms'])
gates = {
    'as drafted': lambda p: True,
    'two or more terms agree': lambda p: n_terms(p) >= 2,
    'matches the policy area': pa_match,
    'two or more terms, or matches the policy area': lambda p: n_terms(p) >= 2 or pa_match(p),
    'two or more terms, and matches the policy area': lambda p: n_terms(p) >= 2 and pa_match(p),
}
pop = collections.Counter(k for v in L.values() for k in v['subjects'])
right_total = sum(p['fits'] for p in R['pairs'])
out = {}
for name, g in gates.items():
    kept = [p for p in R['pairs'] if g(p)]
    per = collections.defaultdict(lambda: [0, 0])
    for p in kept:
        if p['primary']: per[p['subject']][0] += p['fits']; per[p['subject']][1] += 1
    w = sum(pop[k] * a / n for k, (a, n) in per.items()) / sum(pop[k] for k in per) if per else 0
    bills = collections.defaultdict(list)
    for p in kept: bills[p['bill_id']].append(p['fits'])
    nb = len({p['bill_id'] for p in R['pairs']})
    out[name] = {'tags_kept': len(kept), 'right': sum(p['fits'] for p in kept),
                 'precision': round(sum(p['fits'] for p in kept) / len(kept), 3), 'weighted_precision': round(w, 3),
                 'share_of_right_tags_kept': round(sum(p['fits'] for p in kept) / right_total, 3),
                 'bills_keeping_a_subject': round(len(bills) / nb, 3),
                 'bills_all_kept_right': round(sum(all(v) for v in bills.values()) / nb, 3)}
    print(f'{name:48s}', out[name])
json.dump(out, open(OUT, 'w'), indent=1)
