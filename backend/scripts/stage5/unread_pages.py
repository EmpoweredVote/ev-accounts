"""unread_pages.py: the pages our tools could not read, in one list, best first, to open one by one with the runner (STAGE5.md section 9).
  list --topic <key> --words <regex> --out <tsv> [--store <findings dir>] [--codes <dir>] [--roster <tsv>]
       [--pages <glob of searcher files> --saved <dir of page texts> --closed <json list>] [--leads <glob of tsv: state, who, lead>]
  next <tsv> [--n 1] [--all]                                           the next open rows, in full (--all: priority 2 as well)
  done <tsv> --n <row> --result words|nothing|not-them|closed|gone|skip|later [--note <text>] [--sisters <text>]
       a voter guide or questionnaire that held an answer needs --sisters: what you did with its pages for the other races
  check <tsv> --codes <dir> [--words <wide regex>]                     people coded "nothing found" whom an unread page still names (exit 1);
       --words: also the rows of priority 2 and 3 whose title or address holds these words (use the topic's plain name)
  list and check also read the shared lists of saved pages (--lists, default <research>/person-pages): a page that ANY topic saved with
       under 400 characters, never well, about somebody with "nothing found", is unread. `list` adds those with the topic's words or a
       questionnaire in the address; `check --words` exits 1 for one with the words that stands on no row, and counts the questionnaires
Sources: `blocked: <url>` notes in the store's searches, pages a script listed but could not read, and leads that need a page.
A page that any topic saved by hand (hand-pages.tsv, 400 characters or more) is not unread: `list` writes it to <out>.on-file.tsv with the
place of our copy. A lead on such a page stays on the list and says so.
It opens nothing and uses no model. `list` can run again at any time: rows already done keep their result. People already on a rung are left out.
Priority 0 = a lead somebody wrote down; 1 = the title, note or address holds the topic's words; 2 = a questionnaire, debate or voter guide;
3 = the rest (directories, result tables): kept in the file, never shown by `next`. A page that was not read is never "nothing found"."""
import argparse, csv, glob, hashlib, json, os, re, sys, urllib.parse as up
csv.field_size_limit(10**9)
COLS = ['n', 'priority', 'state', 'who', 'title', 'date', 'why_not_read', 'url', 'result', 'note', 'ids']
RESULTS = ('words', 'nothing', 'not-them', 'closed', 'gone', 'skip', 'later')   # skip: the title shows it is about something else; not opened. later: may hold words, set aside for now; still unread
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
LISTS = os.path.join(os.environ.get('EV_RESEARCH') or os.path.expanduser('~/Documents/GitHub/.planning/research'), 'person-pages')
STORE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'source-store', 'findings')
# Directories and trackers: a tracker's label is never evidence, so nothing on them can place anybody.
JUNK = re.compile(r'ontheissues|wikipedia|wikiwand|ballotpedia|billtrack50|pluralpolicy|multistate\.us|legistorm|trackbill|linkedin|fastdemocracy|legiscan|'
                  r'opensecrets|followthemoney|quiverquant|govtrack|votesmart|bluevoterguide|goodparty|powervoter|ballotready', re.I)
TABLE = re.compile(r'(?:election|race|primary|runoff|general) results|results? (?:for|of|:)|unofficial results|certified results|sample ballot|campaign finance', re.I)
ASKED = re.compile(r"questionnaire|\bq ?(?:&|and|n)? ?a\b|where .{0,40} stand|candidate (?:survey|forum|debate|profile|answers)|\bdebate\b|on the issues|in their own words|voters?.? guide", re.I)

# A page of a set that asked the candidates of many races the same questions (not a story on where one person stands).
GUIDE = re.compile(r"questionnaire|\bq ?(?:&|and|n)? ?a\b|candidates? (?:survey|answers|profile)|in their own words|voters?.? guide", re.I)


def plain(url):   # a space ends an address for curl: "PR Docs/Letter.pdf" was never opened (2026-12-27)
    return re.sub(r'\s', '%20', url.strip())


def key(url):
    u = up.urlparse(plain(url)); return (re.sub(r'^www\.', '', u.netloc.lower()) + u.path.rstrip('/') + ('?' + u.query if u.query else '')).lower() or url


def saved(d, url): return os.path.join(d, hashlib.sha256(url.encode()).hexdigest()[:24])


