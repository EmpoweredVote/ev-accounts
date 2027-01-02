"""research_copies.py: the working files of a CLOSED topic, kept in private storage so the Mac can let them go (2026-12-27).

  research_copies.py save   <topic folder>              pack, store and read back every file of the folder (small pieces, can stop and go on)
  research_copies.py check  <topic folder>              read every stored piece back and compare it with the list
  research_copies.py free   <topic folder> [--go]       delete the loose files whose stored copy was read back JUST NOW and is equal; plan only without --go
  research_copies.py find   <topic folder> <regex>      which piece holds a file
  research_copies.py restore <topic folder> <piece>     put one piece back; never writes over a file

<topic folder> is its real name under .planning/research, for example s3-prep-fossil-fuel-policy.

What this is NOT: the store of web pages. A page goes there with `npm run page -- save`, and only with its address
(SOURCE-STORE.md). First `npm run page -- check --topic <key>` must say 0 wait and 0 are not in the store. This keeps the rest:
notes, readers' answers, undo files, before-and-after copies, and old page files that no record gives an address for.
Such a file proves nothing and is never cited; it is kept so that nothing is lost.

It uses the pack, store and read-back of cache_copies.py, in the same private bucket, under mac-copies/research/<topic>/.
research-copies.tsv, beside this file and in git, is the list. Links are never followed or deleted: they point at the LegiScan
sessions other topics read. `save` refuses a file that holds a value of our own .env. `free` keeps what KEEP names.
Two lists a topic can add to, in TOPICS: what is LEFT OUT (never stored, never deleted: LegiScan and Open States files, a
browser profile with sign-ins) and what is stored but also STAYS here (other topics' scripts or our tools read it).
"""
import argparse, concurrent.futures as cf, datetime, io, os, re, sys, tarfile, threading
from compression import zstd
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import cache_copies as cc
import mac_copies as mc

INDEX = Path(__file__).resolve().parent / 'research-copies.tsv'
ROOT = Path(os.path.expanduser('~/Documents/GitHub/.planning/research'))
COLS = ['topic', *cc.COLS]
BATCH = 150 * 2**20      # bytes of files in one piece, before packing
# read by our tools or by people after a topic is closed: stays on this computer as well
KEEP = re.compile(r'^(?:[^/]+|stage\d[^/]*/[^/]+|stage5/(?:codes|blind-check|legiscan)/.*)$')
# never stored and never deleted, in every topic: any folder named after LegiScan or Open States
LEFT_OUT = r'(?:^|/)[^/]*(?:legiscan|open-?states)[^/]*/'
# Topics whose folders other topics read in many places name what MAY GO, and everything else stays. May go: a page or paper as it came,
# and what lies in a folder of raw downloads. Never: a text (named_elsewhere.py reads the page texts of every topic on this computer),
# a script, a coded result, a blind check, a paper opened by hand.
ORIGINALS = r'(?:[^/]+/)*(?:[^/]+\.(?:html?|raw|pdf|xml|png|wav|jpe?g)|(?:html|robots|linkcache|raw|src|opened)/(?:[^/]+/)*(?![^/]*\.txt$)[^/]+)$'
# the rows of the draft before and after a finished write, kept for undoing it
SNAPSHOT = r'(?:[^/]+/)+(?:before|after)(?:[-.0-9][^/]*)?\.json$'
ALWAYS = (r'|(?:[^/]+/)*[^/]+\.(?:txt|py|m?ts|mjs|sh|md)$|(?:[^/]+/)*(?:(?:[a-z]+-)?codes|blind)[^/]*/|(?:[^/]+/)*pages-opened[^/]*/')


def only(may_go, but=r'(?!)'):
    """The `stays here` pattern of a topic that names what may go. `but`: stays although it is of that kind."""
    return f'(?!{ORIGINALS}|{may_go}){ALWAYS}|{but}'


