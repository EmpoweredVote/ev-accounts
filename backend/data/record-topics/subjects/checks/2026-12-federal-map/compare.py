"""Compare the draft term map with Haiku's reading of each sampled bill, and build the blind-judge items.
usage: python3 compare.py <backend> <sample.json> <haiku-prefix> <outdir>
Writes <outdir>/compare.json (per bill) and <outdir>/judge-items.json (blind: bill text + candidate subjects only)."""
import json, sys, random, collections
B, SAMPLE, PREFIX, OUT = sys.argv[1:5]
sl = json.load(open(f'{B}/data/record-topics/subjects/subject-list.json'))
cat_title = {c['id']: c['title'] for c in sl['categories']}
subj = {s['key']: s for s in sl['subjects']}
sample = json.load(open(SAMPLE))['bills']
runs = [json.load(open(f'{PREFIX}-run{r}.json'))['answers'] for r in (1, 2, 3)]
rng = random.Random(20261202)

def majority(bid):
    got = [r.get(bid, {}).get('tags') for r in runs]
    ok = [g for g in got if g]
    c = collections.Counter(); cer = 0; cats = collections.Counter()
    for g in ok:
        cer += g['ceremonial']
        c.update(g['subjectKeys']); cats.update(cat_title[i] for i in g['categoryIds'])
    need = 2
    return {'runs_ok': len(ok), 'ceremonial': cer >= need, 'subjects': sorted(k for k, n in c.items() if n >= need),
            'categories': sorted(k for k, n in cats.items() if n >= need),
            'any_subjects': sorted(c), 'votes': dict(c)}

rows, items = [], []
def item(b, cands, kind):
    items.append({'bill_id': b['bill_id'], 'kind': kind, 'cands': cands})
for b in sample:
    h = majority(b['bill_id'])
    draft = sorted(b['subjects'])
    agree = [k for k in draft if k in h['subjects']]
    miss = [k for k in draft if k not in h['subjects']]   # draft gives it, Haiku (majority) does not
    extra = [k for k in h['subjects'] if k not in draft]   # Haiku gives it, the draft does not
    rows.append({'bill_id': b['bill_id'], 'number': b['number'], 'title': b['title'][:200], 'why': b['why'],
                 'draft_kind': b['kind'], 'draft_subjects': draft, 'draft_terms': b['subjects'],
                 'draft_categories': b['categories'], 'draft_ceremonial': b['ceremonial'], 'pa': b['pa'],
                 'haiku': h, 'agree': agree, 'draft_only': miss, 'haiku_only': extra})
    for k in miss: item(b, [k], 'draft_only')
    if b['kind'] in ('other', 'nothing'):
        for k in extra: item(b, [k], 'haiku_only')
    if b['why'][0] == 'subject+ceremonial': item(b, ['CEREMONIAL'], 'ceremonial_check')
# controls: a random sample of AGREED pairs (judge error on agreement), and planted wrong pairs (judge must say no)
agreed = [(r, k) for r in rows for k in r['agree']]
for r, k in rng.sample(agreed, min(80, len(agreed))): items.append({'bill_id': r['bill_id'], 'kind': 'agreed_control', 'cands': [k]})
keys = sorted(subj)
for r in rng.sample(rows, 30):
    # a subject from a category none of the draft or Haiku tags touch
    used = {subj[k]['category'] for k in r['draft_subjects'] + r['haiku']['any_subjects']} | set(r['draft_categories']) | set(r['haiku']['categories'])
    pool = [k for k in keys if subj[k]['category'] not in used]
    items.append({'bill_id': r['bill_id'], 'kind': 'planted_wrong', 'cands': [rng.choice(pool)]})
# group into one judge item per bill (several candidates per bill; the judge never sees the kind)
byb = collections.defaultdict(lambda: {'cands': set(), 'kinds': []})
for it in items:
    byb[it['bill_id']]['cands'].update(it['cands']); byb[it['bill_id']]['kinds'].append([it['kind'], it['cands']])
text = {b['bill_id']: b for b in sample}
judge = []
for bid, v in sorted(byb.items(), key=lambda kv: rng.random()):
    b = text[bid]
    summ = b['summary'].strip()
    judge.append({'id': bid, 'number': b['number'], 'title': b['title'], 'summary': summ[:3000] if summ != b['title'].strip() else '',
                  'candidates': sorted(v['cands'])})
json.dump({'rows': rows, 'judge_index': {k: v['kinds'] for k, v in byb.items()}}, open(f'{OUT}/compare.json', 'w'), indent=1)
json.dump(judge, open(f'{OUT}/judge-items.json', 'w'), indent=1)
print(len(rows), 'bills;', len(items), 'judge pairs over', len(judge), 'bills', collections.Counter(i['kind'] for i in items))
print('runs ok per bill', collections.Counter(majority(b['bill_id'])['runs_ok'] for b in sample))