def short_saved(lists, codes):
    """[(address, people with "nothing found", why, date)] for the pages of the shared lists that nobody could read."""
    import saved_pages
    L = saved_pages.short_pages(lists, os.path.dirname(os.path.abspath(lists))) if os.path.isdir(lists) else {}
    return [(g['url'], ids, g['why'], g['date']) for g in L.values() if (ids := sorted(i for i in g['people'] if codes.get(i) == 'no-stance'))]


def by_hand(lists):
    """{address key: row} of every page a person or a browser saved for ANY topic and that can be read (a file gone from here stands in the store)."""
    import page_store, saved_pages
    out = {}
    for r in saved_pages.rows(os.path.join(lists, 'hand-pages.tsv')):
        f = os.path.join(os.path.dirname(os.path.abspath(lists)), r['file'])
        if not os.path.exists(f) or saved_pages.body_length(f) >= page_store.SHORT: out[key(r['address'])] = r
    return out


def named_by(words, title, url): return words.search(title + ' ' + re.sub(r'[-_/+]', ' ', up.unquote(url))) and not JUNK.search(up.urlparse(url).netloc)


def cmd_list(a):
    if re.search(r'[\x00-\x1f]', a.words): print('--words holds a control character: zsh\'s echo turns \\b into one. Write the file with a quoted heredoc or printf \'%s\'.', file=sys.stderr); return 2
    words = re.compile(a.words, re.I); names, codes, pages, seen = {}, {}, {}, 0
    if a.roster:
        for r in csv.DictReader(open(a.roster), delimiter='\t'):
            i = r.get('politician_id') or r.get('id'); names[i] = (r.get('name') or r.get('full_name') or i, r.get('state') or '')
    for f in glob.glob(os.path.join(a.codes, '*.json')) if a.codes else []:
        c = json.load(open(f)); codes[os.path.basename(f)[:-5]] = c.get('outcome')

    def add(url, pid, title, why, date=''):
        if re.fullmatch(r'[A-Z]{2}-\d+', pid): names[pid] = ('nobody named (found by a search of the state)', pid[:2])
        g = pages.setdefault(key(url), dict(url=plain(url), title='', why=why, date=date, ids=[]))
        if pid not in g['ids']: g['ids'].append(pid)
        if len(title) > len(g['title']): g['title'] = title
        g['date'] = g['date'] or date

    for f in sorted(glob.glob(os.path.join(a.store, '*.json'))):
        t = open(f).read()
        if 'blocked:' not in t.lower(): continue
        x = json.loads(t)
        for s in x.get('searches') or []:
            if s.get('topic_key') != a.topic: continue
            for p in s.get('places') or []:
                m = re.match(r'\s*blocked:\s*(https?://\S+)\s*(.*)', p, re.I | re.S)
                if m: seen += 1; add(m[1].rstrip('.,;)'), x['politician_id'], '', re.sub(r'\s+', ' ', m[2]).strip(' ()') or 'blocked')
    closed = set(json.load(open(a.closed))) if a.closed else set()
    for f in sorted(glob.glob(a.pages)) if a.pages else []:
        try: J = json.load(open(f))
        except ValueError: print(f'UNREADABLE {f}'); continue
        for x in J:
            i = x['politician_id']; i = i if i in names or len(i) > 8 else next((p for p in names if p.startswith(i)), i)
            for p in x.get('pages') or []:
                u = p.get('url') or ''
                if not u.startswith('http'): continue
                s = saved(a.saved, u) if a.saved else ''
                why = 'the site bars automated readers' if u in closed else 'never opened' if not s or not os.path.exists(s) else 'gave our script no text' if os.path.getsize(s) < 400 else None
                if why: seen += 1; add(u, i, re.sub(r'\s+', ' ', p.get('why') or '')[:220], why, str(p.get('date') or ''))
    for u, ids, why, date in short_saved(a.lists, codes):
        if key(u) not in pages and (named_by(words, '', u) or named_by(ASKED, '', u)):
            seen += 1
            for i in ids: add(u, i, '', why, date)
    rows, hand, on_file = [], by_hand(a.lists), []
    def filed(url, who, ids): h = hand[key(url)]; on_file.append(dict(url=url, who=who, ids=ids, file=h['file'], topic=h['topic'], how=h['how'], date=h['date_saved']))
    for g in pages.values():
        ids = [i for i in g['ids'] if codes.get(i) != 'seated']
        if not ids: continue
        if key(g['url']) in hand: filed(g['url'], '; '.join(names.get(i, (i, ''))[0] for i in ids[:6]), ' '.join(ids)); continue
        text = f"{g['title']} {g['why']} " + re.sub(r'[-_/+]', ' ', up.unquote(g['url'])); hits = len({m.group(0).lower() for m in words.finditer(text)})
        if JUNK.search(up.urlparse(g['url']).netloc): pr = 3
        elif hits and not (TABLE.search(text) and hits < 2): pr = 1
        elif ASKED.search(text) and not TABLE.search(text): pr = 2
        else: pr = 3
        who = '; '.join(names.get(i, (i, ''))[0] for i in ids[:6]) + (f' and {len(ids) - 6} more' if len(ids) > 6 else '')
        rows.append((pr, -hits, -len(ids), dict(priority=pr, state=names.get(ids[0], ('', ''))[1], who=who, title=g['title'], date=g['date'], why_not_read=g['why'], url=g['url'], ids=' '.join(ids))))
    for f in sorted(glob.glob(a.leads)) if a.leads else []:
        for r in csv.DictReader(open(f), delimiter='\t'):
            if not r.get('lead'): continue
            u = re.search(r'https?://[^\s,;)]+', r['lead'])
            if u and key(u[0]) in hand and key(u[0]) not in {key(x['url']) for x in on_file}: filed(u[0], r.get('who') or '', '')
            rows.append((0, 0, 0, dict(priority=0, state=r.get('state') or '', who=r.get('who') or '', title=r['lead'], date='', why_not_read='a lead: a copy is on file, read that first' if u and key(u[0]) in hand else 'a lead: the page is still to be found', url=u[0] if u else '', ids='')))
    rows.sort(key=lambda r: (*r[:3], r[3]['state'], r[3]['url'], r[3]['title'])); same = lambda r: key(r['url']) if r['url'] else r['title']
    old = {same(r): r for r in csv.DictReader(open(a.out), delimiter='\t') if r['result']} if os.path.exists(a.out) else {}
    out = [r for *_, r in rows]; now = {same(r) for r in out}
    out += [r for k, r in old.items() if k not in now]   # a finished row is never dropped, also when its person has a rung by now
    if on_file or os.path.exists(a.out + '.on-file.tsv'):
        with open(a.out + '.on-file.tsv', 'w', newline='') as h: w = csv.DictWriter(h, ['url', 'who', 'ids', 'file', 'topic', 'how', 'date'], delimiter='\t'); w.writeheader(); w.writerows(on_file)
    write(a.out, [{**r, 'n': i, 'result': old.get(same(r), {}).get('result', ''), 'note': old.get(same(r), {}).get('note', '')} for i, r in enumerate(out, 1)])
    c = [sum(int(r['priority']) == p for r in out) for p in range(4)]
    print(f'{seen} notes and pages not read -> {len(out)} rows: {c[0]} leads, {c[1]} with the topic\'s words, {c[2]} questionnaires and debates, {c[3]} others; {len(old)} done before')
    if on_file: print(f'{len(on_file)} pages are on file, saved by hand or with the runner for some topic: read those copies ({a.out}.on-file.tsv), never ask for them again')
    if not seen and not c[0]: print('NOTHING LISTED: check --topic, --store and --pages before you believe it', file=sys.stderr); return 2
    return 0