# {topic folder: (left out as well, stays here as well)}, matched from the start of the path inside the topic folder
TOPICS = {'s3-prep-voting-rights': (
    # the KY, TN and SC sessions are linked from eight other folders; the rest are raw answers of the two services or bulk rows of their votes
    r'stage5/remaining-states/(?:ky|tn|sc|oh/bills/ga132)/|stage5/write/(?:tx-held-blanks/|(?:nc-01|wi-01)/vote-rollcalls\.json$|nc-01/bill-votes\.json$|wi-01/ab7s-out\.json$|tx-r18/bill-votes[^/]*$)'
    r'|stage5-r7/(?:winners21/(?:ds21/|ls/|dbvotes\.json$|dbspons\.json$)|unread27/(?:scan|cand|osp|idmap)\.json$|wide23/(?:scan|trumbull)\.json$|norung/work/scan_amd\.json$'
    r'|newstates/(?:acts[^/]*|bills-all|picked)\.tsv$|nothing/(?:chkout|hits)\.json$)'
    r'|stage5-r7/open17/live/profile/'                                    # a Chrome profile: cookies and sign-ins
    r'|stage5/ut/(?:HANDOVER-A|STOP1-QUESTIONS)\.md$',                     # hold a value of our .env (an address), so `save` refuses them
    # named by the Season 4 start file, and what a link in open17 points at
    r'stage5-r7/(?:(?:open17|open28|amd27/write2/backup|step18/now)/|step15/unread-pages\.tsv$)'
    # read by scripts of other topics
    r'|stage5-r7/winners21/|stage5/write/(?:az-01|in-01-held|ma-01|mi-01|w3-r24/fed-warner)/'
    # the coded results (step8 holds everyone with a rung, each later step its own people) and the blind checks
    r'|stage5-r7/step8/stage5/|stage5-r7/(?:[^/]+/)+codes(?:-now)?/|stage5-r7/(?:words|amd27/blind|norung/blind)/'
    # saved bill texts the source store points at (saved_copy): bill_readers.py and bill_table.py open them; and the texts the bill-reader pilot reads
    r'|stage4-f/owed/raw/|stage5/raw/|stage5-r7/(?:bills|newstates|missed|rolls)/texts/|stage5-r7/missed/filed/|stage5-r7/unread27/(?:txt|raw)/'
    r'|stage5-r7/(?:settle16|gov25|named24|gap11|step18)/txt/|stage5-r7/pages22/bills/|stage5/remaining-states/(?:oh/bills/text|ms/raw-bills)/'),
    's3-prep-gun-policy': (
    # the Congress bill status files are public (govinfo.gov/bulkdata/BILLSTATUS); the rest are bulk rows of votes, many of them LegiScan records, made from the source store
    r'stage5/congress/bulk[^/]*/|stage5/(?:recode-s107/sib|recode-s103/(?:index|new|final|acts)|recode-s98/acts|recode-s102/acts(?:-before)?|search-all/p31/votes-ak-id|(?:[^/]+/)*prefill/unmatched)\.json$',
    # named by gun-policy-NEXT.md: whole folders, then single files
    r'stage5/(?:ivoterguide|miss-test|more-local|more-local-rest|more-searches|search-all|write|pages-(?:opened|saved)[^/]*|ca/refused-pages-learnings'
    r'|recode-s(?:91|92|109|111|112|113|114|116|117|119|120|121|122|123|125|126|127|128|129|131|132))/'
    r'|stage5/recode-s\d+/(?:[A-Z][A-Z0-9-]*\.md|(?:to-code(?:-again)?|unread-federal-bills|extra-links|deferred|cand-final)\.json|point\.mts|miss\.py)$|stage5/recode-s76/tools/'
    r'|stage5/summaries/(?:[^/]+$|(?:group-test|consistency-test|id-01|left-w1|s107-01|s78-02|s78-w2|s91-01|s93-01|tn-02)/)|stage5/fl/HANDOVER-B\.md$|stage5/ks/de82/'
    # read by scripts of other topics, by the bill-reader tests and by the ladder checks
    r'|stage5/(?:reread|waves|batches|code-briefs|checker-live-1|search-plan-[^/]+)/|stage5/[a-z]{2}/(?:desk/|codes-before-[^/]+/|(?:scope|usage-|bill-table-)[^/]*$)'
    # every folder of coded results, and the blind checks
    r'|stage5/(?:[^/]+/)*(?:[a-z]+-)?codes[^/]*/|stage5/(?:[^/]+/)*blind[^/]*/'
    # saved bill texts and pages the source store points at (saved_copy)
    r'|stage1/raw/|stage5/bills/|stage5/congress/texts/|stage5/recode-s(?:77|78|88)/texts/|stage5/recode-s98/(?:journal|pages)/|stage5/recode-s103/pages/|stage5/prior-law/raw/|stage5/summaries/tmp-nm/'),
    's3-prep-abortion': (
    # raw answers of LegiScan and Open States, lists of all their bills, and bulk rows of votes
    r'stage0/supplement-1/sc-[^/]*$|stage0/raw/(?:ds-rollcalls|xcheck[^/]*)\.json$|stage0/merged-laws\.json$|stage0-kinds/cache/|stage0-kinds/moved-from-scratchpad/(?:new2?|old)\.json$'
    r'|stage0-kinds/(?:os-match|read/os-match-read|read/text/state-meta)\.json$|stage5/step25/(?:ls|os)/|stage5/step(?:29|31)/ls/|stage5/step31/votes\.json$|stage5/bills/os/'
    r'|stage5/(?:step15/acts|store-build/(?:leaduse|instruments)|step39/disk|career/(?:found|build/instruments)|search-18/held)\.json$',
    only(r'stage5/step42/t/hits\.tsv$',
    # what the source store points at (saved_copy)
    r'stage0/|stage1/|stage5/bills/|stage5/search-\d+/bt/|stage5/step48-six/|stage5/step32/src/|stage5/search-14/pages/'
    r'|stage5/step44/pages/(?:051d975e04855ff0\.2026\-12\-27\.txt|209392dba14c8039\.2026\-12\-27\.txt|37eabc0ef483e545\.2026\-12\-27\.txt|cc6aef44e4911ac6\.2026\-12\-27\.txt|ff83ab541b65db47\.2026\-12\-27\.txt)$'
    # pages with no text beside them, and what scripts of other topics read
    r'|stage5/step37/sp/out/pages/|stage5/(?:write/[^/]+|career)/pages/|stage5/step28/arc/|stage5/step23/fallback/|stage4/')),
    's3-prep-2020-presidential-election': (r'stage5/state-scan/|stage5/search-all/pages/414fc3c08cd4412fbbc81546$',   # the second: a public page that prints an address of our .env
    only(r'stage5/g\d/press-[^/]*\.json$',
    # e58: the same bytes as e58/gran and e58/mods, under a second name; the search for people named elsewhere reads them here
    r'stage5/e58/tool/pages/[^/]*(?<!\.xml)$|stage5/(?:release|e60|write/[^/]+)/pages/|stage5/e64/|stage5/e70/|stage5/statewide/|stage5/full/robots/')),
    's3-prep-ranked-choice-voting': (
    r'stage0/raw/(?:ds-rollcalls[^/]*|xcheck[^/]*|official|sponsors)\.json$|stage5/gate-blanks/db-votes\.json$|stage5/companion-people\.json$|stage5/winners-333/(?:names|near)\.json$|stage1/draw\.json$',
    # ten folders hold the same official pages: write-last keeps them, and write-package its own
    only(r'(?!)', r'stage1/|stage0/raw/local-governments\.json$|stage5/write-(?:last|package)/official/|stage5/one-reason-s124/|stage5/winners-333/|stage5/early/official/|stage5/words-blanks/leads/')),
    's3-prep-education-library-books': (
    # Open States tables, member votes made from them and from LegiScan, bulk rows of votes
    r'stage0/votes-key-laws\.json$|stage5/step(?:23b|25|27)/os2?/|stage5/people/votes-[A-Z]+\.json$|stage5/states/store-(?:build|staging)/|stage5/step17w/t/fits17\.bak/|stage5/step12/full\.json$|stage5/step13/[a-c]\.json$'
    r'|stage5/step19/omnibus\.json$|stage5/step20/full\.json$|stage5/step27/convert\.log$|stage5/wave5/need\.json$|stage5/search-all/(?:a16/acts|acts-no-rung)\.json$',
    # crec19 holds every page of the three older folders. The snapshots before and after a finished write go, not those of the last three steps
    only(rf'stage5/search-all/crec1?[67]?/|(?!stage5/step(?:28|29|30)/)stage5/{SNAPSHOT}',
    r'stage4/|stage5/(?:bills|sponsor|states|us|ma|vsponsor)/|stage5/search-all/crec19/|school-evidence/out/pages/(?:gaps1|guides-or|pm)/'
    r'|school-evidence/out/pages/wave2-G/(?:kpbs\-2024\.html|smdp\-mignano\-2022\.html)$')),
    's3-prep-homelessness-response': (
    r'stage5/save28/(?:ext|os)/|stage5/winners-333/ls/|stage5/aspects-1227/contested2?\.json$|stage5/bills/votes(?:-all)?\.json$|stage5/explain/bills-db\.json$|stage5/nothing/(?:step17/pull|votes0)\.json$'
    r'|stage5/save29/(?:base|bills)\.json$|stage5/save30/(?:bills|measures)\.json$|stage5/save36/acts-\d\.json$',
    # 138 pages nobody wrote the address of, so the page store does not have them (33 of them went on 2026-12-29 and were put back)
    only(rf'(?!stage5/save4\d/)stage5/{SNAPSHOT}', r'stage5/save4\d/|stage5/(?:save36/gov|save30/(?:dl|v)|save31/closed|save32/pages|opened-1228)/|stage5/bills/|(?:[^/]+/)+off(?:icial)?/pages/|stage5/winners-333/judge/')),
    's3-prep-healthcare': (
    # an extract of the Open States tables, acts and votes made from it and from LegiScan, the id map, and the bulk rows of Congress (public: govinfo.gov/bulkdata/BILLSTATUS)
    r'stage5/write14/dump/|stage5/state-scan/|stage5/fed-scan/|forecast/(?:votes|sponsors)\.json$|stage5/(?:acts|member-ids[^/]*)\.tsv$|stage5/(?:db-votes|pool-all|bill-list[^/]*)\.json$'
    r'|stage5/read/(?:acts|who)-[^/]*\.json$|stage5/step25/(?:bill-list[^/]*|(?:farm|pub)(?:-matched)?)\.json$|stage5/write8/(?:dbvotes[^/]*|matched|force|bill-list[^/]*)\.json$'
    r'|stage5/write25/(?:acts|bill-list)[^/]*$|stage5/write12/(?:picks[^/]*|blanks)\.json$|stage5/write1[45]/(?:rosters|versions)\.json$',
    # what a later command makes again from the page texts, and the copies from before step 30. The snapshots of the last write (write32) stay
    only(rf'stage5/step7/units/[^/]+/(?:named-elsewhere\.json$|windows\.json$|before30/)|stage5/write3[3-5]/idx\.json$|(?!stage5/write32/)stage5/{SNAPSHOT}|stage5/(?:step8|write8)/(?:before|after)-write[^/]*\.json$',
    # pages a person opened, official papers and signed letters, and the Congressional Record: scripts of campaign finance read its files here
    r'stage4/|stage5/read/by-hand/|stage5/(?:words|step7/units/[^/]+)/record/|stage5/step7/letters/|stage5/write[^/]*/(?:[^/]+/)*(?:official|pages|live|xml|pdf|explain)/')),
    's3-prep-same-sex-marriage': (
    # extracts of the Open States tables, bill texts from its copy, and acts, votes and sponsors made from it and from LegiScan
    r'bill-check-1/(?:os|old)/|bill-check-1/(?:added_os|cand|counted|db-title|diskvotes|groups|later|map|merged|people-by-bill|picked|session-fix|spon|tags|votes)\.json$'
    r'|stage5/all/(?:dump|disc-texts)/|stage5/all/(?:disc-[^/]*|acts7|key7c|src7)\.json$|stage5/place/(?:service-years|acts|v|va|id|sp|ro|db|added0?)\.json$'
    r'|stage5/older/(?:match|cand|spon|terms)\.json$|stage5/state-disc\.json$|stage5/read25/(?:os-[^/]*|md_votes)\.json$|stage5/acts29/gap\.tsv$|stage5/(?:[^/]+/)*(?:before\.)?acts(?:[-.][^/]*)?\.tsv$'
    r'|stage5/search/units/federal/read20/acts20\.json$|stage5/step17/(?:acts-by|chosen|part2/chosen\.before)\.json$|stage5/step17/db-acts\.tsv$|stage5/step17/narrow/votes-[A-Z]+\.json$',
    # what a later command makes again from the page texts, search records that the source store holds, and the snapshots from before the last write (step34b)
    only(rf'stage5/search/saved/(?:named|hits|near)-[^/]*\.(?:json|tsv)$|stage5/search/units/[^/]+/windows\.json$|stage5/step17/none(?:-all-first)?/store/|(?!stage5/step34b/)stage5/{SNAPSHOT}',
    # pages a person opened, official papers and letters, and the Congressional Record (the same bytes as in healthcare's folder)
    r'stage4/|stage5/opened-1231/|stage5/words/record/|stage5/search/(?:letters|forms)/|stage5/search/units/[^/]+/record/|stage5/step17/(?:me|pg|pr|official)/|stage5/read28/pr/|stage5/(?:write[^/]*|acts29)/(?:[^/]+/)*(?:official|pages|pdf|bt)/')),
    's3-prep-campaign-finance': (
    # extracts of LegiScan and the Open States tables, acts, votes, sponsors and id maps made from them, California's bulk tables (public: downloads.leginfo.legislature.ca.gov) and the scan of Congress
    r'forecast/(?:votes|sponsors)\.json$|stage5/(?:state-scan|fed-scan|os-texts|step62/os|write29/(?:pubinfo|os-work))/|stage5/(?:acts|member-ids)[^/]*\.tsv$|stage5/(?:bill-list|db-votes|pool-all)[^/]*\.json$'
    r'|stage5/vague2/(?:plan|pool|need)\.json$|stage5/(?:[^/]+/)*(?:before[^/]*/)?[^/]*(?:all-acts|extra-acts|bill-list|bill-votes|vote-rollcalls|dbvotes)[^/]*\.json$|stage5/(?:[^/]+/)*(?:before\.)?(?:db-)?acts(?:[-.][^/]*)?\.(?:tsv|json)$'
    r'|stage5/read13/os-texts\.json$|stage5/step(?:22|51|52)/chosen\.json$|stage5/step55/(?:rest|cand)\.json$|stage5/step56/votes\.json$|stage5/step61/(?:pull\.json|member-ids-before\.tsv)$|stage5/step62/(?:dc-texts\.tsv|extract-dc\.log)$|stage5/write20/(?:picks-[^/]*|official)\.json$'
    r'|stage5/step\d+/os-work/|stage5/step22/groups\.json$|stage5/step22b/cand\.json$|stage5/step(?:22b|65)/(?:extra|official)-before\.json$|stage5/step23/mention\.json$|stage5/step68/votes68\.json$|stage5/write31/extra-bills\.json$|stage5/write/[^/]+/official-records\.json$',
    # what a later command makes again from the page texts, donation tables too big for the page store, and the snapshots from before the last write (step23c)
    only(rf'stage5/step21/search/saved/(?:before37/)?(?:named|hits|near)-[^/]*\.(?:json|tsv)$|stage5/(?:step22/saved-page-hits|step23b?/hits\d)\.tsv[^/]*$|stage5/(?:step21/search/units/[^/]+|words2?)/(?:windows[^/]*|named-[^/]*|pieces-wide)\.json$'
         rf'|(?:[^/]+/)*[^/]+\.over-limit$|(?!stage5/step23c/)stage5/{SNAPSHOT}',
    # pages a person opened, official papers and letters, the Congressional Record, and the scanned council papers with their text
    r'stage4[^/]*/|ladder/|stage5/opened-0101/|stage5/council34/|stage5/mi-petition/|stage5/words2?/record/|stage5/step21/(?:papers|search/(?:letters|forms|governors)|search/units/[^/]+/record)/|stage5/step23c/|stage5/(?:write[^/]*|read\d*|pr49|step(?!21/)\d+[a-z]?)/(?:[^/]+/)*(?:official|pages|pdf|bt|texts|dl|xml|explain)/'))}
