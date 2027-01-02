"""Votes, minutes and files of a city council, county board or school board.   npm run council -- "<Place, ST>" --words "<phrase>"

  npm run council -- "Duluth, MN" --words "tenant" [--words "renter"] [--from 2025-01-01] [--to 2025-12-31]
  npm run council -- "Duluth, MN" --file 25-016-O --text        one file by its number, with its text (struck and new words marked)
  npm run council -- "Duluth, MN" --where                       only say which record systems it uses
  npm run council -- ALL --words "same-sex marriage"            every place that can be searched by title (now: Legistar); ends with one line a place
  --read 60 (open at most this many minutes, newest first)  --all-boards (also planning boards, committees)
  more: --topic <key> --person <uuid> (who the pages are saved for)  --limit 10 (read in full)  --out <file.json>  --no-save

You name the place; the command knows the record system. It looks in our own council documents first, then in each system of the place,
and saves the public pages it cites through `npm run page`. The last line is always one of:

  FOUND                        read the record and its page before you use it. A title is not a position.
  NO MATCH                     searched, and the whole period is covered. It prints the dates. Say what was searched: the NOTE lines tell.
  RECORDS DO NOT GO THAT FAR   part of the period, or all of it, is not in the system. Never "nothing found".
  CLOSED TO US                 the site bars our tools. The line above names the page; a person may open it. Exit 3.
  COULD NOT CHECK              the site did not answer, or has no reader yet, or files that may match were not read. Exit 4.
  PLACE UNKNOWN                not on the place list, or we do not know where it keeps its records. Exit 2.

A county is only matched with the word County. Places: backend/data/council-places.json; add what you learn there, with how you know."""
import argparse, contextlib, dataclasses, datetime, importlib, io, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'stage5')]
import ask as A  # noqa: E402
import places, saved_pages  # noqa: E402,E401
from records import Query  # noqa: E402
from systems import SYSTEMS  # noqa: E402

BACKEND = os.path.realpath(os.path.join(HERE, '..', '..'))
EXIT = {'FOUND': 0, 'NO MATCH': 0, 'RECORDS DO NOT GO THAT FAR': 0, 'PLACE UNKNOWN': 2, 'CLOSED TO US': 3, 'COULD NOT CHECK': 4}
SLACK = 45   # days: councils do not meet every week, so a system that starts or ends this close to the period covers it


def held(place, q):
    """Our own documents of this place: (text to print or '', found?, what was not read). Only the places of cities.json have any."""
    with open(os.path.join(BACKEND, 'data', 'local-record', 'cities.json'), encoding='utf-8') as f: ours = {c['scope'] for c in json.load(f)}
    scope = next((s for s in (place['id'], place.get('held_as')) if s in ours), None)
    if not scope: return '', False, ''
    said, found, bad = [f'OUR OWN DOCUMENTS of {scope}'], False, set()
    for w in q.words or [q.file]:
        cmd = ['npx', 'tsx', 'scripts/local-record/documents.ts', '--scope', scope, '--search', w, *(['--from', q.start] if q.start else []), *(['--to', q.end] if q.end else [])]
        try: r = subprocess.run(cmd, cwd=BACKEND, capture_output=True, text=True, timeout=300)
        except (OSError, subprocess.TimeoutExpired) as e: said.append(f'  NOT READ: {e}'); bad.add('all'); continue
        said.append(r.stdout.rstrip() or '  NOT READ: ' + r.stderr.strip()[-300:]); bad |= set(re.findall(r'^(?:NOT|PARTLY) READ (.+?) \(', r.stdout, re.M)) if r.stdout.strip() else {'all'}
        if (m := re.search(r'": in (\d+) of \d+ document', r.stdout)) and int(m[1]): found = True
    return '\n'.join(said), found, 'our own documents were not read' if 'all' in bad else f'{len(bad)} of our own documents were not read, or only in part (scans)' if bad else ''