def write(path, rows):
    with open(path + '.tmp', 'w', newline='') as h:
        w = csv.DictWriter(h, COLS, delimiter='\t', extrasaction='ignore', restval=''); w.writeheader(); w.writerows(rows)
    os.replace(path + '.tmp', path)


def cmd_next(a):
    rows = [r for r in csv.DictReader(open(a.tsv), delimiter='\t') if r['result'] in ('', 'later') and r['priority'] in ('01' if not a.all else '012')]
    print(f'{len(rows)} still to open')
    for r in rows[:a.n]: print('\n'.join(f'  {k}: {r[k]}' for k in COLS if r[k] and k != 'priority') + '\n')
    return 0


def cmd_done(a):
    rows = list(csv.DictReader(open(a.tsv), delimiter='\t')); hit = [r for r in rows if r['n'] == str(a.n)]
    if len(hit) != 1: print(f'no row {a.n}', file=sys.stderr); return 2
    # A guide prints one page for each race. On 2026-12-26 the sister pages of three guides held the answers of 8 more people, 6 of them filed as "nothing found".
    if a.result == 'words' and not a.sisters.strip() and GUIDE.search(re.sub(r'[-_/]+', ' ', hit[0]['url']) + ' ' + hit[0]['title']):
        print(f'row {a.n} is a voter guide or questionnaire with an answer: it asked the candidates in other races too. Open its other pages now, match the names '
              'to the roster, and say what you found: --sisters "<n opened, who>" or --sisters "none: <why>"', file=sys.stderr); return 2
    note = '; '.join(x for x in (a.note, a.sisters.strip() and 'sister pages: ' + a.sisters.strip()) if x)
    hit[0].update(result=a.result, note=re.sub(r'\s+', ' ', note)); write(a.tsv, rows); print(f"row {a.n}: {a.result}"); return 0