# Folders where only the files of a list are stored, and may go; everything else is neither stored nor deleted. One path a line, in git.
LISTS = Path(__file__).resolve().parent / 'research-lists'
NOT_SECRET = {'EV_AUTO_EDITOR_ID'}


def listed_only(topic):
    """The exact files of research-lists/<topic>.txt, or None when the topic has no list."""
    f = LISTS / f'{topic}.txt'
    if not f.exists(): return None
    names = set(f.read_text().splitlines()) - {''}
    if not names: sys.exit(f'{f} is empty: nothing is stored or deleted from it')
    return names


def rules(topic):
    """(left out, stays here): two patterns to search in a path inside the topic folder. A folder's path ends in /."""
    out, keep = TOPICS.get(topic, (r'(?!)', r'(?!)'))
    return re.compile(f'{LEFT_OUT}|^(?:{out})', re.I), re.compile(f'{KEEP.pattern}|^(?:{keep})')


def walk(folder):
    """(plain files in name order, folders and files left out, folders gone through). A link is never followed or listed."""
    out, left, dirs, skip = [], [], [], rules(Path(folder).name)[0]
    only_these = listed_only(Path(folder).name)
    for d, subs, names in os.walk(folder):
        rel = lambda n: str((Path(d) / n).relative_to(folder))
        gone = [n for n in subs if skip.search(rel(n) + '/') and not (Path(d) / n).is_symlink()]
        subs[:] = [n for n in subs if n not in gone]; left += [rel(n) + '/' for n in gone]; dirs.append(d)
        for n in names:
            if n == '.DS_Store' or (Path(d) / n).is_symlink(): continue
            if skip.search(rel(n)) or only_these is not None and rel(n) not in only_these: left.append(rel(n))
            else: out.append(Path(d) / n)
    return sorted(out, key=lambda p: str(p.relative_to(folder))), sorted(left), dirs