def outcome(results, q, own, own_unread='', today=None):
    """(outcome, why). results: [(system, 'ok' | 'closed' | 'down', Answer or reason)]."""
    ok = [a for _, s, a in results if s == 'ok']; gap = missing(ok, q, today); unread = [x for a in ok for x in a.unread] + ([own_unread] if own_unread else [])
    down, shut = ([f"{s['system']}: {why}" for s, x, why in results if x == state] for state in ('down', 'closed'))
    if own or any(a.items for a in ok):
        others = ', '.join(s['system'] for s, x, _ in results if x != 'ok')
        return 'FOUND', '; '.join(x for x in ('' if q.file or not gap else f'not covered: {gap}', f'not read: {others}' if others else '', *unread) if x)
    if gap.startswith('all of') and not down and not shut: return 'RECORDS DO NOT GO THAT FAR', f'not covered: {gap}'
    if down or unread: return 'COULD NOT CHECK', '; '.join(down + unread)
    if shut: return 'CLOSED TO US', '; '.join(shut)
    if gap: return 'RECORDS DO NOT GO THAT FAR', f'nothing matches in what is there; not covered: {gap}'
    return 'NO MATCH', '; '.join(f"{s['system']}: {a.searched}, records of {a.first} to {a.last}{', not read: other boards (' + a.skipped + ')' if a.skipped else ''}" for s, x, a in results if x == 'ok')


def missing(ok, q, today=None):
    """The part of the period that no system covers, in words. Two systems can have years between them that neither holds."""
    if not ok: return ''
    spans = sorted((a.first, a.last) for a in ok if a.first and a.last)
    if not spans: return 'not known: the system does not say which dates it holds'
    now = today or str(datetime.date.today()); end = q.end or now; days = lambda a, b: (datetime.date.fromisoformat(b) - datetime.date.fromisoformat(a)).days
    held_ = ' and '.join(f'{a} to {b}' for a, b in spans); start = q.start or spans[0][0]
    if all(start > b or end < a for a, b in spans): return f"all of {q.start or 'the time'} to {end} (the records go from {held_})"
    out, at = [], start
    for a, b in spans + [(end, end)]:
        if a > at and at < end and days(at, min(a, end)) > SLACK: out.append(f'{at} to {min(a, end)}')
        at = max(at, b)
    return ' and '.join(out) + f' (the records go from {held_})' if out else ''


def show(x):
    d = ', '.join(f'{k} {v}' for k, v in x.dates.items())
    L = [f'\n{"RECORD" if x.full else "ALSO"} {x.number}  {x.status}  {x.body}  ({d})', '  ' + x.title[:600 if x.full else 160].replace('\n', '\n  ')]
    if not x.full: return '\n'.join(L)
    L.append(f'  cite: {x.cite}' if x.cite else '  cite: NO PAGE FOUND, do not cite the data service')
    if x.sponsors: L.append('  sponsors: ' + '; '.join(x.sponsors))
    for a in x.actions:
        L.append(f'  {a.date} {a.body}: {a.what}'.replace('\n', '\n      ') + ''.join(f' | {k} {v}' for k, v in (('result', a.result), ('tally', a.tally), ('moved by', a.mover), ('seconded by', a.seconder)) if v))
        L += [f'      {k}: {"; ".join(v)}' for k, v in a.votes.items()]
        if a.worked_out: L.append('      NAMES WORKED OUT, not printed: ' + a.worked_out)
        if a.page and a.votes: L.append(f'      page of this vote: {a.page}')
    L += [f'  paper: {n}  {u}' for n, u in x.papers] + [f'  NOTE {n}' for n in x.notes]
    L += [f'  QUOTE page {p}\n      ' + t.replace('\n', '\n      ') for p, t in x.quotes]
    if x.text: L.append('  TEXT\n' + x.text)
    return '\n'.join(L)


