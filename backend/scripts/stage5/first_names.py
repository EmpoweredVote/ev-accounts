#!/usr/bin/env python3
"""first_names.py - does a page print this person's name? "Tom" is Thomas, "Mike" is Michael.

  sys.path.insert(0, <this folder>); import first_names
  first_names.full_rx(['Thomas DiNapoli', *other_names], 'DiNapoli').search(first_names.fold(page_text))

For the scripts a topic copies to cut passages from saved pages (near.py, pick_wide.py). They compared the first three
letters of the listed first name, so a page that prints "Tom" was dropped for a Thomas, and nothing said so (campaign
finance step 37, 2026-12-31: 340 pages, 81 people who had seemed to have none). A match is a lead: check namesakes.
Give it the other names we store (politicians.alternate_names, preferred_name).
"""
import re,unicodedata
PAIR='''robert:bob,rob,bobby,robbie,bert william:bill,will,billy,willie,liam james:jim,jimmy,jamie richard:rick,dick,rich,ricky john:jack,johnny,jon jonathan:jon,john,johnny margaret:peggy,maggie,meg,marge elizabeth:liz,beth,betsy,betty,eliza,libby
charles:chuck,charlie,chaz edward:ed,ted,eddie,ned edwin:ed,eddie henry:hank,harry theodore:ted,teddy,theo patricia:pat,trish,patty,patti,tricia katherine:kathy,kate,katie,kat,kathryn catherine:cathy,kate,cathi,katie kathleen:kathy,katie,kate kathryn:kathy,kate,katie michael:mike,mick,mickey anthony:tony
deborah:deb,debbie,debra barbara:barb susan:sue,suzy lawrence:larry gerald:jerry,gerry jerome:jerry gerard:jerry,gerry leonard:len,lenny,leo francis:frank,fran joseph:joe,joey thomas:tom,tommy,thom stephen:steve steven:steve alexandra:alex,sandra,sandy,lexi alexander:alex,sandy,xander
rebecca:becky,becca andrew:andy,drew zachary:zack,zach,zak eugene:gene nathaniel:nate,nathan nathan:nate victoria:vicki,vicky,tori cynthia:cindy,cyndi virginia:ginny lauren:laurie harold:hal,harry geoffrey:geoff,jeff jeffrey:jeff,geoff terrence:terry theresa:terry,teri teresa:terry,teri christina:tina,chris christopher:chris,kit,topher abigail:abby
walter:walt,wally albert:al,bert alfred:al,fred frederick:fred,rick frances:fran,frankie dorothy:dottie,dot jacqueline:jackie,jacqui pamela:pam timothy:tim matthew:matt daniel:dan,danny donald:don,donnie david:dave,davey ronald:ron,ronnie kenneth:ken,kenny gregory:greg benjamin:ben,benny samuel:sam,sammy nicholas:nick,nic,nicky phillip:phil philip:phil douglas:doug raymond:ray randall:randy,rand russell:russ stephanie:steph,stevie'''.split()
fold=lambda s:unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
def firsts(names):
    """names: every full name we know of one person -> a set of patterns for the first name."""
    o=set()
    for full in names:
        t=fold(full);o|={re.sub(r'[^a-z\'-]','',q) for q in re.findall(r'["“(]([^"”)]+)["”)]',t) if ' ' not in q.strip()}
        w=[x.strip('.,\'"()') for x in re.sub(r'["“(][^"”)]*["”)]',' ',re.sub(r',?\s+(jr|sr|ii|iii|iv)\.?$','',t)).split()]
        if len(w)>1:o.add(w[0]);o|={w[1]} if len(w[0])<3 and len(w)>2 and len(w[1])>1 else set()
    o.discard('');known=set(o)
    for q in PAIR:
        a,b=q.split(':');g={a,*b.split(',')}
        if a in known:o|=g          # Thomas -> Tom
        elif known&g:o|={a}|(g if len(known&g)>1 else set())   # Tom -> Thomas; not "Ted" -> Ned
    return {re.escape(x) for x in o}|{re.escape(x[:3])+r'\w*' for x in known}
class full_rx:
    """.search(text): does the text print one of the first names, at most two words, then the surname? Looks only at the 80 characters before each surname: one pattern over a whole page took minutes."""
    def __init__(s,names,last):
        s.l=fold(last);s.f=re.compile(r'\b(?:'+'|'.join(sorted(firsts(names),key=len,reverse=True))+r')[\W_]+(?:[^\W_][^\s_]*[\W_]+){0,2}$')
    def search(s,t):
        i=t.find(s.l)
        while i>=0:
            j=i+len(s.l)
            if (j==len(t) or not (t[j].isalnum() or t[j]=='_')) and i and not (t[i-1].isalnum()):
                if s.f.search(t[max(0,i-80):i]):return True
            i=t.find(s.l,j)
        return False