def files_of(folder): return walk(folder)[0]


def pieces(folder):
    """{piece name: files}. The name says the first folder it covers, so a person can guess where to look."""
    out, now, size = {}, [], 0
    def close():
        nonlocal now, size
        if now: out[f'{len(out):03d}'] = now
        now, size = [], 0
    for f in files_of(folder):
        n = f.stat().st_size
        if now and size + n > BATCH: close()
        now.append(f); size += n
    close(); return out


def sha_of(f):
    with open(f, 'rb') as h: return cc.digest(h)[0]


def index():
    if not INDEX.exists(): return {}
    L = [l.split('\t') for l in INDEX.read_text().splitlines()]
    return {(x[0], x[1]): dict(zip(L[0], x)) for x in L[1:]}


def write_index(have):
    INDEX.write_text('\n'.join('\t'.join(x) for x in [COLS, *([y[c] for c in COLS] for _, y in sorted(have.items()))]) + '\n')


def place(topic, sha, i): return f'{mc.PREFIX}/research/{topic}/{sha}.tar.zst.{i:03d}'
def stored(r): return b''.join(cc.ask('GET', place(r['topic'], r['contents_sha256'], i)) for i in range(int(r['parts'])))


def entries_checked(r):
    """{file: (sha256, bytes)} of the stored piece. Stops when the piece is not what the list says."""
    e = list(cc.in_tar(stored(r)))
    if cc.contents(e) != (r['contents_sha256'], int(r['files']), int(r['bytes'])): raise RuntimeError(f"{r['topic']} {r['name']}: the stored copy does not match the list")
    return {n: (h, k) for n, h, k in e}


