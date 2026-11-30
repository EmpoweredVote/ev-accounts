import json,sys; sys.path.insert(0,sys.argv[2]); from score import score
items=json.load(open(sys.argv[1]))['items']
perfect={f"{i['pair']}:{i['bill_id']}":('yes' if i['tagged'] else 'no') for i in items}
_,t=score(items,perfect); print('perfect      P=%s R=%s %s'%(t['precision'],t['recall'],t['verdict'])); assert t['precision']==1.0 and t['recall']==1.0
tg=next(i for i in items if i['tagged']); un=next(i for i in items if not i['tagged'])
a=dict(perfect); a[f"{tg['pair']}:{tg['bill_id']}"]='no'; _,t=score(items,a); print('flip tagged->no   P=%.4f R=%.4f'%(t['precision'],t['recall'])); assert t['precision']<1.0
a=dict(perfect); a[f"{un['pair']}:{un['bill_id']}"]='yes'; _,t=score(items,a); print('flip untagged->yes P=%.4f R=%.4f'%(t['precision'],t['recall'])); assert t['recall']<1.0
a=dict(perfect); a[f"{tg['pair']}:{tg['bill_id']}"]='cant'; _,t=score(items,a); print('one cant          P=%s R=%s cant=%d'%(t['precision'],t['recall'],t['cant'])); assert t['cant']==1 and t['precision']==1.0
print('CONTROL OK')