def keep(items, a, ask, research):
    """Save the pages we would cite. They were read a moment ago, so nothing is opened twice."""
    urls = list(dict.fromkeys(u for x in items if x.full for u in [x.cite, *(v.page for v in x.actions if v.votes)] if u))
    if not urls: return
    root = os.path.join(research, 'person-pages'); os.makedirs(root, exist_ok=True); said = io.StringIO()
    with contextlib.redirect_stdout(said):
        saved_pages.save(root, research, argparse.Namespace(url=urls, urls=None, people=' '.join(a.person), nobody=not a.person, topic=a.topic, dir=None, again=False), fetcher=A.Opened(ask))
    print(f'\nPAGES ({a.topic})\n' + said.getvalue().rstrip())


def new_ask(): return A.Ask(os.path.join(home(), 'council', 'answers'))


def home(): return os.path.realpath(os.environ.get('EV_RESEARCH') or os.path.expanduser('~/Documents/GitHub/.planning/research'))


def everywhere(L, argv, a, ask):
    """One search in every place whose system can be searched in one question: opening the minutes of every town would take hours. A co-sponsor of a council paper is missed by a search person by person (LR5)."""
    L = [p for p in L if any(SYSTEMS[s['system']]['titles'] for s in p['systems'])]; argv = list(sys.argv[1:] if argv is None else argv); lines = []
    if a.out: sys.exit('--out is for one place')
    ask = ask or new_ask()   # one for all: the pause between two requests, and the stop after five refusals, count for the whole run
    for p in L:
        said = io.StringIO()
        with contextlib.redirect_stdout(said): code = main([p['id'] if x == 'ALL' else x for x in argv] + ['--place-of-all'], ask)
        last = said.getvalue().strip().split('\n')[-1].removeprefix('OUTCOME\t'); lines.append((code, f"{p['name']}, {p['state']}\t{last}"))
        if last.startswith('FOUND'): print(said.getvalue(), flush=True)
    print('\nEVERY PLACE ASKED\n' + '\n'.join(x for _, x in lines)); return max(c for c, _ in lines)


