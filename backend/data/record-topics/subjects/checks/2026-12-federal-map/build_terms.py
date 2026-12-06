"""Build terms.json for the Federal Term Review page from the proposals file.
usage: python3 build_terms.py <backend dir> <proposals.json> <out terms.json>
Top 300 by bill count are reviewed one by one; a seeded random 50 of ranks 301-1000 are the sample (design s7)."""
import json, random, sys, collections
B, P, OUT = sys.argv[1:4]
new = json.load(open(P))
old = {r['subject']: r['proposal'] for r in json.load(open(f'{B}/data/record-topics/crs-subject-map/proposals-2026-11-30.json'))['rows']}
sl = json.load(open(f'{B}/data/record-topics/subjects/subject-list.json'))
subjects = [{'key': s['key'], 'label': s['label'], 'category': s['category']} for s in sl['subjects']]
cats = [c['title'] for c in sl['categories']]

def kind(p, keys):
    if not p: return ('error',)
    if p.get('ceremonial'): return ('ceremonial',)
    if p.get('none'): return ('none',)
    if p.get(keys): return ('key', tuple(sorted(p[keys])))
    if p.get('categories'): return ('other', tuple(sorted(p['categories'])))
    return ('none',)

def show(k):
    return {'error': 'none', 'ceremonial': 'ceremonial', 'none': 'no tag'}.get(k[0]) or (', '.join(k[1]) if k[0] == 'key' else 'Other: ' + ', '.join(k[1]))

rows = new['rows']
rng = random.Random(20261201)
sample = set(rng.sample(range(300, len(rows)), 50))
out, diff = [], collections.Counter()
for i, r in enumerate(rows):
    a, b = kind(r['proposal'], 'subjects'), kind(old.get(r['subject']), 'topics')
    differs = None
    # a draft that refines an old category Other box into a subject is not a conflict
    if a != b and b[0] != 'other':
        # an old topic key that is now a subject with the same key is not a difference
        differs = show(b)
    if differs: diff['top' if i < 300 else 'rest'] += 1
    out.append({'t': r['subject'], 'n': r['bills'], 'rank': i + 1, 'ex': r['examples'], 'p': r['proposal'],
                'tier': 'top' if i < 300 else 'sample' if i in sample else 'rest', 'prevDiffers': differs})
json.dump({'generatedAt': new['generatedAt'], 'subjectList': new['subjectList'], 'subjects': subjects, 'categories': cats,
           'rows': [o for o in out if o['tier'] != 'rest']}, open(OUT, 'w'), separators=(',', ':'))
top = [o for o in out if o['tier'] == 'top']
kinds = collections.Counter(kind(o['p'], 'subjects')[0] for o in out)
print('all', dict(kinds), 'differs from 30 Nov', dict(diff))
print('top300 flagged', sum(1 for o in top if (o['p'] and o['p']['confidence'] == 'low') or o['prevDiffers']),
      'conf', dict(collections.Counter(o['p']['confidence'] if o['p'] else 'err' for o in top)))
print('errors', len(new['errors']))
