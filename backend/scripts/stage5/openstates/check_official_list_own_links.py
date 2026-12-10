"""Second check for official_list links (ADR 0010 § 5, task 43): does Open States itself link the same printed label, in
the same chamber and session, to a person on other votes? (Across sessions a label can be a namesake: CO "Young" is
Dave Young in 2018 and Mary Young from 2021; convert.py prints those for a person to read.) Its linker does not use the member list. Agreement is by
politician (the id map: two Open States records of one politician are one person), else by Open States id.

  check_official_list_own_links.py <routes.json> <extract dir> <idmap.json> [--tamper-swap]

Exits 1 when any linked vote's person differs from every person Open States gives the label. --tamper-swap trades the
people of the two most-linked labels of one session that Open States also links (the control; asserts it applied)."""
import json,csv,sys,collections
csv.field_size_limit(1<<30)
routes, X, idm = sys.argv[1], sys.argv[2], sys.argv[3]
idmap={r['id_value']:r['politician_id'] for r in json.load(open(idm))}
who=lambda p: idmap.get(p,p)
R=json.load(open(routes))
want={k:dict(v) for k,v in R['votes'].items() if v['by']=='official_list'}
def rows(t):
    with open(X+'/'+t+'.tsv',newline='') as f: yield from csv.DictReader(f,delimiter='\t',quoting=csv.QUOTE_NONE)
orgs={r['id']:r.get('classification') for r in rows('organization')}
sess={r['id']:r['identifier'] for r in rows('legislativesession')}
evch={r['id']:(sess[r['legislative_session_id']],{'lower':'H','upper':'S'}.get(orgs.get(r['organization_id']),'?')) for r in rows('voteevent')}
own=collections.defaultdict(set); mine=[]
for r in rows('personvote'):
    lab=r['voter_name'].strip().rstrip('.').strip()
    if r['voter_id'] not in ('','\\N'): own[(*evch[r['vote_event_id']],lab)].add(who(r['voter_id']))
    elif r['id'] in want: mine.append((want[r['id']]['session'],evch[r['vote_event_id']][1],lab,who(want[r['id']]['to'])))
if '--tamper-swap' in sys.argv:
    top=collections.Counter((s_,ch,lab,p) for s_,ch,lab,p in mine if own.get((s_,ch,lab))=={p})
    (a,_),=top.most_common(1)
    b=next(k for k,_ in top.most_common() if k[0]==a[0] and k[3]!=a[3])
    mine=[(s_,ch,lab,(b[3] if (s_,ch,lab)==a[:3] else a[3] if (s_,ch,lab)==b[:3] else p)) for s_,ch,lab,p in mine]
    print(f"TAMPER: {a[0]}: traded the people of {a[2]!r} and {b[2]!r}")
c=collections.Counter(); ex=collections.Counter()
for s,ch,lab,p in mine:
    o=own.get((s,ch,lab))
    k='no own link' if not o else 'agree' if o=={p} else 'own link includes it' if p in o else 'DIFFERENT'
    c[(s,k)]+=1
    if k=='DIFFERENT': ex[(s,ch,lab,p,tuple(sorted(o)))]+=1
for k in sorted(c): print(k,c[k])
for k,n in ex.most_common(15): print('  DIFF',n,k)
sys.exit(1 if ex else 0)