def secrets():
    env = Path(__file__).resolve().parents[2] / '.env'
    env = env if env.exists() else Path(os.path.expanduser('~/Documents/GitHub/ev-accounts/backend/.env'))
    out = {}
    for l in env.read_text().splitlines():
        k, _, v = l.partition('='); v = v.strip().strip('"\'')
        if len(v) >= 20 and not l.startswith('#') and k not in NOT_SECRET and not (v.startswith('http') and '@' not in v): out[k] = v.encode()
    if not out: sys.exit(f'no values read from {env}: the check for secrets is blind, nothing was stored')
    return out


def save_piece(topic, folder, name, files, bad_values):
    for f in files:
        b = f.read_bytes(); hit = [k for k, v in bad_values.items() if v in b]
        if hit: raise RuntimeError(f'{f} holds the value of {hit[0]}: not stored')
    sha, k, size = cc.contents(cc.on_disk(files, folder))
    buf = io.BytesIO()
    with zstd.open(buf, 'wb', level=9) as z, tarfile.open(fileobj=z, mode='w|', format=tarfile.PAX_FORMAT, dereference=True) as t:   # dereference: a second name of one file gets its bytes too
        for f in files: t.add(f, str(f.relative_to(folder)), recursive=False)
    b = buf.getvalue(); parts = [b[i:i + cc.PART] for i in range(0, len(b), cc.PART)]
    for i, x in enumerate(parts): cc.ask('POST', place(topic, sha, i), x)
    r = dict(zip(COLS, map(str, (topic, name, k, size, len(b), len(parts), sha, datetime.date.today()))))
    entries_checked(r); return r


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('cmd', choices=['save', 'check', 'free', 'find', 'restore']); p.add_argument('topic'); p.add_argument('what', nargs='?')
    p.add_argument('--go', action='store_true'); p.add_argument('--root', default=str(ROOT)); p.add_argument('--jobs', type=int, default=3); a = p.parse_args(argv)
    folder = Path(a.root) / a.topic
    if folder.is_symlink() or not folder.is_dir(): sys.exit(f'{folder} is not a folder (a link is not taken: give the real name)')
    have = index(); mine = {n: r for (t, n), r in have.items() if t == a.topic}; lock = threading.Lock(); bad = 0
    if a.cmd == 'save':
        known = {r['contents_sha256'] for r in mine.values()}; todo = {}
        next_free = max([int(n) for n in mine] or [-1]) + 1
        done_files = set()
        if mine:
            for r in mine.values(): done_files |= {(n, h) for n, (h, _) in entries_checked(r).items()}
        for _, fs in pieces(folder).items():
            fs = [f for f in fs if not done_files or (str(f.relative_to(folder)), sha_of(f)) not in done_files]
            if fs and cc.contents(cc.on_disk(fs, folder))[0] not in known: todo[f'{next_free:03d}'] = fs; next_free += 1
        sec = secrets(); print(f'{len(todo)} piece(s) to store', flush=True)
        with cf.ThreadPoolExecutor(a.jobs) as ex:
            for fut in cf.as_completed({ex.submit(save_piece, a.topic, folder, n, fs, sec): n for n, fs in todo.items()}):
                try: r = fut.result()
                except Exception as e: bad += 1; print('FAILED', str(e)[:300], flush=True); continue
                with lock: have = index(); have[(r['topic'], r['name'])] = r; write_index(have)
                print('stored and read back', r['name'], r['files'], 'files', f"{int(r['bytes']) / 1e6:.0f} MB -> {int(r['packed']) / 1e6:.0f} MB", flush=True)
        return 1 if bad else 0
    if not mine: sys.exit(f'{a.topic}: nothing is stored')
    if a.cmd == 'restore':
        r = mine.get(a.what or '') or sys.exit(f'which piece? {", ".join(sorted(mine))}'); names = entries_checked(r)
        there = [n for n in names if (folder / n).exists()]
        with zstd.open(io.BytesIO(stored(r))) as z, tarfile.open(fileobj=z, mode='r|') as t:
            for m in t:
                if m.name not in there: t.extract(m, folder, filter='data')
        print(f'{len(names) - len(there)} files put back, {len(there)} were already here and were not touched'); return 0
    with cf.ThreadPoolExecutor(a.jobs) as ex: got = dict(zip(mine, ex.map(entries_checked, mine.values())))
    if a.cmd == 'find':
        rx = re.compile(a.what or '.'); [print(n, f) for n, e in sorted(got.items()) for f in e if rx.search(f)]; return 0
    print(f'{len(got)} pieces read back and equal to the list, {sum(map(len, got.values()))} files')
    if a.cmd == 'check': return 0
    safe = {(n, h) for e in got.values() for n, (h, _) in e.items()}; go, kept, new = [], 0, []
    files, left, dirs = walk(folder); keep = rules(a.topic)[1]
    for f in files:
        n = str(f.relative_to(folder))
        if keep.search(n): kept += 1
        elif (n, sha_of(f)) in safe: go.append(f)
        else: new.append(n)
    print(f'{len(go)} files can go ({sum(f.stat().st_blocks for f in go) * 512 / 1e9:.2f} GB); {kept} stay for our tools; {len(new)} are not stored in this form and stay', *new[:5], sep='\n  ')
    print(f'{len(left)} folders and files are left out (never stored, never deleted)', *left[:200], sep='\n  ')
    if a.go:
        for f in go: f.unlink()
        for d in sorted(dirs, key=lambda x: -len(x)):
            if d != str(folder) and not os.listdir(d): os.rmdir(d)
        print('deleted', len(go))
    return 0


if __name__ == '__main__': sys.exit(main())
