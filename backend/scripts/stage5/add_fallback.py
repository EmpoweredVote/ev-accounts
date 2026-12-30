"""List each loadable old-season source as examined on the blank that replaces that answer (STAGE5 step 7.5).
python3 -I scripts/stage5/add_fallback.py <batch dir> --topic <key> --gloss "<what the question asks, in a few words>"
    [--hold "Full Name"]... [--seen "Full Name"]... [--date YYYY-MM-DD]
Per blank: the source URL goes on the row, plus a party-free snippet (25+ words) cut from the saved copy
(fallback/pages, loaded by fallback-fetch.ts): first one the verifier will accept, near the person's name
(window-check.ts; on a congress.gov cosponsor list, the action line beside the list), else one around the surname
or from the page start, and one sentence on the reasoning: "Old Season 1 sources examined (<date>): <hosts> — nothing on <gloss>."
For a --seen person the sentence says it page by page: already among the row's sources ("the same records weighed above"),
new and on the topic ("read and weighed, but it settles no answer"), or nothing on the gloss.
Reads fallback/fallback-required.json (s1-sources.ts), fallback/fallback-read.json (the reader agent:
{name: {urls: [{url, verdict: on-topic | nothing-on-topic | not-loadable | excluded-source}]}}) and fallback/pages/index.json.
Not-loadable and excluded (OnTheIssues, Wikipedia) URLs are skipped, and so is any Ballotpedia page but a
Candidate Connection survey (ruling 2026-11-02). Anyone in --hold, or with an on-topic page that
is not in --seen (pages the coder already weighed), is NOT touched: hold them for a re-code check.
A page cited with a passage the verifier will not accept is listed under cited_unverifiable: it is still cited,
because the verifier's blank-unexamined-fallback check needs every old page that loads among the blank's sources.
A blank none of whose old sources verifies is queued below the threshold; approve it with approve-batch.ts
--unverifiable-blank rather than writing it by hand.
Log -> fallback/blank-examined-log.json."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir; _args.py sits beside this file
from _args import opt, opts, positional
import csv, json, re, datetime
USAGE = 'add_fallback.py <batch dir> --topic <key> --gloss "<question gloss>" [--hold Name]... [--seen Name]... [--date D]'
B = positional(1, USAGE)[0]; F = f'{B}/fallback'
TOPIC, GLOSS = opt('--topic', required=True, usage=USAGE), opt('--gloss', required=True, usage=USAGE)
HELD, SEEN = set(opts('--hold')), set(opts('--seen')); DATE = opt('--date', datetime.date.today().isoformat())
from _party import names_party  # the one party test the sweep and the writer use (party-check.ts)
from _window import menu_like, verifiable_window  # a passage the verifier itself accepts (window-check.ts)
from _ballotpedia import ballotpedia_non_survey  # survey answers only (ruling 2026-11-02)
req = json.load(open(f'{F}/fallback-required.json')); rd = json.load(open(f'{F}/fallback-read.json'))
idx = json.load(open(f'{F}/pages/index.json'))
# Column names come from the header, not the first row: a batch whose evidence.csv has no rows yet (every row a blank
# with no snippet, w3-r24 2026-10-31) is normal here, and reading row 0 crashed.
def read_csv(path):
    rd_ = csv.DictReader(open(path)); data = list(rd_); return data, list(rd_.fieldnames or [])
rows, cols = read_csv(f'{B}/research.csv'); uc = [c for c in cols if c.startswith('source_url_')]
ev, ec = read_csv(f'{B}/evidence.csv')
if not ec: ec = ['full_name', 'topic_key', 'source_url', 'snippet', 'snippet_index']
def snip(t, sur, n=34):
    w = t.split(); ats = [len(t[:m.start()].split()) for m in re.finditer(re.escape(sur), t)]
    menu = None
    for a in [max(0, x - k) for x in ats for k in (n // 2, 8, 1, -2)] + list(range(0, max(1, len(w) - n), 8)):
        s = ' '.join(w[a:a + n])
        if len(s.split()) >= 25 and not names_party(s):
            if not menu_like(s): return s
            menu = menu or s
    return menu
held, none, nowin, unver, unread, done, log = [], [], [], [], [], 0, []
for name, q in req.items():
    # A blank the reader agent never read (no entry in fallback-read.json) is not touched: read it first.
    if name not in rd: unread.append(name); continue
    vs = rd[name]['urls']
    if name in HELD or any(v['verdict'] == 'on-topic' for v in vs) and name not in SEEN:
        held.append(name); continue
    use = [v['url'] for v in vs if v['verdict'] in ('nothing-on-topic', 'on-topic') and not ballotpedia_non_survey(v['url'])]
    if not use: none.append(name); continue
    on = {v['url']: v['verdict'] for v in vs}
    r = next(x for x in rows if x['full_name'] == name)
    surname = re.sub(r',.*$', '', name).replace('"', '').split()[-1]
    us = [r[c] for c in uc if r.get(c)]; was = set(us); hosts = []; adds = []; said = {}   # .get: an earlier person may have added a column
    for u in use:
        s = verifiable_window(f'{F}/pages/{idx[u]}', name)
        if not s:
            s = snip(open(f'{F}/pages/{idx[u]}').read(), surname)
            if s: unver.append([name, u])
        if not s: nowin.append([name, u]); continue
        if u not in us: us.append(u)
        k = 1 + max([int(e['snippet_index']) for e in ev if e['full_name'] == name and e['source_url'] == u] or [0])
        adds.append({'full_name': name, 'topic_key': TOPIC, 'source_url': u, 'snippet': s, 'snippet_index': str(k)})
        hosts.append(re.sub(r'^https?://(www\.)?', '', u).split('/')[0])
        # What each page was, page by page: "weighed above" is true only of a page already among the row's sources.
        why = (f'nothing on {GLOSS}' if name not in SEEN or on[u] != 'on-topic' and u not in was else
               'the same records weighed above' if u in was else f'on {GLOSS}, read and weighed, but it settles no answer')
        said.setdefault(why, []).append(hosts[-1])
    if not hosts: none.append(name); continue
    ev += adds
    while len(us) > len(uc): uc.append(f'source_url_{len(uc) + 1}'); cols.append(uc[-1])
    for k, c in enumerate(uc): r[c] = us[k] if k < len(us) else ''
    r['reasoning'] = r['reasoning'].rstrip() + f' Old Season 1 sources examined ({DATE}): ' + '; '.join('; '.join(dict.fromkeys(h)) + f' — {why}' for why, h in said.items()) + '.'
    done += 1; log.append({'name': name, 'urls': use, 'skipped': [v['url'] for v in vs if v['url'] not in use]})
for r in rows:
    for c in cols: r.setdefault(c, '')
w = csv.DictWriter(open(f'{B}/research.csv', 'w', newline=''), fieldnames=cols); w.writeheader(); w.writerows(rows)
w = csv.DictWriter(open(f'{B}/evidence.csv', 'w', newline=''), fieldnames=ec); w.writeheader(); w.writerows(ev)
json.dump({'examined': log, 'held': held, 'no_loadable_source': none, 'no_party_free_window': nowin, 'cited_unverifiable': unver, 'not_read': unread}, open(f'{F}/blank-examined-log.json', 'w'), indent=1)
print('examined', done, 'held', held, 'no loadable source', none, 'no party-free window', nowin, 'cited, verifier will not accept', unver, 'not read (no fallback-read.json entry)', unread)