def main(argv=None, ask=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('place'); ap.add_argument('--words', action='append', default=[]); ap.add_argument('--person', action='append', default=[])
    for o in ('--from', '--to', '--file', '--out'): ap.add_argument(o, default='')
    ap.add_argument('--topic', default='council'); ap.add_argument('--limit', type=int, default=10)
    ap.add_argument('--read', type=int, default=60); ap.add_argument('--all-boards', action='store_true')
    ap.add_argument('--place-of-all', action='store_true', help=argparse.SUPPRESS)   # set by ALL
    for o in ('--text', '--where', '--no-save'): ap.add_argument(o, action='store_true')
    a = ap.parse_args(argv); start, end = getattr(a, 'from'), a.to
    for d in (start, end):
        try: d and datetime.date.fromisoformat(d)
        except ValueError: ap.error(f'dates are YYYY-MM-DD, not {d}')
        if d and not re.fullmatch(r'\d{4}-\d\d-\d\d', d): ap.error(f'dates are YYYY-MM-DD, not {d}')
    if any(d and not '1800' <= d[:4] <= '2200' for d in (start, end)): ap.error('the year is not right')
    if start and end and start > end: ap.error('--from is after --to')
    a.words = [w.strip() for w in a.words if w.strip()]
    if not (a.words or a.file or a.where): ap.error('give --words "<phrase>" or --file <number>')
    for p in a.person:
        if not saved_pages.UUID.fullmatch(p): ap.error(f'--person is a politician id, not {p}')

    def end_with(name, why='', out=None):
        if a.out:
            with open(a.out, 'w', encoding='utf-8') as f: json.dump(dict(outcome=name, why=why, **(out or {})), f, ensure_ascii=False, indent=1)
        print(f'\nOUTCOME\t{name}' + (f'\t{why}' if why else '')); return EXIT[name]

    L = places.load()
    if a.place == 'ALL': return everywhere(L, argv, a, ask)
    hits, near = places.find(a.place, L)
    if len(hits) != 1:
        for p in hits or near[:12]: print(f"{'MATCH' if hits else 'NEAR'}\t{p['id']}\t{p['name']}, {p['state']}")
        return end_with('PLACE UNKNOWN', f'{len(hits)} places have this name: ask again with the number' if hits else 'write the state too: "Columbus, GA"' if ',' not in a.place and ':' not in a.place else 'not on the place list' + (': is it one of these?' if near else ''))
    p = hits[0]; print(f"PLACE\t{p['name']}, {p['state']}\t{p['id']}" + (f"\t{p['site']}" if p.get('site') else ''))
    for s in p['systems']:
        k = SYSTEMS[s['system']]; print(f"SYSTEM\t{s['system']}\t{s['base']}\t" + ('our tools may open it' + ('' if k['reader'] else ', no reader yet') if k['open'] else 'closed to us: ' + k['why']))
    q = Query(a.words, start, end, a.file, a.limit, a.text, a.read, a.all_boards)
    if a.where: return 0
    said, own, own_unread = held(p, q)
    if said: print('\n' + said)
    research = home(); ask = ask or new_ask(); results = []
    for s in p['systems']:
        k = SYSTEMS[s['system']]
        if a.place_of_all and not k['titles']: results.append((s, 'down', f"not asked in a search of every place, because its minutes are opened one by one. Ask for this place alone. Page to open: {s['base']}")); continue
        if not k['open']: results.append((s, 'closed', f"{k['why']}. Page to open: {s['base']}")); continue
        if not k['reader']: results.append((s, 'down', f"no reader yet. Page to open: {s['base']}")); continue
        try: results.append((s, 'ok', importlib.import_module(k['reader']).search(s, q, ask)))
        except A.Closed as e: results.append((s, 'closed', f'{e}. Page to open: {e.page or s["base"]}'))
        except A.Down as e: results.append((s, 'down', f'{e}. Page to open: {e.page or s["base"]}'))
        except (KeyError, TypeError, AttributeError, ValueError, IndexError, OverflowError) as e: results.append((s, 'down', f'its answer has a form our reader does not know ({type(e).__name__}: {e}). Page to open: {s["base"]}'))
    for s, state, r in results:
        if state != 'ok': print(f"\n{'CLOSED' if state == 'closed' else 'NOT CHECKED'}\t{s['system']}\t{r}"); continue
        print(f"\nSEARCHED\t{s['system']}\t{len(r.items) + r.more} records\tit holds {r.first or '?'} to {r.last or '?'}")
        for n in r.notes: print('  NOTE ' + n)
        for n in r.unread: print('  NOT READ ' + n)
        for x in r.items: print(show(x))
        if r.more: print(f'\n{r.more} more records match and are not listed: use more words or a shorter period')
    items = [x for _, state, r in results if state == 'ok' for x in r.items]
    if not a.no_save: keep(items, a, ask, research)
    if any(s == 'closed' for _, s, _ in results): print('\nA closed page may be opened only in the browser of a person who is present and says yes: backend/scripts/stage5/save-from-own-browser.sh, one page at a time.')
    if not p['systems'] and not own:
        return end_with('PLACE UNKNOWN', 'we know the place, not where it keeps its records.' + (f" Look on {p['site']}" if p.get('site') else '') + ' Then add the system to backend/data/council-places.json')
    name, why = outcome(results, q, own, own_unread)
    return end_with(name, why, dict(place=p['id'], systems=[dict(system=s['system'], state=state, **(dict(first=r.first, last=r.last, notes=r.notes, more=r.more, items=[dataclasses.asdict(x) for x in r.items]) if state == 'ok' else dict(why=r))) for s, state, r in results]))


if __name__ == '__main__': sys.exit(main())
