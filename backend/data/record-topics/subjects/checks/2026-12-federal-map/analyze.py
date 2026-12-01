"""Score the draft term map from the judged sample and trace each wrong tag to its terms.
usage: python3 analyze.py <backend> <landing.json> <compare.json> <verdicts-dir> <outdir>"""
import json, sys, glob, collections
B, LAND, CMP, VDIR, OUT = sys.argv[1:6]
L = json.load(open(LAND)); C = json.load(open(CMP))
V = {}
for f in sorted(glob.glob(f'{VDIR}/verdicts-*.json')):
    for v in json.load(open(f)): V[(v['id'], v['key'])] = v
prop = {r['subject']: r for r in json.load(open(f'{B}/data/record-topics/crs-subject-map/proposals-2026-12-01.json'))['rows']}
pop = collections.Counter(k for v in L.values() for k in v['subjects'])   # bills carrying each draft subject

def verdict(r, k):
    """fits / does_not_fit for a draft pair. Agreed pairs were judged only on a control sample (79/80 fit): count unjudged agreed pairs as fits."""
    v = V.get((r['bill_id'], k))
    if v: return v['verdict'] == 'fits', v['reason'], True
    assert k in r['agree'], (r['bill_id'], k)
    return True, 'draft and Haiku agree', False

pairs = []
for r in C['rows']:
    for k in r['draft_subjects']:
        ok, why, judged = verdict(r, k)
        pairs.append({'bill_id': r['bill_id'], 'number': r['number'], 'title': r['title'], 'subject': k, 'fits': ok,
                      'reason': why, 'judged': judged, 'terms': r['draft_terms'][k],
                      'primary': ('subject:' + k) in r['why']})
# per-subject precision from the bills drawn FOR that subject (unbiased within subject); weight by population
per = collections.defaultdict(lambda: [0, 0])
for p in pairs:
    if p['primary']: per[p['subject']][0] += p['fits']; per[p['subject']][1] += 1
w_num = sum(pop[k] * a / n for k, (a, n) in per.items()); w_den = sum(pop[k] for k in per)
raw = sum(p['fits'] for p in pairs) / len(pairs)
# per term: right / wrong among the pairs it produced (shared blame when two terms gave the same tag)
term = collections.defaultdict(lambda: {'right': 0, 'wrong': 0, 'wrong_alone': 0, 'subjects': collections.Counter(), 'examples': []})
for p in pairs:
    for t in p['terms']:
        x = term[t]; x['subjects'][p['subject']] += 1
        if p['fits']: x['right'] += 1
        else:
            x['wrong'] += 1; x['wrong_alone'] += len(p['terms']) == 1
            if len(x['examples']) < 3: x['examples'].append(f"{p['number']} {p['title'][:90]} -> {p['subject']}: {p['reason']}")
# recall on Other-box-only and nothing bills
recall = collections.Counter(); missed = []
for r in C['rows']:
    if r['draft_kind'] not in ('other', 'nothing'): continue
    real = [k for k in r['haiku_only'] if V.get((r['bill_id'], k), {}).get('verdict') == 'fits']
    recall[(r['draft_kind'], bool(real))] += 1
    for k in real: missed.append({'bill_id': r['bill_id'], 'number': r['number'], 'title': r['title'], 'kind': r['draft_kind'],
                                  'subject': k, 'terms': r['draft_terms'] and [], 'crs_terms': L[r['bill_id']]['terms'], 'pa': r['pa']})
# ceremonial conflicts: bills carrying a subject AND a ceremonial term
cer = []
for r in C['rows']:
    if r['why'][0] != 'subject+ceremonial': continue
    v = V[(r['bill_id'], 'CEREMONIAL')]
    cer.append({'bill_id': r['bill_id'], 'number': r['number'], 'title': r['title'], 'ceremonial_terms': r['draft_ceremonial'],
                'subjects': r['draft_subjects'], 'judge_ceremonial': v['verdict'] == 'fits', 'reason': v['reason']})
summary = {
    'pairs': len(pairs), 'pairs_fit': sum(p['fits'] for p in pairs), 'raw_precision': round(raw, 3),
    'weighted_precision': round(w_num / w_den, 3),
    'bills_all_right': sum(all(p['fits'] for p in pairs if p['bill_id'] == r['bill_id']) for r in C['rows'] if r['draft_subjects']),
    'bills_any_right': sum(any(p['fits'] for p in pairs if p['bill_id'] == r['bill_id']) for r in C['rows'] if r['draft_subjects']),
    'bills_with_subjects': sum(1 for r in C['rows'] if r['draft_subjects']),
    'recall': {f'{a}:{"found" if b else "none"}': n for (a, b), n in sorted(recall.items())},
    'ceremonial_conflicts': {'n': len(cer), 'judge_says_ceremonial': sum(c['judge_ceremonial'] for c in cer)},
}
per_subject = sorted(({'subject': k, 'bills': pop[k], 'fit': a, 'judged': n, 'precision': round(a / n, 2)} for k, (a, n) in per.items()),
                     key=lambda x: (x['precision'], -x['bills']))
terms_out = sorted(({'term': t, 'bills': prop[t]['bills'] if t in prop else None,
                     'draft': (prop[t]['proposal']['subjects'] if t in prop else ['(policy area)']),
                     **{k: v for k, v in x.items() if k != 'subjects'}, 'subjects': dict(x['subjects'])}
                    for t, x in term.items()), key=lambda x: (-x['wrong'], x['term']))
json.dump({'summary': summary, 'per_subject': per_subject, 'terms': terms_out, 'pairs': pairs, 'missed': missed, 'ceremonial': cer},
          open(f'{OUT}/results.json', 'w'), indent=1)
print(json.dumps(summary, indent=1))
