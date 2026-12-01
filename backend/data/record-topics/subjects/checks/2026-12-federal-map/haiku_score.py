"""Judged precision of Haiku reading each bill (title + summary), against the draft term map, on the same bills.
usage: python3 haiku_score.py <compare.json> <judge-verdicts.json> <out.json>
A Haiku subject the draft also gave was judged only on the control sample (79/80 fit) and is counted as right."""
import json, sys, collections
C = json.load(open(sys.argv[1])); V = {(v['id'], v['key']): v for v in json.load(open(sys.argv[2]))}
def ok(r, k):
    v = V.get((r['bill_id'], k))
    return v['verdict'] == 'fits' if v else k in r['agree']
h = [ok(r, k) for r in C['rows'] for k in r['haiku']['subjects']]
known = draft = haiku = 0
for r in C['rows']:
    good = {k for k in set(r['draft_subjects']) | set(r['haiku']['subjects']) if ok(r, k)}
    known += len(good); draft += len(good & set(r['draft_subjects'])); haiku += len(good & set(r['haiku']['subjects']))
d = [ok(r, k) for r in C['rows'] for k in r['draft_subjects']]
out = {'haiku_tags': len(h), 'haiku_right': sum(h), 'haiku_precision': round(sum(h) / len(h), 3),
       'draft_tags': len(d), 'draft_right': sum(d), 'draft_precision': round(sum(d) / len(d), 3),
       'known_right_subjects': known, 'found_by_draft': round(draft / known, 3), 'found_by_haiku': round(haiku / known, 3),
       'bills_haiku_gave_no_subject': sum(1 for r in C['rows'] if not r['haiku']['subjects']), 'bills': len(C['rows'])}
json.dump(out, open(sys.argv[3], 'w'), indent=1); print(out)