def cmd_check(a):
    # On 2026-12-26 four people were filed as "nothing found" while a page about them stood here as `skip`, set aside only to keep
    # the list short. Two of them had said it plainly elsewhere. `closed` counts as unread too: nobody has read it.
    out = {os.path.basename(f)[:-5]: json.load(open(f)).get('outcome') for f in glob.glob(os.path.join(a.codes, '*.json'))}
    rows = list(csv.DictReader(open(a.tsv), delimiter='\t')); seen = 0; bad = []
    if a.words is not None and (not a.words.strip() or re.search(r'[\x00-\x1f]', a.words)): print('--words is empty or holds a control character', file=sys.stderr); return 2
    wide = re.compile(a.words, re.I) if a.words else None
    for r in rows:
        unread = r['result'] in ('', 'later', 'closed') or (r['result'] == 'skip' and 'not a plain miss' in r['note'].lower())
        ids = [i for i in r['ids'].split() if i in out]; seen += len(ids)
        # 2026-12-27: `list` ran with narrow words (weeks, heartbeat, viability), so 433 pages with "abortion" in the title stood at priority 2 or 3, where nothing looked.
        named = wide and named_by(wide, r['title'], r['url'])
        if unread and (r['priority'] in ('0', '1') or named): bad += [(i, r) for i in ids if out[i] == 'no-stance']
    on = {key(r['url']) for r in rows if r['url']}; asked = {r['url'] for r in rows if r['result'] in ('', 'later', 'closed') and named_by(ASKED, r['title'], r['url']) and any(out.get(i) == 'no-stance' for i in r['ids'].split())}
    for u, ids, why, _ in short_saved(a.lists, out):
        if key(u) in on: continue
        if wide and named_by(wide, '', u): bad += [(i, dict(n='(not on this list: run `list` again)', who='', result=why, url=u)) for i in ids]
        elif named_by(ASKED, '', u): asked.add(u)
    if asked: print(f'{len(asked)} questionnaire{"s" * (len(asked) > 1)} or debate pages about people with "nothing found" were never read, for example {sorted(asked)[0]}')
    print(f'{len(rows)} rows, {seen} people on them with a code: {len({i for i, _ in bad})} "nothing found" with an unread page')
    for i, r in bad: print(f"  row {r['n']}  {i[:8]}  {r['who'][:60]}  {r['result'] or 'open'}  {r['url'] or r['title'][:120]}")
    if not rows or not seen: print('NOTHING EXAMINED: check the list and --codes', file=sys.stderr); return 2
    return 1 if bad else 0


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); s = p.add_subparsers(dest='cmd', required=True)
    l = s.add_parser('list'); l.set_defaults(go=cmd_list)
    for k in ('topic', 'words', 'out'): l.add_argument('--' + k, required=True)
    l.add_argument('--store', default=STORE)
    for k in ('codes', 'roster', 'pages', 'saved', 'closed', 'leads'): l.add_argument('--' + k)
    n = s.add_parser('next'); n.set_defaults(go=cmd_next); n.add_argument('tsv'); n.add_argument('--n', type=int, default=1); n.add_argument('--all', action='store_true')
    d = s.add_parser('done'); d.set_defaults(go=cmd_done); d.add_argument('tsv'); d.add_argument('--n', type=int, required=True); d.add_argument('--result', choices=RESULTS, required=True); d.add_argument('--note', default=''); d.add_argument('--sisters', default='')
    c = s.add_parser('check'); c.set_defaults(go=cmd_check); c.add_argument('tsv'); c.add_argument('--codes', required=True); c.add_argument('--words')
    for x in (l, c): x.add_argument('--lists', default=LISTS)
    a = p.parse_args(); return a.go(a)


if __name__ == '__main__': sys.exit(main())
