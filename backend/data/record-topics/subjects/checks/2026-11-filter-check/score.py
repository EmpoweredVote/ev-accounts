"""score.py <selection.json> <answers.json>
answers.json: {"<item_key>": "yes"|"no"|"cant"} where item_key = f"{pair}:{bill_id}".
precision = tagged & yes / tagged (answered yes/no)
recall    = yes & tagged / yes (answered yes/no). "cant" and unanswered are left out."""
import json,sys
def score(items, answers):
    per={}
    def blank(): return dict(tagged=0,tagged_yes=0,yes=0,yes_tagged=0,cant=0,unanswered=0,disagree=[])
    tot=blank()
    for it in items:
        k=f"{it['pair']}:{it['bill_id']}"; a=answers.get(k)
        for d in (per.setdefault(it['pair'],blank()),tot):
            if a is None: d['unanswered']+=1; continue
            if a=='cant': d['cant']+=1; continue
            if it['tagged']:
                d['tagged']+=1
                if a=='yes': d['tagged_yes']+=1
            if a=='yes':
                d['yes']+=1
                if it['tagged']: d['yes_tagged']+=1
            if (a=='yes')!=it['tagged']: d['disagree'].append((k,it['tagged'],a))
    for d in list(per.values())+[tot]:
        d['precision']=d['tagged_yes']/d['tagged'] if d['tagged'] else None
        d['recall']=d['yes_tagged']/d['yes'] if d['yes'] else None
        d['verdict']=('PASS' if (d['precision'] is not None and d['recall'] is not None and d['precision']>=0.90 and d['recall']>=0.80) else 'FAIL')
    return per,tot
if __name__=='__main__':
    sel=json.load(open(sys.argv[1])); ans=json.load(open(sys.argv[2]))
    per,tot=score(sel['items'],ans)
    for p,d in sorted(per.items()): print(p,{k:v for k,v in d.items() if k!='disagree'})
    print('TOTAL',{k:v for k,v in tot.items() if k!='disagree'})
