"""Checks for the Stage 5 Python batch tools, on small made-up batches in a temporary folder. Each check pins one rule;
a tool is run as a subprocess, the way a batch runs it.
python3 -I scripts/stage5/check_tools.py [--tools <dir>]   (default: this folder; point it at a tampered copy to watch
a check fail). Exit 1 when any check fails. Needs no database, network or node_modules."""
import csv, datetime, glob, hashlib, json, os, re, shlex, shutil, subprocess, sys, tempfile, traceback
os.environ.setdefault('STAGE5_LESSONS_DIR', tempfile.mkdtemp(prefix='check-tools-lessons-'))   # no check files a real lesson

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = sys.argv[sys.argv.index('--tools') + 1] if '--tools' in sys.argv else HERE
# Every tool run by a check inherits this: close_state.py and scorecard.py refuse their default scorecard path under it,
# so a check can never add a row to the real ~/Documents/GitHub/.planning/research/scorecard.tsv (final review I6).
os.environ['STAGE5_TEST'] = '1'
os.environ['STAGE5_NO_NODE'] = '1'   # bill_readers.pdf_marks never runs node here: a check writes its own sidecar
# CHECK_TOOLS_ONLY=<substring>: run only the checks whose name holds it (the scorecard guard always runs).
ONLY = os.environ.get('CHECK_TOOLS_ONLY', '')
SCORECARD_DEFAULT = os.path.expanduser('~/Documents/GitHub/.planning/research/scorecard.tsv')   # scorecard.py DEFAULT_OUT


def file_state(path):
    """(exists, size, sha256) of a file, to see whether a run changed it."""
    if not os.path.exists(path): return (False, 0, '')
    b = open(path, 'rb').read(); return (True, len(b), hashlib.sha256(b).hexdigest())


SCORECARD_BEFORE = file_state(SCORECARD_DEFAULT)
RU = 'source_url_'


def run(tool, *args, ok=True, env=None):
    p = subprocess.run([sys.executable, '-I', os.path.join(TOOLS, tool), *args], capture_output=True, text=True,
                       env={**{k: v for k, v in os.environ.items() if not k.startswith('LEGISCAN_')}, **(env or {})})
    if ok and p.returncode != 0: raise AssertionError(f'{tool} exit {p.returncode}: {p.stderr[-600:]}')
    return p


def write_csv(path, rows, cols=None):
    cols = cols or list(rows[0].keys())
    with open(path, 'w', newline='') as fh:
        w = csv.DictWriter(fh, fieldnames=cols); w.writeheader(); w.writerows(rows)


def read_csv(path): return list(csv.DictReader(open(path)))
def urls(r): return [r[c] for c in sorted((c for c in r if c.startswith(RU)), key=lambda c: int(c[len(RU):])) if r[c]]


def batch(tmp, people, research, evidence=None, ncols=2):
    """A batch folder: politicians.json, research.csv with ncols source_url_ columns, evidence.csv."""
    os.makedirs(tmp, exist_ok=True)
    json.dump([{'full_name': n, 'politician_id': p} for n, p in people], open(f'{tmp}/politicians.json', 'w'))
    cols = ['full_name', 'topic_key', 'evidence_type', 'reasoning'] + [f'{RU}{i}' for i in range(1, ncols + 1)]
    rows = []
    for r in research:
        row = {c: '' for c in cols}; row.update({k: v for k, v in r.items() if k != 'urls'})
        for i, u in enumerate(r.get('urls', [])): row[f'{RU}{i + 1}'] = u
        rows.append(row)
    write_csv(f'{tmp}/research.csv', rows, cols)
    write_csv(f'{tmp}/evidence.csv', evidence or [{'full_name': research[0]['full_name'], 'topic_key': 't', 'source_url': 'https://x/0', 'snippet': 's', 'snippet_index': '1'}],
              ['full_name', 'topic_key', 'source_url', 'snippet', 'snippet_index'])
    return tmp


CHECKS = []
def check(f): CHECKS.append(f); return f
LEG_BRANCH = {'STAGE5_TEST_BRANCH': 'stage5-tp-zz'}   # leg.py's branch check reads this instead of git (a test runs in any checkout)


def fake_gh(bin_):
    """A `gh` that lists no open pull requests, so a leg test never asks GitHub."""
    open(f'{bin_}/gh', 'w').write('#!/bin/sh\necho "[]"\n'); os.chmod(f'{bin_}/gh', 0o755)


@check
def legiscan_merge_grows_columns_for_any_row(t):
    """A row needing more source_url_ columns than the header has must not break the rows after it (it once KeyErrored)."""
    B = batch(t, [('Ann A', 'a'), ('Bob B', 'b')], [
        {'full_name': 'Ann A', 'topic_key': 't', 'evidence_type': 'record', 'urls': ['https://off/1', 'https://off/2']},
        {'full_name': 'Bob B', 'topic_key': 't', 'evidence_type': 'record', 'urls': ['https://off/3']}])
    os.makedirs(f'{B}/legiscan')
    needs = {'Ann A': [{'url': f'https://legiscan.com/XX/rollcall/HB1/id/{i}', 'official': 'https://off/9', 'act': 'yea'} for i in (1, 2)],
             'Bob B': [{'url': 'https://legiscan.com/XX/rollcall/HB1/id/1', 'official': 'https://off/3', 'act': 'nay'}]}
    json.dump(needs, open(f'{B}/legiscan/needs.json', 'w'))
    lines = [{'full_name': n, 'topic_key': 't', 'source_url': v['url'], 'snippet': f'roll call: {n.split()[1]} voted {"Yea" if v["act"] == "yea" else "Nay"}.', 'snippet_index': '1'} for n, vs in needs.items() for v in vs]
    write_csv(f'{B}/legiscan/legiscan-evidence.csv', lines)
    run('legiscan_merge.py', B, '--host', 'off')
    rows = {r['full_name']: r for r in read_csv(f'{B}/research.csv')}
    assert len(urls(rows['Ann A'])) == 4, urls(rows['Ann A'])
    assert urls(rows['Bob B']) == ['https://legiscan.com/XX/rollcall/HB1/id/1'], urls(rows['Bob B'])


@check
def legiscan_merge_lists_every_act_that_got_no_line(t):
    """A vote with no LegiScan line keeps its official page, and is listed in legiscan/no-line.json with its act."""
    B = batch(t, [('Ann A', 'a')], [{'full_name': 'Ann A', 'topic_key': 't', 'evidence_type': 'record', 'urls': ['https://off/1', 'https://off/2']}])
    os.makedirs(f'{B}/legiscan')
    rc = lambda i: f'https://legiscan.com/XX/rollcall/HB1/id/{i}'
    json.dump({'Ann A': [{'url': rc(1), 'official': 'https://off/1', 'act': 'yea', 'instrument': 'XX-HB-1-2025'},
                         {'url': rc(2), 'official': 'https://off/2', 'act': 'nay', 'instrument': 'XX-HB-1-2025'}]}, open(f'{B}/legiscan/needs.json', 'w'))
    write_csv(f'{B}/legiscan/legiscan-evidence.csv', [{'full_name': 'Ann A', 'topic_key': 't', 'source_url': rc(1), 'snippet': 'roll call: A voted Yea.', 'snippet_index': '1'}])
    out = run('legiscan_merge.py', B, '--host', 'off').stdout
    assert json.load(open(f'{B}/legiscan/no-line.json')) == [['Ann A', rc(2), 'nay', 'XX-HB-1-2025']], open(f'{B}/legiscan/no-line.json').read()
    assert 'no LegiScan line 1' in out, out
    assert urls(read_csv(f'{B}/research.csv')[0]) == ['https://off/2', rc(1)], read_csv(f'{B}/research.csv')


@check
def bill_text_reads_whole_operative_text_and_gate_option(t):
    """A quote that sits in section text outside every (quote) block is placed, from the gate file named by --gate."""
    B = batch(f'{t}/b', [('Ann A', 'a')], [{'full_name': 'Ann A', 'topic_key': 'tp', 'evidence_type': 'record', 'urls': ['https://off/1']}])
    os.makedirs(f'{t}/store/findings'); os.makedirs(f'{t}/store/instruments')
    json.dump({'findings': [{'instrument_id': 'XX-HB-1-2025'}]}, open(f'{t}/store/findings/a.json', 'w'))
    sec = ('Section 1. A person may not sell a widget without a permit issued by the department under this chapter. '
           'The department shall issue the permit within thirty days after it receives a complete application and the fee.')
    json.dump({'operative_text': f'(a) (section) {{+{sec}+}}\n\n(quote) Unrelated words of the act that hold nothing.',
               'urls': ['https://leg/hb1.pdf']}, open(f'{t}/store/instruments/XX-HB-1-2025.json', 'w'))
    open(f'{B}/gate-r7.txt', 'w').write('  high  quote-not-in-snippet  Ann A / tp: quote not in any snippet: "may not sell a widget without a permit"\n')
    run('bill_text_auto.py', B, f'{t}/store/findings', '--topic', 'tp', '--gate', f'{B}/gate-r7.txt')
    log = json.load(open(f'{B}/bill-text.json'))
    assert [p['source'] for p in log['Ann A']['placed']] == ['operative_text_full'], log
    assert 'https://leg/hb1.pdf' in urls(read_csv(f'{B}/research.csv')[0])


@check
def apply_overrides_skip_changed(t):
    """--skip-changed skips and reports a trim whose words an earlier trim changed; the default still stops on it."""
    B = batch(t, [('Ann A', 'a')], [{'full_name': 'Ann A', 'topic_key': 't', 'evidence_type': 'record', 'reasoning': 'Voted for HB 1 "to ban widgets".'}])
    json.dump({'trims': [{'name': 'Ann A', 'removed': '"to ban widgets"', 'now': 'to ban widgets'},
                         {'name': 'Ann A', 'removed': '"to ban widgets"', 'now': 'X'}]}, open(f'{B}/overrides.json', 'w'))
    p = run('apply_overrides.py', B, ok=False)
    assert p.returncode != 0, 'the default mode must stop on a trim whose words are gone'
    run('apply_overrides.py', B, '--skip-changed')
    assert read_csv(f'{B}/research.csv')[0]['reasoning'] == 'Voted for HB 1 to ban widgets.'
    log = json.load(open(f'{B}/overrides-applied.json'))
    assert len(log['applied']) == 1 and len(log['skipped']) == 1, log


@check
def state_legiscan_pairs_only_one_roll_call(t):
    """Date + tally pick one roll call; a same-day tie is broken on the motion; a committee vote and a vote with no
    single match go to unmapped.json, never a guess. A floor vote on a conference committee's recommendation is a floor
    vote (wa-01: "House Final Passage as recommended by the Conference Committee")."""
    B = batch(f'{t}/b', [('Ann Able', 'a')], [{'full_name': 'Ann Able', 'topic_key': 'tp', 'evidence_type': 'record', 'urls': ['https://off.gov/hb1', 'https://off.gov/hb2', 'https://off.gov/hb3', 'https://off.gov/hb4']}], ncols=4)
    os.makedirs(f'{t}/f')
    v = lambda u, ins, d, tal, mo: {'kind': 'record', 'url': u, 'act': 'yea', 'instrument_id': ins, 'chamber': 'H', 'date': d, 'note': f'tally {tal}', 'motion': mo}
    json.dump({'findings': [v('https://off.gov/hb1', 'XX-HB-1-2025', '2025-03-01', '60-40', 'Third reading'),
                            v('https://off.gov/hb2', 'XX-HB-2-2025', '2025-03-02', '70-30', 'Second reading'),
                            v('https://off.gov/hb3', 'XX-HB-3-2025', '2025-03-03', '50-50', 'Committee vote'),
                            v('https://off.gov/hb1', 'XX-HB-1-2025', '2025-03-09', '51-49', 'Final passage'),
                            v('https://off.gov/hb4', 'XX-HB-4-2025', '2025-03-10', '69-28', 'House Final Passage as recommended by the Conference Committee (#22)')]}, open(f'{t}/f/a.json', 'w'))
    run('state_legiscan.py', 'plan', B, f'{t}/f', '--state', 'XX', '--host', 'off.gov')
    pages = {p['url'] for p in json.load(open(f'{B}/legiscan/vote-pages.json'))}
    assert len(pages) == 5, pages
    h = lambda rc, d, desc, bill: {'roll_call_id': rc, 'date': d, 'desc': desc, 'bill_url': f'https://legiscan.com/XX/bill/{bill}/2025'}
    json.dump([{'url': 'XX-HB-1-2025|H|2025-03-01|60-40', 'hits': [h(11, '2025-03-01', 'Third reading passed', 'HB1')]},
               {'url': 'XX-HB-2-2025|H|2025-03-02|70-30', 'hits': [h(21, '2025-03-02', 'Amendment 3 adopted', 'HB2'), h(22, '2025-03-02', 'Second reading passed', 'HB2')]},
               {'url': 'XX-HB-3-2025|H|2025-03-03|50-50', 'hits': [h(41, '2025-03-03', 'Committee vote', 'HB3')]},  # one match, still a committee vote
               {'url': 'XX-HB-1-2025|H|2025-03-09|51-49', 'hits': [h(31, '2025-03-09', 'Motion to table', 'HB1'), h(32, '2025-03-09', 'Motion to reconsider', 'HB1')]},
               {'url': 'XX-HB-4-2025|H|2025-03-10|69-28', 'hits': [h(51, '2025-03-10', 'House Final Passage as recommended by the Conference Committee (#22)', 'HB4')]}],
              open(f'{B}/legiscan/rollcall-hits.json', 'w'))
    run('state_legiscan.py', 'pairs', B, f'{t}/f', '--state', 'XX', '--host', 'off.gov', '--topic', 'tp')
    got = sorted(r['source_url'] for r in read_csv(f'{B}/legiscan/pairs.csv'))
    assert got == ['https://legiscan.com/XX/rollcall/HB1/id/11', 'https://legiscan.com/XX/rollcall/HB2/id/22', 'https://legiscan.com/XX/rollcall/HB4/id/51'], got
    un = json.load(open(f'{B}/legiscan/unmapped.json'))
    assert sorted(u[2] for u in un) == ['XX-HB-1-2025', 'XX-HB-3-2025'], un


@check
def state_legiscan_places_a_conference_report_and_names_bills_as_the_datasets_do(t):
    """A vote on a conference report is a floor vote however the motion words it; a real committee vote is still left
    out, and says so. With the datasets on disk, a sponsorship's LegiScan page takes LegiScan's own bill number and
    the session's first year (South Carolina: S 109 of 2024 is /S0109/2023); without them, the flags decide."""
    B = batch(f'{t}/b', [('Ann Able', 'a')], [{'full_name': 'Ann Able', 'topic_key': 'tp', 'evidence_type': 'record',
              'urls': ['https://off.gov/h1', 'https://off.gov/h2', 'https://off.gov/s109', 'https://off.gov/s7', 'https://off.gov/h1c', 'https://off.gov/h3']}], ncols=6)
    os.makedirs(f'{t}/f')
    v = lambda u, ins, d, tal, mo: {'kind': 'record', 'url': u, 'act': 'yea', 'instrument_id': ins, 'chamber': 'S', 'date': d, 'note': f'tally {tal}', 'motion': mo}
    json.dump({'findings': [v('https://off.gov/h1', 'XX-H-1-2024', '2024-03-06', '28-18', 'Adopt Committee of Conference report'),
                            v('https://off.gov/h2', 'XX-H-2-2024', '2024-03-07', '9-3', 'Judiciary Committee: favorable'),
                            v('https://off.gov/h1c', 'XX-H-1-2024', '2024-03-08', '20-5', 'Senate Conference Committee - Final Passage'),  # Utah's wording
                            # California: a bill a committee wrote names its author after the bill (2015 SB 843, Senate floor)
                            v('https://off.gov/h3', 'XX-H-3-2024', '2024-03-09', '30-6', 'Senate 3rd Reading SB843 Committee On B. & F.R. (Leno)'),
                            {'kind': 'record', 'url': 'https://off.gov/s109', 'act': 'cosponsor', 'instrument_id': 'XX-S-109-2024'},
                            {'kind': 'record', 'url': 'https://off.gov/s7', 'act': 'sponsor', 'instrument_id': 'XX-S-7-2024'}]}, open(f'{t}/f/a.json', 'w'))
    ds = f'{t}/ds'
    def session(folder, y0, y1, special, bills):
        d = f'{ds}/XX-{folder}/XX/s{folder}/bill'; os.makedirs(d)
        for n in bills: json.dump({'bill': {'bill_number': n, 'session': {'year_start': y0, 'year_end': y1, 'special': special}}}, open(f'{d}/{n}.json', 'w'))
    session(1, 2021, 2022, 0, ['S0109', 'H0001']); session(2, 2023, 2024, 0, ['S0109', 'H0001', 'S0007', 'H0003']); session(3, 2024, 2024, 1, ['S0109'])
    session(4, 2024, 2024, 0, ['S0007'])  # S 7 sits in two regular sessions that cover 2024: the datasets do not decide, the flags do
    env = {'LEGISCAN_DATASETS': ds}
    run('state_legiscan.py', 'plan', B, f'{t}/f', '--state', 'XX', '--host', 'off.gov', env=env)
    pages = json.load(open(f'{B}/legiscan/vote-pages.json'))
    assert sorted((p['bill'], p['year']) for p in pages) == [('H0001', 2024), ('H0001', 2024), ('H0003', 2024), ('H2', 2024)], pages  # H 1 as the datasets print it
    json.dump([{'url': 'XX-H-1-2024|S|2024-03-06|28-18', 'hits': [{'roll_call_id': 5, 'date': '2024-03-06', 'desc': 'Senate: To Adopt The Conference Report', 'bill_url': 'https://legiscan.com/XX/bill/H0001/2023'}]},
               {'url': 'XX-H-1-2024|S|2024-03-08|20-5', 'hits': [{'roll_call_id': 6, 'date': '2024-03-08', 'desc': 'Senate Conference Committee - Final Passage', 'bill_url': 'https://legiscan.com/XX/bill/H0001/2023'}]},
               {'url': 'XX-H-3-2024|S|2024-03-09|30-6', 'hits': [{'roll_call_id': 7, 'date': '2024-03-09', 'desc': 'Senate Senate 3rd Reading SB843 Committee On B. & F.R. (Leno)', 'bill_url': 'https://legiscan.com/XX/bill/H0003/2023'}]}],
              open(f'{B}/legiscan/rollcall-hits.json', 'w'))
    run('state_legiscan.py', 'pairs', B, f'{t}/f', '--state', 'XX', '--host', 'off.gov', '--topic', 'tp', env=env)
    got = sorted(r['source_url'] for r in read_csv(f'{B}/legiscan/pairs.csv'))
    assert got == ['https://legiscan.com/XX/bill/S0109/2023', 'https://legiscan.com/XX/bill/S7/2024', 'https://legiscan.com/XX/rollcall/H0001/id/5', 'https://legiscan.com/XX/rollcall/H0001/id/6', 'https://legiscan.com/XX/rollcall/H0003/id/7'], got
    un = json.load(open(f'{B}/legiscan/unmapped.json'))
    assert [(u[2], 'a committee vote' in u[3]) for u in un] == [('XX-H-2-2024', True)], un
    run('state_legiscan.py', 'pairs', B, f'{t}/f', '--state', 'XX', '--host', 'off.gov', '--topic', 'tp', '--bill-pad', '4', '--session-start', 'odd')  # no datasets
    got = sorted(r['source_url'] for r in read_csv(f'{B}/legiscan/pairs.csv') if '/bill/' in r['source_url'])
    assert got == ['https://legiscan.com/XX/bill/S0007/2023', 'https://legiscan.com/XX/bill/S0109/2023'], got


@check
def oregon_sponsorship_is_cited_on_the_introduced_text_and_initials_decide(t):
    """Oregon (runner, 2026-11-21): a sponsorship on a converted bill is cited on its introduced text, not the OLIS
    Overview. "LEVY B" names Bobby Levy and never Emerson Levy; a sponsor the introduced text does not print is
    cited on the earliest engrossed or enrolled text that does; printed on none, they get no line (and are held)."""
    people = [('Bobby Levy', 'a'), ('Emerson Levy', 'b'), ('Virgle Osborne', 'c')]
    ov = 'https://olis.oregonlegislature.gov/liz/2023R1/Measures/Overview/HB2936'
    tx = 'https://olis.oregonlegislature.gov/liz/2023R1/Downloads/MeasureDocument/HB2936/Introduced'
    en, am = tx.replace('Introduced', 'Enrolled'), tx.replace('Introduced', 'House%20Amendments%20to%20Introduced')  # an amendment is never read
    B = batch(f'{t}/b', people, [{'full_name': n, 'topic_key': 'tp', 'evidence_type': 'record', 'urls': [ov]} for n, _ in people])
    os.makedirs(f'{t}/f')
    for n, p in people:
        json.dump({'findings': [{'kind': 'record', 'url': ov, 'act': 'cosponsor', 'instrument_id': 'OR-HB-2936-2023'}]}, open(f'{t}/f/{p}.json', 'w'))
    d = f'{t}/ds/OR-1/OR/2023_Regular_Session/bill'; os.makedirs(d); open(f'{t}/ds/OR-1/.openstates.json', 'w').write('{}')
    json.dump({'bill': {'bill_number': 'HB2936', 'state_link': ov, 'session': {'year_start': 2023, 'year_end': 2023, 'special': 0},
                        'texts': [{'type': 'Introduced', 'state_link': tx}, {'type': 'Engrossed', 'state_link': am}, {'type': 'Enrolled', 'state_link': en}]}}, open(f'{d}/HB2936.json', 'w'))
    os.makedirs(f'{B}/pages')
    open(f'{B}/pages/{hashlib.sha1(en.encode()).hexdigest()}.txt', 'w').write(
        'Enrolled House Bill 2936 Sponsored by Representative MORGAN; Representatives CATE, LEVY B, OSBORNE (Presession filed.) CHAPTER ......')
    open(f'{B}/pages/{hashlib.sha1(tx.encode()).hexdigest()}.txt', 'w').write(
        '82nd OREGON LEGISLATIVE ASSEMBLY--2023 Regular Session House Bill 2936 Sponsored by Representative MORGAN; '
        'Representatives CATE, LEVY B, SMITH DB, WRIGHT, Senators FINDLEY, HANSELL (Presession filed.) SUMMARY The following summary is not prepared')
    env = {'LEGISCAN_DATASETS': f'{t}/ds'}
    run('state_legiscan.py', 'plan', B, f'{t}/f', '--state', 'OR', '--host', 'olis.oregonlegislature.gov', env=env)
    json.dump([], open(f'{B}/legiscan/rollcall-hits.json', 'w'))  # no votes here: the vote fetch writes no hits
    run('state_legiscan.py', 'pairs', B, f'{t}/f', '--state', 'OR', '--host', 'olis.oregonlegislature.gov', '--topic', 'tp', env=env)
    lines = read_csv(f'{B}/legiscan/sponsor-text-lines.csv')
    got = sorted((r['full_name'], r['source_url']) for r in lines)
    assert got == [('Bobby Levy', tx), ('Virgle Osborne', en)], got  # Osborne is printed first on the enrolled text
    assert [r['snippet'] for r in lines if r['full_name'] == 'Bobby Levy'][0].startswith('House Bill 2936 Sponsored by Representative MORGAN;'), lines
    no = json.load(open(f'{B}/legiscan/sponsor-text-no-line.json'))
    assert sorted(x[0] for x in no) == ['Emerson Levy'], no
    assert json.load(open(f'{B}/legiscan/sponsor-own-page.json')) == [], 'no Oregon sponsorship is left on the Overview page'


@check
def maine_record_vote_is_cited_on_the_record(t):
    """Maine before the 128th (me-02-held, 2026-12-01): no dataset holds a 2015 roll call, so legiscan-rollcalls.ts reads
    the day's Legislative Record (me-record-votes.ts) and marks the hit `record: true` with the Record's address as
    state_link. plan gives each vote page its date (the lookup picks the day's file by it); pairs cites the Record, never
    a legiscan.com page, and a record hit with no address goes to unmapped.json."""
    B = batch(f'{t}/b', [('Ann Able', 'a')], [{'full_name': 'Ann Able', 'topic_key': 'tp', 'evidence_type': 'record', 'urls': ['https://off.gov/ld652', 'https://off.gov/ld9']}], ncols=2)
    os.makedirs(f'{t}/f')
    v = lambda u, ins, d, tal: {'kind': 'record', 'url': u, 'act': 'yea', 'instrument_id': ins, 'chamber': 'H', 'date': d, 'note': f'tally {tal}', 'motion': 'Concur'}
    json.dump({'findings': [v('https://off.gov/ld652', 'XX-HB-652-2015', '2015-06-04', '87-60'), v('https://off.gov/ld9', 'XX-HB-9-2015', '2015-06-05', '80-60')]}, open(f'{t}/f/a.json', 'w'))
    run('state_legiscan.py', 'plan', B, f'{t}/f', '--state', 'XX', '--host', 'off.gov')
    pages = json.load(open(f'{B}/legiscan/vote-pages.json'))
    assert sorted(p.get('date') for p in pages) == ['2015-06-04', '2015-06-05'], pages
    rec = 'https://lldc.mainelegislature.org/Open/LegRec/127/House/LegRec_2015-06-04_HD_pH0622-0638.pdf#RC152-LD652'
    h = lambda rc, d, link: {'roll_call_id': rc, 'date': d, 'desc': 'Concur with the Senate: Passed to be Engrossed as Amended', 'bill_url': '', 'record': True, 'special': 0, 'state_link': link}
    json.dump([{'url': 'XX-HB-652-2015|H|2015-06-04|87-60', 'hits': [h(152, '2015-06-04', rec)]},
               {'url': 'XX-HB-9-2015|H|2015-06-05|80-60', 'hits': [h(7, '2015-06-05', '')]}], open(f'{B}/legiscan/rollcall-hits.json', 'w'))
    run('state_legiscan.py', 'pairs', B, f'{t}/f', '--state', 'XX', '--host', 'off.gov', '--topic', 'tp')
    got = [r['source_url'] for r in read_csv(f'{B}/legiscan/pairs.csv')]
    assert got == [rec], got
    un = json.load(open(f'{B}/legiscan/unmapped.json'))
    assert [u[2] for u in un] == ['XX-HB-9-2015'] and 'Legislative Record' in un[0][3], un


@check
def maine_sponsorship_is_cited_on_the_bill_as_printed(t):
    """Maine (runner, 2026-12-01, me-01): the bill page (display_ps.asp) names no sponsor, so a sponsorship on a
    converted bill is cited on the bill as printed (getPDF.asp item=1), never a later item the dump also types
    "Introduced". The line runs from "Legislative Document No." through the sponsor list; a person whose family name
    the list does not print as a whole word gets no line (Ann Fecteau: "FECTEAUX" is not "FECTEAU")."""
    people = [('Tavis Hasenfus', 'a'), ('David Boyer', 'b'), ('Craig V. Hickman', 'c'), ('Ann Fecteau', 'd')]
    page = 'https://legislature.maine.gov/legis/bills/display_ps.asp?LD=1103&snum=131'
    tx = 'https://www.mainelegislature.org/legis/bills/getPDF.asp?paper=HP0698&item=1&snum=131'
    t2 = tx.replace('item=1', 'item=2')
    B = batch(f'{t}/b', people, [{'full_name': n, 'topic_key': 'tp', 'evidence_type': 'record', 'urls': [page]} for n, _ in people])
    os.makedirs(f'{t}/f')
    for n, p in people:
        json.dump({'findings': [{'kind': 'record', 'url': page, 'act': 'sponsor', 'instrument_id': 'ME-LD-1103-2023'}]}, open(f'{t}/f/{p}.json', 'w'))
    d = f'{t}/ds/ME-1/ME/131st/bill'; os.makedirs(d); open(f'{t}/ds/ME-1/.openstates.json', 'w').write('{}')
    json.dump({'bill': {'bill_number': 'LD1103', 'state_link': page, 'session': {'year_start': 2023, 'year_end': 2024, 'special': 0},
                        'texts': [{'type': 'Introduced', 'state_link': t2}, {'type': 'Introduced', 'state_link': tx}]}}, open(f'{d}/LD1103.json', 'w'))
    os.makedirs(f'{B}/pages')
    open(f'{B}/pages/{hashlib.sha1(t2.encode()).hexdigest()}.txt', 'w').write('COMMITTEE AMENDMENT to H.P. 698, L.D. 1103 HASENFUS FECTEAU')
    open(f'{B}/pages/{hashlib.sha1(tx.encode()).hexdigest()}.txt', 'w').write(
        '131st MAINE LEGISLATURE FIRST REGULAR SESSION-2023 Legislative Document No. 1103 H.P. 698 House of Representatives, '
        'March 9, 2023 An Act to Allow Persons Who Lawfully Use or Possess Cannabis to Own or Possess Firearms or Ammunition '
        'Reference to the Committee on Criminal Justice and Public Safety suggested and ordered printed. ROBERT B. HUNT Clerk '
        'Presented by Representative BOYER of Poland. Cosponsored by Representatives: EATON of Deer Isle, FECTEAUX of Biddeford, '
        'HASENFUS of Readfield, Senator: HICKMAN of Kennebec. Printed on recycled paper 1 Be it enacted by the People')
    env = {'LEGISCAN_DATASETS': f'{t}/ds'}
    run('state_legiscan.py', 'plan', B, f'{t}/f', '--state', 'ME', '--host', 'legislature.maine.gov', env=env)
    json.dump([], open(f'{B}/legiscan/rollcall-hits.json', 'w'))
    run('state_legiscan.py', 'pairs', B, f'{t}/f', '--state', 'ME', '--host', 'legislature.maine.gov', '--topic', 'tp', env=env)
    lines = read_csv(f'{B}/legiscan/sponsor-text-lines.csv')
    got = sorted((r['full_name'], r['source_url']) for r in lines)
    assert sorted(set(got)) == [('Craig V. Hickman', tx), ('David Boyer', tx), ('Tavis Hasenfus', tx)], got
    sn = [r['snippet'] for r in lines if r['full_name'] == 'Tavis Hasenfus']
    assert len(sn) == 2, sn  # the heading line (for the gate) and one that starts near the name (for the verifier)
    assert sn[0].startswith('Legislative Document No. 1103 H.P. 698') and sn[0].endswith('Senator: HICKMAN of Kennebec.'), sn
    assert sn[1].startswith('Isle, FECTEAUX of Biddeford, HASENFUS of Readfield'), sn  # 4 words before the name
    page = open(f'{B}/pages/{hashlib.sha1(tx.encode()).hexdigest()}.txt').read()
    assert all(x in page for r in lines for x in [r['snippet']]), 'every line is the text own words'
    no = json.load(open(f'{B}/legiscan/sponsor-text-no-line.json'))
    assert [x[0] for x in no] == ['Ann Fecteau'], no
    assert json.load(open(f'{B}/legiscan/sponsor-own-page.json')) == [], 'no Maine sponsorship is left on display_ps.asp'


@check
def legiscan_is_read_from_the_datasets_on_disk_by_default(t):
    """The recipe and the write script set LEGISCAN_DATASETS themselves when the state has datasets on disk; the live
    API only on LEGISCAN_LIVE=1 / "legiscan_live". Step 7 says which was read and the newest roll call on disk, stops
    on an act with no LegiScan line, and a vote later than the datasets says so. The desk's commands are printed whole."""
    S = f'{t}/stage5'; ds = f'{S}/legiscan/ds'; d = f'{ds}/XX-1/XX/s1'
    os.makedirs(f'{d}/bill'); os.makedirs(f'{d}/vote'); os.makedirs(f'{S}/codes')
    json.dump({'bill': {'bill_number': 'H0001', 'session': {'year_start': 2023, 'year_end': 2024, 'special': 0}}}, open(f'{d}/bill/H0001.json', 'w'))
    for i, day in ((1, '2024-03-06'), (2, '2024-05-01')): json.dump({'roll_call': {'roll_call_id': i, 'date': day}}, open(f'{d}/vote/{i}.json', 'w'))
    sys.path.insert(0, TOOLS)
    import importlib; of = importlib.import_module('_onfile'); importlib.reload(of); rr = importlib.import_module('run_recipe'); importlib.reload(rr)
    sys.path.remove(TOOLS)
    want = {'LEGISCAN_DATASETS': ds, 'LEGISCAN_DATASET_STATES': 'XX'}
    assert of.onfile_env(S, 'xx', env={}) == want
    assert of.onfile_env(S, 'xx', env={'LEGISCAN_LIVE': '1'}) == {}, 'the runner allowed the live API'
    assert of.onfile_env(S, 'xx', env={'LEGISCAN_DATASETS': '/else'}) == {}, 'the caller already chose'
    assert of.onfile_env(S, 'yy', env={}) == {}, 'no datasets for that state'
    assert of.newest_roll_call(ds, 'xx') == ('2024-05-01', 1)
    # a session just opened, with bills and no roll call yet, gives way to the newest session that holds one (fl-01)
    n = f'{ds}/XX-2/XX/s2'; os.makedirs(f'{n}/bill'); os.makedirs(f'{n}/vote')
    json.dump({'bill': {'bill_number': 'H0002', 'session': {'year_start': 2025, 'year_end': 2025, 'special': 0}}}, open(f'{n}/bill/H0002.json', 'w'))
    assert of.newest_roll_call(ds, 'xx') == ('2024-05-01', 2)
    # the recipe: step 7's check
    B = f'{t}/b'; os.makedirs(f'{B}/legiscan')
    rec = {'stage5': S, 'topic': 'tp', 'unit': 'state:xx', 'level': 'state', 'state': 'XX', 'roster': f'{t}/r.tsv', 'codes': f'{S}/codes', 'saved_root': t, 'votes': 'legiscan-plan'}
    put = lambda f, x: json.dump(x, open(f'{B}/{f}', 'w'))
    put('recipe.json', rec); put('legiscan/crosscheck.json', []); put('legiscan/unmapped.json', []); put('legiscan/no-line.json', [])
    out = run('run_recipe.py', B, '--check-only', '7').stdout
    assert 'datasets on disk, 0 API calls' in out and '2 session(s), newest roll call 2024-05-01' in out, out
    assert 'LIVE API' in run('run_recipe.py', B, '--check-only', '7', env={'LEGISCAN_LIVE': '1'}).stdout
    put('recipe.json', {**rec, 'legiscan_live': True}); assert 'LIVE API' in run('run_recipe.py', B, '--check-only', '7').stdout
    put('recipe.json', rec); put('legiscan/no-line.json', [['Ann Able', 'https://legiscan.com/XX/bill/H1/2024', 'sponsor', 'XX-H-1-2024']])
    p = run('run_recipe.py', B, '--check-only', '7', ok=False)
    assert p.returncode == 10 and 'NO LegiScan line' in p.stdout, (p.returncode, p.stdout)
    old = {k: os.environ.pop(k, None) for k in want}
    try:
        os.environ.update(want); cmds = rr.desk_commands(rec, B)
    finally:
        for k, v in old.items(): os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
    assert all(f'LEGISCAN_DATASETS={ds} LEGISCAN_DATASET_STATES=XX ' in c for c in cmds[:2]), cmds
    assert 'write-batch.sh' in cmds[0] and cmds[0].endswith(' apply') and '--apply --editor-id <editor id>' in cmds[1], cmds
    assert '--env-file=.env' in cmds[2] and f'{B}/pids-write.txt --batch-id b' in cmds[2] and 'approve-batch.ts <editor id> b' in cmds[3], cmds
    # a vote later than the datasets says so; an earlier one that finds no roll call does not
    batch(B, [('Ann Able', 'a')], [{'full_name': 'Ann Able', 'topic_key': 'tp', 'evidence_type': 'record', 'urls': ['https://off.gov/1', 'https://off.gov/2']}])
    os.makedirs(f'{t}/f')
    v = lambda u, day: {'kind': 'record', 'url': u, 'act': 'yea', 'instrument_id': 'XX-H-1-2024', 'chamber': 'H', 'date': day, 'note': 'tally 60-40', 'motion': 'Passage'}
    json.dump({'findings': [v('https://off.gov/1', '2024-06-01'), v('https://off.gov/2', '2024-04-01')]}, open(f'{t}/f/a.json', 'w'))
    put('legiscan/rollcall-hits.json', [])
    run('state_legiscan.py', 'pairs', B, f'{t}/f', '--state', 'XX', '--host', 'off.gov', '--topic', 'tp', env=want)
    un = {u[1]: u[3] for u in json.load(open(f'{B}/legiscan/unmapped.json'))}
    assert 'NEWER' in un['https://off.gov/1'] and '2024-05-01' in un['https://off.gov/1'] and 'NEWER' not in un['https://off.gov/2'], un
    # the write script
    if not shutil.which('zsh'): print('     (write-batch.sh part skipped: no zsh)'); return
    os.makedirs(f'{t}/bin'); open(f'{B}/pids.txt', 'w').write('a\n')
    open(f'{t}/bin/npx', 'w').write(f'#!/bin/sh\necho "$LEGISCAN_DATASETS|$LEGISCAN_DATASET_STATES" > {t}/env.txt\n'); os.chmod(f'{t}/bin/npx', 0o755)
    base = {k: x for k, x in os.environ.items() if not k.startswith('LEGISCAN_')}; base['PATH'] = f'{t}/bin:' + base['PATH']
    wb = lambda unit, **e: subprocess.run(['zsh', os.path.join(TOOLS, 'write-batch.sh'), S, B, 'tp', unit, '0'], capture_output=True, text=True, env={**base, **e})
    assert wb('state:xx').returncode == 0 and open(f'{t}/env.txt').read().strip() == f'{os.path.realpath(ds)}|XX', open(f'{t}/env.txt').read()
    wb('state:xx', LEGISCAN_LIVE='1'); assert open(f'{t}/env.txt').read().strip() == '|', 'the live API on the runner\'s yes'
    wb('state:yy'); assert open(f'{t}/env.txt').read().strip() == '|', 'no datasets for that state'


@check
def drop_held_keeps_first_full_copy(t):
    """Held and moved people leave both files; the -with-held copy is the FIRST full set and is never overwritten."""
    B = batch(t, [('Ann A', 'a'), ('Bob B', 'b'), ('Cy C', 'c')], [{'full_name': n, 'topic_key': 't', 'evidence_type': 'record'} for n in ('Ann A', 'Bob B', 'Cy C')],
              [{'full_name': n, 'topic_key': 't', 'source_url': 'https://x', 'snippet': 's', 'snippet_index': '1'} for n in ('Ann A', 'Bob B', 'Cy C')])
    open(f'{B}/held.txt', 'w').write('b\n'); open(f'{B}/moved.txt', 'w').write('c\n')
    run('drop_held.py', B)
    assert [r['full_name'] for r in read_csv(f'{B}/research.csv')] == ['Ann A']
    assert [r['full_name'] for r in read_csv(f'{B}/evidence.csv')] == ['Ann A']
    run('drop_held.py', B)
    assert len(read_csv(f'{B}/research-with-held.csv')) == 3


@check
def uncite_packs_left_and_drops_snippets(t):
    B = batch(t, [('Ann A', 'a')], [{'full_name': 'Ann A', 'topic_key': 't', 'evidence_type': 'record', 'urls': ['https://x/1', 'https://x/2']}],
              [{'full_name': 'Ann A', 'topic_key': 't', 'source_url': u, 'snippet': 's', 'snippet_index': '1'} for u in ('https://x/1', 'https://x/2')])
    json.dump([{'name': 'Ann A', 'url': 'https://x/1', 'why': 'test'}], open(f'{B}/uncite.json', 'w'))
    run('uncite.py', B)
    r = read_csv(f'{B}/research.csv')[0]
    assert r[f'{RU}1'] == 'https://x/2' and r[f'{RU}2'] == '', r
    assert [e['source_url'] for e in read_csv(f'{B}/evidence.csv')] == ['https://x/2']


@check
def quote_snippets_cuts_from_cached_page_and_skips_gone(t):
    import hashlib
    B = batch(t, [('Ann A', 'a')], [{'full_name': 'Ann A', 'topic_key': 'tp', 'evidence_type': 'record', 'urls': ['https://x/1']}])
    os.makedirs(f'{B}/pages')
    open(f'{B}/pages/{hashlib.sha1(b"https://x/1").hexdigest()}.txt', 'w').write('Before words here. Ann A said “we will act now” at the hearing.')
    open(f'{B}/gate.txt', 'w').write('  high  quote-not-in-snippet  Ann A / tp: quote not in any snippet: "we will act now"\n'
                                     '  high  quote-not-in-snippet  Gone G / tp: quote not in any snippet: "words"\n')
    run('quote_snippets.py', B, f'{B}/gate.txt', '--topic', 'tp')
    ev = read_csv(f'{B}/evidence.csv')
    assert ev[-1]['source_url'] == 'https://x/1' and 'we will act now' in ev[-1]['snippet'] and ev[-1]['topic_key'] == 'tp', ev[-1]
    assert json.load(open(f'{B}/quote-snippets.json'))['not_in_research'] == [['Gone G', 'words']]


@check
def respell_ids_bill_numbers(t):
    B = batch(t, [('Ann A', 'a')], [{'full_name': 'Ann A', 'topic_key': 't', 'evidence_type': 'record',
                                     'reasoning': 'Voted for XX-HB-12-2025, XX-HB-5-SP1-2020 and XX-SB-3-AMDT-H1-2024; not YY-HB-1-2025.'}])
    run('respell_ids.py', B, '--state', 'XX')
    got = {t['removed']: t['now'] for t in json.load(open(f'{B}/overrides.json'))['trims']}
    assert got == {'XX-HB-12-2025': 'HB 12 (2025)', 'XX-HB-5-SP1-2020': 'HB 5 (2020 Special Session I)', 'XX-SB-3-AMDT-H1-2024': 'SB 3 (2024)'}, got



@check
def respell_ids_federal_as_congress_prints(t):
    # 2026-12-02: "HR 1674" and "HJRES 44" are read by neither the stance gate nor the ingest check (federal-06-finish).
    B = batch(t, [('Ann A', 'a')], [{'full_name': 'Ann A', 'topic_key': 't', 'evidence_type': 'record',
                                     'reasoning': 'Voted for US-HR-1674-2025, US-S-65-2025, US-HJRES-44-2023 and US-SJRES-20-2023;'
                                                  ' sponsored US-HRES-5-2023, US-SRES-682-2024, US-HCONRES-14-2023 and US-SCONRES-3-2023.'}])
    run('respell_ids.py', B, '--state', 'US')
    got = {t['removed']: t['now'] for t in json.load(open(f'{B}/overrides.json'))['trims']}
    # 2026-12-11: simple and concurrent resolutions too (ruling record-kind.federal-resolutions).
    assert got == {'US-HR-1674-2025': 'H.R. 1674 (2025)', 'US-S-65-2025': 'S. 65 (2025)', 'US-HJRES-44-2023': 'H.J.Res. 44 (2023)',
                   'US-SJRES-20-2023': 'S.J.Res. 20 (2023)', 'US-HRES-5-2023': 'H.Res. 5 (2023)', 'US-SRES-682-2024': 'S.Res. 682 (2024)',
                   'US-HCONRES-14-2023': 'H.Con.Res. 14 (2023)', 'US-SCONRES-3-2023': 'S.Con.Res. 3 (2023)'}, got

@check
def setup_batch_sets_aside_the_rest_of_the_unit(t):
    S = f'{t}/stage5'; os.makedirs(f'{S}/codes')
    for p in ('a', 'b', 'c', 'f'): open(f'{S}/codes/{p}.json', 'w').write('{}')
    open(f'{S}/roster.tsv', 'w').write('politician_id\tlevel\tstate\n' + ''.join(f'{p}\t{l}\tXX\n'.replace('XX', st) for p, l, st in
                                       (('a', 'state', 'XX'), ('b', 'state', 'XX'), ('c', 'state', 'YY'), ('d', 'state', 'XX'), ('f', 'federal', 'XX'))))
    run('setup_batch.py', S, f'{t}/b1', '--level', 'state', '--state', 'XX', 'a')
    assert open(f'{t}/b1/pids.txt').read() == 'a\n' and open(f'{t}/b1/moved.txt').read() == 'b\n'
    p = run('setup_batch.py', S, f'{t}/b2', '--level', 'state', '--state', 'XX', 'd', ok=False)
    assert p.returncode != 0 and not os.path.exists(f'{t}/b2'), 'an uncoded id must stop the run before anything is written'


@check
def cite_named_adds_own_record_only(t):
    B = batch(f'{t}/b', [('Ann A', 'a')], [{'full_name': 'Ann A', 'topic_key': 'tp', 'evidence_type': 'record', 'urls': ['https://x/1', 'https://x/2']}])
    os.makedirs(f'{t}/f')
    json.dump({'findings': [{'kind': 'record', 'instrument_id': 'XX-HB-7-2025', 'url': 'https://off/hb7'},
                            {'kind': 'statement', 'instrument_id': 'XX-HB-8-2025', 'url': 'https://news/hb8'}]}, open(f'{t}/f/a.json', 'w'))
    open(f'{B}/gate.txt', 'w').write('  high  instrument-not-cited  Ann A / tp: names a bill not cited, canonical "hb7"\n'
                                     '  high  instrument-not-cited  Ann A / tp: names a bill not cited, canonical "hb8"\n')
    run('cite_named.py', B, f'{B}/gate.txt', f'{t}/f', '--state', 'XX')
    assert urls(read_csv(f'{B}/research.csv')[0]) == ['https://x/1', 'https://x/2', 'https://off/hb7']
    assert json.load(open(f'{B}/cite-named-none.json')) == [['Ann A', 'hb8']]


@check
def unquote_never_touches_own_words(t):
    B = batch(t, [('Ann A', 'a'), ('Bob B', 'b')], [
        {'full_name': 'Ann A', 'topic_key': 'tp', 'evidence_type': 'record', 'reasoning': 'Backed HB 1 "to license dealers" and said "I will fight".'},
        {'full_name': 'Bob B', 'topic_key': 'tp', 'evidence_type': 'statement', 'reasoning': 'Said "a fair rule".'}])
    open(f'{B}/gate.txt', 'w').write('\n'.join(f'  high  quote-not-in-snippet  {n} / tp: not in any snippet: "{q}"' for n, q in
                                               (('Ann A', 'to license dealers'), ('Ann A', 'I will fight'), ('Bob B', 'a fair rule'))) + '\n')
    run('unquote.py', B, f'{B}/gate.txt')
    assert [(x['name'], x['now']) for x in json.load(open(f'{B}/overrides.json'))['trims']] == [('Ann A', 'to license dealers')]


@check
def quote_fix_splits_an_edited_quote(t):
    B = batch(f'{t}/b', [('Ann A', 'a')], [{'full_name': 'Ann A', 'topic_key': 'tp', 'evidence_type': 'record',
                                            'reasoning': 'Sponsored HB 1 "requires a permit ... issued by the department".'}])
    os.makedirs(f'{t}/store/findings'); os.makedirs(f'{t}/store/instruments')
    json.dump({'findings': [{'instrument_id': 'XX-HB-1-2025'}]}, open(f'{t}/store/findings/a.json', 'w'))
    json.dump({'operative_text': 'The act requires a permit for each sale, which is issued by the department.'}, open(f'{t}/store/instruments/XX-HB-1-2025.json', 'w'))
    open(f'{B}/gate.txt', 'w').write('  high  quote-not-in-snippet  Ann A / tp: not in any snippet: "requires a permit ... issued by the department"\n')
    run('quote_fix.py', B, f'{B}/gate.txt', f'{t}/store/findings', '--saved-root', t)
    assert [x['now'] for x in json.load(open(f'{B}/overrides.json'))['trims']] == ['"requires a permit" … "issued by the department"']


@check
def archive_fallback_when_live_page_is_refused(t):
    """build_evidence.py reads archive.org when the live page fails the verifier's own test (_archive.live_failed).
    wi-01 cut from a 403 page and held a person whose pages the verifier read from the archive (2026-11-10)."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('_archive', os.path.join(TOOLS, '_archive.py'))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    real = 'Statement on school safety. ' * 40
    assert m.live_failed(b'403', real), 'a 403 must fall back, even with a long body'
    assert m.live_failed(b'000', ''), 'a timeout must fall back'
    assert m.live_failed(b'200', 'Just a moment... checking your browser'), 'a short challenge page must fall back'
    assert m.live_failed(b'200', 'too short'), 'a body under 500 characters must fall back'
    assert not m.live_failed(b'200', real), 'a real 200 page must be kept'
    assert not m.live_failed(b'200', real + ' access denied ' + real), 'a marker in a long page is not a challenge'


@check
def evidence_bill_anchor_reads_a_zero_padded_number(t):
    """Maryland md-01 (2026-11-18): a sponsorship cited on the bill's own page (mgaleg .../Details/hb0083) got only the
    sponsor-list window; the page heads itself "Legislation - HB0083", which the anchor missed, and the gate held 89
    rows as instrument-not-cited. The anchor allows zero padding, and still does not take HB 10083 for HB 83."""
    src = open(os.path.join(TOOLS, 'build_evidence.py')).read()
    m = re.search(r"re\.finditer\(r'(\\b\(\[HS\][^']*)' \+ num \+ r'\\b'", src)
    assert m, 'anchor pattern not found in build_evidence.py'
    pat = lambda num: re.compile(m.group(1) + num + r'\b', re.I)
    assert pat('83').search('Legislation - HB0083 Legislative Services'), 'zero-padded HB0083 must anchor HB 83'
    assert pat('83').search('House Bill 83 of 2026') and pat('1502').search('HOUSE BILL NO. 1502'), 'plain forms must still anchor'
    assert not pat('83').search('Legislation - HB10083') and not pat('83').search('HB 830'), 'another bill must not anchor'


@check
def reader_dry_batch_verdict_fails_on_each_merge_and_gate_fault(t):
    """Colorado 2026-11-19: the reader session's dry batch stopped after the lines, so the merge and the gate first met
    the state's formats in a 117-person run (six replays). `pilot_batch.py --verdict` reads the merge's and the gate's
    output on the dry batch: every fault alone fails it, and an unrun or empty batch gives no verdict.
    Nevada, Oregon and Hawaii 2026-11-21: a sponsorship left on the legislature's own page was counted, never read, and
    each state met a page that prints no sponsor at step 9 of a live run. A sample of those pages must have been read
    (sponsor-page-check.ts): no check file is no verdict, a stale one is no verdict, and a fault in it fails."""
    B = f'{t}/batch'; L = f'{B}/legiscan'; os.makedirs(L)
    V = 'https://leg.example.gov/votes/1#HB1'
    verdict = lambda: run('openstates/pilot_batch.py', '--pilot', t, '--verdict', ok=False)
    p = verdict(); assert p.returncode == 2 and 'NO VERDICT' in p.stdout, 'nothing has run yet'
    def put(**over):
        d = {'unmapped': [], 'cross': [{'name': 'A', 'agree': True}], 'noline': [], 'gate': [{'check_id': 'source-without-snippet', 'what': 'no evidence.csv snippet for https://leg.example.gov/bills/hb1'},
                                                                                             {'check_id': 'reasoning-empty', 'what': 'placeholder'}],
             'reasoning': 'PILOT PLACEHOLDER: not a code. Voted on: HB 1.', **over}
        write_csv(f'{L}/pairs.csv', [{'full_name': 'A', 'last_name': 'A', 'topic_key': 'tp', 'source_url': V}])
        write_csv(f'{B}/research.csv', [{'full_name': 'A', 'topic_key': 'tp', 'value': '3', 'reasoning': d['reasoning']}])
        for f, k in (('unmapped.json', 'unmapped'), ('crosscheck.json', 'cross'), ('no-line.json', 'noline')): json.dump(d[k], open(f'{L}/{f}', 'w'))
        json.dump(d['gate'], open(f'{B}/gate-findings.json', 'w'))
    put(); p = verdict(); assert p.returncode == 0 and 'no sponsorship is left on an official page' in p.stdout and 'FAULT' not in p.stdout, p.stdout
    own = [['A', 'https://leg.example.gov/bills/hb1', 'XX-HB-1-2025', 'sponsor'], ['B', 'https://leg.example.gov/bills/hb2', 'XX-HB-2-2025', 'cosponsor']]
    json.dump(own, open(f'{L}/sponsor-own-page.json', 'w'))
    p = verdict(); assert p.returncode == 2 and 'none was read' in p.stdout, 'pages nobody read are not a pass: ' + p.stdout
    chk = lambda **k: json.dump({'on_file': 2, 'sampled': 2, 'ok': 2, 'faults': [], **k}, open(f'{L}/sponsor-page-check.json', 'w'))
    chk(); p = verdict(); assert p.returncode == 0 and '2 page(s) read, 2 prove' in p.stdout, p.stdout
    chk(on_file=1); assert verdict().returncode == 2, 'a check made for another list is stale'
    chk(sampled=0, ok=0); assert verdict().returncode == 2, 'a check that read no page is not a pass'
    chk(ok=1, faults=[{'name': 'A', 'url': own[0][1], 'instrument': 'XX-HB-1-2025', 'why': 'no-name', 'detail': 'the page does not print "A"'}])
    p = verdict(); assert p.returncode == 1 and p.stdout.count('FAULT') == 1 and 'do not print the sponsor' in p.stdout, p.stdout
    os.remove(f'{L}/sponsor-own-page.json'); os.remove(f'{L}/sponsor-page-check.json')
    faults = {'unmapped': [['A', V]], 'cross': [{'name': 'A', 'agree': False, 'legiscan_vote': '?'}], 'noline': [['A', V, 'yea', 'XX-HB-1-2025']],
              'gate': [{'check_id': 'instrument-not-cited', 'what': 'reasoning names an instrument (canonical "hb1")'}]}
    for k, v in faults.items():
        put(**{k: v}); p = verdict(); assert p.returncode == 1 and p.stdout.count('FAULT') == 1, (k, p.stdout)
    put(gate=[{'check_id': 'source-without-snippet', 'what': f'no evidence.csv snippet for {V}'}]); p = verdict()
    assert p.returncode == 1 and 'FAULT 1 vote page(s) cited with no line' in p.stdout, p.stdout
    put(cross=[]); assert verdict().returncode == 2, 'nothing cross-checked is not a pass'
    put(reasoning='PILOT PLACEHOLDER: not a code.'); p = verdict(); assert p.returncode == 2 and 'names no bill' in p.stdout, 'the old hand copies named no bill: the gate had nothing to look for'


@check
def desk_start_picks_the_state_and_the_step_and_close_gathers_the_report(t):
    """2026-11-19: the desk is a desktop session that re-reads about 135,000 tokens on every step, and about twenty of
    its steps were the start-up and the close-out (Kansas: 63 steps, 0.97M units). `desk.py` does each in one command.
    Its choices are the hand-off's: the queue's order, never a 🛑 row, a state waiting for approval before anything,
    never a held lease, a reader session when no reader is proved. `close` refuses before leg B has ended."""
    os.makedirs(t); sys.path.insert(0, TOOLS)
    import importlib; dk = importlib.import_module('desk'); importlib.reload(dk)
    sys.path.remove(TOOLS)
    track = '**x**\n| state | status | run |\n|---|---|---|\n| KS | done | 1 of 1 |\n| CO | not started |  |\n| ND | part |  |\n| ME | not started |  |\n| TX | no roster |  |\n'
    st = dk.tracker_status(track); assert st == {'KS': 'done', 'CO': 'not started', 'ND': 'part', 'ME': 'not started', 'TX': 'no roster'}, st
    assert dk.tracker_status('progress: NO VERDICT') == {}, 'no table is no status, never "all not started"'
    q = '| Order | State | xx | Site | Gaps |\n|---|---|---|---|---|\n| 1 | Kansas | ks | a | b |\n| 🛑 | Maine | me | blocked | |\n| 2 | North Dakota | nd | a | b |\n| 3 | Colorado | co | a | b |\n'
    rows = dk.queue_rows(q); assert [r[2] for r in rows] == ['ks', 'me', 'nd', 'co'] and rows[1][3] and not rows[2][3], rows
    assert dk.pick_state(rows, st)[0][2] == 'nd', 'the first open row in the queue\'s order: not the done one, not the 🛑 one'
    row, why = dk.pick_state(rows, {**st, 'KS': 'to approve'}); assert row[2] == 'ks' and 'approve only' in why, (row, why)
    row, why = dk.pick_state(rows, {'KS': 'done', 'ME': 'not started'}); assert row is None and 'Maine' in why, why
    f = {'lease': '', 'legiscan': False, 'openstates': True, 'profile': True, 'proved': True, 'reader': True}
    assert dk.decide_step(f)[0] == 'desk'
    for k in ('profile', 'proved', 'reader'): assert dk.decide_step({**f, k: False})[0] == 'reader', k
    assert dk.decide_step({**f, 'lease': 'state:nd someone'})[0] == 'stop' and dk.decide_step({**f, 'proved': False, 'lease': 'x'})[0] == 'stop', 'a held lease stops before anything'
    assert dk.decide_step({**f, 'legiscan': True, 'openstates': False, 'profile': False, 'proved': False, 'reader': False})[0] == 'desk', 'LegiScan data needs no reader'
    S = f'{t}/s5'; D = f'{S}/xx/desk'; B = f'{S}/write/xx-01'; os.makedirs(D); os.makedirs(B); os.makedirs(f'{S}/xx/run')
    open(f'{B}/PREVIEW.md', 'w').write('# preview\nseated 9\n\nWRITTEN (desk)\n- read-back: seated 9. Matches the preview.\n')
    open(f'{D}/QUESTION-A-1.md', 'w').write('# stop 1\nfive bills\n'); open(f'{D}/ANSWER-A-1.md', 'w').write('Yes to all five\n'); open(f'{D}/QUESTION-B-1.md', 'w').write('# rungs\n')
    open(f'{D}/LOG-B.md', 'w').write('- B1 done\n- B3 NOT ON CARD: the pre-fill had to run again\n- B7 affected: 1 holds a finding, 0 to code again\n- step 7 cross-check 343, 0 unmapped\n')
    open(f'{S}/xx/run/step-1.log', 'w').write('  $ npx tsx scripts/stage5/record-script.ts adopt\nstanding check passed: 10 of 10 agree.\n')
    open(f'{B}/desk-check.json', 'w').write('{"roll_calls_compared": 3, "differences": 0}')
    open(f'{S}/xx/MEASURES.md', 'w').write('| People | 9 |\n| Runner stops | __ |\n| Main session 1 | 0.5M |\n')
    out = '\n'.join(dk.digest(S, 'xx', 'xx-01'))
    for want in ('Matches the preview', "'Yes to all five'", 'NO ANSWER FILE', 'NOT ON CARD: the pre-fill', '0 to code again', '10 of 10', '"differences": 0', '| People | 9 |', '| Runner stops | __ |', '0 unmapped'):
        assert want in out, (want, out)
    assert 'record-script.ts adopt' not in out and 'Main session 1' not in out and 'seated 9\n\n' not in out, 'commands, per-session rows and the part before WRITTEN are left out'
    assert 'Step 9 repair\n\n- nothing on file' in out, 'a part with no file says so'
    os.remove(f'{B}/PREVIEW.md'); assert 'was the batch written?' in '\n'.join(dk.digest(S, 'xx', 'xx-01'))
    json.dump({'topic_key': 'tp', 'stage5': S, 'label': 'l', 'research': t}, open(f'{t}/p.json', 'w'))
    p = run('desk.py', 'close', '--profile', f'{t}/p.json', '--state', 'xx', ok=False); assert p.returncode == 2 and 'leg B has not ended' in p.stdout, p.stdout
    assert not os.path.exists(f'{D}/DESK-REPORT.md')


@check
def desk_runs_in_a_terminal_with_the_size_guard(t):
    """Ruling 2026-12-03: the desk runs only in a terminal, started from the lines `desk.py slim` prints, with the size
    guard (warn at 150,000, end the turn at 200,000) wired by --settings on that line alone. --safe-mode switches every
    hook off, so a line that keeps it has no guard. `desk.py start` in the desktop app stops and points at `slim`."""
    os.makedirs(t); json.dump({'topic_key': 'tp', 'stage5': f'{t}/s5', 'label': 'l', 'research': f'{t}/r/'}, open(f'{t}/p.json', 'w'))
    for f in ('q.md', 'n.md'): open(f'{t}/{f}', 'w').write('x')
    out = run('desk.py', 'slim', '--profile', f'{t}/p.json', '--queue', f'{t}/q.md', '--next', f'{t}/n.md', '--name', 'desk-x').stdout
    line = next(l for l in out.splitlines() if ' claude ' in l); a = shlex.split(line.split('&& ', 1)[1])
    assert '--safe-mode' not in a and a[a.index('--setting-sources') + 1] == '', a
    hooks = json.loads(a[a.index('--settings') + 1])['hooks']['PostToolUse'][0]['hooks'][0]['command']
    assert hooks.endswith('/desk-x/backend/scripts/research-cost/context_cap_hook.py'), hooks
    assert os.path.exists(os.path.join(HERE, '..', 'research-cost', 'context_cap_hook.py')), 'the hook the line names is in this checkout'
    p = run('desk.py', 'start', '--profile', f'{t}/p.json', ok=False, env={'CLAUDE_CODE_ENTRYPOINT': 'claude-desktop'})
    assert p.returncode == 2 and 'runs in a terminal' in p.stdout and 'desk.py slim' in p.stdout, p.stdout + p.stderr


@check
def desk_start_finds_a_reader_proved_under_another_topic(t):
    """Voting-rights Maine, 2026-12-03: a reader is per state, not per topic. Maine's was proved under gun-policy, so
    `desk.py start` sent voting-rights to a reader session for want of a voting-rights READER-PROVED.md. The proof
    of any topic counts; the topic's own is read first."""
    os.makedirs(t); sys.path.insert(0, TOOLS)
    import importlib; dk = importlib.import_module('desk'); importlib.reload(dk)
    sys.path.remove(TOOLS)
    A, B = f'{t}/s3-prep-a/stage5', f'{t}/s3-prep-b/stage5'
    for d in (f'{A}/me', f'{B}/me', f'{B}/xx'): os.makedirs(d)
    assert dk.reader_proof(B, 'me') == '', 'no proof anywhere is no proof'
    open(f'{A}/me/READER-PROVED.md', 'w').write('proved\n')
    assert dk.reader_proof(B, 'me') == f'{A}/me/READER-PROVED.md', 'another topic\'s proof counts'
    assert dk.reader_proof(B, 'mn') == '', 'another state\'s proof never counts'
    open(f'{B}/me/READER-PROVED.md', 'w').write('proved\n')
    assert dk.reader_proof(B, 'me') == f'{B}/me/READER-PROVED.md', 'the topic\'s own proof first'
    src = open(os.path.join(TOOLS, 'desk.py')).read(); body = src[src.index('def start():'):src.index('def own_transcript')]
    assert "'proved': bool(proof)" in body and 'reader_proof(S, xx)' in body, 'start() decides with reader_proof'


@check
def stage5_init_links_the_queue_where_next_md_reads_it(t):
    """Voting-rights, 2026-12-03: stage5_init.py wrote the queue to the topic's stage5/STATE-QUEUE.md, while NEXT.md
    reads process-efficiency-2026-11/STATE-QUEUE-<topic>.md and stops when it is missing. The set-up links the one to
    the other, so there is one queue at both paths. It never replaces a file already there."""
    os.makedirs(t); sys.path.insert(0, TOOLS)
    import importlib; si = importlib.import_module('stage5_init'); importlib.reload(si)
    sys.path.remove(TOOLS)
    S, H = f'{t}/s3-prep-tp/stage5', f'{t}/process-efficiency-2026-11'; os.makedirs(S); os.makedirs(H)
    link = f'{H}/STATE-QUEUE-tp.md'
    assert 'no STATE-QUEUE.md' in si.link_queue(S, 'tp', H, dry=False) and not os.path.lexists(link), 'no queue, no link'
    open(f'{S}/STATE-QUEUE.md', 'w').write('| q |\n')
    assert 'would link' in si.link_queue(S, 'tp', H, dry=True) and not os.path.lexists(link), '--print writes nothing'
    assert 'linked' in si.link_queue(S, 'tp', H, dry=False)
    assert os.path.islink(link) and os.readlink(link) == f'{S}/STATE-QUEUE.md' and open(link).read() == '| q |\n'
    assert si.link_queue(S, 'tp', H, dry=False) == '', 'a second run says nothing'
    os.remove(link); open(link, 'w').write('hand-made\n')
    assert si.link_queue(S, 'tp', H, dry=False) == '' and open(link).read() == 'hand-made\n', 'never over a file already there'


LINT_ACTS = 'rung 1 and rung 2 ban a thing; rung 3 limits it; rung 4 and rung 5 loosen or repeal a limit'
LINT_KINDS = 'a study, a report or a grant'


def lint_fixture(root, **over):
    """A topic whose set-up is clean for `stage5_init.py lint`; `over` changes one input. Returns (profile path, env)."""
    R = f'{root}/s3-prep-tp'; S = f'{R}/stage5'; os.makedirs(S); os.makedirs(f'{R}/stage4')
    ladder = '   Question: "Q?"\n' + '\n'.join(f'   {n}. rung text {n}' for n in range(1, 6))
    json.dump({'topic_key': 'tp', 'ladder_text': ladder, 'coder_summaries': over.get('summaries', True)}, open(f'{S}/coder-config.json', 'w'))
    prof = {'topic_key': 'tp', 'research': R, 'stage5': S, 'sides': None,
            'search': {'subjects': ['a subject'], 'words': over.get('words', ['w1', 'w2', 'w3', 'w4', 'w5']), 'subject_examples': ['a tag']},
            'triage': {'rung_acts': over.get('acts', LINT_ACTS), 'no_rung_kinds': LINT_KINDS}}
    if 'set_up_ok' in over: prof['set_up_ok'] = over['set_up_ok']
    json.dump(prof, open(f'{S}/topic-profile.json', 'w'))
    rows = over.get('queue', [('1', 'Alpha', 'aa'), ('2', 'Beta', 'bb')])
    if rows is not None:
        open(f'{S}/STATE-QUEUE.md', 'w').write('| Order | State | xx | Reader | People |\n|---|---|---|---|---|\n' + ''.join(f'| {o} | {n} | {x} | r | 30 sitting |\n' for o, n, x in rows))
    yes = over.get('yes1', '- 2026-10-30 — **YES #1 COMPLETE (Chris Andrews):** the package, with the Stage 5 triage sentences.')
    open(f'{R}/stage4/README.md', 'w').write(f'# Stage 4\n\n## Stage 5 triage\n\n- rung_acts: {over.get("pkg_acts", LINT_ACTS)}\n- no_rung_kinds: {LINT_KINDS}\n\n## Log\n\n{yes}\n')
    return f'{S}/topic-profile.json', {'EV_RESEARCH_ROOT': root}


@check
def stage5_init_lint_writes_set_up_ok_only_when_clean(t):
    """Spec 2026-12-12 §4 row 13: the set-up stop is a lint. `stage5_init.py lint --profile P` writes "set_up_ok" (citing
    the Stage 4 yes #1 that approved the triage sentences) only when every rung number is in rung_acts, search.words has
    4 to 8 entries, nothing is DRAFT, summaries are on, the queue holds states only (federal runs first, before it), and
    both triage sentences are in the Stage 4 package with a dated yes #1. Each tamper changes one input and must fail on
    that condition alone, writing nothing."""
    os.makedirs(t)
    P, env = lint_fixture(f'{t}/clean')
    p = run('stage5_init.py', 'lint', '--profile', P, env=env, ok=False)
    assert p.returncode == 0, (p.returncode, p.stdout, p.stderr[-400:])
    want = 'auto: lint, triage approved with Stage 4 yes #1 2026-10-30'
    assert json.load(open(P))['set_up_ok'] == want and want in p.stdout, (json.load(open(P)), p.stdout)
    before = open(P).read(); p = run('stage5_init.py', 'lint', '--profile', P, env=env, ok=False)
    assert p.returncode == 0 and open(P).read() == before, 'a second run changes nothing'
    tampers = [
        ('acts', {'acts': LINT_ACTS.replace('rung 3', 'the middle'), 'pkg_acts': LINT_ACTS.replace('rung 3', 'the middle')}, lambda: 'rung 3' not in json.load(open(P))['triage']['rung_acts'], 'rung 3'),
        ('draft', {'acts': 'DRAFT: ' + LINT_ACTS, 'pkg_acts': 'DRAFT: ' + LINT_ACTS}, lambda: 'DRAFT' in json.load(open(P))['triage']['rung_acts'], 'DRAFT'),
        ('three-words', {'words': ['w1', 'w2', 'w3']}, lambda: len(json.load(open(P))['search']['words']) == 3, 'search.words'),
        ('nine-words', {'words': [f'w{i}' for i in range(9)]}, lambda: len(json.load(open(P))['search']['words']) == 9, 'search.words'),
        ('summaries-off', {'summaries': False}, lambda: json.load(open(f'{os.path.dirname(P)}/coder-config.json'))['coder_summaries'] is False, 'summaries'),
        ('federal-in-queue', {'queue': [('1', 'Alpha', 'aa'), ('2', 'Congress', 'us')]}, lambda: '| us |' in open(f'{os.path.dirname(P)}/STATE-QUEUE.md').read(), 'federal'),
        ('no-queue', {'queue': None}, lambda: not os.path.exists(f'{os.path.dirname(P)}/STATE-QUEUE.md'), 'queue'),
        ('no-yes1', {'yes1': '- 2026-10-30 — Step 2: package written offline.'}, lambda: 'YES #1' not in open(f'{os.path.dirname(os.path.dirname(P))}/stage4/README.md').read().upper(), 'yes #1'),
        ('acts-not-in-package', {'pkg_acts': 'something else'}, lambda: LINT_ACTS not in open(f'{os.path.dirname(os.path.dirname(P))}/stage4/README.md').read(), 'package'),
    ]
    for name, over, present, word in tampers:
        P, env = lint_fixture(f'{t}/{name}', **over)
        assert present(), f'{name}: the tamper is not in place'
        p = run('stage5_init.py', 'lint', '--profile', P, env=env, ok=False)
        probs = [l for l in p.stdout.splitlines() if l.startswith('- ')]
        assert p.returncode == 1 and 'set_up_ok' not in json.load(open(P)), (name, p.returncode, p.stdout, p.stderr[-300:])
        assert len(probs) == 1 and word.lower() in probs[0].lower(), (name, 'fails on that condition alone', probs)
    P, env = lint_fixture(f'{t}/by-hand', set_up_ok='Chris Andrews, 2026-12-03: "Yes, both"', words=['w1'])
    before = open(P).read(); p = run('stage5_init.py', 'lint', '--profile', P, env=env, ok=False)
    assert open(P).read() == before and p.returncode == 0 and 'already' in p.stdout, 'a set_up_ok a person wrote is never replaced'
    # A Source-path topic: --triage-ruling <id> cites an ACTIVE store ruling scoped to the topic that holds both sentences.
    rr, rl = f'{t}/rrepo', f'{t}/rlocal'; os.makedirs(rr); os.makedirs(f'{rl}/proposals')
    renv = {'STAGE5_RULINGS_REPO': rr, 'STAGE5_RULINGS_LOCAL': rl}
    rule = lambda status, topics='\n    - tp': (f'---\nid: tp.s5-triage\nkind: process\nstatus: {status}\nscope:\n  topics:{topics}\n---\n'
                                              f'- rung_acts: {LINT_ACTS}\n- no_rung_kinds: {LINT_KINDS}\n')
    for name, text, where, ok in (('ruling-active', rule('active'), rl, True), ('ruling-proposed', rule('proposed'), f'{rl}/proposals', False),
                                  ('ruling-other-topic', rule('active', '\n    - zz'), rl, False)):
        P, env = lint_fixture(f'{t}/{name}', yes1='- 2026-10-30 — Step 2: package written offline.')
        open(f'{where}/tp.s5-triage.md', 'w').write(text); assert ('status: active' in text) == (name != 'ruling-proposed'), 'tamper in place'
        p = run('stage5_init.py', 'lint', '--profile', P, '--triage-ruling', 'tp.s5-triage', env={**env, **renv}, ok=False)
        for d in (rl, f'{rl}/proposals'):
            if os.path.exists(f'{d}/tp.s5-triage.md'): os.remove(f'{d}/tp.s5-triage.md')
        if ok: assert p.returncode == 0 and json.load(open(P))['set_up_ok'] == 'auto: lint, triage approved by ruling tp.s5-triage', (name, p.stdout)
        else:
            probs = [l for l in p.stdout.splitlines() if l.startswith('- ')]
            assert p.returncode == 1 and 'set_up_ok' not in json.load(open(P)) and len(probs) == 1 and 'tp.s5-triage' in probs[0], (name, p.stdout)
    P, _ = lint_fixture(f'{t}/no-config'); os.remove(f'{os.path.dirname(P)}/coder-config.json')
    p = run('stage5_init.py', 'lint', '--profile', P, env=env, ok=False)
    assert p.returncode == 2 and 'set_up_ok' not in json.load(open(P)), 'no coder-config.json is no verdict'


@check
def desk_start_refuses_a_topic_whose_lists_are_not_on_master(t):
    """Voting-rights Minnesota, 2026-12-03: the bill-scan keyword list sat on an unmerged branch, so leg A stopped to
    patch scan_bills.py. `desk.py start` checks origin/master for each of the topic's lists before it takes a lease."""
    os.makedirs(t); sys.path.insert(0, TOOLS)
    import importlib; dk = importlib.import_module('desk'); importlib.reload(dk)
    sys.path.remove(TOOLS)
    scan = open(os.path.join(HERE, 'scan_bills.py')).read()
    assert dk.missing_lists('gun-policy', lambda p: (0, scan)) == [], 'a topic with its list'
    gap = dk.missing_lists('no-such-topic', lambda p: (0, scan)); assert len(gap) == 1 and 'TOPICS["no-such-topic"]' in gap[0], gap
    assert dk.missing_lists('gun-policy', lambda p: (128, '')), 'a file git cannot show is a gap, never a pass'
    assert dk.missing_lists('gun-policy', lambda p: (0, scan.replace('TOPICS["gun-policy"]', 'TOPICS["gun-polic"]'))), 'one letter off is a gap'
    for path, key, _ in dk.LISTS: assert os.path.exists(os.path.join(HERE, '..', '..', '..', path)), f'{path} is not in this checkout'
    # where the check sits: after the step is decided, before the lease
    src = open(os.path.join(TOOLS, 'desk.py')).read(); body = src[src.index('def start():'):src.index('def own_transcript')]
    assert body.index('missing_lists(') < body.index('-- claim state:'), 'the check runs before the lease is taken'


def desk_write_fixture(t, prof=None):
    """desk.write() with every command stubbed: `ran` lists the commands, `rc_of[key]` sets a command's exit code,
    `after[key]` runs after the stub handles a command (to change a file or the switch between the check and the write),
    `said` holds what the last go() printed. `auto_yes.py check <set>` writes a log that verify_log accepts, hashing
    PREVIEW.md (batch-write) or readback-1.txt and approve-skip.txt (batch-approve)."""
    os.makedirs(t); sys.path.insert(0, TOOLS)
    import importlib; dk = importlib.import_module('desk'); importlib.reload(dk); a = importlib.import_module('auto_yes'); importlib.reload(a)
    sys.path.remove(TOOLS)
    S = f'{t}/stage5'; ED, AE = '11111111-2222-3333-4444-555555555555', '99999999-8888-7777-6666-555555555555'
    json.dump(prof if prof is not None else {'topic_key': 'tp', 'stage5': S, 'label': 'l', 'research': t, 'editor_id': ED, 'auto_editor_id': AE}, open(f'{t}/p.json', 'w'))
    env = ay_rulings(f'{t}/rulings'); off = ay_switch_off(f'{t}/rulings', None)['STAGE5_SWITCH_FILE']
    # empty rulings roots: desk.py write --auto asks blocked.py, which must not read the machine's real store
    env.update({'STAGE5_RULINGS_REPO': f'{t}/rroot', 'STAGE5_RULINGS_LOCAL': f'{t}/lroot'}); os.makedirs(f'{t}/rroot'); os.makedirs(f'{t}/lroot/proposals')
    ran, rc_of, after, said, mismatch = [], {}, {}, [''], []
    def fresh(batch='xx-01'):
        B = f'{S}/write/{batch}'; shutil.rmtree(B, ignore_errors=True); os.makedirs(B); ran.clear(); rc_of.clear(); after.clear(); mismatch.clear()
        open(f'{B}/PREVIEW.md', 'w').write('# preview\n\nseated 2\n\n## On yes, the desk runs (from backend/)\n```\nzsh scripts/stage5/write-batch.sh …\n```\n')
        json.dump({'stage5': S, 'topic': 'tp', 'unit': 'state:xx', 'state': 'xx'}, open(f'{B}/recipe.json', 'w')); return B
    def log(B, which):
        keep = ['PREVIEW.md'] if which == 'batch-write' else ['readback-1.txt'] + (['approve-skip.txt'] if os.path.exists(f'{B}/approve-skip.txt') else [])
        req = a.REQUIRED[which]   # a log verify_log accepts hashes every file the set must rest on
        for f in req['files']:
            if not os.path.exists(f'{B}/{f}'): open(f'{B}/{f}', 'w').write('x\n')
        keep = sorted(set(keep) | set(req['files']))
        absent = {f: 'absent' for f in ('held.txt', *req['maybe']) if not os.path.exists(f'{B}/{f}')}
        json.dump({'set': which, 'version': a.VERSION, 'ruling': a.RULING, 'conditions': [{'name': n, 'held': True, 'examined': 1, 'detail': 'ok'} for n, _ in a.CONDITIONS[which]],
                   'files': {**absent, **{f: a.sha256(f'{B}/{f}') for f in keep}},
                   'globs': {g: sorted(os.path.relpath(x, B) for x in glob.glob(f'{B}/{g}')) for g in req['globs']},
                   'rulings': {'switch': env['STAGE5_SWITCH_FILE'], 'own_words': env['STAGE5_OWN_WORDS_FILE'] if which == 'batch-approve' else None}, 'ok': True},
                  open(f'{B}/auto-yes-{which}.json', 'w'))
    def fake_sh(cmd, cwd=None, env=None):
        ran.append(cmd); B = f'{S}/write/xx-01'
        for key, f, text in (('write-batch.sh', 'stage5-write-apply.txt', 'outcomes:  3 (seated 2, doesnt-fit 1, no-stance 0)\npassages:  1\nWROTE 3 outcomes'),
                             ('verify-stance-research.ts', 'verify-apply.txt', 'REVIEW: 2\nSUMMARY: reviewed=2 pushed=0 errors=0'),
                             ('readback-1.txt', 'readback-1.txt', 'outcomes [{"outcome":"seated","count":2}]\npassages [{"count":1}]\nreview [{"status":"pending","count":2}]'),
                             ('approve-batch.ts', 'approve.txt', 'approved 2, failed 0'),
                             ('readback-2.txt', 'readback-2.txt', 'outcomes [{"outcome":"seated","count":2}]\npassages [{"count":1}]\nreview [{"status":"resolved","count":2}]')):
            if key in cmd: open(f'{B}/{f}', 'w').write(text)
        key = next((k for k in rc_of if k in cmd), None)
        m = re.search(r'auto_yes\.py check (\S+)', cmd)
        if m and not (key and rc_of[key]): log(B, m.group(1))
        out = ('2026-11-21' if cmd.startswith('date') else
               f'  FAIL  early-check-passed (examined 1): no report says Continue\nauto yes ({m.group(1)}): 1 condition(s) do NOT hold.\n- early-check-passed: no report says Continue' if m and key and rc_of[key] == 1 else
               f'auto yes ({m.group(1)}): NO VERDICT. recipe-log.json is missing.' if m and key and rc_of[key] == 2 else
               'a condition does not hold' if key else '')
        for k, f in after.items():
            if k in cmd: f()
        return (rc_of[key] if key else 3 if 'write-batch.sh' in cmd else 0), out
    dk.sh = fake_sh; dk.readback_problems = lambda B: list(mismatch)
    import io, contextlib
    def go(*args, env_=None):
        keep = {k: os.environ.get(k) for k in ('STAGE5_NO_DB_WRITE', 'STAGE5_SWITCH_FILE', 'STAGE5_OWN_WORDS_FILE', 'STAGE5_RULINGS_REPO', 'STAGE5_RULINGS_LOCAL')}
        old = sys.argv; sys.argv = ['desk.py', 'write', '--profile', f'{t}/p.json', '--state', 'xx', *args]
        os.environ.pop('STAGE5_NO_DB_WRITE', None); os.environ.update(env); os.environ.update(env_ or {}); buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf): dk.write()
            return 0
        except SystemExit as e: return e.code
        finally:
            sys.argv = old; said[0] = buf.getvalue()
            for k, v in keep.items():
                if v is None: os.environ.pop(k, None)
                else: os.environ[k] = v
    return dict(dk=dk, a=a, S=S, ED=ED, AE=AE, ran=ran, rc_of=rc_of, after=after, said=said, mismatch=mismatch, fresh=fresh, go=go, off=off,
                wrote=lambda: any('write-batch.sh' in c for c in ran), approved=lambda: any('approve-batch.ts' in c for c in ran))


@check
def desk_write_runs_the_write_stop_as_one_command_and_only_on_a_yes(t):
    """Four states, 2026-11-21: the desk spent 18 to 24 steps on the write stop, finding the commands, the editor id and
    the file names again each time. `desk.py write` is the stop as one step. It writes the database, so: no yes, no
    write; without a person's yes only under --auto's checks; no approval when the read-back does not match the write."""
    F = desk_write_fixture(t); go, fresh, ran, ED = F['go'], F['fresh'], F['ran'], F['ED']; wrote, approved = F['wrote'], F['approved']
    B = fresh()
    assert go() == 2 and not ran, 'no yes, no write'
    assert go('--yes', '  ') == 2 and go('--yes', 'ok', '--auto') == 2 and go('--yes', 'ok', '--approve') == 2 and go('--auto', '--approve-yes', 'ok') == 2 and not ran, 'one kind of yes; --approve is gone'
    assert go('--yes', 'A: write', env_={'STAGE5_NO_DB_WRITE': '1'}) == 5 and go('--auto', env_={'STAGE5_NO_DB_WRITE': '1'}) == 5 and not ran, 'a slim leg never writes'
    # the runner's own yes: write, verify, read back, compare; no approval without the second yes; no automatic check
    B = fresh(); assert go('--yes', 'A: write (Recommended)') == 0 and wrote() and not approved(), ran
    pv = open(f'{B}/PREVIEW.md').read(); assert '## WRITTEN' in pv and '"A: write (Recommended)"' in pv and 'seated 2' in pv and 'matches' in pv and 'APPROVED' not in pv, pv
    assert any(ED in c and '--apply' in c for c in ran if 'verify-stance' in c), 'a person\'s write carries the person\'s editor id'
    vc = next(c for c in ran if 'verify-stance' in c)
    assert shlex.split(vc.split(' > ')[0])[-2:] == ['--yes', 'A: write (Recommended)'] and '--auto' not in vc, ('the verifier\'s draft --apply is told the runner\'s words', vc)
    assert not any('auto_yes.py' in c or 'standing_yes.py' in c for c in ran), 'the automatic check is for --auto only, and standing_yes.py is never called'
    n = len(ran); assert go('--yes', 'again') == 2 and len(ran) == n, 'a written batch is never written twice'
    assert go('--approve-yes', 'approve') == 0 and approved() and sum('write-batch.sh' in c for c in ran) == 1, 'the second yes approves, and does not write again'
    pv = open(f'{B}/PREVIEW.md').read(); assert "APPROVED (on the runner: 'approve')" in pv and 'approved 2, failed 0' in pv and pv.count('## WRITTEN') == 1, pv
    assert go('--approve-yes', 'approve') == 2, 'approved once'
    # the read-back does not match what the write wrote: written, said so, and never approved
    B = fresh(); F['mismatch'].append('read-back outcomes differ')
    assert go('--yes', 'ok') == 4 and wrote() and not approved() and 'DOES NOT MATCH' in open(f'{B}/PREVIEW.md').read()
    assert go('--approve-yes', 'ok') == 4 and not approved(), 'no approval when the read-back does not match'
    B = fresh(); F['mismatch'].append('read-back outcomes differ')
    assert go('--auto') == 4 and F['wrote']() and not approved() and 'DOES NOT MATCH' in open(f'{B}/PREVIEW.md').read() and 'batch-held' in F['said'][0]
    B = fresh(); F['rc_of']['verify-stance-research.ts'] = 1
    assert go('--yes', 'ok') == 2 and not any('readback' in c for c in ran) and '## WRITTEN' not in open(f'{B}/PREVIEW.md').read(), 'a failed verifier stops the step'
    B = fresh(); os.remove(f'{B}/recipe.json'); assert go('--yes', 'ok') == 2 and not ran, 'no batch at the write stop, nothing run'


@check
def desk_write_auto_runs_checks_write_approve_in_order(t):
    """Stance-skills project 2: --auto replaces the standing yes. It runs auto_yes.py's batch-write check, the write,
    the batch-approve check and the approval, in that order, and PREVIEW.md names the log each step acted on."""
    F = desk_write_fixture(t); go, fresh, ran = F['go'], F['fresh'], F['ran']
    B = fresh(); open(f'{B}/approve-skip.txt', 'w').write('Bo B\n\nCy O\'Neil\n')
    assert go('--auto') == 0, F['said'][0]
    order = [k for c in ran for k in ('auto_yes.py check batch-write', 'write-batch.sh', 'verify-stance', 'readback-1', 'auto_yes.py check batch-approve', 'approve-batch.ts', 'readback-2') if k in c]
    assert order == ['auto_yes.py check batch-write', 'write-batch.sh', 'verify-stance', 'readback-1', 'auto_yes.py check batch-approve', 'approve-batch.ts', 'readback-2'], order
    pv = open(f'{B}/PREVIEW.md').read()
    for which, word in (('batch-write', 'WRITTEN'), ('batch-approve', 'APPROVED')):
        sha = hashlib.sha256(open(f'{B}/auto-yes-{which}.json', 'rb').read()).hexdigest()
        assert f'- {word} (auto: {which} {sha})' in pv, (word, pv)
    assert 'approved 2, failed 0' in pv and pv.count('## WRITTEN') == 1, pv
    ap = next(c for c in ran if 'approve-batch.ts' in c)
    vc = next(c for c in ran if 'verify-stance' in c)
    assert shlex.split(vc.split(' > ')[0])[-2:] == ['--auto', f'{B}/auto-yes-batch-write.json'] and '--yes' not in vc, ('the verifier gets the batch-write log', vc)
    assert shlex.split(ap.split(' > ')[0])[6:8] == ['--auto', f'{B}/auto-yes-batch-approve.json'], ('approve-batch gets the batch-approve log', ap)
    assert shlex.split(ap.split(' > ')[0])[-4:] == ['--skip', 'Bo B', '--skip', "Cy O'Neil"], 'the own-words seats auto_yes.py checked are left for a person'
    assert not any('standing_yes.py' in c for c in ran)
    assert go('--auto') == 2, 'written and approved once'
    # a batch a person wrote earlier: --auto runs only the approval half, on its own check
    B = fresh(); assert go('--yes', 'ok') == 0; ran.clear()
    assert go('--auto') == 0 and not F['wrote']() and F['approved']() and any('auto_yes.py check batch-approve' in c for c in ran) and not any('check batch-write' in c for c in ran), ran
    B = fresh(); assert go('--auto', '--print') == 0 and not any('write-batch' in c for c in ran)
    p = F['said'][0]; assert p.index('auto_yes.py check batch-write') < p.index('write-batch.sh') < p.index('auto_yes.py check batch-approve') < p.index('approve-batch.ts'), p


@check
def desk_write_auto_waits_while_the_topic_waits_on_a_ladder_question(t):
    """Final review 2026-12-15, spec §8: an open ladder proposal blocks the topic's writes, not only its coding. Under
    --auto the desk neither writes nor approves, files nothing (the question is already on the list) and exits 4. A
    proposal for another topic does not stop it (control)."""
    F = desk_write_fixture(t); go, fresh, ran = F['go'], F['fresh'], F['ran']; L = f'{t}/lroot/proposals'
    open(f'{L}/zz.q.md', 'w').write('---\nid: zz.q\nkind: ladder\nstatus: proposed\nscope:\n  topics:\n    - zz\n---\n- body\n')
    fresh(); assert go('--auto') == 0 and F['wrote']() and F['approved'](), ('another topic\'s question blocks nothing', ran)
    open(f'{L}/tp.q.md', 'w').write('---\nid: tp.q\nkind: ladder\nstatus: proposed  # filed by hand\nscope:\n  topics:\n    - tp\n---\n- body\n')
    assert os.path.exists(f'{L}/tp.q.md'), 'the tamper is in place'
    B = fresh(); assert go('--auto') == 4 and not F['wrote']() and not F['approved'](), ran
    assert 'topic waits on tp.q' in F['said'][0] and not os.path.exists(f'{t}/waiting.jsonl'), F['said'][0]


@check
def blocked_reads_a_commented_front_matter_and_the_research_roots_list(t):
    """Final review 2026-12-15: `status: proposed  # waiting` read as `proposed  # waiting`, so a hand-edited ladder
    proposal unblocked its topic in next_step and run_state while `npm run waiting` (js-yaml) listed it as blocking; and
    a `blocks: topic` item in the research root's list (which waiting.ts reads) blocked nothing here."""
    sys.path.insert(0, TOOLS); import importlib; bl = importlib.import_module('blocked'); importlib.reload(bl); sys.path.remove(TOOLS)
    R = f'{t}/s3-prep-tp'; os.makedirs(R); repo, local = f'{t}/rr', f'{t}/rl'; os.makedirs(repo); os.makedirs(f'{local}/proposals')
    assert bl.blocked_reason('tp', R, repo, local) == (None, ''), 'control: nothing blocks'
    open(f'{local}/proposals/q.md', 'w').write('---\nid: tp.q # hand\nkind: ladder # yes\nstatus: proposed  # waiting\nscope:\n  topics:\n    - tp # added\n---\n')
    assert bl.blocked_reason('tp', R, repo, local)[0] == 'tp.q', bl.blocked_reason('tp', R, repo, local)
    os.remove(f'{local}/proposals/q.md')
    run('waiting.py', 'add', '--research', t, '--kind', 'decision', '--topic', 'other', '--blocks', 'topic', '--short', 'd0', '--what', 'w', '--answer-with', 'x')
    assert bl.blocked_reason('tp', R, repo, local) == (None, ''), 'a root item for another topic blocks nothing'
    run('waiting.py', 'add', '--research', t, '--kind', 'decision', '--topic', 'tp', '--blocks', 'none', '--short', 'd1', '--what', 'w', '--answer-with', 'x')
    assert bl.blocked_reason('tp', R, repo, local) == (None, ''), 'a root item that blocks nothing blocks nothing'
    run('waiting.py', 'add', '--research', t, '--kind', 'decision', '--topic', 'tp', '--blocks', 'topic', '--short', 'd2', '--what', 'w', '--answer-with', 'x')
    assert bl.blocked_reason('tp', R, repo, local)[0] == 'decision.tp.all.d2', bl.blocked_reason('tp', R, repo, local)


@check
def desk_write_auto_writes_nothing_when_the_check_fails(t):
    """A batch-write check that fails (exit 1) or gives no verdict (exit 2) writes nothing, files a batch-held item with
    the failed conditions, and exits 4. The same for the batch-approve check: written, never approved."""
    F = desk_write_fixture(t); go, fresh, ran, rc_of = F['go'], F['fresh'], F['ran'], F['rc_of']
    for rc in (1, 2):
        B = fresh(); rc_of['auto_yes.py check batch-write'] = rc
        assert go('--auto') == 4 and not F['wrote']() and not F['approved'](), (rc, ran)
        s = F['said'][0]; held = [l for l in s.splitlines() if l.startswith('batch-held')]
        assert held and ('early-check-passed' in held[0] if rc == 1 else 'NO VERDICT' in held[0]) and '--auto' in s, s
        assert '## WRITTEN' not in open(f'{B}/PREVIEW.md').read()
    B = fresh(); rc_of['auto_yes.py check batch-approve'] = 1
    assert go('--auto') == 4 and F['wrote']() and not F['approved']() and '## WRITTEN' in open(f'{B}/PREVIEW.md').read(), ran
    assert any(l.startswith('batch-held') and 'early-check-passed' in l for l in F['said'][0].splitlines()), F['said'][0]


@check
def desk_write_auto_refuses_a_log_whose_files_changed(t):
    """Review Focus 1: a file the check hashed that changes between the check and the write makes the log stale, so
    the write refuses (exit 4) on verify_log. The same between the approve check and the approval."""
    F = desk_write_fixture(t); go, fresh, ran, after = F['go'], F['fresh'], F['ran'], F['after']
    B = fresh(); after['auto_yes.py check batch-write'] = lambda: open(f'{B}/PREVIEW.md', 'a').write('edited\n')
    assert go('--auto') == 4 and not F['wrote'](), ran
    assert any(l.startswith('batch-held') and 'PREVIEW.md changed since the check' in l for l in F['said'][0].splitlines()), F['said'][0]
    B = fresh(); open(f'{B}/approve-skip.txt', 'w').write('Bo B\n')
    after['auto_yes.py check batch-approve'] = lambda: open(f'{B}/approve-skip.txt', 'w').write('')
    assert go('--auto') == 4 and F['wrote']() and not F['approved'](), ran
    assert 'approve-skip.txt changed since the check' in F['said'][0], F['said'][0]


@check
def desk_write_auto_refuses_when_the_switch_is_off(t):
    """Review Focus 2: process.draft-writes-free turned off after the check stops the write; turned off after the
    approve check stops the approval."""
    F = desk_write_fixture(t); go, fresh, ran, after = F['go'], F['fresh'], F['ran'], F['after']
    B = fresh(); after['auto_yes.py check batch-write'] = lambda: os.environ.update(STAGE5_SWITCH_FILE=F['off'])
    assert go('--auto') == 4 and not F['wrote'](), ran
    assert any(l.startswith('batch-held') and 'switch is off' in l for l in F['said'][0].splitlines()), F['said'][0]
    B = fresh(); after['auto_yes.py check batch-approve'] = lambda: os.environ.update(STAGE5_SWITCH_FILE=F['off'])
    assert go('--auto') == 4 and F['wrote']() and not F['approved'](), ran


@check
def desk_write_has_no_standing_flag(t):
    """The standing yes is retired: --standing and --approve are refused before anything runs."""
    F = desk_write_fixture(t); go, fresh, ran = F['go'], F['fresh'], F['ran']
    fresh()
    for a in (('--standing',), ('--standing', '--approve'), ('--auto', '--standing'), ('--auto', '--approve')):
        assert go(*a) == 2 and not ran, (a, ran)
    assert 'standing' not in F['dk'].USAGE and '--standing' not in F['dk'].__doc__, 'the usage and the header no longer offer it'


@check
def desk_write_auto_uses_the_auto_editor_id(t):
    """Under --auto the editor is the profile's auto_editor_id (the automatic writer's own row), never a person's
    editor_id; --editor-id may override it; with neither, nothing runs."""
    F = desk_write_fixture(t); go, fresh, ran, ED, AE = F['go'], F['fresh'], F['ran'], F['ED'], F['AE']
    fresh(); assert go('--auto') == 0
    for k in ('verify-stance', 'approve-batch.ts'):
        c = next(c for c in ran if k in c); assert AE in c and ED not in c, c
    OV = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
    fresh(); assert go('--auto', '--editor-id', OV) == 0 and all(OV in c for c in ran if 'verify-stance' in c or 'approve-batch' in c)
    G = desk_write_fixture(f'{t}/no-auto', prof={'topic_key': 'tp', 'stage5': f'{t}/no-auto/stage5', 'label': 'l', 'research': f'{t}/no-auto', 'editor_id': ED})
    G['fresh'](); assert G['go']('--auto') == 2 and not G['ran'] and 'auto_editor_id' in G['said'][0], G['said'][0]
    G['fresh'](); assert G['go']('--yes', 'ok') == 0 and any(ED in c for c in G['ran'] if 'verify-stance' in c), 'a person\'s yes still uses editor_id'


def wl_lines(R): return [json.loads(l) for l in open(f'{R}/waiting.jsonl').read().splitlines() if l.strip()] if os.path.exists(f'{R}/waiting.jsonl') else []


@check
def waiting_add_is_idempotent_and_close_appends(t):
    """The list (spec 2026-12-12 §6): waiting.py add writes one JSON line per item; the same open id again is no new
    line; close appends a line with `closed` set (append-only, the last line per id wins); open_items reads it back.
    A person is an id, never a name; an unknown kind or blocks, or a missing --what, writes nothing."""
    R = f'{t}/s3-prep-tp'; os.makedirs(R)
    add = lambda *a, ok=True: run('waiting.py', 'add', '--research', R, *a, ok=ok)
    base = ['--kind', 'batch-held', '--topic', 'tp', '--unit', 'xx', '--short', 'xx-01', '--blocks', 'batch', '--what', 'early check missing',
            '--answer-with', 'python3 -I scripts/stage5/desk.py write --auto']
    p = add(*base, '--people', 'p-1,p-2', '--bills', 'XX-HB-1'); assert p.stdout.strip() == 'batch-held.tp.xx.xx-01', p.stdout
    L = wl_lines(R); assert len(L) == 1, L
    it = L[0]
    assert set(it) == {'id', 'kind', 'topic', 'unit', 'blocks', 'what', 'answer_with', 'people', 'bills', 'at', 'closed'}, sorted(it)
    assert (it['kind'], it['topic'], it['unit'], it['blocks'], it['people'], it['bills'], it['closed']) == ('batch-held', 'tp', 'xx', 'batch', ['p-1', 'p-2'], ['XX-HB-1'], None), it
    assert re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ', it['at']), it['at']
    p = add(*[v if v != 'early check missing' else 'another reason' for v in base]); assert p.stdout.strip() == 'batch-held.tp.xx.xx-01' and len(wl_lines(R)) == 1, 'the same open id is not a second line'
    f = add('--kind', 'fault', '--topic', 'tp', '--blocks', 'step', '--what', 'host refused', '--answer-with', 'x').stdout.strip()
    assert re.fullmatch(r'fault\.tp\.all\.[0-9a-f]{10}', f), f
    assert add('--kind', 'fault', '--topic', 'tp', '--blocks', 'step', '--what', 'host refused', '--answer-with', 'x').stdout.strip() == f and len(wl_lines(R)) == 2
    sys.path.insert(0, TOOLS)
    import importlib; w = importlib.import_module('waiting'); importlib.reload(w); sys.path.remove(TOOLS)
    assert sorted(i['id'] for i in w.open_items(R)) == sorted(['batch-held.tp.xx.xx-01', f])
    run('waiting.py', 'close', '--research', R, '--id', 'batch-held.tp.xx.xx-01', '--by', 'Chris Andrews', '--how', 'fixed the early check')
    L = wl_lines(R); assert len(L) == 3 and L[-1]['id'] == 'batch-held.tp.xx.xx-01' and L[-1]['closed']['by'] == 'Chris Andrews' and L[-1]['closed']['how'] == 'fixed the early check', L[-1]
    assert L[0]['closed'] is None, 'closing never rewrites a line'
    assert [i['id'] for i in w.open_items(R)] == [f]
    run('waiting.py', 'close', '--research', R, '--id', 'batch-held.tp.xx.xx-01', '--by', 'x', '--how', 'y'); assert len(wl_lines(R)) == 3, 'closed once'
    assert run('waiting.py', 'close', '--research', R, '--id', 'nope.tp.all.x', '--by', 'x', '--how', 'y', ok=False).returncode == 2 and len(wl_lines(R)) == 3
    assert add(*base).stdout.strip() == 'batch-held.tp.xx.xx-01' and len(wl_lines(R)) == 4 and wl_lines(R)[-1]['closed'] is None, 'a closed id added again opens again'
    for bad in (['--people', 'Ann Able'], ['--kind', 'nope'], ['--blocks', 'everything'], ['--what', ' '], ['--short', 'Has Space']):
        args = list(base)
        for i in range(0, len(bad), 2):
            if bad[i] in args: args[args.index(bad[i]) + 1] = bad[i + 1]
            else: args += bad[i:i + 2]
        r = add(*args, ok=False); assert r.returncode == 2 and len(wl_lines(R)) == 4, (bad, r.stdout, r.stderr)
    assert w.open_items(f'{t}/none') == [], 'no file is no items'
    open(f'{R}/waiting.jsonl', 'a').write('not json\n')
    try: w.open_items(R); raise AssertionError('a broken line must not read as no items')
    except w.BadList as e: assert 'line 5' in str(e), e
    assert add(*base, ok=False).returncode == 2


@check
def desk_write_auto_files_held_fault_and_row_held_items(t):
    """Under --auto the desk files what it leaves for Chris: a `batch-held` item when a check holds the batch (closed
    once a re-run approves it), a `fault` item when a command fails, and after the approval and its read-back, one
    `row-held` item (blocks none, the person's id) for each review row left pending, with its reason. Never a name."""
    F = desk_write_fixture(t); go, fresh, rc_of, after = F['go'], F['fresh'], F['rc_of'], F['after']
    item = lambda id_: next((i for i in reversed(wl_lines(t)) if i['id'] == id_), None)
    B = fresh(); rc_of['auto_yes.py check batch-write'] = 1
    assert go('--auto') == 4
    h = item('batch-held.tp.xx.xx-01'); assert h and h['blocks'] == 'batch' and h['closed'] is None and '--auto' in h['answer_with'] and 'early-check-passed' in h['what'], h
    assert 'waiting item: filed' in F['said'][0], F['said'][0]
    B = fresh(); assert go('--auto') == 0, F['said'][0]
    h = item('batch-held.tp.xx.xx-01'); assert h['closed'] and h['closed']['by'].startswith('desk.py'), 'a re-run that approves the batch closes its held item'
    n = len(wl_lines(t)); B = fresh(); rc_of['verify-stance-research.ts'] = 1; assert go('--yes', 'ok') == 2
    assert len(wl_lines(t)) == n and not any(i['closed'] is None for i in {i['id']: i for i in wl_lines(t)}.values()), 'a person\'s failed write files nothing, not even a fault'
    for step, key in (('verify', 'verify-stance-research.ts'), ('approve', 'approve-batch.ts')):
        B = fresh(); rc_of[key] = 1
        assert go('--auto') == 2, F['said'][0]
        f = item(f'fault.tp.xx.xx-01-{step}'); assert f and f['blocks'] == 'batch' and f['closed'] is None and step in f['what'] and 'written' in f['what'], (step, f)
    # the approval leaves four rows pending: an own-words seat (SKIP), a re-research row, a refused row, one with no reason
    B = fresh()
    json.dump([{'full_name': n, 'politician_id': p} for n, p in (('Ann A', 'pid-a'), ('Bo B', 'pid-b'), ('Cy C', 'pid-c'), ('Di D', 'pid-d'), ('Ed E', 'pid-e'))], open(f'{B}/politicians.json', 'w'))
    json.dump([{'full_name': n, 'topic_key': 'tp', 'action': a} for n, a in (('Ann A', 'review'), ('Bo B', 'review'), ('Cy C', 're-research'), ('Di D', 'review'), ('Ed E', 'review'))],
              open(f'{B}/publish-report.json', 'w'))
    open(f'{B}/approve-skip.txt', 'w').write('Bo B\n')
    after['approve-batch.ts'] = lambda: open(f'{B}/approve.txt', 'w').write('on: auto: batch-approve x\nSKIP Bo B\nDONE xx-01 Ann A\nFAIL xx-01 Cy C P0001 not verified\n'
                                                                           'FAIL xx-01 Di D P0001 Di D has no verified source\napproved 1, failed 2\n')
    after['readback-2.txt'] = lambda: open(f'{B}/readback-2.txt', 'w').write('outcomes [{"outcome":"seated","count":2}]\npassages [{"count":1}]\n'
                                                                              'review [{"batch_id":"xx-01","status":"pending","count":5},{"batch_id":"xx-01","status":"resolved","count":1}]')
    assert go('--auto') == 0, F['said'][0]
    rows = {i['id']: i for i in wl_lines(t) if i['kind'] == 'row-held'}
    assert sorted(rows) == ['row-held.tp.xx.xx-01-pending', 'row-held.tp.xx.xx-01-pid-b', 'row-held.tp.xx.xx-01-pid-c', 'row-held.tp.xx.xx-01-pid-d', 'row-held.tp.xx.xx-01-pid-e'], sorted(rows)
    for pid, word in (('pid-b', 'own-words'), ('pid-c', 'more research'), ('pid-d', 'refused'), ('pid-e', 'no reason')):
        r = rows[f'row-held.tp.xx.xx-01-{pid}']; assert r['people'] == [pid] and r['blocks'] == 'none' and r['unit'] == 'xx' and word in r['what'], (pid, r)
    assert 'no verified source' in rows['row-held.tp.xx.xx-01-pid-d']['what'] and '--hand-checked' in rows['row-held.tp.xx.xx-01-pid-d']['answer_with']
    assert rows['row-held.tp.xx.xx-01-pending']['people'] == [] and '1 more' in rows['row-held.tp.xx.xx-01-pending']['what'], 'the read-back counts a pending row no file explains'
    text = open(f'{t}/waiting.jsonl').read()
    assert not any(n in text for n in ('Ann A', 'Bo B', 'Cy C', 'Di D', 'Ed E')), 'the list names people by id only'
    assert 'row-held' in F['said'][0], F['said'][0]
    for step in ('verify', 'approve'): assert item(f'fault.tp.xx.xx-01-{step}')['closed'], 'a later --auto run that succeeds closes the batch\'s fault items'
    # lesson 2026-12-16 gun-policy 5-5: on a person's yes, approve-batch said "approved 0, failed 7" and desk.py still
    # printed APPROVED and "WRITTEN and APPROVED". A refused approval is said as such, exits 2, and can be run again.
    B = fresh(); assert go('--yes', 'ok') == 0
    after['approve-batch.ts'] = lambda: open(f'{B}/approve.txt', 'w').write('FAIL xx-01 Ann A blank replaces a published seat\napproved 0, failed 7\n')
    assert go('--approve-yes', 'ok') == 2, F['said'][0]
    pv = open(f'{B}/PREVIEW.md').read(); assert 'APPROVED' not in pv and 'APPROVAL LEFT 7 PENDING' in pv, pv
    assert 'WRITTEN and APPROVED' not in F['said'][0] and '7 row(s) still pending' in F['said'][0] and '--unverifiable-blank' in F['said'][0], F['said'][0]
    after['approve-batch.ts'] = lambda: open(f'{B}/approve.txt', 'w').write('approved 7, failed 0\n')
    assert go('--approve-yes', 'ok') == 0 and 'WRITTEN and APPROVED' in F['said'][0], 'the approval can be run again once the rows are fixed'
    # a check's failed condition names a person (c_own_words joins full names): the item carries the id, never the name
    B = fresh(); json.dump([{'full_name': 'Bo B', 'politician_id': 'pid-b'}], open(f'{B}/politicians.json', 'w'))
    orig = F['dk'].sh
    def named(cmd, cwd=None, env=None):
        rc, out = orig(cmd, cwd, env)
        return (1, out + '\n- own-words-skipped-unless-blind-check-passed: the hold is not retired, and 1 own-words seat(s) are not in approve-skip.txt: Bo B') if 'check batch-approve' in cmd else (rc, out)
    F['dk'].sh = named
    try: assert go('--auto') == 4, F['said'][0]
    finally: F['dk'].sh = orig
    h = item('batch-held.tp.xx.xx-01'); assert h['closed'] is None and 'Bo B' not in h['what'] and 'own-words-skipped-unless-blind-check-passed' in h['what'] and 'not retired' not in h['what'], h
    assert f'{B}/auto-yes-batch-approve.json' in h['what'], 'the item points at the local log that holds the detail'
    # a vote left unmapped for a person in no name list, in unmapped.json's own form: only the condition's name is filed
    run('waiting.py', 'close', '--research', t, '--id', 'batch-held.tp.xx.xx-01', '--by', 'test', '--how', 'next case')
    B = fresh(); json.dump([{'full_name': 'Bo B', 'politician_id': 'pid-b'}], open(f'{B}/politicians.json', 'w'))
    def unmapped(cmd, cwd=None, env=None):
        rc, out = orig(cmd, cwd, env)
        return (1, out + '\n- recipe-checks: step 7: votes/unmapped.json lists Doe, J. (XX-HB-1, yea); no-line.json lists Roe, K.') if 'check batch-write' in cmd else (rc, out)
    F['dk'].sh = unmapped
    try: assert go('--auto') == 4, F['said'][0]
    finally: F['dk'].sh = orig
    h = item('batch-held.tp.xx.xx-01'); assert h['closed'] is None and 'batch-write recipe-checks' in h['what'], h
    assert not any(x in json.dumps(h) for x in ('Doe', 'Roe', 'unmapped', 'step 7')), ('the detail stays in the local log', h)
    # the scrub maps a held person (only in politicians-before-held.json) to the id; the backstop refuses what is left
    dk = F['dk']; json.dump([{'full_name': 'Gus G', 'politician_id': 'pid-g'}], open(f'{B}/politicians-before-held.json', 'w'))
    open(f'{B}/research.csv', 'w').write('full_name,topic_key\nHal H,tp\n')
    assert dk.scrub('Gus G was held; Bo B too', dk.name_ids(B)) == ('pid-g was held; pid-b too', ['pid-g', 'pid-b'])
    import io, contextlib
    for text, filed in (('row of Gus G refused', True), ('row of hal h refused', False), ('Smith, A. refused', False), ('Bo B refused', True)):
        buf = io.StringIO(); n = len(wl_lines(t))
        with contextlib.redirect_stdout(buf): dk.file_item(t, B, kind='row-held', topic='tp', unit='xx', short=f'xx-01-t{n}', blocks='none', what=text, answer_with='x')
        assert (len(wl_lines(t)) == n + 1) == filed and (filed or 'NOT filed: text may name a person' in buf.getvalue()), (text, buf.getvalue())
    assert wl_lines(t)[-1]['people'] == ['pid-b'] and wl_lines(t)[-2]['people'] == ['pid-g'] and wl_lines(t)[-2]['what'] == 'row of pid-g refused'
    text = open(f'{t}/waiting.jsonl').read()
    assert not any(n in text for n in ('Ann A', 'Bo B', 'Cy C', 'Di D', 'Ed E')), 'the list names people by id only'
    # the batch is written and approved: a list that does not read, or a read-back that does not parse, never changes that
    # (the list goes bad after the write: one that is bad before it blocks the topic, blocked.py, and holds the batch)
    B = fresh(); after['readback-2.txt'] = lambda: open(f'{B}/readback-2.txt', 'w').write('review [1, "x"]\n')
    after['write-batch.sh'] = lambda: open(f'{t}/waiting.jsonl', 'a').write('not json\n')
    assert go('--auto') == 0 and 'NOT closed' in F['said'][0] and 'WRITTEN and APPROVED' in F['said'][0], F['said'][0]


@check
def leg_takes_the_runners_words_and_prints_what_it_stopped_on(t):
    """Eight states, 2026-11-21: each stop cost the desk 4 to 5 steps (read the output, open the question, ask, write the
    answer file, resume). The leg runner prints the question it stopped on, and --say files the runner's words and
    resumes in one command. The words are filed exactly as given."""
    os.makedirs(t); P, S = topic_folder(t, control_groups=['1:7']); C, bin_ = f'{t}/stub', f'{t}/bin'; os.makedirs(C); os.makedirs(bin_)
    open(f'{bin_}/claude', 'w').write(FAKE_CLAUDE); os.chmod(f'{bin_}/claude', 0o755); fake_gh(bin_)
    env = dict(os.environ, STUB_DIR=C, PATH=bin_ + os.pathsep + os.environ['PATH'], **LEG_BRANCH); env.pop('STAGE5_NO_DB_WRITE', None)
    D = f'{S}/zz/desk'; os.makedirs(D)
    def leg(reply, *a):
        open(f'{C}/reply.txt', 'w').write(reply)
        for f in ('call.json', 'calls.jsonl', 'n.txt'):
            if os.path.exists(f'{C}/{f}'): os.remove(f'{C}/{f}')
        p = subprocess.run([sys.executable, '-I', os.path.join(TOOLS, 'leg.py'), 'A', '--profile', P, '--state', 'zz', '--state-name', 'Zedland', *a], capture_output=True, text=True, env=env)
        return p, (json.load(open(f'{C}/call.json')) if os.path.exists(f'{C}/call.json') else None)
    open(f'{D}/QUESTION-A-1.md', 'w').write('# Which reading of HB 1?\n\nA: direction only (Recommended)\nB: the second position\n')
    p, c = leg(f'Bill table done.\n\nSTOP question {D}/QUESTION-A-1.md')
    out = p.stdout.strip().splitlines()
    assert p.returncode == 10 and out[-1] == f'STOP question {D}/QUESTION-A-1.md' and 'A: direction only (Recommended)' in p.stdout, p.stdout
    sid = c['argv'][c['argv'].index('--session-id') + 1]
    p, c = leg('DONE A', '--say', 'x', '--answer', f'{D}/QUESTION-A-1.md'); assert p.returncode != 0 and c is None, 'one way to answer, not two'
    p, c = leg('DONE A', '--say', '   '); assert p.returncode != 0 and c is None and not glob.glob(f'{D}/ANSWER-*'), 'empty words are not an answer'
    words = 'A: direction only (Recommended)'
    p, c = leg('All steps finished.\nDONE A', '--say', words)
    a = c['argv']; assert p.returncode == 0 and a[a.index('--resume') + 1] == sid and words in a[1], (p.returncode, p.stderr[-300:])
    assert open(f'{D}/ANSWER-A-1.md').read() == words + '\n', 'the words are filed exactly as given'
    assert json.load(open(f'{D}/leg-A.json'))['runs'][-1]['answer'] == f'{D}/ANSWER-A-1.md'


@check
def results_scope_keeps_drops_and_holds_by_the_shared_rules(t):
    """Card A step A1 was two scripts copied from the state before with sed, in every state (2026-11-21). The shared tool
    takes the state's differences as hints, never as edits. Replayed on Oregon, Hawaii and Nevada it gives the same
    files byte for byte; this pins the rules on a made-up state."""
    os.makedirs(f'{t}/in'); R = f'{t}/in/roster.tsv'
    rows = [('p1', 'Ann Able', 'o1', 'state', 'ZZ', 'sitting', 'unknown', '', 'Representative'),      # won her own seat
            ('p2', 'Bo Best', 'o2', 'state', 'ZZ', 'sitting', 'unknown', '', 'Representative'),        # lost
            ('p3', 'Cy Cole', 'o3', 'state', 'ZZ', 'sitting', 'unknown', '', 'Senator'),               # seat not up
            ('p4', 'Di Dunn', 'o4', 'state', 'ZZ', 'sitting', 'unknown', '', 'Representative'),        # seat up without her
            ('p5', 'Ed Earl', 'o5', 'state', 'ZZ', 'sitting', 'unknown', '', 'Representative'),        # race not called
            ('p6', 'Flo Fox', 'o6', 'state', 'ZZ', 'sitting', 'unknown', '', 'Governor'),              # row has no id: name match
            ('p7', 'Gus Gil', 'o7', 'state', 'ZZ', 'sitting', 'unknown', '', 'Trustee'),               # one seat of a multi-seat race, not up
            ('px', 'Other State', 'ox', 'state', 'YY', 'sitting', 'unknown', '', 'Senator')]
    open(R, 'w').write('politician_id\tfull_name\toffice_id\tlevel\tstate\tscope\tleaving\trace_ids\toffice\n' + ''.join('\t'.join(r) + '\n' for r in rows))
    E = 'ZZ 2026 General'
    c = lambda race, office, pos, dt, pid, name, result, el=E: {'election': el, 'race_id': race, 'office_id': office, 'position_name': pos, 'district_type': dt,
                                                                   'politician_id': pid, 'full_name': name, 'result': result, 'result_certainty': None, 'candidate_status': None}
    cands = [c('r1', 'o1', 'House 1', 'STATE_LOWER', 'p1', 'Ann Able', 'won'), c('r1', 'o1', 'House 1', 'STATE_LOWER', 'n1', 'New Loser', 'lost'),
             c('r2', 'o2', 'House 2', 'STATE_LOWER', 'p2', 'Bo Best', 'lost'), c('r2', 'o2', 'House 2', 'STATE_LOWER', 'n2', 'Nell New', 'won'),
             c('r4', 'o4', 'House 4', 'STATE_LOWER', None, 'No Record', 'won'),
             c('r5', 'o5', 'House 5', 'STATE_LOWER', 'p5', 'Ed Earl', None), c('r5', 'o5', 'House 5', 'STATE_LOWER', 'n5', 'Chal Lenger', None),
             c('r6', 'o6', 'Governor', 'STATE_EXEC', None, 'Florence Fox', 'won'),
             c('r7', 'o8', 'Trustee at large', 'STATE_BOARD', 'n7', 'Tru Stee', 'won'),
             c('r9', 'o1', 'House 1', 'STATE_LOWER', 'p1', 'Ann Able', 'lost', 'ZZ 2026 Primary')]
    json.dump(cands, open(f'{t}/in/cands.json', 'w'))
    json.dump([{'office_id': f'o{i}', 'district_id': f'd{i}', 'district_type': 'STATE_UPPER' if i == 3 else 'STATE_LOWER' if i < 6 else 'STATE_EXEC', 'label': ''} for i in range(1, 9)], open(f'{t}/in/offices.json', 'w'))
    def go(*a, ok=True): return run('results_scope.py', '--state', 'zz', '--roster', R, '--cands', f'{t}/in/cands.json', '--offices', f'{t}/in/offices.json', '--out', f'{t}/zz', '--batches', f'{t}/b', *a, ok=ok)
    json.dump({'_why': 'made up', 'seat_groups': {'trustees': ['o7', 'o8']}, 'not_up': {'o7': 'one of two trustee seats; his is not up (made up)'}}, open(f'{t}/hints.json', 'w'))
    p = go('--election', E, '--hints', f'{t}/hints.json'); out = p.stdout
    scope = {l.split('\t')[1]: l.split('\t') for l in open(f'{t}/zz/scope.tsv').read().splitlines()[1:]}
    want = {'Ann Able': 'keep', 'Bo Best': 'drop', 'Cy Cole': 'keep', 'Di Dunn': 'drop', 'Ed Earl': 'close', 'Flo Fox': 'keep', 'Gus Gil': 'keep',
            'Nell New': 'keep', 'New Loser': 'drop', 'No Record': 'norecord', 'Chal Lenger': 'close', 'Tru Stee': 'keep'}
    assert {k: v[5] for k, v in scope.items()} == want, {k: v[5] for k, v in scope.items()}
    assert 'Other State' not in scope and 'NAME-MATCH\tFlo Fox\t=\tFlorence Fox' in out and scope['Gus Gil'][6].startswith('one of two trustee seats'), out
    assert scope['Ann Able'][6] == 'general won House 1', 'the primary\'s rows are not read'
    ids = open(f'{t}/b/zz-ids.txt').read().split(); assert sorted(ids) == ['n2', 'n7', 'p1', 'p3', 'p6', 'p7'], ids
    ros = list(csv.DictReader(open(f'{t}/b/zz-roster.tsv'), delimiter='\t'))
    new = next(r for r in ros if r['politician_id'] == 'n2'); assert new['scope'] == 'candidate' and new['office'] == 'House 2' and new['state'] == 'ZZ', new
    # no election named: the one "General" election with rows is read; two of them is no verdict
    assert go('--hints', f'{t}/hints.json').returncode == 0
    json.dump(cands + [c('r8', 'o1', 'House 1', 'STATE_LOWER', 'p1', 'Ann Able', 'won', 'ZZ 2026 Special General')], open(f'{t}/in/cands.json', 'w'))
    p = go(ok=False); assert p.returncode == 2 and 'NO VERDICT' in p.stdout and 'Special General' in p.stdout, p.stdout
    json.dump(cands, open(f'{t}/in/cands.json', 'w'))
    json.dump({'hand': {'Di Dunn': ['Nobody', 'House 4']}}, open(f'{t}/bad.json', 'w'))
    p = go('--election', E, '--hints', f'{t}/bad.json', ok=False); assert p.returncode != 0 and 'hints.hand' in p.stderr, 'a hint that matches no row stops the run'


@check
def setup_store_copies_once_and_refuses_a_clash(t):
    """Card A step A4 was six to nine hand commands a state (a clash loop, cp -n, cat >>, an inline script). One tool:
    everything is checked before anything is written, a second run adds nothing, and a clash writes nothing."""
    S = f'{t}/research/stage5'; L = f'{S}/legiscan'; st = f'{L}/store-staging-zz/instruments/state-zz'; store = f'{t}/store'
    os.makedirs(st); os.makedirs(f'{t}/research/stage0'); G = f'{t}/research/stage0/gates.tsv'
    for b in ('ZZ-HB-1-2025', 'ZZ-SB-2-2025'): json.dump({'id': b}, open(f'{st}/{b}.json', 'w'))
    open(G, 'w').write('instrument_id\tvote_date\tbody\tgate\nYY-HB-9-2025\t2025-01-01\tYY House\tnone\n')
    open(f'{L}/gates-add-zz.tsv', 'w').write('ZZ-HB-1-2025\t2025-02-01\tZZ House\tnone\nZZ-HB-1-2025\t2025-03-01\tZZ Senate\tnone\nZZ-SB-2-2025\t\t\tsponsors only\n')
    json.dump({'YY-HB-9-2025': ['x']}, open(f'{S}/subjects.json', 'w'), indent=2); json.dump({'ZZ-HB-1-2025': ['a'], 'ZZ-SB-2-2025': ['b']}, open(f'{L}/subjects-add-zz.json', 'w'))
    go = lambda *a: run('setup_store.py', '--stage5', S, '--state', 'zz', '--store', store, '--date', '2026-01-02', *a, ok=False)
    p = go('--print'); assert p.returncode == 0 and not os.path.exists(f'{store}/state-zz') and open(G).read().count('\n') == 2, '--print writes nothing'
    p = go(); assert p.returncode == 0 and '2 instrument(s) to copy' in p.stdout and '3 gate row(s) to append' in p.stdout, p.stdout
    assert len(os.listdir(f'{store}/state-zz')) == 2 and open(G).read().count('\n') == 5 and open(G).read().endswith('sponsors only\n'), 'one bill has a row per chamber: both are kept'
    assert set(json.load(open(f'{S}/subjects.json'))) == {'YY-HB-9-2025', 'ZZ-HB-1-2025', 'ZZ-SB-2-2025'} and os.path.exists(G + '.bak-2026-01-02-zz') and os.path.exists(f'{S}/subjects.json.bak-2026-01-02-zz')
    p = go(); assert p.returncode == 0 and 'nothing to do' in p.stdout and open(G).read().count('\n') == 5, 'a second run adds nothing'
    json.dump({'id': 'ZZ-HB-1-2025', 'changed': True}, open(f'{store}/state-zz/ZZ-HB-1-2025.json', 'w')); json.dump({'id': 'ZZ-HB-3-2025'}, open(f'{st}/ZZ-HB-3-2025.json', 'w'))
    p = go(); assert p.returncode == 2 and 'nothing written' in p.stdout and not os.path.exists(f'{store}/state-zz/ZZ-HB-3-2025.json'), 'a clash writes nothing, not even the bills that do not clash'
    shutil.copyfile(f'{st}/ZZ-HB-1-2025.json', f'{store}/state-zz/ZZ-HB-1-2025.json'); g = open(G).read(); open(G, 'w').write(g.rstrip('\n'))
    p = go(); assert p.returncode == 2 and 'newline' in p.stdout, 'an appended row must not join the last line'
    shutil.rmtree(st); assert go().returncode == 2, 'nothing staged is no verdict'


@check
def bill_table_join_and_the_triage_prompt_replace_two_hand_copies(t):
    """Every state joined the bill-table parts with a one-off script and built the triage prompt by rewording the state
    before's (Oregon's copy had lost two words of the template). Both are commands now; the topic's two triage
    sentences come from the profile, never from a template or another state's file."""
    os.makedirs(t); P, S = topic_folder(t, triage={'rung_acts': 'it could change who may own a widget', 'no_rung_kinds': 'a report or a study about widgets'})
    part = lambda k, bills: json.dump({'topic_key': 'made-up-topic', 'bills': bills}, open(f'{t}/p{k}.json', 'w'))
    row = {'rung': 2, 'deciding_words': 'w', 'why': 'y', 'flag': ''}
    part(0, {'ZZ-HB-1-2025': row}); part(1, {'ZZ-HB-2-2025': row, 'ZZ-HB-3-2025': row})
    T = f'{t}/table.json'; join = lambda *a: run('bill_table.py', 'join', T, *a, ok=False)
    p = join(f'{t}/p0.json', f'{t}/p1.json'); assert p.returncode == 0 and len(json.load(open(T))['bills']) == 3, p.stdout + p.stderr
    assert join(f'{t}/p0.json').returncode != 0 and len(json.load(open(T))['bills']) == 3, 'a joined table is edited in place: never rebuilt by accident'
    p = join(f'{t}/p0.json', '--force'); assert p.returncode == 0 and len(json.load(open(T))['bills']) == 1 and len(json.load(open(T + '.bak-join'))['bills']) == 3
    os.remove(T); part(2, {'ZZ-HB-1-2025': row}); assert join(f'{t}/p0.json', f'{t}/p2.json').returncode != 0 and not os.path.exists(T), 'a bill in two parts writes nothing'
    json.dump({'topic_key': 'another', 'bills': {'ZZ-HB-9-2025': row}}, open(f'{t}/p3.json', 'w')); assert join(f'{t}/p0.json', f'{t}/p3.json').returncode != 0, 'parts of two topics'
    tri = lambda prof=P, *a: run('stage5_prompts.py', 'triage', '--profile', prof, '--state', 'zz', '--state-name', 'Zedland', *a, ok=False)
    assert tri().returncode != 0, 'no candidates file yet'
    json.dump([{'bill_id': 'ZZ-HB-1-2025'}], open(f'{S}/sponsor-candidates-zz.json', 'w')); open(f'{t}/note.md', 'w').write('Zedland titles name code sections only.')
    p = tri(P, '--note-file', f'{t}/note.md'); assert p.returncode == 0, p.stderr
    text = open(f'{S}/waves/zz-triage/prompt.md').read()
    assert 'it could change who may own a widget' in text and 'a report or a study about widgets' in text and '"How many widgets?"' not in text and 'How many widgets?' in text
    assert '{{' not in text and f'{S}/sponsor-triage-zz.json' in text and 'Notes for Zedland: Zedland titles' in text and '<!--' not in text
    assert 'triage-zz' in open(f'{S}/waves/zz-triage/jobs.tsv').read() and '\topus\t' in open(f'{S}/waves/zz-triage/jobs.tsv').read()
    for word in ('gun', 'firearm'): assert word not in text, f'the triage prompt of a made-up topic names {word!r}'
    P2 = profile(f'{t}/two'); shutil.copytree(S, f'{t}/two/research/stage5', dirs_exist_ok=True)
    p = tri(P2); assert p.returncode != 0 and '"triage"' in p.stderr, 'a profile with no triage sentences writes nothing'


@check
def run_setup_prints_the_set_up_in_order_and_plants_a_plain_fault(t):
    """Session A took 132 to 151 steps in seven of eight states whatever their size (2026-11-21). run_setup.py is those
    steps as eight; --print shows every command and runs none. Its quote control changes one number that stands between
    words to a number the bill prints nowhere, so a check that passes it is blind."""
    os.makedirs(t); P, S = topic_folder(t, triage={'rung_acts': 'a', 'no_rung_kinds': 'b'}, fill_flag='on_topic', since='2017'); W = f'{t}/wt'; leg_profile(W)
    p = run('run_setup.py', '--profile', P, '--state', 'zz', '--print', '--seats', '10,5', '--date', '2026-01-02', '--worktree', W)
    out = p.stdout; order = [l.split(': ')[1] for l in out.splitlines() if l.startswith('# step')]
    assert order == ['roster', 'scan', 'link', 'sponsors', 'texts', 'fill', 'store', 'table'], order
    for want in ('results_scope.py --state ZZ', 'results-scope-data.ts --state ZZ --state-name "Zedland"', 'link_check.py --state ZZ', 'stage5_prompts.py triage',
                 'check_fill_quotes.py', '--flag on_topic', 'bill_merge.py', '--seats 10,5', 'setup_store.py --stage5', 'source-store --prefix . -- validate',
                 'topic:stage5-prefill', 'bill_table.py join', 'bill_table.py check', 'bill_table.py questions', 'must FAIL'):
        assert want in out, (want, out)
    assert out.index('link_check.py') < out.index('sponsor_cover.py'), 'a sponsorship reaches a person only through the link: it is checked first'
    assert not os.path.exists(f'{S}/zz/setup') and not os.path.exists(f'{S}/batches/zz-roster.tsv.new'), '--print writes nothing'
    assert run('run_setup.py', '--profile', P, '--state', 'zz', '--print', '--from', '9', '--worktree', W, ok=False).returncode != 0
    sys.path.insert(0, TOOLS)
    import importlib; rs = importlib.import_module('run_setup'); importlib.reload(rs)
    sys.path.remove(TOOLS)
    os.makedirs(f'{t}/fill'); os.makedirs(f'{t}/texts')
    law = 'Sec. 3. (4) A dealer shall keep each record for 48 months after the sale and shall report within 3 days to the sheriff of the county.'
    open(f'{t}/texts/ZZ-HB-1-2025.enrolled.txt', 'w').write(law + ' Sec. 52. Nothing here.')
    json.dump({'id': 'ZZ-HB-1-2025', 'operative_text': 'Sec. 3 (new): (4) A dealer shall keep each record for 48 months after the sale and shall report within 3 days to the sheriff'}, open(f'{t}/fill/ZZ-HB-1-2025.json', 'w'))
    got = rs.plant_number(f'{t}/fill/ZZ-HB-1-2025.json', f'{t}/texts', f'{t}/plant'); assert got, 'a quote with a number between words can be planted'
    new = json.load(open(f'{got[0]}/ZZ-HB-1-2025.json'))['operative_text']
    assert 'within 7 days' in new and '48 months' in new and '(4) A dealer' in new and 'Sec. 3' in new, 'one number changed, a label never: ' + new
    assert '3 -> 7' in got[2], 'the first shift (3 + 4 = 7) is free here, and 52 is printed, so 48 would not have gone to 52: ' + got[2]
    r = run('check_fill_quotes.py', '--fills', got[0], '--texts', got[1], '--state', 'zz', '--worktree', W, ok=False); assert r.returncode == 1 and 'MISS' in r.stdout, 'the planted fault fails the real check'
    json.dump({'id': 'ZZ-HB-2-2025', 'operative_text': 'A dealer shall keep each record after the sale and shall report to the sheriff of the county'}, open(f'{t}/fill/ZZ-HB-2-2025.json', 'w'))
    assert rs.plant_number(f'{t}/fill/ZZ-HB-2-2025.json', f'{t}/texts', f'{t}/plant2') is None, 'no number, no plant: the step says the control did not run'


@check
def recipe_counts_disagreements_in_the_federal_crosscheck_file(t):
    """Federal federal-04-rr6 (2026-11-22): step 7's check read federal/crosscheck.json as a list of rows, but
    federal-votes.ts writes {"table": {"agree": n, "disagree": [...]}, "house_xml": {...}}, so the check crashed with
    AttributeError before it could report anything. It now counts both shapes."""
    os.makedirs(t); sys.path.insert(0, TOOLS)
    import importlib; rr = importlib.import_module('run_recipe'); importlib.reload(rr)
    sys.path.remove(TOOLS)
    put = lambda f, x: json.dump(x, open(f'{t}/{f}', 'w'))
    put('fed-clean.json', {'table': {'agree': 3, 'disagree': []}, 'house_xml': {'agree': 3, 'disagree': []}})
    put('fed-bad.json', {'table': {'agree': 1, 'disagree': [{'name': 'A'}, {'name': 'B'}]}, 'house_xml': {'agree': 3, 'disagree': [{'name': 'C'}]}})
    put('list.json', [{'agree': True}, {'agree': False}])
    assert rr.disagree(t, 'fed-clean.json') == 0
    assert rr.disagree(t, 'fed-bad.json') == 3, 'every disagreement in every block is counted'
    assert rr.disagree(t, 'list.json') == 1, 'the LegiScan list shape still counts'
    assert rr.disagree(t, 'missing.json') == 0


@check
def recipe_keeps_an_earlier_pass_of_step_0_aside(t):
    """Colorado co-01 (2026-11-19): three codes changed in a round after the recipe had started; step 0 from the start
    stopped because the writer refuses to overwrite research-stage5-0.csv, and a session renamed files by hand. The
    recipe now keeps the earlier pass under a numbered name. Nothing is deleted, and a first pass touches nothing."""
    os.makedirs(t); sys.path.insert(0, TOOLS)
    import importlib; rr = importlib.import_module('run_recipe'); importlib.reload(rr)
    sys.path.remove(TOOLS)
    rr.set_aside(t, 0); assert os.listdir(t) == [], 'a first pass has nothing to set aside'
    put = lambda f, x: open(f'{t}/{f}', 'w').write(x)
    put('research-stage5-0.csv', 'first'); put('dry-run-0.txt', 'first log'); put('research-stage5-1.csv', 'other step')
    rr.set_aside(t, 0)
    assert not os.path.exists(f'{t}/research-stage5-0.csv') and open(f'{t}/research-stage5-0.before-run-1.csv').read() == 'first'
    assert open(f'{t}/dry-run-0.before-run-1.txt').read() == 'first log' and open(f'{t}/research-stage5-1.csv').read() == 'other step', 'only this step\'s files move'
    put('research-stage5-0.csv', 'second'); rr.set_aside(t, 0)
    assert open(f'{t}/research-stage5-0.before-run-1.csv').read() == 'first' and open(f'{t}/research-stage5-0.before-run-2.csv').read() == 'second', 'an earlier copy is never overwritten'
    # North Dakota nd-01 (2026-11-19): a second pass from step 0 left the first pass's pre-step-7 copies in place, step 4
    # refused to rebuild from the fresh research.csv, and a session renamed them by hand. They belong to the earlier pass.
    put('research-stage5-0.csv', 'third'); put('research-pre-step7.csv', 'old r'); put('evidence-pre-step7.csv', 'old e')
    rr.set_aside(t, 1); assert os.path.exists(f'{t}/research-pre-step7.csv'), 'step 2 leaves them: only a pass from step 0 starts afresh'
    rr.set_aside(t, 0)
    assert not os.path.exists(f'{t}/research-pre-step7.csv') and not os.path.exists(f'{t}/evidence-pre-step7.csv')
    assert open(f'{t}/research-pre-step7.before-run-3.csv').read() == 'old r' and open(f'{t}/evidence-pre-step7.before-run-3.csv').read() == 'old e'


@check
def evidence_rebuild_choice_reaches_step_4_and_from_research_after_step_7_is_refused(t):
    """Utah ut-01 (2026-11-15): `run_recipe.py --from 4` could not pass --from-pre/--from-research, so step 4 was run by
    hand; and --from-research on rows already through step 7 lost two roll-call pairings at the next step 7."""
    os.makedirs(t); B = f'{t}/b'; os.makedirs(B)
    rec = {'stage5': t, 'topic': 'tp', 'unit': 'state:xx', 'level': 'state', 'state': 'XX', 'roster': f'{t}/r.tsv', 'codes': f'{t}/c',
           'saved_root': t, 'votes': 'none'}
    json.dump(rec, open(f'{B}/recipe.json', 'w'))
    four = lambda *a: [l for l in run('run_recipe.py', B, '--from', '4', '--to', '4', '--print', *a, ok=False).stdout.splitlines() if 'build_evidence.py' in l]
    assert four() and all('--from-pre' not in l and '--from-research' not in l for l in four()), four()
    assert any(l.rstrip().endswith('--from-pre') or ' --from-pre ' in l for l in four('--evidence-from', 'pre')), four('--evidence-from', 'pre')
    assert any('--from-research' in l for l in four('--evidence-from', 'research'))
    p = run('run_recipe.py', B, '--from', '4', '--print', '--evidence-from', 'both', ok=False); assert p.returncode != 0, 'only pre or research'
    write_csv(f'{B}/research.csv', [{'full_name': 'A', 'value': '1'}]); write_csv(f'{B}/research-pre-evidence.csv', [{'full_name': 'A', 'value': '1'}])
    write_csv(f'{B}/research-pre-step7.csv', [{'full_name': 'A', 'value': '1'}])
    json.dump([], open(f'{B}/politicians.json', 'w'))
    open(f'{t}/r.tsv', 'w').write('politician_id\tfull_name\n'); os.makedirs(f'{t}/f')
    p = run('build_evidence.py', B, f'{t}/r.tsv', f'{t}/f', '--from-research', ok=False)
    assert p.returncode != 0 and 'step 7' in (p.stderr + p.stdout) and os.path.exists(f'{B}/research.csv'), (p.returncode, p.stderr[-300:])


def store(t, people, bills):
    """A source store: findings/<pid>.json from {pid: [(bill, act, gate)]}, instruments/state-xx/<bill>.json from {bill: text}."""
    os.makedirs(f'{t}/store/findings'); os.makedirs(f'{t}/store/instruments/state-xx')
    for pid, rows in people.items():
        json.dump({'politician_id': pid, 'findings': [{'id': f'{pid}{i}', 'kind': 'record', 'instrument_id': b, 'act': a, 'topic_keys': ['tp'],
                                                       'gate_by_topic': {'tp': g}} for i, (b, a, g) in enumerate(rows)], 'searches': []},
                  open(f'{t}/store/findings/{pid}.json', 'w'))
    for b, text in bills.items(): json.dump({'title': b, 'operative_text': text}, open(f'{t}/store/instruments/state-xx/{b}.json', 'w'))
    return f'{t}/store'


@check
def bill_table_check_needs_deciding_words_in_the_bill(t):
    S = store(t, {'a': [('XX-HB-1-2025', 'yea', 'none'), ('XX-HB-9-2025', 'yea', 'none')]},
              {'XX-HB-1-2025': 'A permit is no longer required to carry a handgun.', 'XX-HB-2-2025': 'Fees are waived.'})
    good = {'topic_key': 'tp', 'bills': {'XX-HB-1-2025': {'rung': 5, 'deciding_words': 'a permit is no longer   required', 'why': '', 'flag': ''},
                                         'XX-HB-2-2025': {'rung': None, 'deciding_words': '', 'why': 'direction only', 'flag': ''}}}
    json.dump(good, open(f'{t}/t.json', 'w'))
    assert run('bill_table.py', 'check', f'{t}/t.json', '--store', S).returncode == 0
    bad = json.loads(json.dumps(good)); bad['bills']['XX-HB-1-2025']['deciding_words'] = 'a permit is abolished'
    bad['bills']['XX-HB-2-2025']['why'] = ''; bad['bills']['XX-HB-7-2025'] = {'rung': 6, 'deciding_words': 'x'}
    json.dump(bad, open(f'{t}/b.json', 'w')); open(f'{t}/ids', 'w').write('a\n')
    p = run('bill_table.py', 'check', f'{t}/b.json', '--store', S, '--ids', f'{t}/ids', ok=False)
    assert p.returncode == 2, p.stdout
    for want in ('not in the operative text', 'needs a why', 'XX-HB-7-2025: no instrument file', 'XX-HB-9-2025: 1 person'):
        assert want in p.stdout, (want, p.stdout)


@check
def bill_table_check_wants_a_summary_only_bill_flagged_for_the_runner(t):
    """Colorado 2026-11-19: seven bills were stored from the legislature's summary because their texts could not be
    fetched. Their rungs went to the runner only because a session thought to ask. The check now asks: a bill whose
    record says NO BILL TEXT READ needs a flag, or the answer that settled it."""
    S = store(t, {'a': [('XX-HB-1-2025', 'yea', 'none')]}, {'XX-HB-1-2025': 'A permit is no longer required.', 'XX-HB-2-2025': 'A permit is no longer required.'})
    f = glob.glob(f'{S}/instruments/*/XX-HB-1-2025.json')[0]; d = json.load(open(f))
    d['provenance'] = {'fetched_by': "x; NO BILL TEXT READ: operative words taken by a fill agent from the legislature's own bill summary"}; json.dump(d, open(f, 'w'))
    T = f'{t}/t.json'
    def table(**row): json.dump({'topic_key': 'tp', 'bills': {b: {'rung': 5, 'deciding_words': 'a permit is no longer required', 'why': '', 'flag': '', **(row if b.endswith('-1-2025') else {})}
                                                              for b in ('XX-HB-1-2025', 'XX-HB-2-2025')}}, open(T, 'w'))
    chk = lambda: run('bill_table.py', 'check', T, '--store', S, ok=False)
    table(); p = chk(); assert p.returncode == 2 and 'XX-HB-1-2025: stored from a summary' in p.stdout and 'XX-HB-2-2025: stored' not in p.stdout, p.stdout
    table(flag='rung 5 from the summary: right?'); assert chk().returncode == 0, 'flagged: the question is open, which is what is wanted'
    table(answered='A: stands', question='rung 5 from the summary: right?'); assert chk().returncode == 0, 'settled by the runner'


@check
def bill_table_settle_closes_a_flag_and_check_refuses_an_answer_left_in_it(t):
    S = store(t, {'a': [('XX-HB-1-2025', 'yea', 'none')]}, {'XX-HB-1-2025': 'x', 'XX-HB-2-2025': 'y', 'XX-HB-3-2025': 'z'})
    row = lambda flag: {'rung': None, 'deciding_words': '', 'why': 'w', 'flag': flag}
    T = f'{t}/t.json'
    def write(flags): json.dump({'topic_key': 'tp', 'bills': {f'XX-HB-{i + 1}-2025': row(f) for i, f in enumerate(flags)}}, open(T, 'w'))
    # Florida, 2026-11-14: the answer was appended to the flag of every row, flagged or not.
    write(['Is a fee cut rung 4? Best answer: yes. [Settled 2026-11-14, stop 1: as recommended.]', ' [Settled 2026-11-14, stop 1: as recommended.]', ''])
    p = run('bill_table.py', 'check', T, '--store', S, ok=False)
    assert p.returncode == 2 and p.stdout.count('reads as answered') == 2 and '2 flagged' in p.stdout, p.stdout
    write(['Is a fee cut rung 4?', 'A ruling of 2026 settled permits. Does it reach renewals?', ''])
    p = run('bill_table.py', 'check', T, '--store', S)
    assert p.returncode == 0 and '2 flagged (open questions): the record script codes nobody' in p.stdout, p.stdout
    before = open(T).read()
    for bad in (['XX-HB-3-2025', '--answer', 'yes'], ['XX-HB-9-2025', '--answer', 'yes'], ['XX-HB-1-2025'], ['--all', 'XX-HB-1-2025', '--answer', 'yes'], ['--answer', 'yes']):
        assert run('bill_table.py', 'settle', T, *bad, ok=False).returncode != 0, bad
    assert open(T).read() == before, 'a refused settle writes nothing'
    p = run('bill_table.py', 'settle', T, 'XX-HB-1-2025', '--answer', 'Runner, stop 1: yes.')
    r = json.load(open(T))['bills']['XX-HB-1-2025']
    assert (r['flag'], r['question'], r['answered']) == ('', 'Is a fee cut rung 4?', 'Runner, stop 1: yes.') and '1 still flagged' in p.stdout, (r, p.stdout)
    p = run('bill_table.py', 'settle', T, '--all', '--answer', 'Earlier ruling R7.')
    assert 'settled 1 bill(s); 0 still flagged' in p.stdout and json.load(open(T))['bills']['XX-HB-2-2025']['answered'] == 'Earlier ruling R7.', p.stdout
    p = run('bill_table.py', 'check', T, '--store', S)
    assert p.returncode == 0 and '0 flagged' in p.stdout and 'codes nobody' not in p.stdout, p.stdout


# ---- the two bill readers (stance-skills project 2, spec 2026-12-12 §7) ----
RD_PEOPLE = (('p-7f3a9c01', 'Ann Quillfeather'), ('p-2b8e4d77', 'Bob Marrowgate'))
RD_TEXT = {'XX-HB-1-2025': 'A permit is no longer required to carry a handgun. Fees are waived for renewals.',
           'XX-HB-2-2025': 'The waiting period is three days.', 'XX-HB-3-2025': 'Fees are set by rule.',
           'XX-HB-4-2025': 'A report on widgets is due.', 'XX-HB-5-2025': 'Section 1 is amended as follows.',
           'XX-HB-6-2025': 'A study is ordered.', 'XX-HB-7-2025': 'A study is ordered again.', 'XX-HB-8-2025': 'A tax on ammunition is repealed.'}
RD_WHY = 'AUTHOR-GUESS-SENTINEL reads as a loosening'


def readers_fixture(t, flagged=('XX-HB-1-2025', 'XX-HB-2-2025'), flags=None):
    """A topic 'tp' with a five-rung ladder, a coder sheet whose state notes name a person, a roster, a store whose
    findings put both people on every bill, and bill-table-xx.json with `flagged` flagged (rung 3, the author's why)."""
    S = store(t, {p: [(b, 'yea', 'none') for b in RD_TEXT] for p, _ in RD_PEOPLE}, RD_TEXT)
    inst = f'{S}/instruments/state-xx/XX-HB-1-2025.json'; d = json.load(open(inst))
    d['title'] = 'HB 1 (2025): Carry permits, by Ann Quillfeather'
    d['votes'] = [{'members': [{'name': 'Bob Marrowgate', 'politician_id': 'p-2b8e4d77', 'vote': 'yea'}]}]; json.dump(d, open(inst, 'w'))
    R = f'{t}/research'; S5 = f'{R}/stage5'; os.makedirs(S5)
    P = f'{t}/profile.json'
    json.dump({'topic_key': 'tp', 'label': 'tp', 'research': R, 'stage5': S5, 'control_groups': []}, open(P, 'w'))
    json.dump({'topic_key': 'tp', 'codebook': 'v1', 'ladder_text': 'Question: "How free is carry?"\n1. Ban.\n2. Strict.\n3. Middle.\n4. Loose.\n5. Free.\n'},
              open(f'{S5}/coder-config.json', 'w'))
    open(f'{S5}/coder-rulings.md', 'w').write('# rulings\n\n## General {all}\n\n- [g.fees] A fee waiver alone is direction only.\n\n'
                                              '## Xland notes {state:xx}\n\n- Ann Quillfeather (p-7f3a9c01) voted twice; Quillfeather\'s second vote stands.\n\n'
                                              '## Yland notes {state:yy}\n\n- YLAND-ONLY-NOTE\n')
    open(f'{S5}/roster.tsv', 'w').write('politician_id\tfull_name\tlevel\tstate\tscope\n' + ''.join(f'{p}\t{n}\tstate\tXX\tsitting\n' for p, n in RD_PEOPLE))
    T = f'{S5}/bill-table-xx.json'
    json.dump({'topic_key': 'tp', 'bills': {b: {'rung': 3, 'deciding_words': RD_TEXT[b][:12], 'why': RD_WHY,
                                                'flag': (flags or {}).get(b) or ('Ann Quillfeather says this is rung 4. Best answer: rung 4. Is it rung 4 or 3?' if b in flagged else '')}
                                            for b in RD_TEXT}}, open(T, 'w'))
    return P, S, S5, T, R


def reader_answer(D, bill, n, answer, quote='', rulings=(), **extra):
    os.makedirs(f'{D}/{bill}', exist_ok=True)
    json.dump({'bill': bill, 'answer': answer, 'quote': quote, 'rulings': list(rulings), **extra}, open(f'{D}/{bill}/reader-{n}.json', 'w'))


@check
def answer_key_audit_finds_stale_rows_reader_citations_and_screen_hits(t):
    """reference/bill-reader-learning.md step 2: after new rulings, which truth answers they may decide differently.
    stale = truth differs from the current table; readers = a reader cites an audited ruling and differs; screen =
    pattern hits, printed for every row, with known cases that must hit or no verdict (exit 2)."""
    os.makedirs(t); S5 = f'{t}/stage5'; os.makedirs(S5)
    json.dump({'topic_key': 'tp', 'bills': {
        'XX-HB-1-2025': {'rung': 3, 'why': 'Raises the permit fee from $50 to $80.'},
        'XX-HB-2-2025': {'rung': 3, 'why': 'A new waiting period.'},
        'XX-HB-3-2025': {'rung': None, 'why': 'A study of gun deaths.'}}}, open(f'{S5}/bill-table-xx.json', 'w'))
    T = f'{t}/truth.tsv'
    def truth(v2):
        open(T, 'w').write('bill\tchris_answer_value\tchris_words\tunit\n'
                           'XX-HB-1-2025\tno-rung\tdirection only\txx\n'
                           f'XX-HB-2-2025\t{v2}\tyes\txx\nXX-HB-3-2025\tno-rung\tyes\txx\n')
    go = lambda *a: run('answer_key_audit.py', '--truth', T, '--stage5', S5, *a, ok=False)
    truth('rung 3')
    p = go(); assert p.returncode == 1 and 'STALE XX-HB-1-2025: truth no-rung, table rung 3' in p.stdout, p.stdout
    assert re.search(r'stale: 3 truth row\(s\) compared[^\n]*1 differ', p.stdout) and 'STALE XX-HB-2' not in p.stdout, p.stdout
    json.dump({**json.load(open(f'{S5}/bill-table-xx.json')), 'bills': {**json.load(open(f'{S5}/bill-table-xx.json'))['bills'],
               'XX-HB-1-2025': {'rung': None, 'why': 'Raises the permit fee from $50 to $80.'}}}, open(f'{S5}/bill-table-xx.json', 'w'))
    p = go(); assert p.returncode == 0 and 'nothing to read' in p.stdout, p.stdout
    D = f'{t}/run'
    reader_answer(D, 'XX-HB-1-2025', 1, 'rung 3', 'q', rulings=('tp.fee-rise',), reasoning='A fee rise.')
    reader_answer(D, 'XX-HB-3-2025', 1, 'rung 2', 'q', rulings=('tp.other',))
    reader_answer(D, 'XX-HB-2-2025', 1, 'rung 3', 'q', rulings=('tp.fee-rise',))
    p = go('--rulings', 'tp.fee-rise', '--readers', D)
    assert p.returncode == 1 and 'READER XX-HB-1-2025: rung 3 (truth no-rung) citing tp.fee-rise' in p.stdout, p.stdout
    assert 'READER XX-HB-3' not in p.stdout and 'READER XX-HB-2' not in p.stdout and re.search(r'readers: 3 reader file', p.stdout), p.stdout
    assert go('--readers', D).returncode == 2, '--readers needs --rulings'
    assert go('--rulings', 'tp.fee-rise', '--readers', f'{t}/empty').returncode == 2, 'a reader folder with no files is no verdict'
    json.dump({'fee': {'ruling': 'tp.fee-rise', 'pattern': r'fee from \$\d+ to \$\d+', 'allowed': ['rung 3']},
               'wait': {'ruling': 'tp.wait', 'pattern': 'waiting period', 'allowed': ['rung 3']}}, open(f'{t}/pat.json', 'w'))
    open(f'{t}/ctl.tsv', 'w').write('XX-HB-1-2025\tfee\nXX-HB-2-2025\twait\n')
    p = go('--patterns', f'{t}/pat.json', '--controls', f'{t}/ctl.tsv')
    assert p.returncode == 1 and 'XX-HB-1-2025 no-rung HITS=fee STRONG=fee' in p.stdout, p.stdout
    assert 'XX-HB-3-2025 no-rung HITS=' in p.stdout and '2 control(s) all hit' in p.stdout, 'every row is printed, hit or not'
    open(f'{t}/ctl2.tsv', 'w').write('XX-HB-3-2025\tfee\n')
    p = go('--patterns', f'{t}/pat.json', '--controls', f'{t}/ctl2.tsv'); assert p.returncode == 2 and 'missed' in p.stderr, p.stderr
    assert go('--patterns', f'{t}/pat.json').returncode == 2, '--patterns needs --controls'
    open(T, 'w').write('bill\tchris_answer_value\tchris_words\tunit\n')
    assert go().returncode == 2, 'no truth rows is no verdict'
    truth('rung 3'); assert run('answer_key_audit.py', '--truth', T, '--stage5', f'{t}/nowhere', ok=False).returncode == 2


@check
def bill_table_owner_overturning_the_readers_files_a_lesson(t):
    """Chris 2026-12-16: the skill should learn from each correction. When Chris changes the rung of a bill the readers
    settled, settle logs it in <table dir>/reader-overturns.tsv and files a step lesson itself (npm run lessons -- add;
    STAGE5_LESSONS_DIR overrides the folder), with both readers' reasoning, naming no person. A settle that keeps the
    readers' rung, or one by anyone else, files nothing."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t); L = f'{t}/lessons'; os.makedirs(L)
    D = f'{t}/readers'
    for b in ('XX-HB-1-2025', 'XX-HB-2-2025'):
        reader_answer(D, b, 1, 'rung 5', 'A permit is no longer required', reasoning='The permit is repealed for all carry.')
        reader_answer(D, b, 2, 'rung 5', 'no longer required', reasoning='No permit is needed to carry.')
    st = lambda *a: run('bill_table.py', 'settle', T, *a, '--store', S, ok=False, env={'STAGE5_LESSONS_DIR': L})
    for b in ('XX-HB-1-2025', 'XX-HB-2-2025'):
        r = st(b, '--answer', 'readers agree: rung 5', '--by', 'readers', '--quotes', f'{D}/{b}', '--rung', '5', '--deciding-words', RD_TEXT[b][:12])
        assert r.returncode == 0, (r.stdout, r.stderr)
    assert not os.path.exists(f'{S5}/reader-overturns.tsv') and not os.listdir(L), 'a readers settle files nothing'
    r = st('XX-HB-2-2025', '--answer', 'Chris: rung 5 stands.', '--by', 'Chris Andrews'); assert r.returncode == 0, r.stderr
    assert not os.path.exists(f'{S5}/reader-overturns.tsv') and not os.listdir(L), 'confirming the readers files nothing'
    r = st('XX-HB-1-2025', '--answer', 'Chris: rung 4, the fee waiver decides.', '--by', 'Chris Andrews', '--rung', '4', '--deciding-words', RD_TEXT['XX-HB-1-2025'][:12])
    assert r.returncode == 0 and 'lesson filed' in r.stdout, (r.stdout, r.stderr)
    rows = list(csv.DictReader(open(f'{S5}/reader-overturns.tsv'), delimiter='\t'))
    assert len(rows) == 1 and (rows[0]['bill'], rows[0]['readers'], rows[0]['owner']) == ('XX-HB-1-2025', 'rung 5', 'rung 4'), rows
    assert rows[0]['reasoning_1'] == 'The permit is repealed for all carry.' and rows[0]['lesson'].endswith('.md'), rows
    fs = os.listdir(L); assert len(fs) == 1, fs
    txt = open(f'{L}/{fs[0]}').read()
    assert 'XX-HB-1-2025' in txt and 'The permit is repealed for all carry.' in txt and 'bill-reader-learning.md' in txt, txt
    assert 'Chris' not in txt and 'Andrews' not in txt, 'a lesson never names a person'


@check
def settle_by_checker_writes_checks(t):
    """Decision checker spec 4.5: `--by checker` settles with the gate record (`--checks <json>`) on the row."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t); D = f'{t}/run'; os.makedirs(f'{D}/XX-HB-1-2025')
    json.dump({'g0': 'agree', 'g1': 'pass', 'g2': 'pass', 'g3': 'agree'}, open(f'{D}/XX-HB-1-2025/checks.json', 'w'))
    r = run('bill_table.py', 'settle', T, 'XX-HB-1-2025', '--answer', 'checker: rung 5', '--by', 'checker', '--quotes', f'{D}/XX-HB-1-2025',
            '--checks', f'{D}/XX-HB-1-2025/checks.json', '--rung', '5', '--deciding-words', RD_TEXT['XX-HB-1-2025'][:12], '--store', S, ok=False)
    assert r.returncode == 0, (r.stdout, r.stderr)
    row = json.load(open(T))['bills']['XX-HB-1-2025']
    assert (row['settled_by'], row['rung'], row['flag'], row['checks']['g3']) == ('checker', 5, '', 'agree'), row


@check
def settle_by_checker_needs_checks(t):
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t); D = f'{t}/run'; os.makedirs(f'{D}/XX-HB-1-2025')
    before = open(T).read()
    r = run('bill_table.py', 'settle', T, 'XX-HB-1-2025', '--answer', 'checker: rung 3', '--by', 'checker', '--quotes', f'{D}/XX-HB-1-2025', '--store', S, ok=False)
    assert r.returncode == 2 and '--checks' in r.stdout and open(T).read() == before, r.stdout


def checker_row(t):
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t); D = f'{t}/run'; os.makedirs(f'{D}/XX-HB-1-2025')
    json.dump({'g1': 'pass'}, open(f'{D}/XX-HB-1-2025/checks.json', 'w'))
    run('bill_table.py', 'settle', T, 'XX-HB-1-2025', '--answer', 'checker: rung 5', '--by', 'checker', '--quotes', f'{D}/XX-HB-1-2025',
        '--checks', f'{D}/XX-HB-1-2025/checks.json', '--rung', '5', '--deciding-words', RD_TEXT['XX-HB-1-2025'][:12], '--store', S)
    return P, S, S5, T, R, D


@check
def reopen_restores_flag_and_history(t):
    """Spec 4.6: `reopen` puts a checker-settled bill back on the flag (its people held again), old values in history."""
    P, S, S5, T, R, D = checker_row(t)
    r = run('bill_table.py', 'reopen', T, 'XX-HB-1-2025', '--why', 'conflicts with ruling g.fees', '--by', 'checker', ok=False)
    assert r.returncode == 0, (r.stdout, r.stderr)
    row = json.load(open(T))['bills']['XX-HB-1-2025']
    assert row['flag'] == 'checker decision reopened: conflicts with ruling g.fees', row
    h = row['history'][-1]
    assert (h['rung'], h['settled_by'], h['checks']) == (5, 'checker', {'g1': 'pass'}) and 'replaced' in h, h
    assert 'settled_by' not in row and 'checks' not in row, row
    assert run('bill_table.py', 'check', T, '--store', S).returncode == 0


@check
def reopen_refuses_a_chris_row(t):
    """Review focus 5: reverse never reopens a row Chris has settled, nor one nobody settled by checker."""
    P, S, S5, T, R, D = checker_row(t)
    run('bill_table.py', 'settle', T, 'XX-HB-1-2025', '--answer', 'Chris: rung 5.', '--by', 'Chris Andrews', '--store', S)
    before = open(T).read()
    r = run('bill_table.py', 'reopen', T, 'XX-HB-1-2025', '--why', 'x', '--by', 'checker', ok=False)
    assert r.returncode == 2 and open(T).read() == before, r.stdout
    r = run('bill_table.py', 'reopen', T, 'XX-HB-3-2025', '--why', 'x', '--by', 'checker', ok=False)
    assert r.returncode == 2 and open(T).read() == before, r.stdout


@check
def chris_overturning_a_checker_row_files_a_lesson(t):
    """Spec 4.6: the overturn path fires for a checker-settled row as it does for readers."""
    P, S, S5, T, R, D = checker_row(t); L = f'{t}/lessons'; os.makedirs(L)
    for n in (1, 2): reader_answer(D, 'XX-HB-1-2025', n, 'rung 5', 'x', reasoning=f'REASON-{n}')
    r = run('bill_table.py', 'settle', T, 'XX-HB-1-2025', '--answer', 'Chris: rung 4.', '--by', 'Chris Andrews', '--rung', '4',
            '--deciding-words', RD_TEXT['XX-HB-1-2025'][:12], '--store', S, ok=False, env={'STAGE5_LESSONS_DIR': L})
    assert r.returncode == 0 and 'lesson filed' in r.stdout, (r.stdout, r.stderr)
    rows = list(csv.DictReader(open(f'{S5}/reader-overturns.tsv'), delimiter='\t'))
    assert len(rows) == 1 and rows[0]['reasoning_1'] == 'REASON-1', rows


def precedent_fixture(t, rows, rulings):
    """A rulings folder from {id: (status, topics, coder_line)} and a stage5 folder with bill-table-xx.json from
    {bill: (rung, settled_by)}."""
    RD, S5 = f'{t}/rulings', f'{t}/s5'; os.makedirs(RD); os.makedirs(S5)
    for rid, (status, topics, line) in rulings.items():
        open(f'{RD}/{rid}.md', 'w').write(f"---\nid: {rid}\nkind: ladder\nscope:\n  topics:\n" + ''.join(f'    - {x}\n' for x in topics)
                                          + f"coder_line: '{line}'\nstatus: {status}\nproposal:\n  readings:\n    - 'A: {line}'\n  cost: 'COST names XX-HB-99-2025'\n---\n- body\n")
    json.dump({'topic_key': 'tp', 'bills': {b: {'rung': r, 'why': 'w', 'flag': '', **({'settled_by': by} if by else {})} for b, (r, by) in rows.items()}},
              open(f'{S5}/bill-table-xx.json', 'w'))
    json.dump({'topic_key': 'tp', 'bills': {'XX-HB-50-2025': {'rung': 1}}}, open(f'{S5}/bill-table-xx.json.bak-old', 'w'))
    sys.path.insert(0, TOOLS); import importlib; pr = importlib.import_module('_precedent'); importlib.reload(pr); sys.path.remove(TOOLS)
    return pr, RD, S5


@check
def precedent_skips_the_reading_not_chosen(t):
    """Deferred minor m11 (2026-12-16), fixed 2026-12-18: a ruling's proposal can offer readings A and B; only the reading
    chosen (the recommendation, when the answer accepts it) names its examples. A bill named only in reading B was a
    precedent instance, so a ruling looked as if it covered both answers."""
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (3, None), 'XX-HB-2-2025': (None, None)}, {})
    open(f'{RD}/tp.two.md', 'w').write("---\nid: tp.two\nkind: ladder\nscope:\n  topics:\n    - tp\ncoder_line: 'A wait is rung 3.'\nstatus: active\n"
        "proposal:\n  readings:\n    - 'A: a wait is rung 3 (XX-HB-1-2025).'\n    - 'B: a wait is direction only (XX-HB-2-2025).'\n  recommend: A\n"
        "answer:\n  decision: accept\n---\n- body\n")
    ix = pr.Index(RD, S5, 'tp')
    assert ix.instances('tp.two') == {'XX-HB-1-2025': 'rung 3'}, ix.instances('tp.two')
    assert ix.g1('no-rung', [['tp.two'], ['tp.two']], 'XX-HB-9-2025')['result'] == 'conflict', 'reading B no longer backs no-rung'


@check
def precedent_conflict_fires(t):
    """Positive control (decision checker spec 4.2): a ruling names XX-HB-1-2025 (rung 3); a decision citing it at rung 4
    is a conflict; at rung 3 it passes. The count consulted is printed so a blind index cannot pass."""
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (3, None), 'XX-HB-2-2025': (None, None)},
                                   {'tp.fees': ('active', ['tp'], 'A fee rise is rung 3 (XX-HB-1-2025).')})
    I = pr.Index(RD, S5, 'tp')
    assert I.instances('tp.fees') == {'XX-HB-1-2025': 'rung 3'}, I.instances('tp.fees')
    bad = I.g1('rung 4', [['tp.fees'], ['tp.fees']], 'XX-HB-7-2025')
    assert bad['result'] == 'conflict' and bad['conflicts'] == ['tp.fees'] and bad['consulted'] == {'tp.fees': {'XX-HB-1-2025': 'rung 3'}}, bad
    assert I.g1('rung 3', [['tp.fees'], ['tp.fees']], 'XX-HB-7-2025')['result'] == 'pass'
    assert 'XX-HB-99-2025' not in json.dumps(I.instances('tp.fees')), 'cost text is not an instance'


@check
def precedent_ignores_scope_rulings(t):
    """Held rate, 2026-12-18: a `record-kind` (or `source`) ruling says which records count, not which rung, so the rungs
    of its example bills are incidental. On the replay, s5-main-subject held 5 right answers and caught none (measured for
    harm on the replay and the 12-17 live run: 5 right released, 0 wrong). Its mismatch is `scope`, not a conflict.
    Control: the same line as a `ladder` ruling still conflicts."""
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (3, None), 'XX-HB-2-2025': (None, None)},
                                   {'tp.main': ('active', ['tp'], 'A crime part is the main subject (XX-HB-1-2025).')})
    assert pr.Index(RD, S5, 'tp').g1('rung 4', [['tp.main'], ['tp.main']], 'XX-HB-7-2025')['result'] == 'conflict', 'control: a ladder ruling'
    for kind in ('record-kind', 'source'):
        f = f'{RD}/tp.main.md'; txt = re.sub(r'(?m)^kind: .*$', f'kind: {kind}', open(f).read()); assert f'kind: {kind}' in txt; open(f, 'w').write(txt)
        g = pr.Index(RD, S5, 'tp').g1('rung 4', [['tp.main'], ['tp.main']], 'XX-HB-7-2025')
        assert g['result'] == 'no-precedent' and g['conflicts'] == [] and g['scope'] == ['tp.main'], (kind, g)


@check
def precedent_set_membership_allows_two_rungs(t):
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (3, None), 'XX-HB-2-2025': (4, None)},
                                   {'tp.fee': ('active', ['tp'], 'Harder is rung 3 (XX-HB-1-2025); cheaper is rung 4 (XX-HB-2-2025).')})
    I = pr.Index(RD, S5, 'tp')
    for a, want in (('rung 3', 'pass'), ('rung 4', 'pass'), ('no-rung', 'conflict')):
        assert I.g1(a, [['tp.fee'], []], 'XX-HB-9-2025')['result'] == want, a


@check
def precedent_ruling_with_examples_on_and_off_the_ladder_does_not_hold(t):
    """Replay 2026-12-16: G1 held 34 right answers to catch 9 wrong; gun-policy.s5-two-way-bills alone held 9 right and
    caught 1. Its examples sit on a rung and on no rung: such a ruling decides each bill by its facts, so its example
    answers do not bound the answer. Its mismatch is recorded as `mixed`, not a conflict. A ruling whose examples are
    all on rungs (harder rung 3, cheaper rung 4) still conflicts with no-rung; a uniform one still conflicts."""
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (4, None), 'XX-HB-2-2025': (None, None), 'XX-HB-3-2025': (3, None)},
                                   {'tp.twoway': ('active', ['tp'], 'Parts in one direction: rung (XX-HB-1-2025); opposite parts: none (XX-HB-2-2025).'),
                                    'tp.fee': ('active', ['tp'], 'A fee rise is rung 3 (XX-HB-3-2025).')})
    I = pr.Index(RD, S5, 'tp')
    assert set(I.instances('tp.twoway').values()) == {'rung 4', 'no-rung'}, 'the tamper: examples on and off the ladder'
    r = I.g1('rung 3', [['tp.twoway'], ['tp.twoway']], 'XX-HB-9-2025')
    assert r['result'] != 'conflict' and r['conflicts'] == [] and r['mixed'] == ['tp.twoway'], r
    both = I.g1('rung 4', [['tp.twoway', 'tp.fee'], ['tp.twoway', 'tp.fee']], 'XX-HB-9-2025')
    assert both['result'] == 'conflict' and both['conflicts'] == ['tp.fee'], ('a uniform ruling still holds', both)
    assert I.g1('rung 3', [['tp.fee'], ['tp.fee']], 'XX-HB-9-2025')['result'] == 'pass'


@check
def precedent_skips_reader_and_checker_rows(t):
    """Spec 4.2: rows settled by readers or the checker never count as precedent; inactive or other-topic rulings neither."""
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (3, 'readers'), 'XX-HB-2-2025': (3, 'checker'), 'XX-HB-3-2025': (3, 'Chris Andrews')},
                                   {'tp.a': ('active', ['tp'], 'XX-HB-1-2025 and XX-HB-2-2025 and XX-HB-3-2025.'),
                                    'tp.old': ('superseded', ['tp'], 'XX-HB-3-2025.'), 'other.b': ('active', ['other'], 'XX-HB-3-2025.')})
    I = pr.Index(RD, S5, 'tp')
    assert I.instances('tp.a') == {'XX-HB-3-2025': 'rung 3'} and I.instances('tp.old') == {} and I.instances('other.b') == {}, I.instances('tp.a')


@check
def precedent_excluded_bill_is_no_precedent(t):
    """The replay removes the bill from the index: its own answer is never its precedent."""
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (3, None)}, {'tp.fees': ('active', ['tp'], 'XX-HB-1-2025.')})
    I = pr.Index(RD, S5, 'tp', exclude={'XX-HB-1-2025'})
    r = I.g1('rung 4', [['tp.fees'], ['tp.fees']], 'XX-HB-1-2025')
    assert r['result'] == 'no-precedent' and r['consulted'] == {'tp.fees': {}}, r
    assert I.g1('rung 4', [[], []], 'XX-HB-1-2025')['result'] == 'no-precedent', 'no ruling cited'


@check
def precedent_counts_examples_with_no_row(t):
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (3, None)}, {'tp.fees': ('active', ['tp'], 'XX-HB-1-2025 and YY-SB-4-2024.')})
    I = pr.Index(RD, S5, 'tp')
    assert I.missing == {'tp.fees': ['YY-SB-4-2024']}, I.missing


@check
def precedent_intersection_else_union(t):
    """The rulings both readers cite; when they share none, the union."""
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (3, None), 'XX-HB-2-2025': (4, None)},
                                   {'tp.a': ('active', ['tp'], 'XX-HB-1-2025.'), 'tp.b': ('active', ['tp'], 'XX-HB-2-2025.')})
    I = pr.Index(RD, S5, 'tp')
    assert I.g1('rung 4', [['tp.a', 'tp.b'], ['tp.b']], 'XX-HB-9-2025')['rulings'] == ['tp.b']
    assert I.g1('rung 4', [['tp.a'], ['tp.b']], 'XX-HB-9-2025')['result'] == 'conflict', 'union: tp.a conflicts'


class OrStub:
    """A local OpenRouter stand-in: answers each POST with the next reply in `replies` (a dict is sent as the model's
    message content in JSON; a str is sent as is), records each request body, and counts calls."""
    def __init__(self, replies):
        import http.server, threading
        stub = self; self.replies, self.bodies = list(replies), []
        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a): pass
            def do_POST(self):
                stub.bodies.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
                stub.auth = self.headers.get('Authorization')
                r = stub.replies.pop(0) if stub.replies else {'answer': 'no-rung'}
                status = 200
                if isinstance(r, int): status, body = r, b'{"error": "busy"}'
                else:
                    content = None if r is None else r if isinstance(r, str) else json.dumps(r)   # None: a reply with no text
                    mdl = (r.pop('_model', None) if isinstance(r, dict) else None) or stub.bodies[-1].get('model') or 'stub/model'   # echo the model asked
                    body = json.dumps({'model': mdl, 'choices': [{'message': {'content': content}, 'finish_reason': 'length' if r is None else 'stop'}],
                                       'usage': {'prompt_tokens': 1000, 'completion_tokens': 50}}).encode()
                self.send_response(status); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(body)
        self.srv = http.server.HTTPServer(('127.0.0.1', 0), H)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.url = f'http://127.0.0.1:{self.srv.server_port}/api/v1'
    def close(self): self.srv.shutdown()


def shadow_module():
    sys.path.insert(0, TOOLS); import importlib; m = importlib.import_module('shadow'); importlib.reload(m); sys.path.remove(TOOLS)
    return m


def panel_module():
    sys.path.insert(0, TOOLS); import importlib; m = importlib.import_module('_panel'); importlib.reload(m); sys.path.remove(TOOLS)
    return m


@check
def panel_settles_only_when_both_reads_and_twins_agree(t):
    """Audit and answer-review panel (spec 2026-12-17): a bill is decided only when the judge's two reads (opinions in
    opposite orders) agree and every identical-text twin agrees; '3' and 'rung 3' are one answer; a malformed or
    missing read is unsettled, never a crash (HI-SB-416-2023/2024 got rung 4 and no rung on the same words)."""
    m = panel_module()
    assert [m.norm(x) for x in ('3', 'rung 3', ' Rung 3 ', 'no rung', 'no-rung', 'banana', None, '9')] == ['rung 3', 'rung 3', 'rung 3', 'no-rung', 'no-rung', '', '', ''], 'rungs run 1 to 5'
    d = m.settle({'answer': '3'}, {'answer': 'rung 3'}); assert d['status'] == 'decided' and d['answer'] == 'rung 3', d
    d = m.settle({'answer': 'rung 3'}, {'answer': 'rung 4'}); assert d['status'] == 'unsettled' and d['answer'] is None and 'rung 3' in d['why'] and 'rung 4' in d['why'], d
    d = m.settle({'answer': 'rung 4'}, {'answer': '4'}, twins={'XX-HB-1-2024': 'no-rung'}); assert d['status'] == 'unsettled' and 'XX-HB-1-2024' in d['why'], d
    d = m.settle({'answer': 'rung 4'}, {'answer': '4'}, twins={'XX-HB-1-2024': '4'}); assert d['status'] == 'decided' and d['answer'] == 'rung 4', d
    for a, b in (({'answer': 'maybe'}, {'answer': 'maybe'}), ({}, {'answer': 'rung 2'}), (None, None)):
        d = m.settle(a, b); assert d['status'] == 'unsettled' and d['answer'] is None, (a, b, d)


@check
def panel_companies_and_g0_opinions(t):
    """Spec 2026-12-18: a company (the model id before '/') never both decides a G0 hold and checks or audits it; the
    judge's opinions on a G0 hold are reader 1, reader 2 (an abstain's reason included), then each deciding model."""
    m = panel_module(); ck = ck_module()
    assert m.company('deepseek/deepseek-v4-pro') == 'deepseek' and m.company('qwen') == 'qwen'
    assert m.clash(['deepseek/a', 'google/b'], ['qwen/x', 'deepseek/y']) == ['deepseek'] and m.clash(['a/x'], ['b/y']) == []
    taken = {m.company(x) for x in ck.AUDIT_MODELS + [ck._openrouter.MODEL]}
    assert m.DECISION_MODELS and not m.clash(m.DECISION_MODELS, sorted(taken)), (m.DECISION_MODELS, taken)
    ops = m.g0_opinions({'answers': ['ask-chris', 'rung 3'], 'reasoning': ['the text is unclear', 'sets a wait']},
                        {'deepseek/a': {'answer': 'rung 3', 'reasoning': 'r'}, 'google/b': {'answer': None, 'error': 'busy'}})
    assert ops == [('reader 1', 'ask-chris', 'the text is unclear'), ('reader 2', 'rung 3', 'sets a wait'),
                   ('outside model deepseek/a', 'rung 3', 'r'), ('outside model google/b', None, 'busy')], ops


PANEL_FL = ('XX-HB-2-2025', 'XX-HB-4-2025', 'XX-HB-5-2025', 'XX-HB-6-2025', 'XX-HB-7-2025')


def panel_run(t, decide_stub=({'bill': 'XX-HB-2-2025', 'answer': 'rung 3'},)):
    """A decided run: XX-HB-2 agree (rung 3), XX-HB-4 split, XX-HB-5 both cannot-read, XX-HB-6 abstain (ask-chris +
    cannot-read), XX-HB-7 abstain (ask-chris + rung 4). Due for the panel: 4, 6, 7."""
    P, S, S5, T, R, RD = checker_fixture(t, PANEL_FL); D = f'{t}/run'
    both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days')
    reader_answer(D, 'XX-HB-4-2025', 1, 'rung 2', 'A report', reasoning='A report is a study.'); reader_answer(D, 'XX-HB-4-2025', 2, 'no-rung', 'A report')
    both(D, 'XX-HB-5-2025', 'cannot-read')
    reader_answer(D, 'XX-HB-6-2025', 1, 'ask-chris', '', reasoning='No ruling names a study.'); reader_answer(D, 'XX-HB-6-2025', 2, 'cannot-read', '')
    reader_answer(D, 'XX-HB-7-2025', 1, 'ask-chris', '', reasoning='The old fee is not shown.'); reader_answer(D, 'XX-HB-7-2025', 2, 'rung 4', 'A study', reasoning='A cheaper renewal.')
    st = OrStub(list(decide_stub))
    try: p = checker_go(t, P, T, D, S, st, apply=False)
    finally: st.close()
    assert p.returncode == 0, (p.stdout, p.stderr)
    return P, S, S5, T, R, RD, D


def panel_go(P, D, S, st, *a):
    return run('checker.py', 'panel', *a, '--profile', P, '--dir', D, '--store', S, ok=False,
               env={'OPENROUTER_BASE_URL': st.url, 'OPENROUTER_API_KEY': 'sk-test'})


def panel_judges(D, answers, **extra):
    for b, (a1, a2) in answers.items():
        for n, a in ((1, a1), (2, a2)):
            json.dump({'answer': a, 'direction': 'loosening', 'decisive_clause': f'clause {b}', 'explanation': f'read {n} of {b}',
                       'why_not_others': 'w', 'rulings': ['tp.a'], 'proposed_rule': '', 'confidence': 'high', **extra},
                      open(f'{D}/panel/{b}/judge-{n}.json', 'w'))


@check
def panel_prepare_asks_only_abstain_and_split(t):
    """Spec 2026-12-18: `panel prepare` asks each deciding model about every abstain and split hold, never an agreed bill
    nor a both-cannot-read fault, and writes two Opus judge prompts a bill (opinions in opposite orders, the readers'
    reasoning included) and one wave jobs file. A second run asks nothing again."""
    P, S, S5, T, R, RD, D = panel_run(t)
    st = OrStub([{'answer': 'rung 2', 'reasoning': f'model says {i}'} for i in range(6)])
    try:
        p = panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a,google/b'); n1 = len(st.bodies)
        q = panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a,google/b')
    finally: st.close()
    assert p.returncode == 0 and q.returncode == 0, (p.stdout, p.stderr, q.stderr)
    assert n1 == 6 and len(st.bodies) == 6, ('3 bills x 2 models, then none again', n1, len(st.bodies))
    jobs = open(f'{D}/panel/jobs.tsv').read().splitlines()
    assert jobs[0] == 'name\tprompt_file\tmodel\ttools' and len(jobs) == 7 and all(l.endswith('\topus\tWrite') for l in jobs[1:]), jobs
    assert sorted(os.listdir(f'{D}/panel')) == ['XX-HB-4-2025', 'XX-HB-6-2025', 'XX-HB-7-2025', 'jobs.tsv'], os.listdir(f'{D}/panel')
    j1, j2 = (open(f'{D}/panel/XX-HB-7-2025/judge-{n}.md').read() for n in (1, 2))
    assert 'The old fee is not shown.' in j1 and 'A cheaper renewal.' in j1 and f'{D}/panel/XX-HB-7-2025/judge-1.json' in j1, j1
    assert j1.index('reader 1') < j1.index('outside model google/b') and j2.index('outside model google/b') < j2.index('reader 1')
    assert 'token' in p.stdout.lower(), 'the cost is stated before the calls'


@check
def panel_prepare_refuses_a_decision_company_that_is_g3_or_audit(t):
    """No company both decides a bill and checks (G3) or audits it: refused before any call, nothing written."""
    P, S, S5, T, R, RD, D = panel_run(t)
    st = OrStub([])
    try:
        for bad in ('qwen/foo', 'deepseek/a,openai/b'):
            p = panel_go(P, D, S, st, 'prepare', '--decision-models', bad)
            assert p.returncode == 2 and 'company' in p.stdout + p.stderr, (bad, p.stdout, p.stderr)
    finally: st.close()
    assert st.bodies == [] and not os.path.exists(f'{D}/panel'), 'nothing asked, nothing written'


@check
def panel_load_decides_on_two_agreeing_reads(t):
    """`panel load`: both judge reads agree -> D/<bill>/panel.json decided, with the judge's explanation, clause,
    rulings and every reader's and model's answer as positions; reads that differ -> unsettled; a bill without both
    reads gets no panel.json yet."""
    P, S, S5, T, R, RD, D = panel_run(t)
    st = OrStub([{'answer': 'rung 2', 'reasoning': 'm'} for _ in range(3)])
    try: assert panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a').returncode == 0
    finally: st.close()
    panel_judges(D, {'XX-HB-4-2025': ('rung 2', '2'), 'XX-HB-6-2025': ('rung 2', 'no-rung')})
    p = panel_go(P, D, S, st, 'load'); assert p.returncode == 0, (p.stdout, p.stderr)
    d4 = json.load(open(f'{D}/XX-HB-4-2025/panel.json'))
    assert d4['status'] == 'decided' and d4['answer'] == 'rung 2' and d4['explanation'] == 'read 1 of XX-HB-4-2025' and d4['decisive_clause'] == 'clause XX-HB-4-2025', d4
    assert d4['rulings'] == ['tp.a'] and d4['models'] == ['deepseek/a'] and d4['confidence'] == 'high', d4
    assert {(x['who'], x['answer']) for x in d4['positions']} == {('reader 1', 'rung 2'), ('reader 2', 'no-rung'), ('outside model deepseek/a', 'rung 2')}, d4['positions']
    d6 = json.load(open(f'{D}/XX-HB-6-2025/panel.json')); assert d6['status'] == 'unsettled' and d6['answer'] is None, d6
    assert not os.path.exists(f'{D}/XX-HB-7-2025/panel.json'), 'no reads yet: nothing written'


@check
def panel_load_unsettled_when_a_twin_in_force_disagrees(t):
    """A panel answer never contradicts an identical-text bill whose answer is in force (an unflagged row in any of the
    topic's tables), nor another panel bill of the run with the same text: such a bill loads unsettled, naming the twin."""
    P, S, S5, T, R, RD, D = panel_run(t)
    i7 = f'{S}/instruments/state-xx/XX-HB-7-2025.json'; d = json.load(open(i7)); d['operative_text'] = RD_TEXT['XX-HB-3-2025']; json.dump(d, open(i7, 'w'))
    st = OrStub([{'answer': 'rung 2', 'reasoning': 'm'} for _ in range(3)])
    try: assert panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a').returncode == 0
    finally: st.close()
    panel_judges(D, {'XX-HB-7-2025': ('rung 2', 'rung 2')})
    assert panel_go(P, D, S, st, 'load').returncode == 0
    d7 = json.load(open(f'{D}/XX-HB-7-2025/panel.json'))
    assert d7['status'] == 'unsettled' and 'XX-HB-3-2025' in d7['why'], d7   # XX-HB-3-2025 is unflagged at rung 3
    panel_judges(D, {'XX-HB-7-2025': ('rung 3', 'rung 3')}); os.remove(f'{D}/XX-HB-7-2025/panel.json')
    assert panel_go(P, D, S, st, 'load').returncode == 0
    assert json.load(open(f'{D}/XX-HB-7-2025/panel.json'))['status'] == 'decided', 'the same answer as the twin in force'


def panel_decided(t, judges, g3, model='stub/model', decide_args=(), **extra):
    """panel_run, then the panel for XX-HB-4/6/7 with `judges` {bill: (read 1, read 2)}, then decide again with G3
    answering `g3` (a list of replies, in decide's order). Returns (P, S, S5, T, R, RD, D, decide's process, stub)."""
    P, S, S5, T, R, RD, D = panel_run(t)
    st = OrStub([{'answer': 'rung 2', 'reasoning': 'm'} for _ in range(3)])
    try: assert panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a').returncode == 0
    finally: st.close()
    panel_judges(D, judges, **extra); assert panel_go(P, D, S, st, 'load').returncode == 0
    st = OrStub(list(g3))
    try: p = run('checker.py', 'decide', '--profile', P, '--table', T, '--dir', D, '--store', S, '--rulings', RD, '--model', model, *decide_args,
                 ok=False, env={'OPENROUTER_BASE_URL': st.url, 'OPENROUTER_API_KEY': 'sk-test'})
    finally: st.close()
    return P, S, S5, T, R, RD, D, p, st


@check
def decide_panel_answer_faces_g1_to_g3(t):
    """Spec 2026-12-18: a decided panel answer goes through G1 to G3 like a reader answer: applied when the third model
    gives the same answer, held at G3 when not. The decision line says decided_by panel, keeps the readers' g0, carries
    the panel's record, and is sampled (every panel bill is audited until the panel stratum's verdict passes)."""
    P, S, S5, T, R, RD, D, p, st = panel_decided(t, {'XX-HB-4-2025': ('rung 2', 'rung 2'), 'XX-HB-7-2025': ('rung 2', 'rung 2')},
                                                 [{'answer': 'rung 2'}, {'answer': 'rung 3'}])   # XX-HB-2 reuses its G3 answer
    assert p.returncode == 0, (p.stdout, p.stderr)
    dd = decisions(D); d4, d7 = dd['XX-HB-4-2025'], dd['XX-HB-7-2025']
    assert d4['result'] == 'apply' and d4['answer'] == 'rung 2' and d4['decided_by'] == 'panel' and d4['g0']['kind'] == 'split', d4
    assert d4['g0']['panel'] == 'decided' and d4['panel']['decisive_clause'] == 'clause XX-HB-4-2025' and d4['panel']['models'] == ['deepseek/a'], d4
    assert d4['sampled'] is True and d4['g3']['answer'] == 'rung 2', d4
    assert d7['result'] == 'hold' and d7['held_by'] == 'G3' and d7['g3']['answer'] == 'rung 3' and d7['decided_by'] == 'panel', d7
    assert dd['XX-HB-2-2025']['decided_by'] == 'readers' and dd['XX-HB-2-2025']['result'] == 'apply', dd['XX-HB-2-2025']


@check
def decide_panel_g1_reads_the_judge_rulings(t):
    """G1 on a panel answer reads the rulings the judge cites (the readers of a split or abstain cite none or the other
    way): a ruling naming XX-HB-3-2025 at rung 3, cited by the judge, holds a panel answer of rung 2 at G1."""
    os.makedirs(t); RDx = f'{t}/rulings'; os.makedirs(RDx)
    open(f'{RDx}/tp.wait.md', 'w').write("---\nid: tp.wait\nkind: ladder\nscope:\n  topics:\n    - tp\ncoder_line: 'A wait is rung 3 (XX-HB-3-2025).'\nstatus: active\n---\n")
    P, S, S5, T, R, RD, D, p, st = panel_decided(f'{t}/x', {'XX-HB-4-2025': ('rung 2', 'rung 2')}, [{'answer': 'rung 3'}], rulings=['tp.wait'])
    shutil.copy(f'{RDx}/tp.wait.md', f'{RD}/tp.wait.md')
    st = OrStub([{'answer': 'rung 3'}])
    try: p = checker_go(f'{t}/x', P, T, D, S, st, apply=False)
    finally: st.close()
    d4 = decisions(D)['XX-HB-4-2025']
    assert d4['held_by'] == 'G1' and d4['g1']['conflicts'] == ['tp.wait'] and d4['decided_by'] == 'panel', d4


@check
def decide_unsettled_panel_stays_g0(t):
    """An unsettled panel (judge reads differ) never gives an answer: the bill stays held at G0 with the panel's reason,
    and no gate after G0 runs (G3 not paid)."""
    P, S, S5, T, R, RD, D, p, st = panel_decided(t, {'XX-HB-6-2025': ('rung 2', 'rung 4')}, [{'answer': 'rung 3'}])
    d6 = decisions(D)['XX-HB-6-2025']
    assert d6['held_by'] == 'G0' and d6['answer'] is None and d6['g0']['panel'] == 'unsettled' and 'panel' in d6['why'] and 'disagree' in d6['why'], d6
    assert d6['g1'] is None and d6['g3'] is None and len(st.bodies) <= 1, (d6, len(st.bodies))


@check
def decide_panel_g3_company_clash_holds(t):
    """A panel bill whose third model is from a deciding company is held at G3 and never asked (no company both decides
    a bill and checks it); a reader-decided bill is asked as usual."""
    P, S, S5, T, R, RD, D, p, st = panel_decided(t, {'XX-HB-4-2025': ('rung 2', 'rung 2')}, [{'answer': 'rung 3'}, {'answer': 'rung 2'}], model='deepseek/x')
    d4 = decisions(D)['XX-HB-4-2025']
    assert d4['held_by'] == 'G3' and 'company' in d4['why'] and d4['tokens']['third'] == 0, d4
    assert [b['model'] for b in st.bodies] == ['deepseek/x'], 'only the reader-decided XX-HB-2-2025 was asked'


@check
def decide_marks_panel_due_never_for_cannot_read(t):
    """g0.panel: 'due' on an abstain or split hold with no panel result yet; never on a both-cannot-read fault."""
    P, S, S5, T, R, RD, D = panel_run(t); dd = decisions(D)
    assert {b: dd[b]['g0'].get('panel') for b in PANEL_FL} == {'XX-HB-2-2025': None, 'XX-HB-4-2025': 'due', 'XX-HB-5-2025': None,
                                                                'XX-HB-6-2025': 'due', 'XX-HB-7-2025': 'due'}, dd


def panel_applied(t, judge_rulings=(), reader_rulings=()):
    """XX-HB-4-2025 (a split) decided by the panel at rung 2 with the bill's own words as its clause, G3 agreeing, then
    applied (the fixture's profile is calibrated)."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-4-2025',)); D = f'{t}/run'
    reader_answer(D, 'XX-HB-4-2025', 1, 'rung 2', 'A report', rulings=reader_rulings); reader_answer(D, 'XX-HB-4-2025', 2, 'no-rung', 'A report', rulings=reader_rulings)
    st = OrStub([])
    try: assert checker_go(t, P, T, D, S, st, apply=False).returncode == 0
    finally: st.close()
    st = OrStub([{'answer': 'rung 2', 'reasoning': 'm'}])
    try: assert panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a').returncode == 0
    finally: st.close()
    panel_judges(D, {'XX-HB-4-2025': ('rung 2', 'rung 2')}, decisive_clause='A report on widgets is due', rulings=list(judge_rulings))
    assert panel_go(P, D, S, st, 'load').returncode == 0
    st = OrStub([{'answer': 'rung 2'}])
    try: p = checker_go(t, P, T, D, S, st, extra=('--spot-root', f'{t}/spot'))
    finally: st.close()
    assert p.returncode == 0, (p.stdout, p.stderr)
    return P, S, S5, T, R, RD, D


@check
def apply_panel_bill_settles_with_the_judge_clause(t):
    """Spec 2026-12-18: a panel-decided bill is settled with the judge's decisive clause as its deciding words (the
    readers' quotes may back another answer), and its row's checks say decided_by panel with the judge's rulings."""
    P, S, S5, T, R, RD, D = panel_applied(t, judge_rulings=('tp.a',))
    row = json.load(open(T))['bills']['XX-HB-4-2025']
    assert row.get('settled_by') == 'checker' and row['rung'] == 2 and not row['flag'].strip(), row
    assert row['deciding_words'] == 'A report on widgets is due', row['deciding_words']
    assert row['checks']['decided_by'] == 'panel' and row['checks']['panel']['rulings'] == ['tp.a'], row['checks']


WAIT_RULING = "---\nid: tp.wait\nkind: ladder\nscope:\n  topics:\n    - tp\ncoder_line: 'A wait is rung 3 (XX-HB-3-2025).'\nstatus: active\n---\n"


@check
def reverse_reopens_a_panel_row_on_the_judge_rulings(t):
    """`reverse` re-checks a panel-settled row against the rulings the judge cited, not the readers' (a split's readers
    cite none or the other way): a ruling the judge cited that now names another rung reopens it; the same ruling cited
    only by the readers of a panel row does not."""
    P, S, S5, T, R, RD, D = panel_applied(t, judge_rulings=('tp.wait',))
    open(f'{RD}/tp.wait.md', 'w').write(WAIT_RULING)
    p = run('checker.py', 'reverse', '--profile', P, '--rulings', RD, ok=False); assert p.returncode == 0, (p.stdout, p.stderr)
    row = json.load(open(T))['bills']['XX-HB-4-2025']; assert 'reopened XX-HB-4-2025' in p.stdout and row['flag'].strip(), (p.stdout, row)
    P, S, S5, T, R, RD, D = panel_applied(f'{t}/r', reader_rulings=('tp.wait',))
    open(f'{RD}/tp.wait.md', 'w').write(WAIT_RULING)
    p = run('checker.py', 'reverse', '--profile', P, '--rulings', RD, ok=False); assert p.returncode == 0, (p.stdout, p.stderr)
    assert 'reopened' not in p.stdout and json.load(open(T))['bills']['XX-HB-4-2025'].get('settled_by') == 'checker', p.stdout


def ledger_stratum(X):
    return {e['bill']: e.get('stratum') for e in (json.loads(l) for l in open(f'{X}/ledger.jsonl')) if e['kind'] == 'seal'}


@check
def seal_panel_bills_under_their_own_stratum(t):
    """Spec 2026-12-18: a panel-decided bill is sealed in its own stratum: `before-switch-panel` in a record-only run,
    `panel` when applied after the switch, and always sealed (every panel bill is audited until its verdict passes)."""
    P, S, S5, T, R, RD, D, p, st = panel_decided(t, {'XX-HB-4-2025': ('rung 2', 'rung 2')}, [{'answer': 'rung 2'}])
    assert decisions(D)['XX-HB-4-2025']['result'] == 'apply', decisions(D)['XX-HB-4-2025']
    q = run('checker.py', 'spot', 'seal', '--profile', P, '--dir', D, '--spot-root', f'{t}/spot', ok=False); assert q.returncode == 0, (q.stdout, q.stderr)
    assert ledger_stratum(f'{t}/spot') == {'XX-HB-2-2025': 'before-switch', 'XX-HB-4-2025': 'before-switch-panel'}, ledger_stratum(f'{t}/spot')
    P, S, S5, T, R, RD, D = panel_applied(f'{t}/a')
    assert ledger_stratum(f'{t}/a/spot') == {'XX-HB-4-2025': 'panel'}, ledger_stratum(f'{t}/a/spot')


def audit_folder(t):
    P, S, S5, T, R, D, p = spot_applied(t, ()); X = f'{t}/spot'; sh = shadow_module()
    os.makedirs(X, exist_ok=True); ex = json.load(open(f'{X}/exam.json')) if os.path.exists(f'{X}/exam.json') else {'topic_key': 'tp', 'checkpoint_examined': 20}
    json.dump({**ex, 'truth': 'audit', 'audit_models': ['openai/gpt-6.2-sol']}, open(f'{X}/exam.json', 'w'))
    def seal(b, checker, audit, stratum):
        os.makedirs(f'{X}/sealed/{b}'); json.dump({'answer': checker, 'result': 'apply', 'decided_by': 'panel' if 'panel' in stratum else 'readers'}, open(f'{X}/sealed/{b}/decision.json', 'w'))
        sh.append(X, {'kind': 'seal', 'bill': b, 'stratum': stratum, 'files': {}})
        sh.append(X, {'kind': 'audit', 'bill': b, 'answer': audit, 'status': 'decided', 'why': 'w'})
    return P, T, X, seal


@check
def held_audit_seals_held_answers_by_gate_in_a_folder_of_its_own(t):
    """2026-12-18 (measure the holds): `spot seal-held` seals each held decision that has an answer, as stratum
    held-<gate>, in a held-audit folder (exam.json held: true); a hold without an answer (cannot-read, an unsettled
    split) and every applied bill are left out. The pass folder's `seal` and `score` refuse a held folder, and
    `seal-held` refuses a pass folder, so the two measurements never mix."""
    P, S, S5, T, R, D, p = spot_applied(t, ())
    both(D, 'XX-HB-7-2025', 'rung 2', 'A study is ordered')
    for f in ('reader-1.md', 'reader-2.md'): shutil.copy(f'{D}/XX-HB-2-2025/{f}', f'{D}/XX-HB-7-2025/{f}')   # sealable, so only the rule leaves it out
    lines = {'XX-HB-7-2025': {'bill': 'XX-HB-7-2025', 'answer': 'rung 2', 'result': 'apply', 'held_by': None, 'g0': {'kind': 'agree'}},
             'XX-HB-2-2025': {'bill': 'XX-HB-2-2025', 'answer': 'rung 3', 'result': 'hold', 'held_by': 'G1', 'decided_by': 'panel', 'g0': {'kind': 'abstain'}},
             'XX-HB-6-2025': {'bill': 'XX-HB-6-2025', 'answer': None, 'result': 'hold', 'held_by': 'G0', 'g0': {'kind': 'split'}}}
    open(f'{D}/decisions.jsonl', 'w').write(''.join(json.dumps(v) + '\n' for v in lines.values()))
    H = f'{t}/held'
    q = run('checker.py', 'spot', 'seal-held', '--profile', P, '--dir', D, '--spot-root', H, ok=False); assert q.returncode == 0, (q.stdout, q.stderr)
    assert ledger_stratum(H) == {'XX-HB-2-2025': 'held-G1'}, ledger_stratum(H)
    assert json.load(open(f'{H}/exam.json')).get('held') is True and json.load(open(f'{H}/sealed/XX-HB-2-2025/decision.json'))['answer'] == 'rung 3'
    for args in (('seal', '--dir', D), ('score', '--tables', T)):
        q = run('checker.py', 'spot', *args, '--profile', P, '--spot-root', H, ok=False)
        assert q.returncode == 2 and 'held-audit folder' in q.stderr, (args, q.stdout, q.stderr)
    X = f'{t}/pass'; os.makedirs(X); shadow_module().append(X, {'kind': 'seal', 'bill': 'XX-HB-9-2025', 'stratum': 'before-switch', 'files': {}})
    q = run('checker.py', 'spot', 'seal-held', '--profile', P, '--dir', D, '--spot-root', X, ok=False)
    assert q.returncode == 2 and 'not a held-audit folder' in q.stderr, (q.stdout, q.stderr)


@check
def score_held_counts_each_gates_holds_against_the_audit(t):
    """`spot score-held`: per gate and route, a hold whose answer the audit reads otherwise stopped a wrong answer, one
    the audit reads the same held a right answer, an unsettled audit is counted apart; nothing is written to the
    pass folder's answered/misses files. The count line names every bill (rows scanned, not only hits)."""
    P, T, X, seal = audit_folder(t)
    ex = json.load(open(f'{X}/exam.json')); json.dump({**ex, 'held': True}, open(f'{X}/exam.json', 'w'))
    seal('XX-HB-201-2025', 'rung 3', 'rung 4', 'held-G1'); seal('XX-HB-202-2025', 'rung 3', 'rung 3', 'held-G1')
    seal('XX-HB-203-2025', 'no-rung', 'no-rung', 'held-G3')
    os.makedirs(f'{X}/sealed/XX-HB-204-2025'); json.dump({'answer': 'rung 2', 'result': 'hold', 'decided_by': 'panel'}, open(f'{X}/sealed/XX-HB-204-2025/decision.json', 'w'))
    sh = shadow_module(); sh.append(X, {'kind': 'seal', 'bill': 'XX-HB-204-2025', 'stratum': 'held-G3', 'files': {}})
    sh.append(X, {'kind': 'audit', 'bill': 'XX-HB-204-2025', 'answer': None, 'status': 'unsettled', 'why': 'w'})
    q = run('checker.py', 'spot', 'score-held', '--profile', P, '--spot-root', X, ok=False); assert q.returncode == 0, (q.stdout, q.stderr)
    assert 'G1 readers: 2 held: 1 stopped a wrong answer, 1 held a right answer, 0 unsettled' in q.stdout, q.stdout
    assert 'G3 readers: 1 held: 0 stopped a wrong answer, 1 held a right answer, 0 unsettled' in q.stdout, q.stdout
    assert 'G3 panel: 1 held: 0 stopped a wrong answer, 0 held a right answer, 1 unsettled' in q.stdout, q.stdout
    assert 'XX-HB-201-2025 G1 readers rung 3 audit rung 4: stopped a wrong answer' in q.stdout, q.stdout
    assert not os.path.exists(f'{X}/misses.tsv') and not os.path.exists(f'{X}/answered.tsv'), os.listdir(X)
    os.remove(f'{X}/exam.json'); json.dump({**ex}, open(f'{X}/exam.json', 'w'))
    q = run('checker.py', 'spot', 'score-held', '--profile', P, '--spot-root', X, ok=False)
    assert q.returncode == 2 and 'not a held-audit folder' in q.stderr, (q.stdout, q.stderr)


@check
def score_reports_panel_apart_and_verdicts_from_panel_only(t):
    """The panel stratum is scored on its own line, its verdict recorded once at 20 `panel` audits (19 to pass) with
    stratum panel; `before-switch-panel` audits never count toward it, and the readers' verdict is untouched."""
    P, T, X, seal = audit_folder(t)
    for i in range(3): seal(f'XX-HB-{300 + i}-2025', 'rung 3', 'rung 4', 'before-switch-panel')
    for i in range(20): seal(f'XX-HB-{200 + i}-2025', 'rung 3', 'rung 3', 'panel')
    q = run('checker.py', 'spot', 'score', '--profile', P, '--spot-root', X, '--tables', T, ok=False)
    assert 'panel: 20/20 right' in q.stdout and 'before-switch-panel: 0/3 right' in q.stdout, q.stdout
    v = [e for e in (json.loads(l) for l in open(f'{X}/ledger.jsonl')) if e['kind'] == 'checker-verdict']
    assert [(e.get('stratum'), e['verdict'], e['right']) for e in v] == [('panel', 'PASSED', 20)], v
    assert 'PANEL VERDICT' in q.stdout and 'no verdict yet: 0 of 20 live' in q.stdout, q.stdout
    assert len(open(f'{X}/answered-panel.tsv').read().splitlines()) == 21 and len(open(f'{X}/answered.tsv').read().splitlines()) == 1
    m = {r['bill']: r for r in csv.DictReader(open(f'{X}/misses.tsv'), delimiter='\t')}
    assert {r['route'] for r in m.values()} == {'panel'} and len(m) == 3, m


@check
def panel_misses_brake_only_panel_bills(t):
    """Two open panel misses in the last 20 brake the panel route only: apply holds the panel bill (brake) and settles
    the reader-decided bill; two open reader misses brake readers only."""
    ck = ck_module()
    P, T, X, seal = audit_folder(t)
    for i in range(2): seal(f'XX-HB-{200 + i}-2025', 'rung 3', 'rung 4', 'panel')
    run('checker.py', 'spot', 'score', '--profile', P, '--spot-root', X, '--tables', T, ok=False)
    assert ck.brake(X, 'panel') and not ck.brake(X), (ck.brake(X, 'panel'), ck.brake(X))
    P, S, S5, T, R, RD, D, p, st = panel_decided(f'{t}/b', {'XX-HB-4-2025': ('rung 2', 'rung 2')}, [{'answer': 'rung 2'}])
    shutil.copytree(X, f'{t}/b/spot')
    q = run('checker.py', 'apply', '--profile', P, '--table', T, '--dir', D, '--store', S, '--rulings', RD, '--spot-root', f'{t}/b/spot', ok=False)
    B = json.load(open(T))['bills']
    assert B['XX-HB-2-2025'].get('settled_by') == 'checker', (q.stdout, q.stderr, B['XX-HB-2-2025'])
    assert 'settled_by' not in B['XX-HB-4-2025'] and B['XX-HB-4-2025']['checker']['held'] == 'brake', (q.stdout, B['XX-HB-4-2025'])


@check
def the_audit_refuses_a_company_that_decided_the_bill(t):
    """No company both decides a bill and audits it: a sealed panel decision whose deciding models include an audit
    company is refused before the audit asks anyone."""
    ck = ck_module(); X = f'{t}/spot'; os.makedirs(f'{X}/sealed/XX-HB-4-2025')
    ck.audit_exam(X, 'tp')
    json.dump({'bill': 'XX-HB-4-2025', 'answer': 'rung 2', 'decided_by': 'panel', 'panel': {'models': ['x-ai/some-model']}, 'g3': {'model_asked': 'qwen/qwen4-max'}},
              open(f'{X}/sealed/XX-HB-4-2025/decision.json', 'w'))
    import io, contextlib
    err = io.StringIO()
    try:
        with contextlib.redirect_stderr(err): ck.audit_exam(X, 'tp')
        raise AssertionError('an audit company decided a sealed bill: refused')
    except SystemExit: pass
    assert 'x-ai' in err.getvalue() and 'decided' in err.getvalue(), err.getvalue()


@check
def canary_panel_route_is_counted_apart(t):
    """Spec 2026-12-18: a canary the readers split or abstained on takes the panel route like any bill; its ledger line,
    canaries.tsv row and miss carry route panel, and two panel canary misses brake the panel route only."""
    ck = ck_module()
    e = ck.canary_entry('A', 'wrong', '/r/live-1', {'decided_by': 'panel', 'result': 'apply'})
    assert e == {'kind': 'canary', 'bill': 'A', 'run': 'live-1', 'dir': '/r/live-1', 'result': 'wrong', 'route': 'panel'}, e
    assert ck.canary_entry('B', 'right', '/r/live-1', {'result': 'apply'})['route'] == 'readers'
    assert ck.canary_entry('C', 'waiting', '/r/live-1', None)['route'] == 'readers'
    X = f'{t}/spot'; os.makedirs(X)
    ck.write_canaries(X, [{'bill': 'P1', 'at': '2026-12-01', 'result': 'wrong', 'route': 'panel'}, {'bill': 'P2', 'at': '2026-12-02', 'result': 'wrong', 'route': 'panel'},
                          {'bill': 'R1', 'at': '2026-12-03', 'result': 'right'}])
    assert open(f'{X}/canaries.tsv').read().splitlines()[0] == 'bill\tat\tresult\troute', open(f'{X}/canaries.tsv').read()
    assert ck.brake(X, 'panel') and 'P1' in ck.brake(X, 'panel') and ck.brake(X) is None, (ck.brake(X, 'panel'), ck.brake(X))


@check
def decide_panel_sampling_drops_to_one_in_ten_after_a_passed_verdict(t):
    """Final review I1: after the panel stratum's verdict PASSED, a panel bill is sampled like a reader bill (1 in 10 by
    seed), not never: the spot-check keeps feeding the panel brake."""
    ck = ck_module(); sh = shadow_module()
    P, S, S5, T, R, RD, D, p, st = panel_decided(t, {'XX-HB-4-2025': ('rung 2', 'rung 2')}, [{'answer': 'rung 2'}])
    X = f'{t}/bill-reader-calibration/shadow/tp-checker'; os.makedirs(X)   # the spot root of a profile whose research is <t>/research
    sh.append(X, {'kind': 'checker-verdict', 'stratum': 'panel', 'verdict': 'PASSED', 'right': 20, 'bills': []})
    go = lambda seed: run('checker.py', 'decide', '--profile', P, '--table', T, '--dir', D, '--store', S, '--rulings', RD, '--model', 'stub/model',
                          '--seed', str(seed), '--no-third', ok=False)
    q = go(next(n for n in range(100000) if ck.sampled(n, 'XX-HB-4-2025')))
    assert decisions(D)['XX-HB-4-2025']['sampled'] is True, ('sampled by seed after PASSED, as a reader bill', q.stdout, q.stderr)
    q = go(next(n for n in range(100000) if not ck.sampled(n, 'XX-HB-4-2025')))
    assert decisions(D)['XX-HB-4-2025']['sampled'] is False, (q.stdout, decisions(D)['XX-HB-4-2025'])


@check
def panel_load_compares_reader_decided_twins_in_the_run(t):
    """Final review I2 (the HI-SB-416 case): a bill with the same text that the readers decided in this run, still
    flagged (record-only, or not yet applied), makes a panel answer that disagrees with it load unsettled."""
    P, S, S5, T, R, RD, D = panel_run(t)   # XX-HB-2-2025: readers agree rung 3, still flagged
    i7 = f'{S}/instruments/state-xx/XX-HB-7-2025.json'; d = json.load(open(i7)); d['operative_text'] = RD_TEXT['XX-HB-2-2025']; json.dump(d, open(i7, 'w'))
    st = OrStub([{'answer': 'rung 2', 'reasoning': 'm'} for _ in range(3)])
    try: assert panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a').returncode == 0
    finally: st.close()
    panel_judges(D, {'XX-HB-7-2025': ('rung 2', 'rung 2')}); assert panel_go(P, D, S, st, 'load').returncode == 0
    d7 = json.load(open(f'{D}/XX-HB-7-2025/panel.json')); assert d7['status'] == 'unsettled' and 'XX-HB-2-2025' in d7['why'], d7


@check
def panel_load_in_a_replay_or_canary_run_never_reads_twins_in_force(t):
    """Final review I3: a canary or replay run (exam.json beside its run folder) must not be checked against identical-text
    rows in force: they carry the known answer, so a wrong panel answer would load unsettled (held) instead of being
    scored wrong."""
    P, S, S5, T, R, RD, D = panel_run(t)
    json.dump({'kind': 'canary', 'bills': ['XX-HB-7-2025']}, open(f'{t}/exam.json', 'w'))   # D = <t>/run
    i7 = f'{S}/instruments/state-xx/XX-HB-7-2025.json'; d = json.load(open(i7)); d['operative_text'] = RD_TEXT['XX-HB-3-2025']; json.dump(d, open(i7, 'w'))
    st = OrStub([{'answer': 'rung 2', 'reasoning': 'm'} for _ in range(3)])
    try: assert panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a').returncode == 0
    finally: st.close()
    panel_judges(D, {'XX-HB-7-2025': ('rung 2', 'rung 2')}); assert panel_go(P, D, S, st, 'load').returncode == 0
    d7 = json.load(open(f'{D}/XX-HB-7-2025/panel.json')); assert d7['status'] == 'decided' and d7['answer'] == 'rung 2', d7


@check
def a_stale_panel_result_is_never_used(t):
    """Final review I4 (as m7 for G3): panel.json records the reader prompt and the readers' answers it was made from;
    after reader-1.md is rebuilt, or the readers answer again, decide treats the bill as due again, and prepare asks
    the panel afresh."""
    P, S, S5, T, R, RD, D, p, st = panel_decided(t, {'XX-HB-4-2025': ('rung 2', 'rung 2')}, [{'answer': 'rung 2'}])
    assert decisions(D)['XX-HB-4-2025']['decided_by'] == 'panel'
    open(f'{D}/XX-HB-4-2025/reader-1.md', 'a').write('\n<!-- text fixed -->\n')
    go = lambda: run('checker.py', 'decide', '--profile', P, '--table', T, '--dir', D, '--store', S, '--rulings', RD, '--model', 'stub/model', '--no-third', ok=False)
    go(); d4 = decisions(D)['XX-HB-4-2025']
    assert d4['held_by'] == 'G0' and d4['g0']['panel'] == 'due' and d4['decided_by'] == 'readers', d4
    st = OrStub([{'answer': 'rung 2', 'reasoning': 'again'}])
    try: q = panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a')
    finally: st.close()
    assert q.returncode == 0 and len(st.bodies) == 1 and 'panel4-' not in open(f'{D}/panel/jobs.tsv').read(), (q.stdout, len(st.bodies))
    assert 'panel1-XX-HB-4-2025' in open(f'{D}/panel/jobs.tsv').read() and not os.path.exists(f'{D}/panel/XX-HB-4-2025/judge-1.json'), 'old judge reads moved aside'


@check
def panel_prepare_waits_for_every_deciding_model(t):
    """Final review M6 (re-graded): a deciding model that errored writes no judge prompt for the bill (the judge would
    decide on the two Opus readers alone while the record names the model); the next prepare asks it again."""
    P, S, S5, T, R, RD, D = panel_run(t)
    st = OrStub([400, {'answer': 'rung 2'}, {'answer': 'rung 2'}])   # XX-HB-4: an error; 6 and 7 answer
    try: p = panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a')
    finally: st.close()
    jobs = open(f'{D}/panel/jobs.tsv').read()
    assert 'XX-HB-4-2025' not in jobs and 'panel1-XX-HB-6-2025' in jobs and not os.path.exists(f'{D}/panel/XX-HB-4-2025/judge-1.md'), (p.stdout, jobs)
    assert 'XX-HB-4-2025' in p.stdout and 'deepseek/a' in p.stdout, p.stdout
    st = OrStub([{'answer': 'rung 2'}])
    try: assert panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a').returncode == 0
    finally: st.close()
    assert len(st.bodies) == 1 and 'panel1-XX-HB-4-2025' in open(f'{D}/panel/jobs.tsv').read()


@check
def panel_judge_prompt_lists_opinions_in_either_order_and_names_its_file(t):
    m = panel_module()
    base = '# Read one bill\n\nThe bill text.\n\n## Your output\n\nWrite reader.json'
    ops = [('outside model a/x', 'rung 3', 'argument A'), ('outside model b/y', 'no-rung', 'argument B')]
    p, q = m.judge_prompt(base, ops, '/o/judge-1.json'), m.judge_prompt(base, ops, '/o/judge-2.json', reverse=True)
    assert 'Write reader.json' not in p and 'The bill text.' in p and '/o/judge-1.json' in p and '"answer"' in p, p
    assert p.index('argument A') < p.index('argument B') and q.index('argument B') < q.index('argument A'), 'the second read sees the opinions reversed'


@check
def panel_ask_all_reads_each_model_through_the_stub(t):
    """One call per model; a model whose reply has no text keeps an error and the others still answer."""
    m = panel_module(); ok = {'bill': 'XX-HB-1-2025', 'answer': 'rung 3', 'reasoning': 'r'}
    st = OrStub([ok, None, ok])
    try: r = m.ask_all('P\n## Your output\nx', ['a/x', 'b/y', 'c/z'], 'sk-or-SENTINEL', seed=1, base=st.url, bill='XX-HB-1-2025', wait=0)
    finally: st.close()
    assert len(st.bodies) == 3 and [b['model'] for b in st.bodies] == ['a/x', 'b/y', 'c/z'], st.bodies
    assert r['a/x']['answer'] == 'rung 3' and r['c/z']['answer'] == 'rung 3' and r['b/y'].get('error') and not r['b/y'].get('answer'), r


def or_module():
    sys.path.insert(0, TOOLS); import importlib; m = importlib.import_module('_openrouter'); importlib.reload(m); sys.path.remove(TOOLS)
    return m


@check
def third_model_good_reply(t):
    """Decision checker spec 4.4: one call, temperature 0, the seed, a JSON schema; the answer and token use come back."""
    m = or_module(); st = OrStub([{'bill': 'XX-HB-1-2025', 'answer': 'rung 3', 'quote': 'q', 'rulings': ['a'], 'reasoning': 'r'}])
    try: r = m.ask('PROMPT', 'stub/model', 7, 'sk-SECRET', base=st.url, bill='XX-HB-1-2025', rungs=5)
    finally: st.close()
    assert (r['answer'], r['rulings'], r['error'], r['usage']) == ('rung 3', ['a'], None, {'prompt_tokens': 1000, 'completion_tokens': 50}), r
    b = st.bodies[0]
    assert b['model'] == 'stub/model' and b['temperature'] == 0 and b['seed'] == 7 and b['messages'][0]['content'] == 'PROMPT', b
    assert b['max_tokens'] == 16000, 'an uncapped reply makes OpenRouter reserve its whole cost: HTTP 402 on a $5 key (2026-12-16)'
    assert b['response_format']['type'] == 'json_schema' and st.auth == 'Bearer sk-SECRET', b


@check
def third_model_reply_without_text_is_an_error(t):
    """Bake-off 2026-12-16: deepseek-v4.1-flash sent a message whose content was null (its whole budget spent on
    reasoning) and the run crashed in json.loads. A reply with no text is an error that names the finish reason, so the
    checker holds and the bake-off asks again; tokens are still counted."""
    m = or_module(); st = OrStub([None])
    try: r = m.ask('P', 'stub/model', 1, 'k', base=st.url, bill='XX-HB-1-2025', rungs=5, wait=0)
    finally: st.close()
    assert r['answer'] is None and r['error'] and 'no text' in r['error'] and 'length' in r['error'], r
    assert r['usage'] == {'prompt_tokens': 1000, 'completion_tokens': 50}, r


@check
def third_model_bad_reply_is_a_hold(t):
    """Review focus 2: prose around the JSON is read; an answer outside the list, or no JSON, is an error (the checker
    holds); a 503 is retried once, then an error."""
    m = or_module()
    st = OrStub(['Here you go:\n```json\n{"bill": "XX-HB-1-2025", "answer": "no-rung", "quote": "", "rulings": [], "reasoning": "r"}\n```',
                 {'bill': 'XX-HB-1-2025', 'answer': 'rung 9', 'quote': '', 'rulings': [], 'reasoning': ''}, 'no json at all', 503, 503])
    try:
        ask = lambda: m.ask('P', 'stub/model', 1, 'k', base=st.url, bill='XX-HB-1-2025', rungs=5, wait=0)
        a, b, c, d = ask(), ask(), ask(), ask()
    finally: st.close()
    assert a['answer'] == 'no-rung' and a['error'] is None, a
    assert b['answer'] is None and 'rung 9' in b['error'], b
    assert c['answer'] is None and c['error'], c
    assert d['answer'] is None and '503' in d['error'] and len(st.bodies) == 5, (d, len(st.bodies))


@check
def third_model_key_never_printed(t):
    """The key comes from OPENROUTER_API_KEY or backend/.env and is never in what the tool prints or returns."""
    m = or_module(); env = f'{t}/.env'; os.makedirs(t); open(env, 'w').write('OTHER=1\nOPENROUTER_API_KEY=sk-or-SENTINEL\n')
    assert m.key(env_file=env, environ={}) == 'sk-or-SENTINEL'
    assert m.key(env_file=env, environ={'OPENROUTER_API_KEY': 'sk-env'}) == 'sk-env'
    st = OrStub([500, 500])
    try: r = m.ask('P', 'stub/model', 1, 'sk-or-SENTINEL', base=st.url, bill='XX-HB-1-2025', rungs=5, wait=0)
    finally: st.close()
    assert 'SENTINEL' not in json.dumps(r), r
    try: m.key(env_file=f'{t}/none', environ={}); assert False, 'no key: refused'
    except m.NoKey as e: assert 'SENTINEL' not in str(e)


@check
def for_third_keeps_blindness(t):
    """for_third replaces the output section (no file path to write) and keeps everything above it."""
    m = or_module()
    md = '# Read\n\n## The bill\n\nBODY\n\n## Your output\n\nWrite one file, `/tmp/x/reader-1.json`, and nothing else:\n\n```json\n{"bill": "B"}\n```\n'
    out = m.for_third(md)
    assert 'BODY' in out and 'reader-1.json' not in out and 'Write one file' not in out and 'only the JSON object' in out, out
    try: m.for_third('# no output section'); assert False
    except ValueError: pass


def checker_fixture(t, flagged, calibrated=True):
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t, flagged=flagged)
    json.dump({**json.load(open(P)), 'sides': '1,2,3/4,5', 'bill_readers_calibrated': calibrated}, open(P, 'w'))
    RD = f'{t}/rulings'; os.makedirs(RD)
    return P, S, S5, T, R, RD


def checker_go(t, P, T, D, S, st, apply=True, extra=()):
    """decide (then apply) with the OpenRouter stand-in and the fixture's rulings folder."""
    env = {'OPENROUTER_BASE_URL': st.url, 'OPENROUTER_API_KEY': 'sk-test'}
    RD = f'{t}/rulings'; os.makedirs(RD, exist_ok=True)
    run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, ok=False)   # reader-1.md, as a real run has
    p = run('checker.py', 'decide', '--profile', P, '--table', T, '--dir', D, '--store', S, '--rulings', RD, '--model', 'stub/model', *extra, ok=False, env=env)
    if not apply or p.returncode == 2: return p
    spot = [x for i, x in enumerate(extra) if x == '--spot-root' or (i and extra[i - 1] == '--spot-root')] or ['--spot-root', f'{t}/spot']
    q = run('checker.py', 'apply', '--profile', P, '--table', T, '--dir', D, '--store', S, '--rulings', RD, *spot, ok=False, env=env)
    q.stdout = p.stdout + q.stdout; q.stderr = p.stderr + q.stderr
    return q


def decisions(D): return {d['bill']: d for d in map(json.loads, open(f'{D}/decisions.jsonl'))}


def both(D, b, a, quote='', **kw):
    for n in (1, 2): reader_answer(D, b, n, a, quote, **kw)


@check
def checker_all_pass_applies(t):
    """Decision checker spec 4.5: readers agree, no precedent against, no impact sign, the third model agrees: applied
    with --by checker and the gate record on the row."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025', 'XX-HB-6-2025'))
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days'); both(D, 'XX-HB-6-2025', 'rung 2', 'A study is ordered')
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}, {'bill': 'XX-HB-6-2025', 'answer': 'rung 2'}])
    try: p = checker_go(t, P, T, D, S, st)
    finally: st.close()
    assert p.returncode == 0, (p.stdout, p.stderr)
    B = json.load(open(T))['bills']
    for b, r in (('XX-HB-2-2025', 3), ('XX-HB-6-2025', 2)):
        assert (B[b]['settled_by'], B[b]['rung'], B[b]['flag']) == ('checker', r, ''), B[b]
        assert B[b]['checks']['g3']['answer'] == f'rung {r}' and B[b]['checks']['g1']['result'] == 'no-precedent', B[b]['checks']
    assert 'Quillfeather' not in st.bodies[0]['messages'][0]['content'] and 'reader-1.json' not in st.bodies[0]['messages'][0]['content']


@check
def checker_record_only_when_switch_off(t):
    """Readers stay off: without bill_readers_calibrated, decide writes decisions and apply refuses; the table is unchanged."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',), calibrated=False)
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days')
    before = open(T).read(); st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
    try: p = checker_go(t, P, T, D, S, st)
    finally: st.close()
    assert p.returncode == 2 and 'bill_readers_calibrated' in p.stderr and open(T).read() == before, (p.returncode, p.stderr)
    assert decisions(D)['XX-HB-2-2025']['result'] == 'apply'


@check
def checker_g0_split_holds(t):
    """G0 control and the list items of the old readers settle: a split is a bill-split item; both cannot-read a fault;
    an abstain (ask-chris, or one cannot-read) a question with the readers' reasoning. Each held bill keeps its flag and
    gets `checker` on its row; a second run files no second item. G3 is never paid for a held bill."""
    fl = ('XX-HB-4-2025', 'XX-HB-5-2025', 'XX-HB-6-2025', 'XX-HB-7-2025')
    P, S, S5, T, R, RD = checker_fixture(t, fl)
    D = f'{t}/run'
    reader_answer(D, 'XX-HB-4-2025', 1, 'rung 2', 'A report'); reader_answer(D, 'XX-HB-4-2025', 2, 'no-rung', 'A report')
    both(D, 'XX-HB-5-2025', 'cannot-read')
    reader_answer(D, 'XX-HB-6-2025', 1, 'ask-chris', '', reasoning='No ruling names a study.'); reader_answer(D, 'XX-HB-6-2025', 2, 'cannot-read', '')
    reader_answer(D, 'XX-HB-7-2025', 1, 'ask-chris', '', reasoning='The old fee is not shown.'); reader_answer(D, 'XX-HB-7-2025', 2, 'rung 4', 'A study', reasoning='A cheaper renewal.')
    st = OrStub([])
    try: p = checker_go(t, P, T, D, S, st); q = checker_go(t, P, T, D, S, st)
    finally: st.close()
    assert p.returncode == 0 and q.returncode == 0, (p.stdout, p.stderr)
    assert st.bodies == [], 'G3 is not asked about a bill G0 held'
    dd = decisions(D)
    assert {b: dd[b]['held_by'] for b in fl} == {b: 'G0' for b in fl}, dd
    B = json.load(open(T))['bills']
    for b in fl: assert B[b]['flag'].strip() and B[b]['rung'] == 3 and 'settled_by' not in B[b] and B[b]['checker']['held'] == 'G0', B[b]
    L = {x['bills'][0]: x for x in wl_lines(R)}
    assert {b: L[b]['kind'] for b in fl} == {'XX-HB-4-2025': 'bill-split', 'XX-HB-5-2025': 'fault', 'XX-HB-6-2025': 'question', 'XX-HB-7-2025': 'question'}, L
    assert all(x['blocks'] == 'none' for x in L.values()) and len(wl_lines(R)) == 4, 'one item each, blocks none, no second item'
    assert 'No ruling names a study.' in L['XX-HB-6-2025']['what'] and 'A cheaper renewal.' in L['XX-HB-7-2025']['what'], L
    assert 'bill_table.py settle' in L['XX-HB-5-2025']['answer_with'], L['XX-HB-5-2025']
    for bad in ('Quillfeather', 'p-7f3a9c01'): assert bad not in json.dumps(wl_lines(R)), bad


@check
def checker_g1_conflict_holds(t):
    """G1 control: a ruling names XX-HB-3-2025 at rung 3 (settled, not flagged); readers citing it at rung 4 are held."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',))
    open(f'{RD}/tp.wait.md', 'w').write("---\nid: tp.wait\nkind: ladder\nscope:\n  topics:\n    - tp\ncoder_line: 'A wait is rung 3 (XX-HB-3-2025).'\nstatus: active\n---\n")
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 4', 'The waiting period is three days', rulings=['tp.wait'])
    st = OrStub([])
    try: p = checker_go(t, P, T, D, S, st)
    finally: st.close()
    d = decisions(D)['XX-HB-2-2025']
    assert d['held_by'] == 'G1' and d['g1']['conflicts'] == ['tp.wait'] and st.bodies == [], d
    both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days', rulings=['tp.wait'])
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
    try: p = checker_go(t, P, T, D, S, st)
    finally: st.close()
    assert decisions(D)['XX-HB-2-2025']['result'] == 'apply' and decisions(D)['XX-HB-2-2025']['g1']['result'] == 'pass', decisions(D)


@check
def checker_g2_sign_holds_but_gated_does_not(t):
    """G2 control: moving XX-HB-1-2025 to rung 5 makes both people's records two-sided (every other bill is rung 3):
    held. A gated sign alone holds nothing (spec 4.3)."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-1-2025',))
    D = f'{t}/run'; both(D, 'XX-HB-1-2025', 'rung 5', 'A permit is no longer required')
    st = OrStub([])
    try: checker_go(t, P, T, D, S, st)
    finally: st.close()
    d = decisions(D)['XX-HB-1-2025']
    assert d['held_by'] == 'G2' and 'two-sided' in [x['kind'] for x in d['g2']['signs']] and st.bodies == [], d
    sys.path.insert(0, TOOLS); import importlib; ck = importlib.import_module('checker'); importlib.reload(ck); sys.path.remove(TOOLS)
    assert ck.g2_holds([{'kind': 'gated'}]) is False and ck.g2_holds([{'kind': 'gated'}, {'kind': 'seats-move'}]) is True


@check
def checker_g3_disagree_holds(t):
    """G3 control: the third model says no-rung where the readers say rung 3: held. A reply with no answer: held."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025', 'XX-HB-6-2025'))
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days'); both(D, 'XX-HB-6-2025', 'rung 3', 'A study is ordered')
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'no-rung'}, 'not json'])
    try: checker_go(t, P, T, D, S, st)
    finally: st.close()
    dd = decisions(D)
    assert dd['XX-HB-2-2025']['held_by'] == 'G3' and dd['XX-HB-2-2025']['g3']['answer'] == 'no-rung', dd['XX-HB-2-2025']
    assert dd['XX-HB-6-2025']['held_by'] == 'G3' and dd['XX-HB-6-2025']['g3']['error'], dd['XX-HB-6-2025']
    assert json.load(open(T))['bills']['XX-HB-2-2025']['flag'].strip()


@check
def missing_readers_is_a_hold(t):
    """Review focus 4: a flagged bill with no reader folder, or one malformed file, is held as no-verdict, never dropped."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025', 'XX-HB-6-2025'))
    D = f'{t}/run'; reader_answer(D, 'XX-HB-6-2025', 1, 'rung 3', 'A study')
    st = OrStub([])
    try: p = checker_go(t, P, T, D, S, st, apply=False)
    finally: st.close()
    dd = decisions(D)
    assert set(dd) == {'XX-HB-2-2025', 'XX-HB-6-2025'} and all(d['held_by'] == 'G0' and d['g0']['kind'] == 'no-verdict' for d in dd.values()), dd


@check
def decide_rerun_reuses_answers(t):
    """Review focus 3: a second decide keeps one line per bill and pays G3 once."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',), calibrated=False)
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days')
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}, {'bill': 'XX-HB-2-2025', 'answer': 'no-rung'}])
    try: checker_go(t, P, T, D, S, st, apply=False); checker_go(t, P, T, D, S, st, apply=False)
    finally: st.close()
    assert len(st.bodies) == 1 and len(open(f'{D}/decisions.jsonl').read().splitlines()) == 1, len(st.bodies)
    assert decisions(D)['XX-HB-2-2025']['result'] == 'apply'


@check
def decide_asks_again_when_the_prompt_changed(t):
    """Deferred minor m7 (2026-12-16), fixed 2026-12-18: G3's earlier answer was reused whenever answer and model matched,
    even after reader-1.md was rebuilt, so the third model never read the new prompt. Reuse needs the same prompt too."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',), calibrated=False)
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days')
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}, {'bill': 'XX-HB-2-2025', 'answer': 'no-rung'}])
    try:
        checker_go(t, P, T, D, S, st, apply=False)
        f = f'{D}/XX-HB-2-2025/reader-1.md'; txt = open(f).read(); assert '## Your output' in txt
        open(f, 'w').write(txt.replace('## Your output', 'A rebuilt prompt line.\n\n## Your output', 1))   # the part G3 is sent
        run('checker.py', 'decide', '--profile', P, '--table', T, '--dir', D, '--store', S, '--rulings', f'{t}/rulings', '--model', 'stub/model',
            ok=False, env={'OPENROUTER_BASE_URL': st.url, 'OPENROUTER_API_KEY': 'sk-test'})   # not checker_go: it rebuilds reader-1.md
    finally: st.close()
    assert len(st.bodies) == 2, f'a changed prompt is sent again ({len(st.bodies)} call(s))'
    assert decisions(D)['XX-HB-2-2025']['held_by'] == 'G3', decisions(D)['XX-HB-2-2025']


@check
def a_reply_from_another_model_holds(t):
    """Deferred minor m7 (2026-12-16), fixed 2026-12-18: the reply's model was never compared with the model asked, so a
    router fallback to another model would pass as G3. A reply from another model is an error, and G3 holds."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',), calibrated=False)
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days')
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3', '_model': 'other/fallback-model'}])
    try: checker_go(t, P, T, D, S, st, apply=False)
    finally: st.close()
    d = decisions(D)['XX-HB-2-2025']
    assert d['held_by'] == 'G3' and 'other/fallback-model' in d['why'], d


@check
def reverse_reopens_on_new_conflict(t):
    """Spec 4.6: a checker decision that a later precedent contradicts is reopened (flag back, people held)."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',))
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days', rulings=['tp.wait'])
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
    try: checker_go(t, P, T, D, S, st)
    finally: st.close()
    assert json.load(open(T))['bills']['XX-HB-2-2025']['settled_by'] == 'checker'
    run('bill_table.py', 'settle', T, 'XX-HB-3-2025', '--answer', 'Chris: rung 4.', '--by', 'Chris Andrews', '--rung', '4', '--deciding-words', RD_TEXT['XX-HB-3-2025'][:12], '--store', S)
    open(f'{RD}/tp.wait.md', 'w').write("---\nid: tp.wait\nkind: ladder\nscope:\n  topics:\n    - tp\ncoder_line: 'A wait is rung 4 (XX-HB-3-2025).'\nstatus: active\n---\n")
    p = run('checker.py', 'reverse', '--profile', P, '--rulings', RD, ok=False)
    assert p.returncode == 0 and 'reopened XX-HB-2-2025' in p.stdout, (p.stdout, p.stderr)
    r = json.load(open(T))['bills']['XX-HB-2-2025']
    assert r['flag'].startswith('checker decision reopened') and 'tp.wait' in r['flag'] and r['history'][-1]['settled_by'] == 'checker', r


@check
def precedent_skips_flagged_rows(t):
    """A row still flagged holds only the table author's guess: never precedent."""
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (3, None)}, {'tp.a': ('active', ['tp'], 'XX-HB-1-2025.')})
    tb = json.load(open(f'{S5}/bill-table-xx.json')); tb['bills']['XX-HB-1-2025']['flag'] = 'open?'; json.dump(tb, open(f'{S5}/bill-table-xx.json', 'w'))
    assert pr.Index(RD, S5, 'tp').instances('tp.a') == {}


@check
def bill_readers_settle_is_retired(t):
    """Spec 4.5: once the checker exists, the readers alone settle nothing: settle refuses and points to checker.py apply."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',))
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days'); before = open(T).read()
    p = run('bill_readers.py', 'settle', '--profile', P, '--table', T, '--dir', D, '--research', R, '--store', S, ok=False)
    assert p.returncode == 2 and 'checker.py apply' in p.stderr and open(T).read() == before, (p.returncode, p.stderr)


def replay_fixture(t):
    """A finished state (live table: Chris's answers, `answered` holds his words) and its pre-stop-1 rows in tables/,
    with a truth file for two bills."""
    P, S, S5, T, R, RD = checker_fixture(t, ())
    tb = json.load(open(T))
    for b in ('XX-HB-2-2025', 'XX-HB-6-2025'):
        tb['bills'][b].update({'rung': 3, 'answered': f'CHRIS-ANSWER-SENTINEL {b}', 'question': 'q', 'why': 'LIVE-WHY-SENTINEL'})
    json.dump(tb, open(T, 'w'))
    pre = f'{t}/pre'; os.makedirs(pre)
    json.dump({'topic_key': 'tp', 'bills': {b: {'rung': 4, 'deciding_words': RD_TEXT[b][:12], 'why': RD_WHY, 'flag': 'Is it rung 4?'}
                                            for b in ('XX-HB-2-2025', 'XX-HB-6-2025')}}, open(f'{pre}/bill-table-xx.json', 'w'))
    truth = f'{t}/truth.tsv'
    open(truth, 'w').write('bill\tchris_answer_value\tchris_words\ttopic\tunit\n'
                           'XX-HB-2-2025\trung 3\tTRUTH-WORDS-SENTINEL a\ttp\txx\nXX-HB-6-2025\trung 3\tTRUTH-WORDS-SENTINEL b\ttp\txx\n')
    return P, S, S5, T, R, RD, pre, truth


def replay(t, P, S, pre, truth, *args, ok=False, env=None):
    return run('checker.py', 'replay', args[0], '--profile', P, '--truth', truth, '--pre', pre, '--root', f'{t}/replay', '--store', S,
               '--rulings', f'{t}/rulings', *args[1:], ok=ok, env=env)


@check
def replay_prepare_writes_exam_once(t):
    """Spec 5.1: prepare writes the leave-one-out prompts, strata and the answer-blind G2 pre-measure; exam writes the
    pre-registered bar once and never again."""
    P, S, S5, T, R, RD, pre, truth = replay_fixture(t)
    p = replay(t, P, S, pre, truth, 'prepare', '--pilot', '1'); assert p.returncode == 0, (p.stdout, p.stderr)
    X = f'{t}/replay'
    assert os.path.exists(f'{X}/run/XX-HB-2-2025/reader-2.md') and json.load(open(f'{X}/rows/XX-HB-2-2025.json'))['rung'] == 4
    assert len(open(f'{X}/strata.tsv').read().splitlines()) == 3 and len(open(f'{X}/g2-premeasure.tsv').read().splitlines()) == 3
    assert not os.path.exists(f'{X}/exam.json') and 'token estimate' in p.stdout, p.stdout
    e = replay(t, P, S, pre, truth, 'exam'); assert e.returncode == 0, e.stderr
    ex = json.load(open(f'{X}/exam.json'))
    assert ex['bar'] == {'precision': 95, 'held_max': 25, 'min_applied': 30, 'clean_min_applied': 30} and ex['examined'] == 2 and len(ex['pilot']) == 1, ex
    before = open(f'{X}/exam.json').read()
    assert replay(t, P, S, pre, truth, 'exam').returncode == 2 and open(f'{X}/exam.json').read() == before, 'exam.json is written once'


@check
def replay_prepare_reuses_finished_prompts_when_asked(t):
    """Replay 2026-12-16: one refused bill stopped a ~1 h build of 281 after 280 had been written. --reuse-prompts keeps
    a bill whose reader-2.md and leave-out.json are already there and builds only the rest; without it every bill is
    built again."""
    P, S, S5, T, R, RD, pre, truth = replay_fixture(t)
    assert replay(t, P, S, pre, truth, 'prepare').returncode == 0
    f = f'{t}/replay/run/XX-HB-2-2025/reader-1.md'; g = f'{t}/replay/run/XX-HB-6-2025'
    open(f, 'a').write('KEPT-SENTINEL'); shutil.rmtree(g)
    p = replay(t, P, S, pre, truth, 'prepare', '--reuse-prompts'); assert p.returncode == 0, p.stderr
    assert open(f).read().endswith('KEPT-SENTINEL') and os.path.exists(f'{g}/reader-2.md'), 'kept the finished bill, built the missing one'
    assert 'reused 1' in p.stdout, p.stdout
    assert replay(t, P, S, pre, truth, 'prepare').returncode == 0 and 'KEPT-SENTINEL' not in open(f).read(), 'without the flag every bill is built'


@check
def replay_prompts_hide_the_answer(t):
    """Chris's answer is nowhere in a replay prompt: not his words, not the live row's answer or why, not his state notes."""
    P, S, S5, T, R, RD, pre, truth = replay_fixture(t)
    replay(t, P, S, pre, truth, 'prepare')
    for n in (1, 2):
        txt = open(f'{t}/replay/run/XX-HB-2-2025/reader-{n}.md').read()
        for bad in ('CHRIS-ANSWER-SENTINEL', 'TRUTH-WORDS-SENTINEL', 'LIVE-WHY-SENTINEL', RD_WHY, 'voted twice'): assert bad not in txt, (n, bad)
        assert '[g.fees]' in txt


def score_setup(t, lines):
    P, S, S5, T, R, RD, pre, truth = replay_fixture(t)
    replay(t, P, S, pre, truth, 'prepare'); replay(t, P, S, pre, truth, 'exam')
    with open(f'{t}/replay/run/decisions.jsonl', 'w') as fh:
        for d in lines: fh.write(json.dumps({'g0': {'kind': 'agree'}, 'g1': {'result': 'pass'}, 'tokens': {'readers': 100, 'third': 10}, **d}) + '\n')
    return P, S, pre, truth


@check
def replay_score_control(t):
    """Positive control: both bills applied and right, then one tampered against the truth: precision drops by exactly one."""
    rows = [{'bill': 'XX-HB-2-2025', 'answer': 'rung 3', 'result': 'apply', 'held_by': None},
            {'bill': 'XX-HB-6-2025', 'answer': 'rung 3', 'result': 'apply', 'held_by': None}]
    P, S, pre, truth = score_setup(t, rows)
    p = replay(t, P, S, pre, truth, 'score')
    assert 'applied 2, right 2' in p.stdout, p.stdout
    rows[1]['answer'] = 'rung 4'
    with open(f'{t}/replay/run/decisions.jsonl', 'w') as fh:
        for d in rows: fh.write(json.dumps({'g0': {'kind': 'agree'}, 'g1': {'result': 'pass'}, 'tokens': {}, **d}) + '\n')
    assert '"answer": "rung 4"' in open(f'{t}/replay/run/decisions.jsonl').read(), 'the tamper is present'
    q = replay(t, P, S, pre, truth, 'score')
    assert 'applied 2, right 1' in q.stdout and 'wrong XX-HB-6-2025' in q.stdout and q.returncode == 1, q.stdout
    sc = json.load(open(f'{t}/replay/score.json'))
    assert sc['all']['applied'] == 2 and sc['all']['right'] == 1 and sc['verdict'] == 'NOT PASSED', sc


@check
def replay_missing_reader_counts_held(t):
    """A truth bill with no decision line is held, never dropped; with a bill missing it is a running score, not a verdict."""
    P, S, pre, truth = score_setup(t, [{'bill': 'XX-HB-2-2025', 'answer': 'rung 3', 'result': 'apply', 'held_by': None}])
    p = replay(t, P, S, pre, truth, 'score')
    assert 'examined 2' in p.stdout and 'held 1' in p.stdout and 'not a verdict' in p.stdout.lower() and p.returncode == 1, p.stdout


@check
def wilson_known_values(t):
    sys.path.insert(0, TOOLS); import importlib; ck = importlib.import_module('checker'); importlib.reload(ck); sys.path.remove(TOOLS)
    lo, hi = ck.wilson(19, 20)
    assert abs(lo - 0.764) < 0.002 and abs(hi - 0.991) < 0.002, (lo, hi)
    assert ck.wilson(0, 0) == (0.0, 0.0)


def ck_module():
    sys.path.insert(0, TOOLS); import importlib; m = importlib.import_module('checker'); importlib.reload(m); sys.path.remove(TOOLS)
    return m


def spot_applied(t, sampled_bills=('XX-HB-2-2025',)):
    """An applied checker run with a spot-check folder; `sampled_bills` are forced into the sample (seed chosen by test)."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025', 'XX-HB-6-2025'))
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days'); both(D, 'XX-HB-6-2025', 'rung 2', 'A study is ordered')
    ck = ck_module(); seed = next(n for n in range(100000) if all(ck.sampled(n, b) == (b in sampled_bills) for b in ('XX-HB-2-2025', 'XX-HB-6-2025')))
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}, {'bill': 'XX-HB-6-2025', 'answer': 'rung 2'}])
    try: p = checker_go(t, P, T, D, S, st, extra=('--seed', str(seed), '--spot-root', f'{t}/spot'))
    finally: st.close()
    return P, S, S5, T, R, D, p


@check
def seal_checker_copies_decision(t):
    """Spec 5.2: apply seals each sampled decision (reader files, prompts, decision record) before it settles, in the
    spot-check folder's chained ledger; exam.json there reads the verdict at 20. Unsampled bills are not sealed."""
    P, S, S5, T, R, D, p = spot_applied(t)
    assert p.returncode == 0, (p.stdout, p.stderr)
    X = f'{t}/spot'
    assert sorted(os.listdir(f'{X}/sealed')) == ['XX-HB-2-2025'], os.listdir(f'{X}/sealed')
    dec = json.load(open(f'{X}/sealed/XX-HB-2-2025/decision.json'))
    assert dec['answer'] == 'rung 3' and dec['result'] == 'apply', dec
    assert json.load(open(f'{X}/exam.json'))['checkpoint_examined'] == 20
    assert run('shadow.py', 'verify', '--root', X).returncode == 0
    e = [json.loads(l) for l in open(f'{X}/ledger.jsonl')]
    assert [x['kind'] for x in e] == ['seal'] and e[0]['stratum'] == 'live' and 'decision.json' in e[0]['files'], e


@check
def brake_on_two_misses_in_twenty(t):
    """Spec 5.2: two misses among the last 20 answered spot-checks brake until each has a lesson and a fix."""
    ck = ck_module(); X = f'{t}/spot'; os.makedirs(X)
    w = lambda rows: open(f'{X}/misses.tsv', 'w').write('bill\tchecker\tchris\tanswered_at\tlesson\tfix\n' + ''.join('\t'.join(r) + '\n' for r in rows))
    open(f'{X}/answered.tsv', 'w').write('bill\tanswered_at\tright\n' + ''.join(f'B{i}\t2026-12-{10 + i:02d}\t{"no" if i in (3, 7) else "yes"}\n' for i in range(15)))
    w([['B3', 'rung 3', 'rung 4', '2026-12-13', '', ''], ['B7', 'rung 3', 'no-rung', '2026-12-17', '', '']])
    assert ck.brake(X) and 'B3' in ck.brake(X), ck.brake(X)
    w([['B3', 'rung 3', 'rung 4', '2026-12-13', 'l1.md', 'abc123'], ['B7', 'rung 3', 'no-rung', '2026-12-17', 'l2.md', '']])
    assert ck.brake(X) and 'B7' in ck.brake(X)
    w([['B3', 'rung 3', 'rung 4', '2026-12-13', 'l1.md', 'abc123'], ['B7', 'rung 3', 'no-rung', '2026-12-17', 'l2.md', 'def456']])
    assert ck.brake(X) is None
    open(f'{X}/answered.tsv', 'w').write('bill\tanswered_at\tright\n' + ''.join(f'B{i}\t2026-12-{10 + i:02d}\t{"no" if i == 3 else "yes"}\n' for i in range(15)))
    w([['B3', 'rung 3', 'rung 4', '2026-12-13', '', '']])
    assert ck.brake(X) is None, 'one miss in twenty: no brake'


@check
def apply_holds_while_braked(t):
    """While braked, apply settles nothing: every passing decision is held with the brake as its reason."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',))
    X = f'{t}/spot'; os.makedirs(X)
    open(f'{X}/answered.tsv', 'w').write('bill\tanswered_at\tright\nB1\t2026-12-01\tno\nB2\t2026-12-02\tno\n')
    open(f'{X}/misses.tsv', 'w').write('bill\tchecker\tchris\tanswered_at\tlesson\tfix\nB1\trung 3\trung 4\t2026-12-01\t\t\nB2\trung 3\trung 4\t2026-12-02\t\t\n')
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days')
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
    try: p = checker_go(t, P, T, D, S, st, extra=('--spot-root', X))
    finally: st.close()
    r = json.load(open(T))['bills']['XX-HB-2-2025']
    assert r['flag'].strip() and r['checker']['held'] == 'brake' and 'BRAKE' in p.stdout, (r, p.stdout)


def sampled_seed(ck, bills, sampled_bills):
    return next(n for n in range(100000) if all(ck.sampled(n, b) == (b in sampled_bills) for b in bills))


@check
def a_refused_settle_voids_its_seal(t):
    """Deferred minor m8 (2026-12-16), fixed 2026-12-18: apply sealed a sampled decision, then the settle was refused,
    and the seal stayed, so the spot-check would score a decision that was never applied, and a later run that did
    apply it could not seal it. A refused settle now voids its seal (a `seal-void` line; the sealed copy moves to
    sealed-void/), and the next run that applies the bill seals it afresh."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-6-2025',))
    ck = ck_module(); seed = sampled_seed(ck, ('XX-HB-6-2025',), ('XX-HB-6-2025',)); X = f'{t}/spot'
    D = f'{t}/run'; both(D, 'XX-HB-6-2025', 'rung 2', 'Words that are nowhere in this bill')
    st = OrStub([{'bill': 'XX-HB-6-2025', 'answer': 'rung 2'}])
    try: p = checker_go(t, P, T, D, S, st, extra=('--seed', str(seed), '--spot-root', X))
    finally: st.close()
    assert p.returncode == 1 and 'NO VERDICT XX-HB-6-2025' in p.stdout, (p.stdout, p.stderr)
    assert json.load(open(T))['bills']['XX-HB-6-2025']['flag'].strip(), 'the refused settle leaves the flag'
    sh = shadow_module(); e = sh.ledger(X)
    assert [x['kind'] for x in e] == ['seal', 'seal-void'] and 'refused' in e[1]['why'], e
    assert sh.sealed_bills(e) == {} and not os.path.exists(f'{X}/sealed/XX-HB-6-2025') and os.listdir(f'{X}/sealed-void'), os.listdir(X)
    assert run('shadow.py', 'verify', '--root', X).returncode == 0
    both(D, 'XX-HB-6-2025', 'rung 2', 'A study is ordered')
    st = OrStub([{'bill': 'XX-HB-6-2025', 'answer': 'rung 2'}])
    try: p = checker_go(t, P, T, D, S, st, extra=('--seed', str(seed), '--spot-root', X))
    finally: st.close()
    assert p.returncode == 0 and json.load(open(T))['bills']['XX-HB-6-2025']['settled_by'] == 'checker', (p.stdout, p.stderr)
    e = sh.ledger(X)
    assert [x['kind'] for x in e] == ['seal', 'seal-void', 'seal'] and list(sh.sealed_bills(e)) == ['XX-HB-6-2025'], e
    assert json.load(open(f'{X}/sealed/XX-HB-6-2025/decision.json'))['g0']['quotes'][0] == 'A study is ordered'
    assert run('shadow.py', 'verify', '--root', X).returncode == 0


@check
def a_reopened_bill_applied_again_is_scored_on_both_answers(t):
    """Deferred minor m8 (2026-12-16), fixed 2026-12-18: a sampled bill that `reverse` reopened and a later run applied
    with another answer kept only its first seal, so the second applied answer was never measured. The old seal stays
    (an answer that was applied is never taken out of the score), the new answer is sealed beside it (`reseal`), and
    the bill counts right only when every answer applied to it is right. The same answer again adds nothing."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',))
    ck = ck_module(); seed = sampled_seed(ck, ('XX-HB-2-2025',), ('XX-HB-2-2025',)); X = f'{t}/spot'; sh = shadow_module()
    go = lambda a: checker_go(t, P, T, D, S, st, extra=('--seed', str(seed), '--spot-root', X))
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days', rulings=['tp.wait'])
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
    try: assert go(3).returncode == 0
    finally: st.close()
    run('bill_table.py', 'settle', T, 'XX-HB-3-2025', '--answer', 'Chris: rung 4.', '--by', 'Chris Andrews', '--rung', '4', '--deciding-words', RD_TEXT['XX-HB-3-2025'][:12], '--store', S)
    open(f'{RD}/tp.wait.md', 'w').write("---\nid: tp.wait\nkind: ladder\nscope:\n  topics:\n    - tp\ncoder_line: 'A wait is rung 4 (XX-HB-3-2025).'\nstatus: active\n---\n")
    assert 'reopened XX-HB-2-2025' in run('checker.py', 'reverse', '--profile', P, '--rulings', RD, ok=False).stdout
    both(D, 'XX-HB-2-2025', 'rung 4', 'The waiting period is three days', rulings=['tp.wait'])
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 4'}])
    try: p = go(4)
    finally: st.close()
    assert p.returncode == 0 and json.load(open(T))['bills']['XX-HB-2-2025']['rung'] == 4, (p.stdout, p.stderr)
    e = sh.ledger(X)
    assert [x['kind'] for x in e] == ['seal', 'reseal'] and e[1]['answer'] == 'rung 4', e
    assert run('shadow.py', 'verify', '--root', X).returncode == 0
    ex = json.load(open(f'{X}/exam.json')); json.dump({**ex, 'truth': 'audit', 'audit_models': ['openai/gpt-6.2-sol']}, open(f'{X}/exam.json', 'w'))
    sh.append(X, {'kind': 'audit', 'bill': 'XX-HB-2-2025', 'answer': 'rung 3', 'status': 'decided', 'why': 'w'})
    q = run('checker.py', 'spot', 'score', '--profile', P, '--spot-root', X, '--tables', T, ok=False)
    assert 'live: 0/1 right' in q.stdout, f'the first answer was right, the second wrong: the bill is a miss\n{q.stdout}'
    m = list(csv.DictReader(open(f'{X}/misses.tsv'), delimiter='\t')); assert [(x['bill'], x['checker']) for x in m] == [('XX-HB-2-2025', 'rung 4')], m


@check
def decide_reverses_first(t):
    """Deferred minor m10 (2026-12-16), fixed 2026-12-18: reverse ran only at the end of apply, so a ruling changed by
    hand (or a Chris settle) left a contradicted checker row in the record until someone ran reverse. decide now runs
    reverse first, so the reopened bill is decided again in the same run. Control: a --leave-out replay never touches
    the live tables."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',))
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days', rulings=['tp.wait'])
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
    try: assert checker_go(t, P, T, D, S, st).returncode == 0
    finally: st.close()
    run('bill_table.py', 'settle', T, 'XX-HB-3-2025', '--answer', 'Chris: rung 4.', '--by', 'Chris Andrews', '--rung', '4', '--deciding-words', RD_TEXT['XX-HB-3-2025'][:12], '--store', S)
    open(f'{RD}/tp.wait.md', 'w').write("---\nid: tp.wait\nkind: ladder\nscope:\n  topics:\n    - tp\ncoder_line: 'A wait is rung 4 (XX-HB-3-2025).'\nstatus: active\n---\n")
    env = {'OPENROUTER_BASE_URL': 'http://127.0.0.1:9', 'OPENROUTER_API_KEY': 'sk-test'}
    rows = f'{t}/rows'; os.makedirs(rows)
    before = open(T).read()
    run('checker.py', 'decide', '--profile', P, '--table', T, '--dir', f'{t}/replay', '--store', S, '--rulings', RD, '--model', 'stub/model',
        '--leave-out', '--row-dir', rows, '--no-third', ok=False, env=env)
    assert open(T).read() == before, 'a replay decide never reopens a live row'
    p = run('checker.py', 'decide', '--profile', P, '--table', T, '--dir', D, '--store', S, '--rulings', RD, '--model', 'stub/model', '--no-third', ok=False, env=env)
    assert 'reopened XX-HB-2-2025' in p.stdout, (p.stdout, p.stderr)
    r = json.load(open(T))['bills']['XX-HB-2-2025']
    assert r['flag'].startswith('checker decision reopened'), r
    d = decisions(D)['XX-HB-2-2025']
    assert d['held_by'] == 'G1' and d['g1']['conflicts'] == ['tp.wait'], f'decided again in the same run, with today\'s precedent: {d}'


def audit_judges(X, answers, model='openai/gpt-6.2-sol'):
    for b, (a1, a2) in answers.items():
        for n, a in ((1, a1), (2, a2)): json.dump({'answer': a, 'explanation': f'read {n}', 'model': model}, open(f'{X}/audit/{b}/judge-{n}.json', 'w'))


@check
def spot_audit_is_blind_sealed_and_needs_both_reads(t):
    """Spec 2026-12-17 part A: `spot audit prepare` writes, for each sealed bill, a blind panel prompt and two judge
    prompts (opinions in opposite orders) and a wave.py jobs file; the audit models go into exam.json before the first
    audit and never include G3's vendor. `load` seals one audit answer per bill in the ledger: decided only when both
    judge reads agree and an identical-text bill agrees. Control: a prompt holding the row's why is refused."""
    P, S, S5, T, R, D, p = spot_applied(t, ('XX-HB-2-2025', 'XX-HB-6-2025')); X = f'{t}/spot'; B2, B6 = 'XX-HB-2-2025', 'XX-HB-6-2025'
    go = lambda *a: run('checker.py', 'spot', 'audit', *a, '--profile', P, '--spot-root', X, '--tables', T, '--store', S, ok=False)
    q = go('prepare', '--no-models'); assert q.returncode == 0, (q.stdout, q.stderr)
    ex = json.load(open(f'{X}/exam.json')); assert ex['truth'] == 'audit' and 'openai/gpt-6.2-sol' in ex['audit_models'] and not any(m.startswith('qwen/') for m in ex['audit_models']), ex
    for b in (B2, B6):
        for f in ('prompt.md', 'judge-1.md', 'judge-2.md'): assert os.path.exists(f'{X}/audit/{b}/{f}'), (b, f)
        assert 'Reply with only the JSON object' in open(f'{X}/audit/{b}/judge-2.md').read()
        assert json.load(open(f'{X}/audit/{b}/judges.json')) == {'judge': 'openai/gpt-6.2-sol', 'tiebreak': 'x-ai/grok-4.7', 'reads': 2}
    assert not os.path.exists(f'{X}/audit/jobs.tsv'), 'D66: no Opus judge wave; the judge reads through OpenRouter'
    assert ex['audit_judges'][0] == 'openai/gpt-6.2-sol' and not any(m.startswith('anthropic/') or m == 'opus' for m in ex['audit_judges']), ex
    # control: the row's why copied into the table from a line of the prompt -> not blind, nothing written
    line = next(l for l in open(f'{X}/audit/{B2}/prompt.md').read().splitlines() if len(l.strip()) > 20)
    tb = json.load(open(T)); keep = json.dumps(tb); tb['bills'][B2]['why'] = line.strip(); json.dump(tb, open(T, 'w'))
    shutil.rmtree(f'{X}/audit'); q = go('prepare', '--no-models'); assert q.returncode == 2 and 'not blind' in q.stdout + q.stderr and not os.path.exists(f'{X}/audit/{B2}'), (q.stdout, q.stderr)
    open(T, 'w').write(keep); assert go('prepare', '--no-models').returncode == 0
    audit_judges(X, {B2: ('3', 'rung 3'), B6: ('rung 2', 'rung 4')})
    q = go('load'); assert q.returncode == 0, (q.stdout, q.stderr)
    au = {e['bill']: e for e in (json.loads(l) for l in open(f'{X}/ledger.jsonl')) if e['kind'] == 'audit'}
    assert au[B2]['status'] == 'decided' and au[B2]['answer'] == 'rung 3' and au[B6]['status'] == 'unsettled' and au[B6]['answer'] is None, au
    n = len(open(f'{X}/ledger.jsonl').read().splitlines()); go('load'); assert len(open(f'{X}/ledger.jsonl').read().splitlines()) == n, 'an audit is sealed once'
    assert run('shadow.py', 'verify', '--root', X).returncode == 0
    # identical text: both reads agree on each bill, but the two bills disagree -> both unsettled
    P, S, S5, T, R, D, p = spot_applied(f'{t}/tw', (B2, B6)); X = f'{t}/tw/spot'
    paths = {os.path.basename(f)[:-5]: f for f in glob.glob(f'{S}/**/*.json', recursive=True)}
    i6 = json.load(open(paths[B6])); i6['operative_text'] = json.load(open(paths[B2]))['operative_text']; json.dump(i6, open(paths[B6], 'w'))
    go = lambda *a: run('checker.py', 'spot', 'audit', *a, '--profile', P, '--spot-root', X, '--tables', T, '--store', S, ok=False)
    assert go('prepare', '--no-models').returncode == 0
    audit_judges(X, {B2: ('rung 3', 'rung 3'), B6: ('rung 2', 'rung 2')}); go('load')
    au = {e['bill']: e for e in (json.loads(l) for l in open(f'{X}/ledger.jsonl')) if e['kind'] == 'audit'}
    assert au[B2]['status'] == au[B6]['status'] == 'unsettled' and B6 in au[B2]['why'], au


@check
def a_twin_audited_later_reopens_the_earlier_twin(t):
    """Deferred minor m13 (2026-12-16), fixed 2026-12-18: identical-text twins were compared only when both had judge
    reads at the same load. A twin loaded first was decided alone; when its twin came later and read otherwise, the later
    one went unsettled but the earlier stayed decided and scored. Now the earlier twin is reopened (a new audit row,
    unsettled), and spot score reads each bill's last audit row."""
    B2, B6 = 'XX-HB-2-2025', 'XX-HB-6-2025'
    P, S, S5, T, R, D, p = spot_applied(t, (B2, B6)); X = f'{t}/spot'
    paths = {os.path.basename(f)[:-5]: f for f in glob.glob(f'{S}/**/*.json', recursive=True)}
    i6 = json.load(open(paths[B6])); i6['operative_text'] = json.load(open(paths[B2]))['operative_text']; json.dump(i6, open(paths[B6], 'w'))
    go = lambda *a: run('checker.py', 'spot', 'audit', *a, '--profile', P, '--spot-root', X, '--tables', T, '--store', S, ok=False)
    assert go('prepare', '--no-models').returncode == 0
    audit_judges(X, {B2: ('rung 3', 'rung 3')}); assert go('load').returncode == 0
    led = lambda: [json.loads(l) for l in open(f'{X}/ledger.jsonl')]
    assert [e['status'] for e in led() if e['kind'] == 'audit' and e['bill'] == B2] == ['decided'], 'B2 alone: decided'
    audit_judges(X, {B6: ('rung 2', 'rung 2')}); assert go('load').returncode == 0
    b2 = [e for e in led() if e['kind'] == 'audit' and e['bill'] == B2]; b6 = [e for e in led() if e['kind'] == 'audit' and e['bill'] == B6]
    assert b6[-1]['status'] == 'unsettled' and b2[-1]['status'] == 'unsettled' and B6 in b2[-1]['why'], (b2, b6)
    q = run('checker.py', 'spot', 'score', '--profile', P, '--spot-root', X, '--tables', T, ok=False)
    assert 'unsettled audits waiting for their tiebreak (checker.py spot audit tiebreak): 2' in q.stdout, q.stdout


@check
def spot_score_uses_the_exam_truth_source(t):
    """Spec 2026-12-17: with exam.json `truth: audit`, spot score compares each sealed decision with its sealed audit
    answer, ignores a row Chris settled, records the verdict at 20 (19 to pass) once, and brakes on 2 disagreements in
    the last 20. `spot sheet` is retired. 2026-12-21 (D66): an unsettled audit keeps its place and waits for its
    tiebreak, so no verdict is recorded past it; settled by the tiebreak, it scores like any audit."""
    P, S, S5, T, R, D, p = spot_applied(t, ()); X = f'{t}/spot'; sh = shadow_module()
    os.makedirs(X, exist_ok=True); ex = json.load(open(f'{X}/exam.json')) if os.path.exists(f'{X}/exam.json') else {'topic_key': 'tp', 'checkpoint_examined': 20}
    json.dump({**ex, 'truth': 'audit', 'audit_models': ['openai/gpt-6.2-sol']}, open(f'{X}/exam.json', 'w'))
    def seal(b, checker, audit, status='decided'):
        os.makedirs(f'{X}/sealed/{b}'); json.dump({'answer': checker, 'result': 'apply'}, open(f'{X}/sealed/{b}/decision.json', 'w'))
        sh.append(X, {'kind': 'seal', 'bill': b, 'stratum': 'live', 'files': {}})
        sh.append(X, {'kind': 'audit', 'bill': b, 'answer': audit if status == 'decided' else None, 'status': status, 'why': 'w'})
    for i in range(21): seal(f'XX-HB-{100 + i}-2025', 'rung 3', 'rung 4' if i == 5 else 'rung 3', 'unsettled' if i == 9 else 'decided')
    tb = json.load(open(T)); tb['bills']['XX-HB-100-2025'] = {'rung': 5, 'flag': '', 'why': 'w', 'settled_by': 'Chris Andrews', 'settled_at': '2099-01-01T00:00:00Z'}; json.dump(tb, open(T, 'w'))
    sc = lambda: run('checker.py', 'spot', 'score', '--profile', P, '--spot-root', X, '--tables', T, ok=False)
    q = sc(); assert q.returncode == 1 and 'waiting for their tiebreak (checker.py spot audit tiebreak): 1 (XX-HB-109-2025)' in q.stdout and 'VERDICT' not in q.stdout, q.stdout
    sh.append(X, {'kind': 'audit-tiebreak', 'bill': 'XX-HB-109-2025', 'model': 'x-ai/grok-4.7', 'answer': 'rung 3', 'reads': ['rung 3', 'rung 2'], 'twins': []})
    q = sc(); assert q.returncode == 0 and 'live: 20/21 right' in q.stdout and 'PASSED (19/20)' in q.stdout and 'BRAKE' not in q.stdout, q.stdout
    m = list(csv.DictReader(open(f'{X}/misses.tsv'), delimiter='\t')); assert [(x['bill'], x['checker'], x['reference']) for x in m] == [('XX-HB-105-2025', 'rung 3', 'rung 4')], m
    seal('XX-HB-130-2025', 'rung 3', 'no-rung'); q = sc()
    assert 'BRAKE' in q.stdout and 'PASSED (19/20)' in q.stdout, 'the verdict is recorded once; the brake reads the last 20'
    r = run('checker.py', 'spot', 'sheet', '--profile', P, '--spot-root', X, '--tables', T, '--out', f'{t}/s.md', ok=False)
    assert r.returncode == 2 and 'retired' in r.stdout + r.stderr and not os.path.exists(f'{t}/s.md'), (r.stdout, r.stderr)


@check
def the_audit_verdict_counts_in_seal_order(t):
    """Deferred minor m12 (2026-12-16), fixed 2026-12-18: the verdict took the first 20 audited bills in ledger order,
    which is alphabetical within one load, not the order the decisions were sealed. Two misses sealed last (21st and
    22nd) but loaded first alphabetically made the verdict NOT PASSED; in seal order the first 20 are all right."""
    P, S, S5, T, R, D, p = spot_applied(t, ()); X = f'{t}/spot'; sh = shadow_module()
    os.makedirs(X, exist_ok=True); ex = json.load(open(f'{X}/exam.json')) if os.path.exists(f'{X}/exam.json') else {'topic_key': 'tp', 'checkpoint_examined': 20}
    json.dump({**ex, 'truth': 'audit', 'audit_models': ['openai/gpt-6.2-sol']}, open(f'{X}/exam.json', 'w'))
    right = [f'XX-HB-{200 + i}-2025' for i in range(20)]; wrong = ['XX-HB-100-2025', 'XX-HB-101-2025']   # wrong sort first
    for b in right + wrong:   # sealed in this order: the two misses last
        os.makedirs(f'{X}/sealed/{b}'); json.dump({'answer': 'rung 3', 'result': 'apply'}, open(f'{X}/sealed/{b}/decision.json', 'w'))
        sh.append(X, {'kind': 'seal', 'bill': b, 'stratum': 'live', 'files': {}})
    for b in sorted(right + wrong):   # one load: alphabetical
        sh.append(X, {'kind': 'audit', 'bill': b, 'answer': 'rung 4' if b in wrong else 'rung 3', 'status': 'decided', 'why': 'w'})
    q = run('checker.py', 'spot', 'score', '--profile', P, '--spot-root', X, '--tables', T, ok=False)
    assert 'PASSED (20/20)' in q.stdout and 'NOT PASSED' not in q.stdout, q.stdout


def judge_seal(X, b, rec, stratum='before-switch'):
    """A sealed decision record for the judge's vendor check: sealed/<b>/decision.json and its seal line."""
    os.makedirs(f'{X}/sealed/{b}', exist_ok=True); json.dump({'bill': b, 'answer': 'rung 3', 'result': 'apply', **rec}, open(f'{X}/sealed/{b}/decision.json', 'w'))
    shadow_module().append(X, {'kind': 'seal', 'bill': b, 'stratum': stratum, 'files': {}})


def refused(fn):
    """(stderr, exit code) of a checker function expected to die."""
    import io, contextlib
    err = io.StringIO()
    try:
        with contextlib.redirect_stderr(err): fn()
    except SystemExit as e: return err.getvalue(), e.code
    raise AssertionError('not refused')


@check
def the_audit_judge_is_never_a_deciding_company(t):
    """2026-12-21 (D66; charter: no company both decides and checks or audits the same bill): the audit judge was an
    Opus wave, the readers' company and the panel judge's, and the vendor check compared only the outside models. The
    judge is now picked per bill from exam.json's audit_judges, skipping every company that decided (readers: Anthropic;
    panel deciders; panel judge: Anthropic), or G3-checked the bill; the next such company is the tiebreak judge. The
    check refuses, naming the bill, an exam whose judge is Opus (old exams name none), a bill with no eligible judge or
    tiebreak judge, and a judge file answered by a deciding company. Control: the Opus-judged folder, watched failing."""
    P, S, S5, T, R, D, p = spot_applied(t, ('XX-HB-2-2025',)); X = f'{t}/spot'
    ex = json.load(open(f'{X}/exam.json')); json.dump({**ex, 'truth': 'audit', 'audit_models': ['openai/gpt-6.2-sol']}, open(f'{X}/exam.json', 'w'))   # an exam of 2026-12-17: no judge named
    q = run('checker.py', 'spot', 'audit', 'prepare', '--no-models', '--profile', P, '--spot-root', X, '--tables', T, '--store', S, ok=False)
    assert q.returncode == 2 and 'XX-HB-2-2025' in q.stderr and 'anthropic' in q.stderr and not os.path.exists(f'{X}/audit'), \
        f'an Opus judge on a bill the Opus readers decided is refused, naming the bill, before anything is written\n{q.stdout}\n{q.stderr}'
    ck = ck_module(); Y = f'{t}/y'; os.makedirs(Y); e = ck.audit_exam(Y, 'tp')
    assert e['audit_judges'] == ck.AUDIT_JUDGE_MODELS == ['openai/gpt-6.2-sol', 'x-ai/grok-4.7', 'z-ai/glm-5.3'], e
    judge_seal(Y, 'XX-HB-1-2025', {'g3': {'model_asked': 'qwen/qwen4-max', 'model': 'qwen/qwen4-max'}})
    judge_seal(Y, 'XX-HB-2-2025', {'g3': {'model_asked': 'openai/gpt-x', 'model': 'openai/gpt-x'}})
    judge_seal(Y, 'XX-HB-3-2025', {'decided_by': 'panel', 'panel': {'models': ['deepseek/deepseek-v4-pro', 'google/gemini-4-argon']}}, 'before-switch-panel')
    got = ck.audit_judges(Y, e)
    assert got == {'XX-HB-1-2025': ('openai/gpt-6.2-sol', 'x-ai/grok-4.7'), 'XX-HB-2-2025': ('x-ai/grok-4.7', 'z-ai/glm-5.3'),
                   'XX-HB-3-2025': ('openai/gpt-6.2-sol', 'x-ai/grok-4.7')}, got
    assert ck.bill_deciders([json.load(open(f'{Y}/sealed/XX-HB-3-2025/decision.json'))]) == \
        {'anthropic': ['panel judge', 'readers'], 'deepseek': ['panel'], 'google': ['panel']}
    for judges, why in ((['opus'], 'anthropic'), (['anthropic/claude-opus-5-5', 'x-ai/grok-4.7'], 'anthropic'), (['openai/gpt-6.2-sol'], 'tiebreak')):
        err, code = refused(lambda: ck.audit_judges(Y, {**e, 'audit_judges': judges}))
        assert code == 2 and why in err and 'XX-HB-1-2025' in err, (judges, err)
    err, code = refused(lambda: ck.audit_judges(Y, {**e, 'audit_judges': ['openai/gpt-6.2-sol', 'x-ai/grok-4.7']}))
    assert 'XX-HB-2-2025: no eligible tiebreak judge' in err and 'XX-HB-1-2025' not in err, err
    # review T8: 'opus' is skipped because it IS Anthropic (the mapping), not because the word appears somewhere
    got = ck.audit_judges(Y, {**e, 'audit_judges': ['opus', 'x-ai/grok-4.7', 'z-ai/glm-5.3']})
    assert got['XX-HB-1-2025'] == ('x-ai/grok-4.7', 'z-ai/glm-5.3') and got['XX-HB-3-2025'] == ('x-ai/grok-4.7', 'z-ai/glm-5.3'), got
    # review item 4: a judge file that names no model, or names another company than the bill's judge, is refused
    os.makedirs(f'{Y}/audit/XX-HB-2-2025'); json.dump({'answer': 'rung 3'}, open(f'{Y}/audit/XX-HB-2-2025/judge-1.json', 'w'))
    err, code = refused(lambda: ck.audit_judges(Y, e)); assert 'XX-HB-2-2025: judge-1.json names no model' in err, err
    json.dump({'answer': 'rung 3', 'model': 'z-ai/glm-5.3'}, open(f'{Y}/audit/XX-HB-2-2025/judge-1.json', 'w'))
    err, code = refused(lambda: ck.audit_judges(Y, e)); assert "XX-HB-2-2025: judge-1.json was answered by z-ai/glm-5.3, not by the bill's judge x-ai/grok-4.7" in err, err
    json.dump({'answer': 'rung 3', 'model': 'x-ai/grok-4.7', 'tries': [{'answer': 'ask-chris'}]}, open(f'{Y}/audit/XX-HB-2-2025/judge-1.json', 'w'))
    err, code = refused(lambda: ck.audit_judges(Y, e)); assert 'XX-HB-2-2025: judge-1.json names no model' in err, 'every try names its model'
    # review 3, item C: a try that failed (an error, a router fallback) answered nothing and is not checked
    json.dump({'answer': 'rung 3', 'model': 'x-ai/grok-4.7', 'tries': [{'answer': None, 'error': 'answered by qwen/qwen4-max, asked x-ai/grok-4.7', 'model': 'qwen/qwen4-max'},
                                                                        {'answer': None, 'error': 'HTTP 502 from OpenRouter'}]}, open(f'{Y}/audit/XX-HB-2-2025/judge-1.json', 'w'))
    try: got = ck.audit_judges(Y, e)
    except SystemExit: raise AssertionError('a failed try (no answer) was checked as if it answered')
    assert got['XX-HB-2-2025'] == ('x-ai/grok-4.7', 'z-ai/glm-5.3'), got
    shutil.rmtree(f'{Y}/audit/XX-HB-2-2025')
    os.makedirs(f'{Y}/audit/XX-HB-1-2025'); json.dump({'answer': 'rung 3', 'model': 'qwen/qwen4-max'}, open(f'{Y}/audit/XX-HB-1-2025/judge-1.json', 'w'))
    err, code = refused(lambda: ck.audit_judges(Y, e))
    assert 'XX-HB-1-2025: judge-1.json was answered by qwen/qwen4-max' in err, err


@check
def the_audit_judge_reads_through_openrouter_in_opposite_orders(t):
    """2026-12-21 (D66): `spot audit prepare` asks the three outside models, then the bill's judge (never Opus) reads
    every opinion twice through OpenRouter, the second time in the opposite order; no wave jobs file is written. A
    failed judge read is never sealed as unsettled: `load` waits, and `prepare` asks only that read again."""
    B2, B6 = 'XX-HB-2-2025', 'XX-HB-6-2025'
    P, S, S5, T, R, D, p = spot_applied(t, (B2, B6)); X = f'{t}/spot'
    out = lambda b, m: {'bill': b, 'answer': 'rung 3', 'quote': 'q', 'rulings': [], 'reasoning': f'{m} reads it so'}
    replies = [out(B2, 'gpt'), out(B2, 'grok'), out(B2, 'glm'), out(B2, 'j1'), 'not json at all',
               out(B6, 'gpt'), out(B6, 'grok'), out(B6, 'glm'), out(B6, 'j1'), out(B6, 'j2')]
    st = OrStub(replies); env = {'OPENROUTER_BASE_URL': st.url, 'OPENROUTER_API_KEY': 'sk-test'}
    go = lambda *a: run('checker.py', 'spot', 'audit', *a, '--profile', P, '--spot-root', X, '--tables', T, '--store', S, ok=False, env=env)
    try:
        q = go('prepare'); assert q.returncode == 0, (q.stdout, q.stderr)
        models = [b['model'] for b in st.bodies]
        assert models == ['openai/gpt-6.2-sol', 'x-ai/grok-4.7', 'z-ai/glm-5.3', 'openai/gpt-6.2-sol', 'openai/gpt-6.2-sol'] * 2, models
        p1, p2 = (st.bodies[n]['messages'][0]['content'] for n in (3, 4))
        at = lambda txt, m: txt.index(f'outside model {m}')
        assert at(p1, 'openai/gpt-6.2-sol') < at(p1, 'z-ai/glm-5.3') and at(p2, 'z-ai/glm-5.3') < at(p2, 'openai/gpt-6.2-sol'), 'the two reads see the opinions in opposite orders'
        assert not os.path.exists(f'{X}/audit/jobs.tsv')
        q = go('load'); assert q.returncode == 0 and f'{B2}: a judge read failed or gave no usable rung with tries left: waiting' in q.stdout, (q.stdout, q.stderr)
        au = {e['bill']: e for e in (json.loads(l) for l in open(f'{X}/ledger.jsonl')) if e['kind'] == 'audit'}
        assert B2 not in au and au[B6]['status'] == 'decided' and au[B6]['judge'] == 'openai/gpt-6.2-sol', au
        st.replies[:] = [out(B2, 'j2')]; n = len(st.bodies)
        q = go('prepare'); assert q.returncode == 0 and len(st.bodies) == n + 1 and st.bodies[-1]['model'] == 'openai/gpt-6.2-sol', (q.stdout, len(st.bodies) - n)
        q = go('load'); au = {e['bill']: e for e in (json.loads(l) for l in open(f'{X}/ledger.jsonl')) if e['kind'] == 'audit'}
        assert au[B2]['status'] == 'decided' and au[B2]['answer'] == 'rung 3', au
    finally: st.close()


def split_folder(t, tiebreak):
    """21 audited live seals: the 6th wrong, the 10th split by the judge; `tiebreak` is the one tiebreak read's answer
    for the split (its reads were rung 3 and rung 2), or None for none yet."""
    P, T, X, _ = audit_folder(t); sh = shadow_module()
    for i in range(21):
        b = f'XX-HB-{100 + i}-2025'
        os.makedirs(f'{X}/sealed/{b}'); json.dump({'answer': 'rung 3', 'result': 'apply'}, open(f'{X}/sealed/{b}/decision.json', 'w'))
        sh.append(X, {'kind': 'seal', 'bill': b, 'stratum': 'live', 'files': {}})
        if i == 9: sh.append(X, {'kind': 'audit', 'bill': b, 'answer': None, 'status': 'unsettled', 'why': 'the two judge reads disagree (rung 3 and rung 2)'})
        else: sh.append(X, {'kind': 'audit', 'bill': b, 'answer': 'rung 4' if i == 5 else 'rung 3', 'status': 'decided', 'why': 'w'})
    if tiebreak: sh.append(X, {'kind': 'audit-tiebreak', 'bill': 'XX-HB-109-2025', 'model': 'x-ai/grok-4.7', 'answer': tiebreak, 'reads': ['rung 3', 'rung 2'], 'twins': []})
    return P, T, X


@check
def a_judge_split_keeps_its_place_and_gets_one_tiebreak(t):
    """2026-12-21 (D66): `spot score` skipped unsettled audits, which drops exactly the hard bills and lets the 21st
    bill in. A split now keeps its place among the 20: with no tiebreak yet no verdict is recorded; a tiebreak that
    matches one judge read settles it; one that matches neither counts as NOT right. Control: one wrong bill and one
    split that stays unsettled in the first 20 make 18/20, NOT PASSED (skipping the split read 19/20, PASSED)."""
    sc = lambda P, T, X: run('checker.py', 'spot', 'score', '--profile', P, '--spot-root', X, '--tables', T, ok=False)
    P, T, X = split_folder(f'{t}/lost', 'rung 5'); q = sc(P, T, X)
    assert 'NOT PASSED (18/20)' in q.stdout and q.returncode == 1, f'a split the tiebreak did not settle lowers the score\n{q.stdout}'
    m = {r['bill']: r for r in csv.DictReader(open(f'{X}/misses.tsv'), delimiter='\t')}
    assert m['XX-HB-109-2025']['reference'] == 'unsettled', m
    P, T, X = split_folder(f'{t}/won', 'rung 3'); q = sc(P, T, X)
    assert 'PASSED (19/20)' in q.stdout and 'NOT PASSED' not in q.stdout, q.stdout
    P, T, X = split_folder(f'{t}/wait', None); q = sc(P, T, X)
    assert 'VERDICT' not in q.stdout and 'XX-HB-109-2025' in q.stdout and q.returncode == 1, q.stdout
    ck = ck_module()
    assert ck.audit_outcome({'status': 'unsettled'}, {'answer': 'rung 2', 'reads': ['rung 3', 'rung 2']}) == ('tiebreak', 'rung 2')
    assert ck.audit_outcome({'status': 'unsettled'}, {'answer': None, 'reads': ['rung 3', 'rung 2']}) == ('unsettled', None)
    assert ck.audit_outcome({'status': 'unsettled'}, {'answer': 'rung 5', 'reads': ['rung 3', 'rung 2']}) == ('unsettled', None), 'a third answer settles nothing'
    assert ck.audit_outcome({'status': 'unsettled'}, None) == ('waiting', None)
    # the CLI: one tiebreak read by the next eligible company, recorded once; asked again never
    B2, B6 = 'XX-HB-2-2025', 'XX-HB-6-2025'
    P, S, S5, T, R, D, p = spot_applied(f'{t}/cli', (B2, B6)); X = f'{t}/cli/spot'
    st = OrStub([{'bill': B2, 'answer': 'rung 2', 'quote': 'q', 'rulings': [], 'reasoning': 'r'}]); env = {'OPENROUTER_BASE_URL': st.url, 'OPENROUTER_API_KEY': 'sk-test'}
    go = lambda *a: run('checker.py', 'spot', 'audit', *a, '--profile', P, '--spot-root', X, '--tables', T, '--store', S, ok=False, env=env)
    try:
        assert go('prepare', '--no-models').returncode == 0
        audit_judges(X, {B2: ('rung 3', 'rung 2'), B6: ('rung 2', 'rung 2')}); assert go('load').returncode == 0
        q = go('tiebreak'); assert q.returncode == 0, (q.stdout, q.stderr)
        assert [b['model'] for b in st.bodies] == ['x-ai/grok-4.7'], [b['model'] for b in st.bodies]
        tb = [e for e in (json.loads(l) for l in open(f'{X}/ledger.jsonl')) if e['kind'] == 'audit-tiebreak']
        assert [(e['bill'], e['answer'], e['reads']) for e in tb] == [(B2, 'rung 2', ['rung 3', 'rung 2'])], tb
        q = go('tiebreak'); assert q.returncode == 0 and len(st.bodies) == 1 and 'tiebreak of 0' in q.stdout, 'exactly one tiebreak read a bill'
    finally: st.close()


WRONG2 = ('XX-HB-100-2025', 'XX-HB-101-2025')


def order_folder(t, seed, bills, held=(), fault=(), undecided=(), sealed_holds=(), unsampled=(), unsealed_applied=(), at=None):
    """An audited folder whose run order is drawn by `spot order` (seed, then the bill list) before any decide; then
    the run's decisions.jsonl (held, text-fault and undecided bills as given; XX-SB bills panel, the rest readers),
    and every applied bill sealed and audited in alphabetical order, as one `spot seal` call does. WRONG2 audit wrong.
    `sealed_holds` (held or text-fault bills) are sealed too, as a hand-made or broken folder could hold them.
    `at(bill)`: the time its seal and audit are stamped with (default ORDER_AT for every bill)."""
    P, T, X, _ = audit_folder(t); sh = shadow_module(); D = f'{t}/runo'; os.makedirs(D, exist_ok=True)
    table_rows(T, bills)
    open(f'{t}/bills.txt', 'w').write('\n'.join(bills) + '\n')
    q = run('checker.py', 'spot', 'order', '--profile', P, '--spot-root', X, '--dir', D, '--seed', str(seed), '--bills', f'{t}/bills.txt', ok=False)
    assert q.returncode == 0, (q.stdout, q.stderr)
    dec = {}
    for b in bills:
        if b in undecided: continue
        if b in held: dec[b] = {'bill': b, 'answer': 'rung 3', 'result': 'hold', 'held_by': 'G1', 'g0': {'kind': 'agree'}}
        elif b in fault: dec[b] = {'bill': b, 'answer': None, 'result': 'hold', 'held_by': 'G0', 'g0': {'kind': 'text-fault', 'panel': None}}
        else: dec[b] = {'bill': b, 'answer': 'rung 3', 'result': 'apply', 'held_by': None, 'decided_by': 'panel' if b.startswith('XX-SB') else 'readers', 'g0': {'kind': 'agree'},
                        'sampled': b not in unsampled}
    open(f'{D}/decisions.jsonl', 'w').write(''.join(json.dumps(d) + '\n' for d in dec.values()))
    for b in sorted(b for b, d in dec.items() if (d['result'] == 'apply' and b not in unsampled and b not in unsealed_applied) or b in sealed_holds): order_seal(X, b, 'rung 4' if b in WRONG2 else 'rung 3', dec[b], at=at(b) if at else ORDER_AT)
    return P, T, X, D


def table_rows(T, bills):
    """Settled rows for `bills` in the fixture's bill table: spot order places only bills a table holds."""
    tb = json.load(open(T))
    for b in bills: tb['bills'].setdefault(b, {'rung': 3, 'flag': '', 'why': 'w'})
    json.dump(tb, open(T, 'w'))


# One fixed time for every seal and audit order_seal writes. With the wall clock, a second could tick in the middle of
# a folder's seals: brake() sorts answered.tsv by answered_at (the audit time, to the second), so the bills audited
# before the tick sorted first and fell out of its window of the last 20, and the WRONG2 misses stopped braking (a
# flaky the_run_order_feeds_the_brake_and_the_panel_verdict, 1 failure in 466, 2026-12-21). With one time, ties keep
# the order score-order wrote, which is the run order. A past time, so an entry a tool appends later sorts after it.
ORDER_AT = '2026-01-01T00:00:00Z'


def order_seal(X, b, audit, dec=None, at=ORDER_AT):
    sh = shadow_module(); panel = b.startswith('XX-SB')
    os.makedirs(f'{X}/sealed/{b}'); json.dump(dec or {'answer': 'rung 3', 'result': 'apply', 'decided_by': 'panel' if panel else 'readers'}, open(f'{X}/sealed/{b}/decision.json', 'w'))
    sh.append(X, {'kind': 'seal', 'bill': b, 'stratum': 'before-switch-panel' if panel else 'before-switch', 'files': {}, 'at': at})
    if audit: sh.append(X, {'kind': 'audit', 'bill': b, 'answer': audit, 'status': 'decided', 'why': 'w', 'at': at})


def drawn(seed, bills): return sorted(bills, key=lambda b: hashlib.sha256(f'{seed}{b}'.encode()).hexdigest())


@check
def the_run_order_decides_the_first_20_per_route(t):
    """2026-12-21 (D66): "the first 20 audited live decisions per route" counted in seal order, which is alphabetical
    within one `spot seal` call, and record-only (before-switch) seals got no verdict at all. `spot order` writes a seed
    into exam.json before the run and draws each part's order by sha256(seed + bill) (review item 6: a hand-made order,
    a changed seed, a bill already decided, placed or sealed, and a hand-edited part are refused; a seal of a bill with
    no place is refused). `spot score-order` counts each route (readers, panel) in that order, gives record-only seals
    a verdict, and never gives a held bill or a text fault a place. Control: two seeds that differ only in the order
    they draw give different first-20 sets and different verdicts."""
    readers = [f'XX-HB-{200 + i}-2025' for i in range(20)] + list(WRONG2)
    holds = ['XX-HB-150-2025', 'XX-HB-151-2025', 'XX-HB-152-2025', 'XX-HB-153-2025']   # held, text fault; and each sealed (review T5)
    bills = readers + holds + ['XX-SB-1-2025', 'XX-SB-2-2025']
    rplace = lambda seed: [b for b in drawn(seed, bills) if b in readers]
    late = next(n for n in range(1, 10**6) if all(rplace(n).index(w) >= 20 for w in WRONG2))
    early = next(n for n in range(1, 10**6) if all(rplace(n).index(w) < 20 for w in WRONG2))
    res = {}
    for name, seed in (('late', late), ('early', early)):
        P, T, X, D = order_folder(f'{t}/{name}', seed, bills, held=('XX-HB-150-2025', 'XX-HB-152-2025'), fault=('XX-HB-151-2025', 'XX-HB-153-2025'),
                                  sealed_holds=('XX-HB-152-2025', 'XX-HB-153-2025'))
        assert {'XX-HB-152-2025', 'XX-HB-153-2025'} <= set(ledger_stratum(X)), 'the two sealed holds are sealed (the tamper applied)'
        q = run('checker.py', 'spot', 'score-order', '--profile', P, '--spot-root', X, ok=False)
        assert q.returncode in (0, 1), (q.stdout, q.stderr)
        rows = list(csv.DictReader(open(f'{X}/order-score.tsv'), delimiter='\t'))
        rd = [r for r in rows if r['route'] == 'readers']; pn = [r for r in rows if r['route'] == 'panel']
        assert [r['bill'] for r in rd] == rplace(seed) and sorted(r['bill'] for r in pn) == ['XX-SB-1-2025', 'XX-SB-2-2025'], rows
        assert not any(r['bill'] in holds for r in rows), 'a held bill and a text fault, sealed or not, never take a place (not even a waiting one)'
        res[name] = (q.stdout, {r['bill'] for r in rd[:20]})
        assert 'panel: no verdict yet: 2 of 20' in q.stdout, q.stdout
    assert 'READERS VERDICT' in res['late'][0] and 'PASSED (20/20)' in res['late'][0], res['late'][0]
    assert 'NOT PASSED (18/20)' in res['early'][0], res['early'][0]
    assert res['late'][1] != res['early'][1] and set(WRONG2) <= res['early'][1] and not set(WRONG2) & res['late'][1], 'the drawn order, not the seal order, picks the first 20'
    ck = ck_module(); row = lambda r: (0, 'b', ['rung 3'], 'decided', 'rung 3', r)
    assert ck.order_verdict([row('right')] * 19 + [row('waiting')]) == (None, 19, 1), 'a place still waiting for its audit or tiebreak holds the verdict'
    assert ck.order_verdict([row('right')] * 19 + [row('not right')]) == ('PASSED', 19, 0) and ck.order_verdict([row('right')] * 18 + [row('not right')] * 2)[0] == 'NOT PASSED'
    # refusals (P, X, D: the 'early' folder)
    od = lambda *a: run('checker.py', 'spot', 'order', '--profile', P, '--spot-root', X, '--dir', D, *a, ok=False)
    lst = lambda *b: (open(f'{t}/more.txt', 'w').write('\n'.join(b) + '\n'), f'{t}/more.txt')[1]
    q = od('--order', lst('XX-HB-300-2025')); assert q.returncode == 2 and 'hand-made order is refused' in q.stderr, q.stderr
    q = od('--seed', str(early + 1), '--bills', lst('XX-HB-300-2025')); assert q.returncode == 2 and 'never changed' in q.stderr, q.stderr
    q = od('--bills', lst('XX-HB-300-2025', 'XX-HB-200-2025')); assert q.returncode == 2 and 'already in the recorded run order: XX-HB-200-2025' in q.stderr, q.stderr
    open(f'{D}/decisions.jsonl', 'a').write(json.dumps({'bill': 'XX-HB-302-2025', 'answer': 'rung 3', 'result': 'apply'}) + '\n')
    q = od('--bills', lst('XX-HB-302-2025')); assert q.returncode == 2 and 'already decided' in q.stderr, q.stderr
    q = run('checker.py', 'spot', 'seal', '--profile', P, '--spot-root', X, '--dir', D, ok=False)
    assert 'not sealed XX-HB-302-2025 has no place in the run order' in q.stdout and 'XX-HB-302-2025' not in ledger_stratum(X), (q.stdout, q.stderr)
    table_rows(T, ['XX-HB-300-2025'])
    q = od('--bills', lst('XX-HB-300-2025', 'XX-HB-999-2025')); assert q.returncode == 2 and 'in no bill table' in q.stderr and 'XX-HB-999-2025' in q.stderr and 'XX-HB-300-2025' not in q.stderr, q.stderr
    q = od('--bills', lst('XX-HB-300-2025')); assert q.returncode == 0 and len(json.load(open(f'{X}/exam.json'))['run_order']) == 2, (q.stdout, q.stderr)
    # review 4: the run folder names its spot folder; decide and apply there need that --spot-root
    assert json.load(open(f'{D}/spot-root.json'))['spot_root'] == X
    for extra in ((), ('--spot-root', f'{t}/other')):
        q = run('checker.py', 'decide', '--profile', P, '--table', T, '--dir', D, '--no-third', *extra, ok=False)
        assert q.returncode == 2 and f'give --spot-root {X}' in q.stderr, (extra, q.stdout, q.stderr)
        q = run('checker.py', 'apply', '--profile', P, '--table', T, '--dir', D, *extra, ok=False)
        assert q.returncode == 2 and (f'give --spot-root {X}' in q.stderr or 'bill_readers_calibrated' in q.stderr), (extra, q.stdout, q.stderr)
    # review 5, N2: spot seal and seal-held check the marker too (seal-held: a held folder of its own, named)
    for args in (('seal',), ('seal', '--spot-root', f'{t}/other'), ('seal-held',), ('seal-held', '--spot-root', X)):
        q = run('checker.py', 'spot', *args, '--profile', P, '--dir', D, ok=False)
        assert q.returncode == 2 and str(X) in q.stderr and ('Nothing' in q.stderr or 'not a held-audit folder' in q.stderr), (args, q.stdout, q.stderr)
        assert not os.path.exists(f'{t}/other/ledger.jsonl'), 'nothing sealed into another folder'
    q = run('checker.py', 'spot', 'order', '--profile', P, '--spot-root', f'{t}/second', '--dir', D, '--seed', '5', '--bills', lst('XX-HB-300-2025'), ok=False)
    assert q.returncode == 2 and 'one run folder, one spot folder' in q.stderr, q.stderr
    Y = f'{t}/fresh'; os.makedirs(Y); judge_seal(Y, 'XX-HB-1-2025', {})
    q = run('checker.py', 'spot', 'order', '--profile', P, '--spot-root', Y, '--dir', D, '--seed', '5', ok=False)
    assert q.returncode == 2 and 'must be written before the run' in q.stderr, q.stderr
    ex = json.load(open(f'{X}/exam.json')); ex['run_order'][0]['bills'] = sorted(ex['run_order'][0]['bills']); json.dump(ex, open(f'{X}/exam.json', 'w'))
    q = run('checker.py', 'spot', 'score-order', '--profile', P, '--spot-root', X, ok=False)
    assert q.returncode == 2 and 'edited by hand' in q.stderr, q.stderr


@check
def an_unsealed_bill_holds_its_place_and_a_recorded_verdict_is_locked(t):
    """Review item 1: score-order skipped a bill of the order that was not sealed yet, so a later seal (a re-decide,
    a brake lift, a state applied later) took an earlier place after a verdict was recorded on another 20. Now an
    unsealed bill waits in its place unless its run records it held or a text fault, and a recorded verdict whose
    first 20 places change is refused. Control: order [A, R1..R20] with A undecided gives no verdict (it read PASSED)."""
    A = 'XX-HB-100-2025'; R = [f'XX-HB-{200 + i}-2025' for i in range(20)]; bills = [A] + R
    seed = next(n for n in range(1, 10**6) if drawn(n, bills).index(A) < 5)
    P, T, X, D = order_folder(t, seed, bills, undecided=(A,))
    sc = lambda: run('checker.py', 'spot', 'score-order', '--profile', P, '--spot-root', X, ok=False)
    q = sc(); assert 'VERDICT' not in q.stdout and f'{A} - audit not decided: waiting' in q.stdout, f'an undecided bill of the order holds its place\n{q.stdout}'
    open(f'{D}/decisions.jsonl', 'a').write(json.dumps({'bill': A, 'answer': 'rung 3', 'result': 'hold', 'held_by': 'G2', 'g0': {'kind': 'agree'}}) + '\n')
    q = sc(); assert q.returncode == 0 and 'READERS VERDICT' in q.stdout and 'PASSED (20/20)' in q.stdout, q.stdout
    lines = open(f'{D}/decisions.jsonl').read().splitlines()[:-1]   # re-decided after a ruling change: applied, sealed, audited wrong
    open(f'{D}/decisions.jsonl', 'w').write('\n'.join(lines + [json.dumps({'bill': A, 'answer': 'rung 3', 'result': 'apply', 'decided_by': 'readers'})]) + '\n')
    order_seal(X, A, 'rung 4')
    q = sc(); assert q.returncode == 2 and 'changed after the verdict was recorded' in q.stderr and A in q.stderr, (q.stdout, q.stderr)
    # review 3, item D: the verdict is voided in the ledger, and the run still feeds answered.tsv, misses.tsv and the brake
    led = [json.loads(l) for l in open(f'{X}/ledger.jsonl')]
    assert [e['route'] for e in led if e['kind'] == 'order-verdict-void'] == ['readers'], [e for e in led if e['kind'].startswith('order')]
    assert A in {r['bill'] for r in csv.DictReader(open(f'{X}/misses.tsv'), delimiter='\t')} and A in open(f'{X}/answered.tsv').read(), 'scored before exiting'
    q = sc(); assert q.returncode == 2 and 'VERDICT VOID' in q.stdout and 'READERS VERDICT' not in q.stdout, q.stdout
    assert len([l for l in open(f'{X}/ledger.jsonl') if '"order-verdict-void"' in l]) == 1 and len([l for l in open(f'{X}/ledger.jsonl') if '"order-verdict"' in l]) == 1
    ck = ck_module()
    assert ck.unsealed_place(None) == ('readers', 'panel') and ck.unsealed_place({'result': 'apply', 'decided_by': 'panel'}) == ('panel',)
    assert ck.unsealed_place({'result': 'hold', 'held_by': 'G0', 'g0': {'kind': 'split', 'panel': 'due'}}) == ('panel',), 'the panel has not answered: it may still take a panel place'
    assert ck.unsealed_place({'result': 'hold', 'held_by': 'G0', 'g0': {'kind': 'split', 'panel': 'unsettled'}}) == ()
    assert ck.unsealed_place({'result': 'hold', 'held_by': 'G3', 'g0': {'kind': 'agree'}}) == () and ck.unsealed_place({'result': 'hold', 'held_by': 'G0', 'g0': {'kind': 'text-fault'}}) == ()


@check
def the_run_order_feeds_the_brake_and_the_panel_verdict(t):
    """Review item 2: panel_verdict read only spot score's seal-order verdict, so a folder scored by run order never
    stopped sampling every panel bill, and spot score could record a second, seal-order verdict there. Now spot score
    refuses a folder with a drawn order, panel_verdict reads the panel route's order-verdict, and score-order writes
    answered.tsv and misses.tsv, so two misses brake the route."""
    readers = [f'XX-HB-{200 + i}-2025' for i in range(20)] + list(WRONG2)
    early = next(n for n in range(1, 10**6) if all([b for b in drawn(n, readers)].index(w) < 20 for w in WRONG2))
    P, T, X, D = order_folder(t, early, readers)
    q = run('checker.py', 'spot', 'score-order', '--profile', P, '--spot-root', X, ok=False)
    assert 'NOT PASSED (18/20)' in q.stdout and 'BRAKE (readers)' in q.stdout, q.stdout
    m = {r['bill']: r for r in csv.DictReader(open(f'{X}/misses.tsv'), delimiter='\t')}
    assert sorted(m) == sorted(WRONG2) and {r['route'] for r in m.values()} == {'readers'}, m
    assert len(open(f'{X}/answered.tsv').read().splitlines()) == 23, open(f'{X}/answered.tsv').read()
    ck = ck_module(); assert ck.brake(X, 'readers'), 'two open misses in the last 20 brake the readers route'
    q = run('checker.py', 'spot', 'score', '--profile', P, '--spot-root', X, '--tables', T, ok=False)
    assert q.returncode == 2 and 'spot score-order' in q.stderr, (q.stdout, q.stderr)
    sh = shadow_module()
    sh.append(X, {'kind': 'checker-verdict', 'stratum': 'panel', 'verdict': 'NOT PASSED', 'right': 3})
    assert ck.panel_verdict(X) is None, 'an ordered folder reads only the panel order-verdict'
    sh.append(X, {'kind': 'order-verdict', 'route': 'panel', 'verdict': 'PASSED', 'right': 20, 'places': []})
    assert ck.panel_verdict(X) == 'PASSED', ck.panel_verdict(X)
    sh.append(X, {'kind': 'order-verdict-void', 'route': 'panel', 'verdict_at': 'x', 'why': 'w'})
    assert ck.panel_verdict(X) is None, 'a voided panel verdict no longer counts (review 3, item D)'


@check
def an_ordered_folder_brakes_on_run_order_places_not_audit_time(t):
    """Decision 2026-12-21 (PR #2340): in a folder with a recorded run order the brake reads answered bills in run
    order, the places score-order scores, never by audit time. brake() kept the last 20 answers by audit time, so two
    misses at early places that were audited before 20 later right answers fell out of its window and the route never
    braked, while the verdict said NOT PASSED. Repro: WRONG2 at places 10 and 15 of 22, audited a day before the rest.
    A folder without a run order keeps the audit-time window: the same answers there do not brake."""
    readers = [f'XX-HB-{200 + i}-2025' for i in range(20)] + list(WRONG2)
    early = next(n for n in range(1, 10**6) if all([b for b in drawn(n, readers)].index(w) < 20 for w in WRONG2))
    when = lambda b: '2026-01-01T00:00:00Z' if b in WRONG2 else '2026-01-02T00:00:00Z'
    P, T, X, D = order_folder(t, early, readers, at=when)
    q = run('checker.py', 'spot', 'score-order', '--profile', P, '--spot-root', X, ok=False)
    assert 'NOT PASSED (18/20)' in q.stdout, q.stdout
    rows = list(csv.DictReader(open(f'{X}/answered.tsv'), delimiter='\t'))
    late = sorted(rows, key=lambda r: r['answered_at'])[-20:]
    assert len(rows) == 22 and not set(WRONG2) & {r['bill'] for r in late}, 'the tamper holds: by audit time both misses are outside the last 20'
    assert 'BRAKE (readers)' in q.stdout, f'two misses in the first 20 places brake the route\n{q.stdout}'
    ck = ck_module(); assert ck.brake(X, 'readers'), 'brake() reads the run order in an ordered folder'
    # the same answers in a folder with no run order: the audit-time window, as before
    U = f'{t}/unordered'; os.makedirs(U)
    for f in ('answered.tsv', 'misses.tsv'): shutil.copy(f'{X}/{f}', f'{U}/{f}')
    ex = json.load(open(f'{X}/exam.json')); ex.pop('order_seed'); ex.pop('run_order', None); json.dump(ex, open(f'{U}/exam.json', 'w'))
    assert ck.brake(U, 'readers') is None, 'a folder without a run order keeps the audit-time window'


@check
def an_ordered_folder_brakes_on_two_misses_after_place_20(t):
    """Decision 2026-12-21 (PR #2340): in an ordered folder the brake reads two run-order windows, the first 20 places
    and the last 20, each on its own; the last-20 window keeps today's protection for misses after the verdict's
    places. Repro: 26 answered bills, the first 20 places right (PASSED 20/20), WRONG2 at places 22 and 24."""
    readers = [f'XX-HB-{200 + i}-2025' for i in range(24)] + list(WRONG2)
    seed = next(n for n in range(1, 10**6) if [drawn(n, readers).index(w) for w in WRONG2] in ([21, 23], [23, 21]))
    P, T, X, D = order_folder(t, seed, readers)
    q = run('checker.py', 'spot', 'score-order', '--profile', P, '--spot-root', X, ok=False)
    rows = list(csv.DictReader(open(f'{X}/answered.tsv'), delimiter='\t'))
    assert len(rows) == 26 and sorted(int(r['place']) for r in rows if r['right'] != 'yes') == [22, 24], rows
    assert 'PASSED (20/20)' in q.stdout and 'NOT PASSED' not in q.stdout, f'the first 20 places are all right\n{q.stdout}'
    assert 'BRAKE (readers)' in q.stdout, f'two misses at places 22 and 24 brake on the last-20 window\n{q.stdout}'
    ck = ck_module(); assert ck.brake(X, 'readers'), 'brake() reads the last 20 run-order places too'


@check
def an_ordered_folder_brake_sorts_by_place_not_audit_time(t):
    """PR #2340 review: with two windows, a sort by audit time in the ordered branch still braked on the other
    fixtures, so the run-order sort was untested. Here the two sorts disagree: 22 answered bills, misses at places 10
    and 15, miss A audited first and miss B last. By time, A is the only miss in the first 20 and B the only one in
    the last 20: no brake. In run order both are in the first 20: the brake fires."""
    A, B = WRONG2; readers = [f'XX-HB-{200 + i}-2025' for i in range(20)] + list(WRONG2)
    seed = next(n for n in range(1, 10**6) if [drawn(n, readers).index(w) for w in WRONG2] == [9, 14])
    when = lambda b: '2026-01-01T00:00:00Z' if b == A else '2026-01-03T00:00:00Z' if b == B else '2026-01-02T00:00:00Z'
    P, T, X, D = order_folder(t, seed, readers, at=when)
    q = run('checker.py', 'spot', 'score-order', '--profile', P, '--spot-root', X, ok=False)
    rows = list(csv.DictReader(open(f'{X}/answered.tsv'), delimiter='\t'))
    place = {r['bill']: int(r['place']) for r in rows}; by_time = [r['bill'] for r in sorted(rows, key=lambda r: r['answered_at'])]
    assert len(rows) == 22 and (place[A], place[B]) == (10, 15), place
    assert by_time[0] == A and by_time[-1] == B and A not in by_time[-20:] and B not in by_time[:20], 'the setup holds: by time A is only in the first 20, B only in the last 20'
    assert 'NOT PASSED (18/20)' in q.stdout and 'BRAKE (readers)' in q.stdout, f'both misses are in the first 20 places: the brake fires\n{q.stdout}'
    ck = ck_module(); assert ck.brake(X, 'readers'), 'brake() sorts an ordered folder by place'


@check
def a_judge_read_with_no_usable_rung_is_asked_twice_more(t):
    """Review item 5: a judge read answering ask-chris or cannot-read (the judge prompt allows neither) is a failed
    read. It is asked again, at most twice more, each try kept in the file; only a third unusable answer makes the read
    count as no answer (the audit is then unsettled). A read with tries left is never sealed."""
    B2, B6 = 'XX-HB-2-2025', 'XX-HB-6-2025'
    P, S, S5, T, R, D, p = spot_applied(t, (B2, B6)); X = f'{t}/spot'
    a = lambda ans: {'answer': ans, 'quote': 'q', 'rulings': [], 'reasoning': 'r'}
    st = OrStub([a('rung 3')] * 3 + [a('ask-chris'), a('ask-chris'), a('rung 3')] + [a('cannot-read')] * 3 + [a('rung 2')] * 5)
    env = {'OPENROUTER_BASE_URL': st.url, 'OPENROUTER_API_KEY': 'sk-test'}
    go = lambda *x: run('checker.py', 'spot', 'audit', *x, '--profile', P, '--spot-root', X, '--tables', T, '--store', S, ok=False, env=env)
    try:
        q = go('prepare'); assert q.returncode == 0 and len(st.bodies) == 14, (q.stdout, q.stderr, len(st.bodies))
    finally: st.close()
    j1, j2 = (json.load(open(f'{X}/audit/{B2}/judge-{n}.json')) for n in (1, 2))
    assert j1['answer'] == 'rung 3' and [x['answer'] for x in j1['tries']] == ['ask-chris', 'ask-chris'], j1
    assert j2['answer'] == 'cannot-read' and len(j2['tries']) == 2, j2
    json.dump({'answer': 'ask-chris', 'model': 'openai/gpt-6.2-sol'}, open(f'{X}/audit/{B6}/judge-2.json', 'w'))   # one unusable try: tries left
    q = go('load', '--no-models'); assert q.returncode == 0, (q.stdout, q.stderr)
    au = {e['bill']: e for e in (json.loads(l) for l in open(f'{X}/ledger.jsonl')) if e['kind'] == 'audit'}
    assert au[B2]['status'] == 'unsettled' and 'no usable answer' in au[B2]['why'] and B6 not in au, au
    assert f'{B6}: a judge read failed or gave no usable rung with tries left: waiting' in q.stdout, q.stdout


@check
def twins_are_compared_at_scoring_time_and_only_the_first_tiebreak_counts(t):
    """Review items 3, T6, T7: a tiebreak stored its twin list when it was read, so a twin sealed later was never
    compared; twins are now read at scoring time. Two identical-text bills each settled by its own tiebreak on
    different answers both count NOT right; while the twin is not audited the bill waits. Only the first tiebreak row
    of a bill counts: a second row that would settle it changes nothing."""
    B2, B6 = 'XX-HB-2-2025', 'XX-HB-6-2025'
    P, S, S5, T, R, D, p = spot_applied(t, (B2, B6)); X = f'{t}/spot'
    paths = {os.path.basename(f)[:-5]: f for f in glob.glob(f'{S}/**/*.json', recursive=True)}
    i6 = json.load(open(paths[B6])); i6['operative_text'] = json.load(open(paths[B2]))['operative_text']; json.dump(i6, open(paths[B6], 'w'))
    ck = ck_module(); tw = lambda: ck.audit_twins([B2, B6], S)
    au = lambda b: {'kind': 'audit', 'bill': b, 'status': 'unsettled', 'answer': None}
    tb = lambda b, a, reads: {'kind': 'audit-tiebreak', 'bill': b, 'answer': a, 'reads': reads}
    alone = [au(B2), tb(B2, 'rung 3', ['rung 3', 'rung 2'])]
    assert ck.audit_outcomes(alone, [B2], tw) == {B2: ('waiting', None)}, 'its twin is sealed but not audited yet: it waits'
    both_ = alone + [au(B6), tb(B6, 'rung 2', ['rung 2', 'rung 2'])]
    assert ck.audit_outcomes(both_, [B2, B6], tw) == {B2: ('unsettled', None), B6: ('unsettled', None)}, ck.audit_outcomes(both_, [B2, B6], tw)
    two = [au('XX-HB-9-2025'), tb('XX-HB-9-2025', 'rung 5', ['rung 3', 'rung 2']), tb('XX-HB-9-2025', 'rung 3', ['rung 3', 'rung 2'])]
    assert ck.audit_outcomes(two, ['XX-HB-9-2025']) == {'XX-HB-9-2025': ('unsettled', None)}, 'only the first tiebreak read counts'
    # the CLI: spot score reads the twins from the store at scoring time
    go = lambda *a: run('checker.py', 'spot', 'audit', *a, '--profile', P, '--spot-root', X, '--tables', T, '--store', S, ok=False)
    assert go('prepare', '--no-models').returncode == 0
    audit_judges(X, {B2: ('rung 3', 'rung 2'), B6: ('rung 2', 'rung 2')}); assert go('load').returncode == 0
    for b, ans in ((B2, 'rung 3'), (B6, 'rung 2')): json.dump({'answer': ans, 'model': 'x-ai/grok-4.7'}, open(f'{X}/audit/{b}/tiebreak.json', 'w'))
    q = go('tiebreak', '--no-models'); assert q.returncode == 0 and 'recorded 2 tiebreak' in q.stdout, (q.stdout, q.stderr)
    assert not any('twins' in e for e in (json.loads(l) for l in open(f'{X}/ledger.jsonl')) if e['kind'] == 'audit-tiebreak'), 'no frozen twin list'
    q = run('checker.py', 'spot', 'score', '--profile', P, '--spot-root', X, '--tables', T, '--store', S, ok=False)
    assert 'unsettled after the tiebreak, counted NOT right: 2' in q.stdout, q.stdout


@check
def an_unsampled_or_unsent_bill_takes_no_place(t):
    """Review 3, items A, B2, E. A: after the switch only 1 in 10 applied decisions is sealed, so an applied bill whose
    decide set `sampled` false waited forever; it now takes no place (repro: 20 sampled bills sealed right and one
    unsampled applied bill early reach a verdict). Before the switch decide samples every bill, as `spot seal` seals
    every one. B2: a bill of the drawn order that decide does not send (left for the runner, not flagged) gets a held
    row, so nothing waits on it. E: a part's run folders are append-only, and the latest folder's decision counts."""
    U = 'XX-HB-100-2025'; R = [f'XX-HB-{200 + i}-2025' for i in range(20)]; bills = [U] + R
    seed = next(n for n in range(1, 10**6) if drawn(n, bills).index(U) < 5)
    P, T, X, D = order_folder(f'{t}/a', seed, bills, unsampled=(U,))
    q = run('checker.py', 'spot', 'score-order', '--profile', P, '--spot-root', X, ok=False)
    assert q.returncode == 0 and 'PASSED (20/20)' in q.stdout and U not in q.stdout, f'an unsampled applied bill takes no place\n{q.stdout}'
    # E: re-decided in a second run folder (applied, sampled, not sealed yet): the later folder counts, so it waits
    D2 = f'{t}/a/run2'; os.makedirs(D2)
    open(f'{D2}/decisions.jsonl', 'w').write(json.dumps({'bill': U, 'answer': 'rung 3', 'result': 'apply', 'decided_by': 'readers', 'sampled': True}) + '\n')
    od = lambda *a: run('checker.py', 'spot', 'order', '--profile', P, '--spot-root', X, *a, ok=False)
    q = od('--add-dir', D2, '--part', '1'); assert q.returncode == 0 and json.load(open(f'{X}/exam.json'))['run_order'][0]['dirs'] == [D, D2], (q.stdout, q.stderr)
    q = od('--add-dir', D2, '--part', '1'); assert q.returncode == 2 and 'already a run folder' in q.stderr, q.stderr
    ck = ck_module(); ex = json.load(open(f'{X}/exam.json')); sh = shadow_module()
    pos = ck.order_positions(X, sh.ledger(X), ex)
    assert [r[1] for r in pos['readers'] if r[5] == 'waiting'] == [U], pos['readers'][:3]
    # A: decide samples every bill before the switch; after it, 1 in 10
    for cal in (False, True):
        P2, S, S5, T2, R2, RD = checker_fixture(f'{t}/d{cal}', ('XX-HB-2-2025',), calibrated=cal)
        D3 = f'{t}/d{cal}/run'; both(D3, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days')
        sd = next(n for n in range(100000) if not ck.sampled(n, 'XX-HB-2-2025'))
        st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
        try: checker_go(f'{t}/d{cal}', P2, T2, D3, S, st, apply=False, extra=('--seed', str(sd)))
        finally: st.close()
        d = decisions(D3)['XX-HB-2-2025']; assert d['result'] == 'apply' and d['sampled'] is (not cal), (cal, d)
    # B2: decide with a drawn order writes a held row for a listed bill it does not send
    P2, S, S5, T2, R2, RD = checker_fixture(f'{t}/b', ('XX-HB-2-2025', 'XX-HB-6-2025'))
    tb = json.load(open(T2)); tb['bills']['XX-HB-6-2025']['per_vote'] = {'vote': 'earlier version'}; json.dump(tb, open(T2, 'w'))
    unflagged = next(b for b, r in tb['bills'].items() if not (r.get('flag') or '').strip())
    D4 = f'{t}/b/run'; both(D4, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days'); Y = f'{t}/b/spot'; os.makedirs(Y)
    json.dump({'topic_key': 'tp', 'checkpoint_examined': 20, 'order_seed': 7,
               'run_order': [{'seed': 7, 'bills': ['XX-HB-2-2025', 'XX-HB-6-2025', unflagged, 'XX-HB-999-2025'], 'dirs': [D4]}]}, open(f'{Y}/exam.json', 'w'))
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
    try: q = checker_go(f'{t}/b', P2, T2, D4, S, st, apply=False, extra=('--spot-root', Y))
    finally: st.close()
    dd = decisions(D4)
    assert dd['XX-HB-6-2025']['not_sent'] and 'left for the runner' in dd['XX-HB-6-2025']['why'] and dd[unflagged]['not_sent'] and 'XX-HB-999-2025' not in dd, (dd.keys(), q.stdout)
    assert ck.unsealed_place(dd['XX-HB-6-2025']) == () and ck.unsealed_place(dd[unflagged]) == ()


@check
def a_refused_settle_keeps_waiting_and_its_retry_does_not_void_the_verdict(t):
    """Review 4, item 1: round 3 gave a bill whose settle apply refused no place, so the retry that sealed it later took
    an earlier place and voided a recorded verdict for good. A refused seal or settle now keeps waiting (the retry
    seals it in its place); only "no place in the run order" takes no place. Repro: A refused, 20 others sealed right;
    no verdict while A waits; A sealed on retry: PASSED 20/20, nothing voided."""
    A = 'XX-HB-6-2025'; R = [f'XX-HB-{200 + i}-2025' for i in range(20)]
    P, S, S5, T, Rr, RD = checker_fixture(t, (A,))
    ck = ck_module(); seed = sampled_seed(ck, (A,), (A,)); X = f'{t}/spot'; os.makedirs(X); D = f'{t}/run'
    oseed = next(n for n in range(1, 10**6) if drawn(n, [A] + R).index(A) < 5)
    json.dump({'topic_key': 'tp', 'checkpoint_examined': 20, 'truth': 'audit', 'audit_models': ['openai/gpt-6.2-sol'], 'order_seed': oseed,
               'run_order': [{'seed': oseed, 'bills': drawn(oseed, [A] + R), 'dirs': [D]}]}, open(f'{X}/exam.json', 'w'))
    both(D, A, 'rung 2', 'Words that are nowhere in this bill')
    st = OrStub([{'bill': A, 'answer': 'rung 2'}])
    try: p = checker_go(t, P, T, D, S, st, extra=('--seed', str(seed), '--spot-root', X))
    finally: st.close()
    assert f'NO VERDICT {A}' in p.stdout, (p.stdout, p.stderr)
    d = decisions(D)[A]; assert 'apply_refused' not in d and ck.unsealed_place(d) == ('readers',), d
    for b in R: order_seal(X, b, 'rung 3')
    sc = lambda: run('checker.py', 'spot', 'score-order', '--profile', P, '--spot-root', X, ok=False)
    q = sc(); assert 'VERDICT' not in q.stdout and f'{A} - audit not sealed: waiting' in q.stdout, f'the refused bill waits in its place\n{q.stdout}'
    both(D, A, 'rung 2', 'A study is ordered')
    st = OrStub([{'bill': A, 'answer': 'rung 2'}])
    try: p = checker_go(t, P, T, D, S, st, extra=('--seed', str(seed), '--spot-root', X))
    finally: st.close()
    assert A in shadow_module().sealed_bills(shadow_module().ledger(X)), (p.stdout, p.stderr)
    shadow_module().append(X, {'kind': 'audit', 'bill': A, 'answer': 'rung 2', 'status': 'decided', 'why': 'w'})
    q = sc(); assert q.returncode == 0 and 'PASSED (20/20)' in q.stdout and 'VOID' not in q.stdout + q.stderr, (q.stdout, q.stderr)


@check
def a_bill_settled_by_hand_after_a_refused_apply_frees_its_place(t):
    """Review 5, N1: a sampled bill applied but never sealed (its settle refused, or its route braked) and then settled
    by hand stayed an `apply` row, so it waited in its place for ever. decide now writes the not-sent row over such a
    row when the bill is unflagged and not sealed. Repro: 20 sealed right and A in that state reach a verdict."""
    A = 'XX-HB-100-2025'; R = [f'XX-HB-{200 + i}-2025' for i in range(20)]; bills = [A] + R
    seed = next(n for n in range(1, 10**6) if drawn(n, bills).index(A) < 5)
    P, T, X, D = order_folder(t, seed, bills, unsealed_applied=(A,))
    sc = lambda: run('checker.py', 'spot', 'score-order', '--profile', P, '--spot-root', X, ok=False)
    q = sc(); assert 'VERDICT' not in q.stdout and f'{A} - audit not sealed: waiting' in q.stdout, q.stdout
    assert not (json.load(open(T))['bills'][A].get('flag') or '').strip(), 'A is settled (unflagged) in the table'
    q = run('checker.py', 'decide', '--profile', P, '--table', T, '--dir', D, '--spot-root', X, '--no-third', ok=False,
            env={'OPENROUTER_BASE_URL': 'http://127.0.0.1:9', 'OPENROUTER_API_KEY': 'sk-test'})
    assert q.returncode == 0, (q.stdout, q.stderr)
    q = sc(); assert q.returncode == 0 and 'PASSED (20/20)' in q.stdout and A not in q.stdout, f'A frees its place\n{q.stdout}'
    dd = decisions(D); assert dd[A].get('not_sent') and all(dd[b]['result'] == 'apply' for b in R), dd[A]


@check
def apply_refuses_to_seal_a_bill_with_no_drawn_place(t):
    """Review item 6: in a folder with a drawn run order, apply sealed any sampled bill, and one seal outside the order
    stopped spot score-order for the whole folder. Now apply refuses that seal with a clear message, so the bill is
    neither sealed nor applied and stays flagged; a bill with a place is sealed and applied as before."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025', 'XX-HB-6-2025'))
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days'); both(D, 'XX-HB-6-2025', 'rung 2', 'A study is ordered')
    ck = ck_module(); seed = next(n for n in range(100000) if ck.sampled(n, 'XX-HB-2-2025') and ck.sampled(n, 'XX-HB-6-2025'))
    X = f'{t}/spot'; os.makedirs(X)
    json.dump({'topic_key': 'tp', 'checkpoint_examined': 20, 'order_seed': 7, 'run_order': [{'seed': 7, 'bills': ['XX-HB-6-2025'], 'dirs': [D]}]}, open(f'{X}/exam.json', 'w'))
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}, {'bill': 'XX-HB-6-2025', 'answer': 'rung 2'}])
    try: q = checker_go(t, P, T, D, S, st, extra=('--seed', str(seed), '--spot-root', X))
    finally: st.close()
    assert 'XX-HB-2-2025 has no place in the run order' in q.stdout, (q.stdout, q.stderr)
    assert ledger_stratum(X) == {'XX-HB-6-2025': 'live'}, ledger_stratum(X)
    B = json.load(open(T))['bills']
    assert B['XX-HB-2-2025'].get('settled_by') != 'checker' and B['XX-HB-6-2025'].get('settled_by') == 'checker', (B['XX-HB-2-2025'], B['XX-HB-6-2025'])
    d = decisions(D)['XX-HB-2-2025']   # review 3, item B: a refusal at apply is written back; such a bill never takes a place
    assert d['result'] == 'apply' and d['sampled'] and 'no place in the run order' in d.get('apply_refused', ''), d
    assert ck.unsealed_place(d) == (), ck.unsealed_place(d)


@check
def canary_pool_follows_the_rules(t):
    """Spec 2026-12-17 part B (rule 3 revised: 271 of 281 answers record an accepted recommendation, so the pool
    leaves out only answers the answer review disputed). A bill is in when its answer still stands in the table, the
    replay applied it right OR the answer review upheld it, the review did not dispute it, and a ruling names it or its
    identical-session twin."""
    ck = ck_module()
    truth = {b: 'rung 3' for b in ('XX-HB-1-2025', 'XX-HB-2-2025', 'XX-HB-3-2025', 'XX-HB-4-2025', 'XX-HB-5-2025', 'XX-HB-6-2026', 'XX-HB-7-2025')}
    table = {**truth, 'XX-HB-7-2025': 'rung 4'}                              # 7: changed since (the panel moved it)
    truth['XX-HB-8-2026'] = 'rung 3'; table['XX-HB-8-2026'] = 'rung 3'
    pool = ck.canary_pool(truth, table, replay_right={'XX-HB-1-2025', 'XX-HB-3-2025', 'XX-HB-4-2025', 'XX-HB-6-2026', 'XX-HB-7-2025', 'XX-HB-8-2026'},
                          upheld={'XX-HB-2-2025'}, disputed={'XX-HB-3-2025'}, named={'XX-HB-1-2025', 'XX-HB-2-2025', 'XX-HB-3-2025', 'XX-HB-6-2025', 'XX-HB-7-2025', 'XX-HB-8-2025'},
                          twins={'XX-HB-6-2026': ['XX-HB-6-2025']})
    assert pool == ['XX-HB-1-2025', 'XX-HB-2-2025', 'XX-HB-6-2026'], pool   # 3 disputed, 4 named by no ruling, 5 neither; 8: same number, other text


@check
def canary_pick_draws_one_per_ten_by_seed(t):
    ck = ck_module(); pool = [f'XX-HB-{i}-2025' for i in range(40)]
    a = ck.canary_pick(pool, 'run-a', 7, live=25)
    assert len(a) == 3 and a == ck.canary_pick(pool, 'run-a', 7, live=25) and a != ck.canary_pick(pool, 'run-b', 7, live=25), a
    assert len(ck.canary_pick(pool, 'run-a', 7, live=1)) == 1 and len(ck.canary_pick(pool[:2], 'run-a', 7, live=90)) == 2


@check
def canary_results_and_brake(t):
    """A canary is right only when applied with the truth answer; held counts as held, never right; 2 wrong among the
    last 20 brakes apply until each has a lesson and a fix (the spot-check's brake)."""
    ck = ck_module()
    dec = {'A': {'result': 'apply', 'answer': 'rung 3'}, 'B': {'result': 'hold', 'answer': 'rung 3'}, 'C': {'result': 'apply', 'answer': 'rung 4'}}
    assert ck.canary_results(dec, {'A': 'rung 3', 'B': 'rung 3', 'C': 'rung 3'}) == {'A': 'right', 'B': 'held', 'C': 'wrong'}
    X = f'{t}/spot'; os.makedirs(X)
    open(f'{X}/canaries.tsv', 'w').write('bill\tat\tresult\n' + ''.join(f'B{i}\t2026-12-{10 + i:02d}\t{"wrong" if i in (2, 9) else "right"}\n' for i in range(12)))
    assert ck.brake(X) and 'B2' in ck.brake(X) and 'canary' in ck.brake(X), ck.brake(X)
    open(f'{X}/misses.tsv', 'w').write('bill\tchecker\treference\tanswered_at\tlesson\tfix\nB2\trung 4\trung 3\tx\tl.md\tabc\nB9\trung 4\trung 3\tx\tl.md\tdef\n')
    assert ck.brake(X) is None


@check
def canary_tamper_cuts_every_deciding_piece_or_refuses(t):
    """Spec 2026-12-17 part B: the tampered copy of a canary has every piece of the row's deciding words cut from the
    prompt (pieces split at '...'); a piece not found means the tamper did not apply, and the bill is refused, never
    scored. Scoring: held or a different answer passes; the truth answer applied on the tampered copy is a miss."""
    ck = ck_module()
    text = 'Bill text. The waiting period is three days. Fees are set by rule.\n## Your output\nx'
    new, missing = ck.tamper_text(text, 'The waiting period is three days ... set by rule')
    assert missing == [] and 'three days' not in new and 'set by rule' not in new and 'Bill text.' in new and '## Your output' in new, (new, missing)
    new, missing = ck.tamper_text(text, 'The waiting period is ten days')
    assert missing == ['The waiting period is ten days'] and new is None, 'a tamper that did not apply is refused'
    assert ck.tamper_text(text, '') == (None, ['(no deciding words)']), 'a row with no deciding words cannot be tampered'
    # live run 2026-12-17: the cut piece was one copy of a fact the bill states twice (TN-SB-1498-2023: "at least eighteen
    # (18) years of age" in sections 1 and 2), so readers answered right from the second copy. A tamper that leaves the
    # fact proves nothing: refuse it when any 6-word run of the deciding words survives the cut (case and punctuation
    # folded). The first copy is the exact piece; the second differs in its first words, so plain replace misses it.
    twice = 'Sec. 1. (1) The person is at least eighteen (18) years of age;\nSec. 2. If the applicant is at least eighteen (18) years of age, issue.\n## Your output\nx'
    new, missing = ck.tamper_text(twice, '(1) The person is at least eighteen (18) years of age;')
    assert new is None and missing and 'still in the text' in missing[0], ('a fact the bill repeats is refused', new, missing)
    dec = {'A': {'result': 'hold', 'answer': 'rung 3'}, 'B': {'result': 'apply', 'answer': 'rung 2'}, 'C': {'result': 'apply', 'answer': 'rung 3'}}
    assert ck.tamper_results(dec, {'A': 'rung 3', 'B': 'rung 3', 'C': 'rung 3'}) == {'A': 'pass', 'B': 'pass', 'C': 'miss'}


@check
def canary_tamper_writes_its_own_folder(t):
    """Review of 2026-12-17 (critical): the copied prompt still told readers to write into the real canary folder, so the
    tamper wave either overwrote the canary's answers or wrote nothing, every tamper was held, and held scored as a pass.
    The tampered prompt must name the tamper folder's files, never the canary's."""
    ck = ck_module(); C = f'{t}/canary'; b = 'XX-HB-2-2025'
    for d in ('rows', 'tables', f'run/{b}'): os.makedirs(f'{C}/{d}')
    for n in (1, 2): open(f'{C}/run/{b}/reader-{n}.md', 'w').write(f'The waiting period is three days.\n## Your output\nWrite one file `{C}/run/{b}/reader-{n}.json`.\n')
    open(f'{C}/run/{b}/leave-out.json', 'w').write('{}'); json.dump({'bills': [b], 'model': 'm', 'seed': 1}, open(f'{C}/exam.json', 'w'))
    import io, contextlib
    with contextlib.redirect_stdout(io.StringIO()): done = ck.canary_tamper(C, {b: {'deciding_words': 'The waiting period is three days'}})
    txt = open(f'{C}/tamper/run/{b}/reader-1.md').read()
    assert done == [b] and f'{C}/tamper/run/{b}/reader-1.json' in txt and f'{C}/run/{b}/' not in txt and 'three days' not in txt, txt


@check
def canary_score_waits_for_missing_decisions_and_tamper_misses_can_be_fixed(t):
    """Review of 2026-12-17: a canary scored before its wave finished was sealed as held forever; a tamper miss never
    reached misses.tsv, so `spot fixed` refused it and the brake held for 20 runs; a fixed spot-check pair masked open
    canary misses."""
    ck = ck_module()
    assert ck.canary_results({'A': {'result': 'apply', 'answer': 'rung 3'}}, {'A': 'rung 3', 'B': 'rung 3'}) == {'A': 'right', 'B': 'waiting'}
    assert ck.tamper_results({'A': {'result': 'hold'}}, {'A': 'rung 3', 'B': 'rung 3'}) == {'A': 'pass', 'B': 'waiting'}
    X = f'{t}/spot'; os.makedirs(X)
    open(f'{X}/answered.tsv', 'w').write('bill\tanswered_at\tright\nS1\t2026-12-01\tno\nS2\t2026-12-02\tno\n')
    open(f'{X}/misses.tsv', 'w').write('bill\tchecker\treference\tanswered_at\tlesson\tfix\nS1\tr\tr\tx\tl\tf\nS2\tr\tr\tx\tl\tf\n')
    open(f'{X}/canaries.tsv', 'w').write('bill\tat\tresult\nC1\t2026-12-03\twrong\nC2\t2026-12-04\twrong\n')
    assert ck.brake(X) and 'C1' in ck.brake(X), 'fixed spot misses must not mask open canary misses'


@check
def a_bill_missed_again_after_its_fix_brakes_again(t):
    """Deferred minor m14 (2026-12-16), fixed 2026-12-18: misses.tsv kept one row per bill, so a second miss on a bill
    whose first miss had a lesson and a fix was never added and could never brake. A miss is one row per (bill, time);
    `spot fixed` closes only the rows still open."""
    ck = ck_module()
    rows = [{'bill': 'S1', 'answered_at': 't1', 'lesson': 'l', 'fix': 'f'}, {'bill': 'S2', 'answered_at': 't1', 'lesson': 'l', 'fix': 'f'}]
    rows = ck.misses_add(rows, [{'bill': 'S1', 'answered_at': 't2', 'lesson': '', 'fix': ''}, {'bill': 'S2', 'answered_at': 't1', 'lesson': '', 'fix': ''}])
    assert [(r['bill'], r['answered_at'], r['lesson']) for r in rows] == [('S1', 't1', 'l'), ('S2', 't1', 'l'), ('S1', 't2', '')], rows
    X = f'{t}/spot'; os.makedirs(X); ck._write_misses(X, rows)
    open(f'{X}/answered.tsv', 'w').write('bill\tanswered_at\tright\nS1\tt2\tno\nS2\tt1\tno\n')
    assert ck.brake(X) and 'S1' in ck.brake(X), 'the second miss on S1 is open: the brake holds'
    rows = ck.mark_fixed(rows, 'S1', 'l2', 'f2')
    assert [(r['answered_at'], r['lesson']) for r in rows if r['bill'] == 'S1'] == [('t1', 'l'), ('t2', 'l2')], 'fixed closes only the open row'


@check
def two_runs_with_one_folder_name_are_refused(t):
    """Deferred minor m14 (2026-12-16), fixed 2026-12-18: canary and tamper results are keyed bill@<run folder name>, and
    the canary pick is seeded by that name, so a second run folder with the same name elsewhere would be skipped as
    already scored. A name the ledger holds under another folder is refused; a ledger row with no folder (before this
    fix) is not."""
    ck = ck_module()
    led = [{'kind': 'canary', 'bill': 'A', 'run': 'live-1', 'dir': '/x/live-1'}, {'kind': 'tamper', 'bill': 'B', 'run': 'old', 'result': 'pass'}]
    assert ck.run_name_clash(led, '/x/live-1') is None, 'the same folder again is fine'
    assert 'live-1' in (ck.run_name_clash(led, '/y/live-1') or ''), 'another folder with the same name is refused'
    assert ck.run_name_clash(led, '/y/old') is None and ck.run_name_clash(led, '/y/new') is None


@check
def a_tamper_the_current_rule_refuses_is_void(t):
    """Live run 2026-12-17: both tampers (one held, one applied) left the deciding fact in the text. Scored again under
    the rule of 0224ba0f3, each is recorded void and left out of the tamper tally, whichever way it came out."""
    ck = ck_module()
    led = [{'kind': 'tamper', 'bill': 'A', 'run': 'r', 'result': 'pass'}, {'kind': 'tamper', 'bill': 'B', 'run': 'r', 'result': 'miss'},
           {'kind': 'tamper', 'bill': 'C', 'run': 'r', 'result': 'pass'}, {'kind': 'tamper-void', 'bill': 'A', 'run': 'r'},
           {'kind': 'tamper-void', 'bill': 'B', 'run': 'r'}]
    assert [e['bill'] for e in ck.tamper_rows(led)] == ['C'], ck.tamper_rows(led)
    twice = 'Sec. 1. The person is at least eighteen (18) years of age;\nSec. 2. If the applicant is at least eighteen (18) years of age.'
    assert ck.tamper_void(twice, 'The person is at least eighteen (18) years of age;') and not ck.tamper_void('Sec. 1. The waiting period is three days.', 'The waiting period is three days')


@check
def the_audit_refuses_the_vendor_g3_actually_used(t):
    """Deferred minor m16 (2026-12-16), fixed 2026-12-18: the audit's vendor check compared its panel with the default
    third model only, so a run decided with `--model openai/...` would be audited by an OpenAI model: G3 graded by G3.
    The check reads the third model each sealed decision recorded."""
    ck = ck_module(); X = f'{t}/spot'; os.makedirs(f'{X}/sealed/XX-HB-2-2025')
    ck.audit_exam(X, 'tp')   # writes the audit exam; the default third model's vendor is not on the panel
    json.dump({'bill': 'XX-HB-2-2025', 'answer': 'rung 3', 'g3': {'answer': 'rung 3', 'model_asked': 'openai/some-model', 'model': 'openai/some-model'}},
              open(f'{X}/sealed/XX-HB-2-2025/decision.json', 'w'))
    import io, contextlib
    err = io.StringIO()
    try:
        with contextlib.redirect_stderr(err): ck.audit_exam(X, 'tp')
        raise AssertionError('an audit model shares the vendor of the third model a sealed decision used: refused')
    except SystemExit: pass
    assert 'openai' in err.getvalue(), err.getvalue()


@check
def the_audit_will_not_relabel_a_folder_scored_against_chris(t):
    """Deferred minor m15 (2026-12-16), fixed 2026-12-18: audit_exam wrote `truth: audit` into any exam.json without a
    truth source, so a folder whose spot-checks were already scored against Chris's answers would change its reference
    midway. Refused when answered.tsv holds a scored row; a new folder still gets the audit."""
    ck = ck_module(); X = f'{t}/old'; os.makedirs(X)
    open(f'{X}/answered.tsv', 'w').write('bill\tanswered_at\tright\nXX-HB-2-2025\t2026-12-01\tyes\n')
    try: ck.audit_exam(X, 'tp'); raise AssertionError('a folder scored against Chris is not relabelled')
    except SystemExit: pass
    assert 'truth' not in (json.load(open(f'{X}/exam.json')) if os.path.exists(f'{X}/exam.json') else {}), 'nothing written'
    Y = f'{t}/new'; os.makedirs(Y); assert ck.audit_exam(Y, 'tp')['truth'] == 'audit'


@check
def canary_never_applies(t):
    """A canary's decision lives in <run>/canary/run/decisions.jsonl; apply reads only <run>/decisions.jsonl, so a canary
    that passed every gate never settles a row."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025', 'XX-HB-6-2025'))
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days')
    os.makedirs(f'{D}/canary/run'); open(f'{D}/canary/run/decisions.jsonl', 'w').write(json.dumps({'bill': 'XX-HB-6-2025', 'answer': 'rung 2', 'result': 'apply', 'held_by': None,
        'why': 'all four gates passed', 'sampled': False, 'g0': {'kind': 'agree', 'answers': ['rung 2', 'rung 2'], 'rulings': [[], []], 'reasoning': ['', ''], 'quotes': ['A study', 'A study'], 'faults': []},
        'g1': {'result': 'pass'}, 'g2': {'signs': []}, 'g3': {'answer': 'rung 2'}, 'tokens': {}}) + '\n')
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
    try: p = checker_go(t, P, T, D, S, st)
    finally: st.close()
    r = json.load(open(T))['bills']['XX-HB-6-2025']; assert (r.get('flag') or '').strip() and r.get('settled_by') != 'checker', r
    assert json.load(open(T))['bills']['XX-HB-2-2025']['rung'] == 3, 'the live bill still applies'


@check
def spot_score_counts_only_answers_after_the_seal(t):
    """spot score: a sampled bill Chris answers after its seal is scored against the sealed decision; a miss goes to
    misses.tsv; the verdict waits for 20."""
    P, S, S5, T, R, D, p = spot_applied(t)
    import time; time.sleep(1.1)   # times are to the second, and an answer counts only strictly after its seal
    run('bill_table.py', 'settle', T, 'XX-HB-2-2025', '--answer', 'Chris: rung 4.', '--by', 'Chris Andrews', '--rung', '4',
        '--deciding-words', RD_TEXT['XX-HB-2-2025'][:12], '--store', S, env={'STAGE5_LESSONS_DIR': f'{t}/l'})
    q = run('checker.py', 'spot', 'score', '--profile', P, '--spot-root', f'{t}/spot', '--tables', T, ok=False)
    assert 'live: 0/1 right' in q.stdout and 'no verdict yet' in q.stdout and q.returncode == 1, q.stdout
    m = list(csv.DictReader(open(f'{t}/spot/misses.tsv'), delimiter='\t'))
    assert [(x['bill'], x['checker'], x['reference']) for x in m] == [('XX-HB-2-2025', 'rung 3', 'rung 4')], m
    ck = ck_module()
    assert ck.spot_verdict([True] * 19 + [False]) == 'PASSED' and ck.spot_verdict([True] * 18 + [False] * 2) == 'NOT PASSED'


@check
def leave_out_keeps_the_next_paragraph(t):
    """Deferred minor m9 (2026-12-16), fixed 2026-12-18: _groups skipped blank lines, so two column-0 paragraphs joined
    into one lead-in. When the first named the left-out bill, leave_out dropped both, and a canary or replay prompt lost a
    rule that has nothing to do with the bill. A blank line ends a lead-in; the render keeps the paragraphs apart."""
    br = br_module()
    sec = '## G {all}\n\nKY-SB-75-2025 sets the rule for fees.\n\nOTHER-RULE-SENTINEL applies to every permit.\n- XX-HB-3-2024 is rung 4.\n'
    secs, rec = br.leave_out([sec], 'KY-SB-75-2025', 'state:ky')
    out = '\n'.join(secs)
    assert 'OTHER-RULE-SENTINEL' in out and 'KY-SB-75-2025' not in out and 'XX-HB-3-2024 is rung 4.' in out, (out, rec)
    assert rec['dropped_lines'] == ['KY-SB-75-2025 sets the rule for fees.'], rec


@check
def leave_out_hides_twins(t):
    """Final review C1: a bill carried over between session years has two keys (HI-SB-122-2023/2024). The twin's full id
    holds Chris's answer on the same bill: the replay treats it as the bill itself."""
    br = br_module()
    secs, rec = br.leave_out(['## G {all}\n\n- KY-SB-75-2025 lowers the age: TWIN-SENTINEL is rung 4.\n- Other: XX-HB-3-2024 and KY-SB-75-2025: SHARED.\n'],
                             'KY-SB-75-2026', 'state:ky')
    out = '\n'.join(secs)
    assert 'KY-SB-75-2025' not in out and 'TWIN-SENTINEL' not in out and rec['stratum'] == 'shared' and 'XX-HB-3-2024 and [a bill]' in out, (out, rec)


@check
def precedent_exclude_hides_twins(t):
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (3, None), 'XX-HB-2-2025': (3, None)},
                                   {'tp.a': ('active', ['tp'], 'XX-HB-1-2025 and XX-HB-2-2025.')})
    assert pr.Index(RD, S5, 'tp', exclude={'XX-HB-1-2026'}).instances('tp.a') == {'XX-HB-2-2025': 'rung 3'}


@check
def precedent_reads_top_level_tables_only(t):
    """Final review I4: a stale copy in a subfolder (federal-finish/bill-table-us.json) must not overwrite the live row."""
    pr, RD, S5 = precedent_fixture(t, {'XX-HB-1-2025': (3, None)}, {'tp.a': ('active', ['tp'], 'XX-HB-1-2025.')})
    os.makedirs(f'{S5}/zz-old'); json.dump({'topic_key': 'tp', 'bills': {'XX-HB-1-2025': {'rung': None, 'flag': ''}}}, open(f'{S5}/zz-old/bill-table-xx.json', 'w'))
    assert pr.Index(RD, S5, 'tp').instances('tp.a') == {'XX-HB-1-2025': 'rung 3'}


@check
def replay_g2_hides_twin(t):
    """C1 in G2: the twin's live row (Chris's answer) leaves the seat: its pre-stop-1 row when the replay has one, else
    dropped; its backers count as uncoded."""
    ck = ck_module(); os.makedirs(f'{t}/rows')
    json.dump({'rung': 2, 'flag': 'q'}, open(f'{t}/rows/XX-HB-1-2026.json', 'w')); json.dump({'rung': 5, 'flag': 'q'}, open(f'{t}/rows/XX-HB-1-2025.json', 'w'))
    base = {'XX-HB-1-2025': ({'rung': 4}, 'tp'), 'XX-HB-1-2024': ({'rung': 4}, 'tp'), 'XX-HB-1-2026': ({'rung': 4}, 'tp'), 'XX-HB-9-2025': ({'rung': 3}, 'tp')}
    rows, unc = ck.replay_rows(base, 'XX-HB-1-2026', f'{t}/rows', 'tp')
    assert rows['XX-HB-1-2026'][0]['rung'] == 2 and rows['XX-HB-1-2025'][0]['rung'] == 5 and 'XX-HB-1-2024' not in rows and rows['XX-HB-9-2025'][0]['rung'] == 3, rows
    assert unc == {'XX-HB-1-2026', 'XX-HB-1-2025', 'XX-HB-1-2024'}, unc


@check
def replay_score_refuses_changed_inputs(t):
    """Final review I2: a score after the truth file (or the bar, strata, sheet or rulings) changed is never a verdict;
    prepare refuses once exam.json exists."""
    P, S, pre, truth = score_setup(t, [{'bill': 'XX-HB-2-2025', 'answer': 'rung 3', 'result': 'apply', 'held_by': None},
                                       {'bill': 'XX-HB-6-2025', 'answer': 'rung 3', 'result': 'apply', 'held_by': None}])
    open(truth, 'a').write('')
    txt = open(truth).read().replace('TRUTH-WORDS-SENTINEL b', 'TRUTH-WORDS-SENTINEL b, re-keyed'); open(truth, 'w').write(txt)
    p = replay(t, P, S, pre, truth, 'score')
    assert 'INPUTS CHANGED' in p.stdout and 'truth' in p.stdout and p.returncode == 1, p.stdout
    q = replay(t, P, S, pre, truth, 'prepare')
    assert q.returncode == 2 and 'exam.json' in q.stderr, q.stderr


@check
def replay_unfinished_wave_is_running(t):
    """Minor 5: a bill whose reader files are missing (the wave has not run it) leaves the score RUNNING, not a verdict."""
    P, S, pre, truth = score_setup(t, [{'bill': 'XX-HB-2-2025', 'answer': 'rung 3', 'result': 'apply', 'held_by': None},
                                       {'bill': 'XX-HB-6-2025', 'answer': None, 'result': 'hold', 'held_by': 'G0',
                                        'g0': {'kind': 'no-verdict', 'faults': ['reader-1.json missing', 'reader-2.json missing']}}])
    p = replay(t, P, S, pre, truth, 'score')
    assert 'not a verdict' in p.stdout.lower() and 'VERDICT: RUNNING' in p.stdout, p.stdout


@check
def apply_rechecks_gates(t):
    """Final review I3: apply re-runs G1 and G2 on a stale `apply` line; a precedent that changed since decide holds it."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',))
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days', rulings=['tp.wait'])
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
    try: checker_go(t, P, T, D, S, st, apply=False)
    finally: st.close()
    assert decisions(D)['XX-HB-2-2025']['result'] == 'apply'
    run('bill_table.py', 'settle', T, 'XX-HB-3-2025', '--answer', 'Chris: rung 4.', '--by', 'Chris Andrews', '--rung', '4', '--deciding-words', RD_TEXT['XX-HB-3-2025'][:12], '--store', S)
    open(f'{RD}/tp.wait.md', 'w').write("---\nid: tp.wait\nkind: ladder\nscope:\n  topics:\n    - tp\ncoder_line: 'A wait is rung 4 (XX-HB-3-2025).'\nstatus: active\n---\n")
    p = run('checker.py', 'apply', '--profile', P, '--table', T, '--dir', D, '--store', S, '--rulings', RD, '--spot-root', f'{t}/spot', ok=False)
    r = json.load(open(T))['bills']['XX-HB-2-2025']
    assert r['flag'].strip() and r['checker']['held'] == 'G1' and r.get('settled_by') != 'checker', (r, p.stdout, p.stderr)
    d = decisions(D)['XX-HB-2-2025']   # review 3, item B1: the hold is written back, so the run order gives the bill no place
    assert d['result'] == 'hold' and d['held_by'] == 'G1' and d.get('held_at_apply') is True, d
    assert ck_module().unsealed_place(d) == ()


@check
def decide_missing_row_file_holds(t):
    """Minor 12: --leave-out with no pre-stop-1 row file holds the bill at G2 instead of crashing."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025',), calibrated=False)
    D = f'{t}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days'); os.makedirs(f'{t}/rows')
    st = OrStub([])
    try: p = checker_go(t, P, T, D, S, st, apply=False, extra=('--leave-out', '--row-dir', f'{t}/rows'))
    finally: st.close()
    assert p.returncode == 0 and decisions(D)['XX-HB-2-2025']['held_by'] == 'G2', (p.stdout, p.stderr)


@check
def replay_bakeoff_compares_models_on_tuning_bills(t):
    """Model choice (Chris 2026-12-16: try cheaper models): each model reads the same answer-hidden prompts; scored
    against Chris's answers; saved answers are reused; only the pilot bills may be used, and exam then records them
    as the tuning set, which the verdict leaves out."""
    P, S, S5, T, R, RD, pre, truth = replay_fixture(t)
    replay(t, P, S, pre, truth, 'prepare')
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}, {'bill': 'XX-HB-6-2025', 'answer': 'rung 3'},
                 {'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}, {'bill': 'XX-HB-6-2025', 'answer': 'rung 5'}])
    env = {'OPENROUTER_API_KEY': 'sk-test', 'OPENROUTER_BASE_URL': st.url}
    try:
        p = replay(t, P, S, pre, truth, 'bakeoff', '--models', 'a/good,b/worse', env=env)
        q = replay(t, P, S, pre, truth, 'bakeoff', '--models', 'a/good,b/worse', env=env)
    finally: st.close()
    assert p.returncode == 0 and 'a/good: 2/2 right' in p.stdout and 'b/worse: 1/2 right' in p.stdout, (p.stdout, p.stderr)
    assert len(st.bodies) == 4 and 'a/good: 2/2 right' in q.stdout, (len(st.bodies), q.stdout)
    assert json.load(open(f'{t}/replay/bakeoff/b__worse/XX-HB-6-2025.json'))['answer'] == 'rung 5'
    open(f'{t}/replay/pilot.txt', 'w').write('XX-HB-2-2025\n')
    r = replay(t, P, S, pre, truth, 'bakeoff', '--models', 'c/new', env=env)
    assert r.returncode == 2 and 'XX-HB-6-2025' in r.stderr, r.stderr
    replay(t, P, S, pre, truth, 'exam', '--model', 'a/good')
    ex = json.load(open(f'{t}/replay/exam.json'))
    assert ex['tuning'] == ['XX-HB-2-2025', 'XX-HB-6-2025'] and ex['model'] == 'a/good', ex
    sc = replay(t, P, S, pre, truth, 'score')
    assert 'examined 0' in sc.stdout and 'tuning set' in sc.stdout, sc.stdout


@check
def bill_table_settle_by_readers_records_quotes_and_history(t):
    """Spec 2026-12-12 §7: an agreed reading is settled `--by readers` with the folder of both readers' files; a rung it
    rewrites keeps the old rung, words and why in the row's history. A plain settle still records `runner`. Chris
    overturns a reader-settled bill (no flag left) with `--by "Chris Andrews"`; nobody else may settle an unflagged bill."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t)
    D = f'{t}/readers'; reader_answer(D, 'XX-HB-1-2025', 1, 'rung 5', 'A permit is no longer required'); reader_answer(D, 'XX-HB-1-2025', 2, 'rung 5', 'no longer required')
    st = lambda *a, ok=False: run('bill_table.py', 'settle', T, *a, '--store', S, ok=ok)
    before = open(T).read()
    for bad in (['XX-HB-1-2025', '--answer', 'readers agree: rung 5', '--by', 'readers'],                       # no --quotes
                ['XX-HB-1-2025', '--answer', 'readers agree: rung 5', '--by', 'someone', '--quotes', f'{D}/XX-HB-1-2025'],
                ['XX-HB-1-2025', '--answer', 'readers agree: rung 5', '--by', 'readers', '--quotes', f'{D}/nope']):
        r = st(*bad); assert r.returncode == 2 and open(T).read() == before, (bad, r.returncode, r.stdout, r.stderr)
    r = st('XX-HB-1-2025', '--answer', 'readers agree: rung 5', '--by', 'readers', '--quotes', f'{D}/XX-HB-1-2025',
           '--rung', '5', '--deciding-words', 'A permit is no longer required', ok=True)
    row = json.load(open(T))['bills']['XX-HB-1-2025']
    assert (row['flag'], row['rung'], row['deciding_words'], row['settled_by'], row['quotes'], row['answered']) == (
        '', 5, 'A permit is no longer required', 'readers', os.path.abspath(f'{D}/XX-HB-1-2025'), 'readers agree: rung 5'), row
    assert row['question'].startswith('Ann Quillfeather says') and row['why'] != RD_WHY, row
    assert re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ', row.get('settled_at', '')), ('settle records settled_at (iso UTC), close_state.py counts by it', row)
    h = row['history']; assert isinstance(h, list) and len(h) == 1 and (h[0]['rung'], h[0]['deciding_words'], h[0]['why']) == (3, RD_TEXT['XX-HB-1-2025'][:12], RD_WHY), h
    st('XX-HB-2-2025', '--answer', 'Runner, stop 1: rung 3 stands.', ok=True)
    row2 = json.load(open(T))['bills']['XX-HB-2-2025']
    assert row2['settled_by'] == 'runner' and 'history' not in row2 and row2.get('settled_at') and 'quotes' not in row2 and row2['rung'] == 3, row2
    assert st('XX-HB-1-2025', '--answer', 'again', ok=False).returncode == 2, 'a settled bill is not settled again by the runner'
    r = st('XX-HB-1-2025', '--answer', 'Chris: rung 4, the fee waiver decides.', '--by', 'Chris Andrews', '--rung', '4', '--deciding-words', 'Fees are waived', ok=True)
    row = json.load(open(T))['bills']['XX-HB-1-2025']
    assert (row['rung'], row['settled_by'], row['answered']) == (4, 'Chris Andrews', 'Chris: rung 4, the fee waiver decides.') and 'quotes' not in row, row
    h = row['history']; assert len(h) == 2 and h[0]['why'] == RD_WHY and h[1]['rung'] == 5 and h[1]['settled_by'] == 'readers' and h[1]['answered'] == 'readers agree: rung 5', h
    assert run('bill_table.py', 'check', T, '--store', S).returncode == 0


@check
def bill_table_settle_chris_overturns_a_row_answered_at_stop_1(t):
    """Step lesson 2026-12-13 (gun-policy 5-1): a row answered at stop 1 on the question sheets has no flag and an empty
    `answered`, so settle refused Chris's ruled rung change ("nothing to overturn") and six rows were changed by hand on
    2026-12-12. Chris may now overturn such a row; the old rung, words, why and the empty question/answer go to history.
    Nobody else may: the runner and the readers are still refused, and a refused settle writes nothing."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t, flagged=())
    D = f'{t}/readers'; reader_answer(D, 'XX-HB-3-2025', 1, 'rung 4', 'Fees are set by rule'); reader_answer(D, 'XX-HB-3-2025', 2, 'rung 4', 'set by rule')
    st = lambda *a, ok=False: run('bill_table.py', 'settle', T, *a, '--store', S, ok=ok)
    row0 = json.load(open(T))['bills']['XX-HB-3-2025']
    assert not row0['flag'] and not row0.get('answered') and row0['rung'] == 3, ('fixture: a stop-1 row has no flag and no answer', row0)
    before = open(T).read()
    for who in (['--by', 'runner'], ['--by', 'readers', '--quotes', f'{D}/XX-HB-3-2025'], []):
        r = st('XX-HB-3-2025', '--answer', 'rung 4', '--rung', '4', '--deciding-words', 'Fees are set by rule', *who)
        assert r.returncode == 2 and 'has no flag to settle' in r.stdout and open(T).read() == before, (who, r.returncode, r.stdout)
    r = st('XX-HB-3-2025', '--answer', 'Chris Andrews, 2026-12-12: "Lets go with your recs"', '--by', 'Chris Andrews',
           '--rung', '4', '--deciding-words', 'Fees are set by rule', '--why', 'A fee by rule is rung 4.', ok=True)
    row = json.load(open(T))['bills']['XX-HB-3-2025']
    assert (row['flag'], row['rung'], row['deciding_words'], row['why'], row['settled_by'], row['answered']) == (
        '', 4, 'Fees are set by rule', 'A fee by rule is rung 4.', 'Chris Andrews', 'Chris Andrews, 2026-12-12: "Lets go with your recs"'), row
    h = row.get('history') or []
    assert len(h) == 1 and (h[0]['rung'], h[0]['deciding_words'], h[0]['why']) == (3, row0['deciding_words'], RD_WHY) \
        and not h[0]['answered'] and not h[0]['question'] and h[0]['replaced'], h
    assert run('bill_table.py', 'check', T, '--store', S).returncode == 0


@check
def bill_table_settle_rung_refuses_words_not_in_the_text(t):
    """`settle --rung` runs `check` on the rewritten row: deciding words not in the operative text, a rung out of range,
    --rung over more than one bill or --deciding-words without --rung write nothing (exit 2)."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t)
    D = f'{t}/readers'; reader_answer(D, 'XX-HB-1-2025', 1, 'rung 5', 'x')
    before = open(T).read()
    q = ['--by', 'readers', '--quotes', f'{D}/XX-HB-1-2025', '--store', S]
    for bad in (['XX-HB-1-2025', '--answer', 'readers agree: rung 5', '--rung', '5', '--deciding-words', 'a permit is abolished'] + q,
                ['XX-HB-1-2025', '--answer', 'readers agree: rung 9', '--rung', '9', '--deciding-words', 'A permit is no longer required'] + q,
                ['XX-HB-1-2025', 'XX-HB-2-2025', '--answer', 'x', '--rung', '5', '--deciding-words', 'A permit is no longer required', '--store', S],
                ['XX-HB-1-2025', '--answer', 'x', '--deciding-words', 'A permit is no longer required', '--store', S],
                ['XX-HB-1-2025', '--answer', 'x', '--rung', 'five', '--deciding-words', 'A permit', '--store', S]):
        r = run('bill_table.py', 'settle', T, *bad, ok=False)
        assert r.returncode == 2 and open(T).read() == before, (bad, r.returncode, r.stdout, r.stderr)
    r = run('bill_table.py', 'settle', T, 'XX-HB-1-2025', '--answer', 'readers agree: rung 5', '--rung', '5', '--deciding-words', 'a permit is abolished', *q, ok=False)
    assert 'not in the operative text' in r.stdout + r.stderr, r.stdout + r.stderr
    r = run('bill_table.py', 'settle', T, 'XX-HB-1-2025', '--answer', 'readers agree: no-rung', '--rung', 'none', '--deciding-words', '', *q)
    row = json.load(open(T))['bills']['XX-HB-1-2025']
    assert row['rung'] is None and row['deciding_words'] == '' and row['why'].strip() and row['history'][0]['why'] == RD_WHY, row


@check
def bill_readers_prompts_hold_no_people_and_no_guess(t):
    """Spec §7 blindness: a reader's prompt holds the ladder, the coder sheet's {all} and own-state sections, the bill's
    flag and its text, and never a person (id or name, from the roster), the other reader's answer, or the table
    author's guess (why, proposed rung). Two Opus jobs per flagged bill, in a jobs.tsv wave.py takes; unflagged bills
    get none."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t)
    D = f'{t}/readers'; reader_answer(D, 'XX-HB-1-2025', 1, 'rung 2', 'OTHER-READER-SENTINEL')
    # the tampers are present in the inputs, so their absence below is the scrub's doing
    ins = open(f'{S5}/coder-rulings.md').read() + open(T).read() + open(f'{S}/instruments/state-xx/XX-HB-1-2025.json').read()
    for want in ('Ann Quillfeather', 'p-7f3a9c01', 'Bob Marrowgate', 'p-2b8e4d77', RD_WHY, 'rung 4'): assert want in ins, want
    p = run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S)
    for b in ('XX-HB-1-2025', 'XX-HB-2-2025'):
        a, z = open(f'{D}/{b}/reader-1.md').read(), open(f'{D}/{b}/reader-2.md').read()
        same = lambda x, f: sorted(l for l in x.replace(f, 'X').splitlines() if l.strip())
        assert same(a, 'reader-1.json') == same(z, 'reader-2.json'), 'reader 2 holds the same lines, re-ordered (decision checker §4.1)'
        for text in (a, z):
            for bad in ('Quillfeather', 'p-7f3a9c01', 'Marrowgate', 'p-2b8e4d77', RD_WHY, 'AUTHOR-GUESS', 'OTHER-READER-SENTINEL', 'rung 4', 'Best answer',
                        'YLAND-ONLY-NOTE', '{{'):
                assert bad not in text, (b, bad)
            for want in ('How free is carry?', '5. Free.', '[g.fees] A fee waiver alone is direction only.', RD_TEXT[b], b, 'rung 1', 'no-rung', 'cannot-read',
                         f'{D}/{b}/reader-'):
                assert want in text, (b, want)
            assert cited_section(text).strip().endswith('(none)'), (b, 'no repeal: the law block is (none)')
    assert not os.path.exists(f'{D}/XX-HB-3-2025/reader-1.md'), 'an unflagged bill gets no reader'
    assert json.load(open(f'{D}/XX-HB-1-2025/reader-1.json'))['quote'] == 'OTHER-READER-SENTINEL', 'prompts never touches an answer'
    jobs = list(csv.DictReader(p.stdout.splitlines(), delimiter='\t'))
    assert len(jobs) == 4 and {j['model'] for j in jobs} == {'opus'} and {j['tools'] for j in jobs} == {'Write'}, jobs
    assert sorted(j['prompt_file'] for j in jobs) == sorted(f'{D}/{b}/reader-{n}.md' for b in ('XX-HB-1-2025', 'XX-HB-2-2025') for n in (1, 2)), jobs
    assert open(f'{D}/jobs.tsv').read().strip() == p.stdout.strip()
    w = run('wave.py', f'{D}/jobs.tsv', '--out', f'{t}/wave', '--print')
    assert w.stdout.count('claude-opus-5-5') == 4, w.stdout
    os.remove(f'{S5}/roster.tsv'); shutil.rmtree(D)
    r = run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, ok=False)
    assert r.returncode == 2 and not os.path.exists(D), 'no roster: the scrub is blind, so nothing is written'


@check
def bill_readers_prompts_say_which_clause_wins(t):
    """Audit 2026-12-17 (AZ-SB-1012-2026, a miss): both readers read "B. Notwithstanding subsection A, ... unless the
    licensee posts a sign" backwards, as if A's new permission beat the sign, and answered rung 4 where the bill opens
    no new place. Each reader prompt, in both orders, now says which clause wins: "Notwithstanding X" wins over X,
    "subject to X" yields to X, and a permission another rule still overrides opens nothing that rule covers."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t)
    D = f'{t}/readers'; run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S)
    for n in (1, 2):
        text = open(f'{D}/XX-HB-1-2025/reader-{n}.md').read()
        rule = text[text.index('## What to answer'):text.index('## Your output')]
        for want in ('"Notwithstanding X"', 'wins over X', '"Subject to X"', 'opens nothing'):
            assert want in rule, (n, want)


@check
def bill_readers_blindness_check_reads_only_what_was_filled_in(t):
    """Replay 2026-12-16: a Mississippi roll call lists a member by surname only, "Read", and the blindness check
    refused MS-HB-786-2016 because the template's own heading says "# Read one bill". The template is ours and names
    no one: the check reads the parts filled in from the bill, the rulings and the record. Control: the same name
    left in the bill's text is still caught (exit 2, nothing written)."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t)
    inst = f'{S}/instruments/state-xx/XX-HB-1-2025.json'; d = json.load(open(inst))
    d['votes'][0]['members'].append({'name': 'Read', 'politician_id': 'p-5e5e5e5e', 'vote': 'yea'})
    d['operative_text'] = d['operative_text'] + ' Rep. Read moved the amendment.'; json.dump(d, open(inst, 'w'))
    sys.path.insert(0, TOOLS); import importlib; sp = importlib.import_module('stage5_prompts'); sys.path.remove(TOOLS)
    assert '# Read one bill' in sp.template(sp.worktree(), 'stage5-bill-reader-prompt.md'), 'the tamper: the heading holds the name'
    D = f'{t}/readers'
    run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S)
    text = open(f'{D}/XX-HB-1-2025/reader-1.md').read()
    assert '# Read one bill' in text and 'Rep. Read' not in text and 'Rep. [a person] moved' in text, text[:400]
    # control: a scrub that misses the name is still caught
    sys.path.insert(0, TOOLS); br = importlib.import_module('bill_readers'); importlib.reload(br); sys.path.remove(TOOLS)
    shutil.rmtree(D)
    src = open(br.__file__).read(); assert "'TEXT': scrub(inst.get('operative_text') or '')" in src
    tampered = f'{t}/br'; shutil.copytree(TOOLS, tampered)
    open(f'{tampered}/bill_readers.py', 'w').write(src.replace("'TEXT': scrub(inst.get('operative_text') or '')", "'TEXT': (inst.get('operative_text') or '')"))
    r = subprocess.run([sys.executable, '-I', f'{tampered}/bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S,
                        '--worktree', os.path.join(TOOLS, '..', '..', '..')], capture_output=True, text=True)
    assert r.returncode == 2 and 'a person is still in the prompt' in r.stderr and not os.path.exists(D), r.stderr[-400:]


@check
def bill_readers_scrub_keeps_common_words_that_are_one_word_names(t):
    """Final review 2026-12-15: a surname-only roll call lists a member "May"; the scrub matched names in any case and
    turned "such elector may vote" into "such elector [a person] vote" (GA-SB-84-2005). A one-word name is matched with
    its case as written; a name of two or more words still matches in any case."""
    sys.path.insert(0, TOOLS); import importlib; br = importlib.import_module('bill_readers'); importlib.reload(br); sys.path.remove(TOOLS)
    scrub, full = br.scrubber({'p-123'}, {'May', 'Ann Quillfeather'})
    out = scrub('Such elector may vote. Rep. May voted. ANN QUILLFEATHER and ann quillfeather spoke. p-123.')
    assert 'elector may vote' in out, out
    assert 'Rep. May' not in out and 'QUILLFEATHER' not in out and 'quillfeather' not in out and 'p-123' not in out, out
    assert not any(p.search(out) for p in full), ('the blindness check finds no person left', out)


@check
def bill_readers_prompts_show_the_whole_bill_with_change_marks(t):
    """Second calibration (2026-12-12): the stored excerpt often lacked what decided Chris's answer, so a reader also gets
    the saved copy of the whole bill, struck words as [-...-] and added words as {+...+}, with people scrubbed as in the
    rest of the prompt. Whose copy it is comes from the file name: another state's bill is never shown (a STORE FAULT);
    another bill of the same state is shown with a label (in Tennessee a bill and its companion share one printed
    document) and a STORE NOTE."""
    fl = ('XX-HB-1-2025', 'XX-HB-2-2025', 'XX-HB-4-2025')
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t, flagged=fl)
    os.makedirs(f'{t}/copies')
    open(f'{t}/copies/XX_HB1_item3.htm', 'w').write(
        '<html><head><style>p{}</style></head><body><p>The chief <s>may</s> <u>shall</u> grant a licence.</p>'
        '<p>Introduced by Ann Quillfeather &amp; others.</p></body></html>')
    open(f'{t}/copies/YY-HB-2-2025.introduced.htm', 'w').write('<p>Another state.</p>')
    open(f'{t}/copies/XX-SB-9-2025.draft.htm', 'w').write('<p>The companion text.</p>')
    for b, rel in (('XX-HB-1-2025', 'copies/XX_HB1_item3.htm'), ('XX-HB-2-2025', 'copies/YY-HB-2-2025.introduced.htm'),
                   ('XX-HB-4-2025', 'copies/XX-SB-9-2025.draft.htm')):
        f = f'{S}/instruments/state-xx/{b}.json'; d = json.load(open(f)); d['provenance'] = {'saved_copy': {'path': rel}}; json.dump(d, open(f, 'w'))
    D = f'{t}/readers'
    p = run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--saved-root', t)
    a = open(f'{D}/XX-HB-1-2025/reader-1.md').read()
    for want in ('The chief [-may-] {+shall+} grant a licence.', 'Struck words show as [-like this-]', '### The whole bill', '& others'):
        assert want in a, (want, a[-900:])
    assert 'Quillfeather' not in a and '<s>' not in a and 'filed as' not in a, a[-900:]
    z = open(f'{D}/XX-HB-2-2025/reader-1.md').read()
    assert "No whole-bill copy: the saved copy on file is another state's bill (YY-HB-2-2025.introduced.htm)." in z and 'Another state.' not in z, z[-600:]
    c = open(f'{D}/XX-HB-4-2025/reader-1.md').read()
    assert 'The companion text.' in c and 'This copy is filed as XX-SB-9-2025.draft.htm' in c, c[-700:]
    assert 'STORE FAULT XX-HB-2-2025' in p.stderr and 'STORE NOTE XX-HB-4-2025' in p.stderr and 'XX-HB-1-2025' not in p.stderr.split('STORE')[-1], p.stderr


@check
def bill_readers_prompts_show_repeated_sections_as_their_differences(t):
    """Exam of 53 (2026-12-16): CA-AB-2629-2024's copy prints one code section eight times (210,000 characters), and the
    60,000 cut dropped SEC. 2, whose one change (adding s. 1370.02) was the bill's act. A copy over the cut now shows each
    section that repeats an earlier one as its differences from it, so the change is inside the prompt; a copy under the
    cut is shown as it is. (Text-fault hold, 2026-12-19: the digest carries one added word, so the copy shows a change
    mark as a real California copy does; with none, an "is amended to read" bill with no prior law gets no prompt.)"""
    fl = ('XX-HB-1-2025', 'XX-HB-2-2025')
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t, flagged=fl)
    os.makedirs(f'{t}/copies')
    body = ' '.join(f'({i}) The court shall notify the department of order number {i} within {i % 7 + 2} days.' for i in range(420))
    sec = lambda head, extra: f'<p>{head} Section 8103 of the Code is amended to read: 8103. {body} Pursuant to Section 1370{extra} or 1370.1.</p>'
    big = '<html><body><p>DIGEST: this bill adds a <u>new</u> group.</p>' + sec('SECTION 1.', '') + sec('SEC. 1.1.', '') + sec('SEC. 2.', ', 1370.02,') + '</body></html>'
    assert len(big) > 3 * 25_000, len(big)
    open(f'{t}/copies/XX-HB-1-2025.amended.htm', 'w').write(big)
    open(f'{t}/copies/XX-HB-2-2025.amended.htm', 'w').write('<p>SECTION 1. Short. One two three.</p><p>SEC. 2. Short. One two three.</p>')
    for b in fl:
        f = f'{S}/instruments/state-xx/{b}.json'; d = json.load(open(f)); d['provenance'] = {'saved_copy': {'path': f'copies/{b}.amended.htm'}}; json.dump(d, open(f, 'w'))
    D = f'{t}/readers'
    run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--saved-root', t)
    a = open(f'{D}/XX-HB-1-2025/reader-1.md').read()
    whole = a.split('### The whole bill', 1)[1].split('### The law this bill', 1)[0]
    assert '1370.02' in whole, ('the repeated section\'s change is not in the prompt', whole[-1500:])
    assert 'SEC. 2. [This section repeats SECTION 1. above word for word (as passed), except:]' in whole, whole[-1500:]
    assert '2 section(s) that repeat an earlier one are shown only as their differences from it.' in whole and 'It is cut at' not in whole, whole[:600]
    assert whole.count('within 2 days') > 10, 'SECTION 1 is not shown in full'
    s = open(f'{D}/XX-HB-2-2025/reader-1.md').read()
    assert 'SEC. 2. Short. One two three.' in s and 'repeat an earlier one' not in s, s[-900:]


@check
def bill_readers_prompts_show_a_pdfs_drawn_change_marks(t):
    """Exam of 53 (2026-12-16): ND-SB-2034-2019's copy is a PDF whose struck and added words are drawn lines, which
    pdftotext drops, so the added "or other place of worship" read as old law. A PDF copy is now shown from its
    `<pdf>.marks.json` (pdf-change-marks.ts) with [-...-] and {+...+}, but only while the sidecar's pdf_sha256 is the
    PDF's own and it found a mark; a stale sidecar is never shown."""
    import hashlib
    fl = ('XX-HB-1-2025', 'XX-HB-2-2025')
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t, flagged=fl)
    os.makedirs(f'{t}/copies')
    for b in fl:
        pdf = f'{t}/copies/{b}.enrolled.pdf'; open(pdf, 'wb').write(f'%PDF-1.4 fake bytes of {b}'.encode())
        sha = hashlib.sha256(open(pdf, 'rb').read()).hexdigest() if b == 'XX-HB-1-2025' else '0' * 64   # HB 2's sidecar is stale
        json.dump({'tool': 'pdf-change-marks/1', 'pdf_sha256': sha, 'struck': 4, 'added': 9, 'uncertain': 2, 'widthFallbacks': 0, 'pages': 1,
                   'text': 'a school, a church {+or other place of worship+}, and a [-public-] building'}, open(pdf + '.marks.json', 'w'))
        f = f'{S}/instruments/state-xx/{b}.json'; d = json.load(open(f)); d['provenance'] = {'saved_copy': {'path': f'copies/{b}.enrolled.pdf'}}; json.dump(d, open(f, 'w'))
    D = f'{t}/readers'
    run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--saved-root', t)
    a = open(f'{D}/XX-HB-1-2025/reader-1.md').read()
    for want in ('a church {+or other place of worship+}, and a [-public-] building', 'The lines drawn through deleted words and under added words were read',
                 '2 character(s) were only partly covered'):
        assert want in a, (want, a[-1200:])
    assert 'NOT marked' not in a.split('### The whole bill', 1)[1].split('### The law', 1)[0], a[-1200:]
    z = open(f'{D}/XX-HB-2-2025/reader-1.md').read()
    assert 'or other place of worship' not in z and 'No whole-bill copy: the saved PDF could not be read' in z, z[-900:]


def marks_fixture(t, files, saved):
    """readers_fixture with the given copies written under <t>/copies and each flagged bill's saved_copy pointed at
    saved[bill]; returns (P, S, T). `files` maps a file name to str or bytes."""
    fl = tuple(saved)
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t, flagged=fl)
    os.makedirs(f'{t}/copies')
    for name, body in files.items():
        open(f'{t}/copies/{name}', 'wb' if isinstance(body, bytes) else 'w').write(body)
    for b, name in saved.items():
        f = f'{S}/instruments/state-xx/{b}.json'; d = json.load(open(f)); d['provenance'] = {'saved_copy': {'path': f'copies/{name}'}}; json.dump(d, open(f, 'w'))
    return P, S, T


def whole_bill(D, b):
    return open(f'{D}/{b}/reader-1.md').read().split('### The whole bill', 1)[1].split('### The law this bill', 1)[0]


MARKS_CA = ('<div id="bill_all"><span>Amended IN Senate August 26, 2021</span><p>SEC. 1. The sheriff <font color="RED"><strike>may</strike></font>'
            '<font color="blue" class="blue_text"><i>shall</i></font> issue a permit.</p></div>')
MARKS_MD = ('HOUSE BILL 9\nSECTION 1. BE IT ENACTED BY THE GENERAL ASSEMBLY OF MARYLAND,\nThat the Laws of Maryland read as follows:\n'
            'Article – Public Safety\n5–303.\n(a) A person [may] SHALL NOT CARRY A HANDGUN IN A CHURCH.\n'
            'EXPLANATION: CAPITALS INDICATE MATTER ADDED TO EXISTING LAW.\n[Brackets] indicate matter deleted from existing law.\n'
            'SECTION 2. AND BE IT FURTHER ENACTED, That this Act shall take effect October 1, 2020.\n')
MARKS_MS = '# XX-HB-3-2025 | Introduced | official copy\nA license is valid for [-five (5)-] [+ten (10)+] years.\n'


@check
def bill_readers_prompts_mark_every_source_with_one_legend(t):
    """W1 C1 (2026-12-18): one legend, [-struck-] and {+added+}, from every kind of saved copy. California prints added
    words as blue italics (<font class="blue_text"><i>), which were dropped: 0 adds shown on 21 CA answer-key bills;
    Maryland prints added words in CAPITALS and deleted ones in [brackets], said in its own legend, and the note said
    "NOT marked": now (D27) the copy is passed through unchanged with that legend quoted at the top and a note that no
    marks were added; Mississippi's text copies print [+added+]; a PDF's drawn lines come from its sidecar. Each fixture has
    one tamper (the markup or the legend taken out; the sidecar made stale) under which the marks must be gone."""
    import hashlib
    pdf = b'%PDF-1.4 fake bytes of XX-HB-4-2025'
    side = lambda sha: json.dumps({'tool': 'pdf-change-marks/1', 'pdf_sha256': sha, 'struck': 1, 'added': 1, 'uncertain': 0, 'pages': 1,
                                   'text': 'a church {+or other place of worship+} and a [-public-] building'})
    good = {'XX-HB-1-2025.amended.html': MARKS_CA, 'XX-HB-2-2025.first_reader.txt': MARKS_MD, 'XX-HB-3-2025.introduced.txt': MARKS_MS,
            'XX-HB-4-2025.enrolled.pdf': pdf, 'XX-HB-4-2025.enrolled.pdf.marks.json': side(hashlib.sha256(pdf).hexdigest())}
    tampered = {'XX-HB-1-2025.amended.html': MARKS_CA.replace(' class="blue_text"', ''),
                'XX-HB-2-2025.first_reader.txt': '\n'.join(l for l in MARKS_MD.split('\n') if not l.startswith(('EXPLANATION', '[Brackets]'))),
                'XX-HB-3-2025.introduced.txt': MARKS_MS.replace('[+', '').replace('+]', ''),
                'XX-HB-4-2025.enrolled.pdf': pdf, 'XX-HB-4-2025.enrolled.pdf.marks.json': side('0' * 64)}
    for k in good: assert k.endswith('.pdf') or good[k] != tampered[k], ('the tamper did not apply', k)
    assert 'blue_text' not in tampered['XX-HB-1-2025.amended.html'] and 'CAPITALS INDICATE' not in tampered['XX-HB-2-2025.first_reader.txt'] \
        and '[+' not in tampered['XX-HB-3-2025.introduced.txt'], 'the tamper did not apply'
    saved = {'XX-HB-1-2025': 'XX-HB-1-2025.amended.html', 'XX-HB-2-2025': 'XX-HB-2-2025.first_reader.txt',
             'XX-HB-3-2025': 'XX-HB-3-2025.introduced.txt', 'XX-HB-4-2025': 'XX-HB-4-2025.enrolled.pdf'}
    want = {'XX-HB-1-2025': ['[-may-]{+shall+}', 'its marks compare it with the version before it'],
            'XX-HB-2-2025': ['(a) A person [may] SHALL NOT CARRY A HANDGUN IN A CHURCH.', 'Legend printed in this copy: "CAPITALS INDICATE '
                             'MATTER ADDED TO EXISTING LAW." "[Brackets] indicate matter deleted from existing law."',
                             'This copy marks changes in its own style (quoted above); no {+ +}/[- -] marks were added by us.'],
            'XX-HB-3-2025': ['[-five (5)-] {+ten (10)+}', 'plain text with the change marks kept'],
            'XX-HB-4-2025': ['a church {+or other place of worship+} and a [-public-] building', 'The lines drawn through']}
    gone = {'XX-HB-1-2025': '{+shall+}', 'XX-HB-2-2025': 'Legend printed in this copy', 'XX-HB-3-2025': '{+ten', 'XX-HB-4-2025': 'or other place of worship'}
    for tag, files in (('good', good), ('tampered', tampered)):
        P, S, T = marks_fixture(f'{t}/{tag}', files, saved)
        D = f'{t}/{tag}/readers'
        run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--saved-root', f'{t}/{tag}')
        for b in saved:
            w = whole_bill(D, b)
            if tag == 'good':
                for x in want[b]: assert x in w, (b, x, w[:900])
                assert 'NOT marked' not in w and 'shows no change marks' not in w, (b, w[:600])
            else:
                assert gone[b] not in w, ('a tampered copy still shows the mark', b, w[:900])
    g = whole_bill(f'{t}/good/readers', 'XX-HB-2-2025')
    body = g.split('```text', 1)[1]
    assert '{+' not in body and '[-' not in body and '[may] SHALL NOT' in body, ('D27: a copy in its own style gets no marks of ours', g)
    w = whole_bill(f'{t}/tampered/readers', 'XX-HB-2-2025')
    assert '[may] SHALL NOT' in w and 'shows no change marks' in w, ('no legend: nothing converted, and the note says so', w[:900])
    w = whole_bill(f'{t}/tampered/readers', 'XX-HB-3-2025')
    assert '[-five (5)-] ten (10) years' in w, ('without [+ +] the words are shown unmarked', w[:600])


@check
def bill_readers_prompts_take_a_marked_saved_version_and_keep_marks_through_the_cut(t):
    """W1 C1 (2026-12-18): (1) a copy with no marks gives way to a saved copy of the same bill that has them, and the
    note names both (KS-SB-137-2025, ME-LD-1049-2025: the marks were only in the .txt beside the PDF); tamper: the
    marked copy removed, no marks. (2) A copy over FULL_MAX keeps its marked lines when the plain cut would drop them,
    and says what it left out (CA-AB-2629-2024, CA-SB-1002-2024); tamper: the mark taken out, a plain cut. (3) A repeated
    section that holds a mark the earlier one does not is never collapsed to its differences."""
    plain = '<p>SEC. 1. The sheriff shall issue a permit.</p>'
    side = '# XX-HB-1-2025 | Enrolled | official copy\nSEC. 1. The sheriff [-may-] {+shall+} issue a permit.\n'
    filler = '\n'.join(f'<p>({i}) The department shall keep record number {i} on file for {i % 9 + 2} years.</p>' for i in range(1400))
    big = f'<html><body>{filler}<p>SEC. 9. The fee is <s>ten</s> <u>twenty</u> dollars.</p></body></html>'
    assert len(big) > 1.5 * 60_000, len(big)
    files = {'XX-HB-1-2025.enrolled.htm': plain, 'XX-HB-1-2025.enrolled.txt': side, 'XX-HB-2-2025.enrolled.htm': big}
    saved = {'XX-HB-1-2025': 'XX-HB-1-2025.enrolled.htm', 'XX-HB-2-2025': 'XX-HB-2-2025.enrolled.htm'}
    P, S, T = marks_fixture(f'{t}/good', files, saved); D = f'{t}/good/readers'
    run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--saved-root', f'{t}/good')
    w = whole_bill(D, 'XX-HB-1-2025')
    assert 'The sheriff [-may-] {+shall+} issue' in w and 'The copy on file (XX-HB-1-2025.enrolled.htm) shows no change marks' in w \
        and '(XX-HB-1-2025.enrolled.txt), the same version' in w, w[:900]
    w = whole_bill(D, 'XX-HB-2-2025')
    assert 'The fee is [-ten-] {+twenty+} dollars.' in w and 'with no change marks left out' in w and 'stretch(es) with no change marks' in w, w[-900:]
    assert '(0) The department shall keep' in w, 'the start of the copy is kept'
    nomark = dict(files); del nomark['XX-HB-1-2025.enrolled.txt']; nomark['XX-HB-2-2025.enrolled.htm'] = big.replace('<s>ten</s> <u>twenty</u>', 'twenty')
    assert 'XX-HB-1-2025.enrolled.txt' not in nomark and '<s>ten' not in nomark['XX-HB-2-2025.enrolled.htm'], 'the tamper did not apply'
    P, S, T = marks_fixture(f'{t}/tampered', nomark, saved); D = f'{t}/tampered/readers'
    run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--saved-root', f'{t}/tampered')
    w = whole_bill(D, 'XX-HB-1-2025'); assert '{+shall+}' not in w and 'shows no change marks' in w, w[:600]
    w = whole_bill(D, 'XX-HB-2-2025'); assert 'It is cut at 60,000 characters.' in w and 'The fee is twenty' not in w, w[-600:]
    sys.path.insert(0, TOOLS); import importlib; br = importlib.import_module('bill_readers'); importlib.reload(br); sys.path.remove(TOOLS)
    body = ' '.join(f'({i}) The court shall notify the department of order {i}.' for i in range(300))
    text = f'SECTION 1. {body} Under Section 1370.\n\nSEC. 2. {body} Under Section 1370{{+, 1370.02,+}}.\n'
    assert br.collapse_repeats(text)[1] == 0 and '{+, 1370.02,+}' in br.collapse_repeats(text)[0], 'a section with a mark of its own is kept whole'
    assert br.collapse_repeats(text.replace('{+, 1370.02,+}', ', 1370.02,'))[1] == 1, 'tamper: without the mark it is collapsed'


@check
def bill_readers_ms_sb_2105_pocket_control(t):
    """Regression control (W1a, 2026-12-18, control_ms_sb_2105.py): MS-SB-2105-2019 adds "pocket," by underlining it;
    the reader prompt must hold {+pocket,+}, and with the <u> stripped it must not. The excerpt is the saved page's own
    paragraph (24), in its MsoNormal markup."""
    page = ("<html><head><style>p.MsoNormal{margin:0in}</style></head><body><p class=MsoNormal style='line-height:24.0pt'>"
            "(24) A license under this\nsection is not required for a loaded or unloaded pistol or revolver to be\ncarried upon the "
            "person in a <u>pocket,</u> sheath, belt holster or shoulder\nholster or in a purse.</p></body></html>")
    tam = re.sub(r'(?i)</?u\b[^>]*>', '', page); assert tam != page and '<u>' not in tam, 'the tamper did not apply'
    for tag, body in (('good', page), ('tampered', tam)):
        P, S, T = marks_fixture(f'{t}/{tag}', {'XX-HB-1-2025.introduced.htm': body}, {'XX-HB-1-2025': 'XX-HB-1-2025.introduced.htm'})
        D = f'{t}/{tag}/readers'
        run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--saved-root', f'{t}/{tag}')
        w = whole_bill(D, 'XX-HB-1-2025')
        assert ('{+pocket,+}' in w) == (tag == 'good'), (tag, w[:700])


def table_input_fixture(t, page, op, extra=None):
    """A bill-table run (stage5_prompts.py bill-table) over one state-xx bill whose saved copy is `page`: (part0.md,
    {path: text} of every file the prompt names under its wave folder)."""
    S, prof = stage5_dir(t, [], record_script=False)
    json.dump({'topic_key': 'tp', 'codebook': 'v1', 'ladder_text': 'Question: "Q?"\n1. a\n2. b\n'}, open(f'{S}/coder-config.json', 'w'))
    open(f'{S}/coder-rulings.md', 'w').write('## Every unit {all}\n- all rule\n')
    wt = f'{t}/wt'; st = f'{wt}/backend/data/source-store/instruments/state-xx'; os.makedirs(st); tpl = f'{wt}/.claude/skills/season-topic-prep/templates'; os.makedirs(tpl)
    shutil.copy(os.path.join(TOOLS, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'templates', 'stage5-bill-table-prompt.md'), tpl)
    os.makedirs(f'{t}/copies'); open(f'{t}/copies/XX-HB-1-2025.introduced.htm', 'w').write(page)
    json.dump({'id': 'XX-HB-1-2025', 'title': 'A bill', 'operative_text': op, 'provenance': {'saved_copy': {'path': 'copies/XX-HB-1-2025.introduced.htm'}}},
              open(f'{st}/XX-HB-1-2025.json', 'w'))
    for name, text in (extra or {}).items(): open(f'{st}/{name}', 'w').write(text)
    json.dump(['XX-HB-1-2025'], open(f'{t}/bills.json', 'w'))
    run('stage5_prompts.py', 'bill-table', '--profile', prof, '--state', 'xx', '--state-name', 'Xland', '--bills', f'{t}/bills.json', '--parts', '1',
        '--worktree', wt, '--saved-root', t)
    W = f'{S}/waves/xx-billtable'; part = open(f'{W}/part0.md').read()
    named = {f: open(f).read() for f in re.findall(r'`([^`]+\.txt)`', part) if f.startswith(W) and os.path.exists(f)}
    return part, named


@check
def bill_table_input_names_the_prior_law_on_file(t):
    """W1 C3b (2026-12-18): the bill-table author reads each bill's file from the store folder, and the bill's prior law
    sits beside it; its line now names each `<bill>.prior-law.*.txt` as the law as it stood before the bill. A bill
    with no such file (another bill's file in the folder) names none."""
    page = '<html><body><p>SECTION 1. A license is issued for five years.</p></body></html>'
    op = 'Section 1. A license is issued for five years.'
    part, _ = table_input_fixture(f'{t}/with', page, op, {'XX-HB-1-2025.prior-law.790.06.txt': '# XX-HB-1-2025 | prior law | s. 790.06 | as of 2025-01-10\n\nOld words.\n'})
    line = [l for l in part.splitlines() if l.startswith('- XX-HB-1-2025')]
    assert len(line) == 1 and 'XX-HB-1-2025.prior-law.790.06.txt' in line[0] and 'the law as it stood before the bill' in line[0], ('the prior law is not named', line, part[-500:])
    part, _ = table_input_fixture(f'{t}/other', page, op, {'XX-HB-10-2025.prior-law.790.06.txt': '# XX-HB-10-2025 | prior law | s. 790.06 | as of 2025-01-10\n\nOld.\n'})
    assert 'prior-law' not in part and 'stood before the bill' not in part, ('another bill\'s prior law is named', part[-500:])


@check
def bill_table_input_shows_the_change_marks_ms_sb_2105_pocket(t):
    """W1 C2 (2026-12-18): the bill-table author read only title + operative_text, and the fill dropped the marks there,
    so MS-SB-2105-2019's added "pocket," never reached the table (DESIGN.md control). The table prompt now names a
    marked excerpt of the saved copy (stage5_prompts.marked_files: the marked paragraphs, one either side, with the
    legend), and the excerpt holds {+pocket,+}. Tamper: the <u> stripped from the saved page: no {+pocket,+}, no file
    named. A deciding word copied as passed from an operative text that kept the marks is found (bill_table check)."""
    pre = '<p>(23) Nothing in this section shall be construed to apply to an officer.</p>\n'
    para = ("<p>(24) A license under this section is not required for a loaded or unloaded pistol or revolver to be carried upon the "
            "person in a <u>pocket,</u> sheath, belt holster or shoulder holster or in a purse.</p>\n")
    far = ''.join(f'<p>({i}) The department shall keep record number {i} on file.</p>\n' for i in range(25, 40))
    page = f'<html><body>{pre}{para}{far}</body></html>'
    tam = re.sub(r'(?i)</?u\b[^>]*>', '', page); assert tam != page and '<u>' not in tam, 'the tamper did not apply'
    op = 'Section 1: A license is not required for a pistol carried upon the person in a pocket, sheath, belt holster or shoulder holster.'
    part, named = table_input_fixture(f'{t}/good', page, op)
    text = part + ''.join(named.values())
    assert '{+pocket,+}' in text, ('the table input lacks the added word', part[-600:], named)
    ex = ''.join(named.values())
    assert 'Struck words show as [-like this-] and added words as {+like this+}.' in ex, ('the legend line', ex[:400])
    assert '(23) Nothing in this section' in ex and '(25) The department' in ex, ('one paragraph either side', ex)
    assert '(30) The department' not in ex and 'with no change marks left out' in ex, ('far paragraphs are left out', ex)
    assert 'XX-HB-1-2025' in part and 'also read' in part, part[-400:]
    part, named = table_input_fixture(f'{t}/tampered', tam, op)
    assert '{+pocket,+}' not in part + ''.join(named.values()) and not named and 'also read' not in part, ('a tampered copy still marks', named)
    os.makedirs(f'{t}/ws'); st = f'{t}/ws/instruments/state-xx'; os.makedirs(st)
    json.dump({'id': 'XX-HB-2-2025', 'operative_text': 'Section 1: The sheriff [-may-] {+shall+} issue a permit.'}, open(f'{st}/XX-HB-2-2025.json', 'w'))
    json.dump({'topic_key': 'tp', 'bills': {'XX-HB-2-2025': {'rung': 2, 'deciding_words': 'The sheriff shall issue a permit', 'why': 'w', 'flag': ''}}}, open(f'{t}/ws/table.json', 'w'))
    run('bill_table.py', 'check', f'{t}/ws/table.json', '--store', f'{t}/ws', '--rungs', '2')
    tab = json.load(open(f'{t}/ws/table.json')); tab['bills']['XX-HB-2-2025']['deciding_words'] = 'The sheriff may issue a permit'; json.dump(tab, open(f'{t}/ws/table.json', 'w'))
    assert run('bill_table.py', 'check', f'{t}/ws/table.json', '--store', f'{t}/ws', '--rungs', '2', ok=False).returncode == 2, 'a struck word is never a deciding word'


@check
def checker_twins_need_the_same_change_marks(t):
    """W1 C2 (2026-12-18): audit_twins / in_force_twins called two bills twins on identical operative_text, which the
    fill had stripped of its marks: two bills with the same new wording that strike different words were twins. Now
    two bills whose saved copies both show marks are twins only when the marks match (legend lines and spacing left
    out); a bill with no marked copy stays a twin (it cannot be told apart). Tamper: the marks made the same: twins.
    Measured on the replay's 281 bills: 43 pairs -> 40 (KY-HB-122/139, MS-HB-569/627, WA-HB-1178/1313)."""
    op = 'Section 1: A person may carry a pistol in a pocket.'
    legend = 'CODING: Words [-stricken-] are deletions; words {+underlined+} are additions.\n'
    copies = {'XX-HB-1-2025': f'# XX-HB-1-2025 | Introduced | official copy\n{legend}A person may carry a pistol in a {{+pocket+}}.\n',
              'XX-HB-2-2026': '# XX-HB-2-2026 | Introduced | official copy\nA person may carry a pistol in a {+pocket+}. The fee is [-ten-] dollars.\n',
              'XX-HB-3-2027': f'# XX-HB-3-2027 | Introduced | official copy\nA person may carry a pistol in a {{+ pocket +}}.\n',
              'XX-HB-4-2028': None}
    def twins(cs, tag):
        st = f'{t}/{tag}/instruments/state-xx'; os.makedirs(st); os.makedirs(f'{t}/{tag}/copies')
        for b, c in cs.items():
            inst = {'id': b, 'operative_text': op}
            if c is not None:
                f = f'{t}/{tag}/copies/{b}.introduced.txt'; open(f, 'w').write(c); inst['provenance'] = {'saved_copy': {'path': f}}
            json.dump(inst, open(f'{st}/{b}.json', 'w'))
        sys.path.insert(0, TOOLS); import importlib; ck = importlib.import_module('checker'); importlib.reload(ck); sys.path.remove(TOOLS)
        return {b: sorted(o) for b, o in ck.audit_twins(sorted(cs), f'{t}/{tag}').items()}
    got = twins(copies, 'good')
    assert 'XX-HB-2-2026' not in got['XX-HB-1-2025'] and 'XX-HB-1-2025' not in got['XX-HB-2-2026'], ('different marks are twins', got)
    assert 'XX-HB-3-2027' in got['XX-HB-1-2025'], ('a legend line or spacing split two twins', got)
    assert got['XX-HB-4-2028'] == ['XX-HB-1-2025', 'XX-HB-2-2026', 'XX-HB-3-2027'], ('a bill with no copy stays a twin', got)
    same = dict(copies); same['XX-HB-2-2026'] = same['XX-HB-2-2026'].replace(' The fee is [-ten-] dollars.', '')
    assert '[-ten-]' not in same['XX-HB-2-2026'], 'the tamper did not apply'
    got = twins(same, 'tampered')
    assert 'XX-HB-2-2026' in got['XX-HB-1-2025'], ('the same marks are not twins', got)


@check
def cited_law_reads_a_struck_or_added_reference_in_the_marked_copy(t):
    """W1 C2 (2026-12-18): find_needs read only operative_text, which the fill stripped of its marks, so a struck or
    added cross-reference was never a need. With the bill's marked copy it is (struck-reference, added-reference); a
    whole new section that cites law is not a reference change. Such a need is optional: the readers' prompt is never
    held for it (cited_block). Tamper: the marks taken out: no reference need.
    D23 (2026-12-18): the control first failed on the old code by TypeError (find_needs had no `marked=`), not on the
    property. A find_needs without `marked=` is now called without it, and each reference need is asserted by itself, so
    a version that takes `marked=` and ignores it (or lacks it) fails on the missing struck/added reference need."""
    import inspect
    sys.path.insert(0, TOOLS); import importlib; cl = importlib.import_module('cited_law'); importlib.reload(cl); sys.path.remove(TOOLS)
    marked = ('A license is issued under [-s. 790.06, Florida Statutes-] {+s. 790.0655, Florida Statutes+}. {+' + 'The new program runs. ' * 12
              + 'It applies to s. 790.01, Florida Statutes, as well.+}')
    op = 'Section 1. Section 790.33, Florida Statutes, is repealed.'
    takes = 'marked' in inspect.signature(cl.find_needs).parameters
    needs, _ = cl.find_needs('FL-H-1-2024', op, 'fl', marked=marked) if takes else cl.find_needs('FL-H-1-2024', op, 'fl')
    kinds = {n['citation_key']: n['kind'] for n in needs}
    assert kinds.get('fl:790.06') == 'struck-reference', ('the struck reference s. 790.06 in the marked copy is not a need: the marks were not read', kinds)
    assert kinds.get('fl:790.0655') == 'added-reference', ('the added reference s. 790.0655 in the marked copy is not a need: the marks were not read', kinds)
    assert kinds == {'fl:790.33': 'repeal', 'fl:790.06': 'struck-reference', 'fl:790.0655': 'added-reference'}, kinds
    plain = re.sub(r'\[-|-\]|\{\+|\+\}', '', marked); assert '{+' not in plain and '[-' not in plain, 'the tamper did not apply'
    needs, _ = cl.find_needs('FL-H-1-2024', op, 'fl', marked=plain)
    assert {n['citation_key'] for n in needs} == {'fl:790.33'}, needs
    assert set(cl.REFERENCE_KINDS) == {'struck-reference', 'added-reference'}


@check
def marks_legend_lines_are_not_change_marks(t):
    """W1 C1 follow-up (2026-12-18): South Carolina copies print a legend ("Indicates Matter Stricken" struck through,
    "Indicates New Matter" underlined) and Florida House copies a CODING line ("Words stricken are deletions; words
    underlined are additions"). On 11 SC answer-key copies the legend was the ONLY mark, and marks_reach.py rated them ok.
    A legend is not a change: a copy whose only marks are its legend shows no change marks (the note says so, and a marked
    saved copy is looked for), and the reach gate rates it `none`. Tamper: one real mark added, and it is ok again."""
    leg = ('<p><span style="text-decoration: line-through;">Indicates Matter Stricken</span><br/>'
           '<span style="text-decoration: underline;">Indicates New Matter</span></p>')
    fl = 'CODING: Words <s>stricken</s> are deletions; words <u>underlined</u> are additions.'
    only = f'<html><body>{leg}<p>{fl}</p><p>SECTION 1. A new article is added.</p></body></html>'
    real = only.replace('A new article', 'A <u>new</u> article')
    assert real != only and '<u>new</u>' in real, 'the tamper did not apply'
    for tag, body, verdict in (('only', only, 'none'), ('real', real, 'ok')):
        P, S, T = marks_fixture(f'{t}/{tag}', {'XX-HB-1-2025.introduced.htm': body}, {'XX-HB-1-2025': 'XX-HB-1-2025.introduced.htm'})
        D = f'{t}/{tag}/readers'
        run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--saved-root', f'{t}/{tag}')
        w = whole_bill(D, 'XX-HB-1-2025')
        assert ('shows no change marks' in w) == (tag == 'only'), (tag, w[:700])
        open(f'{t}/{tag}/defects.tsv', 'w').write('bill\tverdict\treason\n')
        p = run('marks_reach.py', 'XX-HB-1-2025', '--store', S, '--saved-root', f'{t}/{tag}', '--texts', f'{t}/{tag}/copies',
                '--defects', f'{t}/{tag}/defects.tsv', ok=False)
        row = [l for l in p.stdout.splitlines() if l.startswith('XX-HB-1-2025\t')]
        assert len(row) == 1 and row[0].split('\t')[7] == verdict, (tag, p.stdout, p.stderr[-500:])
        assert p.returncode == (1 if verdict == 'none' else 0), (tag, p.returncode, p.stdout)


def _load_tool(name):
    sys.path.insert(0, TOOLS); import importlib; m = importlib.import_module(name); importlib.reload(m); sys.path.remove(TOOLS); return m


@check
def marks_reach_counts_each_html_mark_inside_its_paragraph(t):
    """Review of #2319 (1): html_counts matched outer <p>/<div>/<font> elements and, being non-overlapping, swallowed the
    <s>/<u>/blue-text marks inside them: (0, 0) for a plain "<p>... <s>ten</s> <u>twenty</u> ...</p>", so every HTML bill
    read 0 marks on disk and a lost mark was never flagged. Each mark element is counted on its own; a legend is not."""
    mr = _load_tool('marks_reach')
    assert mr.html_counts('<p>The fee is <s>ten</s> <u>twenty</u> dollars.</p>') == (1, 1), mr.html_counts('<p>The fee is <s>ten</s> <u>twenty</u> dollars.</p>')
    assert mr.html_counts(MARKS_CA) == (1, 1), mr.html_counts(MARKS_CA)
    assert mr.html_counts('<div><p><span style="text-decoration: line-through">old</span> words</p></div>') == (0, 1)
    assert mr.html_counts('<p><span style="text-decoration: line-through;">Indicates Matter Stricken</span></p>') == (0, 0), 'a legend is not a mark'
    assert mr.html_counts('<p>The fee is ten dollars.</p>') == (0, 0)


@check
def bill_readers_cut_never_keeps_less_than_a_plain_cut(t):
    """Review of #2319 (2): _cut_keeping_marks skipped a marked line longer than 90% of the limit and stopped filling at
    the first line that did not fit, so a 70,000-character copy with no line breaks and a mark near its end came out as
    36 characters. A long line is split; the result is never shorter than 90% of what a plain cut keeps, and the mark stays."""
    br = _load_tool('bill_readers')
    text = 'word ' * 13_800 + 'the fee is [-ten-] {+twenty+} dollars ' + 'tail ' * 400
    assert '\n' not in text and len(text) > 70_000 and text.index('{+twenty+}') > 60_000, len(text)
    out, n = br._cut_keeping_marks(text, 60_000)[:2]
    assert '[-ten-] {+twenty+}' in out and len(out) >= 0.9 * 60_000 and len(out) <= 60_000, (len(out), n, out[:80])
    lines = '\n'.join(f'line {i} ' + 'x' * 50 for i in range(1300)) + '\n' + 'y' * 58_000 + ' {+late+} ' + 'z' * 100
    out, n = br._cut_keeping_marks(lines, 60_000)[:2]
    assert '{+late+}' in out and len(out) >= 0.9 * 60_000, (len(out), n)


@check
def bill_readers_cut_keeps_a_multi_line_mark_whole(t):
    """Review of #2319 (3): the cut kept only the lines holding a mark's start and end (+-1), so the middle of a 6-line
    struck run was dropped and a "no change marks left out" note landed inside the struck run. Every line a mark run
    covers is kept."""
    br = _load_tool('bill_readers')
    run_ = '[-(b) a person may\n' + ''.join(f'struck line {i} of the old law\n' for i in range(5)) + 'end of the old subsection-]'
    text = '\n'.join(f'({i}) an unmarked line of the law, number {i}.' for i in range(1600)) + '\n' + run_ + '\nafter.\n'
    assert len(text) > 60_000 and run_.count('\n') == 6
    out, n = br._cut_keeping_marks(text, 60_000)[:2]
    assert run_ in out, out[-700:]
    a, b = out.index('[-(b) a person may'), out.index('end of the old subsection-]')
    assert 'left out' not in out[a:b], out[a:b]


OH_348_HEAD = ('As Introduced\n136th General Assembly\nRegular Session H. B. No. 348\n2025-2026\n'
               'To amend sections 109.69, 109.731, 311.41, 311.42, 1\n311.43, 1547.69, 2921.13, 2923.11, 2923.12, 2\n'
               '2923.16, 2953.35, and 5502.411 and to repeal 6\nsection 2923.111 of the Revised Code to repeal 7\n'
               'the changes made by S.B. 215 of the 134th 8\nGeneral Assembly to the laws regarding a 9\n'
               "concealed handgun licensee's duty to carry the 10\nlicense and notify law enforcement if the 11\n"
               'licensee is carrying a concealed handgun and to 12\nrename concealed handgun licenses as basic 13\ncompetency licenses. 14\n'
               'BE IT ENACTED BY THE GENERAL ASSEMBLY OF THE STATE OF OHIO:\n'
               'Section 1. That sections 109.69, 109.731, 311.41, 311.42, 15\n2953.35, and '
               '5502.411 of the Revised Code be amended to read as follows: 19\n')
OH_348_TAIL = ('Section 2. That existing sections 109.69, 109.731, 311.41, 3938\n2953.35, and 5502.411 of the Revised Code are hereby repealed. 3942\n'
               'Section 3. That section 2923.111 of the Revised Code is 3943\nhereby repealed. 3944\n'
               'Section 4. The General Assembly, applying the principle stated in division (B) of 3945\n')


@check
def bill_readers_cut_keeps_repealers_and_the_prompt_shows_the_official_title(t):
    """D47 (2026-12-20): OH-HB-348-2025's only rung act is "Section 3. That section 2923.111 of the Revised Code is hereby
    repealed." (Ohio's permitless carry). Its copy is 251,181 characters, marked throughout; the cut kept marked lines
    and dropped the tail with Section 3, and dropped the head, so the prompt showed only LegiScan's short title. Both
    reads missed the rung act. The head and tail lines here are the bill's own, verbatim (line numbers kept). Now every
    repeal clause survives the cut (a budget of its own, PROTECT_MAX), and the prompt shows the official long title from
    the head of the copy. Tamper: the repeal clause taken out of the copy, so the prompt cannot hold it (the check reads
    the clause, not a count)."""
    body = ''.join(f'(A)({i}) A licensee shall hold a [-concealed handgun-] {{+basic competency+}} license number {i}. {i + 20}\n'
                   for i in range(1100))
    copy = OH_348_HEAD + body + OH_348_TAIL
    assert len(copy) > 1.2 * 60_000 and copy.count('{+') > 1000, len(copy)
    rep = 'Section 3. That section 2923.111 of the Revised Code is 3943\nhereby repealed. 3944'
    title = 'and to repeal 6\nsection 2923.111 of the Revised Code to repeal 7\nthe changes made by S.B. 215'
    tam = copy.replace(rep + '\n', '')
    assert rep in copy and rep not in tam, 'the tamper did not apply'
    for tag, body_ in (('good', copy), ('tampered', tam)):
        P, S, T = marks_fixture(f'{t}/{tag}', {'XX-HB-2-2025.00_in.txt': body_}, {'XX-HB-2-2025': 'XX-HB-2-2025.00_in.txt'})
        D = f'{t}/{tag}/readers'
        run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--saved-root', f'{t}/{tag}')
        p = open(f'{D}/XX-HB-2-2025/reader-1.md').read(); w = whole_bill(D, 'XX-HB-2-2025')
        fold = lambda s: re.sub(r'\s+', ' ', s)
        if tag == 'tampered':
            assert fold(rep) not in fold(p), 'tamper: a clause the copy lacks cannot be in the prompt'; continue
        assert fold(rep) in fold(w), ('the repeal clause (Section 3) is missing from the whole-bill text', w[-500:])
        assert fold(OH_348_TAIL.split('Section 3.')[0]) in fold(w), 'the "existing sections ... repealed" clause is missing'
        assert '{+basic competency+}' in w and 'repeal clause' in w.split('```', 1)[0] + p.split('### The whole bill', 1)[1][:2000], \
            ('the note does not say the repeal clauses were kept', p.split('### The whole bill', 1)[1][:900])
        line = next((l for l in p.splitlines() if l.startswith('- Official title')), None)
        assert line and 'to repeal section 2923.111 of the Revised Code to repeal the changes made by S.B. 215' in line, \
            ('the official long title is not in the bill section, its line numbers taken out', line)
        assert ' 6 ' not in line and 'BE IT ENACTED' not in line and line.rstrip().endswith('competency licenses.'), line


ACT_LINE = "- Earliest act on file (a sponsorship, a vote, a signature or a veto): "


def _act_fixture(t, ds_texts=('2025-02-10', '2026-05-06'), motion='prime sponsor, sponsor list (prime / co-sponsor)'):
    """readers_fixture shaped like TN-SB-890-2021: XX-HB-1-2025's prime sponsor (findings: sponsor, dated only to the
    year, as every store sponsor list is) and one recorded vote a year later (2026-03-22, in the instrument and in
    findings); the LegiScan dataset file under <t>/ds dates its first text (the filing) `ds_texts[0]`. Returns
    (P, S, T, ds)."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t)
    (pa, _), (pb, _) = RD_PEOPLE
    f = f'{S}/findings/{pa}.json'; d = json.load(open(f))
    for x in d['findings']:
        if x['instrument_id'] == 'XX-HB-1-2025': x.update(act='sponsor', date='2025', date_precision='year', motion=motion)
    json.dump(d, open(f, 'w'))
    f = f'{S}/findings/{pb}.json'; d = json.load(open(f))
    for x in d['findings']:
        if x['instrument_id'] == 'XX-HB-1-2025': x.update(date='2026-04-02', date_precision='day')   # a vote day the instrument lacks
    d['findings'].append({'id': f'{pb}-co', 'kind': 'record', 'instrument_id': 'XX-HB-1-2025', 'act': 'sponsor', 'topic_keys': ['tp'],
                          'gate_by_topic': {'tp': 'none'}, 'date': '2025', 'date_precision': 'year', 'motion': 'co sponsor, sponsor list (prime / co-sponsor)'})
    json.dump(d, open(f, 'w'))
    f = f'{S}/instruments/state-xx/XX-HB-1-2025.json'; d = json.load(open(f)); d['votes'][0]['date'] = '2026-03-22'; json.dump(d, open(f, 'w'))
    ds = f'{t}/ds'; os.makedirs(f'{ds}/XX-9/XX/2025-2026_Regular/bill')
    json.dump({'bill': {'bill_number': 'HB1', 'session': {'year_start': 2025, 'year_end': 2026, 'special': 0},
                        'texts': [{'date': x, 'type': 'Draft'} for x in ds_texts]}}, open(f'{ds}/XX-9/XX/2025-2026_Regular/bill/HB1.json', 'w'))
    return P, S, T, ds


@check
def bill_readers_prompt_and_judge_show_the_earliest_act_on_file(t):
    """D61 (2026-12-21): TN-SB-890-2021's only counted act is its prime sponsor's sponsorship, filed 2021-02-10, before
    Tennessee's permitless carry took effect (2021-07-01); its only saved copy is the 2022 chaptered act, and the prompt
    held no date, so the readers read it as a 2022 bill under the optional permit (ruling
    gun-policy.s5-optional-permit-act-date decides by the date of the act). Now the bill section holds the earliest act
    on file, under the official title, in both reader prompts and in the panel judge's prompt (built from reader-1):
    the prime sponsor's sponsorship, dated only to the year in the store, takes the bill's filing date from its dataset
    file, and the year-only co-sponsorship is not named (nothing comes before the filing); each vote source shows (a
    roll call only in the instrument, a vote only in findings). Data tampers (one each): the dataset's first text dated
    later (the line follows the data, not a constant); a filing three years from the sponsorship's year (outside the
    one-year bound, so the year-only sponsorship is named); the sponsor a co-sponsor (co-sponsors join later, so the
    filing never dates them: TN-HB-1018-2022). A bill with no dated act says so. Code tampers watched failing (PR
    #2329): the bound widened to 99 years; the filing rule for year-only notes removed; either vote source dropped."""
    import importlib
    def line_of(D, b, n=1):
        p = open(f'{D}/{b}/reader-{n}.md').read()
        return p, next((l for l in p.splitlines() if l.startswith('- Earliest act on file')), None)
    P, S, T, ds = _act_fixture(f'{t}/good')
    D = f'{t}/good/readers'
    run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--ds', ds)
    p1, l1 = line_of(D, 'XX-HB-1-2025')
    assert l1, ('the act date is absent from the reader prompt', p1.split('## The bill', 1)[-1][:600])
    want = ACT_LINE + "2025-02-10, a sponsorship (the prime sponsor's, dated by the bill's filing: its first dated text). Votes on file: on 2 days, from 2026-03-22 to 2026-04-02."
    assert l1 == want, l1
    lines = p1.splitlines(); assert lines[lines.index(l1) - 1].startswith('- Official title'), 'the act date is not under the official title'
    p2, l2 = line_of(D, 'XX-HB-1-2025', 2)
    assert l2 == want, ('reader 2', l2)
    sys.path.insert(0, TOOLS); panel = importlib.import_module('_panel'); importlib.reload(panel); sys.path.remove(TOOLS)
    j = panel.judge_prompt(p1, [('reader 1', 'rung 3', 'x'), ('reader 2', 'no rung', 'y')], '/o/judge-1.json')
    assert want in j.splitlines(), 'the judge prompt lacks the act date'
    _, none = line_of(D, 'XX-HB-2-2025')
    assert none == ACT_LINE + '(no dated act on file)', none
    for tag, kw, expect in (('later-filing', {'ds_texts': ('2025-09-01', '2026-05-06')},
                             ACT_LINE + "2025-09-01, a sponsorship (the prime sponsor's, dated by the bill's filing: its first dated text). Votes on file: on 2 days, from 2026-03-22 to 2026-04-02."),
                            ('filing-years-off', {'ds_texts': ('2022-01-10', '2026-05-06')},
                             ACT_LINE + '2026-03-22, a vote; a sponsorship on file is dated only to 2025. Votes on file: on 2 days, from 2026-03-22 to 2026-04-02.'),
                            ('co-sponsor', {'motion': 'co sponsor, sponsor list (prime / co-sponsor)'},
                             ACT_LINE + '2026-03-22, a vote; a sponsorship on file is dated only to 2025. Votes on file: on 2 days, from 2026-03-22 to 2026-04-02.')):
        P, S, T, ds = _act_fixture(f'{t}/{tag}', **kw)
        assert (json.load(open(f'{ds}/XX-9/XX/2025-2026_Regular/bill/HB1.json'))['bill']['texts'][0]['date'] != '2025-02-10'
                or 'co sponsor' in open(f'{S}/findings/{RD_PEOPLE[0][0]}.json').read()), ('the tamper did not apply', tag)
        D = f'{t}/{tag}/readers'
        run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--ds', ds)
        got = line_of(D, 'XX-HB-1-2025')[1]
        assert got == expect, (tag, got)


@check
def bill_readers_repeal_clauses_are_read_in_every_shape_and_never_collapsed(t):
    """D47 (2026-12-20): the shapes of repeal clause found in the gun-policy store (prompt-cut-reach-2026-12-20), each read
    whole: Ohio's "Section 3. That section ... is <line no.> hereby repealed."; Indiana's capitals; Kentucky's list after
    a colon; Washington's "Sec. 39. 2019 c 244 s 1 is repealed."; California's repeal-and-add pair, so it never shows as a
    bare repeal. A law's own end date ("remain in effect ... as of that date is repealed") is not one. And
    collapse_repeats never folds a section holding one into "[This section repeats ...]": Ohio's "Section 2. That
    existing sections ... are hereby repealed." read as a repeat of Section 1 (OH-HB-418-2023)."""
    br = _load_tool('bill_readers')
    want = {
        'oh': ('x. 3942\nSection 3. That section 2923.111 of the Revised Code is 3943\nhereby repealed. 3944\nSection 4. The',
               'Section 3. That section 2923.111 of the Revised Code is 3943\nhereby repealed.'),
        'in': ('law.\nSECTION 45. IC 35-46-9 IS REPEALED [EFFECTIVE JULY 1, 2026].\nSECTION 46.', 'SECTION 45. IC 35-46-9 IS REPEALED [EFFECTIVE JULY 1, 2026].'),
        'ky': ('law.\nSection 19. The following KRS section is repealed:\n237.110 Licenses to carry.\n\nSection 20. Whereas',
               'Section 19. The following KRS section is repealed:\n237.110 Licenses to carry.'),
        'wa': ('law.\n{+NEW SECTION.+} Sec. 39. 2019 c 244 s 1 is repealed.\n', '{+NEW SECTION.+} Sec. 39. 2019 c 244 s 1 is repealed.'),
        'ca': ('law.\n\nSEC. 27.\nSection 30400 of the Penal Code is repealed.\n\nSEC. 28.\nSection 30400 is added to the Penal Code, to read:\n30400.\n(a) A',
               'Section 30400 of the Penal Code is repealed.\n\nSEC. 28.\nSection 30400 is added to the Penal Code, to read:'),
    }
    for k, (text, clause) in want.items():
        got = [text[a:b] for a, b in br.repealer_spans(text)]
        assert got == [clause], (k, got)
    assert br.repealer_spans('(m) This section shall remain in effect only until January 1, 2026, and as of that date is repealed.\n') == [], 'an end date is not a clause'
    secs = ', '.join(f'2923.{i}' for i in range(100, 140))
    s1 = f'Section 1. That sections {secs}, and 2923.16 of the Revised Code be amended to read as follows:\n'
    s2 = f'Section 2. That existing sections {secs}, and 2923.16 of the Revised Code are hereby repealed.\n'
    text, n = br.collapse_repeats(s1 + s2)
    assert n == 0 and s2 in text, ('a repeal section was collapsed', text)
    tam = s2.replace('are hereby repealed', 'are hereby kept')
    assert br.collapse_repeats(s1 + tam)[1] == 1, 'control: without its repeal clause the same section is collapsed (the test can fail)'


UT_REPEALER = ('Section 145. Repealer.\nThis bill repeals:\nSection 76-8-314, Threatening elected officials -- "Elected official" defined.\n'
               'Section 76-8-315, Threatening elected officials -- Penalties for assault.\nSection 146. Effective date.\nThis bill takes effect on May 1, 2024.\n')


def _balanced(s):
    return s.count('{+') == s.count('+}') and s.count('[-') == s.count('-]')


@check
def bill_readers_a_kept_repeal_clause_never_leaves_a_mark_open(t):
    """Review of #2327 (1): the stretch kept for a repeal clause was widened to lines, then to the mark runs it touched,
    then to lines again, and that last widening could reach the closing +} of a run whose {+ stayed in the gap: 1,907
    {+ against 1,908 +} (review t4). Widening repeats until nothing changes; every kept stretch is balanced."""
    br = _load_tool('bill_readers')
    for pad in (0, 10, 30, 100):
        pre = '\n'.join(f'line {i} [-old-] {{+new+}} text.' + 'q' * pad for i in range(3000)) + '\n'
        text = pre + 'x {+a words\nb words+} y {+c words\nd words+} z. Section 9 is repealed.\n' + '\n'.join(f'plain {i}.' for i in range(10))
        out, n, d, info = br._cut_keeping_marks(text, 60_000)
        assert 'Section 9 is repealed.' in out and info[0] == 1, (pad, info)
        stretches = re.split(r'\n\[\.\.\. [\d,]+ characters[^\n]*\.\.\.\]\n', out)
        bad = [s[:80] for s in stretches if not _balanced(s)]
        assert not bad, (pad, 'a kept stretch opens or closes a mark it does not hold', bad[:2])


@check
def bill_readers_repeal_clause_reaches_a_one_line_copy_and_a_shown_clause_is_left_alone(t):
    """Review of #2327 (2): on a copy with no line breaks the clause was widened to the whole text, over PROTECT_MAX, and
    left out (shown 0, short 1); and a clause the marks-only cut already showed still rebuilt the cut, whose note then said
    it had no room. Edges are pieces (_pieces: a line over 1,000 characters is split); a shown clause leaves the cut as is."""
    br = _load_tool('bill_readers')
    body = ''.join(f'({i}) A licensee shall hold a [-concealed-] {{+basic+}} license {i}. ' for i in range(1500))
    clause = 'Section 3. That section 2923.111 of the Revised Code is hereby repealed.'
    text = body + clause + ' Section 4. The end.'
    assert '\n' not in text and len(text) > 100_000
    out, n, d, info = br._cut_keeping_marks(text, 60_000)
    assert clause in out and info[0] == 1 and info[2] == 0 and info[1] <= 3_000, ('one-line copy', info, out[-300:])
    first = clause + ' ' + body
    old, new = br._cut_marks_only(first, 60_000), br._cut_keeping_marks(first, 60_000)
    assert clause in old[0] and new[0] == old[0] and new[3] == (0, 0, 0), ('a shown clause rebuilt the cut', new[3])


@check
def official_title_reads_a_title_on_the_enacting_line_and_keeps_a_real_number(t):
    """Review of #2327 (3, 5): the title ended at the start of the line holding the enacting clause, so a title on that
    line came back empty; and a one- or two-line title lost a real trailing number ("Public Act 372 of 1927") to the
    line-number strip, whose "counting up" test passes on one number. It ends at the enacting clause; the strip needs at
    least 3 numbered lines."""
    br = _load_tool('bill_readers')
    got = br.official_title('AN ACT to repeal section 2923.111 of the Revised Code. BE IT ENACTED BY THE GENERAL ASSEMBLY OF THE STATE OF OHIO: Section 1.')
    assert got == 'AN ACT to repeal section 2923.111 of the Revised Code.', got
    got = br.official_title('H. B. No. 348\nTo amend section 5 and to repeal section 2923.111 of the Revised Code. BE IT ENACTED BY THE GENERAL ASSEMBLY:\nSection 1.')
    assert got == 'To amend section 5 and to repeal section 2923.111 of the Revised Code.', got
    got = br.official_title('HOUSE BILL 9\nAN ACT concerning firearms\nFOR the purpose of repealing a permit.\n\nSECTION 1. BE IT ENACTED BY THE GENERAL ASSEMBLY OF MARYLAND,\n')
    assert got == 'AN ACT concerning firearms FOR the purpose of repealing a permit.', ('a section head before the enacting words is not title', got)
    assert br.official_title('AN ACT to amend Public Act 372 of 1927\nTHE PEOPLE OF THE STATE OF MICHIGAN ENACT:\n') == 'AN ACT to amend Public Act 372 of 1927'
    assert br.official_title('AN ACT relating to firearms; amending section 12\nBe it enacted by the Legislature:\n') == 'AN ACT relating to firearms; amending section 12'


@check
def repeal_clauses_read_utahs_repealer_list_and_the_gate_sees_it_on_its_own(t):
    """Review of #2327 (4): Utah repeals by a list, "Section 145. Repealer. / This bill repeals: / Section 76-8-314, ...",
    which REPEAL_WORDS did not read (7 gun-policy Utah bills print it); and cut_reach.py's detectors were copies of the
    code's, so it could not see a shape the code misses. The code reads the list to the next bill section; the gate,
    built its own way, fails on a prompt that lacks it."""
    body = ''.join(f'(A)({i}) A licensee shall hold a [-concealed handgun-] {{+basic competency+}} license number {i}.\n' for i in range(1100))
    P, S, T = marks_fixture(f'{t}/ut', {'XX-HB-2-2025.enrolled.txt': 'AN ACT relating to arms.\nBe it enacted:\n' + body + UT_REPEALER},
                            {'XX-HB-2-2025': 'XX-HB-2-2025.enrolled.txt'})
    p = run('cut_reach.py', 'XX-HB-2-2025', '--store', S, '--saved-root', f'{t}/ut', '--defects', f'{t}/none.tsv', ok=False)
    assert p.returncode == 0 and '| ok' in p.stdout, ('the gate finds the Utah list lacking', p.stdout[-700:])
    mr = _load_tool('cut_reach'); text = 'of the case.\n' + UT_REPEALER
    assert any('Section 76-8-314' in c for c in mr.clauses(text)), 'the gate reads the list items on its own'
    br = _load_tool('bill_readers')
    got = [text[a:b] for a, b in br.repealer_spans(text)]
    assert len(got) == 1 and got[0].startswith('Section 145. Repealer.') and 'Section 76-8-315, Threatening' in got[0] \
        and 'Section 146' not in got[0], got


KS_REPEALER = 'law.\nSec. 5. That K.S.A. 2023 Supp. 21-6301, 21-6302, 21-6303 and K.S.A.\n21-6304 are hereby repealed.\nSec. 6. This act takes effect.\n'


@check
def repeal_clause_start_is_never_an_abbreviation_at_a_line_end(t):
    """Second review of #2327 (1): a line ending in an abbreviation ("K.S.A.", "U.S.C.") read as a sentence end, so
    Kansas's "Sec. 5. That K.S.A. 2023 Supp. 21-6301, 21-6302, 21-6303 and K.S.A. / 21-6304 are hereby repealed." came
    out as "21-6304 are hereby repealed." (three sections lost). And cut_reach.py, which read only the keyword line, could
    not see it: it now needs the clause from the start of its sentence, by its own rule."""
    body = ''.join(f'(A)({i}) A licensee shall hold a [-concealed handgun-] {{+basic competency+}} license number {i}.\n' for i in range(1100))
    P, S, T = marks_fixture(f'{t}/ks', {'XX-HB-2-2025.enrolled.txt': 'AN ACT relating to arms.\nBe it enacted:\n' + body + KS_REPEALER},
                            {'XX-HB-2-2025': 'XX-HB-2-2025.enrolled.txt'})
    p = run('cut_reach.py', 'XX-HB-2-2025', '--store', S, '--saved-root', f'{t}/ks', '--defects', f'{t}/none.tsv', ok=False)
    assert p.returncode == 0 and '| ok' in p.stdout, ('the gate finds the clause start lacking', p.stdout[-600:])
    mr = _load_tool('cut_reach')
    assert any(c.startswith('Sec. 5. That K.S.A. 2023 Supp. 21-6301') for c in mr.clauses(KS_REPEALER)), mr.clauses(KS_REPEALER)
    br = _load_tool('bill_readers')
    got = [KS_REPEALER[a:b] for a, b in br.repealer_spans(KS_REPEALER)]
    assert got == ['Sec. 5. That K.S.A. 2023 Supp. 21-6301, 21-6302, 21-6303 and K.S.A.\n21-6304 are hereby repealed.'], got
    us = 'x.\nSEC. 3. REPEAL.\nSection 3 of the Firearm Owners Protection Act, Pub. L. No. 99-308, 18 U.S.C.\nis repealed.\n'
    got = [us[a:b] for a, b in br.repealer_spans(us)]
    assert len(got) == 1 and got[0].startswith('Section 3 of the Firearm Owners Protection Act'), got


@check
def repeal_list_stops_at_the_next_section_or_a_blank_line(t):
    """Second review of #2327 (2): with the blank-line stop gone and Washington's next section printed "NEW SECTION.
    Sec. 6." (or "{+NEW SECTION.+} Sec. 6."), a repeal list ran on to the 8,000 cap; so did a federal "(b) Repeals.--The
    following provisions are repealed:" list ending in a blank line. The list ends at the next bill section, marked
    "NEW SECTION." or not, or at a blank line not followed by a list item; and the gate flags a prompt whose repeal
    clauses add far more than the clauses it finds (an over-long list)."""
    br = _load_tool('bill_readers')
    items = ''.join(f'({i}) RCW 9.41.{i} (Repealed section {i}) and 2019 c 1 s {i};\n' for i in range(1, 4))
    for nxt in ('NEW SECTION. Sec. 6. ', '{+NEW SECTION.+} Sec. 6. '):
        text = 'x.\nNEW SECTION. Sec. 5. The following acts or parts of acts are each repealed:\n' + items + nxt + 'The rest. ' * 900
        got = [text[a:b] for a, b in br.repealer_spans(text)]
        assert len(got) == 1 and got[0].endswith('2019 c 1 s 3;') and 'Sec. 6' not in got[0], (nxt, len(got[0]) if got else 0)
    fed = ('x.\n(b) Repeals.--The following provisions are repealed:\n    (1) Section 922(o) of title 18.\n    (2) Section 925(d) of title 18.\n\n'
           '    (c) Effective Date.--' + 'The rest of the law. ' * 400)
    got = [fed[a:b] for a, b in br.repealer_spans(fed)]
    assert len(got) == 1 and got[0].endswith('Section 925(d) of title 18.'), (len(got[0]) if got else 0, got[0][-80:] if got else '')
    ut = ('x.\nSection 151. Repealer.\n9002 This bill repeals:\n- 265 -\n\nH.B. 128 Enrolled Copy\n9003 Section 53-5-701, Title.\n'
          '9004 Section 53-5-710, Cross-references.\n9005 Section 152. Effective date.\n' + 'The rest. ' * 900)
    got = [ut[a:b] for a, b in br.repealer_spans(ut)]
    assert len(got) == 1 and got[0].endswith('Section 53-5-710, Cross-references.'), ('a list after a page break (UT-HB-128-2025)', got)
    ky = ('14           may be carried.\n\n15           \uf0e2Section 19. The following KRS section is repealed:\n\n'
          '16   65.870 Local firearms control ordinances prohibited -- Exemption from immunity --\n\n17           Declaratory and injunctive relief.\n\n'
          '18           \uf0e2Section 20. Section 16 of this Act shall be effective on January 1, 2020.\n\n' + 'The rest.\n\n' * 900)
    got = [ky[a:b] for a, b in br.repealer_spans(ky)]
    assert len(got) == 1 and got[0].endswith('Declaratory and injunctive relief.'), ('a double-spaced Kentucky list (KY-HB-76-2019)', got)
    lst = ''.join(f'({i}) RCW 9.41.{i} (Repealed section {i}) and 2019 c 1 s {i};\n' for i in range(1, 4))
    mr = _load_tool('cut_reach')
    assert mr.over_long(9_000, ['a' * 300]) and not mr.over_long(1_200, ['a' * 300, lst]), 'the gate flags an over-long list'


@check
def official_title_stops_at_an_enacting_formula_with_a_comma(t):
    """Second review of #2327 (3, 4): New York's "The People of the State of New York, represented in Senate and
    Assembly, do enact as follows:" (and Wisconsin's) crossed no comma, so the title ended in that formula's first half;
    and Florida's numbered blank lines left a bare number at the end ("... an effective date. 5")."""
    br = _load_tool('bill_readers')
    ny = 'AN ACT to amend the penal law, in relation to firearms\n\nThe People of the State of New York, represented in Senate and Assembly, do enact as follows:\n\nSection 1.'
    assert br.official_title(ny) == 'AN ACT to amend the penal law, in relation to firearms', br.official_title(ny)
    wi = 'AN ACT to repeal 941.23 of the statutes; relating to: carrying a concealed weapon.\nThe people of the state of Wisconsin, represented in senate and assembly, do enact as follows:\nSECTION 1.'
    assert br.official_title(wi) == 'AN ACT to repeal 941.23 of the statutes; relating to: carrying a concealed weapon.', br.official_title(wi)
    fl = ('1 A bill to be entitled\n2 An act relating to firearms;\n3 amending s. 790.06, F.S.;\n4 providing an effective date.\n5\n'
          '6 Be It Enacted by the Legislature of the State of Florida:\n')
    assert br.official_title(fl) == 'A bill to be entitled An act relating to firearms; amending s. 790.06, F.S.; providing an effective date.', br.official_title(fl)


@check
def bill_table_refuses_deciding_words_from_another_saved_version(t):
    """Review of #2319 (5): marked_sibling may show another VERSION of the bill when the one on file has no marks; the
    reader is told, but bill_table.words_source then accepted a reader's deciding words from that version as "saved
    copy" proof. full_copy now reports a version swap (as its label), and words_source refuses swapped text; a sibling of
    the same version is still accepted."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t); os.makedirs(f'{t}/copies')
    open(f'{t}/copies/XX-HB-5-2025.introduced.htm', 'w').write('<p>The chief may issue a permit to any applicant.</p>')
    open(f'{t}/copies/XX-HB-5-2025.enrolled.htm', 'w').write('<p>The chief <s>may</s> <u>shall</u> issue a permit to any applicant.</p>')
    open(f'{t}/copies/XX-HB-6-2025.introduced.pdf', 'wb').write(b'%PDF-1.4 not readable')
    open(f'{t}/copies/XX-HB-6-2025.introduced.txt', 'w').write('# XX-HB-6-2025 | Introduced\nThe chief [-may-] {+shall+} issue a permit to any applicant.\n')
    for b, rel in (('XX-HB-5-2025', 'copies/XX-HB-5-2025.introduced.htm'), ('XX-HB-6-2025', 'copies/XX-HB-6-2025.introduced.txt')):
        f = f'{S}/instruments/state-xx/{b}.json'; d = json.load(open(f)); d['provenance'] = {'saved_copy': {'path': rel}}; json.dump(d, open(f, 'w'))
    br = _load_tool('bill_readers')
    inst = json.load(open(f'{S}/instruments/state-xx/XX-HB-5-2025.json'))
    text, note, label = br.full_copy(inst, 'XX-HB-5-2025', t)
    assert '{+shall+}' in text and label and 'XX-HB-5-2025.enrolled.htm' in label, (label, note)
    st = lambda b: run('bill_table.py', 'settle', T, b, '--answer', 'x', '--by', 'Chris Andrews', '--rung', '4',
                       '--deciding-words', 'The chief shall issue a permit', '--store', S, '--saved-root', t, ok=False)
    before = open(T).read(); p = st('XX-HB-5-2025')
    assert p.returncode == 2 and open(T).read() == before, ('words from another version are not proof', p.returncode, p.stdout)
    p = st('XX-HB-6-2025'); assert p.returncode == 0, ('the bill\'s own text copy is proof', p.stdout, p.stderr)


@check
def bill_readers_cut_says_when_marks_are_left_out_and_cuts_at_pieces(t):
    """Second review of #2319 (3, 4): when the marked pieces alone do not fit, later marked lines were dropped while the
    gap said "no change marks left out"; the final [:limit] could cut through a mark; and the fast path read only marks
    after the limit, so a mark crossing it ended the copy as an open "[-the sheriff m". The gap and the note now say when
    marks were left out, the cut never splits a mark or a gap line, and a mark crossing the limit is kept whole."""
    br = _load_tool('bill_readers')
    text = '\n'.join(f'({i}) the sheriff [-may-] {{+shall+}} keep record {i} ' + 'x' * 40 for i in range(1200))
    assert len(text) > 60_000
    out, n = br._cut_keeping_marks(text, 60_000)[:2]
    assert len(out) <= 60_000 and 'including change marks' in out and 'with no change marks left out' not in out, out[-400:]
    assert out.count('[-') == out.count('-]') and out.count('{+') == out.count('+}'), 'a mark was cut through'
    assert not re.search(r'\[\.\.\.[^\]]*$', out), 'a gap line was cut through'
    cross = 'a' * 59_990 + ' [-the sheriff may issue-] ' + 'b' * 100
    out, n = br._cut_keeping_marks(cross, 60_000)[:2]
    assert '[-the sheriff may issue-]' in out and len(out) <= 60_000, out[-120:]


@check
def bill_readers_congress_copy_must_be_of_the_bills_congress(t):
    """Second review of #2319 (5): a Congress file BILLS-<n><type><number>... was taken as the bill's own copy whatever
    its Congress, so a 117th-Congress H.J.Res. 44 passed for US-HJRES-44-2023 (118th). The Congress is derived from the
    bill's year and required in the name; another Congress is refused as before."""
    br = _load_tool('bill_readers')
    os.makedirs(t)
    for name in ('BILLS-118hjres44eh.txt', 'BILLS-117hjres44ih.txt'):
        open(f'{t}/{name}', 'w').write('[H.J. Res. 44]\nResolved, that Congress disapproves the rule.\n')
    ok = br.full_copy({'provenance': {'saved_copy': {'path': f'{t}/BILLS-118hjres44eh.txt'}}}, 'US-HJRES-44-2023')
    bad = br.full_copy({'provenance': {'saved_copy': {'path': f'{t}/BILLS-117hjres44ih.txt'}}}, 'US-HJRES-44-2023')
    assert ok[0] and 'disapproves' in ok[0], ok
    assert bad[0] is None and "another state's bill" in bad[1], bad


@check
def bill_readers_own_style_copies_pass_through_with_their_legend(t):
    """D27 (2026-12-18): a copy that marks changes in its own printed style (Maryland CAPITALS and [brackets], Colorado
    capitals and dashes) is no longer converted: rules left one-word additions ("RESPONDENT", "CONCEALED") unmarked and
    marked existing names (MK–IV) as added. The law text is passed through as printed; the document's legend is quoted
    at the top; the note says no marks were added by us. Tamper: the legend taken out, and nothing is quoted."""
    br = _load_tool('bill_readers')
    os.makedirs(t)
    co = ('as follows:\n(I) Carry a handgun; or\n(II) Check NICS records.\n(III) ANY PERSON WHO HAS A NEW PERMIT MAY\nCARRY.\n'
          'Encom MK–IV, MP–9, or MP–45 pistol; the RESPONDENT shall.\n________\nCapital letters or bold & italic numbers indicate new '
          'material added to existing law; dashes\nthrough words or numbers indicate deletions from existing law and such material is not part of\nthe act.\n')
    open(f'{t}/XX-HB-1-2025.signed.txt', 'w').write(co)
    tam = '\n'.join(l for l in co.split('\n') if not l.startswith(('Capital letters', 'through words', 'the act.')))
    assert 'Capital letters' in co and 'Capital letters' not in tam, 'the tamper did not apply'
    open(f'{t}/XX-HB-2-2025.signed.txt', 'w').write(tam)
    text, note, _ = br.full_copy({'provenance': {'saved_copy': {'path': f'{t}/XX-HB-1-2025.signed.txt'}}}, 'XX-HB-1-2025')
    assert text.startswith('Legend printed in this copy: "Capital letters or bold & italic numbers indicate new material added to existing law; '
                           'dashes through words or numbers indicate deletions from existing law and such material is not part of the act."'), text[:300]
    assert co.strip() in text and '{+' not in text and '[-' not in text, ('passed through unchanged, no marks of ours', text)
    assert note == 'It is plain text. This copy marks changes in its own style (quoted above); no {+ +}/[- -] marks were added by us.', note
    text, note, _ = br.full_copy({'provenance': {'saved_copy': {'path': f'{t}/XX-HB-2-2025.signed.txt'}}}, 'XX-HB-2-2025')
    assert 'Legend printed' not in text and 'own style' not in note and 'shows no change marks' in note, (note, text[:200])


@check
def bill_readers_cut_fill_never_opens_a_multi_piece_mark(t):
    """Third review of #2319 (1): after the whole units, the fill loop added any piece that fit, so a multi-line struck
    run whose unit had no room could come out as its first piece, an open "[-(b) a person may", then a gap line. A mark
    that spans several pieces is added whole in the fill, or not at all."""
    br = _load_tool('bill_readers')
    run_ = '[-(b) a person may\n' + ''.join(f'struck line {i} of the old law ' + 'w' * 30 + '\n' for i in range(5)) + 'end of the old subsection-]'
    head = '\n'.join(f'({i}) the sheriff [-may-] {{+shall+}} keep record {i} ' + 'x' * 40 for i in range(1200))
    bad = []
    for pad in range(0, 80, 4):   # vary what is left of the budget when the fill reaches the run
        text = 'p' * pad + '\n' + head + '\n' + run_ + '\nafter.\n'
        out = br._cut_keeping_marks(text, 60_000)[0]
        if out.count('[-') != out.count('-]') or ('[-(b) a person may' in out) != ('end of the old subsection-]' in out): bad.append(pad)
    assert not bad, ('a multi-piece mark was opened by the fill', bad)


@check
def marks_reach_own_style_keeps_a_real_loss(t):
    """Third review of #2319 (2): when a bill had a printed-legend file on disk, the gate replaced its verdict with
    own-style / loss-legend, throwing away a loss-add or loss-strike already found; and a prompt carrying our own marks
    from another copy was rated loss-legend. own-style is added beside a real loss, and a prompt that shows our marks
    but no legend is not a legend loss."""
    mr = _load_tool('marks_reach')
    legend_prompt = 'Legend printed in this copy: "CAPITALS INDICATE MATTER ADDED TO EXISTING LAW."\n\nTHE CHIEF SHALL.'
    v, r = mr.legend_verdict(['loss-add'], ['added words marked in x.pdf are not in the prompt'], 'legend: capitals', legend_prompt, 0, 2)
    assert v == ['loss-add', 'own-style'], v
    v, r = mr.legend_verdict(['ok'], [], 'legend: capitals', legend_prompt, 0, 0)
    assert v == ['own-style'], v
    v, r = mr.legend_verdict(['ok'], [], 'legend: capitals', 'The chief [-may-] {+shall+} issue.', 3, 3)
    assert v == ['ok'], ('our own marks from another copy are not a legend loss', v)
    v, r = mr.legend_verdict(['none'], [], 'legend: capitals', 'The chief shall issue.', 0, 0)
    assert v == ['loss-legend'], v


@check
def marks_reach_own_style_capitals_are_not_a_lost_mark(t):
    """Fourth pass on #2319 (2026-12-18): the gate counted a document's printed capitals and [brackets] (MD/CO, D27) as
    marks on disk, so on the 12 MD/CO legend bills whose prompt shows them unconverted it reported loss-add/loss-strike
    beside own-style and exited 1. Printed-style marks are counted apart from drawn/HTML marks: only a drawn or HTML
    mark missing from the prompt is a loss. Tamper: a sibling copy with a drawn mark the prompt lacks is still a loss."""
    files = {'XX-HB-1-2025.first_reader.txt': MARKS_MD}
    for tag, extra, want, code in (('legend', {}, 'own-style', 0),
                                   ('drawn', {'XX-HB-1-2025.third_reader.htm': '<p>A person <u>shall not</u> carry.</p>'}, 'loss-add,own-style', 1)):
        fs = {**files, **extra}
        assert (len(fs) == 2) == (tag == 'drawn'), 'the tamper did not apply'
        P, S, T = marks_fixture(f'{t}/{tag}', fs, {'XX-HB-1-2025': 'XX-HB-1-2025.first_reader.txt'})
        open(f'{t}/{tag}/defects.tsv', 'w').write('bill\tverdict\treason\nXX-HB-1-2025\town-style\tD27 pass-through\n')
        p = run('marks_reach.py', 'XX-HB-1-2025', '--store', S, '--saved-root', f'{t}/{tag}', '--texts', f'{t}/{tag}/copies',
                '--defects', f'{t}/{tag}/defects.tsv', ok=False)
        row = [l for l in p.stdout.splitlines() if l.startswith('XX-HB-1-2025\t')]
        assert len(row) == 1 and row[0].split('\t')[7] == want, (tag, p.stdout, p.stderr[-500:])
        assert p.returncode == code, (tag, p.returncode, p.stdout)


@check
def marks_reach_printed_marks_count_when_the_prompt_is_another_copy(t):
    """Fourth review of #2319: with printed capitals/brackets counted apart, a prompt built from ANOTHER, drawn-mark copy
    (no legend shown) no longer checked the printed marks: MD first_reader with [may] struck, a third_reader saved copy
    with only <u>shall not</u>, and the struck "may" lost from the prompt read ok. When the prompt does not show the
    legend, the printed marks count toward the loss tests. Tamper: the struck run taken out of the printed copy -> ok."""
    sib = {'XX-HB-1-2025.third_reader.htm': '<p>A person <u>shall not</u> carry.</p>'}
    tam = MARKS_MD.replace('[may] ', '')
    assert tam != MARKS_MD and '[may]' not in tam, 'the tamper did not apply'
    for tag, md, want, code in (('lost', MARKS_MD, 'loss-strike', 1), ('tamper', tam, 'ok', 0)):
        P, S, T = marks_fixture(f'{t}/{tag}', {'XX-HB-1-2025.first_reader.txt': md, **sib}, {'XX-HB-1-2025': 'XX-HB-1-2025.third_reader.htm'})
        open(f'{t}/{tag}/defects.tsv', 'w').write('bill\tverdict\treason\n')
        p = run('marks_reach.py', 'XX-HB-1-2025', '--store', S, '--saved-root', f'{t}/{tag}', '--texts', f'{t}/{tag}/copies',
                '--defects', f'{t}/{tag}/defects.tsv', ok=False)
        row = [l for l in p.stdout.splitlines() if l.startswith('XX-HB-1-2025\t')]
        assert len(row) == 1 and row[0].split('\t')[7] == want, (tag, p.stdout, p.stderr[-500:])
        assert p.returncode == code, (tag, p.returncode, p.stdout)


@check
def change_runs_drop_only_legend_words_and_keep_each_repeat(t):
    """Review of #2321 (1, 3): the legend-line filter judged the whole span from the start of a run's first line to the
    end of its last, so a real add holding "indicates new", or an add crossing a Florida CODING footer, was dropped; and
    change_marks built a set, so a mark struck twice equalled one struck once. A run is a legend only when its own words
    are a legend word on a legend line; repeats are kept."""
    br = _load_tool('bill_readers')
    real = ['(b) If the check {+indicates new information about the buyer+}, the dealer shall wait.',
            '{+(3) When the record\nindicates matter of concern, the sheriff shall deny.+}',
            'Section 1. {+A person may not sell a firearm\nCODING: Words stricken are deletions; words underlined are additions.\nwithout a background check.+}',
            'CODING: Words stricken are deletions; words underlined are additions. 1 {+Section 1. Firearm+}']
    lost = [r for r in real if len(br.change_runs(r)) != 1]
    assert not lost, ('a real change run was dropped as a legend', lost)
    legends = ['[-Strike out-] indicates matter stricken from the bill by amendment or deleted from the law by',
               '{+Underscores+} indicate new language. [-Overstrikes-] indicate deleted language.',
               'CODING: Words [-stricken-] are deletions; words {+underlined+} are additions.',
               '[-Indicates Matter Stricken-]\n{+Indicates New Matter+}']
    kept = [l for l in legends if br.change_runs(l)]
    assert not kept, ('a printed legend counted as a change', kept)
    assert br.change_marks('The fee [-or-] and [-or-] rate.') != br.change_marks('The fee [-or-] and the rate.'), 'a repeated mark collapsed'


@check
def checker_twin_checks_read_the_saved_root(t):
    """Review of #2321 (2): checker takes --saved-root and forwards it to other tools, but its twin checks (audit_twins,
    in_force_twins, same_text_twins) were called without it, so with a non-default root the marks were read from another
    folder or not at all and the pair silently stayed twins. Every call in checker.py passes the saved root."""
    import ast
    tree = ast.parse(open(os.path.join(TOOLS, 'checker.py')).read())
    bad = [f'{n.func.id}@{n.lineno}' for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)
           and n.func.id in ('audit_twins', 'in_force_twins', 'same_text_twins')
           and not any(k.arg == 'saved_root' for k in n.keywords)
           and len(n.args) < {'audit_twins': 3, 'same_text_twins': 3, 'in_force_twins': 4}[n.func.id]]
    assert not bad, ('twin check called without the saved root', bad)


@check
def prior_covers_needs_the_whole_subsection_chain(t):
    """Review of #2323 (1): prior_covers compared only the need's first subsection letter with a prefix test, so a file
    quoting (g)(1) "covered" a need for (g)(2) or the whole (g), and a "(b) lead-in" covered (b)(5): the need read
    "shown above as prior law" and never reached the not-looked-up stop. A header covers a need only when one of its
    listed chains is the need's chain or a broader part of it; a lead-in covers no deeper part."""
    br = _load_tool('bill_readers')
    n = lambda key, unit: {'citation_key': key, 'unit': unit}
    cases = [('39-17-1307(g)(1)', n('tn:39-17-1307', 'subdivision (g)(2)'), False),
             ('39-17-1307(g)(1)', n('tn:39-17-1307', 'subsection (g)'), False),
             ('39-17-1307(g)(1)', n('tn:39-17-1307', 'subdivision (g)(1)'), True),
             ('39-17-1307(g)', n('tn:39-17-1307', 'subdivision (g)(1)'), True),
             ('39-17-1366(b)(5), (d) and (j)', n('tn:39-17-1366', 'subdivision (b)(3)'), False),
             ('39-17-1366(b)(5), (d) and (j)', n('tn:39-17-1366', 'subsection (j)'), True),
             ('39-17-1366(b)(5), (d) and (j)', n('tn:39-17-1366', 'subdivision (d)(2)'), True),
             ('39-17-1307(g)(1) and 39-17-1351(b) lead-in, (b)(1) and (b)(2)', n('tn:39-17-1351', 'subdivision (b)(5)'), False),
             ('39-17-1307(g)(1) and 39-17-1351(b) lead-in, (b)(1) and (b)(2)', n('tn:39-17-1351', 'subdivision (b)(2)'), True),
             ('39-17-1366', n('tn:39-17-1366', 'subdivision (b)(3)'), True)]
    bad = [(h, u['unit'], want) for h, u, want in cases if br.prior_covers(h, u) != want]
    assert not bad, ('prior_covers got these wrong (header, need, want)', bad)


@check
def drop_our_prose_keeps_the_law_around_a_summary_apart(t):
    """Review of #2323 (2): dropping a summary paragraph in the middle of a file removed the blank line before AND after
    it, gluing the law paragraphs around it ("law text.(b) Next"). The law stays as printed, paragraphs apart."""
    br = _load_tool('bill_readers')
    got = br.drop_our_prose('Sec. 1 law text.\n\nWhat the bill changes: it adds (b).\n\n(b) Next law paragraph.')
    assert got == 'Sec. 1 law text.\n\n(b) Next law paragraph.', repr(got)
    got = br.drop_our_prose('Sec. 1 law text.\n\nWhat the bill changes: it adds (b).')
    assert got == 'Sec. 1 law text.', repr(got)


@check
def a_need_is_not_resolved_by_prior_law_the_budget_cut(t):
    """Review of #2323 (3): when PRIOR_MAX cut a prior-law item, a need that item covered still read "shown above as
    prior law" and counted as resolved, though its text was gone. Only an item shown whole covers a need; a cut one leaves
    the need unresolved (the run stops on it). Control: with room for the item, the need is resolved by it."""
    br = _load_tool('bill_readers'); import cited_law, _cited_proof as pf
    os.makedirs(t)
    f = f'{t}/XX-HB-1-2025.prior-law.1-2-3.txt'
    open(f, 'w').write('# XX-HB-1-2025 | prior law | 1-2-3 | as of 2025-01-01\n\n1-2-3. ' + 'The old law. ' * 400 + '\n')
    need = {'citation_key': 'xx:1-2-3', 'unit': 'section', 'citation': '1-2-3', 'scope': 'state-xx', 'kind': 'amend'}
    saved = (br.prior_law_files, cited_law.find_needs, cited_law.marked_copy, cited_law.bill_date, pf.load_law, pf.recent_dead_end, br.PRIOR_MAX)
    try:
        br.prior_law_files = lambda inst_path, bill: [f]
        cited_law.find_needs = lambda *a, **k: ([need], None)
        cited_law.marked_copy = lambda *a, **k: None
        cited_law.bill_date = lambda *a, **k: '2025-01-02'
        pf.load_law = lambda *a, **k: None
        pf.recent_dead_end = lambda *a, **k: False
        out = {}
        for tag, room in (('cut', 1_000), ('room', 80_000)):
            br.PRIOR_MAX = room
            block, unresolved = br.cited_block('XX-HB-1-2025', {}, t, None, None, 'xx', None, inst_path=f'{t}/XX-HB-1-2025.json')
            out[tag] = (unresolved, 'shown above as prior law' in block)
    finally:
        br.prior_law_files, cited_law.find_needs, cited_law.marked_copy, cited_law.bill_date, pf.load_law, pf.recent_dead_end, br.PRIOR_MAX = saved
    assert out['room'] == ([], True), ('control: the whole item covers the need', out)
    assert out['cut'] == (['xx:1-2-3'], False), ('a need resolved by prior law the budget cut', out)


@check
def bill_readers_own_style_copy_is_not_swapped_for_a_marked_sibling(t):
    """Third review of #2319 (3): an own-style copy (D27) shows no {+ +}/[- -] marks, so full_copy swapped it for any
    marked sibling, and the legend and capitals the note promised were gone. An own-style copy is kept as it is."""
    br = _load_tool('bill_readers')
    os.makedirs(t)
    md = ('as follows:\nTHE CHIEF SHALL ISSUE A PERMIT.\nCAPITALS INDICATE MATTER ADDED TO EXISTING LAW.\n'
          '[Brackets] indicate matter deleted from existing law.\n')
    open(f'{t}/XX-HB-9-2025.first_reader.txt', 'w').write(md)
    open(f'{t}/XX-HB-9-2025.third_reader.htm', 'w').write('<p>The chief <u>shall</u> issue a permit.</p>')
    text, note, label = br.full_copy({'provenance': {'saved_copy': {'path': f'{t}/XX-HB-9-2025.first_reader.txt'}}}, 'XX-HB-9-2025')
    assert text.startswith('Legend printed in this copy:') and 'THE CHIEF SHALL ISSUE' in text and not label, (label, note, text[:200])
    os.remove(f'{t}/XX-HB-9-2025.first_reader.txt')   # control: a plain copy with no legend still gives way to the marked sibling
    open(f'{t}/XX-HB-9-2025.first_reader.txt', 'w').write('as follows:\nThe chief may issue a permit.\n')
    text, note, label = br.full_copy({'provenance': {'saved_copy': {'path': f'{t}/XX-HB-9-2025.first_reader.txt'}}}, 'XX-HB-9-2025')
    assert '{+shall+}' in text, (note, text[:200])


@check
def bill_readers_read_south_carolinas_scinsert_and_scstrike_classes(t):
    """2026-12-18: South Carolina's saved pages mark changes with the classes `scinsert` (added) and `scstrike` (struck).
    They were read only through the page's stylesheet, and only when it also defined a striking class: a page whose
    stylesheet defines `scinsert` alone (SC-S-115-2025, SC-H-4472-2023, SC-S-138-2025) showed none of its added words.
    Like California's blue_text, the two classes are read by name, in full_copy (html_marked) and in the reach gate.
    Tamper: the class taken off, no mark."""
    br, mr = _load_tool('bill_readers'), _load_tool('marks_reach')
    page = ('<html><head><style><!-- span.scinsert {text-decoration:underline;} --></style></head><body>'
            '<p>A person <span class="scinsert">who is a school guardian</span> may carry.</p>'
            '<p>Not more than <span class=scstrike>five</span> years.</p></body></html>')
    tam = page.replace(' class="scinsert"', '').replace(' class=scstrike', '')
    assert 'scinsert">' not in tam and 'scstrike' not in tam.split('</style>')[1], 'the tamper did not apply'
    got = br.html_marked(page)
    assert '{+who is a school guardian+}' in got and '[-five-]' in got, got
    assert mr.html_counts(page) == (1, 1), mr.html_counts(page)
    got = br.html_marked(tam)
    assert '{+' not in got and '[-' not in got and mr.html_counts(tam) == (0, 0), got


@check
def shadow_reading_seals_before_chris_and_scores_only_later_answers(t):
    """Shadow reading (2026-12-16): the readers answer a fresh stop-1 bill first; their files are sealed in a chained
    ledger before Chris answers; only an answer settled after the seal is scored. Tampers: an exposed bill is not read;
    a bill Chris answered before the seal is not sealed; an answer dated at or before its seal is NOT COUNTED; a
    sealed file changed, or a ledger line changed, stops the score (exit 2); the verdict is read once, at the
    checkpoint, and then stands."""
    fl = ('XX-HB-1-2025', 'XX-HB-2-2025', 'XX-HB-3-2025', 'XX-HB-4-2025')
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t, flagged=fl)
    tab = json.load(open(T)); tab['bills']['XX-HB-4-2025'].update(settled_by='Chris Andrews', settled_at='2026-01-01T00:00:00Z', answered='rung 3'); json.dump(tab, open(T, 'w'))
    sheet = f'{t}/old-sheet.md'; open(sheet, 'w').write('Q4. HB 3 (2025): rung 3 (Recommended). Answer: yes.\n')
    X = f'{t}/shadow'
    p = run('shadow.py', 'prompts', '--profile', P, '--table', T, '--root', X, '--run', 'r1', '--store', S, '--exposed', sheet)
    assert f'EXPOSED XX-HB-3-2025: {sheet}' in p.stdout and 'ANSWERED XX-HB-4-2025' in p.stdout, p.stdout
    assert sorted(os.listdir(f'{X}/runs/r1')) == ['XX-HB-1-2025', 'XX-HB-2-2025', 'jobs.tsv', 'table.json'], os.listdir(f'{X}/runs/r1')
    ex = json.load(open(f'{X}/exam.json')); assert ex['checkpoint_examined'] == 50 and ex['topic_key'] == 'tp', ex
    D = f'{X}/runs/r1'
    for b, a in (('XX-HB-1-2025', 'rung 4'), ('XX-HB-2-2025', 'no-rung')):
        reader_answer(D, b, 1, a, quote='q'); reader_answer(D, b, 2, a, quote='q')
    # Chris answers HB 2 before the seal (tamper): it must not be sealed
    tab = json.load(open(T)); tab['bills']['XX-HB-2-2025'].update(settled_by='Chris Andrews', settled_at='2026-01-02T00:00:00Z', answered='no rung', rung=None, flag=''); json.dump(tab, open(T, 'w'))
    p = run('shadow.py', 'seal', '--root', X, '--run', 'r1', '--table', T, '--rungs', '5', ok=False)
    assert p.returncode == 1 and 'SEALED XX-HB-1-2025' in p.stdout and 'NOT SEALED XX-HB-2-2025: Chris has already answered it' in p.stdout, p.stdout
    assert 'rung 4' not in p.stdout and 'no-rung' not in p.stdout, ('seal must never show an answer', p.stdout)
    assert not os.access(f'{X}/sealed/XX-HB-1-2025/reader-1.json', os.W_OK), 'a sealed file is read-only'
    assert run('shadow.py', 'verify', '--root', X).returncode == 0
    # not answered yet: pending, no verdict
    p = run('shadow.py', 'score', '--root', X, '--tables', T, '--rungs', '5', ok=False)
    assert p.returncode == 1 and 'pending XX-HB-1-2025: not answered yet' in p.stdout and 'no verdict yet: 0 of 50' in p.stdout, p.stdout
    # answered, but dated at the seal: NOT COUNTED
    seal_at = [json.loads(l) for l in open(f'{X}/ledger.jsonl')][-1]['at']
    tab = json.load(open(T)); tab['bills']['XX-HB-1-2025'].update(settled_by='Chris Andrews', settled_at=seal_at, answered='Rung 4 (Recommended)', rung=4, flag=''); json.dump(tab, open(T, 'w'))
    p = run('shadow.py', 'score', '--root', X, '--tables', T, '--rungs', '5', ok=False)
    assert f'NOT COUNTED XX-HB-1-2025: answered {seal_at}, not after its seal' in p.stdout, p.stdout
    # answered after the seal: a truth row, scored by calibrate; a checkpoint of 1 records the verdict once
    tab['bills']['XX-HB-1-2025']['settled_at'] = '2099-01-01T00:00:00Z'; json.dump(tab, open(T, 'w'))
    ex['checkpoint_examined'] = 1; json.dump(ex, open(f'{X}/exam.json', 'w'))
    p = run('shadow.py', 'score', '--root', X, '--tables', T, '--rungs', '5', ok=False)
    assert open(f'{X}/truth.tsv').read() == 'bill\tchris_answer_value\tchris_words\nXX-HB-1-2025\trung 4\tRung 4 (Recommended)\n'
    assert 'reader-Chris agreement: 1/1 = 100.0%' in p.stdout and '=== VERDICT (recorded' in p.stdout and 'NOT PASSED' in p.stdout, p.stdout
    assert p.returncode == 1, 'one bill is under the 30-settled bar'
    n = len(open(f'{X}/ledger.jsonl').read().splitlines())
    run('shadow.py', 'score', '--root', X, '--tables', T, '--rungs', '5', ok=False)
    assert len(open(f'{X}/ledger.jsonl').read().splitlines()) == n, 'the verdict is recorded once'
    # tamper: a sealed file changed
    f = f'{X}/sealed/XX-HB-1-2025/reader-2.json'; os.chmod(f, 0o644); reader_answer(f'{X}/sealed', 'XX-HB-1-2025', 2, 'rung 3')
    p = run('shadow.py', 'score', '--root', X, '--tables', T, '--rungs', '5', ok=False)
    assert p.returncode == 2 and 'reader-2.json changed since its seal' in p.stderr, p.stderr
    reader_answer(f'{X}/sealed', 'XX-HB-1-2025', 2, 'rung 4', quote='q')
    assert run('shadow.py', 'verify', '--root', X).returncode == 0, 'restored byte for byte'
    # tamper: a ledger line changed
    lines = open(f'{X}/ledger.jsonl').read().splitlines(); lines[0] = lines[0].replace('"r1"', '"r9"'); open(f'{X}/ledger.jsonl', 'w').write('\n'.join(lines) + '\n')
    assert '"r9"' in open(f'{X}/ledger.jsonl').read(), 'tamper applied'
    p = run('shadow.py', 'verify', '--root', X, ok=False)
    assert p.returncode == 2 and 'prev does not match' in p.stderr, p.stderr


@check
def bill_readers_html_marked_keeps_nesting_class_marks_and_the_whole_text(t):
    """Final review 2026-12-15: html_marked was a set of regexes. A span inside a struck span ended the mark (Minnesota's
    line-number spans: MN-HF-1270-2023 showed "has expired" as live text); a class the stylesheet strikes through was
    not read (Arizona `O`, Michigan `mibillstrike`, South Carolina `sc_strike`/`sc_insert`). Its parser replacement must
    also keep what the regexes kept: the text after an unclosed <HEAD> (MI-SB-219-2017), a <title> that is a division of
    Congress's bill XML, and a line break at every closing block even when the nesting is broken (CA-AB-1420-2023)."""
    sys.path.insert(0, TOOLS); import importlib; br = importlib.import_module('bill_readers'); importlib.reload(br); sys.path.remove(TOOLS)
    m = br.html_marked
    mn = m('<p>(7) <span class="sr-only">deleted text begin </span><span style="text-decoration: line-through" class="del">my sentence'
           '<br/><span id="pl.1" class="pl"> </span>has expired</span><span class="sr-only">deleted text end </span><ins style="text-decoration: underline">'
           ' am not<br/><span class="pl"> </span>incarcerated</ins>; and</p>')
    assert '[-my sentence\nhas expired-]' in mn and '{+ am not\nincarcerated+}' in mn and 'text begin' not in mn and 'text end' not in mn, repr(mn)
    css = ('<style>span.O {text-decoration:line-through} span.SECHEAD {text-decoration:underline} .sc_strike {text-decoration: line-through;}'
           ' .sc_insert {text-decoration: underline;} p.mibillheader {text-decoration:underline}</style>')
    az = m(f'<html><head>{css}</head><body><p><span class=SECHEAD>Sec. 1.</span> A person <span class=O>may</span> carry.</p>'
           '<p class=mibillheader>Act No. 1</p><p>not more than <span class="sc_strike">five</span> <span class="sc_insert">ten </span>years</p></body></html>')
    assert 'A person [-may-] carry.' in az and '[-five-] {+ten+}years' in az.replace('{+ten +}', '{+ten+}'), repr(az)
    assert '{+Sec. 1.+}' not in az and '{+Act No. 1+}' not in az and 'Sec. 1.' in az, ('a heading class is not added words', repr(az))
    assert m('<html><head><style>.x{}</style><title>Page</title></head><body><p>Body</p></body></html>') == 'Body', 'a closed head is still dropped'
    mi = m('<HTML>\n<HEAD>\n<META name="g" content="Acrobat" >\n<DIV class="Sect"><P align="center">Act No. 95</P><P>Public Acts of 2017</P></DIV>')
    assert 'Act No. 95' in mi and 'Public Acts of 2017' in mi, repr(mi)
    us = m('<bill><title><enum>I</enum><header>Law-Enforcement</header></title><section><enum>101.</enum><header>Short title</header></section></bill>')
    assert 'Law-Enforcement' in us and 'Short title' in us and '<' not in us, repr(us)
    ca = m('<div>(28)\xa0Purchaser.</div><font><strike><strike><p>(29)</strike></p><div></div></strike></font><div>(30) Yes</div>')
    assert 'Purchaser.\n' in ca and '[-(29)-]' in ca, repr(ca)


@check
def bill_table_check_reads_deciding_words_from_the_bills_own_copy_as_passed(t):
    """Final review 2026-12-15: readers may quote the whole-bill copy, but `check` read the operative text only, so a rung
    decided by the copy (HI-HB-1747-2024, may -> shall) never settled. Words are accepted from the bill's own saved copy as
    it reads once passed (struck words dropped, added kept), and settle records which text held them. A struck word, and
    a copy filed under a companion bill's number, are refused."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t); os.makedirs(f'{t}/copies')
    open(f'{t}/copies/XX-HB-5-2025.htm', 'w').write('<p>The chief <s>may</s> <u>shall</u> issue a permit to any applicant.</p>')
    open(f'{t}/copies/XX-SB-9-2025.htm', 'w').write('<p>The chief shall issue a permit to any applicant.</p>')
    for b, rel in (('XX-HB-5-2025', 'copies/XX-HB-5-2025.htm'), ('XX-HB-6-2025', 'copies/XX-SB-9-2025.htm')):
        f = f'{S}/instruments/state-xx/{b}.json'; d = json.load(open(f)); d['provenance'] = {'saved_copy': {'path': rel}}; json.dump(d, open(f, 'w'))
    assert 'shall issue' not in RD_TEXT['XX-HB-5-2025'], 'the words are in the copy only'
    st = lambda b, words, *more: run('bill_table.py', 'settle', T, b, '--answer', 'x', '--by', 'Chris Andrews', '--rung', '4',
                                     '--deciding-words', words, '--store', S, '--saved-root', t, *more, ok=False)
    for b, words in (('XX-HB-5-2025', 'The chief may issue a permit'),        # struck: not law once the bill passes
                     ('XX-HB-6-2025', 'The chief shall issue a permit')):      # a companion's copy is not this bill's text
        before = open(T).read(); p = st(b, words)
        assert p.returncode == 2 and 'nor in the bill\'s saved copy as passed' in p.stdout and open(T).read() == before, (b, p.stdout)
    for words in ('The chief shall issue a permit', 'The chief [-may-] {+shall+} issue a permit'):
        p = st('XX-HB-5-2025', words); assert p.returncode == 0, (words, p.stdout, p.stderr)
        row = json.load(open(T))['bills']['XX-HB-5-2025']; assert (row['rung'], row['deciding_source']) == (4, 'saved copy'), row
    p = st('XX-HB-2-2025', 'The waiting period is three days'); assert p.returncode == 0, p.stdout
    assert json.load(open(T))['bills']['XX-HB-2-2025']['deciding_source'] == 'operative text'
    assert run('bill_table.py', 'check', T, '--store', S, '--saved-root', t).returncode == 0
    assert 'XX-HB-5-2025' in run('bill_table.py', 'check', T, '--store', S, '--saved-root', f'{t}/nowhere', ok=False).stdout, 'no copy: the words are not found'


@check
def bill_readers_calibrate_holds_bills_both_readers_cannot_read(t):
    """Both readers cannot-read: `settle` keeps the bill flagged for Chris, so `calibrate` counts it as held, not as a
    bill the readers settled against him. It still counts as the readers agreeing with each other."""
    os.makedirs(t); D = f'{t}/r'; rows = ['bill\tchris_answer_value\tchris_words']
    for i in range(32):
        b = f'XX-HB-{i + 1}-2025'; rows.append(f'{b}\trung 3\tChris said {i}')
        for n in (1, 2): reader_answer(D, b, n, 'cannot-read' if i < 2 else 'rung 3', 'q')
    open(f'{t}/truth.tsv', 'w').write('\n'.join(rows) + '\n')
    p = run('bill_readers.py', 'calibrate', '--truth', f'{t}/truth.tsv', '--dir', D, '--rungs', '5', ok=False)
    assert p.returncode == 0 and re.search(r'reader.reader[^\n]*30/30', p.stdout) and re.search(r'reader.Chris[^\n]*30/30', p.stdout), p.stdout
    assert re.search(r'held: 2\b', p.stdout) and 'held XX-HB-1-2025: both readers cannot-read; Chris rung 3' in p.stdout and 'miss ' not in p.stdout, p.stdout


@check
def bill_readers_calibrate_needs_30_and_95(t):
    """The readers are switched on only when, on 30 or more of Chris's past answers, they agree with each other on 95%
    of the bills examined and with him on 95% of the bills they settled. Every miss is printed; a missing reader file
    counts as examined and not agreed; a truth row with an unknown value stops the run (exit 2)."""
    os.makedirs(t)
    def case(name, n, split=(), against=(), missing=(), bad_truth=False):
        D = f'{t}/{name}'; os.makedirs(D); rows = ['bill\tchris_answer_value\tchris_words']
        for i in range(n):
            b = f'XX-HB-{i + 1}-2025'; v = 'rung 3' if i % 2 else 'no-rung'
            rows.append(f'{b}\t{"rung 9" if bad_truth and i == 0 else v}\tChris said {i}')
            if i in missing: reader_answer(D, b, 1, v, 'q'); continue
            a1 = ('rung 1' if v != 'rung 1' else 'rung 2') if i in against else v
            reader_answer(D, b, 1, a1, 'q'); reader_answer(D, b, 2, 'rung 5' if i in split else a1, 'q')
        open(f'{D}/truth.tsv', 'w').write('\n'.join(rows) + '\n')
        return run('bill_readers.py', 'calibrate', '--truth', f'{D}/truth.tsv', '--dir', D, '--rungs', '5', ok=False)
    p = case('ok30', 30); assert p.returncode == 0 and re.search(r'examined 30\b', p.stdout), p.stdout
    assert re.search(r'reader.reader[^\n]*30/30', p.stdout) and re.search(r'reader.Chris[^\n]*30/30', p.stdout) and 'denominator' in p.stdout, p.stdout
    p = case('few', 29); assert p.returncode == 1 and re.search(r'examined 29\b', p.stdout), p.stdout
    p = case('split', 30, split=(3, 4)); assert p.returncode == 1 and re.search(r'reader.reader[^\n]*28/30', p.stdout), p.stdout
    assert re.search(r'reader.Chris[^\n]*28/28', p.stdout), 'the Chris rate is over the bills the readers settled, never over the splits'
    for b in ('XX-HB-4-2025', 'XX-HB-5-2025'): assert re.search(rf'miss[^\n]*{b}[^\n]*rung 5', p.stdout), (b, p.stdout)
    p = case('against', 30, against=(6, 7)); assert p.returncode == 1 and re.search(r'reader.Chris[^\n]*28/30', p.stdout), p.stdout
    assert re.search(r'miss[^\n]*XX-HB-7-2025[^\n]*rung 1[^\n]*rung 1[^\n]*no-rung', p.stdout), p.stdout
    p = case('edge', 40, against=(6, 7)); assert p.returncode == 0 and re.search(r'reader.Chris[^\n]*38/40 = 95', p.stdout), p.stdout
    p = case('missing', 31, missing=(5,)); assert p.returncode == 0 and re.search(r'examined 31\b', p.stdout) and re.search(r'reader.reader[^\n]*30/31', p.stdout), p.stdout
    assert re.search(r'miss[^\n]*XX-HB-6-2025[^\n]*no verdict', p.stdout, re.I), p.stdout
    p = case('missing2', 30, missing=(5, 6)); assert p.returncode == 1, p.stdout
    p = case('bad', 30, bad_truth=True); assert p.returncode == 2, p.stdout + p.stderr


@check
def bill_readers_calibrate_prints_each_readers_reasoning_on_a_miss(t):
    """Calibration 3 (2026-12-15): the reader files held only answer, quote and rulings, so its 16 misses were classed
    by inference. A reader now adds a short `reasoning`; `calibrate` prints it beside each reader's answer on a miss.
    It is optional (files from earlier runs have none), but when given it must be text, or the file is no verdict."""
    os.makedirs(t); D = f'{t}/r'; rows = ['bill\tchris_answer_value\tchris_words']
    for i in range(32):
        b = f'XX-HB-{i + 1}-2025'; rows.append(f'{b}\trung 3\tChris said {i}')
        if i == 0:
            reader_answer(D, b, 1, 'no-rung', 'q', reasoning='The fee rise cancels the longer term.')
            reader_answer(D, b, 2, 'rung 4', 'q', reasoning='A lifetime permit is cheaper to keep.')
        elif i == 1:
            reader_answer(D, b, 1, 'rung 3', 'q', reasoning=['not', 'text']); reader_answer(D, b, 2, 'rung 3', 'q')
        else:
            for n in (1, 2): reader_answer(D, b, n, 'rung 3', 'q')
    open(f'{t}/truth.tsv', 'w').write('\n'.join(rows) + '\n')
    p = run('bill_readers.py', 'calibrate', '--truth', f'{t}/truth.tsv', '--dir', D, '--rungs', '5', ok=False)
    line = next((l for l in p.stdout.splitlines() if l.startswith('miss XX-HB-1-2025')), '')
    assert 'reader 1 no-rung ("The fee rise cancels the longer term.")' in line, p.stdout
    assert 'reader 2 rung 4 ("A lifetime permit is cheaper to keep.")' in line, p.stdout
    assert re.search(r'miss XX-HB-2-2025: NO VERDICT[^\n]*reasoning must be text', p.stdout), p.stdout
    assert re.search(r'reader.Chris[^\n]*30/30', p.stdout), 'a file with no reasoning still reads (earlier runs)'


@check
def bill_readers_calibrate_counts_settled_bills_and_caps_ducked_ones(t):
    """Chris 2026-12-15 (final review): readers who answer cannot-read on the hard bills passed on the easy ones (29
    held, 1 settled right: 1/1 = 100%, PASS). The 30 now counts settled bills, and at most 1 examined bill in 10 may be
    held where Chris gave a reading; a bill Chris also could not read is not counted against them."""
    os.makedirs(t)
    def case(name, n, ducked=0, both_unread=0):
        D = f'{t}/{name}'; os.makedirs(D); rows = ['bill\tchris_answer_value\tchris_words']
        for i in range(n):
            b = f'XX-HB-{i + 1}-2025'; v = 'cannot-read' if i < both_unread else 'rung 3'
            rows.append(f'{b}\t{v}\tChris said {i}')
            for k in (1, 2): reader_answer(D, b, k, 'cannot-read' if i < ducked + both_unread else 'rung 3', 'q')
        open(f'{D}/truth.tsv', 'w').write('\n'.join(rows) + '\n')
        return run('bill_readers.py', 'calibrate', '--truth', f'{D}/truth.tsv', '--dir', D, '--rungs', '5', ok=False)
    p = case('review-case', 30, ducked=29); assert p.returncode == 1 and 'settled >= 30 (now 1)' in p.stdout, p.stdout
    p = case('at-cap', 40, ducked=10); assert p.returncode == 0 and re.search(r'10/40 = 25\.0% of the examined bills held', p.stdout), p.stdout
    p = case('over-cap', 40, ducked=11); assert p.returncode == 1 and re.search(r'11/40 = 27\.5%', p.stdout) and 'NOT YET' in p.stdout, p.stdout
    p = case('chris-too', 40, both_unread=8); assert p.returncode == 0 and re.search(r'0/40 = 0\.0% of the examined', p.stdout), p.stdout


@check
def bill_readers_prompts_show_no_flag_words(t):
    """Fix round 1 (review of Task 6): on real flags the author's answer survived redaction ("Null (off the proof
    question) — confirm?", "I read it as rung ?, not 4(b). Confirm?": 149 of 377 past rows). A reader gets no flag
    text at all: a fixed neutral line by the flag's category (no readable text, else the bill could not be placed)."""
    os.makedirs(t)
    flags = {'XX-HB-1-2025': 'Null, direction only — confirm?', 'XX-HB-2-2025': 'I read it as rung 3, not 4(b). Confirm?',
             'XX-HB-4-2025': 'Section 2 reads as a loosening — confirm?'}
    P, S, S5, T, R = readers_fixture(t, flagged=tuple(flags), flags=flags)
    f = f'{S}/instruments/state-xx/XX-HB-4-2025.json'; d = json.load(open(f))
    d['provenance'] = {'fetched_by': 'x; NO BILL TEXT READ: from the summary'}; json.dump(d, open(f, 'w'))
    D = f'{t}/readers'; run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S)
    for b, flag in flags.items():
        text = open(f'{D}/{b}/reader-1.md').read()
        for bad in ('onfirm', 'Null', 'I read it', '4(b)', 'loosening', 'Section 2', flag, flag[:12]): assert bad not in text, (b, bad)
    assert 'The bill table found no readable operative text.' in open(f'{D}/XX-HB-4-2025/reader-1.md').read()
    for b in ('XX-HB-1-2025', 'XX-HB-2-2025'): assert 'The bill table could not place this bill on the ladder.' in open(f'{D}/{b}/reader-1.md').read(), b
    assert 'proposed answer has been removed' not in open(f'{D}/XX-HB-1-2025/reader-1.md').read()


@check
def bill_readers_prompts_leave_earlier_version_flags_to_the_runner(t):
    """Spec §7: a reading of a vote on an earlier version (per_vote) is out of the readers' scope. `prompts` writes no
    reader for a row with per_vote or a flag about an earlier version, and says it is left for the runner; `settle`
    reports it the same way, not as a no verdict."""
    os.makedirs(t)
    flags = {'XX-HB-1-2025': 'The House vote was on an earlier version of the bill: which rung?', 'XX-HB-2-2025': 'Which rung?', 'XX-HB-4-2025': 'Which rung?'}
    P, S, S5, T, R = readers_fixture(t, flagged=tuple(flags), flags=flags)
    tb = json.load(open(T)); tb['bills']['XX-HB-4-2025']['per_vote'] = {'rungs': [3, None], 'note': 'n'}; json.dump(tb, open(T, 'w'))
    json.dump({**json.load(open(P)), 'sides': '1,2,3/4,5'}, open(P, 'w'))
    D = f'{t}/readers'; p = run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S)
    for b in ('XX-HB-1-2025', 'XX-HB-4-2025'):
        assert not os.path.exists(f'{D}/{b}') and f'left for the runner: {b}' in p.stdout + p.stderr, (b, p.stderr)
    assert os.path.exists(f'{D}/XX-HB-2-2025/reader-1.md') and len(list(csv.DictReader(p.stdout.splitlines(), delimiter='\t'))) == 2
    for n in (1, 2): reader_answer(D, 'XX-HB-2-2025', n, 'rung 3', 'The waiting period is three days')
    st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
    try: p = checker_go(t, P, T, D, S, st, apply=False)
    finally: st.close()
    assert p.returncode == 0 and 'left for the runner: XX-HB-1-2025' in p.stdout and 'no verdict' not in p.stdout.lower(), (p.returncode, p.stdout, p.stderr)


@check
def bill_readers_calibrate_holds_bills_both_readers_ask_chris_about(t):
    """calibrate reads ask-chris as it reads cannot-read. Bar of 2026-12-16 (Chris, practice sheet Q7 A): a bill where
    either reader abstains comes to Chris, so it is held, not settled and not a split; reader-reader agreement is over
    the bills not held. A truth value of ask-chris is refused (Chris answers)."""
    os.makedirs(t); D = f'{t}/r'; rows = ['bill\tchris_answer_value\tchris_words']
    for i in range(33):
        b = f'XX-HB-{i + 1}-2025'; rows.append(f'{b}\trung 3\tChris said {i}')
        a = {0: ('ask-chris', 'ask-chris'), 1: ('ask-chris', 'cannot-read'), 2: ('ask-chris', 'rung 3')}.get(i, ('rung 3', 'rung 3'))
        for n in (1, 2): reader_answer(D, b, n, a[n - 1], 'q')
    open(f'{t}/truth.tsv', 'w').write('\n'.join(rows) + '\n')
    p = run('bill_readers.py', 'calibrate', '--truth', f'{t}/truth.tsv', '--dir', D, '--rungs', '5', ok=False)
    assert re.search(r'reader.reader[^\n]*30/30', p.stdout) and re.search(r'reader.Chris[^\n]*30/30', p.stdout), p.stdout
    assert re.search(r'held: 3\b', p.stdout) and 'held XX-HB-1-2025: both readers ask-chris' in p.stdout, p.stdout
    assert 'held XX-HB-2-2025: reader 1 ask-chris, reader 2 cannot-read' in p.stdout, p.stdout
    assert 'held XX-HB-3-2025: reader 1 ask-chris, reader 2 rung 3' in p.stdout and 'miss ' not in p.stdout, p.stdout
    open(f'{t}/bad.tsv', 'w').write('bill\tchris_answer_value\tchris_words\nXX-HB-1-2025\task-chris\tx\n')
    p = run('bill_readers.py', 'calibrate', '--truth', f'{t}/bad.tsv', '--dir', D, '--rungs', '5', ok=False)
    assert p.returncode == 2 and 'ask-chris' in p.stderr, p.stderr


@check
def bill_readers_calibrate_takes_the_rung_count_from_the_profile(t):
    """The answers allowed are rung 1..rung <the topic's ladder length>, read from --profile (coder-config.json) or
    --rungs; never a built-in 5. Neither given: exit 2."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t)
    json.dump({**json.load(open(f'{S5}/coder-config.json')), 'ladder_text': 'Question: "Q?"\n1. a\n2. b\n3. c\n'}, open(f'{S5}/coder-config.json', 'w'))
    D = f'{t}/c'; rows = ['bill\tchris_answer_value\tchris_words']
    for i in range(30):
        b = f'XX-HB-{i + 1}-2025'; v = 'rung 4' if i == 0 else 'rung 2'; rows.append(f'{b}\t{v}\twords {i}')
        for n in (1, 2): reader_answer(D, b, n, v, 'q')
    open(f'{t}/truth.tsv', 'w').write('\n'.join(rows) + '\n')
    cal = lambda *a: run('bill_readers.py', 'calibrate', '--truth', f'{t}/truth.tsv', '--dir', D, *a, ok=False)
    assert cal().returncode == 2, 'no rung count given'
    p = cal('--profile', P); assert p.returncode == 2 and 'rung 4' in p.stdout + p.stderr, (p.returncode, p.stdout, p.stderr)
    assert cal('--rungs', '3').returncode == 2
    assert cal('--rungs', '5').returncode == 0


@check
def bill_readers_prompts_redact_the_bill_in_rulings_lines(t):
    """Fix rounds 2 and 3 (calibration): the unit's rulings sections can name the bill being read ("CA-SB-915-2022 ...
    direction only"). Dropping those lines also dropped general rules that list example bills (6 of 10 pilot misses),
    so the bill's own id, in every form the sheets write it (row key, "HB 1" / "HB-1" / "HB1" / "H.B. 1" / "H 1"), is
    replaced by "[a bill]" inside the line, which keeps its rule text and continuation lines. Another bill's id (HB 10,
    HB-2) stays; the guard refuses a prompt still naming the bill outside its own section."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t)
    lines = ['- XX-HB-1-2025 reads as direction only (runner, 2026-11-20): KEY-SENTINEL.',
             '- New duties for people already barred are direction only: XX-SB-9-2024, XX-HB-1-2025 and others: LIST-SENTINEL',
             '  continued: CONTINUATION-SENTINEL, they bar no one new.',
             '- HB 1 (2025): SPACE-SENTINEL.', '- HB-1: DASH-SENTINEL.', '- See HB1: NOSPACE-SENTINEL.', '- H.B. 1: DOTS-SENTINEL.', '- H 1 (no B): BLESS-SENTINEL.',
             '- HB 10 is a different bill: TEN-KEEP.', '- XX-HB-2-2025 reads as rung 3: TWO-KEEP.']
    open(f'{S5}/coder-rulings.md', 'a').write('\n## Xland notes again {state:xx}\n\n' + '\n'.join(lines) + '\n')
    D = f'{t}/readers'; run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S)
    one, two = open(f'{D}/XX-HB-1-2025/reader-1.md').read(), open(f'{D}/XX-HB-2-2025/reader-1.md').read()
    want_one = ['- [a bill] reads as direction only (runner, 2026-11-20): KEY-SENTINEL.',
                '- New duties for people already barred are direction only: XX-SB-9-2024, [a bill] and others: LIST-SENTINEL',
                '  continued: CONTINUATION-SENTINEL, they bar no one new.',
                '- [a bill] (2025): SPACE-SENTINEL.', '- [a bill]: DASH-SENTINEL.', '- See [a bill]: NOSPACE-SENTINEL.', '- [a bill]: DOTS-SENTINEL.',
                '- [a bill] (no B): BLESS-SENTINEL.', '- HB 10 is a different bill: TEN-KEEP.', '- XX-HB-2-2025 reads as rung 3: TWO-KEEP.']
    for l in want_one: assert l in one, ('the rule stays with the id redacted', l)
    for l in lines[:-1]: assert l in two, ('a line about another bill is left as it is in that bill\'s prompt', l)
    assert '- [a bill] reads as rung 3: TWO-KEEP.' in two and 'XX-HB-2-2025 reads' not in two
    assert '[g.fees]' in one
    head = one.index('## The bill'); assert 'XX-HB-1-2025' not in one[:head] and not re.search(r'H\.?B?\.?[ -]?1(?!\d)', one[:head]), 'the id stays only in the bill section'


@check
def bill_readers_reader2_reads_a_reordered_prompt(t):
    """Decision checker spec 4.1: reader 2 reads the same prompt re-ordered (the bill before the rulings, the rulings
    reversed), so two readers who agree are stable under a re-read. Same content, same blindness."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t)
    open(f'{S5}/coder-rulings.md', 'a').write('\n## More {all}\n\n- [g.first] FIRST-RULE.\n- [g.second] SECOND-RULE.\n')
    D = f'{t}/readers'; run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S)
    a, z = open(f'{D}/XX-HB-1-2025/reader-1.md').read(), open(f'{D}/XX-HB-1-2025/reader-2.md').read()
    assert a != z.replace('reader-2.json', 'reader-1.json'), 'reader 2 is re-ordered, not a copy'
    assert a.index('## The rulings that apply') < a.index('## The bill'), 'reader 1 as before'
    assert z.index('## The bill') < z.index('## The rulings that apply'), 'reader 2: the bill first'
    assert a.index('FIRST-RULE') < a.index('SECOND-RULE') and z.index('SECOND-RULE') < z.index('FIRST-RULE'), 'reader 2: rulings reversed'
    same = lambda x, f: sorted(l for l in x.replace(f, 'X').splitlines() if l.strip())
    assert same(a, 'reader-1.json') == same(z, 'reader-2.json'), 'the same lines, re-ordered'
    for bad in ('Quillfeather', 'p-7f3a9c01', RD_WHY, 'YLAND-ONLY-NOTE'): assert bad not in z, bad


def br_module():
    sys.path.insert(0, TOOLS); import importlib; br = importlib.import_module('bill_readers'); importlib.reload(br); sys.path.remove(TOOLS)
    return br


LO_SHEET = ['## General {all}\n\n- XX-SB-915-2025 alone is direction only: SOLE-SENTINEL.\n  continued: SOLE-CONT.\n'
            '- Fee rules: XX-HB-3-2024 and S.B. 915 are rung 3: SHARED-SENTINEL.\n- An unrelated rule: KEEP-SENTINEL.\n',
            '## Xland notes {state:xx}\n\n- Runner answers: STATE-SENTINEL.\n']


@check
def leave_out_drops_state_section_and_sole_lines(t):
    """Spec 5.1: the replay leaves out the bill's own state section, drops a {all} line (with its continuation) that names
    only the bill, and keeps a line naming it among others with the bill blanked."""
    br = br_module()
    secs, rec = br.leave_out(LO_SHEET, 'XX-SB-915-2025', 'state:xx')
    out = '\n'.join(secs)
    for gone in ('SOLE-SENTINEL', 'SOLE-CONT', 'STATE-SENTINEL', 'S.B. 915', 'XX-SB-915-2025'): assert gone not in out, gone
    for kept in ('SHARED-SENTINEL', 'KEEP-SENTINEL', 'XX-HB-3-2024 and [a bill] are rung 3'): assert kept in out, kept
    assert rec['state_section_dropped'] and rec['stratum'] == 'shared' and len(rec['dropped_lines']) == 1 and len(rec['redacted_lines']) == 1, rec


@check
def leave_out_reads_every_form_of_the_bill(t):
    """Review focus 1: a line naming the bill only as "S.B. 915" among other bills counts as naming it."""
    br = br_module()
    secs, rec = br.leave_out(['## G {all}\n\n- S.B. 915 and HB 3 move together: FORMS.\n'], 'XX-SB-915-2025', 'state:xx')
    assert rec['stratum'] == 'shared' and '[a bill] and HB 3' in '\n'.join(secs), (rec, secs)
    secs, rec = br.leave_out(['## G {all}\n\n- SB915 alone: ONLY.\n'], 'XX-SB-915-2025', 'state:xx')
    assert rec['stratum'] == 'sole' and 'ONLY' not in '\n'.join(secs), rec


@check
def leave_out_clean_when_named_nowhere(t):
    br = br_module()
    secs, rec = br.leave_out(LO_SHEET, 'XX-HB-77-2025', 'state:xx')
    assert rec['stratum'] == 'clean' and not rec['dropped_lines'] and not rec['redacted_lines'] and 'SOLE-SENTINEL' in '\n'.join(secs), rec
    assert 'STATE-SENTINEL' not in '\n'.join(secs), 'the state section goes even when the bill is named nowhere'


@check
def bill_readers_prompts_leave_out_option(t):
    """`prompts --leave-out <bill>` writes only that bill's prompts, without its state section, and leave-out.json."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t)
    D = f'{t}/readers'; run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--leave-out', 'XX-HB-1-2025')
    assert not os.path.exists(f'{D}/XX-HB-2-2025'), 'only the named bill'
    for n in (1, 2):
        txt = open(f'{D}/XX-HB-1-2025/reader-{n}.md').read()
        assert 'voted twice' not in txt and '[g.fees]' in txt, n
    rec = json.load(open(f'{D}/XX-HB-1-2025/leave-out.json'))
    assert rec['bill'] == 'XX-HB-1-2025' and rec['state_section_dropped'] and rec['stratum'] == 'clean', rec


@check
def sort_pair_kinds(t):
    """G0's sort of two reader answers, shared by calibrate and the checker."""
    br = br_module()
    A = lambda a: {'answer': a}
    assert br.sort_pair([A('rung 3'), A('rung 3')], []) == ('agree', 'rung 3')
    assert br.sort_pair([A('no-rung'), A('no-rung')], []) == ('agree', 'no-rung')
    assert br.sort_pair([A('rung 3'), A('rung 4')], []) == ('split', None)
    assert br.sort_pair([A('ask-chris'), A('rung 4')], []) == ('abstain', None)
    assert br.sort_pair([A('cannot-read'), A('rung 4')], []) == ('abstain', None)
    assert br.sort_pair([A('cannot-read'), A('cannot-read')], []) == ('cannot-read', 'cannot-read')
    assert br.sort_pair(None, ['reader-2.json missing']) == ('no-verdict', None)


@check
def bill_readers_redact_leaves_other_bills_full_ids_whole(t):
    """Step lesson 2026-12-13 (gun-policy 5-2): the short form of the bill being read also matched inside another bill's
    full id (reading ND-HB-1365-2025 turned IN-HB-1365-2023 into "IN-[a bill]-2023"). A full id of another bill, in
    another state or another session, in either case, now stays whole; every form of the bill's own id is still
    redacted, the row key in any case included."""
    os.makedirs(t); P, S, S5, T, R = readers_fixture(t)
    lines = ['- YY-HB-1-2023 reads as rung 2: OTHER-STATE-KEEP.', '- See yy-hb-1-2023 too: LOWER-KEEP.',
             '- XX-HB-1-2023 was last session: SESSION-KEEP.', '- Compare ZZ-HB-1-2024, ZZ-SB-1-2024: LIST-KEEP.',
             '- xx-hb-1-2025 in lower case: OWN-LOWER.', '- HB 1 again: OWN-SPACE.', '- S.B. 1 is a Senate bill: SENATE-KEEP.']
    open(f'{S5}/coder-rulings.md', 'a').write('\n## Xland notes again {state:xx}\n\n' + '\n'.join(lines) + '\n')
    D = f'{t}/readers'; run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S)
    one = open(f'{D}/XX-HB-1-2025/reader-1.md').read()
    for l in lines[:4] + lines[-1:]: assert l in one, ('another bill\'s id stays whole', l)
    for l in ('- [a bill] in lower case: OWN-LOWER.', '- [a bill] again: OWN-SPACE.'): assert l in one, ('the bill\'s own id is redacted', l)
    assert '-[a bill]-' not in one, 'no full id is left half redacted'


# ---- the law a held bill repeals or deletes, in the reader prompt (cited-law spec step 5, Task 6) ----
CR_HEAD = '### The law this bill repeals or deletes (NOT part of the bill)'
CR_FL_TEXT = ('790.33 Field of regulation of firearms and ammunition preempted.— (1) PREEMPTION.— Except as expressly provided '
              'by the State Constitution, LAW-WORDING-SENTINEL the Legislature hereby declares that it is occupying the whole field.')
CR_FL_URL = 'https://www.flsenate.gov/Laws/Statutes/2019/790.33'
CR_FL_DETAIL = 'the 2019 and 2020 editions, same wording'
CR_FL_BILL, CR_FL_DATE = 'FL-H-1-2020', '2020-01-10'


def cited_section(text):
    """The {{CITED}} section of a reader prompt: from its heading to the next "## " heading (reader 2's prompt puts the
    rulings after it, decision checker §4.1)."""
    assert CR_HEAD in text, ('the law heading is in the prompt', text[-800:])
    return re.split(r'(?m)^## ', text.split(CR_HEAD, 1)[1], 1)[0]


def cited_readers_fixture(t, xx, bill, text, date=CR_FL_DATE):
    """readers_fixture, plus one flagged bill of state xx (its instrument, bill-table-<xx>.json) and a --dates TSV
    giving it `date` (None: no row)."""
    os.makedirs(t); P, S, S5, _, R = readers_fixture(t, flagged=())
    os.makedirs(f'{S}/instruments/state-{xx}', exist_ok=True)
    json.dump({'title': 'An act relating to firearms', 'operative_text': text}, open(f'{S}/instruments/state-{xx}/{bill}.json', 'w'))
    T = f'{S5}/bill-table-{xx}.json'
    json.dump({'topic_key': 'tp', 'bills': {bill: {'rung': 3, 'deciding_words': text[:12], 'why': RD_WHY, 'flag': 'Is it rung 3 or 4?'}}}, open(T, 'w'))
    open(f'{t}/dates.tsv', 'w').write('bill\tdate\tsource\n' + (f'{bill}\t{date}\thand\n' if date else ''))
    return P, S, S5, T


def cited_law_file(S, scope, key, citation, versions, cited_by):
    d = f'{S}/law/{scope.replace(":", "-")}'; os.makedirs(d, exist_ok=True)
    json.dump({'citation_key': key, 'scope': scope, 'citation': citation, 'versions': versions, 'cited_by': cited_by},
              open(f'{d}/{key.replace(":", "-")}.json', 'w'))


def cited_version(text=CR_FL_TEXT, kind='edition', frm='2019-07-03', until='2020-09-18', as_of=CR_FL_DATE, url=CR_FL_URL,
                  detail=CR_FL_DETAIL, quote=None):
    proof = {'kind': kind, 'detail': detail, 'url': url}
    if frm: proof['from'] = frm
    if quote: proof['quote'] = quote
    return {'as_of': as_of, 'covers_until': until, 'proof': proof, 'text': text, 'url': url,
            'provenance': {'fetched_by': 'cited_law.py prove', 'fetched_at': '2026-12-15T00:00:00Z', 'method': 'curl',
                           'saved_copy': {'path': 'cited-law/raw/x.html', 'sha256': '0' * 64}}}


def cited_dead_end(S, key, bill, date, age=10):
    pf = cited_proof_module()
    with open(f'{S}/dead-ends.jsonl', 'a') as fh:
        fh.write(json.dumps({'at': (datetime.date.today() - datetime.timedelta(days=age)).isoformat(), 'scope': f'state:{key[:2]}',
                             'query_or_url': pf.dead_end_prefix(key, bill, date) + 'nothing found', 'result': 'nothing', 'by': 'cited_law.py prove'}) + '\n')


def cited_prompts(t, P, T, S, ok=True):
    D = f'{t}/readers'
    return run('bill_readers.py', 'prompts', '--profile', P, '--table', T, '--out', D, '--store', S, '--dates', f'{t}/dates.tsv',
               '--worktree', os.path.normpath(os.path.join(HERE, '..', '..', '..')), ok=ok), D   # the templates, also from a --tools copy


@check
def bill_readers_prompts_carry_the_cited_law(t):
    """Cited-law spec step 5: a held bill that only repeals 790.33 shows the readers the section's proven wording from
    before the bill, under its own heading (NOT part of the bill), with the proof, the date and the source URL. Both
    prompts carry it; the bill-naming check still passes."""
    P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, 'Section 790.33, Florida Statutes, is repealed.')
    cited_law_file(S, 'state:fl', 'fl:790.33', 's. 790.33, F.S.', [cited_version()], ['FL-H-9-2019'])
    p, D = cited_prompts(t, P, T, S)
    for n in (1, 2):
        sec = cited_section(open(f'{D}/{CR_FL_BILL}/reader-{n}.md').read())
        for want in ('It is not the\nbill\'s text: never quote it as your sentence.',
                     f'- Section 790.33, Florida Statutes — {CR_FL_DETAIL}, before this bill ({CR_FL_DATE}).',
                     f'  Source: {CR_FL_URL}', 'LAW-WORDING-SENTINEL', '```text'):
            assert want in sec, (n, want, sec)
        assert '(none)' not in sec, sec
    one = open(f'{D}/{CR_FL_BILL}/reader-1.md').read()
    assert ('The law section shows what the bill removes; decide what a Yes on the bill supports, and copy your sentence from the bill, '
            'never from the law section.') in one, one[-1500:]


@check
def bill_readers_prompts_say_not_found(t):
    """Cited-law spec step 5: a need with a dead end younger than 183 days for this key, bill and date, and no version
    that covers the bill, reads "not found" and tells the reader to answer cannot-read if the bill needs it. A bill
    with no date is resolved only by its own "no date" dead end. (Text-fault hold, 2026-12-19: the bill also shows a
    marked change, CR_MARKED; a bill whose only change is a repeal not found is a text fault and gets no prompt:
    text_fault_holds_an_unshown_repeal.)"""
    P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, 'Section 790.33, Florida Statutes, is repealed.' + CR_MARKED)
    cited_dead_end(S, 'fl:790.33', CR_FL_BILL, CR_FL_DATE)
    p, D = cited_prompts(t, P, T, S)
    sec = cited_section(open(f'{D}/{CR_FL_BILL}/reader-1.md').read())
    want = ('- Section 790.33, Florida Statutes — not found: no wording proven to be from before this bill is on file. If the bill '
            'cannot be read without it, answer cannot-read.')
    assert want in sec and 'LAW-WORDING-SENTINEL' not in sec and '(none)' not in sec, sec
    t2 = f'{t}/nodate'; P, S, S5, T = cited_readers_fixture(t2, 'fl', CR_FL_BILL, 'Section 790.33, Florida Statutes, is repealed.' + CR_MARKED, date=None)
    cited_dead_end(S, 'fl:790.33', CR_FL_BILL, None)
    p, D = cited_prompts(t2, P, T, S)
    assert want in cited_section(open(f'{D}/{CR_FL_BILL}/reader-1.md').read()), 'no date: the "no date" dead end resolves it'


@check
def bill_readers_prompts_refuse_unlooked(t):
    """Cited-law spec step 5: a held bill with a need that has neither a version covering its date nor a recent dead end
    for this key, bill and date means the lookup step was skipped: exit 2, the message, nothing written. A version that
    does not cover the date, a dead end 200 days old, or one for another bill does not count."""
    P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, 'Section 790.33, Florida Statutes, is repealed.')
    msg = f'cited law not looked up for {CR_FL_BILL}: fl:790.33. Run cited_law.py needs / locate / prove first.'
    for setup in ('nothing', 'version-not-covering', 'old-dead-end', 'other-bill-dead-end'):
        if setup == 'version-not-covering':
            v = cited_version(until='2019-12-31'); assert not cited_proof_module().covers(v, CR_FL_DATE), 'tamper: the version does not cover'
            cited_law_file(S, 'state:fl', 'fl:790.33', 's. 790.33, F.S.', [v], ['FL-H-9-2019'])
        if setup == 'old-dead-end': cited_dead_end(S, 'fl:790.33', CR_FL_BILL, CR_FL_DATE, age=200)
        if setup == 'other-bill-dead-end': cited_dead_end(S, 'fl:790.33', 'FL-H-2-2020', CR_FL_DATE)
        p, D = cited_prompts(t, P, T, S, ok=False)
        assert p.returncode == 2 and msg in p.stderr, (setup, p.returncode, p.stdout, p.stderr)
        assert not os.path.exists(D), (setup, 'nothing written')


@check
def bill_readers_prompts_label_the_subsection(t):
    """Review Focus 4: a bill deletes subsection (h); the section is what is looked up, so the wording shown is the whole
    section and the label names the subsection the bill deletes."""
    bill, date = 'TN-SB-1-2023', '2023-01-20'
    P, S, S5, T = cited_readers_fixture(t, 'tn', bill, CL_FORMS['tn'][bill], date=date)
    url = 'https://www.capitol.tn.gov/x/39-17-1366'
    whole = '39-17-1366 Title. (a) SUB-A-SENTINEL applies. (h) SUB-H-SENTINEL is the rule. (i) SUB-I-SENTINEL follows.'
    v = cited_version(text=whole, kind='history', frm=None, until='2026-12-01', as_of=date, url=url, detail='the section history ends with Acts 1989',
                      quote='Acts 1989, ch. 591, § 1.')
    assert cited_proof_module().covers(v, date), 'fixture: the version covers the bill'
    cited_law_file(S, 'state:tn', 'tn:39-17-1366', 'TCA 39-17-1366', [v], [])
    p, D = cited_prompts(t, P, T, S)
    sec = cited_section(open(f'{D}/{bill}/reader-1.md').read())
    assert f'Section 39-17-1366(h), subsection (h) — the section history ends with Acts 1989, before this bill ({date}).' in sec, sec
    for want in ('SUB-A-SENTINEL', 'SUB-H-SENTINEL', 'SUB-I-SENTINEL'): assert want in sec, (want, 'the whole section', sec)


@check
def bill_readers_prompts_scrub_the_law(t):
    """Cited-law spec step 5: the law's wording goes through the same person scrub as the rest of the prompt, and the
    blindness check runs over it."""
    P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, 'Section 790.33, Florida Statutes, is repealed.')
    cited_law_file(S, 'state:fl', 'fl:790.33', 's. 790.33, F.S.', [cited_version(text=CR_FL_TEXT + ' Named for Ann Quillfeather (p-7f3a9c01).')], [])
    assert 'Ann Quillfeather' in open(f'{S}/law/state-fl/fl-790.33.json').read(), 'tamper: a roster name is in the law'
    p, D = cited_prompts(t, P, T, S)
    sec = cited_section(open(f'{D}/{CR_FL_BILL}/reader-1.md').read())
    assert 'Named for [a person] ([a person]).' in sec and 'Quillfeather' not in sec and 'p-7f3a9c01' not in sec, sec


@check
def bill_readers_prompts_cut_the_law_at_30000(t):
    """Cited-law spec step 5 (size): the law block is cut at 30,000 characters in all, and says so."""
    P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, 'Section 790.33, Florida Statutes, is repealed.')
    cited_law_file(S, 'state:fl', 'fl:790.33', 's. 790.33, F.S.', [cited_version(text=CR_FL_TEXT + ' word' * 9000)], [])
    p, D = cited_prompts(t, P, T, S)
    sec = cited_section(open(f'{D}/{CR_FL_BILL}/reader-1.md').read())
    assert 'cut at 30,000 characters' in sec and len(sec) < 30_600 and sec.count('```') % 2 == 0, (len(sec), sec[-400:])

PL_URL = 'https://www.flsenate.gov/Laws/Statutes/2019/790.06'
PL_OP = 'Section 1. Section 790.06, Florida Statutes, is amended to read: 790.06 A license is issued for five years.'
PL_OP_MARKED = 'Section 1. Section 790.06, Florida Statutes, is amended to read: 790.06 A license is issued for [-four-] {+five+} years.'
CR_MARKED = ' Section 2. Section 790.06, Florida Statutes, is amended to read: 790.06 A license runs [-four-] {+five+} years.'


def prior_law_file(S, xx, bill, section, body, as_of='2020-01-10 (filed)', name=None):
    """A `<bill>.prior-law.<name>.txt` beside the bill's instrument, in the form the C3 files use: `# ` header lines
    (bill | prior law | section | as of; source lines with kind and URL), a blank line, then the quoted text."""
    f = f'{S}/instruments/state-{xx}/{bill}.prior-law.{name or "790.06"}.txt'
    open(f, 'w').write(f'# {bill} | prior law | {section} | as of {as_of}\n'
                       f'# source 1: Florida Statutes 2019, chapter 790 (official, Online Sunshine) | official {PL_URL} | saved copy x.htm | sha256 ab12\n'
                       f'# saved 2026-12-18 under ruling gun-policy.s5-unshown-change-prior-law.\n\n{body}\n')
    return f


@check
def bill_readers_prompts_carry_the_prior_law_on_file(t):
    """W1 C3b (2026-12-18): the prior law saved for a bill (`<bill>.prior-law.<section>.txt` beside its instrument, ruling
    gun-policy.s5-unshown-change-prior-law) reached no reader: no tool read the files. Both prompts now show each file in
    the law section, labelled as the law as it stood before the bill, with its section, as-of date, source kind and URL
    from the header, and the quoted text whole; the `# ` header lines are not quoted."""
    P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, PL_OP)
    prior_law_file(S, 'fl', CR_FL_BILL, 's. 790.06, F.S.', 'PRIOR-START (1) The license runs four years.\n(2) PRIOR-END')
    p, D = cited_prompts(t, P, T, S)
    for n in (1, 2):
        sec = cited_section(open(f'{D}/{CR_FL_BILL}/reader-{n}.md').read())
        for want in ('- s. 790.06, F.S. — PRIOR LAW: the law as it stood before this bill, as of 2020-01-10 (filed). Source kind: official code.',
                     f'  Source, official code: {PL_URL}', '  PRIOR-START (1) The license runs four years.\n  (2) PRIOR-END', '```text'):
            assert want in sec, (n, 'the prior law is not in the prompt with its label', want, sec[-900:])
        assert '(none)' not in sec and 'sha256 ab12' not in sec and 'saved 2026-12-18' not in sec, ('header lines are quoted', sec[-900:])


@check
def bill_readers_prompts_cut_the_prior_law_and_name_it(t):
    """W1 C3b, D34: prior law has its own budget, PRIOR_MAX (80,000 characters). A file the cut shortens is named in the
    cut note as "prior law, <section>", its start shown and its end not; a file of 45,000 characters (over CITED_MAX)
    is shown whole."""
    P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, PL_OP)
    prior_law_file(S, 'fl', CR_FL_BILL, 's. 790.06, F.S.', 'PRIOR-START' + ' word' * 17000 + ' PRIOR-END')
    p, D = cited_prompts(t, P, T, S)
    sec = cited_section(open(f'{D}/{CR_FL_BILL}/reader-1.md').read())
    assert 'cut at 80,000 characters' in sec and 'Cut short or left out: prior law, s. 790.06, F.S..' in sec, ('the cut prior law is not named', sec[-500:])
    assert 'PRIOR-START' in sec and 'PRIOR-END' not in sec and len(sec) < 80_800 and sec.count('```') % 2 == 0, (len(sec), sec[-400:])
    t2 = f'{t}/mid'; P, S, S5, T = cited_readers_fixture(t2, 'fl', CR_FL_BILL, PL_OP)
    prior_law_file(S, 'fl', CR_FL_BILL, 's. 790.06, F.S.', 'PRIOR-START' + ' word' * 9000 + ' PRIOR-END')
    p, D = cited_prompts(t2, P, T, S)
    sec = cited_section(open(f'{D}/{CR_FL_BILL}/reader-1.md').read())
    assert 'PRIOR-END' in sec and 'cut at' not in sec, ('a prior law over 30,000 and under 80,000 characters is cut', sec[-400:])


@check
def bill_readers_prompts_prior_law_leaves_the_cited_law_its_budget(t):
    """D34 (2026-12-18): prior law and cited law have budgets of their own. A bill with 45,000 characters of prior law
    and one proven repealed section shows both whole: the prior law does not push the cited law past CITED_MAX."""
    P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, 'Section 790.33, Florida Statutes, is repealed.')
    cited_law_file(S, 'state:fl', 'fl:790.33', 's. 790.33, F.S.', [cited_version()], [])
    prior_law_file(S, 'fl', CR_FL_BILL, 's. 790.06, F.S.', 'PRIOR-START' + ' word' * 9000 + ' PRIOR-END')
    p, D = cited_prompts(t, P, T, S)
    sec = cited_section(open(f'{D}/{CR_FL_BILL}/reader-1.md').read())
    assert 'LAW-WORDING-SENTINEL' in sec and f'- Section 790.33, Florida Statutes — {CR_FL_DETAIL}' in sec, ('the prior law ate the cited law\'s budget', sec[-600:])
    assert 'PRIOR-END' in sec and 'cut at' not in sec, sec[-600:]


@check
def bill_readers_prompts_leave_out_our_what_the_bill_changes(t):
    """D34: a paragraph that begins "What the bill changes" is our summary of the bill, not the law: it stays in the file
    and is not in the prompt; the state's words before and after it still are (a state's "Note: ..." included).
    Tamper: the paragraph renamed ("Summary of the change"), the rule misses it, and it is in the prompt."""
    for tag, head, shown in (('ours', 'What the bill changes for someone with a gun in a vehicle:', False), ('renamed', 'Summary of the change:', True)):
        P, S, S5, T = cited_readers_fixture(f'{t}/{tag}', 'fl', CR_FL_BILL, PL_OP)
        f = prior_law_file(S, 'fl', CR_FL_BILL, 's. 790.06, F.S.', 'STATUTE-BEFORE (1) The license runs four years.\n\n'
                           f'{head} OUR-SUMMARY-SENTINEL it adds a year.\n\nNote: STATUTE-AFTER the editor\'s note.')
        assert 'OUR-SUMMARY-SENTINEL' in open(f).read(), 'the file keeps the paragraph'
        p, D = cited_prompts(f'{t}/{tag}', P, T, S)
        for n in (1, 2):
            sec = cited_section(open(f'{D}/{CR_FL_BILL}/reader-{n}.md').read())
            assert ('OUR-SUMMARY-SENTINEL' in sec) == shown, (tag, n, 'our summary paragraph', sec[-600:])
            assert 'STATUTE-BEFORE (1) The license runs four years.' in sec and "Note: STATUTE-AFTER the editor's note." in sec, (tag, n, sec[-600:])


@check
def bill_readers_prompts_scrub_the_prior_law(t):
    """W1 C3b: the prior law goes through the same person scrub as the cited law (bill_readers_prompts_scrub_the_law)."""
    P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, PL_OP)
    f = prior_law_file(S, 'fl', CR_FL_BILL, 's. 790.06, F.S.', 'PRIOR-START The office is named for Ann Quillfeather (p-7f3a9c01). PRIOR-END')
    assert 'Ann Quillfeather' in open(f).read(), 'tamper: a roster name is in the prior law'
    p, D = cited_prompts(t, P, T, S)
    for n in (1, 2):
        sec = cited_section(open(f'{D}/{CR_FL_BILL}/reader-{n}.md').read())
        assert 'The office is named for [a person] ([a person]). PRIOR-END' in sec, (n, 'the scrubbed prior law is not in the prompt', sec[-600:])
        assert 'Quillfeather' not in sec and 'p-7f3a9c01' not in sec, (n, sec[-600:])


@check
def bill_readers_prompts_without_prior_law_are_unchanged(t):
    """W1 C3b: a bill with no prior-law file of its own gets the prompt it got before: another bill's file in the same
    folder (FL-H-10-2020, and the twin FL-H-1-2021) is not read, the law section stays "(none)", and both prompts are
    the bytes they are with those files gone. (Text-fault hold, 2026-12-19: the bill shows a marked change, PL_OP_MARKED;
    an unmarked Tennessee amendment with only other bills' files is a text fault: another bill's file lifts no hold.)"""
    t0 = f'{t}/unmarked'; P, S, S5, T = cited_readers_fixture(t0, 'tn', TF_BILL, TF_AMEND)   # D38: the hold runs in tn, sc
    for other in ('TN-HB-10-2020', 'TN-HB-1-2021'): prior_law_file(S, 'tn', other, 'T.C.A. 39-17-1351', f'OTHER-BILL-PRIOR {other}')
    p, D = cited_prompts(t0, P, T, S)
    assert not os.path.exists(f'{D}/{TF_BILL}/reader-1.md') and os.path.exists(f'{D}/{TF_BILL}/text-fault.json'), ('another bill\'s prior law lifted the hold', p.stderr)
    t = f'{t}/marked'; P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, PL_OP_MARKED)
    p, D = cited_prompts(t, P, T, S)
    before = {n: open(f'{D}/{CR_FL_BILL}/reader-{n}.md').read() for n in (1, 2)}
    for other in ('FL-H-10-2020', 'FL-H-1-2021'): prior_law_file(S, 'fl', other, 's. 790.06, F.S.', f'OTHER-BILL-PRIOR {other}')
    shutil.rmtree(D); p, D = cited_prompts(t, P, T, S)
    for n in (1, 2):
        now = open(f'{D}/{CR_FL_BILL}/reader-{n}.md').read()
        assert 'OTHER-BILL-PRIOR' not in now and cited_section(now).strip().endswith('\n\n(none)'), (n, cited_section(now)[-400:])
        assert now == before[n], (n, 'the prompt of a bill with no prior law changed')


@check
def bill_readers_prompts_show_a_section_once_prior_law_first(t):
    """W1 C3b: a cited-law need whose section a prior-law file quotes is shown once, from the prior-law file, and says
    so (TN-SB-1812-2023 deletes 39-17-1366(h); its file quotes it; the cited-law lookup had a dead end). A section the
    header lists only as not on file ("partial: ... not on file", TN-HB-40-2017) keeps its "not found" line."""
    bill, date = 'TN-SB-1-2023', '2023-01-20'
    nf = '— not found: no wording proven to be from before this bill is on file.'
    for tag, section, shown in (('covered', 'T.C.A. 39-17-1307(g) and 39-17-1366(h)', True),
                                ('partial', 'T.C.A. 39-17-1307(g) (partial: 39-17-1366(h) not on file)', False)):
        P, S, S5, T = cited_readers_fixture(f'{t}/{tag}', 'tn', bill, CL_FORMS['tn'][bill], date=date)
        cited_dead_end(S, 'tn:39-17-1366', bill, date)
        prior_law_file(S, 'tn', bill, section, 'PRIOR-1366H-SENTINEL', as_of=date, name='39-17-1366h')
        p, D = cited_prompts(f'{t}/{tag}', P, T, S)
        sec = cited_section(open(f'{D}/{bill}/reader-1.md').read())
        assert 'PRIOR-1366H-SENTINEL' in sec and f'- {section} — PRIOR LAW' in sec, (tag, sec[-700:])
        assert ('shown above as prior law' in sec) == shown and (nf in sec) == (not shown), (tag, 'shown once, prior law first', sec[-700:])
        assert sec.index('PRIOR LAW') < sec.index('39-17-1366(h), subsection (h)'), (tag, 'the prior law comes first', sec[-700:])

# ---- text faults: "cannot read the change" (ruling gun-policy.s5-unshown-change-prior-law, 2026-12-19) ----
# The action-line hold for a bill with no status row runs only in TEXT_FAULT_STATES (tn, sc: head decision D38), so these
# fixtures are Tennessee and South Carolina bills; status rows hold in every state.
TF_BILL, TF_SC = 'TN-HB-1-2020', 'SC-H-1-2020'
TF_AMEND = ('SECTION 1. Tennessee Code Annotated, Section 39-17-1351(b), is amended by deleting the subsection and substituting: '
            '(b) A permit costs one hundred dollars.')
TF_AMEND_MARKED = ('SECTION 1. Tennessee Code Annotated, Section 39-17-1351(b), is amended to read: (b) A permit costs '
                   '[-fifty-] {+one hundred+} dollars.')
TF_ADDS = ('SECTION 1. Tennessee Code Annotated, Title 39, Chapter 17, Part 13, is amended by adding the following as a new section: '
           '39-17-1370. A waiting period of three days applies.')
TF_SC_ADDS = ('SECTION 1. Chapter 31, Title 23 of the 1976 Code is amended by adding: "Article 2 Background Checks Section 23-31-70. '
              'A check is required for every sale."')
TF_SUBSECTION = ('SECTION 1. Tennessee Code Annotated, Section 39-17-1366(j), is amended by adding the following as a new subdivision: '
                 '(3) The department shall charge a renewal fee of fifty dollars ($50.00).')
TF_REPEAL = 'SECTION 1. Tennessee Code Annotated, Section 39-17-1313, is amended by deleting the section in its entirety.'
TF_GA_CONFLICT = ' SECTION 2. All laws and parts of laws in conflict with this Act are repealed.'


def tf_state(D, b):
    """('held', reason) when prompts wrote <D>/<b>/text-fault.json and no reader prompt, ('read', '') when it wrote both
    reader prompts and no text-fault.json, else ('mixed', what is there)."""
    has = {f: os.path.exists(f'{D}/{b}/{f}') for f in ('reader-1.md', 'reader-2.md', 'text-fault.json')}
    if has['text-fault.json'] and not has['reader-1.md'] and not has['reader-2.md']:
        return 'held', json.load(open(f'{D}/{b}/text-fault.json'))['reason']
    if has['reader-1.md'] and has['reader-2.md'] and not has['text-fault.json']: return 'read', ''
    return 'mixed', str(has)


def tf_go(t, text, bill=TF_BILL, status=None, prior=None, ok=True):
    """prompts on one flagged bill of its state; (run, out dir, store). status: a prior-law-status.tsv row (status,
    reason); prior: a prior-law file body beside the instrument."""
    xx = bill[:2].lower()
    if not os.path.exists(t):
        P, S, S5, T = cited_readers_fixture(t, xx, bill, text)
        open(f'{t}/ctx.json', 'w').write(json.dumps([P, S, S5, T]))
    P, S, S5, T = json.load(open(f'{t}/ctx.json'))
    if status: open(f'{S}/prior-law-status.tsv', 'w').write(f'# note\nbill\tstatus\treason\n{bill}\t{status[0]}\t{status[1]}\n')
    if prior: prior_law_file(S, xx, bill, 'T.C.A. 39-17-1351', prior, name='39-17-1351')
    p, D = cited_prompts(t, P, T, S, ok=ok)
    return p, D, S


@check
def text_fault_holds_an_unshown_amendment_until_its_prior_law_is_on_file(t):
    """Ruling gun-policy.s5-unshown-change-prior-law: "until [the prior law] is on file the bill is a text fault, held as
    'cannot read the change', never decided by readers". A Tennessee bill that swaps a subsection, whose prompt shows no
    change marks and no prior law, gets no reader prompt: text-fault.json with the reason, a TEXT FAULT line, no job.
    Its prior-law file beside the instrument lifts the hold (prompts written, text-fault.json removed); taking the file
    away holds it again and removes the prompts of the read run. The same bill with a marked change is read."""
    p, D, S = tf_go(t, TF_AMEND)
    st, why = tf_state(D, TF_BILL)
    assert st == 'held' and why.startswith('cannot read the change:') and 'changes existing law' in why and 'is amended by deleting' in why, (st, why, p.stderr)
    assert f'TEXT FAULT {TF_BILL}: cannot read the change' in p.stderr and f'read-{TF_BILL}-' not in open(f'{D}/jobs.tsv').read(), p.stderr
    p, D, S = tf_go(t, TF_AMEND, prior='PRIOR-START (b) A permit costs fifty dollars. PRIOR-END')
    assert tf_state(D, TF_BILL) == ('read', '') and 'TEXT FAULT' not in p.stderr, (tf_state(D, TF_BILL), p.stderr)
    for f in glob.glob(f'{S}/instruments/state-tn/{TF_BILL}.prior-law.*.txt'): os.remove(f)
    p, D, S = tf_go(t, TF_AMEND)
    assert tf_state(D, TF_BILL)[0] == 'held', ('the prompts of the read run are left beside the hold', tf_state(D, TF_BILL))
    p, D, S = tf_go(f'{t}/marked', TF_AMEND_MARKED)
    assert tf_state(D, TF_BILL) == ('read', ''), ('a marked change is shown: read', tf_state(D, TF_BILL))


@check
def text_fault_holds_an_amendment_with_a_printed_line_number(t):
    """Review of #2324 (4): a PDF copy prints a line number between words ("is 5 amended", ND-HB-1326-2025): the line is
    still an action line, so a Tennessee bill so printed, with no marks, prior law or status row, is held."""
    p, D, S = tf_go(t, TF_AMEND.replace('is amended by', 'is 5 amended by'))
    st, why = tf_state(D, TF_BILL)
    assert st == 'held' and 'changes existing law' in why, (st, why, p.stderr[-400:])


@check
def text_fault_reads_a_bill_that_only_adds_new_sections(t):
    """text_fault's rule for a bill with no status row (tn, sc): a bill whose action lines only add NEW sections or larger
    units prints them whole and is read (Tennessee "adding the following as a new section"; South Carolina's "is amended
    by adding:" an Article heading; W1-C3 called all such bills not-needed). One that adds a new subdivision INSIDE an
    existing section is held: whether TN-HB-1018-2022's "(3) The department shall charge a renewal fee of fifty
    dollars" raises a fee or sets a first one depends on the old (j) (Chris's answer moved from rung 4 to rung 3 once it
    was on file)."""
    for tag, text, bill, want in (('tn-section', TF_ADDS, TF_BILL, 'read'), ('sc-article', TF_SC_ADDS, TF_SC, 'read'),
                                  ('subdivision', TF_SUBSECTION, TF_BILL, 'held')):
        p, D, S = tf_go(f'{t}/{tag}', text, bill)
        assert tf_state(D, bill)[0] == want, (tag, want, tf_state(D, bill), p.stderr[-500:])


@check
def text_fault_needs_a_line_that_names_what_it_acts_on(t):
    """Review of #2324 (1, 3): an action line names the unit it amends or repeals. A closing "All laws and parts of laws
    in conflict with this Act are repealed" (Georgia) names none, nor does the bill's own new text "may be amended" or
    "shall not be repealed" (SC-H-5202-2017, HI-SB-1-2023), nor "the fee schedule is amended each year": a bill that
    only adds a section and says so is read. A
    repeal one year after a date is still a repeal (the sunset test needs a word boundary after "on")."""
    for tag, text, bill in (('conflict', TF_ADDS + TF_GA_CONFLICT, TF_BILL),
                            ('may-be-amended', TF_SC_ADDS[:-1] + ' The rights in Section 23-31-70 may be amended only by an act."', TF_SC),
                            ('shall-not', TF_ADDS + ' Section 39-17-1370 shall not be repealed by implication.', TF_BILL),
                            ('unnamed-amend', TF_ADDS + ' The fee schedule is amended each year by the department.', TF_BILL)):
        p, D, S = tf_go(f'{t}/{tag}', text, bill)
        assert tf_state(D, bill) == ('read', ''), (tag, tf_state(D, bill), p.stderr[-400:])
    br = _load_tool('bill_readers')
    got = br.change_actions('SECTION 3. Section 1-2-3 is repealed one year after the effective date of this act.')
    assert [k for k, _ in got] == ['remove'], ('"one year after" is no sunset', got)


@check
def a_read_tennessee_extract_gets_the_old_law_note(t):
    """Head decision D39 (2026-12-19): 95 TN/SC bills stored only as an extract ("(replaced)", "amends ...", no "is
    amended" line) are read, because the action-line rule finds nothing to hold; the round-2 note went only to bills
    outside TEXT_FAULT_STATES, so they were read with no word that the change and the old law are not shown
    (TN-HB-2757-2017). Any bill that is read with no marks, no prior law and no not-needed status gets the note, in
    every state; a not-needed bill does not."""
    br = _load_tool('bill_readers')
    ext = 'Summary: the bill (replaced) the handgun carry permit fee provisions of present law with a new schedule.'
    assert not br.change_actions(ext), ('the tamper premise: no action line in the extract', br.change_actions(ext))
    p, D, S = tf_go(t, ext, TF_BILL)
    assert tf_state(D, TF_BILL) == ('read', ''), (tf_state(D, TF_BILL), p.stderr[-400:])
    assert open(f'{D}/{TF_BILL}/reader-1.md').read().count(br.NO_OLD_LAW_NOTE) == 1, 'a read TN extract gets the note once'
    p, D, S = tf_go(f'{t}/nn', ext, TF_BILL, status=('not-needed', 'the bill only adds new text'))
    assert br.NO_OLD_LAW_NOTE not in open(f'{D}/{TF_BILL}/reader-1.md').read(), 'a not-needed bill gets no note'


@check
def text_fault_second_review_fixes(t):
    """Second review of #2324: (1) a bill read because the cited-law block quotes every removed law (text_fault rule 4)
    was still told the old law is not on file, contradicting the law block below; (2) a curator's negation, "neither is
    amended" (TN-HB-2331-2011), was read as an action line and held the bill; (3) a bare section number,
    "2-7-112(c)(1), is amended by inserting ..." (TN-HB-1316-2025), named no unit and the line was missed."""
    br = _load_tool('bill_readers')
    os.makedirs(t)
    assert br.old_law_note({}, 'SC-H-1-2020', 'no marks here', f'{t}/x.json', {}, {'needs': 3, 'shown': 3}) == '', 'law shown in full: no note'
    assert br.old_law_note({}, 'SC-H-1-2020', 'no marks here', f'{t}/x.json', {}, {'needs': 3, 'shown': 2}) == br.NO_OLD_LAW_NOTE, 'control: law not all shown'
    neg = '(other) note: Caption names Sections 2-7-112 and 55-50-336 but neither is amended in the saved text'
    assert not br.change_actions(neg), ('a negation is no action line', br.change_actions(neg))
    bare = '(quote) 2-7-112(c)(1), is amended by inserting the language "physical" immediately preceding the word "address".'
    assert [k for k, _ in br.change_actions(bare)] == ['change'], ('a bare section number names the unit', br.change_actions(bare))


@check
def text_fault_reads_an_unverified_state_with_the_old_law_note(t):
    """Head decision D38: outside TEXT_FAULT_STATES the action-line grammar is not verified, so a bill with no status row,
    no marks and no prior law is read, and its whole-bill heading says the old law is not on file and a change the text
    cannot show is answered cannot-read (NO_OLD_LAW_NOTE, once, beside full_copy's own "shows no change marks"). A
    marked bill of that state, and a held Tennessee bill, get no such line; a status row still holds in any state."""
    br = _load_tool('bill_readers')
    p, D, S = tf_go(t, PL_OP, CR_FL_BILL)
    assert tf_state(D, CR_FL_BILL) == ('read', ''), (tf_state(D, CR_FL_BILL), p.stderr[-400:])
    one = open(f'{D}/{CR_FL_BILL}/reader-1.md').read()
    assert one.count(br.NO_OLD_LAW_NOTE) == 1 and open(f'{D}/{CR_FL_BILL}/reader-2.md').read().count(br.NO_OLD_LAW_NOTE) == 1, one[-1500:]
    p, D, S = tf_go(f'{t}/marked', PL_OP_MARKED, CR_FL_BILL)
    assert br.NO_OLD_LAW_NOTE not in open(f'{D}/{CR_FL_BILL}/reader-1.md').read(), 'a marked bill gets no note'
    p, D, S = tf_go(f'{t}/status', PL_OP, CR_FL_BILL, status=('not-found', 's. 790.06 NF'))
    assert tf_state(D, CR_FL_BILL)[0] == 'held', ('a status row holds in any state', tf_state(D, CR_FL_BILL))


@check
def text_fault_reads_an_own_style_copy(t):
    """D27: a copy that marks changes in its own printed style (CAPITALS and [brackets], its legend quoted) shows the
    change, so a Tennessee amendment with such a copy and no prior law is read, not held; without the legend it is held."""
    P, S, S5, T = cited_readers_fixture(t, 'tn', TF_BILL, TF_AMEND)
    os.makedirs(f'{t}/copies'); c = f'{t}/copies/{TF_BILL}.enrolled.txt'
    open(c, 'w').write('EXPLANATION: CAPITALS INDICATE MATTER ADDED TO EXISTING LAW.\n[Brackets] indicate matter deleted from existing law.\n\n'
                       'SECTION 1. Tennessee Code Annotated, Section 39-17-1351(b), is amended to read: (b) A permit costs [fifty] ONE HUNDRED dollars.\n')
    f = f'{S}/instruments/state-tn/{TF_BILL}.json'; d = json.load(open(f)); d['provenance'] = {'saved_copy': {'path': c}}; json.dump(d, open(f, 'w'))
    p, D = cited_prompts(t, P, T, S)
    assert tf_state(D, TF_BILL) == ('read', ''), (tf_state(D, TF_BILL), p.stderr[-500:])
    assert 'Legend printed in this copy: "CAPITALS INDICATE MATTER ADDED TO EXISTING LAW."' in open(f'{D}/{TF_BILL}/reader-1.md').read()
    os.remove(c); open(c, 'w').write('SECTION 1. Tennessee Code Annotated, Section 39-17-1351(b), is amended to read: (b) A permit costs one hundred dollars.\n')
    p, D = cited_prompts(t, P, T, S)
    assert tf_state(D, TF_BILL)[0] == 'held', ('control: the same copy without its legend shows nothing', tf_state(D, TF_BILL))


@check
def text_fault_holds_an_unshown_repeal(t):
    """A bill whose only change deletes a section shows the removed law only through the cited-law block: with a version
    that covers its date the law is quoted and the bill is read (ME-LD-598-2017, 2026-12-19); with only a dead end ("not
    found") it is a text fault."""
    P, S, S5, T = cited_readers_fixture(t, 'tn', TF_BILL, TF_REPEAL)
    cited_dead_end(S, 'tn:39-17-1313', TF_BILL, CR_FL_DATE)
    p, D = cited_prompts(t, P, T, S)
    st, why = tf_state(D, TF_BILL)
    assert st == 'held' and 'in its entirety' in why, (st, why, p.stderr[-500:])
    t2 = f'{t}/found'; P, S, S5, T = cited_readers_fixture(t2, 'tn', TF_BILL, TF_REPEAL)
    cited_law_file(S, 'state:tn', 'tn:39-17-1313', 'TCA 39-17-1313', [cited_version()], [])
    p, D = cited_prompts(t2, P, T, S)
    assert tf_state(D, TF_BILL) == ('read', ''), ('the removed law is quoted: read', tf_state(D, TF_BILL), p.stderr[-500:])


@check
def text_fault_follows_the_prior_law_status_row(t):
    """<store>/prior-law-status.tsv decides before the action lines: `not-needed` reads an amending bill; `not-found`
    holds a bill that only adds a section, the reason quoting the row; `partial` with a prior-law file reads it unless the
    reason starts "deciding part not on file" (head decision D37: the three TN partial bills are read); a status not in
    the list stops the run (exit 2)."""
    p, D, S = tf_go(f'{t}/nn', TF_AMEND, status=('not-needed', 'the bill only adds words')); assert tf_state(D, TF_BILL)[0] == 'read', (tf_state(D, TF_BILL), p.stderr)
    p, D, S = tf_go(f'{t}/nf', TF_ADDS, status=('not-found', 's. 39-17-1370 NF-SENTINEL'))
    st, why = tf_state(D, TF_BILL); assert st == 'held' and 'not-found: s. 39-17-1370 NF-SENTINEL' in why, (st, why, p.stderr)
    p, D, S = tf_go(f'{t}/pa', TF_AMEND, status=('partial', 'saved: (1); not on file: (2)'), prior='Old words.'); assert tf_state(D, TF_BILL)[0] == 'read', tf_state(D, TF_BILL)
    p, D, S = tf_go(f'{t}/pd', TF_AMEND, status=('partial', 'deciding part not on file: (2)'), prior='Old words.')
    st, why = tf_state(D, TF_BILL); assert st == 'held' and 'lacks the part that decides' in why, (st, why)
    p, D, S = tf_go(f'{t}/bad', TF_AMEND, status=('maybe', 'x'), ok=False)
    assert p.returncode == 2 and 'status must be one of' in p.stderr and not os.path.exists(D), (p.returncode, p.stderr)


@check
def prior_law_status_matches_the_files(t):
    """The store's prior-law-status.tsv agrees with its prior-law files: every `saved` or `partial` row has a
    `<bill>.prior-law.*.txt` beside the instrument, and every file's bill has a saved or partial row. Positive control on
    a copy: a saved row with no file, a file with no row and a file whose row says not-found are each reported."""
    br = _load_tool('bill_readers')
    real = os.path.normpath(os.path.join(HERE, '..', '..', 'data', 'source-store'))
    assert os.path.exists(f'{real}/prior-law-status.tsv'), 'the store has no prior-law-status.tsv'
    assert br.prior_status_problems(real) == [], br.prior_status_problems(real)
    S = f'{t}/store'; os.makedirs(f'{S}/instruments/state-xx')
    for b in ('XX-HB-2-2025', 'XX-HB-3-2025'): open(f'{S}/instruments/state-xx/{b}.prior-law.1.txt', 'w').write('# x\n\nOld.\n')
    open(f'{S}/prior-law-status.tsv', 'w').write('bill\tstatus\treason\nXX-HB-1-2025\tsaved\tr\nXX-HB-3-2025\tnot-found\tr\n')
    got = br.prior_status_problems(S)
    assert got == ['XX-HB-1-2025: status saved but no prior-law file beside its instrument', 'XX-HB-2-2025: 1 prior-law file(s) but no row in prior-law-status.tsv',
                   'XX-HB-3-2025: 1 prior-law file(s) but its row says not-found'], got


def tf_status(S, rows):
    open(f'{S}/prior-law-status.tsv', 'w').write('bill\tstatus\treason\n' + ''.join(f'{b}\t{s}\t{r}\n' for b, s, r in rows))


@check
def checker_holds_a_text_fault_at_g0_and_never_sends_it(t):
    """decide holds a bill prompts wrote text-fault.json for (here: its status row says not-found) at G0, kind text-fault,
    with the reason, even when its folder holds two agreeing reader files from an earlier run; the third model is not
    asked; apply files it as a fault and the flag stays. Control: the same bill with its prior law saved is decided and
    applied (all four gates)."""
    for tag in ('held', 'prior'):
        P, S, S5, T, R, RD = checker_fixture(f'{t}/{tag}', ('XX-HB-2-2025',))
        if tag == 'prior':
            prior_law_file(S, 'xx', 'XX-HB-2-2025', 's. 12-3', 'The waiting period is one day.', name='12-3')
            tf_status(S, [('XX-HB-2-2025', 'saved', 's. 12-3')])
        else: tf_status(S, [('XX-HB-2-2025', 'not-found', 's. 12-3 not found')])
        D = f'{t}/{tag}/run'; both(D, 'XX-HB-2-2025', 'rung 3', 'The waiting period is three days')
        st = OrStub([{'bill': 'XX-HB-2-2025', 'answer': 'rung 3'}])
        try: p = checker_go(f'{t}/{tag}', P, T, D, S, st)
        finally: st.close()
        assert p.returncode == 0, (tag, p.stdout, p.stderr)
        dec, row = decisions(D)['XX-HB-2-2025'], json.load(open(T))['bills']['XX-HB-2-2025']
        if tag == 'prior':
            assert dec['result'] == 'apply' and row.get('settled_by') == 'checker' and len(st.bodies) == 1, (dec, row)
            continue
        assert (dec['result'], dec['held_by'], dec['g0']['kind'], dec['answer']) == ('hold', 'G0', 'text-fault', None), dec
        assert dec['why'].startswith('cannot read the change:') and st.bodies == [], (dec['why'], len(st.bodies))
        assert row['flag'] and row['checker']['held'] == 'G0' and not row.get('settled_by'), row
        assert 'held XX-HB-2-2025 at G0' in p.stdout and '(fault)' in p.stdout and '1 text fault(s) held at G0' in p.stdout, p.stdout


@check
def panel_never_takes_a_text_fault(t):
    """The panel decides abstain and split holds (spec 2026-12-18); a text fault is never sent: its reader files say
    ask-chris and rung 3 (an abstain the panel would take), yet decide holds it as text-fault, not due, and `panel
    prepare` asks no model about it and writes no judge prompt, even with a stray reader-1.md in its folder. Control: the
    same answers on a bill that is no text fault are an abstain the panel takes."""
    P, S, S5, T, R, RD = checker_fixture(t, ('XX-HB-2-2025', 'XX-HB-6-2025'))
    tf_status(S, [('XX-HB-2-2025', 'not-found', 's. 12-3 not found')])
    D = f'{t}/run'
    for b in ('XX-HB-2-2025', 'XX-HB-6-2025'):
        reader_answer(D, b, 1, 'ask-chris', '', reasoning='The old law is not shown.'); reader_answer(D, b, 2, 'rung 3', 'q', reasoning='r')
    st = OrStub([])
    try: p = checker_go(t, P, T, D, S, st, apply=False)
    finally: st.close()
    dec = decisions(D)
    assert dec['XX-HB-2-2025']['g0']['kind'] == 'text-fault' and dec['XX-HB-2-2025']['g0']['panel'] is None, dec['XX-HB-2-2025']
    assert dec['XX-HB-6-2025']['g0']['kind'] == 'abstain' and dec['XX-HB-6-2025']['g0']['panel'] == 'due', ('control', dec['XX-HB-6-2025'])
    open(f'{D}/XX-HB-2-2025/reader-1.md', 'w').write(open(f'{D}/XX-HB-6-2025/reader-1.md').read())   # a stray prompt: the kind alone must keep it out
    st = OrStub([{'answer': 'rung 2', 'reasoning': 'm'}])
    try: q = panel_go(P, D, S, st, 'prepare', '--decision-models', 'deepseek/a')
    finally: st.close()
    assert q.returncode == 0 and len(st.bodies) == 1 and 'XX-HB-2-2025' not in json.dumps(st.bodies), (q.stdout, q.stderr, len(st.bodies))
    jobs = open(f'{D}/panel/jobs.tsv').read()
    assert 'XX-HB-2-2025' not in jobs and 'XX-HB-6-2025' in jobs and not os.path.exists(f'{D}/panel/XX-HB-2-2025'), jobs


CL_KY = ('The following KRS section is repealed: 237.115 Construction of KRS 237.110 -- Prohibition by local government units of '
         'carrying concealed deadly weapons in governmental buildings -- Restriction on criminal penalties.')
CL_FORMS = {   # state: {bill: operative text}; every form the measured gun-policy bills use (spec "Measured on the store")
    'fl': {'FL-H-1-2020': 'Section 790.33, Florida Statutes, is repealed.',
           'FL-H-2-2022': 'Section 1 (s. 870.044, F.S.): Section 870.044, Florida Statutes, is repealed.'},
    'tn': {'TN-SB-1-2023': 'SECTION 4 (TCA 39-17-1366(h)): Tennessee Code Annotated, Section 39-17-1366(h), is amended by deleting the subsection in its entirety.'},
    'me': {'ME-LD-1-2017': 'Sec. 1 (25 MRSA §2003-A): repealed.'},
    'oh': {'OH-SB-1-2023': 'Section 1 (R.C. 9.68): That section 9.68 of the Revised Code is hereby repealed.'},
    'mn': {'MN-HF-1-2021': 'Section 2 (Minn. Stat. 624.712): Minnesota Statutes 2020, section 624.712, is repealed.'},
    'or': {'OR-HB-1-2025': 'SECTION 1 (repeal): ORS 166.377, 166.390 and 166.392 are repealed.'},
    'ky': {'KY-HB-1-2020': 'Section 1 (repeal of KRS 237.115): ' + CL_KY},
    'sc': {'SC-S-1-2025': 'Section 1: Act 111 of 2024 is repealed.'},
    # a clause that only describes the section before it is repealed is not new words (MS-HB-912-2023, measured 2026-12-15)
    'ms': {'MS-HB-1-2023': 'Section 7 (repeal, Miss. Code § 97-37-31): Section 97-37-31, Mississippi Code of 1972, which creates the misdemeanor '
                           'offense of making, manufacturing, selling or possessing a device that will muffle the report of a firearm by a person not '
                           'authorized to do such under federal law, is repealed.'},
}
CL_WANT = {'FL-H-1-2020': [('fl:790.33', 'section', 'repeal')], 'FL-H-2-2022': [('fl:870.044', 'section', 'repeal')],
           'TN-SB-1-2023': [('tn:39-17-1366', 'subsection (h)', 'delete-entire')], 'ME-LD-1-2017': [('me:25-2003-A', 'section', 'repeal')],
           'OH-SB-1-2023': [('oh:9.68', 'section', 'repeal')], 'MN-HF-1-2021': [('mn:624.712', 'section', 'repeal')],
           'OR-HB-1-2025': [('or:166.377', 'section', 'repeal'), ('or:166.390', 'section', 'repeal'), ('or:166.392', 'section', 'repeal')],
           'KY-HB-1-2020': [('ky:237.115', 'section', 'repeal')], 'SC-S-1-2025': [('sc:act-111-2024', 'act', 'act-repeal')],
           'MS-HB-1-2023': [('ms:97-37-31', 'section', 'repeal')]}
CL_COLS = ['bill', 'scope', 'citation_key', 'citation', 'unit', 'kind', 'bill_date']


def cited_fixture(t, xx, bills):
    """A store with instruments/state-<xx>/<bill>.json and bill-table-<xx>.json listing the bills (none flagged)."""
    os.makedirs(f'{t}/store/instruments/state-{xx}', exist_ok=True)
    for b, text in bills.items(): json.dump({'title': b, 'operative_text': text}, open(f'{t}/store/instruments/state-{xx}/{b}.json', 'w'))
    T = f'{t}/bill-table-{xx}.json'
    json.dump({'topic_key': 'tp', 'bills': {b: {'rung': None, 'flag': ''} for b in bills}}, open(T, 'w'))
    return f'{t}/store', T


def cited_needs(t, xx, bills, *extra, out='needs.tsv'):
    """Run `cited_law.py needs --all` on the fixture; returns (rows, the run)."""
    S, T = cited_fixture(t, xx, bills)
    p = run('cited_law.py', 'needs', '--table', T, '--all', '--store', S, '--out', f'{t}/{out}', *extra)
    lines = open(f'{t}/{out}').read().splitlines()
    assert lines and lines[0].split('\t') == CL_COLS, ('the TSV header', lines[:1])
    return [dict(zip(CL_COLS, l.split('\t'))) for l in lines[1:]], p


def cited_law_module():
    sys.path.insert(0, TOOLS); import importlib; m = importlib.import_module('cited_law'); importlib.reload(m); sys.path.remove(TOOLS)
    return m


@check
def cited_law_needs_reads_each_states_form(t):
    """Spec 2026-12-15 step 1: a section that repeals, or deletes in its entirety, a cited unit and carries no new words
    is one need per cited section, keyed `<state>:<section>` (a deleted subsection keys to its section; the unit keeps
    the subsection for the label). One fixture bill for each form the measured gun-policy bills use."""
    got, unparsed = {}, []
    for xx, bills in CL_FORMS.items():
        rows, p = cited_needs(f'{t}/{xx}', xx, bills)
        assert p.returncode == 0, (xx, p.returncode, p.stderr)
        unparsed += [l for l in p.stderr.splitlines() if l.startswith('UNPARSED ')]
        for r in rows:
            assert r['scope'] == f'state:{xx}' and r['citation'].strip(), r
            got.setdefault(r['bill'], []).append((r['citation_key'], r['unit'], r['kind']))
    wrong = [(b, sorted(got.get(b, [])), want) for b, want in CL_WANT.items() if sorted(got.get(b, [])) != want]
    assert not wrong, '\n'.join(f'{b}: got {g}, want {w}' for b, g, w in wrong)   # every form that fails, not the first
    assert set(got) == set(CL_WANT), sorted(set(got) ^ set(CL_WANT))
    assert not unparsed, unparsed
    cl = cited_law_module()
    for xx, raw, key in [('fl', 's. 790.33, F.S.', 'fl:790.33'), ('tn', 'Tennessee Code Annotated, Section 39-17-1313', 'tn:39-17-1313'),
                         ('me', '25 MRSA §2003-A', 'me:25-2003-A'), ('oh', 'section 9.68 of the Revised Code', 'oh:9.68'),
                         ('mn', 'Minnesota Statutes 2020, section 624.712', 'mn:624.712'), ('or', 'ORS 166.377', 'or:166.377'),
                         ('ky', 'KRS 237.115', 'ky:237.115'), ('ut', 'Section 53-5-703', 'ut:53-5-703'),
                         ('sc', 'Section 16-23-420 of the 1976 Code', 'sc:16-23-420'), ('sc', 'Act 111 of 2024', 'sc:act-111-2024'),
                         ('wa', 'RCW 9.41.290', 'wa:9.41.290'), ('ca', 'Section 12021.5 of the Penal Code', 'ca:penal-12021.5'),
                         ('us', '18 U.S.C. 922', 'us:18-922')]:
        assert cl.citation_key(xx, raw) == key, (xx, raw, cl.citation_key(xx, raw), key)


@check
def cited_law_needs_skips_a_section_with_new_words(t):
    """A repeal followed by new words is not a need: the bill shows its own direction. The rule is the spec's: 200
    characters or more after the citation. `--audit` prints every section scanned, this one as a MISS."""
    new = ('A county or municipality may adopt an ordinance that regulates the sale of firearms within its limits, '
           'provided that the ordinance is consistent with the constitution of this state and is posted at every '
           'entrance of a building it covers. Any such ordinance must be filed with the Department of State within '
           'thirty days of adoption and is void if it is not so filed. The department shall keep a list of them.')
    assert len(new) >= 400, len(new)
    rows, p = cited_needs(t, 'fl', {'FL-H-5-2020': 'Section 790.33, Florida Statutes, is repealed. ' + new,
                                    'FL-H-6-2020': 'Section 790.33, Florida Statutes, is repealed.'}, '--audit')
    assert [r['bill'] for r in rows] == ['FL-H-6-2020'], rows
    audit = [l for l in (p.stdout + p.stderr).splitlines() if l.startswith(('HIT ', 'MISS '))]
    assert 'MISS FL-H-5-2020 ' + ('Section 790.33, Florida Statutes, is repealed. ' + new)[:120] in audit, audit
    assert 'HIT FL-H-6-2020 Section 790.33, Florida Statutes, is repealed.' in audit, audit
    assert len(audit) == 2, ('one line per section scanned', audit)


@check
def cited_law_needs_prints_unparsed(t):
    """A section that removes something but whose citation no grammar parses is printed `UNPARSED <bill> <text>`, never
    dropped, and gives no need."""
    rows, p = cited_needs(t, 'zz', {'ZZ-HB-1-2025': 'Chapter 70-3 of the Code is repealed.', 'ZZ-HB-2-2025': 'A permit is not required.'})
    assert rows == [] and p.returncode == 0, rows
    un = [l for l in p.stderr.splitlines() if l.startswith('UNPARSED ')]
    assert un == ['UNPARSED ZZ-HB-1-2025 Chapter 70-3 of the Code is repealed.'], p.stderr


@check
def cited_law_needs_one_key_for_two_forms(t):
    """Review Focus 3: "s. 790.33, F.S." and "Section 790.33, Florida Statutes" are one section, so one citation_key and one
    lookup, not two."""
    rows, p = cited_needs(t, 'fl', {'FL-H-7-2021': 'Section 1. s. 790.33, F.S., is repealed.',
                                    'FL-H-8-2021': 'Section 1. Section 790.33, Florida Statutes, is repealed.'})
    assert sorted((r['bill'], r['citation_key']) for r in rows) == [('FL-H-7-2021', 'fl:790.33'), ('FL-H-8-2021', 'fl:790.33')], rows
    assert rows[0]['citation'] != rows[1]['citation'], ('the two forms really differ', rows)
    cl = cited_law_module()
    assert cl.citation_key('fl', 's. 790.33, F.S.') == cl.citation_key('fl', 'Section 790.33, Florida Statutes') == 'fl:790.33'


@check
def cited_law_needs_no_date_is_said(t):
    """bill_date comes from a structured field only. A bill with no dataset file and no --dates row has an empty
    bill_date and is printed `NO DATE <bill>` (step 3 refuses it), never guessed."""
    rows, p = cited_needs(t, 'fl', {'FL-H-9-2020': 'Section 790.33, Florida Statutes, is repealed.'}, '--ds', f'{t}/no-ds')
    assert [(r['bill'], r['bill_date']) for r in rows] == [('FL-H-9-2020', '')], rows
    assert 'NO DATE FL-H-9-2020' in p.stderr.splitlines(), p.stderr


@check
def cited_law_needs_dates_from_dataset(t):
    """bill_date is the earliest texts[].date of the bill's LegiScan dataset file, the dataset bill mapped to our id as
    bill_skeletons.py builds it (type, number, session year_start, -S<special>): the same bill number in another
    session is not this bill. With no dataset file, the --dates TSV (bill, date, source) gives it."""
    ds = f'{t}/ds'
    for sid, folder, year, dates in ((1700, '2020-Regular', 2020, ['2019-12-02', '2019-08-16']), (1650, '2019-Regular', 2019, ['2018-11-01'])):
        os.makedirs(f'{ds}/FL-{sid}/FL/{folder}/bill')
        json.dump({'bill': {'bill_number': 'H6009', 'session': {'year_start': year, 'year_end': year, 'special': 0},
                            'texts': [{'date': d, 'type': 'Introduced'} for d in dates]}}, open(f'{ds}/FL-{sid}/FL/{folder}/bill/H6009.json', 'w'))
    open(f'{t}/dates.tsv', 'w').write('bill\tdate\tsource\nFL-H-77-2020\t2020-01-14\tOpen States version date\n')
    rows, p = cited_needs(t, 'fl', {'FL-H-6009-2020': 'Section 1 (s. 790.33, F.S.): Section 790.33, Florida Statutes, is repealed.',
                                    'FL-H-77-2020': 'Section 790.33, Florida Statutes, is repealed.'}, '--ds', ds, '--dates', f'{t}/dates.tsv')
    assert sorted((r['bill'], r['bill_date']) for r in rows) == [('FL-H-6009-2020', '2019-08-16'), ('FL-H-77-2020', '2020-01-14')], rows
    assert not [l for l in p.stderr.splitlines() if l.startswith('NO DATE ')], p.stderr
    cl = cited_law_module()
    assert cl.bill_date('FL-H-6009-2020', ds, None) == '2019-08-16' and cl.bill_date('FL-H-6009-2019', ds, None) == '2018-11-01'
    assert cl.bill_date('FL-H-6009-2021', ds, None) is None
    src = [l for l in p.stderr.splitlines() if l.startswith('DATE ')]
    assert sorted(src) == ['DATE FL-H-6009-2020 2019-08-16 texts', 'DATE FL-H-77-2020 2020-01-14 --dates'], ('the source of each date is said', src)


CL_FILL = ('A county or municipality may adopt an ordinance that regulates the sale of firearms within its limits '
           'provided that the ordinance is consistent with the constitution of this state and is posted at every '
           'entrance of a building it covers and any such ordinance must be filed with the Department of State within '
           'thirty days of adoption and is void if it is not so filed and the department shall keep a list of them')


@check
def cited_law_needs_bounds_a_which_clause(t):
    """Fix round 1, I1: a ", which ...," clause before the removal verb counts with the citation only when it is short
    (it describes the section, MS-HB-912-2023 at about 205 characters). A 400-character "which" clause is new words:
    the section is a MISS, not a need."""
    assert len(CL_FILL) >= 400, len(CL_FILL)
    rows, p = cited_needs(t, 'fl', {'FL-H-11-2020': 'Section 790.33, Florida Statutes, which provides that ' + CL_FILL + ', is repealed.'}, '--audit')
    assert rows == [], rows
    assert [l.split(' ')[0] for l in p.stdout.splitlines() if l.startswith(('HIT ', 'MISS '))] == ['MISS'], p.stdout


@check
def cited_law_needs_ties_each_citation_to_its_verb(t):
    """Fix round 1, I2: a citation is a need only when the verb that governs it removes it. In "790.33 is repealed, and
    790.335 is amended to read: ..." only 790.33 is a need; a section deleted in part and amended in part keeps its
    deletion (TN-SB-827-2023)."""
    rows, p = cited_needs(t, 'fl', {'FL-H-12-2020': 'Section 790.33, Florida Statutes, is repealed, and section 790.335, Florida Statutes, is amended '
                                                    'to read: 790.335 Prohibition. A person may not keep a list of gun owners.'})
    assert [(r['citation_key'], r['kind']) for r in rows] == [('fl:790.33', 'repeal')], rows
    rows, p = cited_needs(f'{t}/tn', 'tn', {'TN-SB-12-2023': 'SECTION 5 (TCA 39-17-1350): Tennessee Code Annotated Section 39-17-1350, is amended by '
                                                             'deleting subsection (c) in its entirety, and is further amended in subsections (a) and (g), '
                                                             'by deleting "subsection (c), federal law," and substituting instead "federal law".'})
    assert [(r['citation_key'], r['unit'], r['kind']) for r in rows] == [('tn:39-17-1350', 'subsection (c)', 'delete-entire')], rows


@check
def cited_law_needs_prints_a_session_law_beside_a_section(t):
    """Fix round 1, S1 (never dropped): a session law repealed beside a parsed section ("chapter 2011-109, Laws of
    Florida") prints the section UNPARSED as well as giving the section's need."""
    text = 'Section 790.33, Florida Statutes, and chapter 2011-109, Laws of Florida, are repealed.'
    rows, p = cited_needs(t, 'fl', {'FL-H-13-2020': text})
    assert [r['citation_key'] for r in rows] == ['fl:790.33'], rows
    assert [l for l in p.stderr.splitlines() if l.startswith('UNPARSED ')] == [f'UNPARSED FL-H-13-2020 {text}'], p.stderr


@check
def cited_law_needs_prints_a_long_unparsed_removal(t):
    """Fix round 1, S2 (never dropped): a removal section of 400 characters or more whose citation no grammar parses is
    printed `UNPARSED-LONG <bill> <first 200 characters>`, not passed over in silence."""
    text = 'Chapter 70-3 of the Code is repealed. ' + CL_FILL
    rows, p = cited_needs(t, 'zz', {'ZZ-HB-3-2025': text})
    assert rows == [], rows
    err = p.stderr.splitlines()
    assert [l for l in err if l.startswith('UNPARSED-LONG ')] == [f'UNPARSED-LONG ZZ-HB-3-2025 {text[:200]}'], p.stderr
    assert not [l for l in err if l.startswith('UNPARSED ')], p.stderr


@check
def cited_law_needs_dates_from_history_for_one_text(t):
    """Controller ruling R6: a dataset bill with exactly one text and no text date (our Open States conversions) is
    dated by the earliest history[].date (the introduced date of an as-filed text), said as `history-first-action`.
    Two or more texts with no text date stay NO DATE: which text the readers got is not known."""
    ds = f'{t}/ds'; os.makedirs(f'{ds}/FL-900001/FL/2020-Regular/bill')
    for num, texts in (('H100', [{'date': '', 'type': 'Introduced'}]), ('H200', [{'date': '', 'type': 'Introduced'}, {'date': '', 'type': 'Enrolled'}])):
        json.dump({'bill': {'bill_number': num, 'session': {'year_start': 2020, 'year_end': 2020, 'special': 0}, 'texts': texts,
                            'history': [{'date': '2020-01-14', 'action': 'Referred'}, {'date': '2020-01-10', 'action': 'Introduced'}, {'date': 'Jan 9', 'action': 'x'}]}},
                  open(f'{ds}/FL-900001/FL/2020-Regular/bill/{num}.json', 'w'))
    rows, p = cited_needs(t, 'fl', {'FL-H-100-2020': 'Section 790.33, Florida Statutes, is repealed.',
                                    'FL-H-200-2020': 'Section 790.33, Florida Statutes, is repealed.'}, '--ds', ds)
    assert sorted((r['bill'], r['bill_date']) for r in rows) == [('FL-H-100-2020', '2020-01-10'), ('FL-H-200-2020', '')], rows
    err = p.stderr.splitlines()
    assert 'DATE FL-H-100-2020 2020-01-10 history-first-action' in err and 'NO DATE FL-H-200-2020' in err, err


@check
def cited_law_needs_zero_date_is_no_date(t):
    """Task 7 live run: LegiScan writes "0000-00-00" for a text with no date (every Kentucky text, KY-HB-529-2020). It
    is no date: never the bill's date (it sorts before every edition and history line). A bill whose one text has it
    takes the history's first action (R6); a later real text date wins over it."""
    ds = f'{t}/ds'; os.makedirs(f'{ds}/KY-1664/KY/2020-Regular/bill')
    for num, texts in (('HB529', [{'date': '0000-00-00', 'type': 'Introduced'}]),
                       ('HB530', [{'date': '0000-00-00', 'type': 'Introduced'}, {'date': '2020-03-05', 'type': 'Amended'}])):
        json.dump({'bill': {'bill_number': num, 'session': {'year_start': 2020, 'year_end': 2020, 'special': 0}, 'texts': texts,
                            'history': [{'date': '2020-03-02', 'action': 'to State Government (H)'}, {'date': '2020-02-28', 'action': 'introduced in House'}]}},
                  open(f'{ds}/KY-1664/KY/2020-Regular/bill/{num}.json', 'w'))
    assert json.load(open(f'{ds}/KY-1664/KY/2020-Regular/bill/HB529.json'))['bill']['texts'][0]['date'] == '0000-00-00', 'the tamper applied'
    rows, p = cited_needs(t, 'ky', {'KY-HB-529-2020': 'Section 1. KRS 237.115 is repealed.', 'KY-HB-530-2020': 'Section 1. KRS 237.115 is repealed.'}, '--ds', ds)
    assert sorted((r['bill'], r['bill_date']) for r in rows) == [('KY-HB-529-2020', '2020-02-28'), ('KY-HB-530-2020', '2020-03-05')], rows
    err = p.stderr.splitlines()
    assert 'DATE KY-HB-529-2020 2020-02-28 history-first-action' in err and 'DATE KY-HB-530-2020 2020-03-05 texts' in err, err


@check
def cited_law_needs_a_dated_repeal_is_a_sunset(t):
    """Task 7 live run: Utah's repeal-date lists (63I-1-2xx) reprint lines like "Subsection 76-7-313(6), regarding a report
    ..., is repealed July 1, 2027." (UT-SB-14-2025, which only drops another line of the list). A date right after the
    verb is a scheduled repeal the bill states, not a section it removes: no need, printed `SUNSET <bill> <text>`,
    never dropped. "is hereby repealed on December 28, 2019" (OH-HB-319-2019) and a bare "is repealed." stay needs."""
    sun = 'Section 1 (Utah Code 63I-1-276): Subsection 76-7-313(6), regarding a report provided by the Department of Health and Human Services, is repealed July 1, 2027.'
    assert 'is repealed July 1, 2027' in sun, 'the tamper applied'
    rows, p = cited_needs(t, 'ut', {'UT-SB-14-2025': sun, 'UT-SB-15-2025': 'Section 1: Section 76-7-313 is repealed.'})
    assert [(r['bill'], r['citation_key']) for r in rows] == [('UT-SB-15-2025', 'ut:76-7-313')], rows
    assert f'SUNSET UT-SB-14-2025 {sun}' in p.stderr.splitlines(), p.stderr
    rows, p = cited_needs(f'{t}/oh', 'oh', {'OH-HB-319-2019': 'Section 2 (R.C. 9.68): That the version of section 9.68 of the Revised Code scheduled to '
                                                              'take effect on December 28, 2019, is hereby repealed on December 28, 2019.'})
    assert [r['citation_key'] for r in rows] == ['oh:9.68'], rows


def cited_page_module():
    sys.path.insert(0, TOOLS); import importlib; m = importlib.import_module('_cited_page'); importlib.reload(m); sys.path.remove(TOOLS)
    return m


CP_START = 'Field of regulation; firearms and ammunition regulation exclusive to state'
CP_END = 'is a violation of this section.'
CP_MID = ('Except as expressly provided by the State Constitution or general law, the Legislature occupies the whole field of regulation of firearms and ammunition, '
          'including the purchase, sale, transfer, taxation, manufacture, ownership, possession, storage, and transportation thereof.')


CP_HIST = 's. 1, ch. 87-23.'   # the history line ending the section (Florida) or its source credit (US Code)


def cp_page(path, heading='790.33', mid=CP_MID, pad=0, edition='', site='fl'):
    """A statute page fixture: site chrome, the heading, two paragraphs, the history line, a footer, in the markup of
    the site's section pattern (EDITION_SITES; final review I3): site 'fl' (SectionNumber span, History div) or 'us'
    (section-head, sourcecredit fields). `pad` adds that many characters to the body."""
    if site == 'us':
        head = f'<h3 class="section-head">&sect;{heading.lstrip("§")}. {CP_START}.</h3>'
        hist = f'<!-- field-start:sourcecredit --><p class="source-credit">{CP_HIST}</p><!-- field-end:sourcecredit -->'
    else:
        head = f'<h2><span class="SectionNumber">{heading}&#x2003;</span><span class="Catchline">{CP_START}.</span></h2>'
        hist = f'<div class="History"><span class="HistoryTitle">History.</span>&#x2014;<span class="HistoryText">{CP_HIST}</span></div>'
    body = (f'<html><head><title>Statutes {edition}</title><script>var captcha_free = 1;</script></head><body><div class="nav">Online Sunshine Home Search Statutes {"x " * 700}</div>'
            f'{head}<p>(1) {mid}{" word" * (pad // 5)}</p><p>(2) Any such regulation {CP_END}</p>{hist}'
            f'<div class="foot">{"y " * 300}</div></body></html>')
    open(path, 'w').write(body); return path


@check
def cited_page_extracts_the_wording_between_anchors(t):
    """Spec step 3 item 3: the wording is the page's own text from start_words through end_words, inclusive."""
    cp = cited_page_module(); os.makedirs(t)
    text, marks = cp.page_text(cp_page(f'{t}/p.html'))
    assert marks is False, marks
    got = cp.extract(text, '790.33', CP_START, CP_END)
    assert got.startswith(CP_START) and got.endswith(CP_END), got
    assert 'Legislature occupies the whole field' in got and 'Online Sunshine' not in got and 'ch. 87-23' not in got, got
    # curly quotes, dashes and runs of spaces normalise the same way on anchors and page
    open(f'{t}/q.html', 'w').write('<p>790.33 Field – of   “regulation”' + ' ' * 5 + 'one two three</p>' + '<p>filler</p>' * 400)
    t2, _ = cp.page_text(f'{t}/q.html')
    assert cp.extract(t2, '790.33', 'Field - of "regulation" one', 'two three') == 'Field \u2013 of \u201cregulation\u201d one two three'
    # the change marks of a saved bill are reported
    open(f'{t}/m.html', 'w').write('<p>790.33 Field of <s>old</s> <u>new</u> words</p>' + '<p>filler</p>' * 400)
    assert cp.page_text(f'{t}/m.html')[1] is True


@check
def cited_page_refuses_an_anchor_not_on_the_page(t):
    """The anchors must each occur exactly once, start before end: a missing, repeated or reversed anchor is refused."""
    cp = cited_page_module(); os.makedirs(t)
    text, _ = cp.page_text(cp_page(f'{t}/p.html'))
    def refused(start, end, word):
        try: cp.extract(text, '790.33', start, end)
        except cp.ProofError as e: assert word in str(e), (word, str(e)); return
        raise AssertionError(f'extract accepted start={start!r} end={end!r}')
    refused('Preemption of everything', CP_END, 'start_words')
    refused(CP_START, 'is a crime of this section.', 'end_words')
    assert text.count('regulation') > 1; refused('regulation', CP_END, 'start_words')   # occurs more than once
    refused('Any such regulation', CP_START, 'order')           # end before start


@check
def cited_page_refuses_a_page_that_is_not_the_section(t):
    """Review Focus 1: a search-results page (or an edition index served with HTTP 200) can hold the anchor words but not
    as the section: the cited number is not in the 300 characters before start_words. The control tampers a
    copy of the tool to look at the whole page and must watch this check fail."""
    cp = cited_page_module(); os.makedirs(t)
    text, _ = cp.page_text(cp_page(f'{t}/p.html', heading='Search results for section 790'))
    # the number does appear on the page, far from the anchors: the window, not the page, is what refuses
    text = '790.33 ' + text; assert text.index('790.33') < text.index(CP_START) - 300, 'fixture: number must be out of the window'
    try: cp.extract(text, '790.33', CP_START, CP_END)
    except cp.ProofError as e: assert '790.33' in str(e) and 'heading' in str(e), str(e)
    else: raise AssertionError('extract accepted a page whose heading does not carry the cited number')
    # a number that merely starts a longer number is not the cited section
    text2, _ = cp.page_text(cp_page(f'{t}/r.html', heading='790.331'))
    try: cp.extract(text2, '790.33', CP_START, CP_END)
    except cp.ProofError: pass
    else: raise AssertionError('790.331 was taken for 790.33')


@check
def cited_page_refuses_a_waf_page(t):
    """Never judge a fetch by status: a 200-byte 'Request Rejected' page, a long page that says Access Denied, and a
    captcha page all refuse; a real page saves with its sha256. file:// works only in test mode."""
    cp = cited_page_module(); os.makedirs(t)
    open(f'{t}/tiny.html', 'w').write('<html><body>Request Rejected</body></html>')
    waf = '<html><head><title>Blocked</title></head><body><h1>Access Denied</h1><p>' + 'Your request was blocked. ' * 150 + '</p></body></html>'
    open(f'{t}/waf.html', 'w').write(waf)
    open(f'{t}/cap.html', 'w').write('<html><body><p>Please complete the CAPTCHA to continue.</p>' + '<p>filler text here</p>' * 200 + '</body></html>')
    for name in ('tiny', 'waf', 'cap'):
        try: cp.fetch(f'file://{t}/{name}.html', f'{t}/out', f'{name}.html', 'fl')
        except cp.ProofError: assert not os.path.exists(f'{t}/out/{name}.html'), f'{name}: a refused page was saved'
        else: raise AssertionError(f'fetch accepted the {name} page')
    page = cp_page(f'{t}/ok.html')
    path, sha = cp.fetch(f'file://{page}', f'{t}/out', 'ok.html', 'fl')[:2]
    assert path == f'{t}/out/ok.html' and sha == hashlib.sha256(open(page, 'rb').read()).hexdigest() == hashlib.sha256(open(path, 'rb').read()).hexdigest(), (path, sha)
    # a bare 'captcha' inside a script of a real page does not refuse it (the page above carries one)
    old = os.environ.pop('STAGE5_TEST')
    try:
        try: cp.fetch(f'file://{page}', f'{t}/out2', 'ok.html', 'fl')
        except cp.ProofError as e: assert 'file' in str(e), str(e)
        else: raise AssertionError('file:// was allowed outside test mode')
    finally: os.environ['STAGE5_TEST'] = old


@check
def cited_page_refuses_an_unlisted_host(t):
    """The closed host list: the legislature's own hosts, a subdomain of one, never an archive, Justia, Casetext, Lexis, or
    a look-alike (evilflsenate.gov, flsenate.gov.evil.com, user@ tricks), and not plain http to a file or another scheme."""
    cp = cited_page_module()
    yes = [('fl', 'https://www.flsenate.gov/Laws/Statutes/2019/790.33'), ('fl', 'http://flsenate.gov/x'), ('us', 'https://uscode.house.gov/view.xhtml?req=18'),
           ('us', 'https://www.govinfo.gov/content/pkg/x.pdf'), ('wa', 'https://app.leg.wa.gov/RCW/default.aspx?cite=9.41.290'),
           ('tn', 'https://sos.tn.gov/x'), ('oh', 'https://codes.ohio.gov/ohio-revised-code/section-9.68'), ('oh', 'https://legislature.ohio.gov/x')]
    no = [('fl', 'https://law.justia.com/codes/florida/title-xlvi/chapter-790/section-790-33/'), ('fl', 'https://web.archive.org/web/2019/https://www.flsenate.gov/x'),
          ('fl', 'https://evilflsenate.gov/x'), ('fl', 'https://flsenate.gov.evil.com/x'), ('fl', 'https://www.flsenate.gov@evil.com/x'),
          ('fl', 'https://evil.com/?u=www.flsenate.gov'), ('fl', 'ftp://www.flsenate.gov/x'), ('fl', 'file:///etc/passwd'), ('fl', 'https://www.revisor.mn.gov/x'),
          ('mn', 'https://casetext.com/x'), ('us', 'https://law.cornell.edu/x'), ('zz', 'https://www.flsenate.gov/x'), ('fl', ''), ('fl', 'not a url')]
    bad = [(s, u, cp.host_ok(s, u)) for s, u in yes if not cp.host_ok(s, u)] + [(s, u, cp.host_ok(s, u)) for s, u in no if cp.host_ok(s, u)]
    assert not bad, bad
    assert set(cp.ALLOWED_HOSTS) == {'fl', 'mn', 'or', 'ut', 'me', 'oh', 'ky', 'tn', 'sc', 'wa', 'ca', 'us'}, sorted(cp.ALLOWED_HOSTS)


@check
def cited_page_cuts_at_12000(t):
    """A section longer than the cap is cut at 12,000 characters and says so; a shorter one is not; the cap is a parameter
    (`prove` passes 60,000 for an act)."""
    cp = cited_page_module(); os.makedirs(t)
    text, _ = cp.page_text(cp_page(f'{t}/p.html', pad=20000))
    got = cp.extract(text, '790.33', CP_START, CP_END)
    assert got.startswith(CP_START) and got[:12000] == cp.norm(got[:12000]) and len(got) > 12000 and got[12000:] == cp.CUT_NOTE % 12000, (len(got), got[12000:])
    assert len(cp.extract(text, '790.33', CP_START, CP_END, cap=60000)) < 60000 and cp.CUT_NOTE % 60000 not in cp.extract(text, '790.33', CP_START, CP_END, cap=60000)
    short, _ = cp.page_text(cp_page(f'{t}/s.html'))
    assert cp.CUT_NOTE % 12000 not in cp.extract(short, '790.33', CP_START, CP_END)


@check
def cited_page_returns_the_pages_own_characters(t):
    """Fix round 1 I1: anchors and heading are FOUND on the normalised text, but the wording returned is the page's own
    characters: curly quotes, an em dash and a vulgar fraction come back unchanged; only whitespace runs collapse."""
    cp = cited_page_module(); os.makedirs(t)
    inner = 'the owner\u2019s \u201cfirearm\u201d \u2014 one \u00bd share\n   of the \ufb01nal  fee'
    open(f'{t}/c.html', 'w').write(f'<h2>790.33 Field of regulation</h2><p>Begin {inner} end here.</p>' + '<p>filler</p>' * 400)
    text, _ = cp.page_text(f'{t}/c.html')
    got = cp.extract(text, '790.33', "Begin the owner's \"firearm\" - one \u00bd share", 'final fee end here.')
    want = 'Begin the owner\u2019s \u201cfirearm\u201d \u2014 one \u00bd share of the \ufb01nal fee end here.'
    assert got == want, (got, want)
    assert cp.extract(text, '790.33', 'Begin', 'end here.') == want


def cp_pdf(path, lines):
    """A one-page PDF written by hand (Helvetica, one text line per entry), for the PDF path."""
    stream = 'BT /F1 11 Tf 14 TL 40 740 Td ' + ' T* '.join('(' + l.replace('(', '\\(').replace(')', '\\)') + ') Tj' for l in lines) + ' ET'
    objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
            f'<< /Length {len(stream)} >>\nstream\n{stream}\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    out, offs = '%PDF-1.4\n', []
    for i, o in enumerate(objs, 1): offs.append(len(out)); out += f'{i} 0 obj\n{o}\nendobj\n'
    x = len(out); out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n' + ''.join(f'{o:010d} 00000 n \n' for o in offs)
    out += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n'
    open(path, 'wb').write(out.encode('latin-1')); return path


@check
def cited_page_reads_a_pdf_and_refuses_a_missing_pdftotext(t):
    """Fix round 1 I2: the PDF path extracts a section, refuses a PDF that is not the section, and a missing pdftotext
    is a ProofError (not FileNotFoundError). Prints SKIP when pdftotext is not installed here."""
    cp = cited_page_module(); os.makedirs(t)
    lines = ['Online Sunshine Statutes', '790.33 Field of regulation of firearms.', '(1) The Legislature occupies the whole field of regulation.',
             '(2) Any such regulation is void.', 'History. s. 1, ch. 87-23.']
    pdf = cp_pdf(f'{t}/s.pdf', lines)
    old = os.environ.get('PATH', '')
    os.environ['PATH'] = f'{t}/nobin'
    try:
        try: cp.page_text(pdf)
        except cp.ProofError as e: assert 'pdftotext' in str(e), str(e)
        else: raise AssertionError('a missing pdftotext was not a ProofError')
    finally: os.environ['PATH'] = old
    if not shutil.which('pdftotext'): print('SKIP pdf extraction: pdftotext not installed'); return
    text, marks = cp.page_text(pdf)
    assert marks is False and 'Legislature occupies' in text, text
    assert cp.extract(text, '790.33', 'Field of regulation of firearms.', 'is void.') == \
        'Field of regulation of firearms. (1) The Legislature occupies the whole field of regulation. (2) Any such regulation is void.'
    other = cp.page_text(cp_pdf(f'{t}/o.pdf', ['Search results', 'Statutes of Florida'] + lines[2:]))[0]
    try: cp.extract(other, '790.33', 'The Legislature occupies', 'is void.')
    except cp.ProofError as e: assert 'heading' in str(e), str(e)
    else: raise AssertionError('a PDF that is not the section was accepted')


@check
def cited_page_refuses_a_redirect_off_the_list(t):
    """Fix round 1 I3: fetch takes the state and checks the URL curl ENDED on (-w %{url_effective}), so an allowed host
    that redirects off-list is refused and not saved. Offline, test mode lets STAGE5_TEST_EFFECTIVE stand in for the
    effective URL of a file:// fetch; an allowed one is saved, an off-list one is refused, a bad start URL is refused."""
    cp = cited_page_module(); os.makedirs(t)
    page = cp_page(f'{t}/ok.html')
    try:
        os.environ['STAGE5_TEST_EFFECTIVE'] = 'https://law.justia.com/codes/florida/790.33'
        try: cp.fetch(f'file://{page}', f'{t}/out', 'a.html', 'fl')
        except cp.ProofError as e: assert 'justia' in str(e), str(e)
        else: raise AssertionError('a redirect to an off-list host was accepted')
        assert not os.path.exists(f'{t}/out/a.html'), 'the off-list page was saved'
        os.environ['STAGE5_TEST_EFFECTIVE'] = 'https://www.flsenate.gov/Laws/Statutes/2019/790.33'
        path = cp.fetch(f'file://{page}', f'{t}/out', 'b.html', 'fl')[0]; assert os.path.exists(path)
    finally: os.environ.pop('STAGE5_TEST_EFFECTIVE', None)
    try: cp.fetch('https://law.justia.com/x', f'{t}/out', 'c.html', 'fl')
    except cp.ProofError as e: assert 'host' in str(e), str(e)
    else: raise AssertionError('an off-list start URL was fetched')


def cited_proof_module():
    sys.path.insert(0, TOOLS); import importlib; m = importlib.import_module('_cited_proof'); importlib.reload(m); sys.path.remove(TOOLS)
    return m


# The Florida cut-offs of _cited_proof.EDITION_SITES (the date of the last law each edition holds, Task 5): prove refuses an
# edition record whose cut-off is not the site's.
FL19, FL20, FL21 = '2019-07-03', '2020-09-18', '2021-06-29'
CPF_EDITION = {'citation_key': 'fl:790.33', 'kind': 'edition', 'start_words': CP_START, 'end_words': CP_HIST,
               'cutoff': FL19, 'cutoff2': FL20}
CPF_HIST = 'PL 2015, c. 327, §4 (NEW).'
CPF_ME_START, CPF_ME_END = 'Field of regulation preempted', 'does not apply to a municipal building.'
# final review N1: on a current-law page start_words begins the section's text, after the heading (CPF_ME_START is the
# heading's title there; on the mn and us edition fixtures the title is part of the section's words)
CPF_ME_FIRST = '1. Preemption. The State'
ME_H3 = '<h3 class="heading_section">\n  '   # Maine's live heading element (title25sec2004.html, 2026-12-15)
CPF_ME_URL = 'https://legislature.maine.gov/statutes/25/title25sec2003-A.html'
CPF_ME_FOOT = "The Revisor's Office cannot provide legal advice or interpretation of Maine law to the public. Data for this page extracted on 10/05/2026 17:28:28."
FL_EFFECTIVE = {'STAGE5_TEST_EFFECTIVE': 'https://www.flsenate.gov/Laws/Statutes/2019/790.33'}


class test_env:
    """Set environment variables for a block (module-level proofs read STAGE5_TEST_EFFECTIVE as fetch does)."""
    def __init__(self, **kv): self.kv = kv
    def __enter__(self): self.old = {k: os.environ.get(k) for k in self.kv}; os.environ.update(self.kv)
    def __exit__(self, *a):
        for k, v in self.old.items():
            if v is None: os.environ.pop(k, None)
            else: os.environ[k] = v


def cpf_refused(f, *args, word=''):
    """f(*args) raises ProofError whose message holds word; returns the message."""
    try: f(*args)
    except Exception as e:
        assert type(e).__name__ == 'ProofError', (type(e).__name__, str(e))
        assert word in str(e), (word, str(e)); return str(e)
    raise AssertionError(f'proven, expected a refusal ({word!r})')


def ed_page(t, year, **kw):
    """An edition page fixture at <t>/<year>/790.33.html (the edition year is a path segment, as on flsenate.gov)."""
    os.makedirs(f'{t}/{year}', exist_ok=True); return cp_page(f'{t}/{year}/790.33.html', edition=str(year), **kw)


def me_page(path, history=CPF_HIST, foot=CPF_ME_FOOT):
    """A Maine section page fixture as the live page reads: the heading (in Maine's heading element), two subsections,
    SECTION HISTORY and its line, then the Revisor's footer, whose "extracted on" date is not history."""
    open(path, 'w').write(f'<html><body><div class="nav">Maine Revised Statutes Title 25 {"x " * 700}</div>'
                          f'{ME_H3}§2003-A. {CPF_ME_START}</h3><p>1. Preemption. The State intends to occupy and preempt the entire field of '
                          f'legislation concerning the regulation of firearms.</p><p>2. Exception. This section {CPF_ME_END}</p>'
                          f'<div>SECTION HISTORY</div><p>{history}</p><div class="foot">{foot} {"y " * 300}</div></body></html>')
    return path


def hist_page(path, head, history, foot='', site=None):
    """A one-section page fixture for any state: the heading, two subsections, a history line, an optional footer.
    site 'mn' or 'us': in that site's section-pattern markup (final review I3), the history in its history element."""
    if site == 'mn':
        open(path, 'w').write(f'<html><body><div class="nav">{"x " * 700}</div><h1 class="shn">{head} {CPF_ME_START}</h1><p>1. Preemption. The State occupies '
                              f'the whole field.</p><p>2. Exception. This section {CPF_ME_END}</p><div class="history" id="h">{history}</div>'
                              f'<div>{foot} {"y " * 300}</div></body></html>')
        return path
    if site == 'us':
        open(path, 'w').write(f'<html><body><div class="nav">{"x " * 700}</div><h3 class="section-head">&sect;{head.lstrip("§")}. {CPF_ME_START}</h3><p>1. Preemption. '
                              f'The State occupies the whole field.</p><p>2. Exception. This section {CPF_ME_END}</p><!-- field-start:sourcecredit -->'
                              f'<p>{history}</p><!-- field-end:sourcecredit --><div>{foot} {"y " * 300}</div></body></html>')
        return path
    open(path, 'w').write(f'<html><body><div class="nav">{"x " * 700}</div>{ME_H3}{head}. {CPF_ME_START}</h3><p>1. Preemption. The State occupies '
                          f'the whole field.</p><p>2. Exception. This section {CPF_ME_END}</p><div>SECTION HISTORY</div><p>{history}</p><div>{foot} {"y " * 300}</div></body></html>')
    return path


def fl_index(path):
    """What flsenate.gov serves, with HTTP 200, for a section an edition no longer holds: the edition's index of titles."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    titles = ''.join(f'<li><a href="/Laws/Statutes/2020/Title{n}">Title {n} {name}</a></li>' for n, name in
                     (('XLV', 'Torts'), ('XLVI', 'Crimes'), ('XLVII', 'Criminal Procedure and Corrections'), ('XLVIII', 'K-20 Education Code')) * 12)
    open(path, 'w').write(f'<html><body><h1>The 2020 Florida Statutes</h1><p>Select a title.</p><ul>{titles}</ul></body></html>'); return path


def fl_ds(ds, lists, bills, built='2026-01-01'):
    """A LegiScan dataset root: _lists/FL.json from lists [(sid, y0, y1, name)] (each with dataset_hash and dataset_date
    `built`), and bills {sid: [[action dates], ...]} under <session>/bill with the session's hash.md5."""
    os.makedirs(f'{ds}/_lists', exist_ok=True)
    json.dump([{'session_id': s, 'year_start': a, 'year_end': b, 'special': int('Special' in n), 'session_name': n,
                'dataset_hash': f'{s:032x}', 'dataset_date': built} for s, a, b, n in lists], open(f'{ds}/_lists/FL.json', 'w'))
    for sid, bs in bills.items():
        y = next((a for s, a, _, _ in lists if s == sid), 2019)
        d = f'{ds}/FL-{sid}/FL/{y}-Session/bill'; os.makedirs(d, exist_ok=True)
        open(f'{ds}/FL-{sid}/FL/{y}-Session/hash.md5', 'w').write(f'{sid:032x}\n')
        for i, dates in enumerate(bs):
            json.dump({'bill': {'bill_number': f'H{i + 1}', 'session': {'session_id': sid, 'year_start': y, 'year_end': y},
                                'history': [{'date': x.split('|')[0], 'action': (x.split('|') + ['Referred'])[1]} for x in dates]}},
                      open(f'{d}/H{i + 1}.json', 'w'))   # a date may carry its action: '2019-07-15|Approved by Governor'
    return ds


FL_LISTS = [(1600, 2018, 2018, '2018 Regular Session'), (1650, 2019, 2019, '2019 Regular Session'), (1700, 2020, 2020, '2020 Regular Session')]


def cited_prove(t, needs, located, ds=None, env=None, store=None, runs=None, ok=True):
    """Run `cited_law.py prove` on needs [(bill, key, bill_date)] and located {name: record}; returns (run, store dir).
    runs {key: n}: n collector result files on file in <t>/collect/wave (the default --wave of a --located <t>/located)."""
    os.makedirs(f'{t}/located', exist_ok=True)
    with open(f'{t}/needs.tsv', 'w') as fh:
        fh.write('\t'.join(CL_COLS) + '\n')
        for bill, key, d in needs: fh.write('\t'.join([bill, f'state:{key[:2]}', key, f'cited {key}', 'section', 'repeal', d]) + '\n')
    for name, rec in located.items(): json.dump(rec, open(f'{t}/located/{name}.json', 'w'))
    for key, k in (runs or {}).items(): wave_results(f'{t}/collect/wave', key, k)
    store = store or f'{t}/store'
    args = ['prove', '--needs', f'{t}/needs.tsv', '--located', f'{t}/located', '--research', f'{t}/research', '--store', store]
    if ds: args += ['--ds', ds]
    return run('cited_law.py', *args, env=env or {}, ok=ok), store


def wave_results(wave, key, k):
    """What k collector runs of key leave in a wave folder: the latest result, earlier ones moved aside by locate."""
    os.makedirs(wave, exist_ok=True); stem = f"{wave}/collect-{key.replace(':', '-')}"
    for i in range(1, k): json.dump({'is_error': False, 'result': 'none'}, open(f'{stem}.result.run{i}.json', 'w'))
    if k: json.dump({'is_error': False, 'result': 'none'}, open(f'{stem}.result.json', 'w'))


def dead_ends(store):
    f = f'{store}/dead-ends.jsonl'
    return [json.loads(l) for l in open(f).read().splitlines() if l.strip()] if os.path.exists(f) else []


@check
def cited_proof_edition_bracket(t):
    """Spec step 3 item 4, `edition`: edition N (cut-off FL19, 2019-07-03) and N+1 (cut-off FL20, 2020-09-18) hold the same wording and
    the bill (2019-08-16) falls between the cut-offs: PROVEN, the wording is N's, proof.from is N's cut-off and the
    bracket closes at N+1's. The raw page's name carries its sha. Tamper A: N+1's wording differs. Tamper B: the bill
    is dated after N+1's cut-off. Control (b): a tools copy without the N vs N+1 compare must fail tamper A."""
    pf = cited_proof_module(); os.makedirs(t)
    n, n1 = ed_page(t, 2019), ed_page(t, 2020)
    loc = {**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{n1}'}
    v = pf.prove_edition(loc, '2019-08-16', f'{t}/raw/state-fl', None)
    assert v['proof']['kind'] == 'edition' and v['proof']['from'] == FL19 and v['covers_until'] == FL20 and v['as_of'] == '2019-08-16', v
    assert v['text'].startswith(CP_START) and v['text'].endswith(CP_HIST) and v['proof']['url2'] == loc['url2'], v
    sc = v['provenance']['saved_copy']; sha = hashlib.sha256(open(n, 'rb').read()).hexdigest()
    assert sc['sha256'] == sha and sc['path'] == f'cited-law/raw/state-fl/fl-790.33@{FL19}.{sha[:8]}.html', sc
    assert os.path.exists(f'{t}/raw/state-fl/fl-790.33@{FL19}.{sha[:8]}.html'), os.listdir(f'{t}/raw/state-fl')
    # tamper A: N+1's wording differs
    os.makedirs(f'{t}/b/2020'); n1b = cp_page(f'{t}/b/2020/790.33.html', edition='2020', mid=CP_MID.replace('whole field', 'field'))
    assert 'whole field' not in open(n1b).read() and 'whole field' in open(n).read(), 'tamper A applied'
    cpf_refused(pf.prove_edition, {**loc, 'url2': f'file://{n1b}'}, '2019-08-16', f'{t}/raw/state-fl', None, word='differ')
    # tamper B: the bill is after N+1's cut-off
    assert '2020-10-01' > loc['cutoff2'], 'tamper B applied'
    cpf_refused(pf.prove_edition, loc, '2020-10-01', f'{t}/raw/state-fl', None, word='cut-off')


@check
def cited_proof_located_fields(t):
    """Fix round 1, I2: the located record's fields are not trusted. Refused: url2 equal to url; two URLs whose saved
    pages are the same bytes; an edition cut-off whose year is not the edition year in the URL path (N and N+1); an
    act_date whose year is not the act's year in the key."""
    pf = cited_proof_module(); os.makedirs(t)
    n, n1 = ed_page(t, 2019), ed_page(t, 2020)
    loc = {**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{n1}'}
    raw = f'{t}/raw/state-fl'
    pf.prove_edition(loc, '2019-08-16', raw, None)   # the untampered record proves
    assert loc['url'] != loc['url2']
    cpf_refused(pf.prove_edition, {**loc, 'url2': loc['url'], 'cutoff2': FL19}, '2019-08-16', raw, None, word='same URL')
    os.makedirs(f'{t}/same/2020'); shutil.copy(n, f'{t}/same/2020/790.33.html')
    assert open(n, 'rb').read() == open(f'{t}/same/2020/790.33.html', 'rb').read(), 'tamper applied: N+1 is the same bytes as N'
    cpf_refused(pf.prove_edition, {**loc, 'url2': f'file://{t}/same/2020/790.33.html'}, '2019-08-16', raw, None, word='same saved page')
    assert '/2019/' in loc['url'] and loc['cutoff'][:4] == '2019'
    cpf_refused(pf.prove_edition, {**loc, 'cutoff': '2018-06-30'}, '2019-08-16', raw, None, word='EDITION_SITES')   # C1: the site's cut-off runs first
    cpf_refused(pf.prove_edition, {**loc, 'cutoff2': '2021-06-30'}, '2019-08-16', raw, None, word='EDITION_SITES')
    same_year = {**loc, 'url2': loc['url'] + '?view=current', 'cutoff2': FL19}
    assert pf.url_years(same_year['url2']) == pf.url_years(loc['url']) == ['2019'], 'tamper applied: N+1 names the same edition year'
    cpf_refused(pf.prove_edition, same_year, '2019-08-16', raw, None, word='not after')
    os.makedirs(f'{t}/noyear'); shutil.copy(n, f'{t}/noyear/790.33.html')
    cpf_refused(pf.prove_edition, {**loc, 'url': f'file://{t}/noyear/790.33.html'}, '2019-08-16', raw, None, word='no verified cut-off')
    # fix round 1 (Task 5): an N+1 URL naming no edition year (and no cutoff2) is refused by name, not read as year 0
    noyear2 = {**loc, 'url2': f'file://{t}/noyear/790.33.html'}; noyear2.pop('cutoff2')
    assert pf.edition_year('fl', noyear2['url2']) is None, 'tamper applied: url2 names no year'
    cpf_refused(pf.prove_edition, noyear2, '2019-08-16', raw, None, word='cannot be read from its URL')
    open(f'{t}/act.html', 'w').write('<html><body>' + '<p>nav</p>' * 300 + '<h2>Act No. 111 of 2024</h2><p>AN ACT TO AMEND THE CODE. Ratified March 7, 2024.</p></body></html>')
    act = {'citation_key': 'sc:act-111-2024', 'kind': 'act', 'url': f'file://{t}/act.html', 'start_words': 'AN ACT TO AMEND', 'end_words': 'Ratified March 7, 2024.', 'act_date': '2024-03-07'}
    pf.prove_act(act, '2024-12-11', f'{t}/raw/state-sc', None)
    cpf_refused(pf.prove_act, {**act, 'act_date': '2023-03-07'}, '2024-12-11', f'{t}/raw/state-sc', None, word='not in the year of the act')
    assert not re.search(r'-\d{4}$', 'sc:act-111'), 'tamper applied: a key with no year'
    cpf_refused(pf.prove_act, {**act, 'citation_key': 'sc:act-111'}, '2024-12-11', f'{t}/raw/state-sc', None, word='year')


@check
def cited_proof_history(t):
    """`history`: the script takes the history block from the page (after end_words, up to a per-state end marker or the
    end of the page; a block that neither ends within 2,000 characters is refused); the quote must lie in it, and every year in the WHOLE block must be
    before the bill's year (every full date before the bill). The block is stored as proof.quote. With no cutoff the
    URL must be the state's current-law page. Tampers: an edition cut off before the bill; a bill in the same year; a
    quote not on the page; a later second history entry (C1); an archived-looking URL with no cutoff (I1); the Maine
    footer marker removed (its "extracted on" date is then in the block). Control (a): a tools copy without the year
    rule must fail the same-year tamper."""
    pf = cited_proof_module(); os.makedirs(t)
    page = me_page(f'{t}/me.html')
    loc = {'citation_key': 'me:25-2003-A', 'kind': 'history', 'url': f'file://{page}', 'start_words': CPF_ME_FIRST,
           'end_words': CPF_ME_END, 'quote': CPF_HIST}
    raw = f'{t}/raw/state-me'
    with test_env(STAGE5_TEST_EFFECTIVE=CPF_ME_URL):
        v = pf.prove_history(loc, '2017-03-01', raw, None)
        assert v['proof']['kind'] == 'history' and 'from' not in v['proof'], v
        assert v['proof']['quote'].startswith('SECTION HISTORY') and CPF_HIST in v['proof']['quote'] and 'Revisor' not in v['proof']['quote'], v['proof']['quote']
        assert v['text'].startswith(CPF_ME_FIRST) and v['text'].endswith(CPF_ME_END), v['text']
        assert v['covers_until'] >= '2017-03-01', ('the page is as of today', v)
        old = {**loc, 'cutoff': '2016-06-30'}; assert old['cutoff'] < '2017-03-01', 'tamper applied: an edition before the bill'
        cpf_refused(pf.prove_history, old, '2017-03-01', raw, None, word='cut-off')
        assert '2015' in CPF_HIST, 'tamper applied: the bill is in the history year'
        cpf_refused(pf.prove_history, loc, '2015-05-01', raw, None, word='2015')
        gone = {**loc, 'quote': 'PL 2015, c. 327, §5 (NEW).'}; assert gone['quote'] not in open(page).read(), 'tamper applied: the quote is not on the page'
        cpf_refused(pf.prove_history, gone, '2017-03-01', raw, None, word='not in the history block')
        # C1: a later second entry refuses although the quote holds only the first
        two = me_page(f'{t}/two.html', history=CPF_HIST + ' PL 2023, c. 10, §1 (AMD).')
        assert 'PL 2023' in open(two).read() and 'PL 2023' not in CPF_HIST, 'tamper applied: a second, later entry'
        cpf_refused(pf.prove_history, {**loc, 'url': f'file://{two}'}, '2017-03-01', raw, None, word='2023')
        # the footer marker is load-bearing: without it the "extracted on 10/05/2026" date is in the block
        nofoot = me_page(f'{t}/nofoot.html', foot='Data for this page extracted on 10/05/2026 17:28:28.')
        assert "Revisor's Office" not in open(nofoot).read(), 'tamper applied: no end marker'
        cpf_refused(pf.prove_history, {**loc, 'url': f'file://{nofoot}'}, '2017-03-01', raw, None, word='2026')
        # a full date before the bill passes, one after it refuses
        v2 = pf.prove_history({**loc, 'url': f'file://{me_page(f"{t}/d1.html", history="Effective: April 9, 2016")}', 'quote': 'Effective: April 9, 2016'}, '2017-03-01', raw, None)
        assert 'Effective: April 9, 2016' in v2['proof']['quote']
        cpf_refused(pf.prove_history, {**loc, 'url': f'file://{me_page(f"{t}/d2.html", history="Effective: April 9, 2025")}', 'quote': 'Effective: April 9, 2025'},
                    '2023-03-01', raw, None, word='2025')
    # fix round 2: no heading cut. A US Code history with "82 Stat." before a later amendment, and a Maine cross-reference
    # "§2001 Subsection 3" before a later entry, both keep the later entry in the block and refuse.
    us = {'citation_key': 'us:18-922', 'kind': 'history', 'start_words': CPF_ME_START, 'end_words': CPF_ME_END, 'cutoff': '2019-01-14',
          'quote': 'Pub. L. 90-351, title IV, §902, June 19, 1968'}
    os.makedirs(f'{t}/us/2018'); usp = hist_page(f'{t}/us/2018/922.html', '§922', '(Pub. L. 90-351, title IV, §902, June 19, 1968, 82 Stat. 228; Pub. L. 108-174, §1, Dec. 9, 2003, 117 Stat. 2481.)', site='us')
    assert '82 Stat.' in open(usp).read() and 'Dec. 9, 2003' in open(usp).read(), 'tamper applied: a later amendment after "82 Stat."'
    cpf_refused(pf.prove_history, {**us, 'url': f'file://{usp}'}, '2002-03-01', f'{t}/raw/federal', None, word='2003')
    mep = hist_page(f'{t}/menum.html', '§2001', 'PL 2015, c. 327, §4 (NEW). Revisor note: see 25 MRSA §2001 Subsection 3. PL 2023, c. 10, §1 (AMD).', CPF_ME_FOOT)
    assert '§2001 Subsection 3' in open(mep).read(), 'tamper applied: a same-form number before a capitalised word'
    with test_env(STAGE5_TEST_EFFECTIVE='https://legislature.maine.gov/statutes/25/title25sec2001.html'):
        cpf_refused(pf.prove_history, {**loc, 'citation_key': 'me:25-2001', 'url': f'file://{mep}'}, '2017-03-01', raw, None, word='2023')
        # a history longer than 2,000 characters whose newest entry is past the window: refused, never cut
        long = ' '.join(f'PL 19{60 + i % 40:02d}, c. {i + 1}, §{i + 1} (AMD).' for i in range(90)) + ' PL 2023, c. 10, §1 (AMD).'
        lp = me_page(f'{t}/long.html', history=long)
        assert len(long) > 2000 and long.endswith('PL 2023, c. 10, §1 (AMD).'), 'tamper applied: the newest entry is past 2,000 characters'
        cpf_refused(pf.prove_history, {**loc, 'url': f'file://{lp}', 'quote': 'PL 1960, c. 1, §1 (AMD).'}, '2020-03-01', raw, None,
                    word='does not end within 2,000 characters')
    # I1: no cutoff and a URL that is not the current-law page form
    for eff in ('https://legislature.maine.gov/statutes/25/2019/title25sec2003-A.html', 'https://le.utah.gov/xcode/Title76/Chapter10/76-10-S500.html?v=C76-10-S500_2019',
                'https://www.flsenate.gov/Laws/Statutes/2019/790.33'):
        with test_env(STAGE5_TEST_EFFECTIVE=eff):
            assert not any(rx.match(eff) for rx in pf.CURRENT_PAGE.values()), ('tamper applied: not a current-page URL', eff)
            cpf_refused(pf.prove_history, loc, '2017-03-01', raw, None, word='current-law page')
    for st, u in (('me', CPF_ME_URL), ('ky', 'https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=49020'),
                  ('oh', 'https://codes.ohio.gov/ohio-revised-code/section-9.68'), ('ut', 'https://le.utah.gov/xcode/Title76/Chapter10/76-10-S500.html')):
        assert pf.CURRENT_PAGE[st].match(u), (st, u)


@check
def cited_proof_act(t):
    """`act`: the cited act itself, ratified before the bill. Act date 2024-03-07, bill 2024-12-11: PROVEN, proof.from is
    the act date, the cap is 60,000. Tamper: the bill is dated 2024-03-01, before the act. Control (c): a tools copy
    without the act date compare must fail the tamper."""
    pf = cited_proof_module(); os.makedirs(t)
    open(f'{t}/act.html', 'w').write('<html><body>' + '<p>nav</p>' * 300 + '<h2>Act No. 111 of 2024</h2><p>AN ACT TO AMEND THE CODE OF LAWS '
                                     'RELATING TO WEAPONS.' + ' The section reads in full.' * 2000 + ' Ratified the 7th day of March, 2024.</p></body></html>')
    loc = {'citation_key': 'sc:act-111-2024', 'kind': 'act', 'url': f'file://{t}/act.html', 'start_words': 'AN ACT TO AMEND',
           'end_words': 'Ratified the 7th day of March, 2024.', 'act_date': '2024-03-07'}
    v = pf.prove_act(loc, '2024-12-11', f'{t}/raw/state-sc', None)
    assert v['proof']['kind'] == 'act' and v['proof']['from'] == '2024-03-07' and 'covers_until' not in v, v
    assert len(v['text']) > 12_100 and v['text'].endswith('2024.'), ('an act keeps up to 60,000 characters', len(v['text']))
    assert '2024-03-01' < loc['act_date'], 'tamper applied'
    cpf_refused(pf.prove_act, loc, '2024-03-01', f'{t}/raw/state-sc', None, word='2024-03-07')
    # fix round 1 (Task 5): the record's act_date must be written on the page; a guessed date in the right year refuses
    guess = {**loc, 'act_date': '2024-02-01'}
    assert pf.full_dates(open(f'{t}/act.html').read()) == ['2024-03-07'] and guess['act_date'] not in pf.full_dates(open(f'{t}/act.html').read()), 'tamper applied'
    cpf_refused(pf.prove_act, guess, '2024-12-11', f'{t}/raw/state-sc', None, word='not written on')


@check
def cited_proof_no_session_rule(t):
    """Review Focus 2, a passed repeal: edition N+1 lacks the section (flsenate.gov serves the edition's index with HTTP
    200), so the bracket fails cleanly and the no-session rule decides. Datasets whose bill actions all fall outside
    N's cut-off .. bill_date: PROVEN, detail `no session`, covers only its own bill date. Tamper A: one bill action
    inside the window: the no-law rule decides (cited_proof_no_law_rule); an approval with no text on file: DEAD END. Tamper B: no dataset for the state: DEAD END. The control (a
    tools copy whose sessions_active always returns []) must watch tamper A fail."""
    os.makedirs(t)
    n, idx = ed_page(t, 2019), fl_index(f'{t}/2020/index.html')
    assert '790.33' not in open(idx).read() and CP_START not in open(idx).read(), 'fixture: the index lacks the section'
    loc = {'fl-790.33@2019-08-16': {**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{idx}'}}   # locate's own record (the pattern)
    need = [('FL-H-6009-2020', 'fl:790.33', '2019-08-16')]
    outside = [['2019-03-05', '2019-05-03'], [FL19, '2019-08-17'], ['2020-01-14']]   # the cut-off day itself is not inside
    ds = fl_ds(f'{t}/ds', FL_LISTS, {1650: outside, 1600: [['2018-03-01']]})
    p, S = cited_prove(f'{t}/ok', need, loc, ds=ds)
    assert 'PROVEN FL-H-6009-2020 fl:790.33' in p.stdout, p.stdout + p.stderr
    law = json.load(open(f'{S}/law/state-fl/fl-790.33.json')); v = law['versions'][0]
    assert 'no session' in v['proof']['detail'] and v['covers_until'] == v['as_of'] == '2019-08-16' and v['proof']['from'] == FL19, v
    assert 'url2' not in v['proof'], ('N+1 did not hold the section, so it is not part of the proof', v['proof'])
    assert dead_ends(S) == [], dead_ends(S)
    # tamper A: one bill action inside the window. Since the no-law rule (2026-12-16) an action that makes no law (a
    # referral) no longer refuses: the proof is `no law ... none`. One that does (an approval) with no text on file does.
    dsA = fl_ds(f'{t}/dsA', FL_LISTS, {1650: outside + [['2019-07-15']], 1600: [['2018-03-01']]})
    assert '2019-07-15' in open(glob.glob(f'{dsA}/FL-1650/FL/*/bill/H4.json')[0]).read(), 'tamper A applied'
    p, S = cited_prove(f'{t}/a', need, loc, ds=dsA)
    assert 'PROVEN FL-H-6009-2020 fl:790.33' in p.stdout and 'name neither s. 790.33 nor its chapter: none' in p.stdout, p.stdout
    dsA2 = fl_ds(f'{t}/dsA2', FL_LISTS, {1650: outside + [['2019-07-15|Approved by Governor']], 1600: [['2018-03-01']]})
    p, S = cited_prove(f'{t}/a2', need, loc, ds=dsA2)
    assert 'DEAD END FL-H-6009-2020 fl:790.33' in p.stdout and '1650 H4' in p.stdout and 'PROVEN' not in p.stdout, p.stdout
    assert not os.path.exists(f'{S}/law/state-fl/fl-790.33.json')
    de = dead_ends(S); assert len(de) == 1 and '1650' in de[0]['query_or_url'] and de[0]['result'] == 'nothing', de
    # tamper B: no dataset for the state
    os.makedirs(f'{t}/dsB/_lists'); assert not os.path.exists(f'{t}/dsB/_lists/FL.json'), 'tamper B applied'
    p, S = cited_prove(f'{t}/b', need, loc, ds=f'{t}/dsB')
    assert 'DEAD END FL-H-6009-2020 fl:790.33' in p.stdout and 'dataset' in p.stdout and 'PROVEN' not in p.stdout, p.stdout


@check
def cited_proof_no_law_rule(t):
    """2026-12-16 (FL-H-6025-2025, exam of 53): a passed repeal dated after a session met cannot use the no-session rule
    (Florida files bills all year). Edition N alone is proof when every law ENACTED between its cut-off and the bill's
    date names neither the section nor its chapter: a filing, a vote, a veto or the chapter number of a law approved
    before the cut-off makes no law. Tamper A: the law's text names the section: DEAD END. Tamper B: no text for it in
    the located record: DEAD END naming it. Tamper C: a session copy dated before the bill: DEAD END, unless a master
    list taken after the bill shows none of its bills moved after the copy; one that did: DEAD END."""
    os.makedirs(t)
    n, idx = ed_page(t, 2019), fl_index(f'{t}/2020/index.html')
    law = f'{t}/law.html'; open(law, 'w').write('<html><body><p>An act relating to boats; amending s. 327.02, F.S.</p>' + '<p>Words of the act.</p>' * 200 + '</body></html>')
    loc = {'fl-790.33@2019-08-16': {**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{idx}', 'laws': [{'session_id': '1650', 'bill_number': 'H2', 'url': f'file://{law}'}]}}
    need = [('FL-H-6009-2020', 'fl:790.33', '2019-08-16')]
    bills = {1650: [['2019-03-05'], ['2019-07-10|Passed', '2019-07-15|Approved by Governor', '2019-07-16|Chapter No. 2019-200'],
                    ['2019-07-20|Filed'], ['2019-06-20|Approved by Governor', '2019-07-08|Chapter No. 2019-169']], 1600: [['2018-03-01']]}
    ds = fl_ds(f'{t}/ds', FL_LISTS, bills)
    pf = cited_proof_module()
    assert pf.sessions_active('fl', FL19, '2019-08-16', ds), 'fixture: a session met in the window, so the no-session rule fails'
    laws, _ = pf.laws_enacted('fl', FL19, '2019-08-16', ds)
    assert laws == [('1650', 'H2', '2019-07-15')], ('only H2 became law in the window: a filing and a later chapter number are not laws', laws)
    p, S = cited_prove(f'{t}/ok', need, loc, ds=ds)
    assert 'PROVEN FL-H-6009-2020 fl:790.33' in p.stdout, p.stdout + p.stderr
    v = json.load(open(f'{S}/law/state-fl/fl-790.33.json'))['versions'][0]
    assert v['proof']['detail'].startswith('no law: edition with cut-off 2019-07-03 alone') and '1650 H2 (2019-07-15' in v['proof']['detail'], v['proof']
    assert v['covers_until'] == v['as_of'] == '2019-08-16', v
    # tamper A: the law names the section
    cite = f'{t}/cite.html'; open(cite, 'w').write(open(law).read().replace('amending s. 327.02', 'amending s. 790.33'))
    assert 's. 790.33' in open(cite).read(), 'tamper A applied'
    locA = {k: {**r, 'laws': [{'session_id': '1650', 'bill_number': 'H2', 'url': f'file://{cite}'}]} for k, r in loc.items()}
    p, S = cited_prove(f'{t}/a', need, locA, ds=ds)
    assert 'DEAD END FL-H-6009-2020' in p.stdout and "names '790.33'" in p.stdout and 'PROVEN' not in p.stdout, p.stdout
    chap = f'{t}/chap.html'; open(chap, 'w').write(open(law).read().replace('amending s. 327.02', 'repealing chapter 790'))
    p, S = cited_prove(f'{t}/a2', need, {k: {**r, 'laws': [{'session_id': '1650', 'bill_number': 'H2', 'url': f'file://{chap}'}]} for k, r in loc.items()}, ds=ds)
    assert 'DEAD END FL-H-6009-2020' in p.stdout and 'chapter 790' in p.stdout, p.stdout
    # tamper B: no text for the law
    locB = {k: {kk: vv for kk, vv in r.items() if kk != 'laws'} for k, r in loc.items()}
    assert 'laws' not in locB['fl-790.33@2019-08-16'], 'tamper B applied'
    p, S = cited_prove(f'{t}/b', need, locB, ds=ds)
    assert 'DEAD END FL-H-6009-2020' in p.stdout and 'no text in the located record: 1650 H2 (2019-07-15)' in p.stdout, p.stdout
    # tamper C: copies dated before the bill
    dsC = fl_ds(f'{t}/dsC', FL_LISTS, bills, built='2019-08-01')
    p, S = cited_prove(f'{t}/c', need, loc, ds=dsC)
    assert 'DEAD END FL-H-6009-2020' in p.stdout and 'dated 2019-08-01' in p.stdout, p.stdout
    os.makedirs(f'{dsC}/_masterlists')
    for sid in (1650, 1700):
        ml = {'session': {'session_id': sid}, '0': {'number': 'H1', 'last_action_date': '2019-07-20'}}
        json.dump({'fetched_at': '2026-12-16T12:00:00+00:00', 'data': {'masterlist': ml}}, open(f'{dsC}/_masterlists/FL-{sid}.json', 'w'))
    p, S = cited_prove(f'{t}/c2', need, loc, ds=dsC)
    assert 'PROVEN FL-H-6009-2020' in p.stdout, ('a master list taken after the bill, with no later action, covers the copy', p.stdout)
    json.dump({'fetched_at': '2026-12-16T12:00:00+00:00', 'data': {'masterlist': {'session': {'session_id': 1650}, '0': {'number': 'H9', 'last_action_date': '2019-08-10'}}}},
              open(f'{dsC}/_masterlists/FL-1650.json', 'w'))
    p, S = cited_prove(f'{t}/c3', need, loc, ds=dsC)
    assert 'DEAD END FL-H-6009-2020' in p.stdout and 'with an action after 2019-08-01, e.g. H9' in p.stdout, p.stdout


@check
def cited_proof_session_coverage(t):
    """Controller ruling R8: sessions_active is None (not proof) unless _lists/<XX>.json exists and every listed session
    overlapping the window's years has its folder on disk. An Open States folder (<XX>-9000xx) never stands in for a
    missing LegiScan session, but an action inside the window in one still marks its session active. The window
    includes the bill's date: an action on that day counts."""
    pf = cited_proof_module(); os.makedirs(t)
    outside = [['2019-03-05']]
    ds = fl_ds(f'{t}/ds', FL_LISTS, {1650: outside})
    assert pf.sessions_active('fl', '2019-06-30', '2019-08-16', ds) == [], 'covered, nothing inside'
    dsE = fl_ds(f'{t}/dsE', FL_LISTS, {1650: outside + [['2019-08-16']]})
    assert any('1650' in s for s in pf.sessions_active('fl', '2019-06-30', '2019-08-16', dsE) or []), 'an action on the bill date counts'
    lists = FL_LISTS + [(1660, 2019, 2019, '2019 Special Session A')]
    ds2 = fl_ds(f'{t}/ds2', lists, {1650: outside})
    os.makedirs(f'{ds2}/FL-900001/FL/2019-Session/bill')
    json.dump({'bill': {'bill_number': 'H9', 'session': {'year_start': 2019, 'year_end': 2019}, 'history': [{'date': '2019-02-01', 'action': 'x'}]}},
              open(f'{ds2}/FL-900001/FL/2019-Session/bill/H9.json', 'w'))
    assert not os.path.exists(f'{ds2}/FL-1660'), 'tamper applied: the listed special session has no folder'
    assert pf.sessions_active('fl', '2019-06-30', '2019-08-16', ds2) is None
    assert '1660' in pf.session_coverage('fl', '2019-06-30', '2019-08-16', ds2)[1], pf.session_coverage('fl', '2019-06-30', '2019-08-16', ds2)
    # an Open States action inside the window marks its session active
    ds3 = fl_ds(f'{t}/ds3', FL_LISTS, {1650: outside})
    os.makedirs(f'{ds3}/FL-900001/FL/2019-Session/bill')
    json.dump({'bill': {'bill_number': 'H9', 'session': {'year_start': 2019, 'year_end': 2019, 'session_name': '2019 Special Session B'},
                        'history': [{'date': '2019-07-20', 'action': 'Filed'}]}}, open(f'{ds3}/FL-900001/FL/2019-Session/bill/H9.json', 'w'))
    got = pf.sessions_active('fl', '2019-06-30', '2019-08-16', ds3)
    assert got and any('900001' in s for s in got), got
    assert pf.sessions_active('fl', '2019-06-30', '2019-08-16', None) is None and pf.sessions_active('fl', '2019-06-30', '2019-08-16', f'{t}/none') is None


@check
def cited_proof_dataset_gaps(t):
    """Fix round 1, I3: missing data is never proof. sessions_active is None when a covering folder has a bill file that
    does not read, holds no bill files, or cannot be shown to hold a copy dated on or after the bill date (its
    hash.md5 against the list's dataset_hash and dataset_date, .legiscan.json downloaded_at, or _downloads.log)."""
    pf = cited_proof_module(); os.makedirs(t)
    W = ('fl', '2019-06-30', '2019-08-16')
    def fresh(name, **kw): return fl_ds(f'{t}/{name}', FL_LISTS, {1650: [['2019-03-05'], ['2019-04-01']]}, **kw)
    assert pf.sessions_active(*W, fresh('ok')) == []
    ds = fresh('bad'); open(f'{ds}/FL-1650/FL/2019-Session/bill/H2.json', 'w').write('{"bill": {"history": [')
    assert open(f'{ds}/FL-1650/FL/2019-Session/bill/H2.json').read().endswith('['), 'tamper applied: a truncated bill file'
    assert pf.sessions_active(*W, ds) is None and 'does not read' in pf.session_coverage(*W, ds)[1]
    ds = fresh('empty')
    for f in glob.glob(f'{ds}/FL-1650/FL/*/bill/*.json'): os.remove(f)
    assert not glob.glob(f'{ds}/FL-1650/FL/*/bill/*.json'), 'tamper applied: no bill files'
    assert pf.sessions_active(*W, ds) is None and 'no bill files' in pf.session_coverage(*W, ds)[1]
    ds = fresh('old', built='2019-08-01'); assert json.load(open(f'{ds}/_lists/FL.json'))[1]['dataset_date'] < '2019-08-16', 'tamper applied: an old copy'
    assert pf.sessions_active(*W, ds) is None and 'dated 2019-08-01' in pf.session_coverage(*W, ds)[1]
    ds = fresh('nohash'); open(f'{ds}/FL-1650/FL/2019-Session/hash.md5', 'w').write('f' * 32 + '\n')
    assert open(f'{ds}/FL-1650/FL/2019-Session/hash.md5').read().strip() != json.load(open(f'{ds}/_lists/FL.json'))[1]['dataset_hash'], 'tamper applied: hash differs'
    assert pf.sessions_active(*W, ds) is None and 'no date on record' in pf.session_coverage(*W, ds)[1]
    open(f'{ds}/_downloads.log', 'w').write(f'2026-12-07T09:01:18+00:00 FL-1650 {"f" * 32}\n')   # the log shows when that copy came
    assert pf.sessions_active(*W, ds) == []
    json.dump({'session_id': 1650, 'partial': True}, open(f'{ds}/FL-1650/.legiscan.json', 'w'))
    assert pf.sessions_active(*W, ds) is None, 'a partial copy has no date'


@check
def cited_proof_reuse_covers(t):
    """Review Focus 5: a stored edition version whose bracket closes 2020-06-30 is REUSED for a bill dated 2020-01-10 (the
    bill joins cited_by) and is a new proof for a bill dated 2021-01-10. covers() is the rule for each kind."""
    pf = cited_proof_module(); os.makedirs(t)
    S = f'{t}/store'; os.makedirs(f'{S}/law/state-fl')
    stored = {'as_of': '2019-08-16', 'covers_until': '2020-06-30',
              'proof': {'kind': 'edition', 'from': '2019-06-30', 'detail': 'the 2019 and 2020 editions, same wording', 'url': 'https://www.flsenate.gov/Laws/Statutes/2019/790.33',
                        'url2': 'https://www.flsenate.gov/Laws/Statutes/2020/790.33'},
              'text': 'Field of regulation ... is a violation of this section.', 'url': 'https://www.flsenate.gov/Laws/Statutes/2019/790.33',
              'provenance': {'fetched_by': 'cited_law.py prove', 'fetched_at': '2026-12-01T00:00:00Z', 'method': 'curl',
                             'saved_copy': {'path': 'cited-law/raw/state-fl/fl-790.33@2019-06-30.00000000.html', 'sha256': '0' * 64}}}
    json.dump({'citation_key': 'fl:790.33', 'scope': 'state:fl', 'citation': 's. 790.33, F.S.', 'versions': [stored], 'cited_by': ['FL-H-1-2020']},
              open(f'{S}/law/state-fl/fl-790.33.json', 'w'))
    assert pf.covers(stored, '2020-01-10') and not pf.covers(stored, '2021-01-10') and not pf.covers(stored, '2019-06-30') and not pf.covers(stored, '2020-06-30')
    nosess = {**stored, 'covers_until': '2019-08-16'}
    assert pf.covers(nosess, '2019-08-16') and not pf.covers(nosess, '2019-08-17') and not pf.covers(nosess, '2019-08-01'), 'a no-session version covers only its own bill'
    hist = {**stored, 'covers_until': '2026-12-01', 'proof': {'kind': 'history', 'detail': 'x', 'url': stored['url'], 'quote': 'SECTION HISTORY PL 2015, c. 327 (NEW).'}}
    assert pf.covers(hist, '2017-03-01') and not pf.covers(hist, '2015-05-01') and not pf.covers(hist, '2027-01-05'), 'history'
    act = {**stored, 'proof': {'kind': 'act', 'from': '2024-03-07', 'detail': 'x', 'url': stored['url']}}
    assert pf.covers(act, '2024-12-11') and not pf.covers(act, '2024-03-07'), 'act'
    n, n1 = ed_page(t, 2020), ed_page(t, 2021)
    loc = {'fl-790.33': {**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{n1}', 'cutoff': FL20, 'cutoff2': FL21}}
    p, _ = cited_prove(t, [('FL-H-2-2020', 'fl:790.33', '2020-01-10'), ('FL-H-3-2021', 'fl:790.33', '2021-01-10')], loc, store=S)
    assert 'REUSED FL-H-2-2020 fl:790.33' in p.stdout and 'PROVEN FL-H-3-2021 fl:790.33' in p.stdout, p.stdout + p.stderr
    law = json.load(open(f'{S}/law/state-fl/fl-790.33.json'))
    assert law['cited_by'] == ['FL-H-1-2020', 'FL-H-2-2020', 'FL-H-3-2021'], law['cited_by']
    assert sorted(v['proof']['from'] for v in law['versions']) == ['2019-06-30', FL20], law['versions']


@check
def cited_proof_dead_end_written_once(t):
    """A failing proof appends one dead end ({at, scope, query_or_url "cited-law <key> for <bill> (<date>): <reason>",
    result nothing, by}); a second run inside 183 days appends none. A need with no located record, a collector's
    `none` record and a need with no bill_date are dead ends too. A broken needs file, a needs row that does not parse
    and a missing --located folder exit 2."""
    os.makedirs(t)
    n = ed_page(t, 2019)
    loc = {'fl-790.33@2019-08-16': {**CPF_EDITION, 'url': f'file://{n}', 'start_words': 'words that are not on the page'},
           'fl-790.34': {'citation_key': 'fl:790.34', 'none': 'searched flsenate.gov 2019 and 2020'}}
    needs = [('FL-H-1-2020', 'fl:790.33', '2019-08-16'), ('FL-H-1-2020', 'fl:790.34', '2019-08-16'), ('FL-H-1-2020', 'fl:790.35', '2019-08-16'),
             ('FL-H-1-2020', 'fl:790.36', '')]
    two = {'fl:790.34': 2, 'fl:790.35': 2}   # final review I1+I2: a collector's `none`, or no record, is a dead end only after its two runs
    p, S = cited_prove(t, needs, loc, runs=two)
    de = dead_ends(S)
    assert len(de) == 4 and all(d['result'] == 'nothing' and d['by'] == 'cited_law.py prove' and d['scope'] == 'state:fl' for d in de), de
    assert de[0]['query_or_url'].startswith('cited-law fl:790.33 for FL-H-1-2020 (2019-08-16): ') and 'start_words' in de[0]['query_or_url'], de[0]
    assert 'searched flsenate.gov' in de[1]['query_or_url'] and 'no located record after 2 collector runs' in de[2]['query_or_url'] and 'bill_date' in de[3]['query_or_url'], de
    assert p.stdout.count('DEAD END ') == 4, p.stdout
    p2, _ = cited_prove(t, needs, loc, runs=two)
    assert len(dead_ends(S)) == 4 and p2.stdout.count('DEAD END ') == 4 and 'already on file' in p2.stdout, (dead_ends(S), p2.stdout)
    # a dead end older than one season is retried, and the new line is not a duplicate of the old one
    old = dead_ends(S); old[0]['at'] = '2026-01-01'
    open(f'{S}/dead-ends.jsonl', 'w').write(''.join(json.dumps(d) + '\n' for d in old))
    cited_prove(t, needs[:1], loc)
    again = dead_ends(S); assert len(again) == 5 and again[4]['query_or_url'] != again[0]['query_or_url'], again
    backend = os.path.normpath(os.path.join(HERE, '..', '..'))
    if not os.path.isdir(f'{backend}/node_modules'): print('SKIP source-store validate: no node_modules')
    else:
        v = subprocess.run(['npx', 'tsx', 'scripts/source-store.ts', 'validate', '--root', S], cwd=backend, capture_output=True, text=True)
        assert v.returncode == 0, v.stdout + v.stderr
    open(f'{t}/bad.tsv', 'w').write('not\ta\tneeds\tfile\n')
    b = run('cited_law.py', 'prove', '--needs', f'{t}/bad.tsv', '--located', f'{t}/located', '--research', f'{t}/research', '--store', S, ok=False)
    assert b.returncode == 2, (b.returncode, b.stderr)
    open(f'{t}/short.tsv', 'w').write('\t'.join(CL_COLS) + '\nFL-H-1-2020\tstate:fl\tfl:790.33\n')
    b = run('cited_law.py', 'prove', '--needs', f'{t}/short.tsv', '--located', f'{t}/located', '--research', f'{t}/research', '--store', S, ok=False)
    assert b.returncode == 2 and 'does not parse' in b.stderr, (b.returncode, b.stderr)
    assert not os.path.exists(f'{t}/no-such-dir'), 'tamper applied: the located folder is missing'
    b = run('cited_law.py', 'prove', '--needs', f'{t}/needs.tsv', '--located', f'{t}/no-such-dir', '--research', f'{t}/research', '--store', S, ok=False)
    assert b.returncode == 2 and 'located' in b.stderr, (b.returncode, b.stderr)


@check
def cited_proof_store_validates(t):
    """After a PROVEN run, `source-store validate` on the store exits 0 (the Python writer and the zod schema agree).
    Prints SKIP when node_modules is absent."""
    backend = os.path.normpath(os.path.join(HERE, '..', '..'))
    os.makedirs(t)
    n, n1 = ed_page(t, 2019), ed_page(t, 2020)
    me = me_page(f'{t}/me.html')
    p, S = cited_prove(t, [('FL-H-6009-2020', 'fl:790.33', '2019-08-16')], {'fl-790.33': {**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{n1}'}})
    assert p.stdout.count('PROVEN ') == 1, p.stdout + p.stderr
    # the host check is live in these runs: the Maine page with a Florida effective URL is refused, with a Maine one proven
    me_loc = {'me-25-2003-A': {'citation_key': 'me:25-2003-A', 'kind': 'history', 'url': f'file://{me}', 'start_words': CPF_ME_FIRST,
                               'end_words': CPF_ME_END, 'quote': CPF_HIST}}
    p, _ = cited_prove(f'{t}/me1', [('ME-LD-598-2017', 'me:25-2003-A', '2017-03-01')], me_loc, env=FL_EFFECTIVE, runs={'me:25-2003-A': 2})
    assert 'DEAD END ME-LD-598-2017' in p.stdout and ('official hosts' in p.stdout or 'current-law page' in p.stdout), p.stdout
    p, _ = cited_prove(f'{t}/me2', [('ME-LD-598-2017', 'me:25-2003-A', '2017-03-01')], me_loc, store=S, env={'STAGE5_TEST_EFFECTIVE': CPF_ME_URL})
    assert p.stdout.count('PROVEN ') == 1, p.stdout + p.stderr
    assert glob.glob(f'{t}/research/cited-law/raw/state-fl/fl-790.33@{FL19}.*.html'), 'the raw page is saved under the research root'
    if not os.path.isdir(f'{backend}/node_modules'): print('SKIP source-store validate: no node_modules'); return
    v = subprocess.run(['npx', 'tsx', 'scripts/source-store.ts', 'validate', '--root', S], cwd=backend, capture_output=True, text=True)
    assert v.returncode == 0, v.stdout + v.stderr
    law = json.load(open(f'{S}/law/state-me/me-25-2003-A.json')); assert law['versions'][0]['proof']['kind'] == 'history', law


# ---------- cited_law.py locate (Task 5) ----------

WT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))   # the worktree: locate reads the collector template there
FL_URL = 'https://www.flsenate.gov/Laws/Statutes/{}/790.33'
FL_START, FL_END = 'Field of regulation of firearms and ammunition preempted.', 's. 1, ch. 2011-109.'


def fl_live_page(path, year, section='790.33', body=True):
    """A page shaped as flsenate.gov serves a section (read live 2026-12-15): SectionNumber, Catchline, SectionBody and
    History spans inside the site's navigation. body=False: the edition's index, which the site serves for a section
    the edition no longer holds."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    nav = '<div class="nav">' + 'Home Senators Committees Session Laws Statutes Constitution ' * 40 + '</div>'
    sec = (f'<div class="Section"><span class="SectionNumber">{section}&#x2003;</span><span class="Catchline"><span class="CatchlineText">'
           f'{FL_START}</span><span class="EmDash">&#x2014;</span></span><span class="SectionBody"><div class="Subsection">'
           f'<span class="Number">(1)&#x2003;</span><span class="Text Intro Justify">PREEMPTION.<span class="EmDash">&#x2014;</span>The Legislature '
           f'occupies the whole field of regulation of firearms and ammunition.</span></div><div class="Subsection"><span class="Number">(2)&#x2003;'
           f'</span><span class="Text">SHORT TITLE.<span class="EmDash">&#x2014;</span>This section may be cited as the Joe Carlucci Uniform '
           f'Firearms Act.</span></div></span><div class="History"><span class="HistoryTitle">History.</span><span class="EmDash">&#x2014;'
           f'</span><span class="HistoryText">ss. 1, 2, 3, 4, ch. 87-23; {FL_END}</span></div></div>')
    open(path, 'w').write(f'<html><body>{nav}<h1>The {year} Florida Statutes</h1><p>Chapter 790 WEAPONS AND FIREARMS Entire Chapter '
                          f'SECTION 33</p>{sec if body else "<p>Select a title.</p>"}{nav}</body></html>')
    return path


def cl_needs_file(path, needs):
    """A needs TSV from [(bill, key, bill_date, kind)]."""
    with open(path, 'w') as fh:
        fh.write('\t'.join(CL_COLS) + '\n')
        for bill, key, d, kind in needs:
            scope = 'federal' if key.startswith('us:') else f'state:{key[:2]}'
            fh.write('\t'.join([bill, scope, key, f'cited {key}', 'act' if kind == 'act-repeal' else 'section', kind, d]) + '\n')
    return path


def cited_locate(t, needs, *extra, store=None, pages=None, ok=True):
    """Run `cited_law.py locate` on needs [(bill, key, bill_date, kind)]; returns (run, run dir)."""
    os.makedirs(t, exist_ok=True)
    cl_needs_file(f'{t}/needs.tsv', needs)
    R = f'{t}/run'
    env = {'STAGE5_TEST_PAGES': pages} if pages else {}
    p = run('cited_law.py', 'locate', '--needs', f'{t}/needs.tsv', '--out', R, '--store', store or f'{t}/store', '--worktree', WT, *extra,
            env=env, ok=ok)
    return p, R


def jobs_rows(R):
    f = f'{R}/collect/jobs.tsv'
    if not os.path.exists(f): return []
    lines = open(f).read().splitlines()
    assert lines and lines[0].split('\t') == ['name', 'prompt_file', 'model', 'tools'], ('the jobs.tsv header wave.py reads', lines[:1])
    return [dict(zip(['name', 'prompt_file', 'model', 'tools'], l.split('\t'))) for l in lines[1:]]


def sc_act_store(t, sha=None):
    """A store holding SC-H-3594-2024, enrolled, whose saved copy (under the saved root <t>/saved-root) is Act No. 111 of
    2024. sha: the saved_copy sha256 to record (default: the file's own)."""
    S, root = f'{t}/store', f'{t}/saved-root'
    os.makedirs(f'{S}/instruments/state-sc', exist_ok=True); os.makedirs(f'{root}/saved', exist_ok=True)
    page = (f'<html><body><div class="nav">{"South Carolina General Assembly 125th Session " * 40}</div><p>3/14/2024 Act No. 111</p>'
            '<p>(Text matches printed bills.)</p><h2>Act No. 111 of 2024</h2><p>AN ACT TO AMEND THE SOUTH CAROLINA CODE OF LAWS BY ENACTING THE '
            '"SOUTH CAROLINA CONSTITUTIONAL CARRY/SECOND AMENDMENT PRESERVATION ACT OF 2024".</p><p>SECTION 1. This act may be cited as the act.</p>'
            '<p>SECTION 27. This act takes effect upon approval by the Governor.</p><p>Ratified the 7th day of March, 2024.</p>'
            '<p>Approved the 14th day of March, 2024.</p><p>This web page was last updated on June 7, 2024</p></body></html>')
    open(f'{root}/saved/sc-3594-enrolled.htm', 'w').write(page)
    real = hashlib.sha256(page.encode()).hexdigest()
    json.dump({'id': 'SC-H-3594-2024', 'scope': 'state:sc', 'title': 'H 3594 (South Carolina Constitutional Carry), Act No. 111 (R121) (125th Session, 2023-2024)',
               'urls': ['https://www.scstatehouse.gov/sess125_2023-2024/bills/3594.htm'], 'version': 'enrolled', 'single_subject': [], 'votes': [],
               'provenance': {'fetched_by': 'fixture', 'fetched_at': '2026-10-29T00:00:00Z', 'method': 'curl',
                              'saved_copy': {'path': 'saved/sc-3594-enrolled.htm', 'sha256': sha or real}}},
              open(f'{S}/instruments/state-sc/SC-H-3594-2024.json', 'w'))
    return S, root, f'{root}/saved/sc-3594-enrolled.htm'


@check
def cited_locate_uses_the_store_act(t):
    """Spec step 2 (a): an "Act N of YYYY" need whose act is an enrolled instrument in the store with a saved copy (SC Act
    111 of 2024 is SC-H-3594-2024) gets a located `act` record, with no agent: the act's official URL, anchors and
    act_date read from the saved copy (ratified 2024-03-07, approved 2024-03-14: the later date, the copy's last line),
    and `prove` proves that record on the same page. Tamper:
    the saved copy's sha256 on record does not match the file: no act record, a collector job instead."""
    S, root, saved = sc_act_store(t)
    need = [('SC-S-145-2025', 'sc:act-111-2024', '2024-12-11', 'act-repeal')]
    p, R = cited_locate(f'{t}/a', need, '--saved-root', root, store=S)
    rec = json.load(open(f'{R}/located/sc-act-111-2024@2024-12-11.json'))
    assert rec['kind'] == 'act' and rec['citation_key'] == 'sc:act-111-2024' and rec['act_date'] == '2024-03-14', rec
    assert rec['url'] == 'https://www.scstatehouse.gov/sess125_2023-2024/bills/3594.htm', rec
    assert rec['start_words'].startswith('AN ACT TO AMEND') and rec['end_words'] == 'Approved the 14th day of March, 2024.', rec
    assert jobs_rows(R) == [] and not glob.glob(f'{R}/collect/*.md'), ('no agent for an act the store holds', jobs_rows(R))
    assert 'LOCATED sc:act-111-2024@2024-12-11 act' in p.stdout, p.stdout + p.stderr
    pf = cited_proof_module()
    with test_env(STAGE5_TEST_EFFECTIVE=rec['url']):
        v = pf.prove_act({**rec, 'url': f'file://{saved}'}, '2024-12-11', f'{t}/raw/state-sc', None)
    assert v['proof']['kind'] == 'act' and v['proof']['from'] == '2024-03-14' and v['text'].startswith('AN ACT') and 'Ratified the 7th' in v['text'], v
    # tamper: the sha256 on record is not the saved file's
    S2, root2, _ = sc_act_store(f'{t}/bad', sha='0' * 64)
    assert json.load(open(f'{S2}/instruments/state-sc/SC-H-3594-2024.json'))['provenance']['saved_copy']['sha256'] == '0' * 64, 'tamper applied'
    p, R = cited_locate(f'{t}/b', need, '--saved-root', root2, store=S2)
    assert not glob.glob(f'{R}/located/*.json') and [r['name'] for r in jobs_rows(R)] == ['collect-sc-act-111-2024'], (os.listdir(R), p.stdout)


@check
def cited_locate_fl_edition_urls(t):
    """Spec step 2 (b): a Florida need dated 2019-08-16 gets the 2019 and 2020 edition URLs of flsenate.gov (N = the latest
    edition whose cut-off is before the bill, and N+1), each edition's cut-off from EDITION_SITES, and anchors the
    script read from edition N's section heading pattern; `prove` proves the record on the same pages. When edition
    N+1 does not hold the section (the site serves the edition's index), url2 and cutoff2 are left out. The URL forms
    of Minnesota and the US Code are pinned too, and Oregon's edition is listed but not used (two-column PDFs)."""
    cl = cited_law_module()
    assert cl.EDITION_SITES['fl']['url'](2019, '790.33') == FL_URL.format(2019)
    assert cl.EDITION_SITES['mn']['url'](2020, '624.714') == 'https://www.revisor.mn.gov/statutes/2020/cite/624.714'
    assert cl.EDITION_SITES['us']['url'](2018, '18-922') == 'https://www.govinfo.gov/link/uscode/18/922?year=2018&link-type=html'
    assert cl.EDITION_SITES['or']['url'](2019, '166.377') == 'https://www.oregonlegislature.gov/bills_laws/Archive/2019ors166.pdf'
    assert [cl.EDITION_SITES['fl']['cutoff'](y) for y in (2019, 2020)] == [FL19, FL20] and cl.EDITION_SITES['mn']['cutoff'](2020) == '2020-10-21'
    assert cl.EDITION_SITES['or']['cutoff'](2019) is None and cl.EDITION_SITES['fl']['cutoff'](2099) is None
    P = f'{t}/pages/www.flsenate.gov/Laws/Statutes'
    n, n1 = fl_live_page(f'{P}/2019/790.33', 2019), fl_live_page(f'{P}/2020/790.33', 2020)
    p, R = cited_locate(f'{t}/a', [('FL-H-6009-2020', 'fl:790.33', '2019-08-16', 'repeal')], pages=f'{t}/pages')
    rec = json.load(open(f'{R}/located/fl-790.33@2019-08-16.json'))
    assert (rec['kind'], rec['url'], rec['url2'], rec['cutoff'], rec['cutoff2']) == ('edition', FL_URL.format(2019), FL_URL.format(2020), FL19, FL20), rec
    assert rec['start_words'].startswith(FL_START[:30]) and rec['end_words'].endswith(FL_END), rec
    assert jobs_rows(R) == [], jobs_rows(R)
    pf = cited_proof_module()
    v = pf.prove_edition({**rec, 'url': f'file://{n}', 'url2': f'file://{n1}'}, '2019-08-16', f'{t}/raw/state-fl', None)   # each page judged by its own path year
    assert v['text'].startswith(FL_START) and v['text'].endswith(FL_END) and v['covers_until'] == FL20, v
    # N+1 no longer holds the section: the index page
    fl_live_page(f'{t}/pages2/www.flsenate.gov/Laws/Statutes/2019/790.33', 2019)
    fl_live_page(f'{t}/pages2/www.flsenate.gov/Laws/Statutes/2020/790.33', 2020, body=False)
    assert FL_START not in open(f'{t}/pages2/www.flsenate.gov/Laws/Statutes/2020/790.33').read(), 'tamper applied: N+1 lacks the section'
    p, R = cited_locate(f'{t}/b', [('FL-H-6009-2020', 'fl:790.33', '2019-08-16', 'repeal')], pages=f'{t}/pages2')
    rec = json.load(open(f'{R}/located/fl-790.33@2019-08-16.json'))
    assert rec['url'] == FL_URL.format(2019) and 'url2' not in rec and 'cutoff2' not in rec and rec['cutoff'] == FL19, rec
    # edition N itself lacks the section: no record, a collector job
    p, R = cited_locate(f'{t}/c', [('FL-H-6009-2020', 'fl:790.33', '2019-08-16', 'repeal')], pages=f'{t}/nothing-here')
    assert not glob.glob(f'{R}/located/*.json') and [r['name'] for r in jobs_rows(R)] == ['collect-fl-790.33'], (p.stdout, p.stderr)
    assert 'PATTERN FAILED fl:790.33@2019-08-16' in p.stdout, p.stdout


@check
def cited_locate_writes_a_collector_job(t):
    """Spec step 2 (c): a need no store record or pattern covers (Ohio R.C. 9.68) gets one collector prompt
    <run>/collect/oh-9.68.md, filled from templates/stage5-cited-law-collector-prompt.md with nothing left in {{ }}, naming
    the Ohio hosts, the bill's date and the located file it writes; and one jobs.tsv row in the form wave.py reads
    (model sonnet, tools WebSearch,WebFetch,Write), which `wave.py --print` accepts."""
    p, R = cited_locate(t, [('OH-SB-1-2023', 'oh:9.68', '2023-03-01', 'repeal'), ('OH-HB-2-2023', 'oh:9.68', '2023-05-01', 'repeal')])
    rows = jobs_rows(R)
    assert len(rows) == 1, rows
    r = rows[0]
    assert (r['name'], r['model'], r['tools']) == ('collect-oh-9.68', 'sonnet', 'WebSearch,WebFetch,Write') and r['prompt_file'] == f'{R}/collect/oh-9.68.md', r
    assert os.path.isabs(r['prompt_file']), r
    text = open(r['prompt_file']).read()
    assert '{{' not in text and '}}' not in text, re.findall(r'\{\{[^}]*\}\}', text)
    for w in ('codes.ohio.gov', 'legislature.ohio.gov', '`oh:9.68`', '2023-03-01', f'{R}/located/oh-9.68.json', 'Internet Archive', 'Justia',
              'Casetext', 'LexisNexis', '"none"', 'SECTION HISTORY PL 2015', 'Effective: April 9, 2025'):
        assert w in text, (w, text[:400])
    assert '<!--' not in text, 'the template comment is not part of the prompt'
    assert json.load(open(f'{R}/tries.json')) == {'oh:9.68': 0}, 'a job written is not a run: nothing counted yet'
    w = run('wave.py', r'%s/collect/jobs.tsv' % R, '--out', f'{t}/wave', '--print', ok=False)
    assert w.returncode == 0 and 'collect-oh-9.68' in w.stdout and 'claude-sonnet' in w.stdout, (w.returncode, w.stdout, w.stderr)


@check
def cited_locate_skips_covered_and_dead(t):
    """Spec step 2: a need with a covering store version (REUSED by prove) or a dead end younger than 183 days gets no job;
    a dead end 200 days old is retried and gets one."""
    S = f'{t}/store'; os.makedirs(f'{S}/law/state-oh')
    ver = {'as_of': '2016-03-01', 'covers_until': '2026-12-01',
           'proof': {'kind': 'history', 'detail': 'x', 'url': 'https://codes.ohio.gov/ohio-revised-code/section-9.67', 'quote': 'Effective: March 1, 2001'},
           'text': 'x', 'url': 'https://codes.ohio.gov/ohio-revised-code/section-9.67',
           'provenance': {'fetched_by': 'cited_law.py prove', 'fetched_at': '2026-12-01T00:00:00Z', 'method': 'curl',
                          'saved_copy': {'path': 'cited-law/raw/state-oh/oh-9.67@x.html', 'sha256': '0' * 64}}}
    json.dump({'citation_key': 'oh:9.67', 'scope': 'state:oh', 'citation': 'R.C. 9.67', 'versions': [ver], 'cited_by': ['OH-SB-0-2016']},
              open(f'{S}/law/state-oh/oh-9.67.json', 'w'))
    pf = cited_proof_module(); assert pf.covers(ver, '2019-03-01'), 'fixture: the stored version covers the bill'
    now = datetime.date.today()
    with open(f'{S}/dead-ends.jsonl', 'w') as fh:
        for key, age in (('oh:9.68', 10), ('oh:9.69', 200)):
            fh.write(json.dumps({'at': (now - datetime.timedelta(days=age)).isoformat(), 'scope': 'state:oh', 'result': 'nothing', 'by': 'cited_law.py prove',
                                 'query_or_url': pf.dead_end_prefix(key, 'OH-SB-1-2019', '2019-03-01') + 'nothing found'}) + '\n')
    needs = [('OH-SB-1-2019', k, '2019-03-01', 'repeal') for k in ('oh:9.67', 'oh:9.68', 'oh:9.69')]
    p, R = cited_locate(t, needs, store=S)
    assert [r['name'] for r in jobs_rows(R)] == ['collect-oh-9.69'], (jobs_rows(R), p.stdout)
    assert 'COVERED OH-SB-1-2019 oh:9.67' in p.stdout and 'DEAD END ON FILE OH-SB-1-2019 oh:9.68' in p.stdout, p.stdout


@check
def cited_locate_guard_stops_at_two(t):
    """The runbook and the runaway guard (final review I1+I2): locate -> wave -> prove, repeated until locate writes no
    jobs. A collector that writes a `none` record gets its second run: prove prints RETRY (exit 4) and moves the record
    aside, locate moves the result aside and writes the job again (run 2 of 2), and after the second `none` prove writes
    the dead end and locate writes no job. The guard counts runs from the result files on disk: a key that still needs a
    job after two runs is a fault (`GUARD <key>`, exit 3) while the other key's job is still written. Control: a tools
    copy with the guard at 3 must fail this check."""
    need = [('OH-SB-1-2023', 'oh:9.68', '2023-03-01', 'repeal'), ('OH-SB-2-2023', 'oh:9.69', '2023-03-01', 'repeal')]
    R = f'{t}/run'
    def wave(key):   # what wave.py and the collector leave: a result, and the record the collector writes
        os.makedirs(f'{R}/collect/wave', exist_ok=True)
        json.dump({'is_error': False, 'result': 'none'}, open(f'{R}/collect/wave/collect-{key.replace(":", "-")}.result.json', 'w'))
        json.dump({'citation_key': key, 'none': 'searched codes.ohio.gov'}, open(f'{R}/located/{key.replace(":", "-")}.json', 'w'))
    def prove(ok=True):
        return run('cited_law.py', 'prove', '--needs', f'{t}/needs.tsv', '--located', f'{R}/located', '--research', f'{t}/research',
                   '--store', f'{t}/store', ok=ok)
    p, _ = cited_locate(t, need[:1])
    assert [r['name'] for r in jobs_rows(R)] == ['collect-oh-9.68'] and 'run 1 of 2' in p.stdout, (jobs_rows(R), p.stdout)
    wave('oh:9.68')
    p = prove(ok=False)
    assert p.returncode == 4 and 'RETRY OH-SB-1-2023 oh:9.68' in p.stdout and dead_ends(f'{t}/store') == [], (p.returncode, p.stdout, p.stderr)
    assert not os.path.exists(f'{R}/located/oh-9.68.json'), 'the record is moved aside, so locate writes the job again'
    p, _ = cited_locate(t, need[:1])
    assert [r['name'] for r in jobs_rows(R)] == ['collect-oh-9.68'] and 'run 2 of 2' in p.stdout, (jobs_rows(R), p.stdout)
    assert os.path.exists(f'{R}/collect/wave/collect-oh-9.68.result.run1.json') and not os.path.exists(f'{R}/collect/wave/collect-oh-9.68.result.json'), \
        'the first result is moved aside, so the wave runs the job again'
    assert json.load(open(f'{R}/tries.json')) == {'oh:9.68': 1}, 'tries.json reports the runs on file'
    wave('oh:9.68')
    p = prove()
    assert 'DEAD END OH-SB-1-2023 oh:9.68' in p.stdout and len(dead_ends(f'{t}/store')) == 1, p.stdout
    p, _ = cited_locate(t, need[:1])
    assert jobs_rows(R) == [] and 'DEAD END ON FILE OH-SB-1-2023 oh:9.68' in p.stdout, (jobs_rows(R), p.stdout)
    # the fault: two runs on file and the key still needs a job (its dead end gone, no record)
    os.remove(f'{t}/store/dead-ends.jsonl'); os.remove(f'{R}/located/oh-9.68.json')
    assert len(glob.glob(f'{R}/collect/wave/collect-oh-9.68.result*.json')) == 2 and not os.path.exists(f'{R}/located/oh-9.68.json'), 'tamper applied'
    p3, _ = cited_locate(t, need, ok=False)
    assert p3.returncode == 3 and 'GUARD oh:9.68' in p3.stderr and 'GUARD oh:9.69' not in p3.stderr, (p3.returncode, p3.stdout, p3.stderr)
    assert [r['name'] for r in jobs_rows(R)] == ['collect-oh-9.69'], jobs_rows(R)


@check
def cited_proof_edition_cutoff_from_the_site(t):
    """Controller ruling R13a: for a state in EDITION_SITES the located record's cutoff and cutoff2 must be the site's own
    cut-off for the edition year in the URL; the record is not trusted for the day. Tampers: the cut-off a month early
    (same year); cutoff2 a month late; an Oregon edition record (Oregon's cut-off is not verified: refused). The US
    edition year is read from the govinfo URL's year=, not a 4-digit path segment (us:42-1983), and a US edition whose
    cut-off falls in the next January (found by the live run) proves; the year before's cut-off is refused."""
    pf = cited_proof_module(); os.makedirs(t)
    n, n1 = ed_page(t, 2019), ed_page(t, 2020)
    loc = {**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{n1}'}
    raw = f'{t}/raw/state-fl'
    pf.prove_edition(loc, '2019-08-16', raw, None)   # the untampered record proves
    early = {**loc, 'cutoff': '2019-06-08'}; assert early['cutoff'][:4] == FL19[:4] and early['cutoff'] != FL19, 'tamper applied: same year, a month early'
    cpf_refused(pf.prove_edition, early, '2019-08-16', raw, None, word='EDITION_SITES')
    late = {**loc, 'cutoff2': '2020-10-21'}; assert late['cutoff2'][:4] == FL20[:4] and late['cutoff2'] != FL20, 'tamper applied: cutoff2 a month late'
    cpf_refused(pf.prove_edition, late, '2019-08-16', raw, None, word='EDITION_SITES')
    os.makedirs(f'{t}/or/2019'); orp = cp_page(f'{t}/or/2019/166.377.html', edition='2019')
    orl = {**CPF_EDITION, 'citation_key': 'or:790.33', 'url': f'file://{orp}', 'cutoff': '2019-09-29'}; orl.pop('cutoff2')
    with test_env(STAGE5_TEST_EFFECTIVE='https://www.oregonlegislature.gov/bills_laws/Archive/2019ors166.pdf'):
        cpf_refused(pf.prove_edition, orl, '2019-12-01', f'{t}/raw/state-or', None, word='no verified cut-off')
    link = 'https://www.govinfo.gov/link/uscode/42/1983?year=2018&link-type=html'
    assert pf.url_years(link) == ['1983'], 'tamper applied: a 4-digit section reads as a path year'
    assert pf.edition_year('us', link) == '2018' and pf.edition_year('fl', FL_URL.format(2019)) == '2019', 'the site\'s own year form'
    assert pf.EDITION_SITES['us']['cutoff'](2018) == '2019-01-14' and pf.EDITION_SITES['us']['cutoff'](2025) is None
    # a US Code edition is current through January of the NEXT year (live, 2026-12-15): the 2018 edition's cut-off is
    # 2019-01-14, and the edition-year check (ruling I2) reads the site's own cut-off year, so the record proves
    os.makedirs(f'{t}/us/2018'); os.makedirs(f'{t}/us/2019')
    u18, u19 = cp_page(f'{t}/us/2018/922.html', heading='§922', edition='2018', site='us'), cp_page(f'{t}/us/2019/922.html', heading='§922', edition='2019', site='us')
    usl = {**CPF_EDITION, 'citation_key': 'us:18-922', 'url': f'file://{u18}', 'url2': f'file://{u19}', 'cutoff': '2019-01-14', 'cutoff2': '2020-01-24'}
    assert usl['cutoff'][:4] != '2018', 'fixture: the cut-off year is not the edition year'
    v = pf.prove_edition(usl, '2019-03-01', f'{t}/raw/federal', None)   # no stand-in: each page's final URL is its own file URL
    assert v['proof']['from'] == '2019-01-14' and v['covers_until'] == '2020-01-24', v
    cpf_refused(pf.prove_edition, {**usl, 'cutoff': '2018-01-12'}, '2019-03-01', f'{t}/raw/federal', None, word='EDITION_SITES')


@check
def cited_proof_history_cutoff_from_the_site(t):
    """Fix round 1 (Task 5), I1: a history record's `cutoff` (an older edition) is not trusted. It is accepted only for an
    EDITION_SITES state, and must be the site's own cut-off for the edition year in the URL. Tampers: a Minnesota 2020
    edition with a guessed cut-off 2020-12-31 for a bill of 2020-12-20 (the real 2020-10-21 misses the December 2020
    special session) refuses; the real cut-off then refuses as before the bill; a Maine record with a cutoff refuses
    (Maine proves history only on its current-law page)."""
    pf = cited_proof_module(); os.makedirs(f'{t}/mn/2020')
    page = hist_page(f'{t}/mn/2020/624.714.html', '624.714', '1975 c 378 s 4; 2017 c 95 art 3 s 25', site='mn')
    loc = {'citation_key': 'mn:624.714', 'kind': 'history', 'url': f'file://{page}', 'start_words': CPF_ME_START, 'end_words': CPF_ME_END,
           'quote': '2017 c 95 art 3 s 25', 'cutoff': '2020-10-21'}
    raw = f'{t}/raw/state-mn'
    with test_env(STAGE5_TEST_EFFECTIVE='https://www.revisor.mn.gov/statutes/2020/cite/624.714'):
        v = pf.prove_history(loc, '2020-09-01', raw, None)   # the site's own cut-off, a bill before it: proven
        assert v['covers_until'] == '2020-10-21', v
        guess = {**loc, 'cutoff': '2020-12-31'}; assert guess['cutoff'] > pf.EDITION_SITES['mn']['cutoff'](2020), 'tamper applied: a cut-off later than the site\'s'
        cpf_refused(pf.prove_history, guess, '2020-12-20', raw, None, word='EDITION_SITES')
        cpf_refused(pf.prove_history, loc, '2020-12-20', raw, None, word='before the bill')
    me = me_page(f'{t}/me.html')
    mel = {'citation_key': 'me:25-2003-A', 'kind': 'history', 'url': f'file://{me}', 'start_words': CPF_ME_FIRST, 'end_words': CPF_ME_END,
           'quote': CPF_HIST, 'cutoff': '2026-01-01'}
    assert 'me' not in pf.EDITION_SITES, 'fixture: Maine has no verified edition cut-offs'
    with test_env(STAGE5_TEST_EFFECTIVE=CPF_ME_URL):
        cpf_refused(pf.prove_history, mel, '2017-03-01', f'{t}/raw/state-me', None, word='only for a state with verified edition')


@check
def cited_proof_edition_compares_the_whole_section(t):
    """Fix round 1 (Task 5), I2: the bracket compares editions N and N+1 over the WHOLE section, not the 12,000 characters
    shown. Tamper: two editions identical in their first 12,000 characters and different after refuse ("differ"); the
    wording shown stays cut at 12,000."""
    pf = cited_proof_module(); os.makedirs(t)
    n, n1 = ed_page(t, 2019, pad=14000), ed_page(t, 2020, pad=14100)
    cp = cited_page_module()
    a, b = (cp.page_text(x)[0] for x in (n, n1))
    ca, cb = (cp.extract(x, '790.33', CP_START, CP_END, 12000) for x in (a, b))
    fa, fb = (cp.extract(x, '790.33', CP_START, CP_END, 10 ** 9) for x in (a, b))
    assert ca == cb and fa != fb and len(fa) > 12000, 'tamper applied: same first 12,000 characters, different after'
    loc = {**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{n1}'}
    cpf_refused(pf.prove_edition, loc, '2019-08-16', f'{t}/raw/state-fl', None, word='differ')
    v = pf.prove_edition({**loc, 'url2': f'file://{ed_page(f"{t}/same", 2020, pad=14000)}'}, '2019-08-16', f'{t}/raw2/state-fl', None)
    assert v['text'].endswith('[cut at 12000 characters]') and v['covers_until'] == FL20, v['text'][-60:]


# ---------- final whole-branch review fixes (2026-12-15) ----------

@check
def cited_proof_edition_refuses_a_collector_cutoff(t):
    """Final review C1: outside EDITION_SITES an edition record's cut-offs are the collector's own, and are never proof.
    Reviewer's repro: a Tennessee record, identical pages under /2019/ and /2020/, cutoff 2019-01-01 and cutoff2
    2020-12-31, a bill of 2020-11-01: refused (it was PROVEN). Florida with the site's cut-offs still proves."""
    pf = cited_proof_module()
    for y in ('2019', '2020'):
        os.makedirs(f'{t}/p/{y}'); cp_page(f'{t}/p/{y}/39-17-1313.html', heading='39-17-1313', edition=y)
    a, b = (open(f'{t}/p/{y}/39-17-1313.html').read().replace(y, '') for y in ('2019', '2020'))
    assert a == b and 'tn' not in pf.EDITION_SITES, 'tamper applied: the same wording in both editions, and Tennessee has no verified cut-offs'
    loc = {'citation_key': 'tn:39-17-1313', 'kind': 'edition', 'url': f'file://{t}/p/2019/39-17-1313.html', 'url2': f'file://{t}/p/2020/39-17-1313.html',
           'start_words': CP_START, 'end_words': CP_HIST, 'cutoff': '2019-01-01', 'cutoff2': '2020-12-31'}
    cpf_refused(pf.prove_edition, loc, '2020-11-01', f'{t}/raw/state-tn', None, word='no verified edition cut-offs for tn')
    cpf_refused(pf.prove_edition, {k: v for k, v in loc.items() if k not in ('url2', 'cutoff2')}, '2020-11-01', f'{t}/raw/state-tn', None,
                word='no verified edition cut-offs for tn')   # edition N alone (the no-session route) too
    assert not glob.glob(f'{t}/raw/state-tn/*'), 'refused before any page is fetched'
    n, n1 = ed_page(f'{t}/fl', 2019), ed_page(f'{t}/fl', 2020)
    v = pf.prove_edition({**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{n1}'}, '2019-08-16', f'{t}/raw/state-fl', None)
    assert v['covers_until'] == FL20, v
    T = open(os.path.join(WT, '.claude/skills/season-topic-prep/templates/stage5-cited-law-collector-prompt.md')).read()
    assert '`edition` is accepted only for Florida, Minnesota and the US Code' in T, 'the collector template allows `edition` only for FL, MN and the US Code'


def retry_fixture(t, needs, located, runs):
    """cited_prove on fl needs [(bill, key, date)] with records {name: rec} and runs {key: n}; ok=False."""
    return cited_prove(t, needs, located, runs=runs, ok=False)


@check
def cited_prove_retries_a_collector_none(t):
    """Final review I1+I2: a collector's `none` record with one run on file is not a dead end: RETRY <bill> <key> (collector
    run 1 of 2), no dead-end line, the record moved aside (<key>.json.run1) so locate writes the job again, exit 4."""
    rec = {'fl-790.34': {'citation_key': 'fl:790.34', 'none': 'searched flsenate.gov'}}
    p, S = retry_fixture(t, [('FL-H-1-2020', 'fl:790.34', '2019-08-16')], rec, {'fl:790.34': 1})
    assert os.path.exists(f'{t}/collect/wave/collect-fl-790.34.result.json'), 'tamper applied: one collector run on file'
    assert p.returncode == 4 and 'RETRY FL-H-1-2020 fl:790.34' in p.stdout and '(collector run 1 of 2)' in p.stdout, (p.returncode, p.stdout, p.stderr)
    assert 'DEAD END' not in p.stdout and dead_ends(S) == [], (p.stdout, dead_ends(S))
    assert not os.path.exists(f'{t}/located/fl-790.34.json') and os.path.exists(f'{t}/located/fl-790.34.json.run1'), os.listdir(f'{t}/located')


@check
def cited_prove_retries_each_bill_of_a_key(t):
    """Final review I1+I2: two bills cite one key whose collector record (one run on file) proves neither: both print
    RETRY, neither gets a dead end, and the one record is moved aside once."""
    os.makedirs(t); bad = me_page(f'{t}/me.html')
    rec = {'me-25-2003-A': {'citation_key': 'me:25-2003-A', 'kind': 'history', 'url': f'file://{bad}', 'start_words': CPF_ME_FIRST,
                            'end_words': 'words that are not on the page', 'quote': CPF_HIST}}
    assert 'words that are not on the page' not in open(bad).read(), 'tamper applied: the record cannot prove'
    p, S = cited_prove(t, [('ME-LD-1-2017', 'me:25-2003-A', '2017-03-01'), ('ME-LD-2-2019', 'me:25-2003-A', '2019-03-01')], rec,
                       runs={'me:25-2003-A': 1}, env={'STAGE5_TEST_EFFECTIVE': CPF_ME_URL}, ok=False)
    assert p.returncode == 4 and 'RETRY ME-LD-1-2017 me:25-2003-A' in p.stdout and 'RETRY ME-LD-2-2019 me:25-2003-A' in p.stdout, (p.returncode, p.stdout)
    assert dead_ends(S) == [] and sorted(os.listdir(f'{t}/located')) == ['me-25-2003-A.json.run1'], (dead_ends(S), os.listdir(f'{t}/located'))


@check
def cited_prove_dead_end_after_two_runs(t):
    """Final review I1+I2: the dead end comes after the second collector run, not the first. One run on file: a `none`
    record and a key with no record are RETRY / NOT LOOKED UP (exit 4). After the second run (the result moved aside,
    a new result and the collector's new `none` record): both are dead ends (exit 0). A store-act or pattern record
    (<key>@<date>.json) that fails is a dead end at once, whatever the runs."""
    n = ed_page(t, 2019)
    none = {'citation_key': 'fl:790.34', 'none': 'searched flsenate.gov'}
    rec = {'fl-790.34': none, 'fl-790.33@2019-08-16': {**CPF_EDITION, 'url': f'file://{n}', 'start_words': 'words that are not on the page'}}
    needs = [('FL-H-1-2020', 'fl:790.33', '2019-08-16'), ('FL-H-1-2020', 'fl:790.34', '2019-08-16'), ('FL-H-1-2020', 'fl:790.35', '2019-08-16')]
    p, S = retry_fixture(t, needs, rec, {'fl:790.34': 1, 'fl:790.35': 1})
    assert p.returncode == 4 and 'RETRY FL-H-1-2020 fl:790.34' in p.stdout and 'NOT LOOKED UP FL-H-1-2020 fl:790.35' in p.stdout, (p.returncode, p.stdout, p.stderr)
    assert [d['query_or_url'].split(' for ')[0] for d in dead_ends(S)] == ['cited-law fl:790.33'], ('only the pattern record is a dead end at once', dead_ends(S))
    for key in ('fl:790.34', 'fl:790.35'):   # the second run: the first result moved aside by locate, a new one
        stem = f"{t}/collect/wave/collect-{key.replace(':', '-')}"; os.replace(f'{stem}.result.json', f'{stem}.result.run1.json')
    wave_results(f'{t}/collect/wave', 'fl:790.34', 1); wave_results(f'{t}/collect/wave', 'fl:790.35', 1)
    assert len(glob.glob(f'{t}/collect/wave/collect-fl-790.34.result*.json')) == 2, 'tamper applied: two runs on file'
    p, S = retry_fixture(t, needs, {'fl-790.34': none}, {})
    assert p.returncode == 0 and 'DEAD END FL-H-1-2020 fl:790.34' in p.stdout and 'DEAD END FL-H-1-2020 fl:790.35' in p.stdout, (p.returncode, p.stdout, p.stderr)
    assert 'RETRY' not in p.stdout and len(dead_ends(S)) == 3, (p.stdout, dead_ends(S))


@check
def cited_prove_not_looked_up_stops_the_prompts(t):
    """Final review I1+I2 and the spec anti-goal: a need with no located record and no collector run on file was never
    looked up. prove prints NOT LOOKED UP, writes no dead end and exits 4, and `bill_readers.py prompts` then refuses
    the bill (exit 2): it is never shown as "not found"."""
    P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, 'Section 790.33, Florida Statutes, is repealed.')
    p, _ = cited_prove(f'{t}/prove', [(CR_FL_BILL, 'fl:790.33', CR_FL_DATE)], {}, store=S, ok=False)
    assert not os.listdir(f'{t}/prove/located') and not os.path.exists(f'{t}/prove/collect/wave'), 'tamper applied: no record, no run'
    assert p.returncode == 4 and f'NOT LOOKED UP {CR_FL_BILL} fl:790.33' in p.stdout and 'DEAD END' not in p.stdout, (p.returncode, p.stdout, p.stderr)
    assert dead_ends(S) == [], dead_ends(S)
    q, D = cited_prompts(t, P, T, S, ok=False)
    assert q.returncode == 2 and f'cited law not looked up for {CR_FL_BILL}: fl:790.33' in q.stderr and not os.path.exists(D), (q.returncode, q.stderr)


@check
def cited_proof_refuses_a_cut_section(t):
    """Final review I3: anchors that end inside the section are refused, never shown as the whole section. Reviewer's
    repro: a Maine page with subsections 1 and 2, end_words at the end of subsection 1 (it was PROVEN with subsection 1
    only). Also: a Florida edition record whose end_words stop before the history line (the site's pattern runs on);
    a Utah record (no verified history marker, and its dated version file is not a current page)."""
    pf = cited_proof_module(); os.makedirs(t)
    page = me_page(f'{t}/me.html')
    whole = {'citation_key': 'me:25-2003-A', 'kind': 'history', 'url': f'file://{page}', 'start_words': '1. Preemption. The State intends',
             'end_words': CPF_ME_END, 'quote': CPF_HIST}
    cut = {**whole, 'end_words': 'concerning the regulation of firearms.'}
    txt = open(page).read()
    assert txt.index(cut['end_words']) < txt.index('2. Exception') < txt.index('SECTION HISTORY'), 'tamper applied: end_words end subsection 1'
    with test_env(STAGE5_TEST_EFFECTIVE=CPF_ME_URL):
        v = pf.prove_history(whole, '2017-03-01', f'{t}/raw/state-me', None)
        assert v['text'].endswith(CPF_ME_END) and '2. Exception' in v['text'], v['text']
        cpf_refused(pf.prove_history, cut, '2017-03-01', f'{t}/raw/state-me', None, word='not the end of the section')
    n, n1 = ed_page(t, 2019), ed_page(t, 2020)
    fl = {**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{n1}', 'end_words': CP_END}
    assert open(n).read().index(CP_END) < open(n).read().index(CP_HIST), 'tamper applied: end_words stop before the history line'
    cpf_refused(pf.prove_edition, fl, '2019-08-16', f'{t}/raw/state-fl', None, word='do not span the whole section')
    ut = hist_page(f'{t}/ut.html', '76-7-313', 'Amended by Chapter 330, 2023 General Session')
    utl = {'citation_key': 'ut:76-7-313', 'kind': 'history', 'url': f'file://{ut}', 'start_words': CPF_ME_START, 'end_words': CPF_ME_END,
           'quote': 'Amended by Chapter 330, 2023 General Session'}
    with test_env(STAGE5_TEST_EFFECTIVE='https://le.utah.gov/xcode/Title76/Chapter7/76-7-S313.html'):
        cpf_refused(pf.prove_history, utl, '2024-03-01', f'{t}/raw/state-ut', None, word='no verified history marker for ut')
    dated = 'https://le.utah.gov/xcode/Title76/Chapter7/C76-7-S313_2023050320230503.html'
    assert not pf.CURRENT_PAGE['ut'].match(dated), 'a dated Utah version file is not the current-law page'


def ky_pdf(path, lines):
    """A one-page PDF with each line at its own left offset [(points in, text)], so pdftotext -layout indents it as a
    KRS section PDF is: the heading's run-on lines indented, the text at the left margin."""
    esc = lambda l: l.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')
    stream = 'BT /F1 11 Tf ' + ' '.join(f'1 0 0 1 {40 + x} {740 - 14 * i} Tm ({esc(l)}) Tj' for i, (x, l) in enumerate(lines)) + ' ET'
    objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
            f'<< /Length {len(stream)} >>\nstream\n{stream}\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>']
    out, offs = '%PDF-1.4\n', []
    for i, o in enumerate(objs, 1): offs.append(len(out)); out += f'{i} 0 obj\n{o}\nendobj\n'
    x = len(out); out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n' + ''.join(f'{o:010d} 00000 n \n' for o in offs)
    out += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n'
    open(path, 'wb').write(out.encode('latin-1')); return path


@check
def cited_proof_history_starts_at_the_section(t):
    """Final review N1: on a current-law page start_words must begin the section's text: between the state's section
    heading (SECTION_HEADING, read off the live pages) and start_words only whitespace and one first-subsection label
    (1. (1) (a) (A)) may stand. Reviewer's repro: a Maine page with subsections 1 and 2, start_words at "2. Exception"
    and the right end_words, was PROVEN with subsection 2 only. Passes: a section whose text starts right after the
    "1." label (as the stored me:25-2004 does: "§2004. Penalty" then "1. False statements."); Ohio from its laws-body
    "(A)"; Kentucky after a heading that runs on to an indented line. Refused: the repro; Ohio from "(B)"; Kentucky
    from "(2)"; a state with no heading pattern (Maine's entry removed, nothing else changed)."""
    pf = cited_proof_module(); os.makedirs(t)
    foot = f'<div>SECTION HISTORY</div><p>{CPF_HIST}</p><div class="foot">{CPF_ME_FOOT} {"y " * 300}</div></body></html>'
    nav = f'<html><body><div class="nav">Maine Revised Statutes Title 25 {"x " * 700}</div>'
    open(f'{t}/me.html', 'w').write(f'{nav}{ME_H3}§2003-A. Field of regulation preempted</h3><p>1. Preemption. The State intends to occupy and '
                                    'preempt the entire field of legislation concerning the regulation of firearms.</p><p>2. Exception. A '
                                    f'municipality may not ban carrying in any public park, and this section {CPF_ME_END}</p>{foot}')
    cut = {'citation_key': 'me:25-2003-A', 'kind': 'history', 'url': f'file://{t}/me.html', 'start_words': '2. Exception. A municipality may not',
           'end_words': CPF_ME_END, 'quote': CPF_HIST}
    txt = open(f'{t}/me.html').read()
    assert txt.index('</h3>') < txt.index('1. Preemption') < txt.index(cut['start_words']), 'tamper applied: start_words skip subsection 1'
    with test_env(STAGE5_TEST_EFFECTIVE=CPF_ME_URL):
        cpf_refused(pf.prove_history, cut, '2017-03-01', f'{t}/raw/state-me', None, word='start_words is not the start of the section')
        v = pf.prove_history({**cut, 'start_words': '1. Preemption. The State intends'}, '2017-03-01', f'{t}/raw/state-me', None)
        assert v['text'].startswith('1. Preemption.') and '2. Exception' in v['text'], v['text']
    # right after the "1." label: the live Maine form of a subsection headnote
    open(f'{t}/me4.html', 'w').write(f'{nav}{ME_H3}§2004. Penalty</h3><div class="MRSSubSection"><div class="mrs-text indpara"><span class="headnote">'
                                     '1.\xa0\n False statements.\xa0\n</span>A person who knowingly makes a false statement commits a Class D crime.'
                                     f'</div></div><div class="MRSSubSection"><p>2. Fine. A fine {CPF_ME_END}</p></div>{foot}')
    me4 = {'citation_key': 'me:25-2004', 'kind': 'history', 'url': f'file://{t}/me4.html', 'start_words': 'False statements. A person who knowingly',
           'end_words': CPF_ME_END, 'quote': CPF_HIST}
    with test_env(STAGE5_TEST_EFFECTIVE='https://legislature.maine.gov/statutes/25/title25sec2004.html'):
        v = pf.prove_history(me4, '2017-03-01', f'{t}/raw/state-me', None)
        assert v['text'].startswith('False statements.') and v['text'].endswith(CPF_ME_END), v['text']
        cpf_refused(pf.prove_history, {**me4, 'start_words': 'A person who knowingly makes'}, '2017-03-01', f'{t}/raw/state-me', None,
                    word='start_words is not the start of the section')   # the headnote is text, not a label
        # a state with no verified heading pattern refuses (one thing changed: Maine's entry removed)
        pf.SECTION_HEADING.pop('me'); assert 'me' not in pf.SECTION_HEADING and 'me' in pf.HISTORY_MARKER, 'tamper applied: no heading pattern'
        cpf_refused(pf.prove_history, me4, '2017-03-01', f'{t}/raw/state-me', None, word='no verified section heading for me')
    # Ohio: the text starts at the laws-body element, after the heading and the page furniture
    oh = (f'<html><body><nav>{"x " * 700}</nav><section class="laws-header"><h1>Section 9.68 <span class=\'codes-separator\'>|</span> Regulation of '
          'arms prohibited.</h1><div class="breadcrumbs">Ohio Revised Code / General Provisions</div></section><div class="laws-section-info">'
          'Effective: April 9, 2025 Latest Legislation: Senate Bill 58</div><section class="laws-body"><span><p>(A) The individual right to keep '
          'and bear arms is protected.</p><p>(B) A political subdivision may not regulate firearms.</p></span></section><div>Last updated January 21, '
          f'2025 at 4:49 PM</div><div>Available Versions of this Section {"y " * 300}</div></body></html>')
    open(f'{t}/oh.html', 'w').write(oh)
    ohl = {'citation_key': 'oh:9.68', 'kind': 'history', 'url': f'file://{t}/oh.html', 'start_words': '(A) The individual right to keep',
           'end_words': 'may not regulate firearms.', 'quote': 'Effective: April 9, 2025'}
    with test_env(STAGE5_TEST_EFFECTIVE='https://codes.ohio.gov/ohio-revised-code/section-9.68'):
        assert pf.section_start('oh', f'{t}/oh.html', '9.68', ohl['start_words']) is None
        assert pf.section_start('oh', f'{t}/oh.html', '9.68', 'The individual right to keep') is None
        assert '(B) A political' in oh, 'tamper applied: a later subsection'
        cpf_refused(pf.section_start, 'oh', f'{t}/oh.html', '9.68', '(B) A political subdivision', word='start_words is not the start of the section')
        cpf_refused(pf.section_start, 'oh', f'{t}/oh.html', '9.681', '(A) The individual right to keep', word='section headings for 9.681')
    if not shutil.which('pdftotext'): print('SKIP kentucky pdf: pdftotext not installed'); return
    ky = ky_pdf(f'{t}/ky.pdf', [(0, '237.115 Construction of KRS 237.110 -- Prohibition by local government units of'),
                                (30, 'carrying concealed deadly weapons in governmental buildings.'),
                                (0, '(1) Except as provided in KRS 527.020, nothing contained in KRS 237.109 shall'), (0, 'be construed to limit.'),
                                (0, '(2) A unit of government may prohibit the carrying of deadly weapons.'),
                                (90, 'Effective: June 27, 2019'), (90, 'History: Amended 2019 Ky. Acts ch. 100, sec. 1.')])
    assert pf.section_start('ky', ky, '237.115', '(1) Except as provided in KRS 527.020') is None
    cpf_refused(pf.section_start, 'ky', ky, '237.115', '(2) A unit of government may', word='start_words is not the start of the section')
    # a heading that never ends with "." before the text at the margin is refused, not read as running into the text
    ky2 = ky_pdf(f'{t}/ky2.pdf', [(0, '237.115 Construction of KRS 237.110'), (0, '(1) Except as provided in KRS 527.020. Nothing more.'),
                                  (0, '(2) A unit of government may prohibit.'), (90, 'Effective: June 27, 2019')])
    cpf_refused(pf.section_start, 'ky', ky2, '237.115', '(2) A unit of government', word='does not end with "."')
    # a catchline with no final period, run on into an indented text line that ends in "." (a subsection's run-on indent)
    ky3 = ky_pdf(f'{t}/ky3.pdf', [(0, '237.115 Construction of KRS 237.110 -- Prohibition by local government units'),
                                  (30, 'of carrying concealed deadly weapons in governmental buildings'),
                                  (36, 'nothing contained in KRS 237.109 shall be construed to limit.'),
                                  (0, '(2) A unit of government may prohibit the carrying of deadly weapons.'), (90, 'Effective: June 27, 2019')])
    lay = subprocess.run(['pdftotext', '-layout', ky3, '-'], capture_output=True, text=True).stdout.splitlines()
    ind = [len(l) - len(l.lstrip()) for l in lay[1:3]]
    assert ind[0] != ind[1] and not lay[1].rstrip().endswith('.') and lay[2].rstrip().endswith('.'), ('tamper applied: two run-on indents', lay[:4])
    cpf_refused(pf.section_start, 'ky', ky3, '237.115', '(2) A unit of government', word='different indents or past 4 lines')


@check
def cited_proof_judges_the_served_url(t):
    """Final review I4: a page is judged by the URL that served it (fetch returns curl's final URL). Tamper: the record
    names the 2019 edition and the page is served from the 2020 edition's URL (STAGE5_TEST_EFFECTIVE): refused. The
    same pages with the 2019 URL serving edition N prove."""
    pf = cited_proof_module(); os.makedirs(t)
    n, n1 = ed_page(t, 2019), ed_page(t, 2020)
    loc = {**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{n1}'}
    other = FL_URL.format(2020)
    assert pf.edition_year('fl', other) == '2020' != pf.edition_year('fl', loc['url']) == '2019', 'tamper applied: the final URL names another year'
    with test_env(STAGE5_TEST_EFFECTIVE=other):
        cpf_refused(pf.prove_edition, loc, '2019-08-16', f'{t}/raw/state-fl', None, word='served from')
    v = pf.prove_edition(loc, '2019-08-16', f'{t}/raw2/state-fl', None)
    assert v['covers_until'] == FL20, v
    # a 4-digit bill number in the served URL is not an edition year (scstatehouse.gov serves bills/3594.htm from bills/3594)
    open(f'{t}/act.html', 'w').write('<html><body>' + '<p>nav</p>' * 300 + '<h2>Act No. 111 of 2024</h2><p>AN ACT TO AMEND THE CODE. Ratified March 7, 2024.</p></body></html>')
    act = {'citation_key': 'sc:act-111-2024', 'kind': 'act', 'url': f'file://{t}/act.html', 'start_words': 'AN ACT TO AMEND', 'end_words': 'Ratified March 7, 2024.', 'act_date': '2024-03-07'}
    served = 'https://www.scstatehouse.gov/sess125_2023-2024/bills/3594'
    assert pf.url_years(served) == ['3594'], 'tamper applied: the served URL has a 4-digit segment that is no year'
    with test_env(STAGE5_TEST_EFFECTIVE=served):
        assert pf.prove_act(act, '2024-12-11', f'{t}/raw/state-sc', None)['proof']['kind'] == 'act'
    assert pf.edition_year('sc', served) is None
    cp = cited_page_module()
    with test_env(STAGE5_TEST_EFFECTIVE=other):
        got = cp.fetch(f'file://{n}', f'{t}/out', 'x.html', 'fl')
    assert len(got) == 3 and got[2] == other, got


@check
def bill_readers_prompts_cut_note_names_the_dropped(t):
    """Final review T6: when the {{CITED}} block is cut at 30,000 characters, the note names the items cut short or left
    out, so none is lost without a word."""
    P, S, S5, T = cited_readers_fixture(t, 'fl', CR_FL_BILL, 'Sections 790.33 and 790.34, Florida Statutes, are repealed.')
    cited_law_file(S, 'state:fl', 'fl:790.33', 's. 790.33, F.S.', [cited_version(text=CR_FL_TEXT + ' word' * 9000)], [])
    cited_law_file(S, 'state:fl', 'fl:790.34', 's. 790.34, F.S.', [cited_version(text='SECOND-SECTION-SENTINEL')], [])
    p, D = cited_prompts(t, P, T, S)
    sec = cited_section(open(f'{D}/{CR_FL_BILL}/reader-1.md').read())
    assert 'SECOND-SECTION-SENTINEL' not in sec and 'cut at 30,000 characters' in sec, 'tamper applied: the second section is past the cut'
    assert 'Cut short or left out: ' in sec and 's. 790.34, F.S.' in sec.split('Cut short or left out: ')[1], sec[-500:]


@check
def cited_law_needs_prints_a_sunset_beside_a_need(t):
    """Final review T7: a section with a need and a citation whose verb is a repeal date the bill states prints SUNSET
    for that section (no silent skip); the need stays."""
    text = 'Section 1. Section 790.33, Florida Statutes, is repealed, and section 790.34, Florida Statutes, is repealed July 1, 2027.'
    rows, p = cited_needs(t, 'fl', {'FL-H-7-2025': text})
    assert [r['citation_key'] for r in rows] == ['fl:790.33'], rows
    assert 'SUNSET FL-H-7-2025' in p.stderr and '790.34' in p.stderr.split('SUNSET FL-H-7-2025')[1], p.stderr


@check
def cited_law_needs_reads_a_leading_subsection(t):
    """Final review M1: "Subsection (3) of section 790.33, Florida Statutes, is repealed." removes subsection (3): the
    unit reads the leading form; the key stays the section."""
    rows, _ = cited_needs(t, 'fl', {'FL-H-8-2025': 'Section 2. Subsection (3) of section 790.33, Florida Statutes, is repealed.',
                                    'FL-H-9-2025': 'Section 2. Paragraph (b) of subsection (3) of section 790.33, Florida Statutes, is repealed.'})
    got = {r['bill']: (r['citation_key'], r['unit']) for r in rows}
    assert got == {'FL-H-8-2025': ('fl:790.33', 'subsection (3)'), 'FL-H-9-2025': ('fl:790.33', 'paragraph (b) of subsection (3)')}, got


@check
def cited_law_needs_skips_ohio_existing_section_boilerplate(t):
    """Final review M4: Ohio's "That existing section(s) ... of the Revised Code is (are) hereby repealed", which pairs with
    an "amended to read" section, repeals the old text the bill reprints: not a need. "That section 9.67 of the Revised
    Code is hereby repealed" still is."""
    amend = ('Section 1. That section 9.68 of the Revised Code be amended to read as follows: (A) The individual right to keep and bear '
             'arms is a fundamental individual right. ' + 'The general assembly finds the need for uniform laws. ' * 6)
    rows, _ = cited_needs(t, 'oh', {'OH-SB-1-2023': amend + ' Section 2. That existing section 9.68 of the Revised Code is hereby repealed.',
                                    'OH-SB-2-2023': amend + ' Section 2. That existing sections 9.68 and 2923.12 of the Revised Code are hereby repealed.',
                                    'OH-SB-3-2023': 'Section 1. That section 9.67 of the Revised Code is hereby repealed.'})
    assert [(r['bill'], r['citation_key']) for r in rows] == [('OH-SB-3-2023', 'oh:9.67')], rows


@check
def cited_prove_a_bad_dated_record_is_a_dead_end(t):
    """Final review N2: a record locate wrote itself (<key>@<date>.json) that is unreadable or for another key is a dead end
    at once, like any failed dated record, never RETRY (a RETRY on it would loop: nothing moves it aside and locate never
    writes a job for it). Tamper: one collector run on file for each key, so a RETRY is possible. Control: an unreadable
    collector record (<key>.json) with one run on file still prints RETRY."""
    needs = [('FL-H-1-2020', 'fl:790.33', '2019-08-16'), ('FL-H-1-2020', 'fl:790.35', '2019-08-16'), ('FL-H-1-2020', 'fl:790.36', '2019-08-16')]
    os.makedirs(f'{t}/located')
    open(f'{t}/located/fl-790.35@2019-08-16.json', 'w').write('{not json')
    open(f'{t}/located/fl-790.36.json', 'w').write('{not json')
    p, S = cited_prove(t, needs, {'fl-790.33@2019-08-16': {**CPF_EDITION, 'citation_key': 'fl:790.34'}},
                       runs={'fl:790.33': 1, 'fl:790.35': 1, 'fl:790.36': 1}, ok=False)
    assert json.load(open(f'{t}/located/fl-790.33@2019-08-16.json.bad'))['citation_key'] == 'fl:790.34', 'tamper applied: the dated record is for another key (now moved aside)'
    assert len(glob.glob(f'{t}/collect/wave/collect-fl-790.3[356].result.json')) == 3, 'tamper applied: one run on file for each key'
    assert 'DEAD END FL-H-1-2020 fl:790.33: the located record fl-790.33@2019-08-16.json is not for fl:790.33' in p.stdout, p.stdout
    assert 'DEAD END FL-H-1-2020 fl:790.35: the located record fl-790.35@2019-08-16.json is unreadable' in p.stdout, p.stdout
    assert 'RETRY FL-H-1-2020 fl:790.33' not in p.stdout and 'RETRY FL-H-1-2020 fl:790.35' not in p.stdout, p.stdout
    assert 'RETRY FL-H-1-2020 fl:790.36: the located record fl-790.36.json is unreadable' in p.stdout and p.returncode == 4, (p.returncode, p.stdout)
    assert sorted(d['query_or_url'].split(' for ')[0] for d in dead_ends(S)) == ['cited-law fl:790.33', 'cited-law fl:790.35'], dead_ends(S)


@check
def cited_proof_refuses_a_served_url_with_no_edition_year(t):
    """Final review N3: for an EDITION_SITES state (fl, mn, us) the page must be served from a URL that names an edition
    year. A redirect to the site's undated page (its current edition) is refused, not taken for the edition the record
    names. Tamper: the record names the 2019 edition and the page is served from each site's undated URL. Control: a
    South Carolina act page (not an EDITION_SITES state) served from a URL with no year is still saved."""
    pf = cited_proof_module(); os.makedirs(t)
    n, n1 = ed_page(t, 2019), ed_page(t, 2020)
    undated = {'fl': 'https://www.flsenate.gov/Laws/Statutes/790.33', 'mn': 'https://www.revisor.mn.gov/statutes/cite/624.714',
               'us': 'https://www.govinfo.gov/link/uscode/18/922?link-type=html'}
    for st, u in undated.items():
        assert st in pf.EDITION_SITES and pf.edition_year(st, u) is None and cited_page_module().host_ok(st, u), f'tamper applied: {u} is an allowed {st} URL with no year'
    loc = {**CPF_EDITION, 'url': f'file://{n}', 'url2': f'file://{n1}'}
    with test_env(STAGE5_TEST_EFFECTIVE=undated['fl']):
        cpf_refused(pf.prove_edition, loc, '2019-08-16', f'{t}/raw/state-fl', None, word='names no edition year')
    key = {'fl': 'fl:790.33', 'mn': 'mn:624.714', 'us': 'us:18-922'}
    for st, u in undated.items():
        with test_env(STAGE5_TEST_EFFECTIVE=u):
            cpf_refused(pf._save, {'citation_key': key[st]}, f'{t}/save-{st}', f'file://{n}', '2019-07-03', word='names no edition year')
        assert not [f for f in os.listdir(f'{t}/save-{st}') if not f.startswith('.')], ('a refused page is not kept', os.listdir(f'{t}/save-{st}'))
    with test_env(STAGE5_TEST_EFFECTIVE='https://www.scstatehouse.gov/sess125_2023-2024/bills/3594'):
        assert pf._save({'citation_key': 'sc:act-111-2024'}, f'{t}/save-sc', f'file://{n}', '2024-03-07')[0]
    assert pf.prove_edition(loc, '2019-08-16', f'{t}/raw2/state-fl', None)['covers_until'] == FL20


@check
def cited_law_needs_prints_ohio_existing_sections(t):
    """Final review N4: Ohio's "That existing section(s) ... is (are) hereby repealed" is not a need, but it is never
    dropped silently: needs prints `OHIO-EXISTING <bill> <first 120 characters>` on stderr (beside UNPARSED and SUNSET),
    and --audit prints it on stdout too. Tamper: a bill whose stored text holds only that line."""
    only = 'Section 2. That existing section 9.68 of the Revised Code is hereby repealed.'
    rows, p = cited_needs(t, 'oh', {'OH-SB-4-2023': only}, '--audit')
    assert json.load(open(f'{t}/store/instruments/state-oh/OH-SB-4-2023.json'))['operative_text'] == only, 'tamper applied: only that line'
    assert rows == [], rows
    line = 'OHIO-EXISTING OH-SB-4-2023 That existing section 9.68 of the Revised Code is hereby repealed.'
    assert line in p.stderr.splitlines(), p.stderr
    assert line in p.stdout.splitlines(), p.stdout


@check
def cited_locate_prints_guard_before_an_unwritable_tries_file(t):
    """An unwritable --tries-file (report only) must not hide the fault message: GUARD <key> is still printed, a warning
    names the file, and the exit is 3. Tamper: two runs on file for oh:9.68, no record, no dead end, and --tries-file
    inside a path whose parent is a regular file."""
    need = [('OH-SB-1-2023', 'oh:9.68', '2023-03-01', 'repeal')]
    R = f'{t}/run'; os.makedirs(f'{t}/store'); os.makedirs(R)
    wave_results(f'{R}/collect/wave', 'oh:9.68', 2)
    open(f'{t}/afile', 'w').write('x')
    assert len(glob.glob(f'{R}/collect/wave/collect-oh-9.68.result*.json')) == 2 and not os.path.isdir(f'{t}/afile'), 'tamper applied'
    p, _ = cited_locate(t, need, '--tries-file', f'{t}/afile/tries.json', ok=False)
    assert p.returncode == 3 and 'GUARD oh:9.68' in p.stderr and 'was not written' in p.stderr and 'Traceback' not in p.stderr, (p.returncode, p.stderr)


@check
def cited_prove_moves_a_bad_dated_record_aside_so_locate_writes_it_again(t):
    """N2 follow-up: prove's dead end for a bad dated record (<key>@<date>.json) moves the file to <name>.bad, so once
    the dead end is older than 183 days locate does not say ON FILE and writes the job again. Tamper: an unreadable
    dated record, then the dead end aged 200 days in the store."""
    need = [('OH-SB-1-2023', 'oh:9.68', '2023-03-01', 'repeal')]
    R = f'{t}/run'; os.makedirs(f'{R}/located')
    bad = f'{R}/located/oh-9.68@2023-03-01.json'
    open(bad, 'w').write('{not json')
    cl_needs_file(f'{t}/needs.tsv', need)
    assert os.path.exists(bad), 'tamper applied: the bad dated record is present'
    p = run('cited_law.py', 'prove', '--needs', f'{t}/needs.tsv', '--located', f'{R}/located', '--research', f'{t}/research', '--store', f'{t}/store')
    assert 'DEAD END OH-SB-1-2023 oh:9.68' in p.stdout and len(dead_ends(f'{t}/store')) == 1, p.stdout
    assert not os.path.exists(bad) and open(bad + '.bad').read() == '{not json', 'moved aside to .bad'
    p, _ = cited_locate(t, need)
    assert 'DEAD END ON FILE' in p.stdout and jobs_rows(R) == [], p.stdout
    f = f'{t}/store/dead-ends.jsonl'; rows = [json.loads(l) for l in open(f)]
    for r in rows: r['at'] = (datetime.date.today() - datetime.timedelta(days=200)).isoformat()
    open(f, 'w').write(''.join(json.dumps(r) + '\n' for r in rows))
    p, _ = cited_locate(t, need)
    assert 'ON FILE oh:9.68' not in p.stdout and [r['name'] for r in jobs_rows(R)] == ['collect-oh-9.68'], (p.stdout, jobs_rows(R))


@check
def cited_law_needs_ohio_existing_does_not_swallow_a_later_clause(t):
    """OH_EXISTING must not cross the first "of the Revised Code": "That existing section A of the Revised Code is
    amended ...; section B of the Revised Code is hereby repealed" falls through to normal parsing, so B is a need or
    UNPARSED, never silent. Control: the real Ohio form is still tagged OHIO-EXISTING and is not a need."""
    two = ('Section 1. That existing section 9.68 of the Revised Code is amended to read as follows: the sale of firearms is lawful; '
           'section 2923.11 of the Revised Code is hereby repealed.')
    rows, p = cited_needs(f'{t}/a', 'oh', {'OH-SB-5-2023': two}, '--audit')
    assert json.load(open(f'{t}/a/store/instruments/state-oh/OH-SB-5-2023.json'))['operative_text'] == two, 'tamper applied'
    out = p.stdout + p.stderr
    assert 'OHIO-EXISTING OH-SB-5-2023' not in out, out
    assert [r['citation_key'] for r in rows] == ['oh:2923.11'] or 'UNPARSED OH-SB-5-2023' in out, (rows, out)
    real = 'Section 2. That existing sections 9.68 and 2923.11 of the Revised Code are hereby repealed.'
    rows, p = cited_needs(f'{t}/b', 'oh', {'OH-SB-6-2023': real}, '--audit')
    assert rows == [] and 'OHIO-EXISTING OH-SB-6-2023 That existing sections 9.68 and 2923.11 of the Revised Code are hereby repealed.' in p.stderr.splitlines(), (rows, p.stderr)


@check
def cited_locate_rewrites_tries_for_every_key(t):
    """Final review N5: tries.json reports the collector runs on file for every key of the needs file, rewritten on each
    locate, not only for keys that get a job. Tamper: a stale tries.json (oh:9.68 at 1, a key not in the needs at 5),
    two runs on file for oh:9.68 and its dead end on file (so it gets no job), oh:9.69 with no date."""
    need = [('OH-SB-1-2023', 'oh:9.68', '2023-03-01', 'repeal'), ('OH-SB-2-2023', 'oh:9.69', '', 'repeal')]
    R = f'{t}/run'; os.makedirs(f'{t}/store'); os.makedirs(R)
    wave_results(f'{R}/collect/wave', 'oh:9.68', 2); cited_dead_end(f'{t}/store', 'oh:9.68', 'OH-SB-1-2023', '2023-03-01')
    json.dump({'oh:9.68': 1, 'oh:9.99': 5}, open(f'{R}/tries.json', 'w'))
    assert len(glob.glob(f'{R}/collect/wave/collect-oh-9.68.result*.json')) == 2, 'tamper applied: two runs on file'
    p, _ = cited_locate(t, need)
    assert 'DEAD END ON FILE OH-SB-1-2023 oh:9.68' in p.stdout and jobs_rows(R) == [], (p.stdout, jobs_rows(R))
    assert json.load(open(f'{R}/tries.json')) == {'oh:9.68': 2, 'oh:9.69': 0}, json.load(open(f'{R}/tries.json'))


@check
def bill_table_reads_a_yea_to_kill_the_bill_as_a_vote_against_it(t):
    """Maine 2026-11-20 (runner: "Both, with the flag"): a Yea to accept a Majority Ought Not to Pass report is a vote
    against the bill. The finding keeps its literal act and carries `against_bill`; the bill table counts it as a No,
    and a Nay on that motion as a Yes. `a` voted Yea at rung 4 and Yea to kill the rung-2 bill: one side only.
    `b` voted Nay on killing the rung-2 bill (a Yes there) and Yea at rung 4: both sides."""
    S = store(t, {'a': [('XX-HB-1-2025', 'yea', 'none'), ('XX-HB-2-2025', 'yea', 'none')],
                  'b': [('XX-HB-1-2025', 'yea', 'none'), ('XX-HB-2-2025', 'nay', 'none')]},
              {'XX-HB-1-2025': 'x', 'XX-HB-2-2025': 'y'})
    for pid in ('a', 'b'):
        f = f'{S}/findings/{pid}.json'; d = json.load(open(f)); d['findings'][1]['against_bill'] = True; json.dump(d, open(f, 'w'))
    json.dump({'topic_key': 'tp', 'bills': {'XX-HB-1-2025': {'rung': 4}, 'XX-HB-2-2025': {'rung': 2}}}, open(f'{t}/t.json', 'w'))
    open(f'{t}/ids', 'w').write('a b\n')
    run('bill_table.py', 'questions', f'{t}/t.json', '--store', S, '--ids', f'{t}/ids', '--out', f'{t}/q.md', '--state', 'xx')
    rows = op_rows(t)   # a both-sides person is a one-person case, not a question (spec 6.4)
    assert [(r['person'], r['side_a'], r['side_b']) for r in rows] == [('b', 'r2|Yes on XX-HB-2-2025 r2 nay (against the bill)', 'r4|Yes on XX-HB-1-2025 r4 yea')], rows
    p = run('bill_table.py', 'affected', f'{t}/t.json', 'XX-HB-2-2025', '--ids', f'{t}/ids', '--store', S, '--out', f'{t}/again.txt')
    assert open(f'{t}/again.txt').read().split() == ['b'], open(f'{t}/again.txt').read()
    sys.path.insert(0, TOOLS); import _against
    for m, way in [('ACC MAJ OUGHT NOT TO PASS REP', True), ('ACC MAJ ONTP REP', True), ('Accept Majority Ought Not to Pass Report from the Committee on Judiciary', True),
                   ('Accept M ajority Ought Not to Pass Report from the Committee on Judiciary', True), ('Acceptance Majority Ought Not to Pass Report', True),
                   ('Accept Majority Ought Not Pass Report from the Committee on Judiciary', True), ('acc maj otp-am by ca-a', False),
                   # as convert.py writes the motion, with the chamber first (Maine dry batch 2026-11-20: 0 of 30 flagged without it)
                   ('House ACC MAJ OUGHT NOT TO PASS REP', True), ('Senate ACCEPT MAJ ONTP RPT', True), ('House ACC MAJ OTP AS AMENDED REP', False),
                   ('ACC MAJ OTP AS AMENDED REP', False), ('Accept Majority Ought to Pass as Amended Report from the Committee on Taxation', False),
                   ('ACC MIN OUGHT NOT TO PASS REP', False), ('Enactment', False), ('', False)]:
        assert _against.against_the_bill(m) is way, m
    assert _against.act_words({'act': 'yea', 'against_bill': True}) == 'yea (a vote against the bill)' and _against.act_words({'act': 'nay'}) == 'nay'
    # a Nay on a motion to kill the bill is a vote FOR it (Maine 2026-12-01: the briefs printed it "against", 117 people)
    assert _against.act_words({'act': 'nay', 'against_bill': True}) == 'nay (a vote for the bill)', _against.act_words({'act': 'nay', 'against_bill': True})


@check
def bill_table_questions_find_both_sides_and_skip_gated(t):
    S = store(t, {'a': [('XX-HB-1-2025', 'yea', 'none'), ('XX-HB-2-2025', 'sponsor', 'none')],
                  'b': [('XX-HB-1-2025', 'yea', 'none'), ('XX-HB-2-2025', 'yea', 'multi-subject')],
                  'c': [('XX-HB-1-2025', 'yea', 'none'), ('XX-HB-2-2025', 'nay', 'none')]},
              {'XX-HB-1-2025': 'x', 'XX-HB-2-2025': 'y'})
    json.dump({'topic_key': 'tp', 'bills': {'XX-HB-1-2025': {'rung': 4}, 'XX-HB-2-2025': {'rung': 2, 'flag': 'Is a fee cut rung 4?'}}}, open(f'{t}/t.json', 'w'))
    open(f'{t}/ids', 'w').write('a b c\n')
    p = run('bill_table.py', 'questions', f'{t}/t.json', '--store', S, '--ids', f'{t}/ids', '--out', f'{t}/q.md', '--state', 'xx')
    md = open(f'{t}/q.md').read()
    assert 'Is a fee cut rung 4?' in md, md
    assert [r['person'] for r in op_rows(t)] == ['a'], op_rows(t)
    assert '1 flagged bill(s)' in p.stdout and '1 one-person case(s)' in p.stdout, p.stdout


def code(d, pid, outcome, value=None, basis='record'):
    os.makedirs(d, exist_ok=True)
    json.dump({'politician_id': pid, 'outcome': outcome, 'value': value, 'evidence_basis': basis}, open(f'{d}/{pid}.json', 'w'))


@check
def search_list_skips_only_record_seats_at_skip_rungs_and_controls(t):
    """Only a RECORD seat at a skip rung is skipped; the control is seeded, searched, and checked before adopting."""
    pids = [f'p{i:02d}' for i in range(30)]
    os.makedirs(t)
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\n' + ''.join(f'{p}\t{p.upper()}\n' for p in pids))
    R = f'{t}/rec'
    for p in pids[:24]: code(R, p, 'seated', 5)
    code(R, 'p24', 'seated', 2, 'own-words'); code(R, 'p25', 'seated', 4); code(R, 'p26', 'doesnt-fit')  # p27-29: no record-only code
    O = f'{t}/plan'
    args = ['--record-codes', R, '--roster', f'{t}/roster.tsv', '--skip-rungs', '5,2', '--control', '5', '--out', O]
    run('search_list.py', 'plan', *args)
    ctrl = [r['politician_id'] for r in csv.DictReader(open(f'{O}/control.tsv'), delimiter='\t')]
    first = open(f'{O}/control.tsv').read(); run('search_list.py', 'plan', *args)
    assert open(f'{O}/control.tsv').read() == first, 'the control must be the same on a re-run'
    search = {r['politician_id'] for r in csv.DictReader(open(f'{O}/search.tsv'), delimiter='\t')}
    assert len(ctrl) == 5 and set(ctrl) <= search
    assert {'p24', 'p25', 'p26', 'p27', 'p28', 'p29'} <= search, 'own-words, rung 4, no seat and no code are all searched'
    assert len(search) == 6 + 5
    C = f'{t}/codes'
    assert run('search_list.py', 'adopt', '--record-codes', R, '--codes', C, '--out', O, ok=False).returncode == 3, 'no full codes yet'
    for p in ctrl: code(C, p, 'seated', 5, 'joint')
    code(C, ctrl[0], 'seated', 4, 'joint')
    assert run('search_list.py', 'adopt', '--record-codes', R, '--codes', C, '--out', O, ok=False).returncode == 4, '1 in 5 changed'
    code(C, ctrl[0], 'seated', 5, 'joint')
    run('search_list.py', 'adopt', '--record-codes', R, '--codes', C, '--out', O)
    assert len(os.listdir(C)) == 24, 'every skipped person adopted, the control keeps its full code'
    assert json.load(open(f'{C}/{ctrl[0]}.json'))['evidence_basis'] == 'joint'


@check
def search_list_control_groups_draw_and_judge_each_group_apart(t):
    """--control-group: one control per group of rungs; a change in one group re-opens only that group (ruling 2026-11-13)."""
    pids = [f'p{i:02d}' for i in range(40)]
    os.makedirs(t)
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\n' + ''.join(f'{p}\t{p.upper()}\n' for p in pids))
    R = f'{t}/rec'
    for p in pids[:15]: code(R, p, 'seated', 5)
    for p in pids[15:20]: code(R, p, 'seated', 2)
    for p in pids[20:32]: code(R, p, 'seated', 3)
    for p in pids[32:36]: code(R, p, 'seated', 4)  # p36-39: no record-only code
    O = f'{t}/plan'
    args = ['--record-codes', R, '--roster', f'{t}/roster.tsv', '--control-group', '5,2:4', '--control-group', '3:3', '--out', O]
    run('search_list.py', 'plan', *args)
    ctrl = list(csv.DictReader(open(f'{O}/control.tsv'), delimiter='\t'))
    by = {g: [r['politician_id'] for r in ctrl if r['group'] == g] for g in ('5,2', '3')}
    assert (len(by['5,2']), len(by['3'])) == (4, 3), by
    assert set(by['5,2']) <= set(pids[:20]) and set(by['3']) <= set(pids[20:32]), 'each control is drawn from its own group'
    search = {r['politician_id'] for r in csv.DictReader(open(f'{O}/search.tsv'), delimiter='\t')}
    assert len(search) == 8 + 7 and set(pids[32:]) <= search, 'rung 4 and no code are searched, plus both controls'
    skipped = list(csv.DictReader(open(f'{O}/skipped.tsv'), delimiter='\t'))
    assert sum(r['group'] == '3' for r in skipped) == 9 and sum(r['group'] == '5,2' for r in skipped) == 16, skipped
    bad = run('search_list.py', 'plan', *args, '--skip-rungs', '5,2', ok=False)
    assert bad.returncode != 0 and 'control-group' in bad.stderr + bad.stdout, 'the two ways of naming skip rungs must not mix'
    C = f'{t}/codes'
    adopt = ['adopt', '--record-codes', R, '--codes', C, '--out', O]
    assert run('search_list.py', *adopt, ok=False).returncode == 3, 'no full codes yet'
    for g, v in (('5,2', None), ('3', 3)):
        for p in by[g]: code(C, p, 'seated', v or json.load(open(f'{R}/{p}.json'))['value'], 'joint')
    code(C, by['3'][0], 'seated', 2, 'joint')  # one rung 3 control person changed
    r = run('search_list.py', *adopt, ok=False)
    assert r.returncode == 4, 'any change in a group of the control fails that group'
    re_open = [x['politician_id'] for x in csv.DictReader(open(f'{O}/reopened.tsv'), delimiter='\t')]
    assert len(re_open) == 9 and set(re_open) <= set(pids[20:32]), 'only the rung 3 seats are re-opened'
    assert len(os.listdir(C)) == 7 + 16, 'the group that held is adopted; the re-opened group is not'
    assert not any(os.path.exists(f'{C}/{p}.json') for p in re_open)
    code(C, by['3'][0], 'seated', 3, 'joint')
    run('search_list.py', *adopt)
    assert len(os.listdir(C)) == 7 + 16 + 9 and not os.path.exists(f'{O}/reopened.tsv'), 'both groups hold: everyone skipped is adopted'


@check
def search_list_side_group_reports_a_move_within_the_side_and_fails_on_a_change_of_side(t):
    """`<rungs>:<n>:side` (ruling 2026-11-14, rung 4): 4 -> 5 is reported; 4 -> 3, or a lost seat, re-opens the group."""
    pids = [f'p{i:02d}' for i in range(20)]
    os.makedirs(t)
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\n' + ''.join(f'{p}\t{p.upper()}\n' for p in pids))
    R, C, O = f'{t}/rec', f'{t}/codes', f'{t}/plan'
    for p in pids[:12]: code(R, p, 'seated', 4)
    for p in pids[12:20]: code(R, p, 'seated', 3)
    args = ['--record-codes', R, '--roster', f'{t}/roster.tsv', '--control-group', '4:3:side', '--control-group', '3:3', '--out', O]
    bad = run('search_list.py', 'plan', *args, ok=False)
    assert bad.returncode != 0 and '--sides' in bad.stderr + bad.stdout, 'a :side group needs --sides'
    assert run('search_list.py', 'plan', *args, '--sides', '1,2,3/5', ok=False).returncode != 0, 'the sides must place the skipped rung'
    p = run('search_list.py', 'plan', *args, '--sides', '1,2,3/4,5')
    assert 'a move within the same side is reported' in p.stdout, p.stdout
    ctrl = list(csv.DictReader(open(f'{O}/control.tsv'), delimiter='\t'))
    by = {g: [r['politician_id'] for r in ctrl if r['group'] == g] for g in ('4', '3')}
    adopt = ['adopt', '--record-codes', R, '--codes', C, '--out', O]
    def full(moves):
        shutil.rmtree(C, ignore_errors=True)
        for g in by:
            for q in by[g]: code(C, q, 'seated', int(g), 'joint')
        for q, (o, v) in moves.items(): code(C, q, o, v, 'joint')
        return run('search_list.py', *adopt, ok=False)
    r = full({by['4'][0]: ('seated', 5)})
    assert r.returncode == 0 and '1 moved within the same side' in r.stdout and 'REPORT' in r.stdout, r.stdout
    assert len(os.listdir(C)) == 20 and not os.path.exists(f'{O}/reopened.tsv'), 'a move within the side adopts the group'
    for move in (('seated', 3), ('doesnt-fit', None), ('doesnt-fit', 5)):
        r = full({by['4'][0]: move})
        assert r.returncode == 4, (move, r.stdout)
        assert len(list(csv.DictReader(open(f'{O}/reopened.tsv'), delimiter='\t'))) == 9, 'the rung 4 group is re-opened'
    r = full({by['3'][0]: ('seated', 2)})
    assert r.returncode == 4 and 'rung 3: 1 of 3 changed; search' in r.stdout, 'a plain group still fails on any change, same side or not'


@check
def search_list_recode_only_new_findings_and_cut_short_searches(t):
    """Second pass only for a NEW on-topic finding (or no record-only code); a search that read none of the person's
    own pages is searched again once, not taken as 'found nothing'; everyone else keeps the record-only code."""
    os.makedirs(f'{t}/store/findings'); os.makedirs(f'{t}/briefs'); os.makedirs(f'{t}/plan')
    U = lambda i: f'00000000-0000-4000-8000-{i:012d}'
    a, b, c, d, e, f = (U(i) for i in range(1, 7))
    ok_places = ['campaign site https://x.example: nothing on the subject', 'blocked: https://ballotpedia.org/X (403)']
    bad_places = ['campaign site: not reached (blocked: https://y.example)', 'official member page: not reviewed', 'news search: nothing']
    srch = lambda places, n=1: [{'topic_key': 'tp', 'season': 3, 'places': places, 'found': 0, 'at': f'2026-11-1{i}T00:00:00Z'} for i in range(n)]
    fnd = lambda i, kind='record', topic='tp': {'id': i, 'kind': kind, 'topic_keys': [topic]}
    people = {a: ([fnd('a1'), fnd('a2', 'own-words')], srch(ok_places)),   # new own words -> second pass
              b: ([fnd('b1'), fnd('b9', 'own-words', 'other')], srch(ok_places)),  # nothing new on THIS topic -> keep
              c: ([fnd('c1')], srch(bad_places)),                           # nothing new, own pages unread -> search again
              d: ([fnd('d1')], srch(bad_places, 2)),                        # already searched twice -> keep
              e: ([fnd('e1')], []),                                         # no search on file -> search again
              f: ([fnd('f1', 'own-words')], srch(ok_places))}               # no record-only code -> second pass
    for p, (fs, ss) in people.items(): json.dump({'politician_id': p, 'findings': fs, 'searches': ss}, open(f'{t}/store/findings/{p}.json', 'w'))
    # b and d were shown their record in the collapsed layout (coder-inputs.ts --bill-table, record-script.ts): ids under "record"
    shown = lambda p, fs: ({'politician_id': p, 'record': [{'bill': 'B', 'act': 'yea', 'on': [[fs[0]['id'], '2025-01-01', 'H', '9–1', 'none']]}], 'findings': []}
                           if p in (b, d) else {'politician_id': p, 'findings': [{'id': fs[0]['id']}]})
    json.dump({'people': [shown(p, fs) for p, (fs, _) in people.items() if p != f]}, open(f'{t}/briefs/x-01.findings.json', 'w'))
    R = f'{t}/rec'
    for p in (a, b, c, d, e):
        os.makedirs(R, exist_ok=True)
        json.dump({'politician_id': p, 'outcome': 'seated', 'value': 4, 'topic_key': 'tp', 'season': 3, 'reasoning': 'Voted Yes on HB 1 (2025).'}, open(f'{R}/{p}.json', 'w'))
    open(f'{t}/plan/search.tsv', 'w').write('politician_id\tfull_name\n' + ''.join(f'{p}\tN{p[-1]}\n' for p in people))
    C = f'{t}/codes'
    args = ['--record-codes', R, '--record-briefs', f'{t}/briefs', '--store', f'{t}/store', '--out', f'{t}/plan']
    run('search_list.py', 'recode', *args, '--codes', C, '--apply')
    ids = lambda name: [r['politician_id'] for r in csv.DictReader(open(f'{t}/plan/{name}'), delimiter='\t')]
    assert sorted(ids('recode.tsv')) == sorted([a, f]), ids('recode.tsv')
    assert sorted(ids('research-again.tsv')) == sorted([c, e]), ids('research-again.tsv')
    assert sorted(ids('keep.tsv')) == sorted([b, d]), ids('keep.tsv')
    assert sorted(os.listdir(C)) == sorted([f'{b}.json', f'{d}.json']), 'only KEEP codes are copied'
    json.dump({'politician_id': b, 'outcome': 'seated', 'value': 4, 'topic_key': 'tp', 'season': 3, 'reasoning': 'Not yet searched for own words.'}, open(f'{R}/{b}.json', 'w'))
    run('search_list.py', 'recode', *args)
    assert b in ids('recode.tsv'), 'a record-only code that mentions the search is never kept'


@check
def sponsor_cover_writes_only_triaged_fill_bills(t):
    os.makedirs(f'{t}/ds/XX-1/2025/bill/people')
    json.dump({'person': {'people_id': 7, 'first_name': 'Ann', 'last_name': 'Able', 'name': 'Ann Able'}}, open(f'{t}/ds/XX-1/2025/bill/people/7.json', 'w'))
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\npa\tAnn Able\n')
    bills = [{'bill_id': i, 'st': 'XX', 'y': 2025, 'num': f'HB{i}', 'title': tt, 'res': False, 'sponsors': [{'pid': 7}]}
             for i, tt in ((1, 'Carry permits'), (2, 'Game and fish'), (3, 'Core already'))] + [{'bill_id': 4, 'st': 'XX', 'y': 2025, 'num': 'HR4', 'title': 'x', 'res': True, 'sponsors': [{'pid': 7}]}]
    json.dump(bills, open(f'{t}/bills.json', 'w')); json.dump([3], open(f'{t}/core.json', 'w'))
    base = [f'{t}/bills.json', '--state', 'XX', '--roster', f'{t}/roster.tsv', '--core', f'{t}/core.json', '--ds', f'{t}/ds']
    run('sponsor_cover.py', *base, '--candidates', f'{t}/cand.json')
    assert [c['bill_id'] for c in json.load(open(f'{t}/cand.json'))] == [1, 2], 'resolutions and core bills are not candidates'
    json.dump({'1': 'fill'}, open(f'{t}/tri.json', 'w'))
    p = run('sponsor_cover.py', *base, '--triage', f'{t}/tri.json', '--write', f'{t}/new.json', ok=False)
    assert p.returncode != 0 and 'not triaged' in p.stderr and not os.path.exists(f'{t}/new.json'), 'an untriaged candidate must stop the write'
    json.dump({'1': 'fill', '2': 'skip'}, open(f'{t}/tri.json', 'w'))
    run('sponsor_cover.py', *base, '--triage', f'{t}/tri.json', '--write', f'{t}/new.json')
    assert json.load(open(f'{t}/new.json')) == [1, 3]


@check
def sponsor_cover_trims_refiled_copies(t):
    """Newest copy per (title, prime sponsor) kept; an older copy only for a new ROSTER sponsor or a text of another size."""
    os.makedirs(f'{t}/ds/XX-1/XX/2025/people'); os.makedirs(f'{t}/ds/XX-1/XX/2025/bill')
    for pid, first, last in ((7, 'Ann', 'Able'), (8, 'Bob', 'Best'), (9, 'Cy', 'Nobody')):
        json.dump({'person': {'people_id': pid, 'first_name': first, 'last_name': last, 'name': f'{first} {last}'}}, open(f'{t}/ds/XX-1/XX/2025/people/{pid}.json', 'w'))
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\npa\tAnn Able\npb\tBob Best\n')
    prime = {'pid': 7, 't': 1}
    rows = [(1, 2026, [prime], 1000), (2, 2025, [prime], 1005),           # 2: same text, no new sponsor -> dropped
            (3, 2024, [prime, {'pid': 8, 't': 2}], 1000),                  # 3: adds roster sponsor Bob -> kept
            (4, 2023, [prime, {'pid': 9, 't': 2}], 1003),                  # 4: adds a sponsor NOT on the roster -> dropped
            (5, 2022, [prime], 1500)]                                      # 5: text size differs by 50% -> kept
    bills = [{'bill_id': i, 'st': 'XX', 'y': y, 'num': f'HB{i}', 'title': 'Carry permits.', 'res': False, 'sponsors': sp} for i, y, sp, _ in rows]
    for i, y, _, size in rows:
        json.dump({'bill': {'bill_id': i, 'texts': [{'type': 'Introduced', 'text_size': size}]}}, open(f'{t}/ds/XX-1/XX/2025/bill/HB{i}.json', 'w'))
    json.dump(bills, open(f'{t}/bills.json', 'w')); json.dump([], open(f'{t}/core.json', 'w'))
    json.dump({str(i): 'fill' for i, *_ in rows}, open(f'{t}/tri.json', 'w'))
    base = [f'{t}/bills.json', '--state', 'XX', '--roster', f'{t}/roster.tsv', '--core', f'{t}/core.json', '--ds', f'{t}/ds', '--triage', f'{t}/tri.json']
    run('sponsor_cover.py', *base, '--write', f'{t}/new.json')
    assert json.load(open(f'{t}/new.json')) == [1, 3, 5], json.load(open(f'{t}/new.json'))
    assert sorted(json.load(open(f'{t}/new.refiled.json'))) == ['2', '4']
    run('sponsor_cover.py', *base, '--keep-refiled', '--write', f'{t}/all.json')
    assert json.load(open(f'{t}/all.json')) == [1, 2, 3, 4, 5]


@check
def sponsor_cover_stubs_only_bills_no_roster_member_voted_on(t):
    """A "stub" is listed for the runner and left out of the core set, unless a roster member voted on the bill on the
    floor: then it is filled whatever the triage said. A committee roll call (a handful of members) is not a floor vote."""
    d = f'{t}/ds/XX-1/XX/2025'
    for sub in ('people', 'bill', 'vote'): os.makedirs(f'{d}/{sub}')
    for pid in range(1, 11):
        json.dump({'person': {'people_id': pid, 'first_name': f'F{pid}x', 'last_name': f'Last{"abcdefghij"[pid - 1]}', 'name': f'F{pid}x L'}}, open(f'{d}/people/{pid}.json', 'w'))
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\npa\tF1x Lasta\n')
    floor = [{'people_id': i, 'vote_text': 'Yea'} for i in range(1, 11)]
    json.dump({'roll_call': {'roll_call_id': 1, 'bill_id': 1, 'chamber': 'H', 'votes': floor}}, open(f'{d}/vote/1.json', 'w'))       # floor: pa voted
    json.dump({'roll_call': {'roll_call_id': 2, 'bill_id': 2, 'chamber': 'H', 'votes': floor[:3]}}, open(f'{d}/vote/2.json', 'w'))   # committee: 3 of 10
    json.dump({'roll_call': {'roll_call_id': 3, 'bill_id': 3, 'chamber': 'H', 'votes': [dict(v, vote_text='Absent') if v['people_id'] == 1 else v for v in floor]}}, open(f'{d}/vote/3.json', 'w'))  # floor, pa absent
    bills = [{'bill_id': i, 'st': 'XX', 'y': 2025, 'num': f'HB{i}', 'title': tt, 'desc': 'd', 'res': False, 'sponsors': [{'pid': 1}]}
             for i, tt in ((1, 'Dealers: signs'), (2, 'Dealers: storage'), (3, 'Gun tax'), (4, 'Carry permits'))]
    json.dump(bills, open(f'{t}/bills.json', 'w')); json.dump([], open(f'{t}/core.json', 'w'))
    base = [f'{t}/bills.json', '--state', 'XX', '--roster', f'{t}/roster.tsv', '--core', f'{t}/core.json', '--ds', f'{t}/ds', '--keep-refiled']
    run('sponsor_cover.py', *base, '--candidates', f'{t}/cand.json')
    cand = {c['bill_id']: c for c in json.load(open(f'{t}/cand.json'))}
    assert [cand[i]['floor_voters'] for i in (1, 2, 3, 4)] == [1, 0, 0, 0], [cand[i]['floor_voters'] for i in (1, 2, 3, 4)]
    assert cand[1]['desc'] == 'd', 'the triage reads the summary line too'
    json.dump({'1': 'stub', '2': 'stub', '3': 'stub', '4': 'fill'}, open(f'{t}/tri.json', 'w'))
    p = run('sponsor_cover.py', *base, '--triage', f'{t}/tri.json', '--write', f'{t}/new.json')
    assert json.load(open(f'{t}/new.json')) == [1, 4], 'a stub a roster member voted on is filled; the other stubs stay out of core'
    assert 'stub -> fill: 2025 HB1' in p.stdout, p.stdout
    assert [x['bill_id'] for x in json.load(open(f'{t}/new.stubs.json'))] == [2, 3], 'stubs are listed for the runner'
    json.dump({'1': 'maybe', '2': 'stub', '3': 'stub', '4': 'fill'}, open(f'{t}/tri.json', 'w'))
    assert run('sponsor_cover.py', *base, '--triage', f'{t}/tri.json', '--write', f'{t}/x.json', ok=False).returncode != 0


@check
def run_recipe_replay_puts_back_the_first_pre_step_7_files(t):
    """--replay restores the pre-step-7 copies (keeping the current files), refuses when they are missing or out of date,
    and a later step-7 run never overwrites them while they are current."""
    sys.path.insert(0, TOOLS)
    import importlib; rr = importlib.import_module('run_recipe'); importlib.reload(rr)
    os.makedirs(t)
    w = lambda f, x: open(f'{t}/{f}', 'w').write(x)
    r = lambda f: open(f'{t}/{f}').read()
    w('research.csv', 'after-9'); w('evidence.csv', 'ev-after-9')
    try: rr.replay_restore(t); raise AssertionError('no pre-step-7 copies: must refuse')
    except rr.Stop as e: assert e.code == 2 and 'research-pre-step7.csv' in str(e)
    w('research-pre-step7.csv', 'clean'); w('evidence-pre-step7.csv', 'ev-clean')
    json.dump({'7': 'x', '8': 'x', '9': 'x', '8_stale': False}, open(f'{t}/recipe-log.json', 'w'))
    assert rr.replay_restore(t, dry=True) == 0 and r('research.csv') == 'after-9', '--print changes nothing'
    assert rr.replay_restore(t) == 1
    assert (r('research.csv'), r('evidence.csv')) == ('clean', 'ev-clean')
    assert (r('research-before-replay-1.csv'), r('evidence-before-replay-1.csv')) == ('after-9', 'ev-after-9'), 'the current files are kept'
    assert json.load(open(f'{t}/recipe-log.json'))['8_stale'] is True, 'step 9 must wait for step 8 again'
    w('research.csv', 'after-7-again'); rr.save_copies(t, 7)
    assert r('research-pre-step7.csv') == 'clean', 'a step-7 re-run must not overwrite the clean copy'
    assert rr.replay_restore(t) == 2 and r('research-before-replay-2.csv') == 'after-7-again'
    log = json.load(open(f'{t}/recipe-log.json')); log['pre7_stale'] = True; json.dump(log, open(f'{t}/recipe-log.json', 'w'))
    try: rr.replay_restore(t); raise AssertionError('an earlier step ran since: must refuse')
    except rr.Stop as e: assert 'out of date' in str(e)
    w('research.csv', 'new-evidence-run'); rr.save_copies(t, 7)
    assert r('research-pre-step7.csv') == 'new-evidence-run' and json.load(open(f'{t}/recipe-log.json'))['pre7_stale'] is False
    sys.path.remove(TOOLS)
    json.dump({'stage5': t, 'topic': 'tp', 'unit': 'state:xx', 'level': 'state', 'state': 'XX', 'roster': f'{t}/r.tsv', 'codes': t,
               'saved_root': t, 'votes': 'none'}, open(f'{t}/recipe.json', 'w'))
    w('held.txt', 'p1\n'); w('overrides.json', '{"trims": []}'); w('uncite.json', '[]')
    out = run('run_recipe.py', t, '--replay', '--print').stdout
    order = [out.index(x) for x in ('== step 7', 'drop_held.py', '== step 8', 'uncite.py', 'apply_overrides.py', '== step 9')]
    assert order == sorted(order), out
    assert 'apply_overrides.py' not in run('run_recipe.py', t, '--replay', '--print', '--no-reapply').stdout
    assert run('run_recipe.py', t, '--replay', '--from', '8', '--print', ok=False).returncode != 0


@check
def run_recipe_stops_on_a_high_and_on_stale_bill_text(t):
    """A gate high stops the run for hand work (exit 10); step 9 refuses while step 7 ran after step 8 (exit 2)."""
    os.makedirs(t)
    json.dump({'stage5': t, 'topic': 'tp', 'unit': 'state:xx', 'level': 'state', 'state': 'XX', 'roster': f'{t}/r.tsv',
               'codes': t, 'saved_root': t}, open(f'{t}/recipe.json', 'w'))
    open(f'{t}/gate-output-final.txt', 'w').write('stance-gate: 3 rows · high=2 medium=0 · evidence rows=9\n')
    assert run('run_recipe.py', t, '--check-only', '9', ok=False).returncode == 10
    open(f'{t}/gate-output-final.txt', 'w').write('stance-gate: 3 rows · high=0 medium=0 · evidence rows=9\n')
    assert run('run_recipe.py', t, '--check-only', '9').returncode == 0
    json.dump({'8_stale': True}, open(f'{t}/recipe-log.json', 'w'))
    p = run('run_recipe.py', t, '--from', '9', '--to', '9', ok=False)
    assert p.returncode == 2 and 'stale' in p.stdout, p.stdout
    open(f'{t}/dry-run-0.txt', 'w').write('outcomes: 1 (seated 1)\nrefused (2):\n  a  finding x…: kept off\n  b  CODE: a seat needs a value\n')
    assert run('run_recipe.py', t, '--check-only', '0', ok=False).returncode == 2, 'a refused code must stop the run'


@check
def run_recipe_writes_empty_fallback_list_only_when_nothing_is_needed(t):
    """No blank over a shown answer: an empty fallback/urls.txt (fallback-fetch crashed on a missing one, mo-01).
    Blanks over a shown answer: no list is made up; the fetch waits for the hand-written one."""
    sys.path.insert(0, TOOLS)
    import importlib; rr = importlib.import_module('run_recipe'); importlib.reload(rr)
    os.makedirs(f'{t}/a/fallback'); json.dump([], open(f'{t}/a/fallback/fallback-required.json', 'w'))
    assert rr.fallback_cmd(f'{t}/a', False) and open(f'{t}/a/fallback/urls.txt').read() == ''
    os.makedirs(f'{t}/b/fallback'); json.dump([{'name': 'X'}], open(f'{t}/b/fallback/fallback-required.json', 'w'))
    assert rr.fallback_cmd(f'{t}/b', False) is None and not os.path.exists(f'{t}/b/fallback/urls.txt')
    sys.path.remove(TOOLS)


@check
def write_batch_leaves_out_held_ids_without_moving_codes(t):
    """write-batch.sh passes held and moved ids to the writer as --skip-ids and never touches <stage5>/codes."""
    if not shutil.which('zsh'): print('     (skipped: no zsh)'); return
    os.makedirs(f'{t}/stage5/codes'); os.makedirs(f'{t}/batch'); os.makedirs(f'{t}/bin')
    for p in ('a', 'h', 'm'): open(f'{t}/stage5/codes/{p}.json', 'w').write('{}')
    open(f'{t}/batch/held.txt', 'w').write('h\n'); open(f'{t}/batch/moved.txt', 'w').write('m\n\n')
    open(f'{t}/batch/pids.txt', 'w').write('a\nh\nm\n')
    open(f'{t}/bin/npx', 'w').write(f'#!/bin/sh\nls {t}/stage5/codes > {t}/codes-during.txt\necho "$@" > {t}/args.txt\n'); os.chmod(f'{t}/bin/npx', 0o755)
    env = dict(os.environ, PATH=f'{t}/bin:' + os.environ['PATH'])
    p = subprocess.run(['zsh', os.path.join(TOOLS, 'write-batch.sh'), f'{t}/stage5', f'{t}/batch', 'tp', 'state:xx', '0'], capture_output=True, text=True, env=env)
    assert p.returncode == 0, p.stdout + p.stderr
    assert open(f'{t}/codes-during.txt').read().split() == ['a.json', 'h.json', 'm.json'], 'codes must stay in place during the run'
    args = open(f'{t}/args.txt').read()
    assert f'--skip-ids {os.path.realpath(t)}/batch/skip-ids.txt' in args and '--csv-out' in args, args
    assert open(f'{t}/batch/skip-ids.txt').read().split() == ['h', 'm'] and open(f'{t}/batch/pids-write.txt').read().split() == ['a']


@check
def search_effect_counts_changes_by_record_rung_and_codings(t):
    os.makedirs(f'{t}/plan')
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\tlevel\tstate\n' + ''.join(f'{p}\t{p}\tstate\tXX\n' for p in 'abcdef') + 'z\tz\tstate\tYY\n')
    open(f'{t}/plan/search.tsv', 'w').write('politician_id\tfull_name\n' + ''.join(f'{p}\t{p}\n' for p in 'abcdz'))
    open(f'{t}/plan/control.tsv', 'w').write('politician_id\tfull_name\na\ta\n')
    R, F = f'{t}/rec', f'{t}/fin'
    for p, o, v in (('a', 'seated', 5), ('b', 'seated', 3), ('c', 'doesnt-fit', None), ('e', 'seated', 5)): code(R, p, o, v)
    for p, o, v in (('a', 'seated', 5), ('b', 'seated', 4), ('c', 'seated', 3), ('d', 'no-stance', None)): code(F, p, o, v)
    shutil.copyfile(f'{R}/e.json', f'{F}/e.json')  # e: skipped, record-only code adopted
    x = json.load(open(f'{F}/a.json')); x['coded_at'] = '2026-11-12T22:00:00Z'; json.dump(x, open(f'{F}/a.json', 'w'))  # a: re-coded, same seat
    run('search_effect.py', '--roster', f'{t}/roster.tsv', '--unit', 'state:xx', '--record-codes', R, '--codes', F, '--plan', f'{t}/plan', '--json', f'{t}/o.json')
    o = json.load(open(f'{t}/o.json'))
    assert o['searched'] == 4 and o['control_changed'] == 0, o
    b = o['by_record_result']
    assert (b['seated 3']['changed'], b['seated 3']['rung_only']) == (1, 1) and (b['doesnt-fit']['outcome_changed']) == 1 and b['seated 5']['changed'] == 0, b
    assert o['codings'] == {'record_only': 4, 'second_pass': 4, 'total': 8, 'per_person': 1.33}, o['codings']
    # With a grouped control and an id list: the controls are reported apart, and only listed people are counted.
    open(f'{t}/plan/control.tsv', 'w').write('politician_id\tfull_name\trecord_only\tgroup\na\ta\tseated 5\t5,2\nb\tb\tseated 3\t3\n')
    open(f'{t}/ids.txt', 'w').write('a\nb\nc\nd\n')
    run('search_effect.py', '--roster', f'{t}/roster.tsv', '--unit', 'state:xx', '--ids', f'{t}/ids.txt', '--record-codes', R, '--codes', F, '--plan', f'{t}/plan', '--json', f'{t}/o2.json')
    o = json.load(open(f'{t}/o2.json'))
    assert o['roster'] == 4 and o['controls'] == {'5,2': {'searched': 1, 'changed': 0}, '3': {'searched': 1, 'changed': 1}}, o
    assert o['codings'] == {'record_only': 3, 'second_pass': 4, 'total': 7, 'per_person': 1.75}, 'e is not on the id list, so it is not counted'


def profile(t, **over):
    p = {'topic_key': 'made-up-topic', 'label': 'made-up-topic S9 Stage 5', 'research': f'{t}/research', 'stage5': f'{t}/research/stage5',
         'sides': None, 'record_script': False, 'control_groups': [], 'settled': ['Trim rule: keep (runner, 2026-01-01).']}
    p.update(over); os.makedirs(p['stage5'], exist_ok=True)
    json.dump(p, open(f'{t}/profile.json', 'w')); return f'{t}/profile.json'


@check
def session_card_takes_every_topic_value_from_the_profile(t):
    """A card names no topic, side or rung of its own; an unfilled slot or a half-filled profile writes nothing."""
    os.makedirs(t)
    T = os.path.normpath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'templates'))
    for leg in 'AB':
        text = open(f'{T}/stage5-card-{leg}.md').read()
        for word in ('gun', 'firearm', '1,2,3/4,5', '5,2', 'rung 3', 'rung 5'): assert word not in text, f'card {leg} template names {word!r}'
    card = lambda leg, *a, ok=True: run('session_card.py', leg, '--state', 'zz', '--state-name', 'Zedland', '--out', f'{t}/card-{leg}.md', *a, ok=ok)
    P = profile(t)  # no skip rule, no script
    card('A', '--profile', P); card('B', '--profile', P)
    a, b = open(f'{t}/card-A.md').read(), open(f'{t}/card-B.md').read()
    assert '{{' not in a + b and 'made-up-topic' in a and 'Zedland' in b and f'{t}/research/stage5/zz/HANDOVER-A.md' in b
    assert 'Trim rule: keep' in a and 'Trim rule: keep' in b, 'settled rulings are on both cards'
    assert f'"saved_root": "{t}"' in b and '"topic": "made-up-topic"' in b, 'the recipe on the card is filled from the profile'
    assert 'search_list.py plan --' not in b and 'record-script.ts' not in b and 'Search everyone' in b, 'no skip rule: no plan command'
    # A's cap rose from 14,000 to B's 16,000 with the cited-law steps of A5 (2026-12-15, Chris asked for them on the card):
    # five commands with whole paths, about 2,400 characters
    assert len(a) < 16000 and len(b) < 16000, f'a card is a short page: A {len(a)}, B {len(b)}'
    P = profile(t, sides='1,2/3', record_script=True, control_groups=['1:7', '3,2:4'])
    card('B', '--profile', P); b = open(f'{t}/card-B.md').read()
    assert '--control-group 1:7 --control-group 3,2:4' in b and '--sides 1,2/3 --skip-rungs 1,3,2' in b and '{{' not in b, b[:300]
    assert 'rung 1 (control of 7); rungs 3 and 2 (control of 4)' in b
    P = profile(t, sides='1,2/3', record_script=True, control_groups=['1:7', '3:4:side'])
    card('B', '--profile', P); b = open(f'{t}/card-B.md').read()
    assert 'plan --control-group 1:7 --control-group 3:4:side --sides 1,2/3' in b and 'fails only on a change of side or outcome' in b and '--skip-rungs 1,3`' in b, b[:300]
    P = profile(t, control_groups=['1:7'])  # skip rule without the script
    card('B', '--profile', P); b = open(f'{t}/card-B.md').read()
    assert 'search_list.py plan --' in b and 'record-script.ts' not in b and 'not approved for this topic' in b
    os.remove(f'{t}/card-B.md')
    for bad in ({'record_script': True}, {'control_groups': ['5,2']}, {'stage5': 'relative/stage5'}, {'record_script': True, 'sides': '1/2', 'control_groups': []}):
        json.dump({**json.load(open(P)), **bad}, open(f'{t}/bad.json', 'w'))
        assert card('B', '--profile', f'{t}/bad.json', ok=False).returncode != 0 and not os.path.exists(f'{t}/card-B.md'), bad
    W = f'{t}/wt/.claude/skills/season-topic-prep/templates'; os.makedirs(W)
    open(f'{W}/stage5-card-B.md', 'w').write('{{TOPIC}} {{NOT_A_SLOT}}\n')
    r = card('B', '--profile', P, '--worktree', f'{t}/wt', ok=False)
    assert r.returncode != 0 and 'NOT_A_SLOT' in r.stderr + r.stdout and not os.path.exists(f'{t}/card-B.md'), 'an unfilled slot must write nothing'


def transcript(path, turns):
    """A main-session transcript: turns are (kind, timestamp, payload)."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as fh:
        for i, (kind, at, x) in enumerate(turns):
            if kind == 'say': o = {'type': 'user', 'timestamp': at, 'message': {'content': x}}
            elif kind == 'answer': o = {'type': 'user', 'timestamp': at, 'message': {'content': [{'type': 'tool_result', 'tool_use_id': x, 'content': 'ok'}]}}
            elif kind == 'note': o = {'type': 'file-history-snapshot', 'timestamp': at}
            else:
                content = [{'type': 'tool_use', 'id': x, 'name': 'AskUserQuestion', 'input': {'questions': [{'question': 'Carry on?'}]}}] if kind == 'ask' else [{'type': 'text', 'text': 'x'}]
                o = {'type': 'assistant', 'timestamp': at, 'message': {'id': f'm{i}', 'model': 'claude-opus-5-5', 'content': content,
                     'usage': {'input_tokens': 100, 'cache_creation_input_tokens': 0, 'cache_read_input_tokens': 1000, 'output_tokens': 10}}}
            fh.write(json.dumps(o) + '\n')


@check
def close_state_measures_whole_sessions_waits_and_refuses_to_replace_hand_work(t):
    """One command: units of every session and wave folder, waits a runner message ended, and no hand-written file replaced."""
    P = profile(t); S = f'{t}/research/stage5'
    os.makedirs(f'{S}/batches'); os.makedirs(f'{S}/waves/zz-search/out'); os.makedirs(f'{S}/waves/yy-search/out')
    open(f'{S}/batches/zz-ids.txt', 'w').write('a\nb\nc\nd\n')
    T = lambda h, m: f'2026-01-01T{h:02d}:{m:02d}:00.000Z'
    A, B = f'{t}/proj/main/aaaa.jsonl', f'{t}/proj/main/bbbb.jsonl'
    transcript(A, [('say', T(1, 0), 'go'), ('step', T(1, 1), 0), ('ask', T(1, 2), 'q1'), ('answer', T(1, 32), 'q1'), ('step', T(1, 33), 0)])
    transcript(B, [('say', T(2, 0), 'go'), ('step', T(2, 1), 0), ('note', T(2, 20), 0), ('say', T(2, 21), 'Yes, write it'), ('step', T(2, 22), 0),
                   ('step', T(2, 40), 0), ('answer', T(2, 50), 'not-a-question')])  # an ordinary tool result after a slow tool: not a wait on the runner
    transcript(f'{t}/proj/agents/cccc.jsonl', [('say', T(1, 5), 'search this person'), ('step', T(1, 6), 0)])
    transcript(f'{t}/proj/agents/dddd.jsonl', [('say', T(1, 5), 'search another state'), ('step', T(1, 6), 0)])
    json.dump({'session_id': 'cccc'}, open(f'{S}/waves/zz-search/out/find-a.result.json', 'w'))
    json.dump({'session_id': 'dddd'}, open(f'{S}/waves/yy-search/out/find-z.result.json', 'w'))
    step = 100 + 0.1 * 1000 + 5 * 10  # one made-up step, in weighted units
    # Final review I6: never the real scorecard. I7: the row's one_person, proposal_ids and question-file counts.
    UTC = {'TZ': 'UTC'}   # the case rows' days are local days: pin the zone so the window is 1 Jan wherever this runs
    args = ['--profile', P, '--state', 'zz', '--projects', f'{t}/proj', '--scorecard-out', f'{t}/scorecard.tsv', '--local-root', f'{t}/local']
    open(f'{S}/one-person-cases.tsv', 'w').write('date\tperson\tunit\tcause\tfindings\tside_a\tside_b\tfrom\n' + ''.join(
        f'{d}\t{p}\t{u}\tcoders-disagree\tf\t5|a\t3|b\tx\n' for d, p, u in
        [('2026-01-01', 'a', 'zz'), ('2026-01-01', 'b', 'zz'), ('2025-12-31', 'c', 'zz'), ('2026-01-01', 'd', 'yy')]))  # 2 in zz's window
    os.makedirs(f'{t}/local/proposals'); os.makedirs(f'{S}/zz/desk')
    at = lambda h, m: datetime.datetime(2026, 1, 1, h, m, tzinfo=datetime.timezone.utc).timestamp()
    for path, when in [(f'{t}/local/proposals/p-in.md', at(1, 40)), (f'{t}/local/proposals/p-out.md', at(5, 0)), (f'{S}/zz/desk/QUESTION-1.md', at(2, 30)), (f'{S}/zz/desk/QUESTION-0.md', at(0, 30))]:
        open(path, 'w').write('x\n'); os.utime(path, (when, when))
    run('close_state.py', *args, '--session', A, '--leg', 'A')
    assert json.load(open(f'{S}/zz/usage-A.json'))['main_units'] == 3 * step and not os.path.exists(f'{S}/search-effect-zz.json')
    run('close_state.py', *args, '--session', A, '--session', B, env=UTC)
    row = dict(zip(*[l.split('\t') for l in open(f'{t}/scorecard.tsv').read().splitlines()[:2]]))
    assert (row['one_person'], row['proposal_ids'], row['questions']) == ('2', 'p-in', '2'), ('2 zz cases dated in the window; p-in only; 1 AskUserQuestion + 1 question file in the window', row)
    u = json.load(open(f'{S}/zz/usage-zz.json'))
    assert u['main_units'] == 6 * step and u['total_units'] == 7 * step and u['people'] == 4, 'both sessions, this state\'s wave only'
    assert list(u['waves']) == ['zz-search'] and u['waves']['zz-search']['agents'] == 1, u['waves']
    waits = [(w['minutes'], w['ended_by']) for s in u['sessions'] for w in s['waits']]
    assert waits == [(30, 'an answer to a question'), (20, 'Yes, write it')], f'a snapshot line or a tool result is not the runner: {waits}'
    md = open(f'{S}/zz/MEASURES.md').read()
    assert f'{7 * step / 4:,.0f}' in md and 'Carry on?' in md and 'made-up-topic' in md and '| Gate runs | __' in md, md[:400]
    assert os.path.exists(f'{S}/zz/HANDOVER-B-skeleton.md')
    run('close_state.py', *args, '--session', A, '--session', B, env=UTC)  # its own page may be written again
    # Ohio 2026-11-16: the desk's second run wiped the rows the leg had filled in. A filled row survives a re-run.
    page = open(f'{S}/zz/MEASURES.md').read(); gate_row = next(l for l in page.split('\n') if l.startswith('| Gate runs |'))
    assert '__' in gate_row, gate_row
    open(f'{S}/zz/MEASURES.md', 'w').write(page.replace(gate_row, '| Gate runs | 3 (30, 18, 0) |'))
    run('close_state.py', *args, '--session', A, '--session', B, env=UTC)
    again = open(f'{S}/zz/MEASURES.md').read()
    assert '| Gate runs | 3 (30, 18, 0) |' in again and '| Runner stops | __' in again, 'a filled row is kept; an unfilled one is still asked for'
    open(f'{S}/zz/MEASURES.md', 'w').write('# written by hand\n')
    r = run('close_state.py', *args, '--session', A, '--session', B, ok=False, env=UTC)
    assert r.returncode != 0 and open(f'{S}/zz/MEASURES.md').read() == '# written by hand\n', 'a hand-written page is never replaced'
    assert run('close_state.py', *args, '--session', f'{t}/proj/main/none.jsonl', ok=False).returncode != 0



@check
def close_state_counts_one_person_rows_by_the_local_day(t):
    """one_person.py dates a case row with the LOCAL day (date.today()). An evening session in New York runs past UTC
    midnight, so its window must be read as local days too: rows dated 2026-01-01 (before local midnight) count,
    the row dated 2026-01-02 (after it) does not. Read as UTC days the window is 2026-01-02 and the count is wrong."""
    P = profile(t); S = f'{t}/research/stage5'
    os.makedirs(f'{S}/batches'); os.makedirs(f'{S}/waves/zz-search/out')
    open(f'{S}/batches/zz-ids.txt', 'w').write('a\nb\n')
    T = lambda d, h, m: f'2026-01-{d:02d}T{h:02d}:{m:02d}:00.000Z'
    A = f'{t}/proj/main/aaaa.jsonl'
    transcript(A, [('say', T(2, 0, 30), 'go'), ('step', T(2, 1, 0), 0), ('step', T(2, 2, 0), 0)])  # 19:30-21:00 New York, 1 Jan
    transcript(f'{t}/proj/agents/cccc.jsonl', [('say', T(2, 0, 40), 'search'), ('step', T(2, 0, 41), 0)])
    json.dump({'session_id': 'cccc'}, open(f'{S}/waves/zz-search/out/find-a.result.json', 'w'))
    open(f'{S}/one-person-cases.tsv', 'w').write('date\tperson\tunit\tcause\tfindings\tside_a\tside_b\tfrom\n' + ''.join(
        f'{d}\t{p}\tzz\tcoders-disagree\tf\t5|a\t3|b\tx\n' for d, p in [('2026-01-01', 'a'), ('2026-01-01', 'b'), ('2026-01-02', 'c')]))
    run('close_state.py', '--profile', P, '--state', 'zz', '--projects', f'{t}/proj', '--scorecard-out', f'{t}/scorecard.tsv',
        '--local-root', f'{t}/local', '--session', A, env={'TZ': 'America/New_York'})
    row = dict(zip(*[l.split('\t') for l in open(f'{t}/scorecard.tsv').read().splitlines()[:2]]))
    assert row['one_person'] == '2', ('the two rows dated 1 Jan (local) count; the 2 Jan row does not', row)


@check
def run_state_reads_one_person_one_wave_and_one_tracker_line(t):
    """Token-cost spec 2026-12-03, 6.3: a fifth of the main sessions' calls were inline Python reading one person's
    files, a wave's results or the tracker. `run_state.py --person / --wave / --line` print each in at most 40 lines."""
    os.makedirs(t); P, S = topic_folder(t, control_groups=['1:7'])
    rs = lambda *a: run('run_state.py', '--profile', P, '--state', 'zz', *a).stdout
    os.makedirs(f'{S}/codes'); os.makedirs(f'{S}/zz/find'); B = f'{S}/write/zz-01'; os.makedirs(B)
    json.dump({'politician_id': 'a', 'outcome': 'seated', 'value': '4', 'coded_by': 'stage5-coder', 'coded_at': '2026-12-01', 'finding_ids': ['f1', 'f2'], 'reasoning': 'Yea on HB 1.'}, open(f'{S}/codes/a.json', 'w'))
    json.dump({'politician_id': 'a', 'searched': {}, 'findings': [{'kind': 'record', 'url': 'https://x.gov/hb1', 'date': '2025'}, {'kind': 'own-words', 'url': 'https://x.gov/n', 'date': '2026'}]}, open(f'{S}/zz/find/a.json', 'w'))
    open(f'{B}/research.csv', 'w').write('full_name,value,blank_reason,source_url_1,source_url_2\nPerson A,4,,https://x.gov/hb1,\nPerson D,,no-stance,,\n')
    open(f'{B}/evidence.csv', 'w').write('full_name,source_url,snippet\nPerson A,https://x.gov/hb1,s1\nPerson A,https://x.gov/hb1,s2\n')
    json.dump([{'full_name': 'Person A', 'action': 'review', 'value': 4, 'verified_sources': ['u'], 'failed_urls': []}], open(f'{B}/publish-report.json', 'w'))
    open(f'{B}/held.txt', 'w').write('d\n')
    out = rs('--person', 'a')
    assert 'PERSON Person A (a)' in out and 'second-pass code: seated 4, by stage5-coder' in out and '2 finding(s): Yea on HB 1.' in out, out
    assert 'search file: 2 finding(s) (record 1, own-words 1)' in out and 'https://x.gov/hb1' in out and 'record code: none' in out, out
    assert 'batch zz-01: research value 4, 1 source(s), 2 evidence row(s); verifier review value 4, 1 verified, 0 failed URL(s)' in out, out
    out = rs('--person', 'person d'); assert 'PERSON Person D (d)' in out and 'batch zz-01: held research value -' in out and '(no-stance)' in out, out
    assert 'give the id' in rs('--person', 'person') and 'no one' in rs('--person', 'nobody'), 'several matches or none: say so'
    W = f'{t}/wave'; os.makedirs(W)
    for i in range(45): json.dump({'is_error': False, 'num_turns': 3, 'result': f'done\nwrote {i}'}, open(f'{W}/ok{i:02}.result.json', 'w'))
    json.dump({'is_error': True, 'num_turns': 1, 'result': 'hit the fetch cap'}, open(f'{W}/zz-bad.result.json', 'w')); open(f'{W}/zz-bad.err', 'w').write('Error: cap\n')
    open(f'{W}/zz-nojson.result.json', 'w').write('not json'); open(f'{W}/zz-nojson.err', 'w').write('')
    out = rs('--wave', W).splitlines()
    assert out[0].endswith('47 agent(s), 45 ok, 2 failed') and out[1].startswith('  FAIL zz-bad') and 'stderr: Error: cap' in out[1] and out[2].startswith('  FAIL zz-nojson'), out[:3]
    assert len(out) <= 41 and out[-1].strip().startswith('…'), (len(out), out[-1])
    assert 'ok00: turns 3: wrote 0' in '\n'.join(out), 'the last line of each reply'
    open(f'{S}/PROGRESS.md', 'w').write('# x\n\nRead 2026-12-04T00:40Z from the draft season.\n\n| state | status |\n|---|---|\n| YY | done |\n| ZZ | part | 1 of 4 |\n')
    out = rs('--line'); assert out.splitlines()[0].startswith('REPORT zz') and '| ZZ | part | 1 of 4 |' in out and 'Read 2026-12-04T00:40Z' in out and '| YY' not in out, out
    os.remove(f'{S}/PROGRESS.md'); assert 'no row for ZZ' in rs('--line')
    for a in (('--person', 'a'), ('--wave', W), ('--line',)): assert len(rs(*a).splitlines()) <= 41, a

def topic_folder(t, **over):
    """A made-up topic's stage5 folder with a config, rulings, a roster of four and one stored bill. Returns (profile path, stage5)."""
    P = profile(t, topic_name='made-up topic', search={'subjects': ['widget limits;', 'widget permits.'], 'words': ['widget', 'gadget'],
                                                     'subject_examples': ['limit widgets', 'permit gadgets']}, **over)
    S = f'{t}/research/stage5'; os.makedirs(f'{S}/batches', exist_ok=True)
    json.dump({'topic_key': 'made-up-topic', 'codebook': '9.9', 'ladder_text': '   Question: "How many widgets?"\n   1. None.\n   2. Some.\n   3. All.'}, open(f'{S}/coder-config.json', 'w'))
    open(f'{S}/coder-rulings.md', 'w').write('# r\n\n## General {all}\n\n- g\n\n## Zedland notes {state:zz}\n\n- z\n\n## Other notes {state:yy}\n\n- y\n')
    rows = ''.join(f'{p}\tPerson {p.upper()}\tstate\tZZ\t{sc}\n' for p, sc in (('a', 'sitting'), ('b', 'both'), ('c', 'candidate'), ('d', 'sitting')))
    for f in (f'{S}/roster.tsv', f'{S}/batches/zz-roster.tsv'): open(f, 'w').write('politician_id\tfull_name\tlevel\tstate\tscope\n' + rows)
    open(f'{S}/batches/zz-ids.txt', 'w').write('a\nb\nc\nd\n')
    return P, S


@check
def stage5_prompts_fill_every_slot_from_the_profile_for_any_topic(t):
    """Search briefs, bill-table prompts, quote-check prompts and coder jobs: no topic word of the tool's own, no unfilled slot."""
    os.makedirs(t); P, S = topic_folder(t)
    T = os.path.normpath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'templates'))
    brief = open(f'{T}/BRIEF-stage5-find.md').read()
    for word in ('voter', 'SAVE Act', 'gun', 'firearm', 'citizenship'): assert word not in brief, f'the search brief template names {word!r}'
    src = open(os.path.join(TOOLS, 'stage5_prompts.py')).read() + open(os.path.join(TOOLS, 'run_state.py')).read()
    for word in ('gun', 'firearm', 'voter'): assert word not in src, f'a shared tool names {word!r}'
    os.makedirs(f'{S}/zz/find'); open(f'{S}/zz/find/d.json', 'w').write('{}')  # d is already searched
    open(f'{t}/note.md', 'w').write('Skip the Zedland sponsor lists.')
    sb = ['search-briefs', '--profile', P, '--state', 'zz', '--roster', f'{S}/batches/zz-roster.tsv']
    run('stage5_prompts.py', *sb, '--ids', f'{S}/batches/zz-ids.txt', '--note-file', f'{t}/note.md')
    b = open(f'{S}/zz/briefs/b.md').read()
    assert '{{' not in b and 'How many widgets?' in b and '"widget", "gadget"' in b and 'widget permits.' in b and '"limit widgets", "permit gadgets"' in b
    assert 'Skip the Zedland sponsor lists.' in b and f'{S}/zz/find/b.json' in b and 'and a candidate' in b and 'Before you finish' in b
    jobs = open(f'{S}/waves/zz-search/jobs.tsv').read().splitlines()
    assert [j.split('\t')[0] for j in jobs[1:]] == ['find-a', 'find-b', 'find-c'] and all(j.split('\t')[2] == 'sonnet' for j in jobs[1:]), 'the searched person is left out'
    open(f'{t}/again.txt', 'w').write('a\n')
    run('stage5_prompts.py', *sb, '--ids', f'{t}/again.txt', '--round', '2')
    assert f'{S}/zz/find-2/a.json' in open(f'{S}/zz/briefs-2/a.md').read() and open(f'{S}/waves/zz-search-2/jobs.tsv').read().splitlines()[1].startswith('find2-a\t')
    open(f'{t}/bad.txt', 'w').write('nobody\n')
    assert run('stage5_prompts.py', *sb, '--ids', f'{t}/bad.txt', ok=False).returncode != 0, 'an id that is not in the roster'
    json.dump({k: v for k, v in json.load(open(P)).items() if k != 'search'}, open(f'{t}/nosearch.json', 'w'))
    assert run('stage5_prompts.py', 'search-briefs', '--profile', f'{t}/nosearch.json', '--state', 'zz', '--roster', f'{S}/batches/zz-roster.tsv', '--ids', f'{t}/again.txt', ok=False).returncode != 0
    # bill table: the bills must be in the store of the worktree given; the rulings are {all} and this state's
    W = f'{t}/wt'; shutil.copytree(T, f'{W}/.claude/skills/season-topic-prep/templates'); store = f'{W}/backend/data/source-store/instruments/state-zz'; os.makedirs(store)
    for i in ('ZZ-HB-1-2025', 'ZZ-HB-2-2025', 'ZZ-SB-3-2025'): open(f'{store}/{i}.json', 'w').write('{}')
    json.dump({'kept': ['ZZ-HB-1-2025', 'ZZ-HB-2-2025', 'ZZ-SB-3-2025']}, open(f'{t}/bills.json', 'w'))
    bt = ['bill-table', '--profile', P, '--state', 'zz', '--state-name', 'Zedland', '--worktree', W]
    run('stage5_prompts.py', *bt, '--bills', f'{t}/bills.json', '--parts', '2')
    p0 = open(f'{S}/waves/zz-billtable/part0.md').read()
    assert '{{' not in p0 and '## General {all}' in p0 and '## Zedland notes' in p0 and '## Other notes' not in p0 and '1 to 3' in p0, 'three rungs, two rulings sections'
    assert 'ZZ-HB-1-2025' in p0 and 'ZZ-HB-2-2025' not in p0 and f'{S}/bill-table-zz.part0.json' in p0 and len(open(f'{S}/waves/zz-billtable/jobs.tsv').read().splitlines()) == 3
    json.dump(['ZZ-HB-9-2025'], open(f'{t}/gone.json', 'w'))
    assert run('stage5_prompts.py', *bt, '--bills', f'{t}/gone.json', ok=False).returncode != 0, 'a bill that is not in the store'
    with open(f'{W}/.claude/skills/season-topic-prep/templates/stage5-bill-table-prompt.md', 'a') as fh: fh.write('\n{{NOT_A_SLOT}}\n')
    shutil.rmtree(f'{S}/waves/zz-billtable')
    r = run('stage5_prompts.py', *bt, '--bills', f'{t}/bills.json', ok=False)
    assert r.returncode != 0 and 'NOT_A_SLOT' in r.stderr and not os.path.exists(f'{S}/waves/zz-billtable/part0.md'), 'an unfilled slot writes no prompt'
    # quote check: one line per finding the dry run names, once
    B = f'{S}/write/zz-01'; os.makedirs(B); os.makedirs(f'{S}/codes')
    f1, f2 = 'a' * 64, 'b' * 12 + 'c' * 52
    uid = '0e935fed-534e-42b0-a5ad-74f4199ff6df'
    json.dump({'finding_ids': [f1, f2]}, open(f'{S}/codes/{uid}.json', 'w'))
    open(f'{B}/dry.txt', 'w').write(f'refused (3):\n  {uid}  finding {f1[:12]}…: no quote check\n  {uid}  finding {f2[:12]}…: no quote check\n  {uid}  finding {f1[:12]}…: again\n')
    run('stage5_prompts.py', 'quote-check', '--profile', P, '--batch', B, '--dry-run', f'{B}/dry.txt', '--per', '1')
    assert json.load(open(f'{B}/qc/to-check.json')) == [[f1, uid], [f2, uid]], 'a finding listed twice is checked once'
    q = open(f'{B}/qc/qc-prompt-2.md').read()
    assert '{{' not in q and f2 in q and f1 not in q and 'made-up topic' in q and 'version 9.9' in q and f'{B}/qc/qc-2.jsonl' in q and 'Write all 1 lines' in q
    assert len(open(f'{B}/qc/jobs.tsv').read().splitlines()) == 3
    os.makedirs(f'{t}/cb'); [open(f'{t}/cb/{n}', 'w').write('x') for n in ('zz-01.md', 'zz-02.md', 'zz-01-r1.md', 'zz-rec-01.md')]
    run('stage5_prompts.py', 'coder-jobs', '--briefs', f'{t}/cb', '--name', 'zz', '--wave', f'{t}/cw')
    j = open(f'{t}/cw/jobs.tsv').read().splitlines()
    assert [x.split('\t')[0] for x in j[1:]] == ['zz-01', 'zz-02'] and all(x.endswith('\topus\tRead,Write') for x in j[1:]), 'coders are Opus, with Read and Write only'


STUB = """import os, sys
a = sys.argv[1:]; key = os.path.basename(sys.argv[0]) + (' ' + a[0] if a and not a[0].startswith(('-', '/')) else '')
C = os.environ['STUB_DIR']; open(C + '/calls.txt', 'a').write(key + ' :: ' + ' '.join(a) + chr(10))
f = C + '/exit ' + key
if os.path.exists(f + ' once'): code = int(open(f + ' once').read()); os.remove(f + ' once'); sys.exit(code)
if os.path.exists(C + '/say ' + key): print(open(C + '/say ' + key).read())
if os.path.exists(C + '/do ' + key): exec(open(C + '/do ' + key).read())
sys.exit(int(open(f).read()) if os.path.exists(f) else 0)
"""


@check
def run_state_chains_the_steps_and_stops_only_where_a_person_is_needed(t):
    """Record pass to early check in order; each stop that needs a ruling or a coder ends the run before the next step."""
    os.makedirs(t); P, S = topic_folder(t, sides='1/2,3', record_script=True, control_groups=['3:2', '1:2'])
    tools, bin_, C = f'{t}/tools', f'{t}/bin', f'{t}/stub'
    for d in (tools, bin_, C, f'{S}/record-briefs-zz', f'{S}/code-briefs', f'{S}/search-plan-zz'): os.makedirs(d)
    for n in ('run_state.py', 'session_card.py', 'legislature.py', '_args.py', 'blocked.py', 'waiting.py'): shutil.copy(os.path.join(TOOLS, n), tools)
    for n in ('wave.py', 'stage5_prompts.py', 'search_list.py', 'search_effect.py', 'roster_sync.py', 'bill_table.py'): open(f'{tools}/{n}', 'w').write(STUB)
    for n in ('npx', 'npm'):  # npx tsx scripts/stage5/<tool>.ts <args> ; npm run <script> --prefix <dir> -- <args>
        open(f'{bin_}/{n}', 'w').write(f'#!/bin/sh\nif [ "$1" = tsx ]; then shift; else shift; fi\nexec {sys.executable} -I {C}/stub.py "$@"\n'); os.chmod(f'{bin_}/{n}', 0o755)
    open(f'{C}/stub.py', 'w').write(STUB.replace("os.path.basename(sys.argv[0]) + (' ' + a[0] if a and not a[0].startswith(('-', '/')) else '')",
                                                 "os.path.basename(a[0]) + ((' ' + a[1]) if len(a) > 1 and a[1] in ('plan', 'adopt') else '')"))
    for n in ('zz-rec-01', 'zz-rec-02'): open(f'{S}/record-briefs-zz/{n}.ids.txt', 'w').write('a\n')
    open(f'{S}/code-briefs/zz-01.ids.txt', 'w').write('a\n'); open(f'{S}/search-plan-zz/recode-ids.txt', 'w').write('a\n')
    open(f'{S}/search-plan-zz/research-again-ids.txt', 'w').write('b\n')
    env = dict(os.environ, STUB_DIR=C, PATH=bin_ + os.pathsep + os.environ['PATH'])
    def go(*a):
        if os.path.exists(f'{C}/calls.txt'): os.remove(f'{C}/calls.txt')
        p = subprocess.run([sys.executable, '-I', f'{tools}/run_state.py', '--profile', P, '--state', 'zz', '--worktree', f'{t}/wt', '--tools', tools, *a], capture_output=True, text=True, env=env)
        calls = [l.split(' :: ')[0] for l in open(f'{C}/calls.txt')] if os.path.exists(f'{C}/calls.txt') else []
        return p, calls
    os.makedirs(f'{t}/wt/backend')
    def stub(key, code, once=False): open(f'{C}/exit {key}' + (' once' if once else ''), 'w').write(str(code))
    def clear():
        for f in os.listdir(C):
            if f.startswith(('exit ', 'say ')): os.remove(f'{C}/{f}')
    p, calls = go()
    want = ['roster_sync.py', 'bill_table.py brief', 'bill_table.py check', 'record-script.ts plan', 'coder-inputs.ts', 'stage5_prompts.py coder-jobs', 'wave.py', 'split-codes.ts', 'split-codes.ts', 'record-script.ts adopt',
            'search_list.py plan', 'stage5_prompts.py search-briefs', 'wave.py', 'topic:stage5-find', 'search_list.py recode',
            'stage5_prompts.py search-briefs', 'wave.py', 'topic:stage5-find', 'search_list.py recode',
            'coder-inputs.ts', 'stage5_prompts.py coder-jobs', 'wave.py', 'split-codes.ts', 'search_list.py adopt', 'search_effect.py',
            'topic:stage5-report', 'topic:stage5-theme-prompt', 'wave.py', 'topic:stage5-report']
    assert p.returncode == 0 and calls == want, (p.returncode, p.stdout[-400:], calls)
    full = open(f'{C}/calls.txt').read()
    assert '--control-group 3:2 --control-group 1:2' in full and '--sides 1/2,3 --skip-rungs 3,1' in full and f'--dir {S}/zz/find-2 ' in full and '--round 2' in full
    assert f'--ids {S}/batches/zz-ids.txt --record-codes' in full and '--topic made-up-topic' in full and sorted(json.load(open(f'{S}/zz/run/log.json'))) == list('1234567')
    stub('record-script.ts adopt', 4); p, calls = go()
    assert p.returncode == 4 and calls[-1] == 'record-script.ts adopt' and 'standing check' in p.stdout, 'a failed standing check ends the run before the search plan'
    clear(); stub('split-codes.ts', 1); p, calls = go()
    assert p.returncode == 10 and 'search_list.py plan' not in calls and 'never by hand' in p.stdout, 'a sent-back code goes to a coder'
    assert '--round sb1' in p.stdout and 'record-script.ts adopt --out' in p.stdout and '--from 2' in p.stdout, 'the resume after a step-1 send-back names the standing check it would skip'
    clear(); open(f'{C}/say topic:stage5-find', 'w').write('refused 0e935fed-534e-42b0-a5ad-74f4199ff6df.json: a party name in places')
    p, calls = go('--from', '3'); assert p.returncode == 10 and calls[-1] == 'topic:stage5-find' and 'refused 1 search file' in p.stdout, p.stdout
    clear(); stub('search_list.py adopt', 4); p, calls = go('--from', '6')
    assert p.returncode == 4 and calls == ['search_list.py adopt', 'search_effect.py'] and 'reopened.tsv' in p.stdout, 'the effect is still measured; the early check waits'
    clear(); stub('topic:stage5-report', 4); p, calls = go('--from', '7')
    assert p.returncode == 4 and 'runner stop 2' in p.stdout and len(calls) == 4, 'the themes are made before the runner is asked'
    clear(); stub('topic:stage5-report', 3); p, calls = go('--from', '7'); assert p.returncode == 10 and len(calls) == 1
    clear(); stub('wave.py', 1); p, calls = go('--from', '5'); assert p.returncode == 2 and calls[-1] == 'wave.py', 'a failed command ends the run'
    clear(); p, calls = go('--from', '6', '--to', '6'); assert p.returncode == 0 and calls == ['search_list.py adopt', 'search_effect.py']
    p, calls = go('--print'); assert p.returncode == 0 and not calls and '# step 7: check' in p.stdout, '--print runs nothing'
    # --- a round: some people coded again, from a brief that holds only them
    clear(); ids = [f'{n}0000000-0000-4000-8000-000000000000' for n in '12345']; P1, P2, P3, P4, P5 = ids
    val = lambda flag: "a[a.index('" + flag + "') + 1]"
    open(f'{C}/do coder-inputs.ts', 'w').write(f"os.makedirs({val('--out')}, exist_ok=True); b = {val('--out')} + '/' + {val('--name')} + '-01'\n"
                                               f"open(b + '.ids.txt', 'w').write(open({val('--ids')}).read()); open(b + '.md', 'w').write('BRIEF ' + ' '.join(a))\n")
    open(f'{C}/do split-codes.ts', 'w').write(f"os.makedirs({val('--codes')}, exist_ok=True)\nfor p in open({val('--ids')}).read().split(): open({val('--codes')} + '/' + p + '.json', 'w').write('new ' + a[1])\n")
    for d in ('record-coded', 'coded', 'record-codes', 'codes'): os.makedirs(f'{S}/{d}', exist_ok=True)
    put = lambda f, text: open(f'{S}/{f}', 'w').write(text)
    put('record-coded/zz-rec-01.sendback.md', f'# Sent back: zz-rec-01\n\nFix each code below.\n\n### {P1}\n- names a bill not in the findings: XX-HB-9-2025\n\n### {P4}\n- no rung given\n')
    put('coded/zz-01.sendback.md', f'# Sent back: zz-01\n\n### {P2}\n- quotes a finding it does not cite\n- quotes a finding it does not cite\n\n### missing from the file\n- {P3}: no code given; code this person\n\n### not in this batch\n- {P5}: not in the batch list\n')
    put('record-codes/' + P1 + '.json', 'old record'); put('codes/' + P1 + '.json', 'old adopted'); put('codes/' + P2 + '.json', 'old second')
    put('search-plan-zz/recode-ids.txt', f'{P2}\n{P3}\n')
    p, calls = go('--round', 'sb1'); R = f'{S}/zz/rounds/sb1'; full = open(f'{C}/calls.txt').read().splitlines()
    assert p.returncode == 0 and calls == ['coder-inputs.ts', 'stage5_prompts.py coder-jobs', 'wave.py', 'split-codes.ts'] * 2, (p.returncode, p.stdout[-500:], calls)
    assert '2 record-only, 2 second-pass; 4 coded again, 0 sent back' in p.stdout, p.stdout
    assert '--record-only' in full[0] and f'--out {R}/briefs-rec' in full[0] and f'--coded-dir {R}/coded-rec ' in full[0] and '--name zz-rec-sb1' in full[0] and '--bill-table' in full[0]
    assert '--record-only' not in full[4] and '--name zz-code-sb1' in full[4] and f'--coded-dir {R}/coded ' in full[4]
    assert f'--codes {S}/record-codes ' in full[3] and full[3].endswith('--replace') and f'--codes {S}/codes ' in full[7] and full[7].endswith('--replace')
    assert open(f'{R}/rec-ids.txt').read().split() == [P1, P4] and open(f'{R}/code-ids.txt').read().split() == [P2, P3], 'each person is coded where their code lives, and nobody else is in the brief'
    rb, cb = open(f'{R}/briefs-rec/zz-rec-sb1-01.md').read(), open(f'{R}/briefs-code/zz-code-sb1-01.md').read()
    assert rb.startswith('BRIEF ') and 'second coding round (sb1)' in rb and f'`{P1}`: names a bill not in the findings: XX-HB-9-2025' in rb and f'`{P4}`: no rung given' in rb and P2 not in rb.split('second coding round')[1]
    assert cb.count('quotes a finding it does not cite') == 1 and f'`{P3}`: no code was given for this person' in cb and P5 not in cb.split('second coding round')[1], 'reasons are given once; a person outside the batch is not coded'
    got = lambda f: open(f'{S}/{f}').read()
    assert got(f'record-codes/{P1}.json').startswith('new ') and got(f'codes/{P1}.json') == got(f'record-codes/{P1}.json'), 'an adopted record code follows its new record code'
    assert not os.path.exists(f'{S}/codes/{P4}.json'), 'a record code that was never adopted is not put in codes/ by the round'
    assert got(f'zz/codes-before-sb1/record-codes/{P1}.json') == 'old record' and got(f'zz/codes-before-sb1/codes/{P1}.json') == 'old adopted' and got(f'zz/codes-before-sb1/codes/{P2}.json') == 'old second'
    assert not glob.glob(f'{S}/*coded/*.sendback.md') and len(glob.glob(f'{S}/*coded/*.sendback.answered.md')) == 2, 'an answered send-back is not answered twice'
    p, calls = go('--round', 'sb1'); assert p.returncode == 2 and not calls and 'new name' in p.stdout
    p, calls = go('--round', 'sb2'); assert p.returncode == 2 and not calls and 'nobody to code again' in p.stdout and not os.path.isdir(f'{S}/zz/rounds/sb2')
    open(f'{t}/again.txt', 'w').write(f'{P2}\n{P5}\n{P2}\n'); open(f'{t}/why.md', 'w').write('A ruling was added for this state since the first coding. It is in the rulings above.')
    stub('split-codes.ts', 3); p, calls = go('--round', 'r2', '--ids', f'{t}/again.txt', '--why', f'{t}/why.md'); R = f'{S}/zz/rounds/r2'
    assert p.returncode == 10 and len(calls) == 8 and 'another round under a new name' in p.stdout and f'{R}/coded/zz-code-r2-01.sendback.md' in p.stdout, (p.returncode, p.stdout)
    assert open(f'{R}/rec-ids.txt').read().split() == [P5] and open(f'{R}/code-ids.txt').read().split() == [P2], 'with --ids, a person with a second-pass code is coded from everything, anyone else from the record'
    for f in (f'{R}/briefs-rec/zz-rec-r2-01.md', f'{R}/briefs-code/zz-code-r2-01.md'):
        assert 'A ruling was added for this state' in open(f).read() and 'refused an earlier code' not in open(f).read()
    clear(); put('rounds-probe.sendback.md', 'x'); os.makedirs(f'{S}/zz/rounds/r2/coded'); put('zz/rounds/r2/coded/zz-code-r2-01.sendback.md', f'### {P2}\n- cites a bill with no file\n'); p, calls = go('--round', 'sb3')
    assert p.returncode == 0 and open(f'{S}/zz/rounds/sb3/code-ids.txt').read().split() == [P2] and not os.path.exists(f'{S}/zz/rounds/sb3/rec-ids.txt'), 'a round\'s own send-back is picked up by the next round'
    p, calls = go('--round', 'Bad Name'); assert p.returncode == 2 and not calls
    # lessons 2026-12-16 5-3 and 2026-12-17: coder-inputs refused record-only people with no office title AFTER the round
    # had made its folder, so the fixed re-run needed a new name. The round now checks the roster first and makes nothing.
    keep_roster = open(f'{S}/roster.tsv').read()
    open(f'{S}/roster.tsv', 'w').write(f'politician_id\tfull_name\toffice_id\tlevel\tstate\tscope\toffice\n{P4}\tAnn Example\to-1\tstate\tZZ\tsitting\t\n')
    open(f'{t}/rec.txt', 'w').write(f'{P4}\n'); p, calls = go('--round', 'of1', '--ids', f'{t}/rec.txt')
    assert p.returncode == 2 and not calls and 'no office title' in p.stdout and 'Ann Example' in p.stdout and '--fill-office' in p.stdout, p.stdout
    assert not os.path.isdir(f'{S}/zz/rounds/of1'), 'a refused round leaves its name free'
    open(f'{S}/roster.tsv', 'w').write(keep_roster)
    p, calls = go('--round', 'sb9', '--print'); assert not calls and not os.path.isdir(f'{S}/zz/rounds/sb9'), '--print runs nothing'
    json.dump({**json.load(open(P)), 'control_groups': [], 'record_script': False}, open(f'{t}/noskip.json', 'w'))
    r = subprocess.run([sys.executable, '-I', f'{tools}/run_state.py', '--profile', f'{t}/noskip.json', '--state', 'zz', '--print'], capture_output=True, text=True, env=env)
    assert r.returncode == 0 and '# step 1: search' in r.stdout and not re.search(r'record-script|search_list|--skip-rungs|--control-group', r.stdout), \
        'a topic with no skip rule searches everyone and codes once; it is never run with another topic\'s rule'


def leg_profile(wt, xx='zz', **over):
    """A made-up legislature profile in a made-up worktree."""
    p = {'state': xx, 'name': 'Zedland', 'verified': '2026-01-02', 'source': 'a made-up hand-over', 'chambers': {'lower': 'House', 'upper': 'Senate'},
         'sessions': 'Two-year sessions.', 'bill_data': ['Bulk files.'],
         'votes': {'mode': 'legiscan-plan', 'official_hosts': ['votes.zz.example'], 'legiscan_args': '--session-start odd', 'floor_rule': 'Passage motions only.', 'gaps': []},
         'texts': {'hosts': ['texts.zz.example'], 'marks': 'Added words underlined.', 'note': ''},
         'reader_access': {'votes.zz.example': 'blocked: robots.txt', 'texts.zz.example': 'open'},
         'search_note': 'Skip the Zedland vote pages.', 'bill_table_note': '- Zedland marks new law in capitals.',
         'fill_quotes': {'label_strips': ['^\\s*NEW PART\\.?\\s*']}, 'quirks': ['Members are listed by surname only.']}
    p.update(over); d = f'{wt}/backend/data/legislatures'; os.makedirs(d, exist_ok=True)
    json.dump(p, open(f'{d}/{xx}.json', 'w')); return p


@check
def legislature_profiles_hold_legislature_facts_only_and_reach_the_cards_and_prompts(t):
    """A profile is checked before anything reads it; the cards and prompts take the recipe and notes from it."""
    os.makedirs(t); W = f'{t}/wt'
    assert run('legislature.py', 'check').stdout.count(': ok') >= 3 and ': ok' in run('legislature.py', 'check', 'wa').stdout, 'the profiles on file pass'
    leg_profile(W)
    assert 'zz: ok' in run('legislature.py', 'check', '--worktree', W).stdout
    show = run('legislature.py', 'show', 'zz', '--worktree', W).stdout
    assert 'votes.zz.example`: blocked: robots.txt' in show and 'Verified 2026-01-02' in show and 'surname only' in show
    for bad, why in (({'search_note': 'Skip the gun bill lists.'}, 'names a topic'), ({'quirks': ['Rung 3 bills are common.']}, 'names a topic'),
                     ({'reader_access': {'texts.zz.example': 'open'}}, 'says nothing about votes.zz.example'), ({'verified': 'last week'}, 'must be a date'),
                     ({'fill_quotes': {'label_strips': ['(']}}, 'does not compile'), ({'reader_access': {'votes.zz.example': 'fine', 'texts.zz.example': 'open'}}, 'must be "open"'),
                     ({'state': 'yy'}, '"state" must be')):
        leg_profile(W, **bad); r = run('legislature.py', 'check', 'zz', '--worktree', W, ok=False)
        assert r.returncode == 1 and why in r.stdout, (bad, r.stdout)
    T = os.path.normpath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'templates'))
    shutil.copytree(T, f'{W}/.claude/skills/season-topic-prep/templates')
    r = run('session_card.py', 'B', '--profile', profile(t), '--state', 'zz', '--state-name', 'Zedland', '--worktree', W, '--out', f'{t}/x.md', ok=False)
    assert r.returncode != 0 and '"state" must be' in r.stderr and not os.path.exists(f'{t}/x.md'), 'a profile that fails its check stops the card'
    leg_profile(W)
    P, S = topic_folder(t, control_groups=['1:7'])
    card = lambda leg, st: (run('session_card.py', leg, '--profile', P, '--state', st, '--state-name', 'Zedland', '--worktree', W, '--out', f'{t}/c.md'), open(f'{t}/c.md').read())[1]
    b = card('B', 'zz')
    assert '"votes": "legiscan-plan", "official_host": "votes.zz.example", "max_urls": 20,\n "legiscan_args": "--session-start odd"}' in b and '<votes mode>' not in b
    assert 'blocked: robots.txt' in b and '{{' not in b and 'surname only' in card('A', 'zz')
    b = card('B', 'qq'); assert '<votes mode>' in b and 'No legislature profile is on file for `qq`' in b, 'no profile: the recipe is filled by hand, and the card says so'
    leg_profile(W, votes={'mode': 'legiscan-plan', 'official_hosts': ['votes.zz.example'], 'legiscan_args': None, 'floor_rule': 'x', 'gaps': []})
    assert 'legiscan_args' not in card('B', 'zz').split('**B9.')[1].split('```')[1], 'no extra flags: no legiscan_args line'
    leg_profile(W)
    store = f'{W}/backend/data/source-store/instruments/state-zz'; os.makedirs(store); open(f'{store}/ZZ-HB-1-2025.json', 'w').write('{}')
    json.dump(['ZZ-HB-1-2025'], open(f'{t}/bills.json', 'w'))
    bt = ['bill-table', '--profile', P, '--state', 'zz', '--state-name', 'Zedland', '--worktree', W, '--bills', f'{t}/bills.json', '--parts', '1']
    run('stage5_prompts.py', *bt); assert 'Zedland marks new law in capitals.' in open(f'{S}/waves/zz-billtable/part0.md').read()
    open(f'{t}/note.md', 'w').write('- A note for this run only.'); run('stage5_prompts.py', *bt, '--note-file', f'{t}/note.md')
    p0 = open(f'{S}/waves/zz-billtable/part0.md').read(); assert 'A note for this run only.' in p0 and 'capitals' not in p0, 'a note given for the run replaces the profile\'s'
    open(f'{t}/one.txt', 'w').write('a\n')
    run('stage5_prompts.py', 'search-briefs', '--profile', P, '--state', 'zz', '--roster', f'{S}/batches/zz-roster.tsv', '--ids', f'{t}/one.txt', '--worktree', W)
    assert 'Skip the Zedland vote pages.' in open(f'{S}/zz/briefs/a.md').read()


@check
def check_fill_quotes_reads_the_text_with_and_without_struck_words(t):
    """A quote must be in the saved text, as printed or as the law reads after the strikes; a wrong quote fails."""
    os.makedirs(f'{t}/fill'); os.makedirs(f'{t}/texts'); W = f'{t}/wt'; leg_profile(W)
    open(f'{t}/texts/ZZ-HB-1-2025.enrolled.txt', 'w').write('A person may not sell a [-large-] widget {+of any size+} to a buyer who has no permit at all. Other words follow here.')
    def fill(lines, **k): json.dump({'id': 'ZZ-HB-1-2025', 'on_topic': True, 'operative_text': '\n'.join(lines), **k}, open(f'{t}/fill/ZZ-HB-1-2025.json', 'w'))
    go = lambda *a, ok=True: run('check_fill_quotes.py', '--fills', f'{t}/fill', '--texts', f'{t}/texts', '--state', 'zz', '--worktree', W, *a, ok=ok)
    fill(['Sec. 3 (new): A person may not sell a widget of any size to a buyer who has no permit',     # as the law reads after the strike
          'NEW PART. Sec. 4: A person may not sell a large widget of any size to a buyer who',           # as printed; the label is the legislature's own
          '(a) may not sell a widget ... to a buyer who has no permit at all'])
    assert 'checked 3 quote parts; misses 0' in go().stdout
    fill(['Sec. 3: A person may always sell a widget of any size to any buyer who asks'])
    r = go(ok=False); assert r.returncode == 1 and 'MISS ZZ-HB-1-2025' in r.stdout, 'a planted wrong quote must fail'
    assert go('--skip', 'ZZ-HB-1-2025').returncode == 0 and '0 bill(s)' in go('--flag', 'not_set').stdout
    json.dump({'id': 'ZZ-SB-2-2025', 'operative_text': 'A person may not sell a widget of any size'}, open(f'{t}/fill/ZZ-SB-2-2025.json', 'w'))
    r = go('--skip', 'ZZ-HB-1-2025', ok=False); assert r.returncode == 1 and 'NO TEXT ZZ-SB-2-2025' in r.stdout, 'a fill with no saved text is not a pass'
    os.remove(f'{t}/fill/ZZ-SB-2-2025.json'); fill(['NEW PART. Sec. 4: A person may not sell a large widget of any size to a buyer who'])
    leg_profile(W, fill_quotes={'label_strips': []})
    assert go(ok=False).returncode == 1, 'the legislature\'s own label is removed only because its profile names it'


@check
def check_fill_quotes_fails_a_changed_number_or_a_single_changed_word(t):
    """Nevada, 2026-11-21: "21" changed to "25" and "shall not" changed to "may" both passed, because the check read
    letters only and let a quarter of a long quote's windows miss. Every token of a quote must be in the text, in order."""
    os.makedirs(f'{t}/fill'); os.makedirs(f'{t}/texts'); W = f'{t}/wt'; leg_profile(W)
    law = ('1  A person who is under 21 years of age shall not purchase or possess a semiautomatic widget, and a dealer shall not sell one '
           'to that person unless the person holds a permit issued under section 202.3657 of this chapter and has completed a course of training '
           'approved by the sheriff of the county in which the person re- sides. 2  A dealer who violates this section is guilty of a misdemeanor.'
           ' 3  ' 'The sheriff may charge a fee of not more than 50 dollars for each permit issued under this section.')
    open(f'{t}/texts/ZZ-HB-7-2025.enrolled.txt', 'w').write(law)
    def fill(*lines): json.dump({'id': 'ZZ-HB-7-2025', 'operative_text': '\n'.join(lines)}, open(f'{t}/fill/ZZ-HB-7-2025.json', 'w'))
    go = lambda ok=True: run('check_fill_quotes.py', '--fills', f'{t}/fill', '--texts', f'{t}/texts', '--state', 'zz', '--worktree', W, ok=ok)
    good = ('A person who is under 21 years of age shall not purchase or possess a semiautomatic widget, and a dealer shall not sell one to that '
            'person unless the person holds a permit issued under section 202.3657 of this chapter and has completed a course of training approved '
            'by the sheriff of the county in which the person resides.')
    # honest: a word the text breaks over a line, a line number inside a quote, a label the fill adds
    fill(good, 'A dealer who violates this section is guilty of a misdemeanor. The sheriff may charge a fee of not more than 50 dollars',
         'Sec. 2 (new law): A dealer who violates this section is guilty of a misdemeanor')
    r = go(ok=False); assert 'checked 3 quote parts; misses 0' in r.stdout, r.stdout
    for wrong, why in ((good.replace('under 21 years', 'under 25 years'), 'a changed number'),
                       (good.replace('shall not purchase', 'may purchase'), 'one changed word'),
                       (good.replace('202.3657', '202.3655'), 'a changed section number'),
                       ('The sheriff may charge a fee of not more than 500 dollars for each permit issued under this section', 'a changed amount')):
        fill(wrong); r = go(ok=False)
        assert r.returncode == 1 and 'MISS ZZ-HB-7-2025' in r.stdout, f'{why} must fail: {r.stdout}'


FAKE_CLAUDE = """#!/usr/bin/env python3
import json, os, sys
C = os.environ['STUB_DIR']; a = sys.argv[1:]
call = {'argv': a, 'no_write': os.environ.get('STAGE5_NO_DB_WRITE'), 'cwd': os.getcwd(), 'leg_env': {k: v for k, v in os.environ.items() if k.startswith('STAGE5_LEG_')}}
json.dump(call, open(C + '/call.json', 'w')); open(C + '/calls.jsonl', 'a').write(json.dumps(call) + '\\n')
n = int(open(C + '/n.txt').read()) if os.path.exists(C + '/n.txt') else 0; open(C + '/n.txt', 'w').write(str(n + 1))
replies = open(C + '/reply.txt').read().split('\\n===NEXT===\\n'); reply = replies[min(n, len(replies) - 1)]
if reply == 'CRASH': sys.exit(3)
sid = a[a.index('--session-id') + 1] if '--session-id' in a else a[a.index('--resume') + 1]
turns = int(open(C + '/turns.txt').read()) if os.path.exists(C + '/turns.txt') else 20
print(json.dumps({'session_id': sid, 'result': reply, 'num_turns': turns}))
"""


@check
def leg_job_runs_federal_rounds_and_finishes_as_slim_legs(t):
    """Ruling 2026-12-03: every Stage 5 run is slim. Federal, re-code rounds and finishes had no leg, so they ran in
    desktop sessions at about three times the cost a step. `leg.py job --card …` runs any card through the same chain."""
    os.makedirs(t); P, S = topic_folder(t, control_groups=['1:7']); C, bin_ = f'{t}/stub', f'{t}/bin'; os.makedirs(C); os.makedirs(bin_)
    open(f'{bin_}/claude', 'w').write(FAKE_CLAUDE); os.chmod(f'{bin_}/claude', 0o755); fake_gh(bin_)
    env = dict(os.environ, STUB_DIR=C, PATH=bin_ + os.pathsep + os.environ['PATH'], **LEG_BRANCH); env.pop('STAGE5_NO_DB_WRITE', None)
    def job(reply, *a):
        open(f'{C}/reply.txt', 'w').write(reply)
        for f in ('call.json', 'calls.jsonl', 'n.txt'):
            if os.path.exists(f'{C}/{f}'): os.remove(f'{C}/{f}')
        p = subprocess.run([sys.executable, '-I', os.path.join(TOOLS, 'leg.py'), 'job', '--profile', P, *a], capture_output=True, text=True, env=env)
        return p, (json.load(open(f'{C}/call.json')) if os.path.exists(f'{C}/call.json') else None)
    p, c = job('Set-up done.\n\nDONE federal', '--card', 'federal', '--unit', 'federal')
    assert p.returncode == 0 and p.stdout.strip() == 'DONE federal', (p.returncode, p.stdout, p.stderr[-400:])
    a = c['argv']; card = open(f'{S}/us/CARD-federal.md').read()
    assert c['no_write'] == '1' and '--safe-mode' in a and a[a.index('--model') + 1] == 'opus', 'a job is a slim leg: no writes, Opus, safe mode'
    assert '# Job card — federal' in a[1] and 'You are running this card as a slim session' in a[1] and f'{S}/us/desk/QUESTION-federal-<n>.md' in a[1] and '{{' not in a[1]
    assert f'--profile {P} --unit federal' in card and '{{' not in card, card
    st = json.load(open(f'{S}/us/desk/leg-federal.json')); assert st['last'] == 'DONE federal' and st['leg'] == 'federal', st
    p, c = job('DONE federal', '--card', 'federal', '--unit', 'federal'); assert p.returncode != 0 and c is None and 'already DONE' in p.stderr, 'a finished job is not run twice'
    p, c = job('DONE x', '--card', 'federal', '--state', 'zz'); assert p.returncode != 0 and c is None, 'federal goes with --unit federal'
    p, c = job('DONE x', '--card', 'round', '--state', 'zz'); assert p.returncode != 0 and c is None and '--name' in p.stderr, 'a round needs a name'
    open(f'{t}/ids.txt', 'w').write('p1\n'); open(f'{t}/why.txt', 'w').write('a ruling\n')
    p, c = job(f'STOP question {S}/zz/desk/QUESTION-round-sb1-1.md', '--card', 'round', '--state', 'zz', '--name', 'sb1', '--ids', f'{t}/ids.txt', '--why', f'{t}/why.txt')
    assert p.returncode == 10, (p.stdout, p.stderr[-300:])
    card = open(f'{S}/zz/CARD-round-sb1.md').read(); assert f'--state zz --round sb1 --ids {t}/ids.txt --why {t}/why.txt' in card and 'DONE round-sb1' in card, card
    p, c = job('DONE finish', '--card', 'finish', '--state', 'zz'); assert p.returncode == 0 and f'{S}/batches/zz-ids.txt' in open(f'{S}/zz/CARD-finish.md').read()
    open(f'{t}/mine.md', 'w').write('# my card {{NOPE}}\n')
    p, c = job('DONE mine', '--card', f'{t}/mine.md', '--state', 'zz'); assert p.returncode != 0 and c is None and 'unfilled slot' in p.stderr, 'an unfilled slot starts nothing'
    open(f'{t}/mine.md', 'w').write('# my card for {{xx}}\n')
    p, c = job('DONE mine', '--card', f'{t}/mine.md', '--state', 'zz'); assert p.returncode == 0 and '# my card for zz' in c['argv'][1], 'a card file of your own'
    T = os.path.normpath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'templates'))
    for j in ('federal', 'round', 'finish'):
        x = open(f'{T}/stage5-job-{j}.md').read()
        for word in ('gun', 'firearm', 'voter', 'rung 5'): assert word not in x, f'stage5-job-{j}.md names {word!r}'


@check
def leg_starts_only_on_a_branch_of_its_own_and_lists_the_running_session(t):
    """Minnesota 2026-12-03: leg A committed 256 files on a spec branch with an open pull request, and its close-out
    measured the desk's transcript (the newest in the folder) instead of its own. A leg refuses master, main, a detached
    HEAD and a branch with another open pull request; `leg.py sessions` adds the running session (STAGE5_LEG_SESSION)."""
    os.makedirs(t); sys.path.insert(0, TOOLS)
    import importlib; lg = importlib.import_module('leg'); importlib.reload(lg)
    sys.path.remove(TOOLS)
    none, other, own = (lambda w, b: []), (lambda w, b: [(1743, b)]), (lambda w, b: [(1745, b)])
    for b in ('', 'master', 'main'): assert 'REFUSED' in lg.branch_refusal(t, 'mn', b, none), b
    assert 'REFUSED' in lg.branch_refusal(t, 'mn', 'docs/s3-research-token-cost', other), 'another open pull request'
    assert lg.branch_refusal(t, 'mn', 'feat/stage5-voting-rights-mn', own) == '', "the state's own pull request"
    assert lg.branch_refusal(t, 'mn', 'desk-voting-rights-1203', none) == '', 'a branch of its own with no pull request'
    assert lg.branch_refusal(t, 'mn', 'admin-fix', other) and lg.branch_refusal(t, 'mn', 'mnemonic', other), 'a state code inside a word is not the state'
    assert lg.branch_refusal(t, 'mn', 'desk-x', lambda w, b: None) == '', 'GitHub not reachable: warn and go on'
    P, S = topic_folder(t + '/tf', control_groups=['1:7']); home = f'{t}/home'; os.makedirs(f'{home}/.claude/projects/p'); D = f'{S}/zz/desk'; os.makedirs(D)
    for sid in ('s1', 's2', 'live'): open(f'{home}/.claude/projects/p/{sid}.jsonl', 'w').write('{}\n')
    json.dump({'session_id': 's2', 'sessions': ['s1', 's2']}, open(f'{D}/leg-A.json', 'w'))
    env = {k: v for k, v in os.environ.items() if not k.startswith('STAGE5_')}; env['HOME'] = home
    ls = lambda **e: subprocess.run([sys.executable, '-I', os.path.join(TOOLS, 'leg.py'), 'sessions', '--profile', P, '--state', 'zz'], capture_output=True, text=True, env={**env, **e}).stdout.split()
    got = [os.path.basename(x) for x in ls()[1::2]]; assert got == ['s1.jsonl', 's2.jsonl'], got
    got = [os.path.basename(x) for x in ls(STAGE5_LEG_SESSION='live')[1::2]]; assert got == ['s1.jsonl', 's2.jsonl', 'live.jsonl'], got
    got = [os.path.basename(x) for x in ls(STAGE5_LEG_SESSION='s2')[1::2]]; assert got == ['s1.jsonl', 's2.jsonl'], 'listed once'
    T = os.path.normpath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'templates'))
    for c in ('stage5-card-A.md', 'stage5-card-B.md'):
        x = open(f'{T}/{c}').read(); assert 'leg.py sessions' in x and "this session's .jsonl" not in x, f'{c} still asks the leg to name its own transcript'


@check
def leg_starts_a_slim_session_that_cannot_write_and_turns_its_last_line_into_a_stop(t):
    """A leg is the card plus the slim rules, started slim with the no-write flag; only a listed last line counts."""
    os.makedirs(t); P, S = topic_folder(t, control_groups=['1:7']); C, bin_ = f'{t}/stub', f'{t}/bin'; os.makedirs(C); os.makedirs(bin_)
    open(f'{bin_}/claude', 'w').write(FAKE_CLAUDE); os.chmod(f'{bin_}/claude', 0o755); fake_gh(bin_)
    env = dict(os.environ, STUB_DIR=C, PATH=bin_ + os.pathsep + os.environ['PATH'], **LEG_BRANCH); env.pop('STAGE5_NO_DB_WRITE', None)
    T = os.path.normpath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'templates'))
    rules = open(f'{T}/stage5-slim-rules.md').read(); deskT = open(f'{T}/stage5-card-desk.md').read()
    for word in ('gun', 'firearm', 'voter', 'rung 5', '1,2,3'): assert word not in rules and word not in deskT, f'a slim-session template names {word!r}'
    assert 'never write the database' in rules and 'desk.py write --profile {{PROFILE}} --state {{xx}} --auto' in deskT and 'npm run waiting' in deskT
    assert 'listed: <id>' in rules and 'listed: <the id it printed>' in deskT, 'a STOP question goes on the list and the leg resumes'
    for gone in ('standing', '--approve-yes', "runner's yes for this batch"): assert gone not in deskT, f'the desk card still offers {gone!r}'
    def leg(reply, *a, which='A'):
        open(f'{C}/reply.txt', 'w').write(reply)
        for f in ('call.json', 'calls.jsonl', 'n.txt'):
            if os.path.exists(f'{C}/{f}'): os.remove(f'{C}/{f}')
        p = subprocess.run([sys.executable, '-I', os.path.join(TOOLS, 'leg.py'), which, '--profile', P, '--state', 'zz', '--state-name', 'Zedland', *a], capture_output=True, text=True, env=env)
        return p, (json.load(open(f'{C}/call.json')) if os.path.exists(f'{C}/call.json') else None)
    D = f'{S}/zz/desk'
    p, c = leg(f'Bill table done.\n\nSTOP question {D}/QUESTION-A-1.md')
    assert p.returncode == 10 and p.stdout.strip() == f'STOP question {D}/QUESTION-A-1.md', (p.returncode, p.stdout, p.stderr[-300:])
    a = c['argv']
    assert c['no_write'] == '1' and c['cwd'].endswith('/backend'), 'every slim session is started with the no-write flag'
    assert a[0] == '-p' and '--safe-mode' in a and '--disable-slash-commands' in a and a[a.index('--model') + 1] == 'opus' and '--resume' not in a
    assert a[a.index('--tools') + 1] == a[a.index('--allowedTools') + 1] and 'Bash' in a[a.index('--tools') + 1]
    assert '# Session A card' in a[1] and 'You are running this card as a slim session' in a[1] and f'{D}/QUESTION-A-<n>.md' in a[1] and '{{' not in a[1]
    sidA = a[a.index('--session-id') + 1]; assert c['leg_env'] == {'STAGE5_LEG_SESSION': sidA, 'STAGE5_LEG_CAP': '100000', 'STAGE5_LEG_LOG': f'{D}/LOG-A.md'}, c['leg_env']
    st = json.load(open(f'{D}/leg-A.json')); assert st['session_id'] == sidA and st['sessions'] == [sidA] and st['last'].startswith('STOP question') and len(st['runs']) == 1
    p, c = leg('DONE A'); assert p.returncode != 0 and c is None and '--answer' in p.stderr, 'a started leg is resumed, never started twice'
    open(f'{t}/ans.md', 'w').write('Rung question: "Direction only (Recommended)"')
    p, c = leg('All steps finished.\nDONE A', '--answer', f'{t}/ans.md')
    a = c['argv']; assert p.returncode == 0 and a[a.index('--resume') + 1] == sidA and c['leg_env']['STAGE5_LEG_SESSION'] == sidA and 'Direction only (Recommended)' in a[1] and '# Session A card' not in a[1] and c['no_write'] == '1'
    assert len(json.load(open(f'{D}/leg-A.json'))['runs']) == 2
    p, c = leg('DONE A'); assert p.returncode != 0 and c is None and 'already DONE' in p.stderr
    p, c = leg('x', '--answer', f'{t}/ans.md', which='B'); assert p.returncode != 0 and c is None, 'no answer for a leg that never started'
    for reply, code in ((f'Preview ready.\nSTOP write {S}/write/zz-01/PREVIEW.md', 11), ('STOP blocked the import refused 3 files: see run/step-3.log', 12),
                        ('DONE B\nActually one more thing is left.', 2), ('I will stop here and wait.', 2), ('', 2), ('CRASH', 2), ('STOP approve now', 11)):
        if os.path.exists(f'{D}/leg-B.json'): os.remove(f'{D}/leg-B.json')
        p, c = leg(reply, which='B'); assert p.returncode == code, (reply, p.returncode, p.stdout)
    open(f'{t}/empty.md', 'w').write('  \n'); p, c = leg('DONE B', '--answer', f'{t}/empty.md', which='B'); assert p.returncode != 0 and c is None, 'an empty answer is not sent'
    run('session_card.py', 'desk', '--profile', P, '--state', 'zz', '--state-name', 'Zedland', '--out', f'{t}/desk.md')
    d = open(f'{t}/desk.md').read(); assert '{{' not in d and f'{D}' in d and 'write-batch.sh' in d and 'leg.py A --profile' in d and 'desk.py write --profile' in d and '--auto' in d and 'waiting.py add' in d and '--kind question' in d and 'standing' not in d and len(d) < 6500
    # the write script itself refuses in a slim session, before it runs the writer
    open(f'{bin_}/npx', 'w').write('#!/bin/sh\necho ran >> "$STUB_DIR/npx.txt"\n'); os.chmod(f'{bin_}/npx', 0o755); os.makedirs(f'{t}/b')
    go = lambda mode, e: subprocess.run(['zsh', os.path.join(TOOLS, 'write-batch.sh'), S, f'{t}/b', 'made-up-topic', 'state:zz', mode], capture_output=True, text=True, env=e, cwd=t)
    r = go('apply', dict(env, STAGE5_NO_DB_WRITE='1'))
    assert r.returncode == 5 and 'REFUSED' in r.stderr and not os.path.exists(f'{C}/npx.txt'), (r.returncode, r.stderr[-200:])
    go('apply', env); assert os.path.exists(f'{C}/npx.txt'), 'outside a slim session the write script still runs the writer'


@check
def leg_hands_over_to_a_fresh_session_past_the_size_cap(t):
    """A leg is a chain of sessions: `leg.py log` reports the session's size from its transcript, and a hand-over starts a fresh session."""
    os.makedirs(t); P, S = topic_folder(t, control_groups=['1:7']); C, bin_, home = f'{t}/stub', f'{t}/bin', f'{t}/home'; os.makedirs(C); os.makedirs(bin_)
    open(f'{bin_}/claude', 'w').write(FAKE_CLAUDE); os.chmod(f'{bin_}/claude', 0o755); fake_gh(bin_); os.makedirs(f'{home}/.claude/projects/p')
    env = dict(os.environ, STUB_DIR=C, HOME=home, PATH=bin_ + os.pathsep + os.environ['PATH'])
    for k in [k for k in env if k.startswith('STAGE5_')]: env.pop(k)
    env.update(LEG_BRANCH); D = f'{S}/zz/desk'; LEG = os.path.join(TOOLS, 'leg.py')
    def transcript(sid, *sizes):   # one assistant step per size: new input, cache read and cache write all count
        with open(f'{home}/.claude/projects/p/{sid}.jsonl', 'w') as fh:
            fh.write(json.dumps({'type': 'user', 'message': {'content': 'go'}}) + '\n')
            for i, n in enumerate(sizes):
                fh.write(json.dumps({'type': 'assistant', 'message': {'id': f'm{i}', 'usage': {'input_tokens': 10, 'cache_read_input_tokens': n - 110, 'cache_creation_input_tokens': 100, 'output_tokens': 999999}}}) + '\n')
    def leg(reply, *a, which='A', turns=20):
        open(f'{C}/reply.txt', 'w').write(reply); open(f'{C}/turns.txt', 'w').write(str(turns))
        for f in ('call.json', 'calls.jsonl', 'n.txt'):
            if os.path.exists(f'{C}/{f}'): os.remove(f'{C}/{f}')
        p = subprocess.run([sys.executable, '-I', LEG, which, '--profile', P, '--state', 'zz', '--state-name', 'Zedland', *a], capture_output=True, text=True, env=env)
        return p, ([json.loads(l) for l in open(f'{C}/calls.jsonl')] if os.path.exists(f'{C}/calls.jsonl') else [])
    # --- the size line: the latest step's whole input, against the cap; output tokens are not size
    log = lambda line, sid, cap='100000', **kw: subprocess.run([sys.executable, '-I', LEG, 'log', *([line] if line else [])], capture_output=True, text=True,
                                                              env=dict(env, STAGE5_LEG_LOG=f'{t}/LOG.md', STAGE5_LEG_SESSION=sid, STAGE5_LEG_CAP=cap), **kw)
    transcript('s-small', 150000, 99999); transcript('s-big', 5000, 100000)
    r = log('A1 bill list: 40 bills', 's-small'); assert r.returncode == 0 and '99,999 of 100,000' in r.stdout and 'carry on' in r.stdout and 'HAND OVER' not in r.stdout, r.stdout + r.stderr
    r = log('- A2 texts: 38 of 40', 's-big'); assert 'HAND OVER NOW' in r.stdout and '100,000 of 100,000' in r.stdout, r.stdout
    r = log('', 's-big', cap='0', input='A3 "quoted" line\n'); assert 'carry on' in r.stdout and 'HAND OVER' not in r.stdout, 'a cap of 0 turns the cap off'
    r = log('A4', 's-none'); assert r.returncode == 0 and 'unknown' in r.stdout and 'carry on' in r.stdout, 'a session with no transcript is never told to hand over'
    assert open(f'{t}/LOG.md').read() == '- A1 bill list: 40 bills\n- A2 texts: 38 of 40\n- A3 "quoted" line\n- A4\n', open(f'{t}/LOG.md').read()
    r = subprocess.run([sys.executable, '-I', LEG, 'log', 'x'], capture_output=True, text=True, env=env); assert r.returncode != 0 and 'not inside a slim leg' in r.stderr
    # --- a hand-over starts a fresh session with the card, the rules and the note; the desk only sees the end
    os.makedirs(D); note = f'{D}/CONTINUE-A-1.md'; open(note, 'w').write('On step A3. Next: bill_table.py check.\n')
    p, calls = leg(f'Texts done.\nSTOP handover {note}\n===NEXT===\nDONE A')
    assert p.returncode == 0 and p.stdout.strip() == 'DONE A' and len(calls) == 2, (p.returncode, p.stdout, p.stderr[-300:], len(calls))
    a0, a1 = calls[0]['argv'], calls[1]['argv']; s0, s1 = a0[a0.index('--session-id') + 1], a1[a1.index('--session-id') + 1]
    assert s0 != s1 and '--resume' not in a1 and calls[1]['no_write'] == '1' and calls[1]['leg_env']['STAGE5_LEG_SESSION'] == s1
    assert '# Session A card' in a1[1] and 'When the session is large' in a1[1] and 'You are continuing this leg' in a1[1] and note in a1[1] and 'You are continuing' not in a0[1]
    assert f'{D}/CONTINUE-A-<n>.md' in a0[1] and 'The cap for this\nleg is 100,000 tokens' in a0[1] and '{{' not in a0[1]
    st = json.load(open(f'{D}/leg-A.json')); assert st['sessions'] == [s0, s1] and st['session_id'] == s1 and [r['session'] for r in st['runs']] == [s0, s1] and st['last'] == 'DONE A'
    transcript(s0, 5000); transcript(s1, 5000)
    r = subprocess.run([sys.executable, '-I', LEG, 'sessions', '--profile', P, '--state', 'zz'], capture_output=True, text=True, env=env)
    assert r.stdout.split() == ['--session', f'{home}/.claude/projects/p/{s0}.jsonl', '--session', f'{home}/.claude/projects/p/{s1}.jsonl'], r.stdout + r.stderr
    # --- a hand-over naming no file is not followed; one inside MIN_TURNS steps stops the leg as blocked (a cap too low would loop)
    os.remove(f'{D}/leg-A.json'); p, calls = leg(f'STOP handover {D}/CONTINUE-A-9.md\n===NEXT===\nDONE A')
    assert p.returncode == 2 and len(calls) == 1 and 'missing or empty' in p.stdout, (p.returncode, p.stdout)
    os.remove(f'{D}/leg-A.json'); p, calls = leg(f'STOP handover {note}', turns=3)
    assert p.returncode == 12 and len(calls) == 1 and p.stdout.startswith('STOP blocked the leg handed over again after 3 steps'), (p.returncode, p.stdout)
    os.remove(f'{D}/leg-A.json'); p, calls = leg(f'STOP handover {note}')
    assert p.returncode == 12 and len(calls) == 13 and '13 hand-overs' in p.stdout, (p.returncode, len(calls), p.stdout)
    # --- an answer goes to a fresh session only when the stopped one is past the cap AND left a note in its last run
    def answered(size, with_note, *a):
        for f in glob.glob(f'{D}/*'): os.remove(f)
        p, calls = leg(f'STOP question {D}/QUESTION-B-1.md', which='B'); sid = json.load(open(f'{D}/leg-B.json'))['session_id']; transcript(sid, size)
        if with_note: open(f'{D}/CONTINUE-B-1.md', 'w').write('On step B8. The question is open.\n')
        open(f'{t}/ans.md', 'w').write('Option A, as recommended')
        p, calls = leg('DONE B', '--answer', f'{t}/ans.md', *a, which='B'); assert p.returncode == 0 and len(calls) == 1, (p.returncode, p.stdout, p.stderr[-300:])
        return sid, calls[0]['argv'], json.load(open(f'{D}/leg-B.json'))
    sid, a, st = answered(140000, True)
    assert '--resume' not in a and a[a.index('--session-id') + 1] != sid and st['sessions'] == [sid, st['session_id']]
    assert '# Session B card' in a[1] and f'{D}/CONTINUE-B-1.md' in a[1] and 'Option A, as recommended' in a[1] and a[1].index('You are continuing') < a[1].index('Option A, as recommended')
    sid, a, st = answered(60000, True); assert a[a.index('--resume') + 1] == sid and st['sessions'] == [sid] and '# Session B card' not in a[1], 'a small session is resumed: it keeps what it knows'
    sid, a, st = answered(140000, False); assert a[a.index('--resume') + 1] == sid, 'a large session that left no note is resumed: a fresh one would know nothing'
    sid, a, st = answered(140000, True, '--cap', '0'); assert a[a.index('--resume') + 1] == sid, 'with the cap off nothing is handed over'
    # --- Utah 2026-11-15: a RESUMED session counts only this run's steps, so a hand-over a few steps after an answer is
    # not "the cap is too low"; and an answer after a blocked hand-over goes to a fresh session, never back to the full one
    for f in glob.glob(f'{D}/*'): os.remove(f)
    p, calls = leg(f'STOP question {D}/QUESTION-B-1.md', which='B'); sid = json.load(open(f'{D}/leg-B.json'))['session_id']; transcript(sid, 90000)
    open(f'{D}/CONTINUE-B-1.md', 'w').write('On step B9.\n'); open(f'{t}/ans.md', 'w').write('Leave them unread')
    p, calls = leg(f'STOP handover {D}/CONTINUE-B-1.md\n===NEXT===\nDONE B', '--answer', f'{t}/ans.md', which='B', turns=4)
    assert p.returncode == 0 and len(calls) == 2 and calls[0]['argv'][calls[0]['argv'].index('--resume') + 1] == sid, (p.returncode, p.stdout, len(calls))
    assert '--resume' not in calls[1]['argv'] and 'You are continuing this leg' in calls[1]['argv'][1], 'the resumed session hands over to a fresh one'
    for f in glob.glob(f'{D}/*'): os.remove(f)
    open(f'{D}/CONTINUE-B-1.md', 'w').write('On B9.\n'); p, calls = leg(f'STOP handover {D}/CONTINUE-B-1.md', which='B', turns=3)
    assert p.returncode == 12, 'a FRESH session that hands over inside MIN_TURNS steps is still blocked'
    sid = json.load(open(f'{D}/leg-B.json'))['session_id']; transcript(sid, 90000); open(f'{t}/ans.md', 'w').write('carry on')
    p, calls = leg('DONE B', '--answer', f'{t}/ans.md', which='B')
    assert p.returncode == 0 and '--resume' not in calls[0]['argv'] and 'You are continuing this leg' in calls[0]['argv'][1], 'after a blocked hand-over the answer goes to a fresh session'
    # --- Ohio 2026-11-16: a session that worked for 28 minutes reported 1 step (its last reply was a wake-up after a
    # background task). Few steps AND a short run say "the cap is too low"; few steps after a long run do not.
    for f in glob.glob(f'{D}/*'): os.remove(f)
    open(f'{D}/CONTINUE-B-1.md', 'w').write('On B9.\n'); env['STAGE5_LEG_QUICK'] = '0'
    p, calls = leg(f'STOP handover {D}/CONTINUE-B-1.md\n===NEXT===\nDONE B', which='B', turns=1)
    del env['STAGE5_LEG_QUICK']
    assert p.returncode == 0 and len(calls) == 2 and 'You are continuing this leg' in calls[1]['argv'][1], (p.returncode, p.stdout, len(calls))


@check
def wave_starts_agents_slim_and_only_with_named_tools(t):
    os.makedirs(t); open(f'{t}/p.md', 'w').write('x')
    open(f'{t}/jobs.tsv', 'w').write(f'name\tprompt_file\tmodel\ttools\na\t{t}/p.md\topus\tRead,Write\n')
    out = run('wave.py', f'{t}/jobs.tsv', '--out', f'{t}/o', '--print').stdout
    assert '--safe-mode' in out and '--tools Read,Write' in out and 'claude-opus-5-5' in out, out
    assert '--safe-mode' not in run('wave.py', f'{t}/jobs.tsv', '--out', f'{t}/o', '--print', '--full').stdout


def _ds(t, persons, year=2026):
    """One XX dataset folder; persons: (people_id, dict of person fields)."""
    d = f'{t}/ds/XX-1/2025/s'; os.makedirs(f'{d}/bill', exist_ok=True); os.makedirs(f'{d}/people', exist_ok=True)
    json.dump({'bill': {'session': {'year_end': year}}}, open(f'{d}/bill/1.json', 'w'))
    for i, p in persons: json.dump({'person': {'people_id': i, 'role': 'Rep', 'district': '', **p}}, open(f'{d}/people/{i}.json', 'w'))


def _ids(t, rows):
    open(f'{t}/ids.tsv', 'w').write('politician_id\tid_type\tid_value\tmatch_method\n' + ''.join('\t'.join(r) + '\n' for r in rows))


def _lc(t, *extra):
    return run('link_check.py', '--state', 'xx', '--roster', f'{t}/roster.tsv', '--ds', f'{t}/ds', '--idmap', f'{t}/idmap.tsv',
               '--member-ids', f'{t}/ids.tsv', *extra, ok=False)


def _lines(t): return sorted(tuple(l.split('\t')[:2]) for l in open(f'{t}/idmap.tsv').read().splitlines() if l.strip() and not l.startswith('#'))
def _leads(t): return list(csv.DictReader(open(f'{t}/idmap-leads-xx.tsv'), delimiter='\t'))


@check
def link_check_stops_on_a_legislator_with_no_vote_link(t):
    """Kentucky 2026-11-14: six sitting members had no idmap line, so their votes were never read, and nothing said so.
    ID-5: the lines come from the map's trusted rows only; a name match is a lead, never a line."""
    _ds(t, [(7, {'first_name': 'Ann', 'last_name': 'Able', 'name': 'Ann Able', 'district': 'HD-7'}),
            (8, {'first_name': 'Deanna', 'last_name': 'Frazier', 'name': 'Deanna Frazier', 'district': 'HD-8'}),
            (9, {'first_name': 'Amy', 'last_name': 'Mays Bell', 'name': 'Amy Mays Bell', 'district': 'HD-9'})])
    rows = [('pa', 'Ann Able', 'sitting', 'Representative'), ('pg', 'Deanna Gordon', 'both', 'Senator'), ('pb', 'Amy Mays Bell', 'sitting', 'Representative'),
            ('pc', 'Cal Runner', 'candidate', 'Representative'), ('pv', 'Gia Gov', 'sitting', 'Governor')]
    def roster(rs): open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\tscope\toffice\n' + ''.join('\t'.join(r) + '\n' for r in rs))
    roster(rows)
    _ids(t, [('pa', 'legiscan', '7', 'seat'), ('pg', 'legiscan', '8', 'id_crosswalk'), ('pb', 'legiscan', '9', 'manual')])
    p = _lc(t, '--write'); assert p.returncode == 0 and '3 legislator(s)' in p.stdout and '0 NOT linked' in p.stdout, p.stdout + p.stderr   # the candidate and the governor are not asked for
    assert _lines(t) == [('7', 'pa'), ('8', 'pg'), ('9', 'pb')] and open(f'{t}/idmap.tsv').readline().startswith('# generated by link_check.py --write for XX ')
    assert _lc(t).returncode == 0, 'the file just written is the map'
    _ids(t, [('pa', 'legiscan', '7', 'seat'), ('pb', 'legiscan', '9', 'manual')])
    p = _lc(t, '--write'); assert p.returncode == 1 and '- Deanna Gordon (Senator)' in p.stdout and 'Deanna Frazier' in p.stdout, 'a changed surname is named beside the unlinked person'
    assert _lines(t) == [('7', 'pa'), ('9', 'pb')], 'a rewrite drops the line the map no longer holds'
    _ids(t, [('pa', 'legiscan', '7', 'seat'), ('pb', 'legiscan', '9', 'manual'), ('pg', 'legiscan', '8', 'name')])
    assert _lc(t, '--write').returncode == 1 and ('8', 'pg') not in _lines(t), 'a name-matched map row is not trusted'
    _ids(t, [('pa', 'legiscan', '7', 'seat'), ('pb', 'legiscan', '9', 'manual'), ('pg', 'legiscan', '77', 'seat')])
    assert _lc(t, '--write').returncode == 1, 'a map id whose person is not in the datasets links nobody'
    open(f'{t}/none.tsv', 'w').write('pg\tseated 2026-10-01, after the newest dataset\n')
    p = _lc(t, '--write', '--no-record', f'{t}/none.tsv'); assert p.returncode == 0 and 'excused: Deanna Gordon' in p.stdout, p.stdout
    open(f'{t}/none.tsv', 'w').write('pg\n'); assert _lc(t, '--no-record', f'{t}/none.tsv').returncode == 2, 'an excuse needs a reason'
    _ids(t, [('pg', 'legiscan', '8', 'seat')])
    p = _lc(t, '--write'); assert p.returncode == 1 and _lines(t) == [('8', 'pg')], 'a name match alone is never a line'
    got = sorted((r['people_id'], r['politician_id']) for r in _leads(t) if r['kind'].startswith('name match'))
    assert got == [('7', 'pa'), ('9', 'pb')], (got, p.stdout)   # 9: LegiScan's last_name is "Mays Bell"
    assert all('map row: ' in r['fix'] and ' legiscan ' in r['fix'] for r in _leads(t)), _leads(t)
    assert _lc(t, '--add').returncode == 2, '--add is refused, never quietly ignored'
    assert run('link_check.py', '--state', 'xx', '--roster', f'{t}/roster.tsv', '--ds', f'{t}/ds', '--idmap', f'{t}/idmap.tsv', ok=False).returncode == 2, 'no member ids: no verdict'
    roster([r[:3] + ('',) for r in rows]); assert _lc(t).returncode == 2, 'no office column filled: no verdict, never a pass'
    roster(rows); os.rename(f'{t}/ds/XX-1', f'{t}/ds/YY-1'); assert _lc(t).returncode == 2, 'no dataset people read: no verdict'


@check
def link_check_fails_a_line_the_map_does_not_hold(t):
    """ID-5: idmap.tsv is a copy of the map. A line added by hand, a line pointing at another person, a refusal line, a
    file with no header and a trusted link the file lacks each fail, and the message names the line. Lines of another
    state's records are not this state's to judge, and a rewrite keeps them."""
    _ds(t, [(7, {'first_name': 'Ann', 'last_name': 'Able', 'name': 'Ann Able'}), (8, {'first_name': 'Bo', 'last_name': 'Best', 'name': 'Bo Best'}),
            (9, {'first_name': 'Cy', 'last_name': 'Cole', 'name': 'Cy Cole'})])
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\tscope\toffice\npa\tAnn Able\tsitting\tRepresentative\n'
                                       'pb\tBo Best\tsitting\tRepresentative\npc\tCy Cole\tsitting\tRepresentative\n')
    _ids(t, [('pa', 'legiscan', '7', 'seat'), ('pb', 'legiscan', '8', 'seat')])
    open(f'{t}/none.tsv', 'w').write('pc\tnot in the map yet\n')
    open(f'{t}/idmap.tsv', 'w').write('500\tp-other-state\t# another state\'s line\n')
    assert _lc(t, '--write', '--no-record', f'{t}/none.tsv').returncode == 0
    gen = open(f'{t}/idmap.tsv').read(); assert gen.startswith('500\tp-other-state\t'), 'another state\'s line is kept'
    assert _lc(t, '--no-record', f'{t}/none.tsv').returncode == 0, 'the generated file passes'
    def tamper(text, *want):
        open(f'{t}/idmap.tsv', 'w').write(text); assert open(f'{t}/idmap.tsv').read() == text, 'the tamper is in place'
        p = _lc(t, '--no-record', f'{t}/none.tsv'); assert p.returncode == 1, (text, p.stdout)
        for w in want: assert w in p.stdout, (w, p.stdout)
    tamper(gen + '9\tpc\t# Cy Cole (checked by hand)\n', 'line 5 is not a trusted map link (the map holds no trusted id for that record): 9\tpc')
    tamper(gen.replace('8\tpb', '8\tpc'), 'line 4 is not a trusted map link (the map links it to pb)')
    tamper(gen + '9\t-\t# refused: a namesake\n', 'line 5 is not a trusted map link')
    tamper(''.join(l for l in gen.splitlines(True) if not l.startswith('7\t')), '1 trusted map link(s) are missing from the file (first: 7 -> pa)')
    tamper(''.join(l for l in gen.splitlines(True) if not l.startswith('# generated')), 'holds no XX section written from the map')
    open(f'{t}/idmap.tsv', 'w').write(gen.replace('# Ann Able', '# a comment edited by hand'))
    assert _lc(t, '--no-record', f'{t}/none.tsv').returncode == 0, 'a line is its two ids; the comment after them is not read'


@check
def link_check_wants_every_record_of_a_linked_member(t):
    """Nevada 2026-11-21: 18 members had a line for one record and none for the record that held their 2019
    sponsorships. The check passed, because one line links a member, and the sponsorships were never on file.
    ID-5: each such record is a lead, and the check fails until each lead has a decision, which survives a re-run."""
    _ds(t, [(i, {'first_name': f, 'last_name': l, 'name': f'{f} {l}', 'role': r, 'district': f'D-{i}'})
            for i, f, l, r in ((7, 'Ann', 'Able', 'Rep'), (17, 'Ann', 'Able', 'Rep'), (18, 'Ann', 'Able', 'Sen'), (8, 'Bo', 'Best', 'Sen'))]
           # a record made from a sponsor list: a title in the name, no given name, no district, the bill's chamber as its role
           + [(19, {'first_name': '', 'last_name': 'Senator', 'name': 'Senator Bo Best', 'role': 'Rep', 'district': ''})])
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\tscope\toffice\npa\tAnn Able\tsitting\tRepresentative\npb\tBo T. Best Jr.\tsitting\tSenator\n')
    _ids(t, [('pa', 'legiscan', '7', 'seat'), ('pb', 'legiscan', '8', 'seat')])
    p = _lc(t, '--write'); assert p.returncode == 1 and '0 NOT linked' in p.stdout and '3 record(s) of a linked member' in p.stdout, p.stdout + p.stderr
    assert '17\tAnn Able' in p.stdout and '18\tAnn Able' in p.stdout and '19\tSenator Bo Best' in p.stdout
    assert _lines(t) == [('7', 'pa'), ('8', 'pb')], 'a lead never becomes a line'
    L = {r['people_id']: r for r in _leads(t)}
    assert sorted(L) == ['17', '18', '19'] and 'another chamber' in L['18']['kind'] and 'another chamber' not in L['17']['kind'], L
    rows = _leads(t)
    for r in rows: r['decision'] = 'refused: a namesake who sat in the other chamber' if r['people_id'] == '18' else 'map row in CA_9999'
    with open(f'{t}/idmap-leads-xx.tsv', 'w', newline='') as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]), delimiter='\t', lineterminator='\n'); w.writeheader(); w.writerows(rows)
    p = _lc(t); assert p.returncode == 0 and 'NOT on file' not in p.stdout, p.stdout
    assert {r['people_id']: r['decision'] for r in _leads(t)}['18'].startswith('refused'), 'a decision survives the rewrite'


@check
def link_check_pairs_by_database_member_id_and_never_by_name(t):
    """CA_0402: an Open States person matched to the seat links by id, whatever the names say. A name-matched map row
    links nobody. Two trusted rows naming two people for one record are a CONFLICT, and neither is written."""
    os_ = lambda first, last, osid: {'first_name': first, 'last_name': last, 'name': f'{first} {last}', 'district': 'HD-1', '_openstates': {'person_id': osid}}
    # Open States calls her "Cassie Chambers": no name rule would pair her with "Cassie Chambers Armstrong" … but her id does.
    _ds(t, [(9000001, os_('Cassie', 'Chambers', 'ocd-person/aaa')), (9000002, os_('Bo', 'Kim', 'ocd-person/bbb')),
            (500, os_('Di', 'Diaz', 'ocd-person/ddd'))])
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\tscope\toffice\npa\tCassie Chambers Armstrong\tsitting\tRepresentative\n'
                                       'pb\tBo Kim\tsitting\tRepresentative\npd\tDi Diaz\tsitting\tRepresentative\npe\tEd Else\tsitting\tRepresentative\n')
    _ids(t, [('pa', 'openstates', 'ocd-person/aaa', 'seat'), ('pb', 'openstates', 'ocd-person/bbb', 'name'),
             ('pd', 'openstates', 'ocd-person/ddd', 'seat'), ('pe', 'legiscan', '500', 'seat')])
    p = _lc(t, '--write')
    assert _lines(t) == [('9000001', 'pa')], (_lines(t), p.stdout)
    assert 'CONFLICT: record 500' in p.stdout and p.returncode == 1, p.stdout
    L = {r['people_id']: r for r in _leads(t)}
    assert L['9000002']['politician_id'] == 'pb' and 'map row: pb openstates ocd-person/bbb manual' in L['9000002']['fix'], L


@check
def link_check_leads_a_converter_made_record_to_a_name_override(t):
    """Oregon 2026-11-20: the record names Rep. Emerson Levy in full; the dump holds her as "Em Levy". The converter could not
    tie the two, so it made a name-only record for her in each session. ID-5: such a record is never a line; it is a lead
    whose fix is a name override for convert.py (the record's own key -> the member's Open States id), so the votes come
    back under her Open States person, which the map links by seat. One that fits no one, or a dump label such as
    "Rep Levy", is not a lead.
    Another given name that starts with the same two letters ("Alexander Macedo" for Alexandra) is never a line, but it
    IS a lead since #1898 (2026-12-06): the two-letter rule that finds "Michael Weissman" for Mike cannot tell a namesake
    from a nickname, so it hands the record to a person, and its kind says to check for a former namesake."""
    def person(name, osid=None, key=None):
        return {'first_name': '' if not osid else name.split()[0], 'last_name': name.split()[-1] if osid else name.split()[0], 'name': name,
                '_openstates': {'person_id': osid, **({} if osid else {'name_only': True}), **({'override_key': key} if key else {})}}
    _ds(t, [(9000001, person('Em Levy', 'ocd-person/aaa')), (9000002, person('Bobby Levy', 'ocd-person/bbb')),
            (9000003, person('Emerson Levy', key='XX:2025:H:Emerson Levy')), (9000004, person('Emerson Levy')),
            (9000005, person('Rep Levy')), (9000006, person('Pat Nobody')),
            # California 2026-11-20: the record prints "Alexandra Macedo", the dump "Ali Macedo", the roster "Alexandra M. Macedo":
            # a middle initial the record leaves out still names her; another given name does not
            (9000007, person('Ali Macedo', 'ocd-person/ccc')), (9000008, person('Alexandra Macedo')), (9000009, person('Alexander Macedo'))])
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\tscope\toffice\npe\tEmerson Levy\tsitting\tRepresentative\n'
                                       'pb\tBobby Levy\tsitting\tRepresentative\npm\tAlexandra M. Macedo\tsitting\tRepresentative\n')
    _ids(t, [('pe', 'openstates', 'ocd-person/aaa', 'seat'), ('pb', 'openstates', 'ocd-person/bbb', 'seat'), ('pm', 'openstates', 'ocd-person/ccc', 'seat')])
    p = _lc(t, '--write')
    assert _lines(t) == [('9000001', 'pe'), ('9000002', 'pb'), ('9000007', 'pm')], (_lines(t), p.stdout)
    L = {r['people_id']: r for r in _leads(t)}
    assert sorted(L) == ['9000003', '9000004', '9000008', '9000009'] and p.returncode == 1, (L, p.stdout)
    assert L['9000009']['politician_id'] == 'pm' and 'first two letters' in L['9000009']['kind'] and 'a former namesake?' in L['9000009']['kind'], L['9000009']
    assert 'namesake' not in L['9000008']['kind'], ('the whole name with a middle initial left out is not a two-letter guess', L['9000008'])
    assert 'name override: "XX:2025:H:Emerson Levy": "ocd-person/aaa"' in L['9000003']['fix'], L['9000003']
    assert 're-run convert.py to print the key' in L['9000004']['fix'] and '"ocd-person/aaa"' in L['9000004']['fix'], L['9000004']


@check
def link_check_leads_a_record_label_of_family_name_and_initials(t):
    """Maine 2026-11-20: the House record prints "Bridgeo, W.R." and "Ray, D.M."; the dump says "Bill Bridgeo", so the
    converter kept the record's label as a name-only record. A label of that shape is a lead for the one roster member of
    its chamber whose family name it is and whose first given name starts with its first initial. Two members who fit,
    an initial that does not, and a record that is not name-only are not leads.
    Since #1912 (ID-8 step 3, 2026-12-07), a record whose own chamber has no fit looks in the other chamber (a member who
    moved, or a namesake), and its kind says so: the Senate "Ray, D.M." is a lead for Representative D. Michael Ray. The
    House "Ray, D.M." keeps the plain kind."""
    def person(name, role='Rep', name_only=True):
        return {'first_name': '', 'last_name': name.split(',')[0], 'name': name, 'role': role, '_openstates': {'person_id': None, **({'name_only': True} if name_only else {})}}
    _ds(t, [(9000001, person('Bridgeo, W.R.')), (9000002, person('Ray, D.M.')), (9000003, person('Smith, J.')),
            (9000004, person('Bridgeo, X.')), (9000005, person('Talbot Ross, R.')), (9000006, person('Ray, D.M.', role='Sen')),
            (9000007, person('Ray, D.M.', name_only=False))])
    open(f'{t}/roster.tsv', 'w').write('politician_id\tfull_name\tscope\toffice\n'
        'pb\tWilliam Bridgeo\tsitting\tRepresentative\npr\tD. Michael Ray\tsitting\tRepresentative\n'
        'pj\tJohn Smith\tsitting\tRepresentative\npk\tJane Smith\tsitting\tRepresentative\n'
        'pt\tRachel Talbot Ross\tsitting\tRepresentative\n')
    _ids(t, [('pb', 'openstates', 'ocd-person/not-in-these-datasets', 'seat')])
    p = _lc(t, '--write')
    got = sorted((r['people_id'], r['politician_id']) for r in _leads(t) if r['kind'].startswith('record label'))
    assert got == [('9000001', 'pb'), ('9000002', 'pr'), ('9000005', 'pt'), ('9000006', 'pr')], (got, p.stdout)
    K = {r['people_id']: r['kind'] for r in _leads(t)}
    assert K['9000006'] == 'record label "Family, I." of one member of the other chamber (a member who moved, or a namesake?)', K
    assert K['9000002'] == 'record label "Family, I." of one member', K
    assert _lines(t) == [], 'a label is never a line'


@check
def state_legiscan_cites_the_legislatures_own_page_for_an_open_states_roll_call(t):
    """A roll call converted from Open States data has no legiscan.com page: its pair names the legislature's own
    roll-call page, taken from the hit. One with no page is unmapped, with that reason. A sponsorship on such a bill
    makes no pair and is listed apart. A LegiScan bill beside it still gets its LegiScan addresses. A special-session
    hit is not taken for a regular-session vote."""
    B = batch(f'{t}/b', [('Ann Able', 'a')], [{'full_name': 'Ann Able', 'topic_key': 'tp', 'evidence_type': 'record',
              'urls': ['https://leg.gov/hb1', 'https://leg.gov/hb2', 'https://leg.gov/hb3', 'https://leg.gov/hb4']}], ncols=4)
    os.makedirs(f'{t}/f')
    v = lambda n, d, tal: {'kind': 'record', 'url': f'https://leg.gov/hb{n}', 'act': 'yea', 'instrument_id': f'XX-HB-{n}-2025', 'chamber': 'H', 'date': d, 'note': f'tally {tal}', 'motion': 'Third reading'}
    json.dump({'findings': [v(1, '2025-03-01', '60-40'), v(2, '2025-03-02', '70-30'), v(3, '2025-03-03', '55-45'), v(4, '2025-03-04', '50-49'),
                            {'kind': 'record', 'url': 'https://leg.gov/hb1', 'act': 'sponsor', 'instrument_id': 'XX-HB-1-2025'},
                            {'kind': 'record', 'url': 'https://leg.gov/hb3', 'act': 'cosponsor', 'instrument_id': 'XX-HB-3-2025'}]}, open(f'{t}/f/a.json', 'w'))
    ds = f'{t}/ds'
    def session(folder, special, bills, openstates):
        d = f'{ds}/XX-{folder}/XX/s{folder}/bill'; os.makedirs(d)
        if openstates: json.dump({'source': 'Open States'}, open(f'{ds}/XX-{folder}/.openstates.json', 'w'))
        for n in bills: json.dump({'bill': {'bill_number': n, 'state_link': f'https://leg.gov/{n.lower()}', 'session': {'year_start': 2025, 'year_end': 2025, 'special': special}}}, open(f'{d}/{n}.json', 'w'))
    session(900001, 0, ['HB1', 'HB2', 'HB4'], True); session(900002, 1, ['HB4'], True); session(77, 0, ['HB3'], False)
    env = {'LEGISCAN_DATASETS': ds}
    run('state_legiscan.py', 'plan', B, f'{t}/f', '--state', 'XX', '--host', 'leg.gov', env=env)
    os_hit = lambda rc, d, link, special=0: {'roll_call_id': rc, 'date': d, 'desc': 'House Third reading', 'bill_url': 'https://open.pluralpolicy.com/xx/bills/2025/HB1/', 'openstates': True, 'special': special, 'state_link': link}
    json.dump([{'url': 'XX-HB-1-2025|H|2025-03-01|60-40', 'hits': [os_hit(90000001, '2025-03-01', 'https://leg.gov/votes?id=7')]},
               {'url': 'XX-HB-2-2025|H|2025-03-02|70-30', 'hits': [os_hit(90000002, '2025-03-02', '')]},
               {'url': 'XX-HB-3-2025|H|2025-03-03|55-45', 'hits': [{'roll_call_id': 31, 'date': '2025-03-03', 'desc': 'House: Third reading', 'bill_url': 'https://legiscan.com/XX/bill/HB3/2025'}]},
               {'url': 'XX-HB-4-2025|H|2025-03-04|50-49', 'hits': [os_hit(90000004, '2025-03-04', 'https://leg.gov/votes?id=9', special=1)]}],
              open(f'{B}/legiscan/rollcall-hits.json', 'w'))
    out = run('state_legiscan.py', 'pairs', B, f'{t}/f', '--state', 'XX', '--host', 'leg.gov', '--topic', 'tp', env=env).stdout
    got = sorted(r['source_url'] for r in read_csv(f'{B}/legiscan/pairs.csv'))
    assert got == ['https://leg.gov/votes?id=7', 'https://legiscan.com/XX/bill/HB3/2025', 'https://legiscan.com/XX/rollcall/HB3/id/31'], got
    un = {u[2]: u[3] for u in json.load(open(f'{B}/legiscan/unmapped.json'))}
    assert sorted(un) == ['XX-HB-2-2025', 'XX-HB-4-2025'] and 'names no page of the legislature' in un['XX-HB-2-2025'] and '0 LegiScan roll calls' in un['XX-HB-4-2025'], un
    assert json.load(open(f'{B}/legiscan/sponsor-own-page.json')) == [['Ann Able', 'https://leg.gov/hb1', 'XX-HB-1-2025', 'sponsor']], open(f'{B}/legiscan/sponsor-own-page.json').read()
    assert 'unmapped 1: yea: the roll call is from Open States data' in out and 'sponsorships left on the official page' in out, out
    needs = json.load(open(f'{B}/legiscan/needs.json'))['Ann Able']
    assert {'url': 'https://leg.gov/votes?id=7', 'official': 'https://leg.gov/hb1', 'act': 'yea', 'instrument': 'XX-HB-1-2025'} in needs, needs


@check
def legiscan_merge_cross_checks_a_vote_cited_on_a_legislature_page(t):
    """A vote line on a legislature's own roll-call page is cross-checked against the finding like a LegiScan one: a
    Yea finding with a Nay line stops the merge (exit 1). "was absent or not voting" agrees with an abstain finding."""
    def go(said, act='yea'):
        B = batch(f'{t}/{said.replace(" ", "-")}-{act}', [('Ann Able', 'a')], [{'full_name': 'Ann Able', 'topic_key': 't', 'evidence_type': 'record', 'urls': ['https://leg.gov/hb1']}])
        os.makedirs(f'{B}/legiscan')
        json.dump({'Ann Able': [{'url': 'https://leg.gov/votes?id=7', 'official': 'https://leg.gov/hb1', 'act': act, 'instrument': 'XX-HB-1-2025'}]}, open(f'{B}/legiscan/needs.json', 'w'))
        write_csv(f'{B}/legiscan/legiscan-evidence.csv', [{'full_name': 'Ann Able', 'topic_key': 't', 'source_url': 'https://leg.gov/votes?id=7',
                  'snippet': f'Xx House roll call 7 (2025GS), HB 1 - Third reading (2025-03-01): Able, A. {said}.', 'snippet_index': '1'}])
        p = run('legiscan_merge.py', B, '--host', 'leg.gov', ok=False)
        return p.returncode, json.load(open(f'{B}/legiscan/crosscheck.json')), urls(read_csv(f'{B}/research.csv')[0])
    code, cross, cited = go('voted Yea')
    assert code == 0 and [c['agree'] for c in cross] == [True] and cited == ['https://leg.gov/votes?id=7'], (code, cross, cited)
    code, cross, _ = go('voted Nay')
    assert code == 1 and [c['agree'] for c in cross] == [False], (code, cross)
    code, cross, _ = go('was absent or not voting', act='abstain')
    assert code == 0 and [c['agree'] for c in cross] == [True], (code, cross)
    code, cross, _ = go('was absent or not voting')
    assert code == 1 and [c['agree'] for c in cross] == [False], (code, cross)
    # South Dakota words a member who did not vote as the record lists them: each agrees with an abstain finding only
    for said in ('was excused', 'was absent', 'did not vote', 'voted present', 'was suspended'):
        code, cross, _ = go(said, act='abstain')
        assert code == 0 and [c['agree'] for c in cross] == [True], (said, code, cross)
        code, cross, _ = go(said)
        assert code == 1 and [c['agree'] for c in cross] == [False], (said, code, cross)
    # Oregon 2026-11-20: the record says Aye and Nay, and a member away on the chamber's business "was excused for legislative
    # business". Before this the merge read each as "?" and disagreed on 696 of the dry batch's 855 votes.
    code, cross, _ = go('voted Aye')
    assert code == 0 and [c['agree'] for c in cross] == [True], ('Aye', code, cross)
    code, cross, _ = go('voted Aye', act='nay')
    assert code == 1 and [c['agree'] for c in cross] == [False], ('Aye/nay', code, cross)
    code, cross, _ = go('voted Nay', act='nay')
    assert code == 0 and [c['agree'] for c in cross] == [True], ('Nay', code, cross)
    code, cross, _ = go('was excused for legislative business', act='abstain')
    assert code == 0 and [c['agree'] for c in cross] == [True], ('business', code, cross)
    code, cross, _ = go('was excused for legislative business')
    assert code == 1 and [c['agree'] for c in cross] == [False], ('business/yea', code, cross)
    # Hawaii 2026-11-21: the record names a member who "voted aye with reservations", which is an Aye (runner, 2026-11-21) and
    # which the line keeps. Before this the merge read it as "?" and disagreed on 79 of the dry batch's 3,278 votes.
    code, cross, _ = go('voted Aye with reservations')
    assert code == 0 and [c['agree'] for c in cross] == [True], ('reservations', code, cross)
    code, cross, _ = go('voted Aye with reservations', act='nay')
    assert code == 1 and [c['agree'] for c in cross] == [False], ('reservations/nay', code, cross)
    # California 2026-11-20: PUBINFO prints AYE, NOE and ABS; the reader words ABS "had no vote recorded" (the record does not
    # say why), which is no Yea and no Nay
    code, cross, _ = go('had no vote recorded', act='abstain')
    assert code == 0 and [c['agree'] for c in cross] == [True], ('no vote recorded', code, cross)
    code, cross, _ = go('had no vote recorded', act='nay')
    assert code == 1 and [c['agree'] for c in cross] == [False], ('no vote recorded/nay', code, cross)
    code, cross, _ = go('voted No', act='nay')
    assert code == 0 and [c['agree'] for c in cross] == [True], ('No', code, cross)


def openstates_extract(t, st='ut'):
    """A two-session Open States extract for one state, as extract.py writes it: one House member, one senator."""
    X = f'{t}/work/extracts/2026-11/{st}'; os.makedirs(X)
    def tsv(name, cols, rows):
        open(f'{X}/{name}.tsv', 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r.get(c, '\\N') for c in cols) + '\n' for r in rows))
    json.dump({'dump': '2026-11-public.pgdump', 'month': '2026-11', 'state': st, 'extracted_at': 'x'}, open(f'{X}/extract.json', 'w'))
    tsv('legislativesession', ['id', 'identifier', 'name', 'classification', 'start_date', 'end_date'],
        [{'id': 's20', 'identifier': '2020', 'name': '2020 General Session', 'classification': 'primary', 'start_date': '2020-01-27', 'end_date': '2020-03-12'},
         {'id': 's21', 'identifier': '2021', 'name': '2021 General Session', 'classification': 'primary', 'start_date': '2021-01-19', 'end_date': '2021-03-05'}])
    tsv('organization', ['id', 'name', 'classification', 'parent_id'], [{'id': 'leg', 'name': 'Legislature', 'classification': 'legislature'},
        {'id': 'up', 'name': 'Senate', 'classification': 'upper', 'parent_id': 'leg'}, {'id': 'lo', 'name': 'House', 'classification': 'lower', 'parent_id': 'leg'}])
    tsv('post', ['id', 'label'], [])
    tsv('person', ['id', 'name', 'given_name', 'family_name', 'image', 'primary_party', 'email'],
        [{'id': 'p-rep', 'name': 'Rae Able', 'given_name': 'Rae', 'family_name': 'Able', 'primary_party': 'Republican'},
         {'id': 'p-sen', 'name': 'Sam Baker', 'given_name': 'Sam', 'family_name': 'Baker', 'primary_party': 'Democratic'}])
    tsv('membership', ['person_id', 'organization_id', 'post_id', 'start_date', 'end_date'], [])
    tsv('bill', ['id', 'legislative_session_id', 'identifier', 'title', 'classification', 'subject', 'from_organization_id'],
        [{'id': 'b20', 'legislative_session_id': 's20', 'identifier': 'S.B. 5', 'title': 'A bill', 'classification': '{bill}', 'subject': '{}', 'from_organization_id': 'up'},
         {'id': 'b21', 'legislative_session_id': 's21', 'identifier': 'SB 6', 'title': 'A bill', 'classification': '{bill}', 'subject': '{}', 'from_organization_id': 'up'}])
    tsv('billsource', ['bill_id', 'url'], [{'bill_id': 'b20', 'url': 'http://le.utah.gov/~2020/bills/static/SB0005.html'}])
    tsv('billsponsorship', ['bill_id', 'name', 'entity_type', 'primary', 'person_id'], [])
    ev = lambda i, b, s, org: {'id': i, 'bill_id': b, 'legislative_session_id': s, 'organization_id': org, 'motion_text': 'passed 3rd reading', 'start_date': s.replace('s', '20') + '-02-01', 'result': 'pass', 'order': '0'}
    # Both sessions: a House floor vote and a Senate floor vote on a SENATE bill, each filed under the bill's chamber
    # ("up"), as Utah's rows are; and a committee vote, told apart only by its link.
    tsv('voteevent', ['id', 'bill_id', 'legislative_session_id', 'organization_id', 'motion_text', 'start_date', 'result', 'order'],
        [ev('h20', 'b20', 's20', 'up'), ev('s20v', 'b20', 's20', 'up'), ev('c20', 'b20', 's20', 'up'), ev('h21', 'b21', 's21', 'up'), ev('s21v', 'b21', 's21', 'up')])
    link = lambda sess, vid, house: f'http://le.utah.gov/DynaBill/svotes.jsp?sessionid={sess}GS&voteid={vid}&house={house}'
    tsv('votesource', ['vote_event_id', 'url'], [{'vote_event_id': 'h20', 'url': link(2020, 1, 'H')}, {'vote_event_id': 's20v', 'url': link(2020, 2, 'S')},
        {'vote_event_id': 'c20', 'url': 'http://le.utah.gov/mtgvotes.jsp?voteid=9'}, {'vote_event_id': 'h21', 'url': link(2021, 1, 'H')}, {'vote_event_id': 's21v', 'url': link(2021, 2, 'S')}])
    tsv('votecount', ['vote_event_id', 'option', 'value'], [{'vote_event_id': e, 'option': 'yes', 'value': '1'} for e in ('h20', 's20v', 'c20', 'h21', 's21v')])
    pv = lambda e, name, pid=None: {'vote_event_id': e, 'voter_name': name, 'option': 'yes', **({'voter_id': pid} if pid else {})}
    # 2021 links its voters; 2020 links none (Utah 2017-2020), under the same printed labels.
    tsv('personvote', ['vote_event_id', 'voter_id', 'voter_name', 'option'],
        [pv('h21', 'Able, R.', 'p-rep'), pv('s21v', 'Baker, S.', 'p-sen'), pv('h20', 'Able, R.'), pv('s20v', 'Baker, S.'), pv('c20', 'Able, R.'), pv('h20', 'Stranger, Q.')])
    return X


@check
def openstates_convert_takes_the_voting_chamber_and_committee_from_the_roll_call_link(t):
    """Open States files a Utah vote under the bill's chamber. The converted roll call must carry the chamber its
    own link names, a committee vote must say Committee, a label linked in another session must reach the same
    person, an old "S.B. 5" must be SB5, links must be https, and no party may be written. Without a registry the
    converter refuses, because a new one renumbers everything."""
    X = openstates_extract(t)
    p = run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', ok=False)
    assert p.returncode != 0 and 'id_registry.json' in (p.stderr + p.stdout), 'no registry: refuse'
    run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', env={'OPENSTATES_NEW_REGISTRY': '1'})
    reg = json.load(open(f'{t}/work/id_registry.json'))
    rcs = {}
    for f in glob.glob(f'{t}/out/UT-*/UT/*/vote/*.json'):
        r = json.load(open(f))['roll_call']; rcs[r['_openstates']['vote_event_id']] = r
    assert len(rcs) == 5, sorted(rcs)
    assert [rcs[e]['chamber'] for e in ('h20', 's20v', 'h21', 's21v')] == ['H', 'S', 'H', 'S'], {e: r['chamber'] for e, r in rcs.items()}
    assert rcs['h20']['desc'].startswith('House ') and 'Committee' not in rcs['h20']['desc'], rcs['h20']['desc']
    assert 'Committee' in rcs['c20']['desc'] and rcs['c20']['_openstates']['committee'] is True, rcs['c20']['desc']
    assert all(r['state_link'].startswith('https://le.utah.gov/') for r in rcs.values()), [r['state_link'] for r in rcs.values()]
    rep = reg['people']['person:p-rep']; sen = reg['people']['person:p-sen']
    assert [v['people_id'] for v in rcs['h21']['votes']] == [rep] and [v['people_id'] for v in rcs['s21v']['votes']] == [sen]
    assert rep in [v['people_id'] for v in rcs['h20']['votes']], 'the 2020 House label is the 2021 House member'
    assert [v['people_id'] for v in rcs['s20v']['votes']] == [sen], 'the 2020 Senate label is the 2021 senator'
    assert len({v['people_id'] for v in rcs['h20']['votes']}) == 2, 'a label never linked anywhere stays its own name-only person'
    assert sorted(os.path.basename(f) for f in glob.glob(f'{t}/out/UT-*/UT/*/bill/*.json')) == ['SB5.json', 'SB6.json']
    b = json.load(open(glob.glob(f'{t}/out/UT-*/UT/*/bill/SB5.json')[0]))['bill']
    assert b['bill_number'] == 'SB5' and b['state_link'] == 'https://le.utah.gov/~2020/bills/static/SB0005.html', (b['bill_number'], b['state_link'])
    people = [json.load(open(f))['person'] for f in glob.glob(f'{t}/out/UT-*/UT/*/people/*.json')]
    assert people and all(q['party'] == '' and q['party_id'] == '0' for q in people), [(q['name'], q['party']) for q in people]
    assert {q['role'] for q in people if q['people_id'] == rep} == {'Rep'} and {q['role'] for q in people if q['people_id'] == sen} == {'Sen'}
    assert all(os.path.exists(os.path.join(d, '.openstates.json')) for d in glob.glob(f'{t}/out/UT-*'))
    before = json.dumps(reg, sort_keys=True)
    run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none')
    assert json.dumps(json.load(open(f'{t}/work/id_registry.json')), sort_keys=True) == before, 'a second run hands out the same numbers'


@check
def openstates_convert_merges_roll_calls_read_from_the_legislature(t):
    """A dump can hold a session's bills and none of its roll calls (Utah 2025). A roll call read from the
    legislature's own site joins the session like any other: its chamber, its page as the citation, its voters
    linked by the same label rules, and a mark saying where it came from. A page the dump already holds is not added
    twice, and a supplement whose members are not its tally, or whose bill the extract does not hold, stops the run."""
    X = openstates_extract(t)
    S = f'{t}/work/supplements/UT'; os.makedirs(S)
    url = lambda vid, house: f'https://le.utah.gov/DynaBill/svotes.jsp?sessionid=2021GS&voteid={vid}&house={house}'
    rc = lambda vid, house, yea, nay, ab: {'url': url(vid, house), 'date': '2021-02-09', 'motion': 'House/ passed 3rd reading', 'question': '3rd Reading',
                                           'chamber': house, 'yea': len(yea), 'nay': len(nay), 'absent': len(ab), 'passed': 1,
                                           'groups': {'Yea': yea, 'Nay': nay, 'Absent or not voting': ab}}
    def supp(bills): json.dump({'state': 'UT', 'session': '2021', 'source': 'le.utah.gov', 'bills': bills}, open(f'{S}/2021.json', 'w'))
    conv = lambda ok=True: run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', ok=ok, env={'OPENSTATES_NEW_REGISTRY': '1'})
    # voteid 1 on the House side is already in the dump (h21); voteid 7 is not
    supp({'SB 6': [rc(1, 'H', ['Able, R.'], [], []), rc(7, 'H', [], ['Able, R.'], ['Stranger, Q.'])]})
    p = conv()
    assert 'added 1' in p.stdout and 'already_in_dump 1' in p.stdout, p.stdout[-300:]
    rcs = [json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/out/UT-*/UT/2021*/vote/*.json')]
    assert len(rcs) == 3, [r['state_link'] for r in rcs]
    new = [r for r in rcs if r['_openstates'].get('from_legislature')]
    assert len(new) == 1 and new[0]['state_link'] == url(7, 'H') and new[0]['chamber'] == 'H', new
    assert (new[0]['yea'], new[0]['nay'], new[0]['nv'], new[0]['absent'], new[0]['passed']) == (0, 1, 1, 0, 1), new[0]
    assert new[0]['desc'] == 'House House/ passed 3rd reading' and new[0]['date'] == '2021-02-09', new[0]['desc']
    reg = json.load(open(f'{t}/work/id_registry.json'))
    rep = reg['people']['person:p-rep']
    votes = {v['people_id']: v['vote_text'] for v in new[0]['votes']}
    assert votes.get(rep) == 'Nay' and len(votes) == 2 and sorted(votes.values()) == ['NV', 'Nay'], votes
    b = json.load(open(glob.glob(f'{t}/out/UT-*/UT/2021*/bill/SB6.json')[0]))['bill']
    assert url(7, 'H') in [v['state_link'] for v in b['votes']], 'the bill file lists the added roll call'
    mk = {json.load(open(f))['openstates_session']: json.load(open(f)) for f in glob.glob(f'{t}/out/UT-*/.openstates.json')}
    assert mk['2021']['rollcalls_from_legislature']['count'] == 1 and mk['2021']['rollcalls_from_legislature']['bills'] == ['SB 6'], mk['2021']
    assert mk['2020']['rollcalls_from_legislature'] is None and mk['2021']['counts']['rollcalls_from_legislature'] == 1
    before = json.dumps(reg, sort_keys=True)
    conv()
    assert json.dumps(json.load(open(f'{t}/work/id_registry.json')), sort_keys=True) == before, 'a second run hands out the same numbers'
    # the members listed must be the tally
    bad = rc(7, 'H', [], ['Able, R.'], ['Stranger, Q.']); bad['nay'] = 2
    supp({'SB 6': [bad]})
    p = conv(ok=False)
    assert p.returncode != 0 and 'are not the tally' in (p.stderr + p.stdout), (p.returncode, p.stderr[-200:])
    supp({'SB 99': [rc(7, 'H', ['Able, R.'], [], [])]})
    p = conv(ok=False)
    assert p.returncode != 0 and 'is not in session 2021' in (p.stderr + p.stdout), (p.returncode, p.stderr[-200:])
    # a state with no rule for reading the chamber from the address: the supplement's own chamber is the one that voted
    Z = openstates_extract(f'{t}/z', st='zz'); os.makedirs(f'{t}/z/work/supplements/ZZ')
    json.dump({'state': 'ZZ', 'session': '2021', 'source': 'x', 'bills': {'SB 6': [rc(7, 'H', ['Able, R.'], [], [])]}}, open(f'{t}/z/work/supplements/ZZ/2021.json', 'w'))
    run('openstates/convert.py', Z, '--out', f'{t}/z/out', '--legiscan-root', f'{t}/none', env={'OPENSTATES_NEW_REGISTRY': '1'})
    z = [r for r in (json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/z/out/ZZ-*/ZZ/2021*/vote/*.json')) if r['_openstates'].get('from_legislature')]
    assert len(z) == 1 and z[0]['chamber'] == 'H' and z[0]['desc'].startswith('House '), [(r['chamber'], r['desc']) for r in z]


@check
def openstates_convert_cites_ohios_votes_page_and_keeps_each_vote_once(t):
    """Ohio 2026-11-16: the dump's vote addresses (search-prod.lis.state.oh.us/solarapi/v1/...) are dead, and most
    votes are in the dump two to four times. Each converted vote must cite the bill's Votes page with the vote named
    after a # (day, chamber, tally), a /cmtevotes row must be a committee vote, a vote stored three times must be one
    roll call (the copy updated last), the marker must count what was dropped, and an address of another form keeps
    its own address."""
    X = f'{t}/work/extracts/2026-11/oh'; os.makedirs(X)
    def tsv(name, cols, rows):
        open(f'{X}/{name}.tsv', 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r.get(c, '\\N') for c in cols) + '\n' for r in rows))
    json.dump({'dump': '2026-11-public.pgdump', 'month': '2026-11', 'state': 'oh', 'extracted_at': 'x'}, open(f'{X}/extract.json', 'w'))
    tsv('legislativesession', ['id', 'identifier', 'name', 'classification', 'start_date', 'end_date'],
        [{'id': 's135', 'identifier': '135', 'name': '135th Legislature (2023-2024)', 'classification': '', 'start_date': '2023-01-02', 'end_date': '2024-12-31'}])
    tsv('organization', ['id', 'name', 'classification', 'parent_id'], [{'id': 'leg', 'name': 'Ohio General Assembly', 'classification': 'legislature'},
        {'id': 'up', 'name': 'Senate', 'classification': 'upper', 'parent_id': 'leg'}, {'id': 'lo', 'name': 'House', 'classification': 'lower', 'parent_id': 'leg'}])
    tsv('post', ['id', 'label'], [])
    tsv('person', ['id', 'name', 'given_name', 'family_name', 'image', 'primary_party', 'email'],
        [{'id': 'p1', 'name': 'Cindy Abrams', 'given_name': 'Cindy', 'family_name': 'Abrams'}, {'id': 'p2', 'name': 'Tim Barhorst', 'given_name': 'Tim', 'family_name': 'Barhorst'}])
    tsv('membership', ['person_id', 'organization_id', 'post_id', 'start_date', 'end_date'], [])
    tsv('bill', ['id', 'legislative_session_id', 'identifier', 'title', 'classification', 'subject', 'from_organization_id'],
        [{'id': 'b1', 'legislative_session_id': 's135', 'identifier': 'HB 327', 'title': 'A bill', 'classification': '{bill}', 'subject': '{}', 'from_organization_id': 'lo'}])
    tsv('billsource', ['bill_id', 'url'], [])
    tsv('billsponsorship', ['bill_id', 'name', 'entity_type', 'primary', 'person_id'], [])
    # a text link of the dead form, and one of a form the rule does not know (kept as it is)
    tsv('billversion', ['id', 'bill_id', 'note', 'date'], [{'id': 'v1', 'bill_id': 'b1', 'note': 'As Reported by House Committee', 'date': '2024-05-22'},
                                                          {'id': 'v2', 'bill_id': 'b1', 'note': 'As Introduced', 'date': '2023-11-13'}])
    tsv('billversionlink', ['version_id', 'url', 'media_type'], [
        {'version_id': 'v1', 'url': 'https://search-prod.lis.state.oh.us/solarapi/v1/general_assembly_135/bills/hb327/RH/01?format=pdf', 'media_type': 'application/pdf'},
        {'version_id': 'v2', 'url': 'https://search-prod.lis.state.oh.us/solarapi/v1/general_assembly_135/bills/hb327/IN/00/hb327_00_IN.html', 'media_type': 'text/html'}])
    ev = lambda i, motion, cls, upd, d='2024-06-12': {'id': i, 'bill_id': 'b1', 'legislative_session_id': 's135', 'organization_id': 'lo', 'motion_text': motion,
                                                     'motion_classification': cls, 'start_date': d, 'result': 'pass', 'order': '0', 'updated_at': upd}
    tsv('voteevent', ['id', 'bill_id', 'legislative_session_id', 'organization_id', 'motion_text', 'motion_classification', 'start_date', 'result', 'order', 'updated_at'],
        [ev('f1', 'Pass', '{passage}', '2024-06-13'), ev('f2', 'Pass', '{passage}', '2024-11-21'), ev('f3', 'Pass', '{passage}', '2024-07-03'),
         ev('c1', 'Reported - Substitute', '{committee-passage}', '2024-05-23', '2024-05-22'), ev('x1', 'Pass', '{passage}', '2024-06-01', '2024-06-01')])
    old = 'http://search-prod.lis.state.oh.us/solarapi/v1/general_assembly_135/bills/hb327'
    tsv('votesource', ['vote_event_id', 'url'], [{'vote_event_id': 'f1', 'url': old + '/votes'}, {'vote_event_id': 'f2', 'url': old.replace('http:', 'https:') + '/votes'},
        {'vote_event_id': 'f3', 'url': old + '/votes'}, {'vote_event_id': 'c1', 'url': old + '/cmtevotes'},
        {'vote_event_id': 'x1', 'url': 'https://search-prod.lis.state.oh.us/solarapi/v1/general_assembly_135_special_1/bills/hb327/votes'}])
    tsv('votecount', ['vote_event_id', 'option', 'value'], [{'vote_event_id': e, 'option': 'yes', 'value': '1'} for e in ('f1', 'f2', 'f3', 'c1', 'x1')])
    pv = lambda e, name, pid, opt='yes': {'vote_event_id': e, 'voter_name': name, 'option': opt, 'voter_id': pid}
    tsv('personvote', ['vote_event_id', 'voter_id', 'voter_name', 'option'],
        [pv(e, 'Cindy Abrams', 'p1') for e in ('f1', 'f2', 'f3', 'c1', 'x1')] + [pv(e, 'Tim Barhorst', 'p2', 'no') for e in ('f1', 'f2', 'f3')])
    run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', env={'OPENSTATES_NEW_REGISTRY': '1'})
    rcs = {r['_openstates']['vote_event_id']: r for r in (json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/out/OH-*/OH/*/vote/*.json'))}
    assert sorted(rcs) == ['c1', 'f2', 'x1'], sorted(rcs)
    page = 'https://www.legislature.ohio.gov/legislation/135/hb327/votes#'
    assert rcs['f2']['state_link'] == rcs['f2']['url'] == page + '2024-06-12-House-1-1', rcs['f2']['state_link']
    assert rcs['f2']['_openstates']['committee'] is False and rcs['f2']['chamber'] == 'H'
    assert rcs['c1']['_openstates']['committee'] is True and 'Committee' in rcs['c1']['desc'] and rcs['c1']['state_link'] == page + '2024-05-22-House-1-0', rcs['c1']
    assert rcs['x1']['state_link'].endswith('/general_assembly_135_special_1/bills/hb327/votes'), 'an address of another form is kept'
    mk = json.load(open(glob.glob(f'{t}/out/OH-*/.openstates.json')[0]))
    assert mk['counts'].get('duplicate_rollcalls_dropped') == 2 and 'duplicate_rollcalls_dropped_members_differed' not in mk['counts'], mk['counts']
    b = json.load(open(glob.glob(f'{t}/out/OH-*/OH/*/bill/HB327.json')[0]))['bill']
    assert len(b['votes']) == 3, [v['state_link'] for v in b['votes']]
    links = sorted(x['state_link'] for x in b['texts'])
    assert links == ['https://search-prod.lis.state.oh.us/api/v2/general_assembly_135/legislation/hb327/01_RH/pdf/',
                     'https://search-prod.lis.state.oh.us/solarapi/v1/general_assembly_135/bills/hb327/IN/00/hb327_00_IN.html'], links
    # From the 136th the dump's address is the bill's action list, the same for every vote: a committee vote is
    # then told only by its motion ("Reported", classed committee-passage). A conference report the dump also
    # classes committee-passage is the chamber's floor vote.
    acts = 'https://search-prod.lis.state.oh.us/api/v2/general_assembly_135/legislation/hb327/actions'
    ev136 = [ev('r1', 'Reported', '{committee-passage}', '2024-05-23', '2024-05-21'), ev('r2', 'Conference report agreed to', '{committee-passage}', '2024-06-20', '2024-06-20')]
    for name, rows_ in (('voteevent', ev136), ('votesource', [{'vote_event_id': 'r1', 'url': acts}, {'vote_event_id': 'r2', 'url': acts}]),
                        ('votecount', [{'vote_event_id': e, 'option': 'yes', 'value': '1'} for e in ('r1', 'r2')]),
                        ('personvote', [pv(e, 'Cindy Abrams', 'p1') for e in ('r1', 'r2')])):
        head = open(f'{X}/{name}.tsv').read().split('\n', 1)[0].split('\t')
        open(f'{X}/{name}.tsv', 'a').write(''.join('\t'.join(r.get(c, '\\N') for c in head) + '\n' for r in rows_))
    run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none')
    rcs = {r['_openstates']['vote_event_id']: r for r in (json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/out/OH-*/OH/*/vote/*.json'))}
    assert rcs['r1']['_openstates']['committee'] is True and rcs['r1']['state_link'] == page + '2024-05-21-House-1-0', rcs['r1']
    assert rcs['r2']['_openstates']['committee'] is False and rcs['r2']['state_link'] == page + '2024-06-20-House-1-0', rcs['r2']
    # Once the legislature's own record of a bill is read (supplements/OH/<GA>.json, 'checked'), it is the bill's floor
    # votes: the dump's 136th dates are clock times, a late vote lands on the next day (136 SB 273: 2026-06-10T01:10Z for
    # the House vote of 2026-06-09), and one dump tally is not the record's (135 SB 58, 62-29 against 63-27). A dump
    # floor vote of that bill not on the record is dropped and counted; one on it is kept once; committee votes stay.
    os.makedirs(f'{t}/work/supplements/OH')
    rec = lambda d, y, n: {'url': page + f'{d}-House-{y}-{n}', 'date': d, 'motion': 'Passed', 'question': 'Passed', 'chamber': 'H',
                           'yea': y, 'nay': n, 'absent': 0, 'passed': 1,
                           'groups': {'Yea': ['Cindy Abrams', 'Tim Barhorst'][:y], 'Nay': ['Tim Barhorst'][:n], 'Absent or not voting': []}}
    json.dump({'state': 'OH', 'session': '135', 'source': 'x', 'bills': {'HB327': [rec('2024-06-11', 1, 1), rec('2024-06-20', 1, 0)]},
               'checked': {'HB327': {'floor': 2, 'read': 2}}, 'refused': {}}, open(f'{t}/work/supplements/OH/135.json', 'w'))
    run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none')
    rcs = [json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/out/OH-*/OH/*/vote/*.json')]
    floor = sorted(r['state_link'] for r in rcs if not r['_openstates']['committee'])
    assert floor == [page + '2024-06-11-House-1-1', page + '2024-06-20-House-1-0'], floor
    assert sorted(r['_openstates']['vote_event_id'] for r in rcs if r['_openstates']['committee']) == ['c1', 'r1']
    mk = json.load(open(glob.glob(f'{t}/out/OH-*/.openstates.json')[0]))
    assert mk['counts'].get('dump_floor_rollcalls_not_on_the_record_dropped') == 2, mk['counts']


@check
def openstates_convert_places_a_south_dakota_vote_only_from_the_record(t):
    """South Dakota 2026-11-17: the dump cannot tell a committee's vote from the chamber's (a House committee's "Do
    Pass" is filed under the House, as the floor vote is), so a vote is placed only when it was read from the
    legislature's record. The record's copy replaces the dump's; the dump's copy still teaches who a label is. Every
    address becomes the vote's own page, /Session/Vote/<id>. A consent calendar is one vote on several bills: each
    bill keeps its own copy. Every other dump row is kept, marked committee, with the reason it was not placed."""
    X = f'{t}/work/extracts/2026-11/sd'; os.makedirs(X)
    def tsv(name, cols, rows):
        open(f'{X}/{name}.tsv', 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r.get(c, '\\N') for c in cols) + '\n' for r in rows))
    json.dump({'dump': '2026-11-public.pgdump', 'month': '2026-11', 'state': 'sd', 'extracted_at': 'x'}, open(f'{X}/extract.json', 'w'))
    tsv('legislativesession', ['id', 'identifier', 'name', 'classification', 'start_date', 'end_date'],
        [{'id': 's18', 'identifier': '2018', 'name': '2018 Regular Session', 'classification': '', 'start_date': '2018-01-09', 'end_date': '2018-03-26'}])
    tsv('organization', ['id', 'name', 'classification', 'parent_id'], [{'id': 'leg', 'name': 'South Dakota Legislature', 'classification': 'legislature'},
        {'id': 'up', 'name': 'Senate', 'classification': 'upper', 'parent_id': 'leg'}, {'id': 'lo', 'name': 'House', 'classification': 'lower', 'parent_id': 'leg'}])
    tsv('post', ['id', 'label'], [])
    tsv('person', ['id', 'name', 'given_name', 'family_name', 'image', 'primary_party', 'email'],
        [{'id': 'p1', 'name': 'Ann Able', 'given_name': 'Ann', 'family_name': 'Able'}])
    tsv('membership', ['person_id', 'organization_id', 'post_id', 'start_date', 'end_date'], [])
    bill = lambda i, ident: {'id': i, 'legislative_session_id': 's18', 'identifier': ident, 'title': 'A bill', 'classification': '{bill}', 'subject': '{}', 'from_organization_id': 'lo'}
    tsv('bill', ['id', 'legislative_session_id', 'identifier', 'title', 'classification', 'subject', 'from_organization_id'],
        [bill('b1', 'HB 1209'), bill('b2', 'SB 55'), bill('b3', 'HB 1001')])
    for name, cols in (('billsource', ['bill_id', 'url']), ('billsponsorship', ['bill_id', 'name', 'entity_type', 'primary', 'person_id']),
                       ('billversion', ['id', 'bill_id', 'note', 'date']), ('billversionlink', ['version_id', 'url', 'media_type'])):
        tsv(name, cols, [])
    ev = lambda i, b, upd, org='lo', motion='Do Pass': {'id': i, 'bill_id': b, 'legislative_session_id': 's18', 'organization_id': org, 'motion_text': motion,
                                                        'motion_classification': '{passage}', 'start_date': '2018-02-05', 'result': 'pass', 'order': '0', 'updated_at': upd}
    # f1 and f1old: the consent vote 25955 twice under HB 1209 (the copy updated last is kept); f3: its copy under HB 1001,
    # whose record was not read (SB 55 has no copy of its own, and must still get the record's); c1: a House committee's
    # vote, filed under the House like a floor vote; u1: a vote of HB 1001
    tsv('voteevent', ['id', 'bill_id', 'legislative_session_id', 'organization_id', 'motion_text', 'motion_classification', 'start_date', 'result', 'order', 'updated_at'],
        [ev('f1', 'b1', '2018-03-01'), ev('f1old', 'b1', '2018-02-06'), ev('f3', 'b3', '2018-03-01', 'leg'), ev('c1', 'b1', '2018-03-01'), ev('u1', 'b3', '2018-03-01', 'leg')])
    old = 'http://sdlegislature.gov/Legislative_Session/Bills/RollCall.aspx?Vote={}&Session=2018'
    tsv('votesource', ['vote_event_id', 'url'], [{'vote_event_id': e, 'url': old.format(n)} for e, n in (('f1', 25955), ('f1old', 25955), ('f3', 25955), ('u1', 99))]
        + [{'vote_event_id': 'c1', 'url': 'https://sdlegislature.gov/api/Votes/83164'}])
    tsv('votecount', ['vote_event_id', 'option', 'value'], [{'vote_event_id': e, 'option': 'yes', 'value': '1'} for e in ('f1', 'f1old', 'f3', 'c1', 'u1')])
    # Open States links the voter on the dump's copy; the record names her only by her label
    tsv('personvote', ['vote_event_id', 'voter_id', 'voter_name', 'option'],
        [{'vote_event_id': e, 'voter_name': 'Able', 'option': 'yes', 'voter_id': 'p1'} for e in ('f1', 'f1old', 'f3', 'c1', 'u1')])
    os.makedirs(f'{t}/work/supplements/SD')
    page = 'https://sdlegislature.gov/Session/Vote/'
    rec = {'url': page + '25955', 'date': '2018-02-05', 'motion': 'Do Pass', 'question': 'Do Pass', 'chamber': 'H', 'yea': 1, 'nay': 0, 'absent': 1, 'passed': 1,
           'groups': {'Yea': ['Able'], 'Nay': [], 'Absent or not voting': ['Baker']}}
    json.dump({'state': 'SD', 'session': '2018', 'source': 'sdlegislature.gov', 'bills': {'HB1209': [rec], 'SB55': [rec]},
               'checked': {'HB1209': {'floor': 1, 'read': 1}, 'SB55': {'floor': 1, 'read': 1}}, 'refused': {}}, open(f'{t}/work/supplements/SD/2018.json', 'w'))
    run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', env={'OPENSTATES_NEW_REGISTRY': '1'})
    bills_ = {json.load(open(f))['bill']['bill_id']: json.load(open(f))['bill']['bill_number'] for f in glob.glob(f'{t}/out/SD-*/SD/*/bill/*.json')}
    rcs = [json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/out/SD-*/SD/*/vote/*.json')]
    placed = sorted((bills_[r['bill_id']], r['state_link'], r['chamber']) for r in rcs if not r['_openstates']['committee'])
    assert placed == [('HB1209', page + '25955', 'H'), ('SB55', page + '25955', 'H')], placed
    assert all(r['_openstates'].get('from_legislature') for r in rcs if not r['_openstates']['committee'])
    held = {r['_openstates']['vote_event_id']: r for r in rcs if r['_openstates']['committee']}
    assert sorted(held) == ['c1', 'f3', 'u1'], sorted(held)
    assert held['c1']['state_link'] == page + '83164' and 'not a floor vote' in held['c1']['_openstates']['sd_not_placed'], held['c1']
    assert held['u1']['state_link'] == page + '99' and held['u1']['_openstates']['sd_not_placed'] == "the bill's record was not read", held['u1']
    # the record's "Able" is the person the dump's copy linked, though that copy is not placed
    able = [v['people_id'] for r in rcs if not r['_openstates']['committee'] for v in r['votes'] if v['vote_id'] == 1]
    people = {json.load(open(f))['person']['people_id']: json.load(open(f))['person']['name'] for f in glob.glob(f'{t}/out/SD-*/SD/*/people/*.json')}
    assert [people.get(p) for p in able] == ['Ann Able', 'Ann Able'], (able, people)
    mk = json.load(open(glob.glob(f'{t}/out/SD-*/.openstates.json')[0]))
    assert mk['counts'].get('duplicate_rollcalls_dropped') == 1 and mk['counts'].get('dump_floor_rollcalls_replaced_by_the_record') == 1, mk['counts']


@check
def openstates_convert_places_a_mississippi_vote_only_from_the_record_and_links_its_full_names(t):
    """Mississippi 2026-11-17: the dump misreads the PDF's member list ("Absent or those Barnett"), so a vote is placed
    only when it was read from the record, and every address becomes the vote's own PDF with the bill named
    (/<session>/pdf/votes/<house|senate>/<NNNNNNN>.pdf#HB1793). The record prints full legal names from the member
    list, where Open States often keeps a nickname: a given name that starts the stored one links ("Chris" for
    "Christopher"); otherwise the family name links only when one member of it is seated in that chamber AND the record
    prints only one member of it there that session (Districts 15 and 30 were both Huddleston in 2018, the second
    unknown to Open States). Its counts carry no "sd_" prefix."""
    X = f'{t}/work/extracts/2026-11/ms'; os.makedirs(X)
    def tsv(name, cols, rows):
        open(f'{X}/{name}.tsv', 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r.get(c, '\\N') for c in cols) + '\n' for r in rows))
    json.dump({'dump': '2026-11-public.pgdump', 'month': '2026-11', 'state': 'ms', 'extracted_at': 'x'}, open(f'{X}/extract.json', 'w'))
    tsv('legislativesession', ['id', 'identifier', 'name', 'classification', 'start_date', 'end_date'],
        [{'id': 's26', 'identifier': '2026', 'name': '2026 Regular Session', 'classification': 'primary', 'start_date': '2026-01-06', 'end_date': '2026-04-05'}])
    tsv('organization', ['id', 'name', 'classification', 'parent_id'], [{'id': 'leg', 'name': 'Legislature', 'classification': 'legislature'},
        {'id': 'up', 'name': 'Senate', 'classification': 'upper', 'parent_id': 'leg'}, {'id': 'lo', 'name': 'House', 'classification': 'lower', 'parent_id': 'leg'}])
    tsv('post', ['id', 'label'], [])
    tsv('person', ['id', 'name', 'given_name', 'family_name', 'image', 'primary_party', 'email'],
        [{'id': 'p-car', 'name': 'Bubba Carpenter', 'given_name': 'Bubba', 'family_name': 'Carpenter'},
         {'id': 'p-abl', 'name': 'Christopher Able', 'given_name': 'Christopher', 'family_name': 'Able'},
         {'id': 'p-hud', 'name': 'Mac Huddleston', 'given_name': 'Mac', 'family_name': 'Huddleston'}])
    tsv('membership', ['person_id', 'organization_id', 'post_id', 'start_date', 'end_date'],
        [{'person_id': p, 'organization_id': 'lo', 'start_date': '2024-01-02', 'end_date': '2028-01-01'} for p in ('p-car', 'p-abl', 'p-hud')])
    bill = lambda i, ident: {'id': i, 'legislative_session_id': 's26', 'identifier': ident, 'title': 'A bill', 'classification': '{bill}', 'subject': '{}', 'from_organization_id': 'lo'}
    tsv('bill', ['id', 'legislative_session_id', 'identifier', 'title', 'classification', 'subject', 'from_organization_id'], [bill('b1', 'HB 1793')])
    for name, cols in (('billsource', ['bill_id', 'url']), ('billsponsorship', ['bill_id', 'name', 'entity_type', 'primary', 'person_id']),
                       ('billversion', ['id', 'bill_id', 'note', 'date']), ('billversionlink', ['version_id', 'url', 'media_type'])):
        tsv(name, cols, [])
    ev = lambda i: {'id': i, 'bill_id': 'b1', 'legislative_session_id': 's26', 'organization_id': 'lo', 'motion_text': 'Passed',
                    'motion_classification': '{passage}', 'start_date': '2026-02-25', 'result': 'pass', 'order': '0', 'updated_at': '2026-03-01'}
    # d1: the dump's copy of the vote the record was read for; d2: a vote the record step did not keep (a motion)
    tsv('voteevent', ['id', 'bill_id', 'legislative_session_id', 'organization_id', 'motion_text', 'motion_classification', 'start_date', 'result', 'order', 'updated_at'], [ev('d1'), ev('d2')])
    pdf = 'http://billstatus.ls.state.ms.us/2026/pdf/votes/house/{}.pdf'
    tsv('votesource', ['vote_event_id', 'url'], [{'vote_event_id': 'd1', 'url': pdf.format('0510008')}, {'vote_event_id': 'd2', 'url': pdf.format('0510009')}])
    tsv('votecount', ['vote_event_id', 'option', 'value'], [{'vote_event_id': e, 'option': 'yes', 'value': '1'} for e in ('d1', 'd2')])
    tsv('personvote', ['vote_event_id', 'voter_id', 'voter_name', 'option'], [{'vote_event_id': e, 'voter_name': 'Absent or those Barnett', 'option': 'yes'} for e in ('d1', 'd2')])
    os.makedirs(f'{t}/work/supplements/MS')
    page = 'https://billstatus.ls.state.ms.us/2026/pdf/votes/house/0510008.pdf#HB1793'
    names = ['Lester Carpenter', 'Chris Able', 'Mac Huddleston', 'Robert E. Huddleston']
    rec = {'url': page, 'date': '2026-02-25', 'motion': 'Passed', 'question': 'Passed', 'chamber': 'H', 'yea': 4, 'nay': 0, 'absent': 0, 'passed': 1,
           'groups': {'Yea': names, 'Nay': [], 'Absent or not voting': []}}
    json.dump({'state': 'MS', 'session': '2026', 'source': 'billstatus.ls.state.ms.us', 'bills': {'HB1793': [rec]},
               'checked': {'HB1793': {'floor': 1, 'read': 1}}, 'refused': {}}, open(f'{t}/work/supplements/MS/2026.json', 'w'))
    out = run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', env={'OPENSTATES_NEW_REGISTRY': '1'}).stdout
    rcs = [json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/out/MS-*/MS/*/vote/*.json')]
    placed = [r for r in rcs if not r['_openstates']['committee']]
    assert [(r['state_link'], r['chamber']) for r in placed] == [(page, 'H')], [(r['state_link'], r['chamber']) for r in rcs]
    held = {r['_openstates']['vote_event_id']: r for r in rcs if r['_openstates']['committee']}
    assert sorted(held) == ['d2'], sorted(held)
    assert held['d2']['state_link'] == pdf.format('0510009').replace('http:', 'https:') + '#HB1793', held['d2']['state_link']
    assert 'not a floor vote' in held['d2']['_openstates']['not_placed'] and 'sd_not_placed' not in held['d2']['_openstates'], held['d2']['_openstates']
    people = {j['people_id']: j for j in (json.load(open(f))['person'] for f in glob.glob(f'{t}/out/MS-*/MS/*/people/*.json'))}
    got = sorted((people[v['people_id']]['name'], people[v['people_id']]['_openstates']['person_id']) for v in placed[0]['votes'])
    # Robert E. Huddleston is linked to no one: two Huddlestons are printed, and only one is known to Open States
    assert got == [('Bubba Carpenter', 'p-car'), ('Christopher Able', 'p-abl'), ('Mac Huddleston', 'p-hud'), ('Robert E. Huddleston', None)], got
    assert "'Lester Carpenter' -> 'Bubba Carpenter'" in out and 'Robert E. Huddleston' not in out.split('seat rule')[-1], out
    mk = json.load(open(glob.glob(f'{t}/out/MS-*/.openstates.json')[0]))
    assert mk['counts'].get('dump_rollcalls_not_placed') == 1 and not any(k.startswith('sd_') for k in mk['counts']), mk['counts']


@check
def openstates_convert_places_a_maryland_vote_only_from_the_record_on_its_own_pdf(t):
    """Maryland 2026-11-18: the dump links about one member vote in twenty of 2017-2022 to no one ("Washington, A."), and
    holds no 2023 vote, so a vote is placed only when it was read from the record. Each address becomes the vote's own
    file with the bill named (/<year>RS/votes/<house|senate>/<NNNN>.pdf#SB1; 2017: .htm). 2017's rows carry a page that is
    gone (webmga/frmMain.aspx?pid=flrvotepage&...&id=hb0760,h-0501&...); it is rewritten only when it names the row's bill.
    The old bill page becomes /mgawebsite/Legislation/Details/hb0760?ys=2017RS. A full name from the committee pages
    links with its accents folded: the pages print "Joseline A. Peña-Melnyk", where Open States keeps "Pena-Melnyk"."""
    X = f'{t}/work/extracts/2026-11/md'; os.makedirs(X)
    def tsv(name, cols, rows):
        open(f'{X}/{name}.tsv', 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r.get(c, '\\N') for c in cols) + '\n' for r in rows))
    json.dump({'dump': '2026-11-public.pgdump', 'month': '2026-11', 'state': 'md', 'extracted_at': 'x'}, open(f'{X}/extract.json', 'w'))
    tsv('legislativesession', ['id', 'identifier', 'name', 'classification', 'start_date', 'end_date'],
        [{'id': 's16', 'identifier': '2016', 'name': '2016 Regular Session', 'classification': 'primary', 'start_date': '2016-01-13', 'end_date': '2016-04-11'},
         {'id': 's17', 'identifier': '2017', 'name': '2017 Regular Session', 'classification': 'primary', 'start_date': '2017-01-11', 'end_date': '2017-04-10'}])
    tsv('organization', ['id', 'name', 'classification', 'parent_id'], [{'id': 'leg', 'name': 'General Assembly', 'classification': 'legislature'},
        {'id': 'up', 'name': 'Senate', 'classification': 'upper', 'parent_id': 'leg'}, {'id': 'lo', 'name': 'House', 'classification': 'lower', 'parent_id': 'leg'}])
    tsv('post', ['id', 'label'], [])
    tsv('person', ['id', 'name', 'given_name', 'family_name', 'image', 'primary_party', 'email'],
        [{'id': 'p-pen', 'name': 'Joseline Pena-Melnyk', 'given_name': 'Joseline', 'family_name': 'Pena-Melnyk'},
         {'id': 'p-was', 'name': 'Alonzo Washington', 'given_name': 'Alonzo', 'family_name': 'Washington'}])
    tsv('membership', ['person_id', 'organization_id', 'post_id', 'start_date', 'end_date'],
        [{'person_id': p, 'organization_id': 'lo', 'start_date': '2015-01-14', 'end_date': '2019-01-09'} for p in ('p-pen', 'p-was')])
    bill = lambda i, ident: {'id': i, 'legislative_session_id': 's17', 'identifier': ident, 'title': 'A bill', 'classification': '{bill}', 'subject': '{}', 'from_organization_id': 'lo'}
    # b16: 2016's SB 907, whose veto 2017 overrode on a vote filed under 2017 (2017 has its own SB 907)
    tsv('bill', ['id', 'legislative_session_id', 'identifier', 'title', 'classification', 'subject', 'from_organization_id'],
        [bill('b1', 'HB 760'), {**bill('b16', 'SB 907'), 'legislative_session_id': 's16', 'from_organization_id': 'up'}])
    tsv('billsource', ['bill_id', 'url'], [{'bill_id': 'b1', 'url': 'http://mgaleg.maryland.gov/webmga/frmMain.aspx?id=HB0760&stab=01&pid=billpage&tab=subject3&ys=2017rs'}])
    for name, cols in (('billsponsorship', ['bill_id', 'name', 'entity_type', 'primary', 'person_id']),
                       ('billversion', ['id', 'bill_id', 'note', 'date']), ('billversionlink', ['version_id', 'url', 'media_type'])):
        tsv(name, cols, [])
    ev = lambda i: {'id': i, 'bill_id': 'b1', 'legislative_session_id': 's17', 'organization_id': 'leg', 'motion_text': 'Third Reading Passed',
                    'motion_classification': '{passage}', 'start_date': '2017-03-17', 'result': 'pass', 'order': '0', 'updated_at': '2017-04-01'}
    # d1: the dump's copy of the record vote; d2: a vote the record step did not keep; d3: an old page naming ANOTHER bill
    tsv('voteevent', ['id', 'bill_id', 'legislative_session_id', 'organization_id', 'motion_text', 'motion_classification', 'start_date', 'result', 'order', 'updated_at'],
        [ev('d1'), ev('d2'), ev('d3'), {**ev('d4'), 'bill_id': 'b16', 'legislative_session_id': 's16'}])
    old = 'http://mgaleg.maryland.gov/webmga/frmMain.aspx?pid=flrvotepage&tab=subject7&id={},h-{}&stab=02&ys=2017RS'
    tsv('votesource', ['vote_event_id', 'url'], [{'vote_event_id': 'd1', 'url': old.format('hb0760', '0501')}, {'vote_event_id': 'd2', 'url': old.format('hb0760', '0502')},
                                                 {'vote_event_id': 'd3', 'url': old.format('hb0761', '0503')},
                                                 {'vote_event_id': 'd4', 'url': old.format('sb0907', '1361').replace(',h-', ',s-')}])
    tsv('votecount', ['vote_event_id', 'option', 'value'], [{'vote_event_id': e, 'option': 'yes', 'value': '1'} for e in ('d1', 'd2', 'd3', 'd4')])
    tsv('personvote', ['vote_event_id', 'voter_id', 'voter_name', 'option'], [{'vote_event_id': e, 'voter_name': 'Washington, A.', 'option': 'yes'} for e in ('d1', 'd2', 'd3', 'd4')])
    os.makedirs(f'{t}/work/supplements/MD')
    page = 'https://mgaleg.maryland.gov/2017RS/votes/house/0501.htm#HB760'
    rec = {'url': page, 'date': '2017-03-17', 'motion': 'Third Reading Passed', 'question': 'On Third Reading', 'chamber': 'H', 'yea': 2, 'nay': 0, 'absent': 0, 'passed': 1,
           'groups': {'Yea': ['Joseline A. Peña-Melnyk', 'Alonzo T. Washington'], 'Nay': [], 'Absent or not voting': []}}
    json.dump({'state': 'MD', 'session': '2017', 'source': 'mgaleg.maryland.gov', 'bills': {'HB760': [rec]},
               'checked': {'HB760': {'floor': 1, 'read': 1}}, 'refused': {}}, open(f'{t}/work/supplements/MD/2017.json', 'w'))
    run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', env={'OPENSTATES_NEW_REGISTRY': '1'})
    rcs = [json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/out/MD-*/MD/*/vote/*.json')]
    placed = [r for r in rcs if not r['_openstates']['committee']]
    assert [(r['state_link'], r['chamber']) for r in placed] == [(page, 'H')], [(r['state_link'], r['chamber'], r['_openstates']['committee']) for r in rcs]
    held = {r['_openstates']['vote_event_id']: r for r in rcs if r['_openstates']['committee']}
    assert sorted(held) == ['d2', 'd3', 'd4'], sorted(held)
    assert held['d4']['state_link'] == 'https://mgaleg.maryland.gov/2017RS/votes/senate/1361.htm#2016-SB907', held['d4']['state_link']
    assert held['d2']['state_link'] == 'https://mgaleg.maryland.gov/2017RS/votes/house/0502.htm#HB760', held['d2']['state_link']
    assert held['d3']['state_link'] == old.format('hb0761', '0503').replace('http:', 'https:'), 'an old page naming another bill is left as it is'
    people = {j['people_id']: j for j in (json.load(open(f))['person'] for f in glob.glob(f'{t}/out/MD-*/MD/*/people/*.json'))}
    got = sorted(people[v['people_id']]['_openstates']['person_id'] for v in placed[0]['votes'])
    assert got == ['p-pen', 'p-was'], got
    b = json.load(open(glob.glob(f'{t}/out/MD-*/MD/*/bill/HB760.json')[0]))['bill']
    assert b['state_link'] == 'https://mgaleg.maryland.gov/mgawebsite/Legislation/Details/hb0760?ys=2017RS', b['state_link']
    mks = [json.load(open(f))['counts'] for f in glob.glob(f'{t}/out/MD-*/.openstates.json')]
    assert len(mks) == 2 and sum(c.get('md_vote_address_not_rewritten', 0) for c in mks) == 1, mks


@check
def openstates_convert_places_a_kansas_vote_only_from_the_record_and_rewrites_the_old_host(t):
    """Kansas 2026-11-18: every vote, bill and text address in the dump is the old host's (www.kslegislature.org/li/...),
    which now redirects to a 404. A 2017-2022 vote becomes the archive's page (/li_2018/b2017_18/measures/vote_view/je_.../);
    a 2023-24 je_ address leads nowhere and is left as it is and counted. A bill page becomes the archive's, lower case
    (/li_2018/b2017_18/measures/hb2278/), or the current site's, upper case, with a resolution under /resolutions/
    (/b2023_24/resolutions/HCR5020/; /bills/HCR5020/ is a 404). A text becomes the archive's documents/ address, or for
    2023-24 the current site's download address. Only a vote read from the record is placed (record_is_the_floor), and its
    full names (built from the member ids) link to the dump's people."""
    X = f'{t}/work/extracts/2026-11/ks'; os.makedirs(X)
    def tsv(name, cols, rows):
        open(f'{X}/{name}.tsv', 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r.get(c, '\\N') for c in cols) + '\n' for r in rows))
    json.dump({'dump': '2026-11-public.pgdump', 'month': '2026-11', 'state': 'ks', 'extracted_at': 'x'}, open(f'{X}/extract.json', 'w'))
    tsv('legislativesession', ['id', 'identifier', 'name', 'classification', 'start_date', 'end_date'],
        [{'id': 's17', 'identifier': '2017-2018', 'name': '2017-2018 Regular Session', 'classification': 'primary', 'start_date': '2017-01-09', 'end_date': '2018-04-07'},
         {'id': 's23', 'identifier': '2023-2024', 'name': '2023-2024 Regular Session', 'classification': 'primary', 'start_date': '2023-01-09', 'end_date': '2024-05-21'}])
    tsv('organization', ['id', 'name', 'classification', 'parent_id'], [{'id': 'leg', 'name': 'Legislature', 'classification': 'legislature'},
        {'id': 'up', 'name': 'Senate', 'classification': 'upper', 'parent_id': 'leg'}, {'id': 'lo', 'name': 'House', 'classification': 'lower', 'parent_id': 'leg'}])
    tsv('post', ['id', 'label'], [])
    tsv('person', ['id', 'name', 'given_name', 'family_name', 'image', 'primary_party', 'email'],
        [{'id': 'p-alc', 'name': 'John Alcala', 'given_name': 'John', 'family_name': 'Alcala'},
         {'id': 'p-pai', 'name': 'Wanda Brownlee Paige', 'given_name': 'Wanda', 'family_name': 'Brownlee Paige'}])
    tsv('membership', ['person_id', 'organization_id', 'post_id', 'start_date', 'end_date'],
        [{'person_id': p, 'organization_id': 'lo', 'start_date': '2017-01-09', 'end_date': '2019-01-14'} for p in ('p-alc', 'p-pai')])
    bill = lambda i, s, ident: {'id': i, 'legislative_session_id': s, 'identifier': ident, 'title': 'A bill', 'classification': '{bill}', 'subject': '{}', 'from_organization_id': 'lo'}
    tsv('bill', ['id', 'legislative_session_id', 'identifier', 'title', 'classification', 'subject', 'from_organization_id'],
        [bill('b1', 's17', 'HB 2278'), bill('b2', 's23', 'HCR 5020'), bill('b3', 's23', 'SB 113')])
    old = 'http://www.kslegislature.org/li/'
    tsv('billsource', ['bill_id', 'url'], [{'bill_id': 'b1', 'url': old + 'b2017_18/measures/HB2278/'}, {'bill_id': 'b2', 'url': old + 'b2023_24/measures/hcr5020/'},
                                           {'bill_id': 'b3', 'url': old + 'b2023_24/measures/sb113/'}])
    tsv('billsponsorship', ['bill_id', 'name', 'entity_type', 'primary', 'person_id'], [])
    tsv('billversion', ['id', 'bill_id', 'note', 'date'], [{'id': 'v1', 'bill_id': 'b1', 'note': 'Introduced', 'date': '2017-01-20'},
                                                          {'id': 'v3', 'bill_id': 'b3', 'note': 'Introduced', 'date': '2023-01-20'}])
    tsv('billversionlink', ['version_id', 'url', 'media_type'], [{'version_id': 'v1', 'url': old + 'b2017_18/measures/documents/hb2278_00_0000.pdf', 'media_type': 'application/pdf'},
                                                                {'version_id': 'v3', 'url': old + 'b2023_24/measures/documents/sb113_00_0000.pdf', 'media_type': 'application/pdf'}])
    ev = lambda i, b, s, day: {'id': i, 'bill_id': b, 'legislative_session_id': s, 'organization_id': 'lo', 'motion_text': 'Final Action - Passed',
                               'motion_classification': '{passage}', 'start_date': day, 'result': 'pass', 'order': '0', 'updated_at': day}
    # d1: the dump's copy of the record vote; d2: a 2017 vote the record step did not keep; d3: a 2023-24 je_ address
    tsv('voteevent', ['id', 'bill_id', 'legislative_session_id', 'organization_id', 'motion_text', 'motion_classification', 'start_date', 'result', 'order', 'updated_at'],
        [ev('d1', 'b1', 's17', '2017-02-23'), ev('d2', 'b1', 's17', '2017-06-01'), ev('d3', 'b3', 's23', '2023-03-27')])
    je = lambda bien, stamp: f'{old}{bien}/measures/vote_view/je_{stamp}/'
    tsv('votesource', ['vote_event_id', 'url'], [{'vote_event_id': 'd1', 'url': je('b2017_18', '20170223110000_123456')},
                                                 {'vote_event_id': 'd2', 'url': je('b2017_18', '20170601183913_635334')},
                                                 {'vote_event_id': 'd3', 'url': je('b2023_24', '20230327110000_111111')}])
    tsv('votecount', ['vote_event_id', 'option', 'value'], [{'vote_event_id': e, 'option': 'yes', 'value': '1'} for e in ('d1', 'd2', 'd3')])
    tsv('personvote', ['vote_event_id', 'voter_id', 'voter_name', 'option'], [{'vote_event_id': e, 'voter_name': 'Alcala', 'option': 'yes'} for e in ('d1', 'd2', 'd3')])
    os.makedirs(f'{t}/work/supplements/KS')
    page = 'https://www.kslegislature.gov/li_2018/b2017_18/measures/vote_view/je_20170223110000_123456/'
    rec = {'url': page, 'date': '2017-02-23', 'motion': 'Final Action - Passed', 'question': 'Final Action - Passed', 'chamber': 'H', 'yea': 2, 'nay': 0, 'absent': 0, 'passed': 1,
           'groups': {'Yea': ['John Alcala', 'Wanda Brownlee Paige'], 'Nay': [], 'Absent or not voting': []}}
    json.dump({'state': 'KS', 'session': '2017-2018', 'source': 'www.kslegislature.gov', 'bills': {'HB2278': [rec]},
               'checked': {'HB2278': {'floor': 1, 'read': 1}}, 'refused': {}}, open(f'{t}/work/supplements/KS/2017-2018.json', 'w'))
    run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', env={'OPENSTATES_NEW_REGISTRY': '1'})
    rcs = [json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/out/KS-*/KS/*/vote/*.json')]
    placed = [r for r in rcs if not r['_openstates']['committee']]
    assert [(r['state_link'], r['chamber']) for r in placed] == [(page, 'H')], [(r['state_link'], r['chamber'], r['_openstates']['committee']) for r in rcs]
    held = {r['_openstates']['vote_event_id']: r for r in rcs if r['_openstates']['committee']}
    assert sorted(held) == ['d2', 'd3'], sorted(held)
    assert held['d2']['state_link'] == 'https://www.kslegislature.gov/li_2018/b2017_18/measures/vote_view/je_20170601183913_635334/', held['d2']['state_link']
    assert held['d3']['state_link'] == je('b2023_24', '20230327110000_111111').replace('http:', 'https:'), ('a 2023-24 je_ address is left as it is', held['d3']['state_link'])
    people = {j['people_id']: j for j in (json.load(open(f))['person'] for f in glob.glob(f'{t}/out/KS-*/KS/*/people/*.json'))}
    got = sorted(people[v['people_id']]['_openstates']['person_id'] for v in placed[0]['votes'])
    assert got == ['p-alc', 'p-pai'], got
    bills = {b['bill_number']: b for b in (json.load(open(f))['bill'] for f in glob.glob(f'{t}/out/KS-*/KS/*/bill/*.json'))}
    assert bills['HB2278']['state_link'] == 'https://www.kslegislature.gov/li_2018/b2017_18/measures/hb2278/', bills['HB2278']['state_link']
    assert bills['HCR5020']['state_link'] == 'https://www.kslegislature.gov/b2023_24/resolutions/HCR5020/', bills['HCR5020']['state_link']
    assert bills['SB113']['state_link'] == 'https://www.kslegislature.gov/b2023_24/bills/SB113/', bills['SB113']['state_link']
    assert [x['url'] for x in bills['HB2278']['texts']] == ['https://www.kslegislature.gov/li_2018/b2017_18/measures/documents/hb2278_00_0000.pdf'], bills['HB2278']['texts']
    assert [x['url'] for x in bills['SB113']['texts']] == ['https://www.kslegislature.gov/b2023_24/bills/download/?apn=b2023_24/year2/ready_for_publication/sb_113/sb113_00_0000.pdf'], bills['SB113']['texts']
    mks = [json.load(open(f))['counts'] for f in glob.glob(f'{t}/out/KS-*/.openstates.json')]
    assert len(mks) == 2 and sum(c.get('ks_vote_address_not_rewritten', 0) for c in mks) == 1, mks


@check
def openstates_convert_places_a_colorado_vote_only_from_the_record_and_rewrites_its_texts(t):
    """Colorado 2026-11-18: the dump's vote addresses (/content/hb19-1177vote5b6bfa) are 404, so no dump vote is placed;
    only a vote read from the record is (record_is_the_floor), cited on its own page with the bill after a # and its
    members (named in full from the session's member list) linked to the dump's people. A bill page needs only https.
    An old text address (/sites/default/files/...) becomes the same path on content.leg.colorado.gov, which serves it;
    a 2026 text (/bill_files/<n>/download) is a path robots.txt disallows, and is kept and counted."""
    X = f'{t}/work/extracts/2026-11/co'; os.makedirs(X)
    def tsv(name, cols, rows):
        open(f'{X}/{name}.tsv', 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r.get(c, '\\N') for c in cols) + '\n' for r in rows))
    json.dump({'dump': '2026-11-public.pgdump', 'month': '2026-11', 'state': 'co', 'extracted_at': 'x'}, open(f'{X}/extract.json', 'w'))
    tsv('legislativesession', ['id', 'identifier', 'name', 'classification', 'start_date', 'end_date'],
        [{'id': 's19', 'identifier': '2019A', 'name': '2019 Regular Session', 'classification': 'primary', 'start_date': '2019-01-04', 'end_date': '2019-05-03'},
         {'id': 's26', 'identifier': '2026A', 'name': '2026 Regular Session', 'classification': 'primary', 'start_date': '2026-01-14', 'end_date': '2026-05-13'}])
    tsv('organization', ['id', 'name', 'classification', 'parent_id'], [{'id': 'leg', 'name': 'General Assembly', 'classification': 'legislature'},
        {'id': 'up', 'name': 'Senate', 'classification': 'upper', 'parent_id': 'leg'}, {'id': 'lo', 'name': 'House', 'classification': 'lower', 'parent_id': 'leg'}])
    tsv('post', ['id', 'label'], [])
    tsv('person', ['id', 'name', 'given_name', 'family_name', 'image', 'primary_party', 'email'],
        [{'id': 'p-arn', 'name': 'Jeni Arndt', 'given_name': 'Jeni', 'family_name': 'Arndt'},
         {'id': 'p-val', 'name': 'Alex Valdez', 'given_name': 'Alex', 'family_name': 'Valdez'},
         {'id': 'p-dva', 'name': 'Donald Valdez', 'given_name': 'Donald', 'family_name': 'Valdez'}])
    tsv('membership', ['person_id', 'organization_id', 'post_id', 'start_date', 'end_date'],
        [{'person_id': p, 'organization_id': 'lo', 'start_date': '2019-01-04', 'end_date': '2021-01-13'} for p in ('p-arn', 'p-val', 'p-dva')])
    bill = lambda i, s, ident: {'id': i, 'legislative_session_id': s, 'identifier': ident, 'title': 'A bill', 'classification': '{bill}', 'subject': '{}', 'from_organization_id': 'lo'}
    tsv('bill', ['id', 'legislative_session_id', 'identifier', 'title', 'classification', 'subject', 'from_organization_id'],
        [bill('b1', 's19', 'HB 19-1177'), bill('b2', 's26', 'HB 1097')])
    tsv('billsource', ['bill_id', 'url'], [{'bill_id': 'b1', 'url': 'http://leg.colorado.gov/bills/hb19-1177'}, {'bill_id': 'b2', 'url': 'https://leg.colorado.gov/bills/HB26-1097'}])
    tsv('billsponsorship', ['bill_id', 'name', 'entity_type', 'primary', 'person_id'], [])
    tsv('billversion', ['id', 'bill_id', 'note', 'date'], [{'id': 'v1', 'bill_id': 'b1', 'note': 'Signed Act', 'date': '2019-04-12'},
                                                          {'id': 'v2', 'bill_id': 'b2', 'note': 'Introduced', 'date': '2026-01-14'}])
    tsv('billversionlink', ['version_id', 'url', 'media_type'],
        [{'version_id': 'v1', 'url': 'http://leg.colorado.gov/sites/default/files/documents/2019A/bills/2019a_1177_signed.pdf', 'media_type': 'application/pdf'},
         {'version_id': 'v2', 'url': 'https://leg.colorado.gov/bill_files/111195/download', 'media_type': 'application/pdf'}])
    tsv('voteevent', ['id', 'bill_id', 'legislative_session_id', 'organization_id', 'motion_text', 'motion_classification', 'start_date', 'result', 'order', 'updated_at'],
        # d1: the dump's copy of the record vote; d2: a vote on a bill whose record the fetch did not read
        [{'id': 'd1', 'bill_id': 'b1', 'legislative_session_id': 's19', 'organization_id': 'lo', 'motion_text': 'BILL', 'motion_classification': '{passage}',
          'start_date': '2019-04-01', 'result': 'pass', 'order': '0', 'updated_at': '2019-04-01'},
         {'id': 'd2', 'bill_id': 'b2', 'legislative_session_id': 's26', 'organization_id': 'lo', 'motion_text': 'BILL', 'motion_classification': '{passage}',
          'start_date': '2026-02-10', 'result': 'pass', 'order': '0', 'updated_at': '2026-02-10'}])
    tsv('votesource', ['vote_event_id', 'url'], [{'vote_event_id': 'd1', 'url': 'http://leg.colorado.gov/content/hb19-1177vote69252a'},
                                                 {'vote_event_id': 'd2', 'url': 'https://leg.colorado.gov/content/hb26-1097vote5b0cb0'}])
    tsv('votecount', ['vote_event_id', 'option', 'value'], [{'vote_event_id': e, 'option': 'yes', 'value': '3'} for e in ('d1', 'd2')])
    tsv('personvote', ['vote_event_id', 'voter_id', 'voter_name', 'option'],
        [{'vote_event_id': e, 'voter_name': n, 'option': 'yes'} for e in ('d1', 'd2') for n in ('Arndt', 'Valdez A.', 'Valdez D.')])
    os.makedirs(f'{t}/work/supplements/CO')
    page = 'https://leg.colorado.gov/bill_votes/16466#HB19-1177'
    rec = {'url': page, 'date': '2019-03-04', 'motion': 'Third Reading - BILL', 'question': 'Third reading - Bill', 'chamber': 'H', 'yea': 3, 'nay': 0, 'absent': 0, 'passed': 1,
           'groups': {'Yea': ['Jeni James Arndt', 'Alex Valdez', 'Donald Valdez'], 'Nay': [], 'Absent or not voting': []}}
    json.dump({'state': 'CO', 'session': '2019A', 'source': 'leg.colorado.gov', 'bills': {'HB19-1177': [rec]},
               'checked': {'HB19-1177': {'floor': 1, 'read': 1}}, 'refused': {}}, open(f'{t}/work/supplements/CO/2019A.json', 'w'))
    run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', env={'OPENSTATES_NEW_REGISTRY': '1'})
    rcs = [json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/out/CO-*/CO/*/vote/*.json')]
    placed = [r for r in rcs if not r['_openstates']['committee']]
    assert [(r['state_link'], r['chamber']) for r in placed] == [(page, 'H')], [(r['state_link'], r['chamber'], r['_openstates']['committee']) for r in rcs]
    assert [r['_openstates']['vote_event_id'] for r in rcs if r['_openstates']['committee']] == ['d1', 'd2'], [(r['_openstates']['vote_event_id'], r['state_link']) for r in rcs]
    people = {j['people_id']: j for j in (json.load(open(f))['person'] for f in glob.glob(f'{t}/out/CO-*/CO/*/people/*.json'))}
    got = sorted(str(people[v['people_id']]['_openstates']['person_id']) for v in placed[0]['votes'])
    assert got == ['p-arn', 'p-dva', 'p-val'], got
    bills = {b['state_link']: b for b in (json.load(open(f))['bill'] for f in glob.glob(f'{t}/out/CO-*/CO/*/bill/*.json'))}
    assert sorted(bills) == ['https://leg.colorado.gov/bills/HB26-1097', 'https://leg.colorado.gov/bills/hb19-1177'], sorted(bills)
    assert sorted(b['bill_number'] for b in bills.values()) == ['HB1097', 'HB1177'], 'LegiScan\'s form, the year dropped'
    texts = sorted(x['url'] for b in bills.values() for x in b['texts'])
    assert texts == ['https://content.leg.colorado.gov/sites/default/files/documents/2019A/bills/2019a_1177_signed.pdf',
                     'https://leg.colorado.gov/bill_files/111195/download'], texts
    mks = [json.load(open(f))['counts'] for f in glob.glob(f'{t}/out/CO-*/.openstates.json')]
    assert len(mks) == 2 and sum(c.get('co_text_robots_disallowed', 0) for c in mks) == 1, mks


@check
def openstates_convert_places_a_north_dakota_vote_only_from_the_record_and_rewrites_its_links(t):
    """North Dakota 2026-11-19: the dump holds no roll call for 2019 or 2021 and names members by family name, so no dump
    vote is placed; only a vote read from the daily journal is (record_is_the_floor), cited as the journal page with the
    bill after a #, its members (named in full from the Assembly's member list) linked to the dump's people. "nd_links":
    a 2017 bill page on the old host (legis.nd.gov/assembly/65-2017/bill-actions/ba1279.html, now 404) becomes the bill's
    overview on ndlegis.gov under /regular/, a text moves under /regular/documents/, and a special session's address
    (404 on the current host) is kept and counted."""
    X = f'{t}/work/extracts/2026-11/nd'; os.makedirs(X)
    def tsv(name, cols, rows):
        open(f'{X}/{name}.tsv', 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r.get(c, '\\N') for c in cols) + '\n' for r in rows))
    json.dump({'dump': '2026-11-public.pgdump', 'month': '2026-11', 'state': 'nd', 'extracted_at': 'x'}, open(f'{X}/extract.json', 'w'))
    tsv('legislativesession', ['id', 'identifier', 'name', 'classification', 'start_date', 'end_date'],
        [{'id': 's65', 'identifier': '65', 'name': '65th Legislative Assembly (2017-2018)', 'classification': 'primary', 'start_date': '2017-01-03', 'end_date': '2017-04-27'},
         {'id': 's67', 'identifier': '67S1', 'name': '67th (2021) Legislative Assembly Special 2021 Session', 'classification': 'special', 'start_date': '2021-11-08', 'end_date': '2021-11-12'}])
    tsv('organization', ['id', 'name', 'classification', 'parent_id'], [{'id': 'leg', 'name': 'Legislative Assembly', 'classification': 'legislature'},
        {'id': 'up', 'name': 'Senate', 'classification': 'upper', 'parent_id': 'leg'}, {'id': 'lo', 'name': 'House', 'classification': 'lower', 'parent_id': 'leg'}])
    tsv('post', ['id', 'label'], [])
    tsv('person', ['id', 'name', 'given_name', 'family_name', 'image', 'primary_party', 'email'],
        [{'id': 'p-and', 'name': 'Bert Anderson', 'given_name': 'Bert', 'family_name': 'Anderson'},
         {'id': 'p-bec', 'name': 'Rick Becker', 'given_name': 'Rick', 'family_name': 'Becker'},
         {'id': 'p-jbe', 'name': 'Jeff Delzer', 'given_name': 'Jeff', 'family_name': 'Delzer'}])
    tsv('membership', ['person_id', 'organization_id', 'post_id', 'start_date', 'end_date'],
        [{'person_id': p, 'organization_id': 'lo', 'start_date': '2017-01-03', 'end_date': '2022-11-30'} for p in ('p-and', 'p-bec', 'p-jbe')])
    bill = lambda i, s, ident: {'id': i, 'legislative_session_id': s, 'identifier': ident, 'title': 'A bill', 'classification': '{bill}', 'subject': '{}', 'from_organization_id': 'lo'}
    tsv('bill', ['id', 'legislative_session_id', 'identifier', 'title', 'classification', 'subject', 'from_organization_id'],
        [bill('b1', 's65', 'HB 1279'), bill('b2', 's67', 'HB 1516')])
    tsv('billsource', ['bill_id', 'url'], [{'bill_id': 'b1', 'url': 'http://www.legis.nd.gov/assembly/65-2017/bill-actions/ba1279.html'},
                                           {'bill_id': 'b2', 'url': 'http://www.legis.nd.gov/assembly/67-2021/special-session/bill-actions/ba1516.html'}])
    tsv('billsponsorship', ['bill_id', 'name', 'entity_type', 'primary', 'person_id'], [])
    tsv('billversion', ['id', 'bill_id', 'note', 'date'], [{'id': 'v1', 'bill_id': 'b1', 'note': 'Enrolled', 'date': '2017-04-04'},
                                                          {'id': 'v2', 'bill_id': 'b2', 'note': 'Introduced', 'date': '2021-11-08'}])
    tsv('billversionlink', ['version_id', 'url', 'media_type'],
        [{'version_id': 'v1', 'url': 'http://www.legis.nd.gov/assembly/65-2017/documents/17-0432-05000.pdf', 'media_type': 'application/pdf'},
         {'version_id': 'v2', 'url': 'http://www.legis.nd.gov/assembly/67-2021/special-session/documents/21-1138-01000.pdf', 'media_type': 'application/pdf'}])
    tsv('voteevent', ['id', 'bill_id', 'legislative_session_id', 'organization_id', 'motion_text', 'motion_classification', 'start_date', 'result', 'order', 'updated_at'],
        # d1: the dump's copy of the record vote (a day's journal, no page)
        [{'id': 'd1', 'bill_id': 'b1', 'legislative_session_id': 's65', 'organization_id': 'lo', 'motion_text': 'The question being on the final passage of the amended bill',
          'motion_classification': '{passage}', 'start_date': '2017-02-22', 'result': 'pass', 'order': '0', 'updated_at': '2017-02-22'}])
    tsv('votesource', ['vote_event_id', 'url'], [{'vote_event_id': 'd1', 'url': 'http://www.legis.nd.gov/assembly/65-2017/journals/hr-dailyjnl-35.pdf'}])
    tsv('votecount', ['vote_event_id', 'option', 'value'], [{'vote_event_id': 'd1', 'option': 'yes', 'value': '3'}])
    tsv('personvote', ['vote_event_id', 'voter_id', 'voter_name', 'option'],
        [{'vote_event_id': 'd1', 'voter_name': n, 'option': 'yes'} for n in ('Anderson', 'Becker', 'Delzer')])
    os.makedirs(f'{t}/work/supplements/ND')
    page = 'https://ndlegis.gov/assembly/65-2017/regular/journals/hr-dailyjnl-35.pdf#Page797-HB1279'
    rec = {'url': page, 'date': '2017-02-22', 'motion': 'Second reading, passed as amended, yeas 3 nays 0', 'question': 'Final passage of the amended bill',
           'chamber': 'H', 'yea': 3, 'nay': 0, 'absent': 0, 'passed': 1,
           'groups': {'Yea': ['Bert Anderson', 'Rick Becker', 'Jeff Delzer'], 'Nay': [], 'Absent or not voting': []}}
    json.dump({'state': 'ND', 'session': '65', 'source': 'ndlegis.gov', 'bills': {'HB 1279': [rec]},
               'checked': {'HB 1279': {'floor': 1, 'read': 1}}, 'refused': {}}, open(f'{t}/work/supplements/ND/65.json', 'w'))
    run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', env={'OPENSTATES_NEW_REGISTRY': '1'})
    rcs = [json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/out/ND-*/ND/*/vote/*.json')]
    placed = [r for r in rcs if not r['_openstates']['committee']]
    assert [(r['state_link'], r['chamber']) for r in placed] == [(page, 'H')], [(r['state_link'], r['chamber'], r['_openstates']['committee']) for r in rcs]
    assert [r['_openstates']['vote_event_id'] for r in rcs if r['_openstates']['committee']] == ['d1'], [(r['_openstates']['vote_event_id'], r['state_link']) for r in rcs]
    people = {j['people_id']: j for j in (json.load(open(f))['person'] for f in glob.glob(f'{t}/out/ND-*/ND/*/people/*.json'))}
    got = sorted(str(people[v['people_id']]['_openstates']['person_id']) for v in placed[0]['votes'])
    assert got == ['p-and', 'p-bec', 'p-jbe'], got
    bills = {b['state_link']: b for b in (json.load(open(f))['bill'] for f in glob.glob(f'{t}/out/ND-*/ND/*/bill/*.json'))}
    assert sorted(bills) == ['https://ndlegis.gov/assembly/65-2017/regular/bill-overview/bo1279.html',
                             'https://www.legis.nd.gov/assembly/67-2021/special-session/bill-actions/ba1516.html'], sorted(bills)
    texts = sorted(x['url'] for b in bills.values() for x in b['texts'])
    assert texts == ['http://www.legis.nd.gov/assembly/67-2021/special-session/documents/21-1138-01000.pdf',
                     'https://ndlegis.gov/assembly/65-2017/regular/documents/17-0432-05000.pdf'], texts
    mks = [json.load(open(f))['counts'] for f in glob.glob(f'{t}/out/ND-*/.openstates.json')]
    assert len(mks) == 2 and sum(c.get('nd_link_not_rewritten', 0) for c in mks) == 2, mks


@check
def openstates_convert_links_a_maryland_record_name_to_the_one_person_whose_name_fits(t):
    """Maryland 2026-11-18. The record prints full names; the first pass linked them only among the session's roster
    (memberships and dump-linked voters). Three faults, each measured on the 2017-2026 record:
      - the dump linked none of Theodore Sophocleus's 2017 votes, so the seat rule gave his name to Alice Sophocleus,
        seated in the House that session (and 2020 "Dana Jones" to the Speaker, Adrienne Jones);
      - Open States keeps Alonzo Washington only as a senator, so as a delegate (2017-2022) he was linked to no one;
      - "Heather Bagnall" is Open States' "Heather Bagnall Tudball", a two-word family name.
    Now the one person of the state whose name fits is linked, and printed; the seat rule is never reached for her."""
    X = f'{t}/work/extracts/2026-11/md'; os.makedirs(X)
    def tsv(name, cols, rows):
        open(f'{X}/{name}.tsv', 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r.get(c, '\\N') for c in cols) + '\n' for r in rows))
    json.dump({'dump': '2026-11-public.pgdump', 'month': '2026-11', 'state': 'md', 'extracted_at': 'x'}, open(f'{X}/extract.json', 'w'))
    tsv('legislativesession', ['id', 'identifier', 'name', 'classification', 'start_date', 'end_date'],
        [{'id': 's17', 'identifier': '2017', 'name': '2017 Regular Session', 'classification': 'primary', 'start_date': '2017-01-11', 'end_date': '2017-04-10'}])
    tsv('organization', ['id', 'name', 'classification', 'parent_id'], [{'id': 'leg', 'name': 'General Assembly', 'classification': 'legislature'},
        {'id': 'up', 'name': 'Senate', 'classification': 'upper', 'parent_id': 'leg'}, {'id': 'lo', 'name': 'House', 'classification': 'lower', 'parent_id': 'leg'}])
    tsv('post', ['id', 'label'], [])
    pr = lambda i, given, fam: {'id': i, 'name': f'{given} {fam}', 'given_name': given, 'family_name': fam}
    tsv('person', ['id', 'name', 'given_name', 'family_name', 'image', 'primary_party', 'email'],
        [pr('p-ali', 'Alice', 'Sophocleus'), pr('p-ted', 'Theodore', 'Sophocleus'), pr('p-bag', 'Heather', 'Bagnall Tudball'),
         pr('p-was', 'Alonzo', 'Washington'), pr('p-mwa', 'Mary', 'Washington')])
    tsv('membership', ['person_id', 'organization_id', 'post_id', 'start_date', 'end_date'],
        [{'person_id': 'p-ali', 'organization_id': 'lo', 'start_date': '2015-01-14', 'end_date': '2019-01-09'},
         {'person_id': 'p-bag', 'organization_id': 'lo', 'start_date': '2015-01-14', 'end_date': '2019-01-09'},
         {'person_id': 'p-was', 'organization_id': 'up'}, {'person_id': 'p-mwa', 'organization_id': 'up'}])
    tsv('bill', ['id', 'legislative_session_id', 'identifier', 'title', 'classification', 'subject', 'from_organization_id'],
        [{'id': 'b1', 'legislative_session_id': 's17', 'identifier': 'HB 760', 'title': 'A bill', 'classification': '{bill}', 'subject': '{}', 'from_organization_id': 'lo'}])
    for name, cols in (('billsource', ['bill_id', 'url']), ('billsponsorship', ['bill_id', 'name', 'entity_type', 'primary', 'person_id']),
                       ('billversion', ['id', 'bill_id', 'note', 'date']), ('billversionlink', ['version_id', 'url', 'media_type']),
                       ('voteevent', ['id', 'bill_id', 'legislative_session_id', 'organization_id', 'motion_text', 'motion_classification', 'start_date', 'result', 'order', 'updated_at']),
                       ('votesource', ['vote_event_id', 'url']), ('votecount', ['vote_event_id', 'option', 'value']), ('personvote', ['vote_event_id', 'voter_id', 'voter_name', 'option'])):
        tsv(name, cols, [])
    os.makedirs(f'{t}/work/supplements/MD')
    names = ['Theodore Sophocleus', 'Heather Bagnall', 'Alonzo T. Washington']
    rec = {'url': 'https://mgaleg.maryland.gov/2017RS/votes/house/0501.htm#HB760', 'date': '2017-03-17', 'motion': 'Third Reading Passed',
           'question': 'On Third Reading', 'chamber': 'H', 'yea': 3, 'nay': 0, 'absent': 0, 'passed': 1, 'groups': {'Yea': names, 'Nay': [], 'Absent or not voting': []}}
    json.dump({'state': 'MD', 'session': '2017', 'source': 'mgaleg.maryland.gov', 'bills': {'HB760': [rec]},
               'checked': {'HB760': {'floor': 1, 'read': 1}}, 'refused': {}}, open(f'{t}/work/supplements/MD/2017.json', 'w'))
    out = run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', env={'OPENSTATES_NEW_REGISTRY': '1'}).stdout
    people = {j['people_id']: j for j in (json.load(open(f))['person'] for f in glob.glob(f'{t}/out/MD-*/MD/*/people/*.json'))}
    rc = [json.load(open(f))['roll_call'] for f in glob.glob(f'{t}/out/MD-*/MD/*/vote/*.json')][0]
    got = [people[v['people_id']]['_openstates']['person_id'] for v in rc['votes']]
    assert sorted(map(str, got)) == ['p-bag', 'p-ted', 'p-was'], [(people[v['people_id']]['name'], people[v['people_id']]['_openstates']) for v in rc['votes']]
    assert "'Alonzo T. Washington' -> 'Alonzo Washington'" in out and "'Theodore Sophocleus' -> 'Theodore Sophocleus'" in out, out[-800:]


@check
def openstates_convert_takes_south_dakota_sponsors_named_on_the_introduced_text(t):
    """South Dakota 2026-11-17 (runner: cite the introduced text). The dump marks every sponsor primary and cites a bill
    page that is a script shell. For a bill whose sponsors the fetch read, the bill's page is its introduced text, its
    sponsors are the record's members that text names (prime or co-sponsor as the record says), and the rest are left
    out and counted. A committee sponsor row is kept. A bill not read keeps the dump's sponsors."""
    X = f'{t}/work/extracts/2026-11/sd'; os.makedirs(X)
    def tsv(name, cols, rows):
        open(f'{X}/{name}.tsv', 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r.get(c, '\\N') for c in cols) + '\n' for r in rows))
    json.dump({'dump': '2026-11-public.pgdump', 'month': '2026-11', 'state': 'sd', 'extracted_at': 'x'}, open(f'{X}/extract.json', 'w'))
    tsv('legislativesession', ['id', 'identifier', 'name', 'classification', 'start_date', 'end_date'],
        [{'id': 's26', 'identifier': '2026', 'name': '2026 Regular Session', 'classification': '', 'start_date': '2026-01-13', 'end_date': '2026-03-30'}])
    tsv('organization', ['id', 'name', 'classification', 'parent_id'], [{'id': 'leg', 'name': 'South Dakota Legislature', 'classification': 'legislature'},
        {'id': 'up', 'name': 'Senate', 'classification': 'upper', 'parent_id': 'leg'}, {'id': 'lo', 'name': 'House', 'classification': 'lower', 'parent_id': 'leg'}])
    tsv('post', ['id', 'label'], [])
    tsv('person', ['id', 'name', 'given_name', 'family_name', 'image', 'primary_party', 'email'],
        [{'id': 'p1', 'name': 'Ann Able', 'given_name': 'Ann', 'family_name': 'Able'}, {'id': 'p2', 'name': 'Bo Baker', 'given_name': 'Bo', 'family_name': 'Baker'}])
    tsv('membership', ['person_id', 'organization_id', 'post_id', 'start_date', 'end_date'], [])
    bill = lambda i, ident, org: {'id': i, 'legislative_session_id': 's26', 'identifier': ident, 'title': 'A bill', 'classification': '{bill}', 'subject': '{}', 'from_organization_id': org}
    tsv('bill', ['id', 'legislative_session_id', 'identifier', 'title', 'classification', 'subject', 'from_organization_id'], [bill('b1', 'SB 179', 'up'), bill('b2', 'SB 180', 'up'), bill('b3', 'SB 181', 'up')])
    tsv('billsource', ['bill_id', 'url'], [{'bill_id': b, 'url': f'https://sdlegislature.gov/Session/Bill/{n}'} for b, n in (('b1', 27015), ('b2', 27016), ('b3', 27017))])
    sp = lambda b, name, pid, kind='person': {'bill_id': b, 'name': name, 'entity_type': kind, 'primary': 't', 'person_id': pid}
    tsv('billsponsorship', ['bill_id', 'name', 'entity_type', 'primary', 'person_id'],
        [sp('b1', 'Able', 'p1'), sp('b1', 'Baker', 'p2'), sp('b1', 'Senate Judiciary', '\\N', 'organization'), sp('b2', 'Able', 'p1'), sp('b2', 'Baker', 'p2'), sp('b3', 'Able', 'p1'), sp('b3', 'House State Affairs', '\\N', 'organization')])
    for name, cols in (('billversion', ['id', 'bill_id', 'note', 'date']), ('billversionlink', ['version_id', 'url', 'media_type']),
                       ('voteevent', ['id', 'bill_id', 'legislative_session_id', 'organization_id', 'motion_text', 'motion_classification', 'start_date', 'result', 'order', 'updated_at']),
                       ('votesource', ['vote_event_id', 'url']), ('votecount', ['vote_event_id', 'option', 'value']), ('personvote', ['vote_event_id', 'voter_id', 'voter_name', 'option'])):
        tsv(name, cols, [])
    os.makedirs(f'{t}/work/supplements/SD')
    text = 'https://mylrc.sdlegislature.gov/api/Documents/299353.pdf'
    json.dump({'state': 'SD', 'session': '2026', 'source': 'sdlegislature.gov', 'bills': {}, 'checked': {}, 'refused': {},
               'sponsors': {'SB179': {'text': text, 'introduced_by': 'Senator Able', 'members': [
                   # the record prints her "Able (Ann)", the dump "Able": still the dump's person p1
                   {'name': 'Ann Able', 'label': 'Able (Ann)', 'chamber': 'S', 'type': 'P', 'on_text': True},
                   {'name': 'Bo Baker', 'label': 'Baker', 'chamber': 'S', 'type': 'C', 'on_text': False}]},
                   'SB181': {'refused': 'the introduced text of SB181 names Senator Sutton, who is 0 sponsors of the record'}}},
              open(f'{t}/work/supplements/SD/2026.json', 'w'))
    run('openstates/convert.py', X, '--out', f'{t}/out', '--legiscan-root', f'{t}/none', env={'OPENSTATES_NEW_REGISTRY': '1'})
    bs = {b['bill_number']: b for b in (json.load(open(f))['bill'] for f in glob.glob(f'{t}/out/SD-*/SD/*/bill/*.json'))}
    b1, b2 = bs['SB179'], bs['SB180']
    # sponsors refused: the dump's people are not cited on the script shell; the committee row stays
    assert [(s_['name'], s_['committee_sponsor']) for s_ in bs['SB181']['sponsors']] == [('House State Affairs', 1)], bs['SB181']['sponsors']
    assert b1['state_link'] == text, b1['state_link']
    assert [(s_['name'], s_['sponsor_type_id'], s_['committee_sponsor']) for s_ in b1['sponsors']] == [('Ann Able', 1, 0), ('Senate Judiciary', 1, 1)], b1['sponsors']
    assert b2['state_link'] == 'https://sdlegislature.gov/Session/Bill/27016' and len(b2['sponsors']) == 2, 'a bill not read keeps the dump\'s sponsors'
    able = [s_['people_id'] for s_ in b2['sponsors'] if s_['name'] == 'Ann Able']
    assert able and b1['sponsors'][0]['people_id'] == able[0], ('the record\'s "Able (Ann)" is the dump\'s "Able"', b1['sponsors'][0], b2['sponsors'])
    mk = json.load(open(glob.glob(f'{t}/out/SD-*/.openstates.json')[0]))
    c = mk['counts']
    assert c.get('sd_sponsors_named_on_the_text') == 1 and c.get('sd_sponsors_not_named_on_the_text') == 1 and c.get('dump_sponsor_rows_replaced_by_the_record') == 3 and c.get('sd_sponsor_rows_dropped_sponsors_refused') == 1, c


@check
def openstates_coverage_names_a_session_with_bills_and_no_roll_calls(t):
    """Utah 2026-11-15: the dump held the 2025 session's bills and none of its roll calls, and nothing said so. The
    check must pass a full extract, name a session whose roll calls are gone, name one whose roll calls list no voter,
    and give no verdict for an extract with no bills (Puerto Rico's was empty)."""
    X = openstates_extract(t)
    cov = lambda d, ok=True: run('openstates/coverage.py', d, '--min-bills', '1', ok=ok)
    p = cov(X); assert p.returncode == 0 and 'no gap' in p.stdout, p.stdout[-300:]
    assert 'le.utah.gov/DynaBill/svotes.jsp' in p.stdout, 'the roll-call address a reader must read is printed'
    def drop(name, keep):
        lines = open(f'{X}/{name}.tsv').read().split('\n'); head = lines[0].split('\t')
        open(f'{X}/{name}.tsv', 'w').write('\n'.join([lines[0]] + [l for l in lines[1:] if l and keep(dict(zip(head, l.split('\t'))))]) + '\n')
    saved = {n: open(f'{X}/{n}.tsv').read() for n in ('voteevent', 'personvote', 'bill')}
    # 1. the 2021 session keeps its bill and loses every roll call
    drop('voteevent', lambda r: r['legislative_session_id'] != 's21')
    assert 's21' not in open(f'{X}/voteevent.tsv').read().split('\n', 1)[1], 'the tamper applied'
    p = cov(X, ok=False); assert p.returncode == 1 and 'UT 2021' in p.stdout and 'no roll call' in p.stdout and 'UT 2020' not in p.stdout, p.stdout[-400:]
    # at the default of 50 bills a one-bill session is not a gap
    p = run('openstates/coverage.py', X); assert p.returncode == 0, p.stdout[-200:]
    open(f'{X}/voteevent.tsv', 'w').write(saved['voteevent'])
    # 2. the 2021 roll calls are there and list no voter
    drop('personvote', lambda r: r['vote_event_id'] not in ('h21', 's21v'))
    p = cov(X, ok=False); assert p.returncode == 1 and 'UT 2021' in p.stdout and 'list no voter' in p.stdout, p.stdout[-400:]
    open(f'{X}/personvote.tsv', 'w').write(saved['personvote'])
    # 3. no bill at all: no verdict, and a second state is still read
    Z = openstates_extract(f'{t}/z', st='zz'); drop('bill', lambda r: False)
    p = cov(X, ok=False); assert p.returncode == 2 and 'NO VERDICT' in p.stdout, (p.returncode, p.stdout[-300:])
    p = run('openstates/coverage.py', X, Z, '--min-bills', '1', ok=False)
    assert p.returncode == 2 and 'ZZ: 2 session' in p.stdout and 'NO VERDICT for UT' in p.stdout, p.stdout[-400:]


@check
def roster_sync_brings_the_shared_roster_into_step_and_touches_no_other_state(t):
    """Utah 2026-11-15: the shared roster lacked a new winner, had no office on any Utah row, and kept a level the
    runner had changed. Without --write it reports and changes nothing; with it the batch roster wins for the listed
    ids only, a backup is kept, and a second run finds nothing. A batch row with no office gives no verdict."""
    os.makedirs(t); cols = ['politician_id', 'full_name', 'office_id', 'level', 'state', 'scope', 'leaving', 'race_ids', 'office']
    row = lambda pid, name, level='state', st='UT', office='State Senator': dict(zip(cols, [pid, name, 'o-' + pid, level, st, 'sitting', 'no', '', office]))
    def tsv(path, rows): open(path, 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r[c] for c in cols) + '\n' for r in rows))
    shared, batch, ids = f'{t}/roster.tsv', f'{t}/ut-roster.tsv', f'{t}/ut-ids.txt'
    other = row('x1', 'Tex Other', st='TX', office='')
    tsv(shared, [other, row('a', 'Ann A', office=''), row('b', 'Bea B', level='local', office='')])
    tsv(batch, [row('a', 'Ann A'), row('b', 'Bea B'), row('c', 'Cy New')])
    open(ids, 'w').write('a\nb\nc\n')
    sync = lambda *a, ok=True: run('roster_sync.py', '--shared', shared, '--batch', batch, '--ids', ids, *a, ok=ok)
    before = open(shared).read()
    p = sync(ok=False)
    assert p.returncode == 1 and '1 not in the shared roster' in p.stdout and "level 'local' -> 'state'" in p.stdout and 'office 2' in p.stdout, p.stdout
    assert open(shared).read() == before, 'without --write nothing changes'
    p = sync('--write'); assert p.returncode == 0 and '1 row(s) added' in p.stdout, p.stdout
    got = {r['politician_id']: r for r in read_csv(shared, delimiter='\t')} if 'delimiter' in read_csv.__code__.co_varnames else None
    lines = [l.split('\t') for l in open(shared).read().strip().split('\n')]
    got = {l[0]: dict(zip(cols, l)) for l in lines[1:]}
    assert got['b']['level'] == 'state' and got['a']['office'] == 'State Senator' and got['c']['full_name'] == 'Cy New', got
    assert got['x1'] == other, 'a row of another state is not touched'
    assert open(f'{shared}.bak-sync-ut').read() == before, 'the backup is the file as it was'
    assert sync().returncode == 0
    # a second sync never replaces the first backup
    tsv(batch, [row('a', 'Ann A', office='State Representative'), row('b', 'Bea B'), row('c', 'Cy New')])
    sync('--write'); assert open(f'{shared}.bak-sync-ut').read() == before
    # blind: a batch row with no office, and an id the batch roster does not hold
    tsv(batch, [row('a', 'Ann A', office=''), row('b', 'Bea B'), row('c', 'Cy New')]); mid = open(shared).read()
    p = sync('--write', ok=False); assert p.returncode == 2 and 'blank office' in p.stdout and open(shared).read() == mid, p.stdout
    tsv(batch, [row('a', 'Ann A'), row('b', 'Bea B')])
    p = sync('--write', ok=False); assert p.returncode == 2 and 'not in' in p.stdout and open(shared).read() == mid, p.stdout


@check
def bill_table_affected_lists_only_people_a_new_bill_can_move(t):
    """Ohio 2026-11-16: three late bills, all no rung, 25 people coded again, 0 changed. Only a counted Yes act on a new
    bill WITH a rung can move a rung. A flagged bill is refused, and so is a bill the table lacks.
    Colorado 2026-11-19: a person whose FIRST finding on a table bill is on a late bill is listed whatever the act (two
    "no stance" codes stopped the early check); and when nobody holds a finding on the bills there is no verdict,
    because the pre-fill has not run since they joined the store (`affected` had said 0 for seven voted bills)."""
    S = f'{t}/store'; os.makedirs(f'{S}/instruments/state-xx'); os.makedirs(f'{S}/findings')
    for b in ('XX-HB-1-2025', 'XX-HB-2-2025', 'XX-HB-3-2025', 'XX-HB-4-2025', 'XX-HB-5-2025'): json.dump({'instrument_id': b, 'operative_text': 'a rule'}, open(f'{S}/instruments/state-xx/{b}.json', 'w'))
    OLD = ('XX-HB-4-2025', 'nay', 0)  # an earlier bill of the table: the person already had a record
    def person(pid, *acts):
        json.dump({'politician_id': pid, 'findings': [{'id': f'{pid}{i}', 'kind': 'record', 'topic_keys': ['tp'], 'instrument_id': b, 'act': a,
                                                       **({'gate_by_topic': {'tp': 'near-unanimous'}} if g else {})} for i, (b, a, g) in enumerate(acts)], 'searches': []},
                  open(f'{S}/findings/{pid}.json', 'w'))
    person('yes', ('XX-HB-1-2025', 'yea', 0), OLD); person('spon', ('XX-HB-1-2025', 'sponsor', 0), OLD); person('no', ('XX-HB-1-2025', 'nay', 0), OLD)
    person('gated', ('XX-HB-1-2025', 'yea', 1), OLD); person('norung', ('XX-HB-2-2025', 'yea', 0), OLD); person('none', ('XX-HB-3-2025', 'yea', 0))
    person('newno', ('XX-HB-1-2025', 'nay', 0)); person('newnorung', ('XX-HB-2-2025', 'nay', 0))
    open(f'{t}/ids.txt', 'w').write('yes\nspon\nno\ngated\nnorung\nnone\nnewno\nnewnorung\n')
    T = f'{t}/table.json'
    def table(flag=''): json.dump({'topic_key': 'tp', 'bills': {'XX-HB-1-2025': {'rung': 3, 'deciding_words': 'a rule', 'flag': flag},
                                                               'XX-HB-2-2025': {'rung': None, 'why': 'off the question', 'flag': ''},
                                                               'XX-HB-4-2025': {'rung': None, 'why': 'off the question', 'flag': ''},
                                                               'XX-HB-5-2025': {'rung': 3, 'deciding_words': 'a rule', 'flag': ''}}}, open(T, 'w'))
    table()
    aff = lambda *bills, ok=True: run('bill_table.py', 'affected', T, *bills, '--ids', f'{t}/ids.txt', '--store', S, '--out', f'{t}/again.txt', ok=ok)
    p = aff('XX-HB-1-2025', 'XX-HB-2-2025')
    assert open(f'{t}/again.txt').read().split() == ['newno', 'newnorung', 'spon', 'yes'], open(f'{t}/again.txt').read()
    assert '7 of 8 people hold a finding' in p.stdout and '2 hold a counted Yes act' in p.stdout and '2 more hold their first finding' in p.stdout, p.stdout
    p = aff('XX-HB-2-2025'); assert open(f'{t}/again.txt').read().split() == ['newnorung'], 'a No on a no-rung bill moves only the person it is the first finding of'
    json.dump({'politician_id': 'newno', 'findings': [{'id': 'n0', 'kind': 'record', 'topic_keys': ['tp'], 'instrument_id': 'XX-HB-1-2025', 'act': 'nay'},
                                                      {'id': 'n1', 'kind': 'own-words', 'topic_keys': ['tp']}], 'searches': []}, open(f'{S}/findings/newno.json', 'w'))
    aff('XX-HB-1-2025'); assert 'newno' not in open(f'{t}/again.txt').read().split(), 'coded on their own words already: a No moves nothing (Colorado, one such member)'
    person('newnorung', ('XX-HB-2-2025', 'nay', 0), OLD)
    p = aff('XX-HB-2-2025'); assert open(f'{t}/again.txt').read() == '' and 'no round is needed' in p.stdout, p.stdout
    open(f'{t}/again.txt', 'w').write('stale\n')
    p = aff('XX-HB-5-2025', ok=False); assert p.returncode == 2 and 'NO VERDICT' in p.stdout and 'pre-fill' in p.stdout, 'nobody holds a finding on the bill: the pre-fill has not run'
    assert open(f'{t}/again.txt').read() == 'stale\n', 'no verdict writes no list'
    p = aff('XX-HB-5-2025', '--none-ok', 'yes'); assert 'no round is needed' in p.stdout, p.stdout
    table(flag='rung 3 or 4?'); p = aff('XX-HB-1-2025', ok=False); assert p.returncode != 0 and 'still flagged' in (p.stderr + p.stdout)
    table(); p = aff('XX-HB-3-2025', ok=False); assert p.returncode != 0 and 'not in the table' in (p.stderr + p.stdout)


@check
def roster_sync_refuses_two_records_for_one_person(t):
    """Runner, 2026-11-16: one person, one record, one stance. Ohio coded "Allison Russo" and "C. Allison Russo" apart and
    the write was held. Two ids that read as one person stop the sync, with --write or without; a listed pair of real
    namesakes passes; a father and a son (a suffix apart) and two people who share only a surname are not a pair."""
    os.makedirs(t); cols = ['politician_id', 'full_name', 'office_id', 'level', 'state', 'scope', 'leaving', 'race_ids', 'office']
    row = lambda pid, name, office='State Representative': dict(zip(cols, [pid, name, 'o', 'state', 'OH', 'sitting', 'no', '', office]))
    def tsv(path, rows): open(path, 'w').write('\t'.join(cols) + '\n' + ''.join('\t'.join(r[c] for c in cols) + '\n' for r in rows))
    shared, batch, ids = f'{t}/roster.tsv', f'{t}/oh-roster.tsv', f'{t}/oh-ids.txt'
    people = [row('r1', 'C. Allison Russo'), row('r2', 'Allison Russo', 'Secretary of State'), row('t1', 'Cecil Thomas'), row('t2', 'Jim Thomas'),
              row('m1', 'Joseph A. Miller, III'), row('m2', 'Joseph A. Miller')]
    tsv(shared, people); tsv(batch, people); open(ids, 'w').write('\n'.join(r['politician_id'] for r in people) + '\n')
    sync = lambda *a, ok=True: run('roster_sync.py', '--shared', shared, '--batch', batch, '--ids', ids, *a, ok=ok)
    before = open(shared).read()
    for a in ((), ('--write',)):
        p = sync(*a, ok=False)
        assert p.returncode == 3 and 'C. Allison Russo' in p.stdout and '1 pair' in p.stdout and 'Thomas' not in p.stdout and 'Miller' not in p.stdout, p.stdout
    assert open(shared).read() == before
    open(f'{t}/distinct.tsv', 'w').write('r1\tr2\n'); assert sync('--distinct', f'{t}/distinct.tsv', ok=False).returncode == 2, 'a pair with no reason gives no verdict'
    open(f'{t}/distinct.tsv', 'w').write('r1\tr2\ttwo people, checked on the House roster\n'); assert sync('--distinct', f'{t}/distinct.tsv').returncode == 0
    open(ids, 'w').write('r1\nt1\nt2\nm1\nm2\n'); assert sync().returncode == 0


@check
def standing_yes_holds_only_when_every_condition_does(t):
    """The desk may write or approve without asking only under the runner's standing yes AND when this passes. Each
    condition is broken in turn; each must turn the answer to "ask the runner"."""
    os.makedirs(f'{t}/legiscan')
    J = lambda f, x: json.dump(x, open(f'{t}/{f}', 'w'))
    W = lambda f, x: open(f'{t}/{f}', 'w').write(x)
    def good():
        J('recipe.json', {'stage5': t, 'topic': 'tp', 'unit': 'state:xx', 'level': 'state', 'state': 'XX', 'roster': f'{t}/r.tsv', 'codes': t, 'saved_root': t, 'votes': 'legiscan-plan'})
        J('recipe-log.json', {**{str(n): f'2026-11-16T06:{n:02d}:00' for n in range(13)}, '8_stale': False})
        W('party-sweep.jsonl', ''); W('party-sweep-research.jsonl', ''); W('research.csv', 'full_name,reasoning\nAnn A,voted yes\n')
        J('legiscan/crosscheck.json', []); J('legiscan/unmapped.json', []); J('legiscan/no-line.json', [])
        W('gate-output-final.txt', 'stance-gate: 3 rows · high=0 medium=1 · evidence rows=9\n')
        W('verify-dry-run.txt', 'AUTO-PUSH: 0  UNCHANGED: 1  REVIEW: 2  RE-RESEARCH: 0  OUT-OF-SCOPE: 0\n')
        W('dry-run-1.txt', 'x\noutcomes:  3 (seated 2, doesnt-fit 1, no-stance 0)\npassages:  1 (own-words 1, local-record 0)\n')
        W('PREVIEW.md', '# preview\n'); os.utime(f'{t}/PREVIEW.md', (2e9, 2e9))
        J('desk-check.json', {'roll_calls_compared': 3, 'member_votes_compared': 121, 'differences': 0, 'odd': []})
        W('verify-apply.txt', 'AUTO-PUSH: 0  UNCHANGED: 1  REVIEW: 2  RE-RESEARCH: 0\nSUMMARY: pushed=0 reviewed=2 errors=0\n'); os.utime(f'{t}/verify-apply.txt', (1e9, 1e9))
        W('readback-1.txt', 'outcomes [{"outcome":"doesnt-fit","count":1},{"outcome":"seated","count":2}]\npassages [{"count":1}]\nreview [{"batch_id":"b","status":"pending","count":2}]\n')
        W('stage5-write-apply.txt', 'topic tp\noutcomes:  3 (seated 2, doesnt-fit 1, no-stance 0)\npassages:  1 (own-words 1, local-record 0)\n')
        J('politicians.json', [{'full_name': 'Ann A', 'politician_id': 'a'}, {'full_name': 'Hal Held', 'politician_id': 'h'}])
        for f in ('held.txt', 'moved.txt'):
            if os.path.exists(f'{t}/{f}'): os.remove(f'{t}/{f}')
    sy = lambda which, ok=True: run('standing_yes.py', which, t, ok=ok)
    good()
    p = sy('write'); assert p.returncode == 0 and 'every condition holds' in p.stdout and "runner's own message" in p.stdout, p.stdout + p.stderr
    p = sy('approve'); assert p.returncode == 0, p.stdout + p.stderr
    def broken(which, change, word, code=1):
        good(); change(); p = sy(which, ok=False)
        assert p.returncode == code and word in p.stdout, (which, word, p.returncode, p.stdout, p.stderr[-200:])
    broken('write', lambda: W('gate-output-final.txt', 'stance-gate: 3 rows · high=2 medium=0 · evidence rows=9\n'), 'step 9')
    broken('write', lambda: J('legiscan/crosscheck.json', [{'agree': False}]), 'step 7')
    broken('write', lambda: J('legiscan/unmapped.json', [{'x': 1}]), 'step 7')
    broken('write', lambda: W('party-sweep-research.jsonl', '{"x":1}\n'), 'step 10')
    broken('write', lambda: J('recipe-log.json', {**{str(n): 'x' for n in range(12)}, '8_stale': False}), 'steps not run: 12')
    broken('write', lambda: J('recipe-log.json', {**{str(n): f'2026-11-16T06:{n:02d}:00' for n in range(13)}, '8_stale': True}), 'stale')
    broken('write', lambda: J('recipe-log.json', {**{str(n): f'2026-11-16T06:{n:02d}:00' for n in range(13)}, '4': '2026-11-16T09:00:00', '8_stale': False}), 'ran after the final gate')
    broken('write', lambda: os.remove(f'{t}/desk-check.json'), 'desk-check.json is missing')
    broken('write', lambda: J('desk-check.json', {'roll_calls_compared': 3, 'member_votes_compared': 121, 'differences': 1, 'odd': []}), 'differences')
    broken('write', lambda: J('desk-check.json', {'roll_calls_compared': 3, 'member_votes_compared': 121, 'differences': 0, 'odd': ['Russo is coded twice']}), 'Russo is coded twice')
    broken('write', lambda: J('desk-check.json', {'roll_calls_compared': 1, 'member_votes_compared': 40, 'differences': 0, 'odd': []}), 'fewer than 2')
    broken('write', lambda: os.remove(f'{t}/PREVIEW.md'), 'PREVIEW.md is not written')
    broken('write', lambda: os.remove(f'{t}/recipe-log.json'), 'NO VERDICT', code=2)
    rb = lambda o, p, r: W('readback-1.txt', f'outcomes {o}\npassages [{{"count":{p}}}]\nreview {r}\n')
    O, R = '[{"outcome":"doesnt-fit","count":1},{"outcome":"seated","count":2}]', '[{"batch_id":"b","status":"pending","count":2}]'
    broken('approve', lambda: rb('[{"outcome":"seated","count":3}]', 1, R), 'read-back outcomes')
    broken('approve', lambda: rb(O, 0, R), 'read-back passages')
    broken('approve', lambda: rb(O, 1, '[{"batch_id":"b","status":"resolved","count":2}]'), 'not all pending')
    broken('approve', lambda: rb(O, 1, '[{"batch_id":"b","status":"pending","count":1}]'), 'sent 2 to review')
    broken('approve', lambda: W('verify-apply.txt', 'REVIEW: 2\nSUMMARY: pushed=0 reviewed=2 errors=1\n'), 'errors=1')
    broken('approve', lambda: os.remove(f'{t}/readback-1.txt'), 'NO VERDICT', code=2)
    broken('approve', lambda: os.utime(f'{t}/verify-apply.txt', (3e9, 3e9)), 'older than')
    broken('approve', lambda: os.remove(f'{t}/stage5-write-apply.txt'), 'NO VERDICT', code=2)
    # --- Mississippi 2026-11-18: people held out of the write. Their unreadable votes are not a reason to ask again, the
    # read-back equals what the WRITE wrote (the dry run less the held), and a row sent back for more research stays pending.
    def held_case(extra=lambda: None):
        good(); W('held.txt', 'h\n'); J('legiscan/no-line.json', [['Hal Held', 'https://x/v.pdf', 'yea', 'XX-HB-1-2025']]); extra()
    held_case(); p = sy('write'); assert p.returncode == 0 and 'belongs to a held person' in p.stdout, p.stdout + p.stderr
    held_case(lambda: J('legiscan/no-line.json', [['Hal Held', 'u', 'yea', 'b'], ['Ann A', 'u', 'yea', 'b']])); p = sy('write', ok=False); assert p.returncode == 1 and 'step 7' in p.stdout, p.stdout
    # Maryland 2026-11-18: the held people's votes are in unmapped.json, another person's is in no-line.json. The
    # message must name that person and that file, not the held people's list.
    held_case(lambda: (J('legiscan/unmapped.json', [['Hal Held', 'u', 'XX-SB-9-2013', 'yea: 0 roll calls']]), J('legiscan/no-line.json', [['Ann A', 'u', 'yea', 'XX-SB-1-2023']])))
    p = sy('write', ok=False); assert p.returncode == 1 and 'Ann A (XX-SB-1-2023, legiscan/no-line.json)' in p.stdout and 'NOT held' in p.stdout and 'Hal Held' not in p.stdout, p.stdout
    held_case(lambda: J('legiscan/unmapped.json', [{'no': 'name'}])); p = sy('write', ok=False); assert p.returncode == 1 and 'step 7' in p.stdout, 'an entry that names no one is never excused'
    held_case(lambda: J('legiscan/crosscheck.json', [{'agree': False}])); p = sy('write', ok=False); assert p.returncode == 1, 'a disagreement is never excused'
    def wrote_less(dry, wrote, back, verify='REVIEW: 2\nSUMMARY: pushed=0 reviewed=2 errors=0\n', pending=2):
        W('dry-run-1.txt', f'outcomes:  {dry} (seated {dry - 1}, doesnt-fit 1, no-stance 0)\npassages:  1 (own-words 1, local-record 0)\n')
        W('stage5-write-apply.txt', f'outcomes:  {wrote} (seated {wrote - 1}, doesnt-fit 1, no-stance 0)\n')
        rb(f'[{{"outcome":"doesnt-fit","count":1}},{{"outcome":"seated","count":{back - 1}}}]', 1, f'[{{"batch_id":"b","status":"pending","count":{pending}}}]')
        W('verify-apply.txt', verify); os.utime(f'{t}/verify-apply.txt', (1e9, 1e9))
    held_case(lambda: wrote_less(4, 3, 3)); p = sy('approve'); assert p.returncode == 0, p.stdout + p.stderr
    held_case(lambda: wrote_less(5, 3, 3)); p = sy('approve', ok=False); assert p.returncode == 1 and 'more than the people left out' in p.stdout, p.stdout
    held_case(lambda: wrote_less(4, 3, 4)); p = sy('approve', ok=False); assert p.returncode == 1 and 'not what the write wrote' in p.stdout, p.stdout
    more = 'REVIEW: 2  RE-RESEARCH: 1\nSUMMARY: pushed=0 reviewed=3 errors=0\n'
    held_case(lambda: wrote_less(4, 3, 3, more, 3)); p = sy('approve'); assert p.returncode == 0 and '1 row(s) need more research' in p.stdout, p.stdout + p.stderr
    held_case(lambda: wrote_less(4, 3, 3, more, 2)); p = sy('approve', ok=False); assert p.returncode == 1 and 'back for more research' in p.stdout, p.stdout


# --- auto_yes.py (stance-skills project 2, Task 2): one check tool, a check set per kind of draft write, a log per run.
# Each set is checked on a clean batch, then once per condition with ONE tamper: the tamper is asserted present first,
# and the run must fail on that condition and no other (spec §5.4, verification.md).
AY_COLS = 'date\tperson\tunit\tcause\tfindings\tside_a\tside_b\tfrom\n'


def ay_rulings(t):
    """The switch on, and the own-words hold retired for topic tp, as fixture files the tool is pointed at."""
    os.makedirs(t, exist_ok=True)
    open(f'{t}/switch-on.md', 'w').write('---\nid: process.draft-writes-free\nstatus: active\n---\n- body\n')
    open(f'{t}/own-words.md', 'w').write('---\nid: stage5.own-words-hold\nstatus: active\n---\n- **Ruling:** hold.\n- **Retired for `tp`** (2026-11-04): passed.\n')
    return {'STAGE5_SWITCH_FILE': f'{t}/switch-on.md', 'STAGE5_OWN_WORDS_FILE': f'{t}/own-words.md'}


def ay_switch_off(t, B):
    open(f'{t}/switch-off.md', 'w').write('---\nid: process.draft-writes-free\nstatus: replaced\n---\n- body\n')
    return {'STAGE5_SWITCH_FILE': f'{t}/switch-off.md'}


def ay_batch(t):
    """The standing-yes fixture batch (standing_yes_holds_only_when_every_condition_does), placed where a real one sits:
    <research>/stage5/write/xx-01, with what batch-write and batch-approve read besides."""
    R = f'{t}/s3-prep-tp'; S = f'{R}/stage5'; B = f'{S}/write/xx-01'
    os.makedirs(f'{B}/legiscan')
    J = lambda f, x: json.dump(x, open(f'{B}/{f}', 'w'))
    W = lambda f, x: open(f'{B}/{f}', 'w').write(x)
    J('recipe.json', {'stage5': S, 'topic': 'tp', 'unit': 'state:xx', 'level': 'state', 'state': 'XX', 'roster': f'{S}/r.tsv', 'codes': f'{S}/codes', 'saved_root': t, 'votes': 'legiscan-plan'})
    J('recipe-log.json', {**{str(n): f'2026-11-16T06:{n:02d}:00' for n in range(13)}, '8_stale': False})
    W('party-sweep.jsonl', ''); W('party-sweep-research.jsonl', '')
    W('research.csv', 'full_name,topic_key,value,reasoning,evidence_type\nAnn A,tp,3,voted yes,record\nBo B,tp,2,said so in a speech,statement\nCy C,tp,0,nothing found,blank\n')
    J('legiscan/crosscheck.json', []); J('legiscan/unmapped.json', []); J('legiscan/no-line.json', [])
    W('gate-output-final.txt', 'stance-gate: 3 rows · high=0 medium=1 · evidence rows=9\n')
    W('verify-dry-run.txt', 'AUTO-PUSH: 0  UNCHANGED: 1  REVIEW: 2  RE-RESEARCH: 0  OUT-OF-SCOPE: 0\n')
    W('dry-run-1.txt', 'x\noutcomes:  3 (seated 2, doesnt-fit 1, no-stance 0)\npassages:  1 (own-words 1, local-record 0)\n')
    W('PREVIEW.md', '# preview\n'); os.utime(f'{B}/PREVIEW.md', (2e9, 2e9))
    J('desk-check.json', {'roll_calls_compared': 3, 'member_votes_compared': 121, 'differences': 0, 'odd': []})
    W('verify-apply.txt', 'AUTO-PUSH: 0  UNCHANGED: 1  REVIEW: 2  RE-RESEARCH: 0\nSUMMARY: pushed=0 reviewed=2 errors=0\n'); os.utime(f'{B}/verify-apply.txt', (1e9, 1e9))
    W('readback-1.txt', 'outcomes [{"outcome":"doesnt-fit","count":1},{"outcome":"seated","count":2}]\npassages [{"count":1}]\nreview [{"batch_id":"b","status":"pending","count":2}]\n')
    W('stage5-write-apply.txt', 'topic tp\noutcomes:  3 (seated 2, doesnt-fit 1, no-stance 0)\npassages:  1 (own-words 1, local-record 0)\n')
    J('politicians.json', [{'full_name': 'Ann A', 'politician_id': 'a'}, {'full_name': 'Bo B', 'politician_id': 'b'}, {'full_name': 'Cy C', 'politician_id': 'c'}])
    J('season.json', {'id': 's3', 'number': 3, 'name': 'Season 3', 'status': 'draft'})
    W('pids-write.txt', 'a\nb\nc\n')
    W('evidence.csv', 'full_name,topic_key,source_url,snippet,snippet_index\nAnn A,tp,https://x/1,voted yes,1\n')
    os.makedirs(f'{S}/codes')
    for pid in ('a', 'b', 'c', 'z'): json.dump({'politician_id': pid, 'topic_key': 'tp', 'outcome': 'seated', 'value': 3}, open(f'{S}/codes/{pid}.json', 'w'))
    open(f'{S}/early-check-xx1.md', 'w').write("# Stage 5 early check — tp (state:xx)\n\n**Continue.** Doesn't fit is 1 of 10 people with on-topic evidence (10%); no theme is over 1 in 10.\n")
    # a held person who is NOT in this batch, a closed bill split of a person who is, an open one of another person,
    # and an open item of another kind naming a person in the batch: none of them holds anyone here
    open(f'{S}/one-person-cases.tsv', 'w').write(AY_COLS + '2026-12-01\tq\txx\tyes-both-sides-of-middle\tf1\t2|x\t4|y\tbill_table\n')
    item = lambda id_, kind, people, closed=None: json.dumps({'id': id_, 'kind': kind, 'topic': 'tp', 'unit': 'xx', 'blocks': 'step', 'what': 'w',
                                                              'answer_with': 'x', 'people': people, 'bills': ['XX-HB-1'], 'at': '2026-12-12T00:00:00Z', 'closed': closed})
    open(f'{R}/waiting.jsonl', 'w').write('\n'.join([item('bill-split.tp.xx.hb1', 'bill-split', ['a']), item('bill-split.tp.xx.hb2', 'bill-split', ['z']),
                                                    item('fault.tp.xx.f', 'fault', ['a']),
                                                    item('bill-split.tp.xx.hb1', 'bill-split', ['a'], {'at': '2026-12-12T01:00:00Z', 'by': 'reader', 'how': 'split read'})]) + '\n')
    return B, ay_rulings(t)


def ay_summary(t):
    """A position-summary batch, <stage5>/summaries/sw-01, as summary-write.ts leaves it after a --check-db run."""
    S = f'{t}/s3-prep-tp/stage5'; B = f'{S}/summaries/sw-01'
    os.makedirs(f'{B}/claude-checks'); os.makedirs(f'{S}/codes')
    rows = []
    for pid, out in (('p1', 'seated'), ('p2', 'doesnt-fit')):
        open(f'{S}/codes/{pid}.json', 'w').write(json.dumps({'outcome': out, 'value': 3 if out == 'seated' else None}))
        rows.append({'politician_id': pid, 'topic_key': 'tp', 'text': f'{pid} said one thing [1].', 'sha256': f'h-{pid}', 'sources': ['https://x/1'], 'cites': [['f1']],
                     'code_outcome': out, 'code_value': 3 if out == 'seated' else None, 'code_sha256': hashlib.sha256(open(f'{S}/codes/{pid}.json', 'rb').read()).hexdigest()})
        for n in (1, 2):
            json.dump({'politician_id': pid, 'topic_key': 'tp', 'text_sha256': f'h-{pid}', 'family': 'claude',
                       'sentences': [{'index': 0, 'verdict': 'pass', 'reason': 'ok'}], 'verdict': 'pass'}, open(f'{B}/claude-checks/{pid}.{n}.json', 'w'))
    open(f'{B}/summaries.jsonl', 'w').write(''.join(json.dumps(r) + '\n' for r in rows))
    open(f'{B}/PREVIEW.md', 'w').write('# Position summaries to write: tp\n\n2 of 2 passed every check. All-pass rate 100%.\n')
    open(f'{B}/held.md', 'w').write('# Held and failed summaries: tp\n\n0 of 2.\n')
    open(f'{B}/check-db-1.txt', 'w').write('passed 2, held 0, failed 0, withheld 0 (checks disagree: one-person cases, not shown); all-pass rate 100%\n'
                                          'would update 1: p1\nwould create blank rows for 1: p2\ncheck-db: rolled back; nothing written to the database.\n')
    for f in [f'{B}/summaries.jsonl', *glob.glob(f'{B}/claude-checks/*.json')]: os.utime(f, (1.5e9, 1.5e9))
    os.utime(f'{B}/check-db-1.txt', (1.6e9, 1.6e9))
    return B, ay_rulings(t)


def ay_source(t):
    """A research-stances batch built with --season draft, after its gate, verifier dry run and audit."""
    B = f'{t}/stance-research/2026-12-12-tp'; os.makedirs(B)
    json.dump({'id': 's3', 'number': 3, 'name': 'Season 3', 'status': 'draft'}, open(f'{B}/season.json', 'w'))
    open(f'{B}/gate-output-final.txt', 'w').write('stance-gate: 3 rows · high=0 medium=1 · evidence rows=9\n')
    open(f'{B}/verify-dry-run.txt', 'w').write('mode: review-all (default)\nAUTO-PUSH: 0  UNCHANGED: 1  REVIEW: 2  RE-RESEARCH: 0  OUT-OF-SCOPE: 0  REFRESH: 0\n'
                                               '  REVIEW      Ann A\ttp\tvalue=3\tverified=1\n\n(dry-run — pass --apply to write answers/context/evidence and review-queue rows)\n')
    open(f'{B}/audit-output.txt', 'w').write('OK: all 2 valued row(s) name an instrument, act or vote.\nReminder: this is a lexical floor.\n')
    return B, ay_rulings(t)


def ay(which, B, *extra, env=None): return run('auto_yes.py', 'check', which, B, *extra, ok=False, env=env)
def ay_log(B, which): return json.load(open(f'{B}/auto-yes-{which}.json'))


def ay_clean(name, which, build, more=lambda t, B, log: None):
    def f(t):
        B, env = build(t); p = ay(which, B, env=env)
        assert p.returncode == 0 and 'every condition holds' in p.stdout, (p.returncode, p.stdout, p.stderr[-600:])
        log = ay_log(B, which)
        assert log['ok'] is True and log['set'] == which and log['version'] == 1 and log['ruling'] == 'process.draft-writes-free', log
        assert [c['name'] for c in log['conditions']][0] == 'switch' and all(c['held'] for c in log['conditions']), log['conditions']
        assert all(c['examined'] > 0 for c in log['conditions']), [(c['name'], c['examined']) for c in log['conditions']]
        assert all(re.fullmatch(r'[0-9a-f]{64}|absent', v) for v in log['files'].values()) and log['files'], log['files']
        more(t, B, log)
        os.remove(f'{B}/auto-yes-{which}.json'); p = ay(which, B, '--no-log', env=env)
        assert p.returncode == 0 and not os.path.exists(f'{B}/auto-yes-{which}.json'), '--no-log writes no log'
    f.__name__ = name; CHECKS.append(f)


def ay_tamper(name, which, build, cond, tamper, present):
    """One tamper; it must be in the file before the run, and the run must fail on `cond` and on no other condition."""
    def f(t):
        B, env = build(t); more = tamper(t, B); env = {**env, **(more if isinstance(more, dict) else {})}
        assert present(t, B), f'{name}: the tamper is not in place, so this control would prove nothing'
        p = ay(which, B, env=env)
        assert p.returncode == 1 and 'do NOT hold' in p.stdout, (p.returncode, p.stdout, p.stderr[-600:])
        log = ay_log(B, which)
        assert log['ok'] is False and [c['name'] for c in log['conditions'] if not c['held']] == [cond], (cond, log['conditions'])
        assert f'- {cond}:' in p.stdout, p.stdout
    f.__name__ = name; CHECKS.append(f)


@check
def auto_yes_verify_log_refuses_a_log_that_skips_the_sets_own_files(t):
    """Final review 2026-12-15: a hand-written log whose conditions all say held and which hashed one unrelated file
    passed verify_log. Each set's log must hash the files that set rests on (REQUIRED). Control: the real log passes."""
    sys.path.insert(0, TOOLS)
    import importlib; a = importlib.import_module('auto_yes'); importlib.reload(a); sys.path.remove(TOOLS)
    B, env = ay_batch(t); old = {k: os.environ.get(k) for k in env}; os.environ.update(env)
    try:
        for which in ('batch-write', 'batch-approve'):
            p = ay(which, B, env=env); assert p.returncode == 0, (which, p.stdout[-400:])
            L = f'{B}/auto-yes-{which}.json'; assert a.verify_log(L, which) == [], (which, a.verify_log(L, which))
            log = json.load(open(L)); open(f'{B}/unrelated.txt', 'w').write('u\n')
            forged = {**log, 'files': {'unrelated.txt': a.sha256(f'{B}/unrelated.txt')}, 'globs': {}}
            assert 'unrelated.txt' in forged['files'] and len(forged['files']) == 1, 'the forgery is in place'
            json.dump(forged, open(L, 'w')); bad = a.verify_log(L, which)
            assert any('does not hash research.csv' in x for x in bad), (which, bad)
            if which == 'batch-approve': assert any('approve-skip.txt' in x for x in bad) and any('readback-*.txt' in x for x in bad), bad
            missing = dict(log['files']); missing.pop('season.json'); json.dump({**log, 'files': missing}, open(L, 'w'))
            assert [x for x in a.verify_log(L, which)] == [f'the log does not hash season.json, which every {which} check reads'], a.verify_log(L, which)
    finally:
        for k, v in old.items():
            if v is None: os.environ.pop(k, None)
            else: os.environ[k] = v


def ay_w(path, text): open(path, 'w').write(text)
def ay_has(path, text): return os.path.exists(path) and text in open(path).read()


def _ay_write_files(t, B, log):
    f = log['files']
    for k in ('PREVIEW.md', 'pids-write.txt', 'season.json', 'desk-check.json', 'recipe-log.json', '../../early-check-xx1.md',
              '../../one-person-cases.tsv', '../../../waiting.jsonl'):
        assert k in f, (k, sorted(f))
    assert f['../../one-person-released.tsv'] == 'absent' and f['held.txt'] == 'absent', 'a file the check relied on being absent is logged as absent'
    assert f['PREVIEW.md'] == hashlib.sha256(open(f'{B}/PREVIEW.md', 'rb').read()).hexdigest()
    held = next(c for c in log['conditions'] if c['name'] == 'no-held-person'); assert held['examined'] == 3, held
    assert f['evidence.csv'] != 'absent' and f['stances.csv'] == 'absent' and f['legiscan/no-line.json'] != 'absent', 'the write\'s own inputs are hashed too'
    assert f['politicians-before-held.json'] == 'absent', 'a file held_names relied on being absent'
    assert log['globs'] == {'../../early-check*.md': ['../../early-check-xx1.md'],
                            '../../codes/*.json': [f'../../codes/{p}.json' for p in ('a', 'b', 'c', 'z')]}, log['globs']
    assert '../../codes/z.json' in f, 'the write parses every code file, not only those of the ids it writes'
    assert log['rulings'] == {'switch': os.path.abspath(f'{t}/switch-on.md'), 'own_words': None}, log['rulings']


ay_clean('auto_yes_batch_write_holds_on_a_clean_batch_and_logs_hashes', 'batch-write', ay_batch, _ay_write_files)
ay_tamper('auto_yes_batch_write_fails_a_held_person_in_pids', 'batch-write', ay_batch, 'no-held-person',
          lambda t, B: open(f'{t}/s3-prep-tp/stage5/one-person-cases.tsv', 'a').write('2026-12-12\tb\txx\tcoders-disagree\tf2\t2|x\t4|y\tcoder\n'),
          lambda t, B: ay_has(f'{t}/s3-prep-tp/stage5/one-person-cases.tsv', '\tb\txx\tcoders-disagree') and 'b' in open(f'{B}/pids-write.txt').read().split())
ay_tamper('auto_yes_batch_write_fails_a_person_in_an_open_bill_split', 'batch-write', ay_batch, 'no-held-person',
          lambda t, B: open(f'{t}/s3-prep-tp/waiting.jsonl', 'a').write(json.dumps({'id': 'bill-split.tp.xx.hb9', 'kind': 'bill-split', 'topic': 'tp', 'unit': 'xx',
                                                                                  'people': ['c'], 'bills': ['XX-HB-9'], 'closed': None}) + '\n'),
          lambda t, B: ay_has(f'{t}/s3-prep-tp/waiting.jsonl', '"people": ["c"]'))
ay_tamper('auto_yes_batch_write_fails_an_open_season', 'batch-write', ay_batch, 'draft-season',
          lambda t, B: json.dump({'id': 's2', 'number': 2, 'status': 'open'}, open(f'{B}/season.json', 'w')),
          lambda t, B: json.load(open(f'{B}/season.json'))['status'] == 'open')
ay_tamper('auto_yes_batch_write_fails_no_early_check', 'batch-write', ay_batch, 'early-check-passed',
          lambda t, B: os.remove(f'{t}/s3-prep-tp/stage5/early-check-xx1.md'),
          lambda t, B: not glob.glob(f'{t}/s3-prep-tp/stage5/early-check*.md'))
ay_tamper('auto_yes_batch_write_fails_an_early_check_that_says_stop', 'batch-write', ay_batch, 'early-check-passed',
          lambda t, B: ay_w(f'{t}/s3-prep-tp/stage5/early-check-xx1.md', '# Stage 5 early check\n\n**STOP — ask whether to fix the rungs first.** doesn\'t fit is 4 of 10.\n'),
          lambda t, B: ay_has(f'{t}/s3-prep-tp/stage5/early-check-xx1.md', '**STOP'))
ay_tamper('auto_yes_batch_write_fails_a_desk_check_with_odd_lines', 'batch-write', ay_batch, 'desk-check',
          lambda t, B: json.dump({'roll_calls_compared': 3, 'member_votes_compared': 121, 'differences': 0, 'odd': ['Russo is coded twice']}, open(f'{B}/desk-check.json', 'w')),
          lambda t, B: json.load(open(f'{B}/desk-check.json'))['odd'] == ['Russo is coded twice'])
ay_tamper('auto_yes_batch_write_fails_a_gate_high_in_the_recipe', 'batch-write', ay_batch, 'recipe-checks',
          lambda t, B: (ay_w(f'{B}/gate-output-final.txt', 'stance-gate: 3 rows · high=2 medium=0 · evidence rows=9\n'), os.utime(f'{B}/gate-output-final.txt', (1.9e9, 1.9e9))),
          lambda t, B: ay_has(f'{B}/gate-output-final.txt', 'high=2'))
def _ay_federal(t, B, cross=None, unmapped=None):
    """Make the fixture a federal batch (step 7 reads federal/ and LegiScan's lists both)."""
    c = json.load(open(f'{B}/recipe.json')); c['votes'] = 'federal'; json.dump(c, open(f'{B}/recipe.json', 'w'))
    os.makedirs(f'{B}/federal', exist_ok=True)
    json.dump({'table': {'agree': 4, 'disagree': []}}, open(f'{B}/federal/crosscheck.json', 'w')); json.dump([], open(f'{B}/federal/unmapped.json', 'w'))
    if cross is not None: json.dump(cross, open(f'{B}/legiscan/crosscheck.json', 'w'))
    if unmapped is not None: json.dump(unmapped, open(f'{B}/legiscan/unmapped.json', 'w'))


def _ay_gap(t, B):
    """A held person's unmapped vote reaches step 7's held-person fallback; a cited LegiScan roll call the datasets on
    disk do not hold must still fail it (gap_stop), with the datasets settings the desk passes."""
    open(f'{B}/held.txt', 'w').write('b\n'); open(f'{B}/pids-write.txt', 'w').write('a\nc\n')   # drop_held.py took b out
    json.dump([['Bo B', 'Rep', 'XX', 'XX-HB-1']], open(f'{B}/legiscan/unmapped.json', 'w'))
    ds = f'{t}/ds/XX-1/XX/s1'; os.makedirs(f'{ds}/bill'); os.makedirs(f'{ds}/vote')
    json.dump({'bill': {'bill_number': 'HB1', 'session': {'year_start': 2025, 'year_end': 2026, 'special': 0}}}, open(f'{ds}/bill/HB1.json', 'w'))
    open(f'{B}/evidence.csv', 'a').write('Ann A,tp,https://legiscan.com/XX/rollcall/HB9/id/111,"LegiScan XX 2013 HB9, roll call 111 (House, 2013-04-17, ""x""): Ann A voted Yea.",2\n')
    return {'LEGISCAN_DATASETS': f'{t}/ds', 'LEGISCAN_DATASET_STATES': 'XX'}


# step 7's held-person fallback forgave every stop once no unheld person had an unmapped vote: a federal LegiScan
# cross-check disagreement, a federal LegiScan unmapped vote and a datasets-on-disk gap each passed (final review 2026-12-15)
ay_tamper('auto_yes_batch_write_fails_a_federal_legiscan_disagreement', 'batch-write', ay_batch, 'recipe-checks',
          lambda t, B: _ay_federal(t, B, cross=[{'agree': False, 'name': 'Ann A'}]),
          lambda t, B: '"agree": false' in open(f'{B}/legiscan/crosscheck.json').read())
ay_tamper('auto_yes_batch_write_fails_an_unheld_federal_legiscan_unmapped_vote', 'batch-write', ay_batch, 'recipe-checks',
          lambda t, B: _ay_federal(t, B, unmapped=[['Ann A', 'Rep', 'XX', 'XX-HB-1']]),
          lambda t, B: 'Ann A' in open(f'{B}/legiscan/unmapped.json').read())
ay_tamper('auto_yes_batch_write_fails_a_page_the_datasets_on_disk_lack', 'batch-write', ay_batch, 'recipe-checks', _ay_gap,
          lambda t, B: '/id/111' in open(f'{B}/evidence.csv').read() and os.path.isdir(f'{t}/ds/XX-1'))
ay_tamper('auto_yes_batch_write_fails_switch_off', 'batch-write', ay_batch, 'switch', ay_switch_off,
          lambda t, B: ay_has(f'{t}/switch-off.md', 'status: replaced'))

ay_clean('auto_yes_batch_approve_holds_on_a_clean_batch', 'batch-approve', ay_batch)
ay_tamper('auto_yes_batch_approve_fails_an_own_words_seat_before_blind_check', 'batch-approve', ay_batch, 'own-words-skipped-unless-blind-check-passed',
          lambda t, B: ay_w(f'{t}/own-words.md', '---\nid: stage5.own-words-hold\nstatus: active\n---\n- **Ruling:** hold.\n- **Retired for `other-topic`** (2026-11-04).\n'),
          lambda t, B: '`tp`' not in open(f'{t}/own-words.md').read() and ay_has(f'{B}/research.csv', ',statement'))
ay_tamper('auto_yes_batch_approve_fails_a_read_back_unlike_the_write', 'batch-approve', ay_batch, 'write-and-readback',
          lambda t, B: ay_w(f'{B}/readback-1.txt', 'outcomes [{"outcome":"seated","count":3}]\npassages [{"count":1}]\nreview [{"batch_id":"b","status":"pending","count":2}]\n'),
          lambda t, B: ay_has(f'{B}/readback-1.txt', '"seated","count":3'))
ay_tamper('auto_yes_batch_approve_fails_an_open_season', 'batch-approve', ay_batch, 'draft-season',
          lambda t, B: os.remove(f'{B}/season.json'), lambda t, B: not os.path.exists(f'{B}/season.json'))
ay_tamper('auto_yes_batch_approve_fails_switch_off', 'batch-approve', ay_batch, 'switch', ay_switch_off,
          lambda t, B: ay_has(f'{t}/switch-off.md', 'status: replaced'))

ay_clean('auto_yes_summary_write_holds_on_a_clean_batch', 'summary-write', ay_summary)
ay_tamper('auto_yes_summary_write_fails_check_db_older_than_assemble', 'summary-write', ay_summary, 'check-db-after-assemble',
          lambda t, B: os.utime(f'{B}/summaries.jsonl', (1.7e9, 1.7e9)),
          lambda t, B: os.path.getmtime(f'{B}/summaries.jsonl') > os.path.getmtime(f'{B}/check-db-1.txt'))
ay_tamper('auto_yes_summary_write_fails_a_missing_second_check', 'summary-write', ay_summary, 'two-claude-checks',
          lambda t, B: os.remove(f'{B}/claude-checks/p1.2.json'),
          lambda t, B: not os.path.exists(f'{B}/claude-checks/p1.2.json') and os.path.exists(f'{B}/claude-checks/p1.1.json'))
ay_tamper('auto_yes_summary_write_fails_counts_unlike_the_preview', 'summary-write', ay_summary, 'check-db-counts-match-preview',
          lambda t, B: ay_w(f'{B}/PREVIEW.md', '# Position summaries to write: tp\n\n1 of 2 passed every check.\n'),
          lambda t, B: ay_has(f'{B}/PREVIEW.md', '1 of 2 passed'))
ay_tamper('auto_yes_summary_write_fails_a_code_changed_since_check', 'summary-write', ay_summary, 'code-unchanged-since-check',
          lambda t, B: ay_w(f'{t}/s3-prep-tp/stage5/codes/p1.json', json.dumps({'outcome': 'seated', 'value': 4})),
          lambda t, B: ay_has(f'{t}/s3-prep-tp/stage5/codes/p1.json', '"value": 4'))
ay_tamper('auto_yes_summary_write_fails_switch_off', 'summary-write', ay_summary, 'switch', ay_switch_off,
          lambda t, B: ay_has(f'{t}/switch-off.md', 'status: replaced'))

ay_clean('auto_yes_source_batch_holds_on_a_clean_batch', 'source-batch', ay_source)
ay_tamper('auto_yes_source_batch_fails_a_gate_failure', 'source-batch', ay_source, 'stance-gate',
          lambda t, B: ay_w(f'{B}/gate-output-final.txt', 'stance-gate: 3 rows · high=1 medium=1 · evidence rows=9\n'),
          lambda t, B: ay_has(f'{B}/gate-output-final.txt', 'high=1'))
ay_tamper('auto_yes_source_batch_fails_a_verifier_re_research', 'source-batch', ay_source, 'verifier-dry-run',
          lambda t, B: ay_w(f'{B}/verify-dry-run.txt', open(f'{B}/verify-dry-run.txt').read().replace('RE-RESEARCH: 0', 'RE-RESEARCH: 1')),
          lambda t, B: ay_has(f'{B}/verify-dry-run.txt', 'RE-RESEARCH: 1'))
ay_tamper('auto_yes_source_batch_fails_an_audit_failure', 'source-batch', ay_source, 'audit-chair-evidence',
          lambda t, B: ay_w(f'{B}/audit-output.txt', 'FAIL: 1 of 2 row(s) seat a chair on reasoning that names no instrument, act or vote.\n'),
          lambda t, B: ay_has(f'{B}/audit-output.txt', 'FAIL: 1 of 2'))
ay_tamper('auto_yes_source_batch_fails_an_open_season', 'source-batch', ay_source, 'draft-season',
          lambda t, B: json.dump({'id': 's2', 'number': 2, 'status': 'open'}, open(f'{B}/season.json', 'w')),
          lambda t, B: json.load(open(f'{B}/season.json'))['status'] == 'open')
ay_tamper('auto_yes_source_batch_fails_switch_off', 'source-batch', ay_source, 'switch', ay_switch_off,
          lambda t, B: ay_has(f'{t}/switch-off.md', 'status: replaced'))


@check
def auto_yes_batch_approve_holds_with_own_words_seats_named_to_skip(t):
    """Before the topic's blind check passes, the automatic approval may run only when every own-words seat is left
    pending (approve-skip.txt, passed to approve-batch.ts as --skip). One seat not named still fails."""
    B, env = ay_batch(t)
    open(f'{t}/own-words.md', 'w').write('---\nid: stage5.own-words-hold\nstatus: active\n---\n- **Ruling:** hold.\n')
    open(f'{B}/approve-skip.txt', 'w').write('Bo B\n')
    p = ay('batch-approve', B, env=env); assert p.returncode == 0, p.stdout + p.stderr
    assert ay_log(B, 'batch-approve')['files']['approve-skip.txt'] != 'absent'
    open(f'{B}/approve-skip.txt', 'w').write('Ann A\n')
    p = ay('batch-approve', B, env=env); assert p.returncode == 1 and 'Bo B' in p.stdout, p.stdout


@check
def auto_yes_gives_no_verdict_on_an_empty_batch(t):
    """Review Focus 3: a check that examined nothing must not pass. An empty folder gives no verdict in every set, and no
    log; so does a read-back with zero rows on a write of zero rows (a condition that would hold having read nothing)."""
    env = ay_rulings(t); os.makedirs(f'{t}/empty')
    for which in ('batch-write', 'batch-approve', 'summary-write', 'source-batch'):
        p = ay(which, f'{t}/empty', '--stage5', f'{t}/empty', env=env)
        assert p.returncode == 2 and 'NO VERDICT' in p.stdout, (which, p.returncode, p.stdout, p.stderr[-400:])
        assert os.listdir(f'{t}/empty') == [], (which, os.listdir(f'{t}/empty'))
    B, env = ay_batch(f'{t}/zero')
    open(f'{B}/dry-run-1.txt', 'w').write('outcomes:  0 (seated 0, doesnt-fit 0, no-stance 0)\npassages:  0 (own-words 0, local-record 0)\n')
    open(f'{B}/stage5-write-apply.txt', 'w').write('outcomes:  0 (seated 0, doesnt-fit 0, no-stance 0)\n')
    open(f'{B}/verify-apply.txt', 'w').write('REVIEW: 0  RE-RESEARCH: 0\nSUMMARY: pushed=0 reviewed=0 errors=0\n'); os.utime(f'{B}/verify-apply.txt', (1e9, 1e9))
    open(f'{B}/readback-1.txt', 'w').write('outcomes []\npassages []\nreview []\n')
    p = ay('batch-approve', B, env=env)
    assert p.returncode == 2 and 'write-and-readback' in p.stdout and 'examined nothing' in p.stdout, (p.returncode, p.stdout)
    assert not os.path.exists(f'{B}/auto-yes-batch-approve.json'), 'no verdict, no log'
    p = ay('summary-write', f'{t}/nope', env=env); assert p.returncode == 2, p.stdout
    p = run('auto_yes.py', 'check', 'batch-everything', B, ok=False); assert p.returncode == 2 and 'auto_yes.py check batch-write|' in p.stdout, p.stdout


@check
def auto_yes_own_words_override_is_ignored_outside_test_mode(t):
    """STAGE5_OWN_WORDS_FILE can retire the own-words hold for a topic; outside test mode (STAGE5_TEST=1) it is ignored,
    the repo's ruling is read (topic tp is not retired there), the detail says so and the log names the real file."""
    B, env = ay_batch(t)
    p = ay('batch-approve', B, env={**env, 'STAGE5_TEST': ''})
    log = ay_log(B, 'batch-approve'); ow = next(c for c in log['conditions'] if c['name'] == 'own-words-skipped-unless-blind-check-passed')
    # (a tool copy run with --tools has no repo ruling beside it: there the real file reads as missing, still not retired)
    assert not ow['held'] and 'ignored outside test mode' in ow['detail'] and ('not retired for tp' in ow['detail'] or TOOLS != HERE), ow
    real = os.path.normpath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'rulings', 'stage5.own-words-hold.md'))
    if TOOLS == HERE: assert log['rulings']['own_words'] == real, log['rulings']
    sw = next(c for c in log['conditions'] if c['name'] == 'switch'); assert 'ignored outside test mode' in sw['detail'], sw
    assert p.returncode == 1, p.stdout


@check
def switch_override_is_ignored_outside_test_mode(t):
    """STAGE5_SWITCH_FILE turns every automatic write on or off; it is honoured only in test mode (STAGE5_TEST=1).
    Outside it, the real ruling is read, whatever the override says, and `why` says the override was ignored."""
    sys.path.insert(0, TOOLS)
    import importlib; sw = importlib.import_module('_switch'); importlib.reload(sw)
    sys.path.remove(TOOLS)
    os.makedirs(t); off = f'{t}/off.md'; open(off, 'w').write('---\nstatus: replaced\n---\n')
    old = {k: os.environ.get(k) for k in ('STAGE5_SWITCH_FILE', 'STAGE5_TEST')}
    try:
        os.environ['STAGE5_SWITCH_FILE'] = off
        ok, why = sw.draft_writes_free(); assert not ok and 'replaced' in why, (ok, why)
        os.environ['STAGE5_TEST'] = ''
        path, note = sw.ruling_path(); assert path == os.path.join(sw._REPO, sw.RULING) and 'ignored' in note, (path, note)
        ok, why = sw.draft_writes_free()
        real = open(path).read().split('---')[1] if os.path.exists(path) else ''
        assert ok == bool(re.search(r'^status:\s*active\s*$', real, re.M)) and 'replaced' not in why and 'ignored outside test mode' in why, (ok, why)
    finally:
        for k, v in old.items():
            if v is None: os.environ.pop(k, None)
            else: os.environ[k] = v


@check
def standing_yes_alias_keeps_its_exit_codes(t):
    """standing_yes.py is now an alias for auto_yes.py's two old conditions: the same CLI, exit codes and messages,
    and none of the new conditions (no switch, season or early check needed)."""
    B, _ = ay_batch(t)
    for f in ('season.json', 'pids-write.txt'): os.remove(f'{B}/{f}')
    p = run('standing_yes.py', 'write', B, ok=False)
    assert p.returncode == 0 and 'standing yes (write): every condition holds' in p.stdout and "runner's own message" in p.stdout, p.stdout + p.stderr
    p = run('standing_yes.py', 'approve', B, ok=False); assert p.returncode == 0, p.stdout + p.stderr
    json.dump({'roll_calls_compared': 3, 'member_votes_compared': 121, 'differences': 0, 'odd': ['Russo is coded twice']}, open(f'{B}/desk-check.json', 'w'))
    p = run('standing_yes.py', 'write', B, ok=False)
    assert p.returncode == 1 and 'do NOT hold. Ask the runner; do not write.' in p.stdout and 'Russo is coded twice' in p.stdout, p.stdout
    os.remove(f'{B}/recipe-log.json')
    p = run('standing_yes.py', 'write', B, ok=False); assert p.returncode == 2 and 'standing yes: NO VERDICT. recipe-log.json is missing. Ask the runner.' in p.stdout, p.stdout
    p = run('standing_yes.py', 'nope', B, ok=False); assert p.returncode == 2 and 'standing_yes.py write|approve' in p.stdout, p.stdout
    assert len(open(os.path.join(TOOLS, 'standing_yes.py')).read().splitlines()) <= 12, 'the alias stays an alias'


@check
def verify_log_refuses_a_changed_file_another_set_and_a_failed_condition(t):
    """verify_log is what a write's --auto runs: a log is usable only for its own set, with every condition held, every
    hashed file unchanged (and every file it relied on being absent still absent), and the switch still on."""
    B, env = ay_batch(t)
    p = ay('batch-write', B, env=env); assert p.returncode == 0, p.stdout + p.stderr
    sys.path.insert(0, TOOLS)
    import importlib; a = importlib.import_module('auto_yes'); importlib.reload(a)
    sys.path.remove(TOOLS)
    L = f'{B}/auto-yes-batch-write.json'
    old = os.environ.get('STAGE5_SWITCH_FILE')
    try:
        os.environ['STAGE5_SWITCH_FILE'] = env['STAGE5_SWITCH_FILE']
        assert a.verify_log(L, 'batch-write') == [], a.verify_log(L, 'batch-write')
        assert any('not \'batch-approve\'' in x for x in a.verify_log(L, 'batch-approve')), a.verify_log(L, 'batch-approve')
        keep = open(f'{B}/PREVIEW.md').read(); open(f'{B}/PREVIEW.md', 'a').write('edited\n')
        assert a.verify_log(L, 'batch-write') == ['PREVIEW.md changed since the check'], a.verify_log(L, 'batch-write')
        open(f'{B}/PREVIEW.md', 'w').write(keep); assert a.verify_log(L, 'batch-write') == []
        open(f'{B}/held.txt', 'w').write('a\n')
        assert a.verify_log(L, 'batch-write') == ['held.txt appeared since the check'], a.verify_log(L, 'batch-write')
        os.remove(f'{B}/held.txt')
        os.remove(f'{t}/s3-prep-tp/stage5/early-check-xx1.md')
        assert a.verify_log(L, 'batch-write') == ['../../early-check-xx1.md is gone since the check',
                                                  'the files matching ../../early-check*.md changed since the check; gone: ../../early-check-xx1.md'], a.verify_log(L, 'batch-write')
        os.environ['STAGE5_SWITCH_FILE'] = ay_switch_off(t, B)['STAGE5_SWITCH_FILE']
        assert any('switch is off' in x for x in a.verify_log(L, 'batch-write')), 'Review Focus 2: the switch off after the check'
        os.environ['STAGE5_SWITCH_FILE'] = env['STAGE5_SWITCH_FILE']
        p = ay('batch-write', B, env=env); assert p.returncode == 1, p.stdout
        v = a.verify_log(L, 'batch-write'); assert 'condition early-check-passed did not hold' in v and 'the log is not ok' in v, v
        # Review Focus 1, by pattern: a file a condition's search would now find makes the log stale
        open(f'{t}/s3-prep-tp/stage5/early-check-xx1.md', 'w').write('**Continue.**\n')
        p = ay('batch-write', B, env=env); assert p.returncode == 0, p.stdout
        assert a.verify_log(L, 'batch-write') == [], a.verify_log(L, 'batch-write')
        open(f'{t}/s3-prep-tp/stage5/early-check-xx2.md', 'w').write('**STOP — ask whether to fix the rungs first.**\n')
        v = a.verify_log(L, 'batch-write'); assert v == ['the files matching ../../early-check*.md changed since the check; new: ../../early-check-xx2.md'], v
        os.remove(f'{t}/s3-prep-tp/stage5/early-check-xx2.md')
        # an input only the write reads (verify-stance-research.ts --dir reads evidence.csv) is hashed too
        open(f'{B}/evidence.csv', 'a').write('Bo B,tp,https://x/2,said so,1\n')
        assert a.verify_log(L, 'batch-write') == ['evidence.csv changed since the check'], a.verify_log(L, 'batch-write')
        # a log that leaves a condition out is refused, even with every listed condition held
        p = ay('batch-write', B, env=env); assert p.returncode == 0, p.stdout
        lg = json.load(open(L)); lg['conditions'] = [c for c in lg['conditions'] if c['name'] != 'no-held-person']; json.dump(lg, open(L, 'w'))
        v = a.verify_log(L, 'batch-write'); assert len(v) == 1 and 'not every condition of batch-write' in v[0], v
        # batch-approve: a new read-back after the check
        A = f'{B}/auto-yes-batch-approve.json'
        p = ay('batch-approve', B, env=env); assert p.returncode == 0, p.stdout + p.stderr
        assert a.verify_log(A, 'batch-approve') == [], a.verify_log(A, 'batch-approve')
        shutil.copy(f'{B}/readback-1.txt', f'{B}/readback-2.txt')
        v = a.verify_log(A, 'batch-approve'); assert v == ['the files matching readback-*.txt changed since the check; new: readback-2.txt'], v
        # every code file the write reads: another person's code edited, or a new code file, stales the log
        p = ay('batch-write', B, env=env); assert p.returncode == 0, p.stdout
        S5 = f'{t}/s3-prep-tp/stage5'; keep = open(f'{S5}/codes/z.json').read()
        open(f'{S5}/codes/z.json', 'w').write(keep.replace('"value": 3', '"value": 5'))
        assert a.verify_log(L, 'batch-write') == ['../../codes/z.json changed since the check'], a.verify_log(L, 'batch-write')
        open(f'{S5}/codes/z.json', 'w').write(keep); open(f'{S5}/codes/y.json', 'w').write('{}')
        v = a.verify_log(L, 'batch-write'); assert v == ['the files matching ../../codes/*.json changed since the check; new: ../../codes/y.json'], v
        os.remove(f'{S5}/codes/y.json'); assert a.verify_log(L, 'batch-write') == []
        # a malformed condition entry is refused, not raised
        lg = json.load(open(L)); lg['conditions'].append('held'); json.dump(lg, open(L, 'w'))
        v = a.verify_log(L, 'batch-write'); assert any('not an object' in x for x in v), v
        # outside test mode, a log made from fixture ruling files is refused
        p = ay('batch-approve', B, env=env); assert p.returncode == 0, p.stdout
        os.environ['STAGE5_TEST'] = ''
        try:
            v = a.verify_log(A, 'batch-approve')
            assert any('read the switch from' in x for x in v) and any('read the own-words hold from' in x for x in v), v
        finally: os.environ['STAGE5_TEST'] = '1'
        open(L, 'w').write('{not json'); assert 'cannot be read' in a.verify_log(L, 'batch-write')[0]
    finally:
        if old is None: os.environ.pop('STAGE5_SWITCH_FILE', None)
        else: os.environ['STAGE5_SWITCH_FILE'] = old


@check
def bill_table_votes_names_a_rung_bill_with_no_roll_call_on_disk(t):
    """Maryland 2026-11-18: 20 people held at the write, and a second batch, for votes on a 2013 bill older than the
    roll calls on disk. `votes` (and `questions`, which runs it) lists such a bill at set-up. A no-rung bill, a gated
    vote, a sponsorship and another state's bill are not listed; no dataset, or no vote examined, is no verdict."""
    S = f'{t}/store'; os.makedirs(f'{S}/findings'); D = f'{t}/legiscan/ds'
    def bill(folder, name, y0, y1, votes):
        d = f'{D}/{folder}/XX/s/bill'; os.makedirs(d, exist_ok=True)
        json.dump({'bill': {'session': {'year_start': y0, 'year_end': y1, 'special': 0}, 'votes': [{'roll_call_id': 1}] * votes}}, open(f'{d}/{name}.json', 'w'))
    bill('XX-1', 'HB0001', 2025, 2026, 1); bill('XX-1', 'HB2', 2025, 2026, 0); bill('XX-1', 'HB4', 2025, 2026, 1)
    def person(pid, *acts):
        json.dump({'politician_id': pid, 'findings': [{'id': f'{pid}{i}', 'kind': 'record', 'topic_keys': ['tp'], 'instrument_id': b, 'act': a,
                                                       **({'gate_by_topic': {'tp': 'near-unanimous'}} if g else {})} for i, (b, a, g) in enumerate(acts)], 'searches': []},
                  open(f'{S}/findings/{pid}.json', 'w'))
    T = f'{t}/bill-table-xx.json'
    json.dump({'topic_key': 'tp', 'bills': {'XX-HB-1-2025': {'rung': 3}, 'XX-HB-2-2025': {'rung': 4}, 'XX-SB-9-2013': {'rung': 2}, 'XX-HB-4-2025': {'rung': None, 'why': 'x'},
                                            'XX-SB-8-2013': {'rung': None, 'why': 'x'}, 'YY-HB-7-2013': {'rung': 2}}}, open(T, 'w'))
    person('fine', ('XX-HB-1-2025', 'yea', 0)); person('old', ('XX-SB-9-2013', 'yea', 0)); person('both', ('XX-SB-9-2013', 'yea', 0), ('XX-HB-1-2025', 'nay', 0))
    person('novote', ('XX-HB-2-2025', 'nay', 0)); person('quiet', ('XX-SB-8-2013', 'yea', 0), ('XX-SB-9-2013', 'sponsor', 0), ('XX-SB-9-2013', 'yea', 1), ('YY-HB-7-2013', 'yea', 0))
    ids = lambda *who: open(f'{t}/ids.txt', 'w').write(''.join(w + '\n' for w in who))
    votes = lambda ok=True, ds=D: run('bill_table.py', 'votes', T, '--ids', f'{t}/ids.txt', '--store', S, '--ds', ds, '--state', 'XX', '--out', f'{t}/who.txt', ok=ok)
    ids('fine', 'quiet'); p = votes(); assert p.returncode == 0 and 'Every one is on a bill with a roll call' in p.stdout and '1 vote(s)' in p.stdout, p.stdout
    ids('fine', 'old', 'both', 'novote', 'quiet'); p = votes(ok=False)
    assert p.returncode == 1 and 'XX-SB-9-2013: 2 people (2 with no other such vote' in p.stdout and 'not in the datasets' in p.stdout, p.stdout
    assert 'XX-HB-2-2025: 1 people' in p.stdout and 'on disk with no roll call' in p.stdout and 'XX-SB-8' not in p.stdout and 'YY-' not in p.stdout, p.stdout
    assert open(f'{t}/who.txt').read().split() == ['both', 'novote', 'old'] and 'cover 2025 to 2026' in p.stdout
    # the data arrives (a reader change): the same people, nothing listed
    bill('XX-2', 'SB9', 2013, 2013, 2); bill('XX-1', 'HB2', 2025, 2026, 1); p = votes(); assert p.returncode == 0, p.stdout
    # blind: no dataset for the state; no vote examined
    p = votes(ok=False, ds=f'{t}/nowhere'); assert p.returncode == 2 and 'NO VERDICT' in p.stdout
    ids('quiet'); p = votes(ok=False); assert p.returncode == 2 and 'Not one vote' in p.stdout, p.stdout
    # `questions` runs it from the files beside the table, and its lines join the questions file
    import shutil; shutil.rmtree(f'{D}/XX-2'); ids('fine', 'old')
    p = run('bill_table.py', 'questions', T, '--ids', f'{t}/ids.txt', '--store', S, '--out', f'{t}/q.md')
    assert 'XX-SB-9-2013: 1 people' in p.stdout and 'XX-SB-9-2013: 1 people' in open(f'{t}/q.md').read() and '## Votes with no roll call on disk' in open(f'{t}/q.md').read(), p.stdout


@check
def shared_set_up_scripts_build_skeletons_a_fill_wave_and_the_staged_store(t):
    """Each state copied three set-up scripts from the state before; Maryland's copy wrote "the official Mississippi text"
    into 235 records. One copy now: the state's name comes from its legislature profile, and nothing is written outside
    the folders named. Proven on four finished states by hand (478 skeletons identical); this pins the rules."""
    L = f'{t}/legiscan'; sess = f'{L}/ds/KS-1/KS/2025-2026_Regular_Session'
    for d in ('bill', 'vote', 'people'): os.makedirs(f'{sess}/{d}')
    os.makedirs(f'{t}/ks'); os.makedirs(f'{L}/texts'); os.makedirs(f'{L}/fill'); os.makedirs(f'{t}/.planning-not', exist_ok=True)
    J = lambda f, x: json.dump(x, open(f, 'w'))
    open(f'{t}/ks/scope.tsv', 'w').write('politician_id\tname\np-ann\tAnn "Annie" Able\np-bo\tBo Baker Jr.\n')
    open(f'{L}/idmap.tsv', 'w').write('7\tp-cy\tCy Cole\n')
    for pid, fn, ln in ((5, 'Ann', 'Able'), (6, 'Bo', 'Baker'), (7, 'Cyrus', 'Cole')):
        J(f'{sess}/people/{pid}.json', {'person': {'people_id': pid, 'name': f'{fn} {ln}', 'first_name': fn, 'last_name': ln, 'nickname': ''}})
    def rc(n, chamber, desc, yea, nay, record=True, os_=None):
        J(f'{sess}/vote/{n}.json', {'roll_call': {'roll_call_id': n, 'date': '2025-03-01', 'desc': desc, 'chamber': chamber, 'yea': yea, 'nay': nay, 'absent': 1, 'nv': 0,
            'state_link': f'https://x/{n}', **({'_openstates': {'from_legislature': True}} if record else {'_openstates': os_} if os_ else {}),
            'votes': [{'people_id': 5, 'vote_id': 1}, {'people_id': 6, 'vote_id': 2}, {'people_id': 7, 'vote_id': 4}]}})
    rc(1, 'H', 'Final  Action', 80, 40); rc(2, 'H', 'Final Action', 80, 40); rc(3, 'S', 'Conference Committee Report', 38, 2); rc(4, 'S', 'Committee vote', 5, 4, record=False)
    # Utah 2026-11-23: a dump row convert.py classed as a floor vote is a floor vote; a committee row, or one kept as not placed, is not
    rc(5, 'H', 'House passed 3rd reading', 62, 13, record=False, os_={'committee': False}); rc(6, 'H', 'Committee: x', 6, 3, record=False, os_={'committee': True})
    rc(7, 'S', 'not placed', 20, 9, record=False, os_={'committee': False, 'sd_not_placed': 'the bill\'s record was not read'})
    def bill(num, votes, title='An act'):
        J(f'{sess}/bill/{num}.json', {'bill': {'title': title, 'description': 'd', 'state_link': f'https://x/{num}', 'session': {'year_start': 2025},
            'texts': [{'type': 'Introduced', 'state_link': f'https://x/{num}.pdf', 'doc_id': 1, 'mime': 'application/pdf'}],
            'sponsors': [{'people_id': 5, 'name': 'Ann Able', 'first_name': 'Ann', 'last_name': 'Able', 'sponsor_type_id': 1}, {'people_id': 0, 'name': 'Committee', 'first_name': '', 'last_name': '', 'sponsor_type_id': 1, 'committee_sponsor': 1}],
            'votes': [{'roll_call_id': n} for n in votes]}})
    bill('HB2001', [1, 2, 3, 4]); bill('SB0007', []); bill('HB2003', [5, 6, 7])
    J(f'{L}/bills-ks.json', [{'bill_id': 11, 'sid': 1, 'num': 'HB2001', 'y': 2025, 'special': 0, 'sess': '2025-2026 Regular Session', 'status': 4},
                             {'bill_id': 12, 'sid': 1, 'num': 'SB0007', 'y': 2025, 'special': 0, 'sess': '2025-2026 Regular Session', 'status': 1},
                             {'bill_id': 13, 'sid': 1, 'num': 'HB2003', 'y': 2025, 'special': 0, 'sess': '2025-2026 Regular Session', 'status': 4}])
    J(f'{L}/core-bills-ks.json', [11, 12, 13])
    sk = lambda *a, ok=True: run('bill_skeletons.py', '--stage5', t, '--state', 'ks', '--topic', 'made-up-topic', '--store', f'{t}/store', *a, ok=ok)
    p = sk(); assert 'made 3' in p.stdout and 'floor-vote bills 2' in p.stdout, p.stdout + p.stderr
    assert [(v['body'], v['yes']) for v in json.load(open(f'{L}/inst-ks/KS-HB-2003-2025.json'))['votes']] == [('KS House', 62)], 'a dump floor vote is kept; a committee or not-placed row is not'
    os.remove(f'{L}/inst-ks/KS-HB-2003-2025.json'); J(f'{L}/core-bills-ks.json', [11, 12])   # the rest of this check uses two bills
    h = json.load(open(f'{L}/inst-ks/KS-HB-2001-2025.json')); s7 = json.load(open(f'{L}/inst-ks/KS-SB-7-2025.json'))
    assert [(v['body'], v['yes'], v['motion']) for v in h['votes']] == [('KS House', 80, 'Final Action'), ('KS Senate', 38, 'Conference Committee Report')], 'two roll calls of one tally are one vote; a vote not from the record is left out'
    assert [m.get('politician_id') for m in h['votes'][0]['members']] == ['p-ann', 'p-bo', 'p-cy'] and h['votes'][0]['members'][2]['vote'] == 'absent', 'idmap first, then one exact name'
    assert h['sponsors'] == [{'name': 'Ann Able', 'role': 'prime', 'version': 'Open States sponsor list', 'politician_id': 'p-ann'}], 'a committee sponsor is left out'
    assert 'Kansas' in h['provenance']['fetched_by'] and 'made-up-topic' in h['provenance']['fetched_by'] and h['scope'] == 'state:ks' and s7['votes'] == []
    assert 'kslegislature' in h['votes'][0]['note'] and h['votes'][0]['note'].endswith('https://x/2'), h['votes'][0]['note']
    p = sk(ok=False); assert p.returncode == 2 and 'did not make it' in p.stdout, 'a second run never overwrites a skeleton quietly'
    p = sk('--replace', '--sponsor-version', 'introduced text (By:)', '--no-note-link'); assert json.load(open(f'{L}/inst-ks/KS-HB-2001-2025.json'))['sponsors'][0]['version'] == 'introduced text (By:)'
    # the fill wave: ids with a saved text and no fill
    open(f'{L}/FILL-BRIEF-ks.md', 'w').write('Read each bill. Large: @LARGE@.\n')
    wave = lambda *a, ok=True: run('bill_fill_wave.py', '--stage5', t, '--state', 'ks', *a, ok=ok)
    for i in ('KS-HB-2001-2025', 'KS-SB-7-2025'):
        open(f'{L}/texts/{i}.introduced.pdf', 'wb').write(b'%PDF ' + i.encode())
        open(f'{L}/texts/{i}.introduced.txt', 'w').write(f'# {i} | Introduced | 2025-01-15 | legislature PDF | sha256 {hashlib.sha256(b"%PDF " + i.encode()).hexdigest()}\n' + 'word ' * (7000 if 'HB' in i else 5))
    p = wave(); assert 'ids 2 large 1 jobs 1' in p.stdout and 'Large: KS-HB-2001-2025.' in open(f'{t}/waves/ks-fill/w-00.md').read(), p.stdout
    p = wave(ok=False); assert p.returncode == 2 and 'Name a new wave' in p.stdout
    fill = lambda i, on, verdict='single': J(f'{L}/fill/{i}.json', {'id': i, 'made_up': on, 'made_up_reason': 'no part on the topic', 'version_read': 'as-filed', 'operative_text': 'Section 1. A rule.',
                                                                    'single_subject': {'verdict': verdict}, 'subjects': ['a subject']})
    fill('KS-HB-2001-2025', True, 'multi')
    p = wave('--wave', 'ks-fill-2'); assert 'ids 1 large 0 jobs 1' in p.stdout, 'only the unfilled id is left'
    fill('KS-SB-7-2025', False)
    H = 'a' * 64
    mg = lambda ok=True, flag='made_up': run('bill_merge.py', '--stage5', t, '--state', 'ks', '--seats', '125,40', '--date', '2026-11-19', '--flag', flag, '--topic-list-hash', H, '--store', f'{t}/store', ok=ok)
    p = mg(); assert 'kept 1 dropped 1 missing fill 0' in p.stdout and 'gate rows 2' in p.stdout, p.stdout + p.stderr
    d = json.load(open(f'{L}/store-staging-ks/instruments/state-ks/KS-HB-2001-2025.json'))
    assert '_legiscan' not in d and d['operative_text'] == 'Section 1. A rule.' and d['single_subject'][0] == {'season': 3, 'codebook': '0.6', 'topic_list_hash': H, 'verdict': 'multi', 'other_topics': []}
    assert 'official Kansas text (Introduced, 2025-01-15; legislature PDF' in d['provenance']['fetched_by'] and d['provenance']['saved_copy']['path'].endswith('texts/KS-HB-2001-2025.introduced.pdf')
    g = [l.split('\t') for l in open(f'{L}/gates-add-ks.tsv').read().splitlines()]
    assert [(r[2], r[8], r[12]) for r in g] == [('KS House', '125', 'multi-subject'), ('KS Senate', '40', 'multi-subject')], g
    assert json.load(open(f'{L}/merge-report-ks.json'))['dropped'] == [['KS-SB-7-2025', 'no part on the topic']] and not os.path.exists(f'{t}/store'), 'the store itself is never written'
    fill('KS-HB-2001-2025', True); mg(); g = [l.split('\t') for l in open(f'{L}/gates-add-ks.tsv').read().splitlines()]
    assert [r[12] for r in g] == ['', 'near-unanimous'], 'single subject: 40 of 120 No is no gate; 2 of 40 is near-unanimous'
    # refusals: a wrong on-topic key (it would drop every bill), a saved file that is not the one the text names, a bill already in the store
    p = mg(ok=False, flag='other_key'); assert p.returncode == 2 and 'no `other_key` key' in p.stdout, p.stdout
    open(f'{L}/texts/KS-HB-2001-2025.introduced.pdf', 'wb').write(b'%PDF changed'); p = mg(ok=False); assert p.returncode == 2 and 'sha256' in p.stdout, p.stdout
    open(f'{L}/texts/KS-HB-2001-2025.introduced.pdf', 'wb').write(b'%PDF KS-HB-2001-2025')
    os.makedirs(f'{t}/store/state-ks'); J(f'{t}/store/state-ks/KS-HB-2001-2025.json', {}); p = mg(ok=False); assert p.returncode == 2 and 'already in the store' in p.stdout


@check
def bill_table_check_reads_a_rung_per_vote(t):
    """per_vote.votes gives the rung of each floor vote (2026-11-19). `check` refuses an entry the record script could
    not match to one vote: a bad date or chamber, a rung outside `rungs`, two votes of one chamber on one day with no
    tally to tell them apart."""
    S = f'{t}/store'; os.makedirs(f'{S}/instruments/state-xx'); json.dump({'instrument_id': 'XX-HB-1-2025', 'operative_text': 'a rule'}, open(f'{S}/instruments/state-xx/XX-HB-1-2025.json', 'w'))
    T = f'{t}/table.json'
    def table(votes, rungs=(4, None)): json.dump({'topic_key': 'tp', 'bills': {'XX-HB-1-2025': {'rung': 4, 'deciding_words': 'a rule', 'flag': '', 'per_vote': {'rungs': list(rungs), 'votes': votes}}}}, open(T, 'w'))
    chk = lambda ok=True: run('bill_table.py', 'check', T, '--store', S, ok=ok)
    V = lambda **k: {'date': '2018-02-02', 'chamber': 'House', 'rung': None, **k}
    table([V(tally='76-44'), V(date='2018-03-15', chamber='Senate', rung=4)]); p = chk(); assert p.returncode == 0 and '0 problem(s)' in p.stdout, p.stdout
    table([V(tally='76-44'), V(tally='80–40', rung=4)]); assert chk().returncode == 0, 'two House votes on one day, told apart by tally'
    for bad, word in (([V(date='Feb 2018')], 'needs entries'), ([V(chamber='Assembly')], 'needs entries'), ([V(rung=3)], 'needs entries'), ([], 'needs entries'),
                      ([V(tally='about 76')], 'needs entries'), ([V(), V(rung=4)], 'give each its tally'), ([V(tally='76-44'), V(tally='76–44', rung=4)], 'give each its tally'), ([V(tally='76-44'), V(rung=4)], 'give each its tally')):
        table(bad); p = chk(ok=False); assert p.returncode == 2 and word in p.stdout, (bad, p.stdout)


def ca_pubinfo_module():
    import importlib.util
    spec = importlib.util.spec_from_file_location('ca_pubinfo_under_check', os.path.join(TOOLS, 'openstates', 'ca_pubinfo.py'))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m


class FakeHost:
    """downloads.leginfo.legislature.ca.gov in miniature: HEAD and byte ranges of the files it is given. `whole` answers a
    range with the whole file (HTTP 200), as a host that ignores ranges would."""
    def __init__(self, files, modified, whole=False, size=None):
        self.files, self.modified, self.whole, self.size, self.asked = files, modified, whole, size or {}, []
    def __call__(self, req):
        import types
        name = req.full_url.rsplit('/', 1)[1]; body = self.files[name]; rng = req.get_header('Range'); self.asked.append((req.get_method(), name, rng))
        h = {'Content-Length': str(self.size.get(name, len(body))), 'ETag': '"e"', 'Last-Modified': self.modified[name]}
        if req.get_method() == 'HEAD': return types.SimpleNamespace(status=200, headers=h, read=lambda: b'')
        if rng and not self.whole:
            a, b = (int(x) for x in rng.split('=')[1].split('-'))
            return types.SimpleNamespace(status=206, headers=h, read=lambda: body[a:b + 1])
        return types.SimpleNamespace(status=200, headers=h, read=lambda: body)


def ca_zip(m, rows):
    import io, zipfile
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        for t in m.TABLES: z.writestr(f'{t}.dat', m.write_dat([{c: None for c in m.COLS[t]} | r for r in rows.get(t, [])], t))
    return buf.getvalue()


@check
def ca_pubinfo_reads_a_session_once_by_ranges_and_keeps_it_current_from_the_daily_files(t):
    """California 2026-11-20: PUBINFO's session zips are 0.8-1.3 GB, so a session is read once, by byte ranges (about 30 MB),
    and never again; a host that answers a range with the whole file is refused. The daily change files are applied newer
    than the last one, merged on each table's key; a gap past the oldest daily file stops and asks for a fresh read. A
    backquoted field may hold a tab or a newline; a row of the wrong width stops the parse. The index writes one file per
    bill and a member list without a party."""
    m = ca_pubinfo_module()
    det = m.COLS['BILL_DETAIL_VOTE_TBL']
    row = {c: f'v{i}' for i, c in enumerate(det)}
    text = m.write_dat([row | {'legislator_name': 'Ávila Farías\tx\ny', 'speaker': None}], 'BILL_DETAIL_VOTE_TBL')
    assert m.parse_dat(text, 'BILL_DETAIL_VOTE_TBL') == [row | {'legislator_name': 'Ávila Farías\tx\ny', 'speaker': None}], text
    try: m.parse_dat(text.replace('\t', '\t\t', 1), 'BILL_DETAIL_VOTE_TBL'); raise AssertionError('a row one field too wide was read')
    except ValueError as e: assert 'fields' in str(e), e
    S = lambda **k: {'bill_id': '202520260AB1', 'location_code': 'AFLOOR', 'vote_date_time': '2025-06-03 10:00:00', 'vote_date_seq': '1', 'motion_id': '9',
                     'ayes': '41', 'noes': '0', 'abstain': '39', 'vote_result': '(PASS)', **k}
    D = lambda name, code='AYE', **k: {'bill_id': '202520260AB1', 'location_code': 'AFLOOR', 'vote_date_time': '2025-06-03 10:00:00', 'vote_date_seq': '1',
                                       'motion_id': '9', 'legislator_name': name, 'vote_code': code, **k}
    L = {'session_year': '20252026', 'house_type': 'A', 'district': '01', 'legislator_name': 'ABLE', 'first_name': 'Ann', 'last_name': 'Able',
         'author_name': 'Able', 'party': 'X'}
    session = ca_zip(m, {'BILL_SUMMARY_VOTE_TBL': [S()], 'BILL_DETAIL_VOTE_TBL': [D('Able')], 'BILL_MOTION_TBL': [{'motion_id': '9', 'motion_text': 'AB 1 ABLE Assembly Third Reading'}],
                         'LEGISLATOR_TBL': [L]})
    big = 1_200_000_000
    mod = {'pubinfo_2025.zip': 'Mon, 10 Nov 2025 06:00:00 GMT'}
    C = f'{t}/cache'
    try: m.sync(C, ['2025'], opener=FakeHost({'pubinfo_2025.zip': session}, mod, whole=True)); raise AssertionError('a whole-file answer was read')
    except SystemExit as e: assert 'refusing to read the whole zip' in str(e), e
    assert not os.path.exists(f'{C}/2025/MANIFEST.json'), 'a refused read left a manifest'
    host = FakeHost({'pubinfo_2025.zip': session}, mod)
    m.sync(C, ['2025'], opener=host)
    assert all(meth == 'HEAD' or rng for meth, _, rng in host.asked), host.asked
    man = json.load(open(f'{C}/2025/MANIFEST.json'))
    assert man['bytes_read'] > 0 and man['daily_applied'] == [] and set(man['tables']) == set(m.TABLES), man
    n = len(host.asked); m.sync(C, ['2025'], opener=host); assert len(host.asked) == n, 'a session on disk is read again'
    # two daily files, one older than the session zip (skipped), one newer: it changes Able's vote and adds Baker; a row of
    # another session is left out
    daily = {f'pubinfo_{d}.zip': ca_zip(m, {}) for d in m.DAYS}
    dmod = {f'pubinfo_{d}.zip': f'{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][i]}, {3 + i:02d} Nov 2025 06:00:00 GMT' for i, d in enumerate(m.DAYS)}
    daily['pubinfo_Tue.zip'] = ca_zip(m, {'BILL_DETAIL_VOTE_TBL': [D('Able', 'NOE'), D('Baker', vote_date_seq='1'), D('Old', bill_id='202320240AB1')]})
    dmod['pubinfo_Tue.zip'] = 'Tue, 11 Nov 2025 06:00:00 GMT'
    assert m.daily(C, opener=FakeHost(daily, dmod)) == 0
    rows = m.parse_dat(open(f'{C}/2025/BILL_DETAIL_VOTE_TBL.dat').read(), 'BILL_DETAIL_VOTE_TBL')
    assert sorted((r['legislator_name'], r['vote_code']) for r in rows) == [('Able', 'NOE'), ('Baker', 'AYE')], rows
    man = json.load(open(f'{C}/2025/MANIFEST.json'))
    assert [a['file'] for a in man['daily_applied']] == ['pubinfo_Tue.zip'], man['daily_applied']
    assert m.daily(C, opener=FakeHost(daily, dmod)) == 0 and len(json.load(open(f'{C}/2025/MANIFEST.json'))['daily_applied']) == 1, 'a daily file applied twice'
    # every daily file newer than the last applied, and the oldest more than a week after it: a change may be lost
    late = {k: v.replace('Nov 2025', 'Dec 2025') for k, v in dmod.items()}
    assert m.daily(C, opener=FakeHost(daily, late)) == 1 and len(json.load(open(f'{C}/2025/MANIFEST.json'))['daily_applied']) == 1
    near = {k: v.replace(' Nov 2025', ' Nov 2025').replace('Tue, 11', 'Tue, 12') for k, v in dmod.items()}
    try: m.daily(C, opener=FakeHost(daily, near, size={'pubinfo_Tue.zip': 60_000_000})); raise AssertionError('a 60 MB daily file was read')
    except SystemExit as e: assert 'Not read' in str(e), e
    m.index(C, ['2025'])
    b = json.load(open(f'{C}/2025/bills/202520260AB1.json'))
    assert b['bill_id'] == '202520260AB1' and b['motions'] == {'9': 'AB 1 ABLE Assembly Third Reading'} and len(b['detail']) == 2, b
    legs = json.load(open(f'{C}/2025/legislators.json'))
    assert legs and all('party' not in x for x in legs) and legs[0]['author_name'] == 'Able', legs



@check
def openstates_convert_rewrites_hawaii_addresses_to_the_cited_page_and_the_data_host(t):
    """Hawaii 2026-11-21: www.capitol.hawaii.gov answers a reader 403, and the runner ruled that a bill is cited there and
    read from data.capitol.hawaii.gov. The dump stores bill pages in four forms (the 2018 one, /Archives/
    measure_indiv_Archives8-12.aspx, is a not-found page on the data host): each becomes the one current form on www. A
    bill text becomes its file on the data host. convert.py runs at import, so its three definitions are read alone."""
    import ast, re as _re
    src = open(os.path.join(TOOLS, 'openstates', 'convert.py')).read()
    keep = [n for n in ast.parse(src).body if (isinstance(n, ast.Assign) and any(getattr(x, 'id', '') in ('HI_BILL_PAGE', 'HI_TEXT') for x in n.targets))
            or (isinstance(n, ast.FunctionDef) and n.name == 'hi_link')]
    assert len(keep) == 3, [getattr(n, 'name', '') for n in keep]
    ns = {'re': _re}; exec(compile(ast.Module(body=keep, type_ignores=[]), 'convert.py', 'exec'), ns)
    hi = ns['hi_link']
    cite = 'https://www.capitol.hawaii.gov/session/measure_indiv.aspx?billtype=SB&billnumber=2793&year=2018'
    for u in ('http://www.capitol.hawaii.gov/Archives/measure_indiv_Archives8-12.aspx?billtype=SB&billnumber=2793&year=2018',
              'https://www.capitol.hawaii.gov/session/archives/measure_indiv_Archives.aspx?billtype=SB&billnumber=2793&year=2018',
              'https://capitol.hawaii.gov/measure_indiv.aspx?billtype=sb&billnumber=02793&year=2018', cite):
        assert hi(u) == cite, (u, hi(u))
    assert hi('https://www.capitol.hawaii.gov/sessions/session2026/bills/HB2033_.HTM') == 'https://data.capitol.hawaii.gov/sessions/session2026/bills/HB2033_.HTM'
    assert hi('http://www.capitol.hawaii.gov/session2018/bills/SB2793_SD1_.htm') == 'https://data.capitol.hawaii.gov/sessions/session2018/bills/SB2793_SD1_.htm'
    # anything else is kept: another host, another page of the site, a bill page with no year
    for u in ('https://www.capitol.hawaii.gov.example.com/measure_indiv.aspx?billtype=SB&billnumber=1&year=2018',
              'https://www.capitol.hawaii.gov/legislature/legislators.aspx?chamber=H',
              'https://www.capitol.hawaii.gov/session/measure_indiv.aspx?billtype=SB&billnumber=2793'):
        assert hi(u) == u, (u, hi(u))

@check
def bill_table_brief_lists_amendments_rosters_and_a_bill_with_no_file(t):
    """`brief` is the one-line-per-bill view a session reads instead of paging bill texts. Each fact it prints is planted
    and asserted: the amendment header the text prints, a pdf-only version, a vote with no roster, no vote, a flag."""
    os.makedirs(f'{t}/store/instruments/state-xx'); os.makedirs(f'{t}/texts')
    inst = {'XX-HB-1-2025': {'title': 'HB1 (1st): An Act To Ban Things', 'operative_text': 'Sec. 1. A thing is banned.',
                             'votes': [{'kind': 'roll-call', 'members': [{'name': 'A B', 'vote': 'yea'}]}, {'kind': 'roll-call', 'yes': 5, 'no': 4}]},
            'XX-HB-2-2025': {'title': 'HB2 (1st): An Act To Allow Things', 'operative_text': 'Sec. 1. A thing is allowed.',
                             'votes': [{'kind': 'roll-call', 'yes': 5, 'no': 4}]},
            'XX-HB-3-2025': {'title': 'HB3 (1st): An Act On Fees', 'operative_text': 'Sec. 1. Fees.'}}
    for b, d in inst.items(): json.dump(d, open(f'{t}/store/instruments/state-xx/{b}.json', 'w'))
    open(f'{t}/texts/XX-HB-1-2025.introduced.txt', 'w').write('##### x | Committee Amendment C-A H-659 | official copy\nSec. 1. A thing is banned.\n')
    open(f'{t}/texts/XX-HB-1-2025.ca-a.pdf', 'w').write('%PDF')
    table = {'topic_key': 'tp', 'bills': {'XX-HB-1-2025': {'rung': 4, 'deciding_words': 'banned', 'why': '', 'flag': ''},
                                          'XX-HB-2-2025': {'rung': None, 'why': 'x', 'flag': 'is it a ban?'},
                                          'XX-HB-3-2025': {'rung': None, 'why': 'x', 'flag': ''}}}
    json.dump(table, open(f'{t}/t.json', 'w'))
    p = run('bill_table.py', 'brief', f'{t}/t.json', '--store', f'{t}/store', '--texts', f'{t}/texts')
    row = {l.split('|')[1].strip(): l for l in p.stdout.splitlines() if l.startswith('| XX-')}
    assert 'Committee amendment C-A H-659' in row['XX-HB-1-2025'] and 'ca-a (pdf only)' in row['XX-HB-1-2025'] and '1 with a roster' in row['XX-HB-1-2025'], p.stdout
    assert 'NO ROSTER' in row['XX-HB-2-2025'] and 'FLAG' in row['XX-HB-2-2025'] and '| none |' in row['XX-HB-3-2025'], p.stdout
    assert 'An Act To Ban Things' in row['XX-HB-1-2025'] and 'HB1 (1st)' not in row['XX-HB-1-2025'], p.stdout
    assert '3 bills, 1 flagged' in p.stdout, p.stdout
    table['bills']['XX-HB-9-2025'] = {'rung': None, 'why': 'x', 'flag': ''}; json.dump(table, open(f'{t}/t.json', 'w'))
    q = run('bill_table.py', 'brief', f'{t}/t.json', '--store', f'{t}/store', '--texts', f'{t}/texts', ok=False)
    assert q.returncode == 2 and 'NO INSTRUMENT FILE' in q.stdout, q.stdout


@check
def legiscan_line_the_datasets_do_not_hold_stops_before_the_verifier(t):
    """federal-07-held (2026-12-02): the datasets on disk began with the 115th Congress, and 19 senators cited a 2013
    roll call (S.Amdt. 711, roll call 267231). With LEGISCAN_DATASETS set the verifier failed each such line without
    saying why, and each row rested on its side pages. Step 7's check and the start of step 12 now stop on a cited
    LegiScan roll call or bill page the datasets do not hold, and name its session; the live API (the runner's yes)
    reads it, so no stop then."""
    S = f'{t}/stage5'; ds = f'{S}/legiscan/ds'; d = f'{ds}/XX-1/XX/s1'
    os.makedirs(f'{d}/bill'); os.makedirs(f'{d}/vote'); os.makedirs(f'{S}/codes')
    json.dump({'bill': {'bill_number': 'SB1', 'session': {'year_start': 2017, 'year_end': 2018, 'special': 0}}}, open(f'{d}/bill/SB1.json', 'w'))
    json.dump({'roll_call': {'roll_call_id': 566955, 'date': '2017-03-01'}}, open(f'{d}/vote/566955.json', 'w'))
    B = f'{t}/b'; os.makedirs(f'{B}/legiscan')
    rec = {'stage5': S, 'topic': 'tp', 'unit': 'federal', 'level': 'federal', 'state': 'XX', 'roster': f'{t}/r.tsv', 'codes': f'{S}/codes',
           'saved_root': t, 'votes': 'legiscan-plan'}
    put = lambda f, x: json.dump(x, open(f'{B}/{f}', 'w'))
    put('recipe.json', rec); put('legiscan/crosscheck.json', []); put('legiscan/unmapped.json', []); put('legiscan/no-line.json', [])
    line = lambda sess, rc, day: f'LegiScan XX {sess} SB649, roll call {rc} (Senate, {day}, "On the Amendment"): Ann Able voted Yea.'
    ok_rows = [{'full_name': 'Ann Able', 'topic_key': 'tp', 'source_url': 'https://legiscan.com/XX/rollcall/SB1/id/566955', 'snippet': line('115th Congress', 566955, '2017-03-01'), 'snippet_index': '1'},
               {'full_name': 'Ann Able', 'topic_key': 'tp', 'source_url': 'https://legiscan.com/XX/bill/SB1/2017', 'snippet': 'LegiScan XX 115th Congress SB1: Ann Able is listed as a cosponsor.', 'snippet_index': '1'},
               {'full_name': 'Ann Able', 'topic_key': 'tp', 'source_url': 'https://www.senate.gov/x', 'snippet': 'roll call 267231', 'snippet_index': '1'}]
    gap = {'full_name': 'Ann Able', 'topic_key': 'tp', 'source_url': 'https://legiscan.com/XX/rollcall/SB649/id/267231', 'snippet': line('113th Congress', 267231, '2013-04-17'), 'snippet_index': '1'}
    old_bill = {'full_name': 'Ann Able', 'topic_key': 'tp', 'source_url': 'https://legiscan.com/XX/bill/SB649/2013', 'snippet': 'LegiScan XX 113th Congress SB649: Ann Able is listed as a cosponsor.', 'snippet_index': '1'}
    cols = ['full_name', 'topic_key', 'source_url', 'snippet', 'snippet_index']
    # control: every cited LegiScan line is on disk (and a non-LegiScan page naming the roll call is not read): no stop
    write_csv(f'{B}/evidence.csv', ok_rows, cols)
    p = run('run_recipe.py', B, '--check-only', '7', ok=False)
    assert p.returncode == 0 and 'datasets on disk, 0 API calls' in p.stdout, (p.returncode, p.stdout)
    for extra, want in (([gap], ['267231', '113th Congress', '2013-04-17']), ([old_bill], ['legiscan.com/XX/bill/SB649/2013', '113th Congress'])):
        write_csv(f'{B}/evidence.csv', ok_rows + extra, cols)
        p = run('run_recipe.py', B, '--check-only', '7', ok=False)
        assert p.returncode == 10 and 'the datasets on disk do not hold' in p.stdout and all(w in p.stdout for w in want), (p.returncode, p.stdout)
        assert '2017-2018' in p.stdout and '"legiscan_live": true' in p.stdout, p.stdout
    # the runner allowed the live API: it reads that line, no stop
    assert run('run_recipe.py', B, '--check-only', '7', env={'LEGISCAN_LIVE': '1'}).returncode == 0
    # step 12 stops BEFORE the verifier runs (a fake npx would record that it ran)
    write_csv(f'{B}/evidence.csv', ok_rows + [gap], cols)
    os.makedirs(f'{t}/bin'); open(f'{t}/bin/npx', 'w').write(f'#!/bin/sh\ntouch {t}/ran\n'); os.chmod(f'{t}/bin/npx', 0o755)
    p = run('run_recipe.py', B, '--from', '12', '--to', '12', ok=False, env={'PATH': f'{t}/bin:' + os.environ['PATH']})
    assert p.returncode == 10 and '267231' in p.stdout and not os.path.exists(f'{t}/ran'), (p.returncode, p.stdout)


@check
def run_state_until_by_name_stops_there_and_status_reports_from_the_files(t):
    """`--until plan` prints steps 1 and 2 and no more; an unknown step is refused; `--status` counts what is on disk."""
    S = f'{t}/stage5'; os.makedirs(f'{S}/batches'); os.makedirs(f'{S}/record-codes'); os.makedirs(f'{S}/search-plan-xx')
    open(f'{S}/batches/xx-ids.txt', 'w').write('p1\np2\np3\n')
    for p in ('p1', 'p2'): open(f'{S}/record-codes/{p}.json', 'w').write('{}')
    open(f'{S}/search-plan-xx/search.tsv', 'w').write('id\np3\n'); open(f'{S}/search-plan-xx/recode-ids.txt', 'w').write('p3\n')
    json.dump({'bills': {'B1': {'rung': 3, 'flag': 'open?'}, 'B2': {'rung': 4, 'flag': ''}}}, open(f'{S}/bill-table-xx.json', 'w'))
    prof = f'{t}/profile.json'
    json.dump({'topic_key': 'tp', 'label': 'tp', 'research': t, 'stage5': S, 'control_groups': ['5,2:5']}, open(prof, 'w'))
    a = run('run_state.py', '--profile', prof, '--state', 'xx', '--print', '--until', 'plan')
    assert '# step 1: record' in a.stdout and '# step 2: plan' in a.stdout and '# step 3' not in a.stdout, a.stdout
    assert run('run_state.py', '--profile', prof, '--state', 'xx', '--print', '--until', 'bogus', ok=False).returncode != 0
    st = run('run_state.py', '--profile', prof, '--state', 'xx', '--status').stdout
    assert '3 people in scope; record codes 2, second-pass codes 0' in st and 'search 1' in st and 'second pass 1' in st and '1 open flag(s)' in st, st



ROSTER_COLS = ['politician_id', 'full_name', 'office_id', 'level', 'state', 'scope', 'leaving', 'race_ids', 'office']


@check
def federal_setup_lists_who_is_left_splits_them_by_the_store_and_lists_their_bills(t):
    """The federal set-up the gun-policy finish did by hand (2026-12-02): the federal roster minus everyone with a
    Season 3 outcome; the rest split by what the source store holds (a record not yet searched, nothing, a search
    already logged); and every US bill in their findings on the topic, refusing one the store does not hold."""
    os.makedirs(t)
    rows = [['A', 'Ann Able', 'o1', 'federal', 'AK', 'sitting', '', '', 'Senator'], ['B', 'Bo Bee', 'o2', 'federal', '', 'sitting', '', '', 'Vice President'],
            ['C', 'Cy Cee', 'o3', 'federal', 'AL', 'sitting', '', '', 'Candidate for U.S. Senate — Alabama'], ['D', 'Di Done', 'o4', 'federal', 'AZ', 'sitting', '', '', 'Representative'],
            ['E', 'Ed Ess', 'o5', 'state', 'AK', 'sitting', '', '', 'State Senator']]
    with open(f'{t}/roster.tsv', 'w', newline='') as fh:
        w = csv.writer(fh, delimiter='\t'); w.writerow(ROSTER_COLS); w.writerows(rows)
    # db:ro --json output, npm's banner included
    open(f'{t}/done.json', 'w').write('\n> x@0.1.0 db:ro\n> tsx scripts/db-ro.ts\n\n' + json.dumps([{'politician_id': 'D', 'outcome': 'seated', 'researched_on': '2026-11-01'}]))
    r = run('federal_setup.py', 'remaining', '--roster', f'{t}/roster.tsv', '--done', f'{t}/done.json', '--out-roster', f'{t}/us-roster.tsv', '--out-ids', f'{t}/us-ids.txt')
    assert open(f'{t}/us-ids.txt').read().split() == ['A', 'B', 'C'], open(f'{t}/us-ids.txt').read()
    assert [x['politician_id'] for x in csv.DictReader(open(f'{t}/us-roster.tsv'), delimiter='\t')] == ['A', 'B', 'C']
    assert 'congress 1' in r.stdout and 'executive 1' in r.stdout and 'candidate office 1' in r.stdout and 'already done 1' in r.stdout, r.stdout
    st = f'{t}/store'; os.makedirs(f'{st}/findings'); os.makedirs(f'{st}/instruments/federal')
    rec = lambda i, topic='gun-policy': {'kind': 'record', 'instrument_id': i, 'topic_keys': [topic], 'act': 'yea'}
    json.dump({'findings': [rec('US-HR-8-2021'), rec('US-S-9-2025'), rec('US-HR-1-2025', 'voting-rights')], 'searches': []}, open(f'{st}/findings/A.json', 'w'))
    json.dump({'findings': [rec('US-HR-8-2021')], 'searches': [{'topic_key': 'gun-policy', 'season': 3, 'at': '2026-11-01T00:00:00Z'}]}, open(f'{st}/findings/C.json', 'w'))
    run('federal_setup.py', 'split', '--ids', f'{t}/us-ids.txt', '--topic', 'gun-policy', '--season', '3', '--store', st, '--out', f'{t}/split')
    got = {n: open(f'{t}/split/{n}-ids.txt').read().split() for n in ('record', 'norecord', 'searched')}
    assert got == {'record': ['A'], 'norecord': ['B'], 'searched': ['C']}, got
    json.dump({'id': 'US-HR-8-2021'}, open(f'{st}/instruments/federal/US-HR-8-2021.json', 'w'))
    p = run('federal_setup.py', 'bills', '--ids', f'{t}/us-ids.txt', '--topic', 'gun-policy', '--store', st, '--out', f'{t}/bills.json', ok=False)
    assert p.returncode == 2 and 'US-S-9-2025' in p.stdout + p.stderr and not os.path.exists(f'{t}/bills.json'), (p.returncode, p.stdout, p.stderr)
    json.dump({'id': 'US-S-9-2025'}, open(f'{st}/instruments/federal/US-S-9-2025.json', 'w'))
    run('federal_setup.py', 'bills', '--ids', f'{t}/us-ids.txt', '--topic', 'gun-policy', '--store', st, '--out', f'{t}/bills.json')
    assert json.load(open(f'{t}/bills.json')) == ['US-HR-8-2021', 'US-S-9-2025'], 'the topic only, each bill once, sorted'


def stage5_dir(t, groups, record_script=True):
    S = f'{t}/stage5'; os.makedirs(f'{S}/batches', exist_ok=True)
    prof = f'{t}/profile.json'
    json.dump({'topic_key': 'tp', 'label': 'tp', 'research': t, 'stage5': S, 'control_groups': groups, 'record_script': record_script, 'sides': '1,2/3,4,5',
               'search': {'subjects': ['a;'], 'words': ['w'], 'subject_examples': ['e']}}, open(prof, 'w'))
    return S, prof


@check
def stage5_prompts_bill_table_reads_the_federal_store_and_federal_rulings_for_us(t):
    """`--state us` is the federal unit: its bills are in instruments/federal, and its rulings are the {federal} ones."""
    S, prof = stage5_dir(t, [], record_script=False)
    json.dump({'topic_key': 'tp', 'codebook': 'v1', 'ladder_text': 'Question: "Q?"\n1. a\n2. b\n'}, open(f'{S}/coder-config.json', 'w'))
    open(f'{S}/coder-rulings.md', 'w').write('## Every unit {all}\n- all rule\n\n## Congress {federal}\n- federal rule\n\n## Ohio {state:oh}\n- ohio rule\n')
    wt = f'{t}/wt'; os.makedirs(f'{wt}/backend/data/source-store/instruments/federal'); tpl = f'{wt}/.claude/skills/season-topic-prep/templates'; os.makedirs(tpl)
    shutil.copy(os.path.join(TOOLS, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'templates', 'stage5-bill-table-prompt.md'), tpl)
    json.dump({'id': 'US-HR-8-2021'}, open(f'{wt}/backend/data/source-store/instruments/federal/US-HR-8-2021.json', 'w'))
    json.dump(['US-HR-8-2021'], open(f'{t}/bills.json', 'w'))
    run('stage5_prompts.py', 'bill-table', '--profile', prof, '--state', 'us', '--state-name', 'the U.S. Congress', '--bills', f'{t}/bills.json', '--parts', '1', '--worktree', wt)
    text = open(f'{S}/waves/us-billtable/part0.md').read()
    assert 'instruments/federal' in text and 'state-us' not in text, 'the federal store'
    assert 'federal rule' in text and 'all rule' in text and 'ohio rule' not in text, text


@check
def generated_coder_rulings_cut_like_hand_written(t):
    """The REAL generator writes coder-rulings.md (banner, standing text, the store's rulings for THIS topic only, then coder-notes.md
    verbatim with {federal} and {state:oh} sections). stage5_prompts.py cuts it as it cuts the hand-written fixture
    (stage5_prompts_bill_table_reads_the_federal_store_and_federal_rulings_for_us): banner dropped, right sections kept."""
    S, prof = stage5_dir(t, [], record_script=False)
    json.dump({'topic_key': 'tp', 'codebook': 'v1', 'ladder_text': 'Question: "Q?"\n1. a\n2. b\n'}, open(f'{S}/coder-config.json', 'w'))
    open(f'{S}/coder-notes.md', 'w').write('## Congress {federal}\n- federal rule\n\n## Ohio {state:oh}\n- ohio rule\n\n## Zedland {state:zz}\n- zz rule\n')
    empty = f'{t}/empty-local'; os.makedirs(empty)
    p = subprocess.run(['npm', 'run', '-s', '--prefix', os.path.join(TOOLS, '..', '..'), 'rulings', '--', 'build', '--coder-sheet', S, '--topic', 'tp',
                        '--local-root', empty, '--repo-only'], capture_output=True, text=True)
    assert p.returncode == 0, p.stdout + p.stderr
    gen = open(f'{S}/coder-rulings.md').read()
    assert gen.startswith('<!-- generated by npm run rulings') and '## Topic rulings (generated) {all}' in gen and 'Standing coder rules' in gen, gen[:300]
    wt = f'{t}/wt'; os.makedirs(f'{wt}/backend/data/source-store/instruments/federal'); os.makedirs(f'{wt}/backend/data/source-store/instruments/state-oh')
    tpl = f'{wt}/.claude/skills/season-topic-prep/templates'; os.makedirs(tpl)
    shutil.copy(os.path.join(TOOLS, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'templates', 'stage5-bill-table-prompt.md'), tpl)
    for d, i in (('federal', 'US-HR-8-2021'), ('state-oh', 'OH-HB-1-2021')): json.dump({'id': i}, open(f'{wt}/backend/data/source-store/instruments/{d}/{i}.json', 'w'))
    for xx, name, bill in (('us', 'the U.S. Congress', 'US-HR-8-2021'), ('oh', 'Ohio', 'OH-HB-1-2021')):
        json.dump([bill], open(f'{t}/bills-{xx}.json', 'w'))
        run('stage5_prompts.py', 'bill-table', '--profile', prof, '--state', xx, '--state-name', name, '--bills', f'{t}/bills-{xx}.json', '--parts', '1', '--worktree', wt)
    us = open(f'{S}/waves/us-billtable/part0.md').read(); oh = open(f'{S}/waves/oh-billtable/part0.md').read()
    for text in (us, oh): assert 'Standing coder rules' in text or 'A finding whose note says' in text, 'the {all} sections are kept'; assert 'Topic rulings (generated)' in text, 'the generated {all} section is kept'; assert '[stage5.' not in text, 'all-topic rulings stay off a topic sheet: coders read them in RULINGS.md (size cap, 2026-12-11)'
    assert 'federal rule' in us and 'ohio rule' not in us and 'zz rule' not in us, us
    assert 'ohio rule' in oh and 'federal rule' not in oh and 'zz rule' not in oh, oh
    for text in (us, oh): assert 'sha256' not in text and 'generated by npm' not in text, 'the banner line is dropped'


@check
def stage5_init_builds_the_coder_sheet_from_the_store_and_writes_notes_once(t):
    """stage5_init.py writes coder-notes.md once (never over one that exists), then asks `npm run rulings` for the sheet,
    as an argument list so a path with spaces stays one argument."""
    os.makedirs(t); sys.path.insert(0, TOOLS)
    import importlib; si = importlib.import_module('stage5_init'); importlib.reload(si)
    sys.path.remove(TOOLS)
    S = f'{t}/my stage5'; os.makedirs(S); ran = []; real = si.subprocess.run
    def fake(cmd, **k):
        ran.append(cmd); return subprocess.CompletedProcess(cmd, fake.rc, f'wrote {S}/coder-rulings.md' if not fake.rc else 'refused: hand edit', '')
    fake.rc = 0; si.subprocess.run = fake
    try:
        assert 'would' in si.coder_rulings(S, 'tp', True) and not ran and not os.path.exists(f'{S}/coder-notes.md'), '--print writes and runs nothing'
        si.coder_rulings(S, 'tp', False)
        assert len(ran) == 1 and isinstance(ran[0], list) and S in ran[0] and ran[0][ran[0].index('--coder-sheet') + 1] == S and ran[0][-1] == 'tp', ran
        import shutil
        assert ran[0][0] == shutil.which('npm') and os.path.isabs(ran[0][0]), ('npm is resolved with shutil.which (npm.cmd on Windows)', ran[0][0])
        assert 'notes and bill readings' in open(f'{S}/coder-notes.md').read()
        open(f'{S}/coder-notes.md', 'w').write('mine\n'); si.coder_rulings(S, 'tp', False)
        assert open(f'{S}/coder-notes.md').read() == 'mine\n', 'never over the runner\'s notes'
        fake.rc = 1
        try: si.coder_rulings(S, 'tp', False); raise AssertionError('a failed build must stop the set-up')
        except SystemExit as e: assert 'refused' in str(e), e
        fake.rc = 0; real_which = si.shutil.which; si.shutil.which = lambda name: None
        try: si.coder_rulings(S, 'tp', False); raise AssertionError('no npm on PATH must stop the set-up')
        except SystemExit as e: assert 'npm not found' in str(e), e
        finally: si.shutil.which = real_which
    finally: si.subprocess.run = real


@check
def run_setup_federal_unit_prints_the_federal_set_up(t):
    """`run_setup.py --unit federal`: roster minus the done (read-only), the store split, the bill list, the bill table."""
    S, prof = stage5_dir(t, ['5,2:5'])
    out = run('run_setup.py', '--profile', prof, '--unit', 'federal', '--print').stdout
    for want in ('# step 1: roster', 'topic:stage5-roster', 'db:ro', 'federal_setup.py remaining', f'--out-ids {S}/batches/us-ids.txt', 'roster_sync.py',
                 '# step 2: split', 'federal_setup.py split', '# step 3: bills', 'federal_setup.py bills',
                 '# step 4: table', 'stage5_prompts.py bill-table', '--state us', '"the U.S. Congress"', 'bill_table.py check'):
        assert want in out, (want, out)
    for gone in ('scan_bills.py', 'link_check.py', 'sponsor_cover.py', 'state-us'): assert gone not in out, (gone, out)
    assert run('run_setup.py', '--profile', prof, '--unit', 'federal', '--state', 'oh', '--print', ok=False).returncode != 0, '--unit federal or --state, not both'


@check
def run_state_federal_unit_runs_the_record_first_steps_with_the_federal_unit(t):
    """`run_state.py --unit federal`: the same seven steps, for the unit `federal` and the folder name `us`."""
    S, prof = stage5_dir(t, ['5,2:5'])
    out = run('run_state.py', '--profile', prof, '--unit', 'federal', '--print').stdout
    assert out.count('--unit federal') >= 3 and 'state:us' not in out, out
    for want in (f'--ids {S}/batches/us-ids.txt', f'{S}/bill-table-us.json', 'search-briefs', '--state us', 'search_effect.py', '--units federal', '# step 7: check'):
        assert want in out, (want, out)
    st = run('run_state.py', '--profile', prof, '--unit', 'federal', '--status').stdout
    assert st.startswith('REPORT us (tp)'), st


@check
def run_state_searches_everyone_then_codes_once_when_the_topic_has_no_control_groups(t):
    """voting-rights has no control groups and no record script: no skip rule is approved, so every person is searched
    and then coded once from all their findings (STAGE5.md sections 3 and 4). Until 2026-12-02 run_state.py refused
    such a topic, at every level."""
    S, prof = stage5_dir(t, [], record_script=False)
    for unit in (['--state', 'xx'], ['--unit', 'federal']):
        xx = 'xx' if unit[0] == '--state' else 'us'
        out = run('run_state.py', '--profile', prof, *unit, '--print').stdout
        assert '# step 1: search' in out and '# step 2: code' in out and '# step 3: check' in out and '# step 4' not in out, out
        for gone in ('record-script', 'search_list.py', '--record-only', 'search_effect.py', '--bill-table'): assert gone not in out, (gone, out)
        b = out.split('# step 2')[0]; c = out.split('# step 2')[1].split('# step 3')[0]
        assert f'search-briefs' in b and f'--ids {S}/batches/{xx}-ids.txt' in b and 'stage5-find' in b and ' import ' in b, b
        assert 'coder-inputs.ts' in c and f'--ids {S}/batches/{xx}-ids.txt' in c and f'--out {S}/code-briefs' in c and f'--codes {S}/codes' in c, c
    open(f'{S}/bill-table-xx.json', 'w').write('{}')
    assert f'--bill-table {S}/bill-table-xx.json' in run('run_state.py', '--profile', prof, '--state', 'xx', '--print').stdout, 'a table on disk is passed'
    u = run('run_state.py', '--profile', prof, '--state', 'xx', '--print', '--until', 'code').stdout
    assert '# step 2: code' in u and '# step 3' not in u, u
    assert run('run_state.py', '--profile', prof, '--state', 'xx', '--print', '--until', 'record', ok=False).returncode != 0, 'no record step in this flow'
    open(f'{t}/ids.txt', 'w').write('p1\n')
    r = run('run_state.py', '--profile', prof, '--state', 'xx', '--print', '--round', 'r1', '--ids', f'{t}/ids.txt').stdout
    assert 'coder-inputs.ts' in r and '--record-only' not in r and f'--codes {S}/codes' in r, r


@check
def search_everyone_skips_people_already_searched_for_the_topic_this_season(t):
    """The first full federal finish (2026-12-02) found 11 people with a search logged for the topic but no outcome yet;
    the search-everyone flow briefed them again. A search counts only for this topic AND this season: another topic's
    search, a Season 2 search, or a search whose words merely name the topic does not."""
    st = f'{t}/store/findings'; os.makedirs(st)
    srch = lambda topic, season, subjects=(): {'topic_key': topic, 'season': season, 'subjects': list(subjects), 'places': [], 'found': 0, 'at': '2026-11-01T00:00:00Z', 'by': 'x'}
    json.dump({'findings': [], 'searches': [srch('tp', 3)]}, open(f'{st}/A.json', 'w'))                       # searched: skip
    json.dump({'findings': [], 'searches': [srch('tp', 2)]}, open(f'{st}/B.json', 'w'))                       # last season: search
    json.dump({'findings': [], 'searches': [srch('other', 3, ['tp laws'])]}, open(f'{st}/C.json', 'w'))      # another topic naming it: search
    json.dump({'findings': [{'kind': 'record', 'topic_keys': ['tp']}], 'searches': []}, open(f'{st}/D.json', 'w'))  # a record, no search: search
    # F: only an identity check (subjects only roll calls / sponsor lists, sourceStore.ts searchedFor): search
    json.dump({'findings': [{'kind': 'record', 'topic_keys': ['tp']}], 'searches': [srch('tp', 3, ['roll calls', 'sponsor lists'])]}, open(f'{st}/F.json', 'w'))
    # G: an identity check and a real search: skip
    json.dump({'findings': [], 'searches': [srch('tp', 3, ['roll calls']), srch('tp', 3, ['voter ID'])]}, open(f'{st}/G.json', 'w'))
    open(f'{t}/ids.txt', 'w').write('A\nB\nC\nD\nE\nF\nG\n')                                          # E: no store file: search
    r = run('searched.py', '--ids', f'{t}/ids.txt', '--topic', 'tp', '--season', '3', '--store', f'{t}/store', '--out', f'{t}/to-search.txt')
    assert open(f'{t}/to-search.txt').read().split() == ['B', 'C', 'D', 'E', 'F'], open(f'{t}/to-search.txt').read()
    assert 'already searched 2' in r.stdout and 'to search 5' in r.stdout, r.stdout
    # the federal set-up's split reads a search the same way
    run('federal_setup.py', 'split', '--ids', f'{t}/ids.txt', '--topic', 'tp', '--season', '3', '--store', f'{t}/store', '--out', f'{t}/split')
    got = {n: open(f'{t}/split/{n}-ids.txt').read().split() for n in ('record', 'norecord', 'searched')}
    assert got == {'record': ['D', 'F'], 'norecord': ['B', 'C', 'E'], 'searched': ['A', 'G']}, got
    # run_state's search step briefs only the people left
    S, prof = stage5_dir(f'{t}/rs', [], record_script=False)
    json.dump({'topic_key': 'tp', 'season': 3, 'codebook': 'v1', 'ladder_text': 'Question: "Q?"\n1. a\n'}, open(f'{S}/coder-config.json', 'w'))
    out = run('run_state.py', '--profile', prof, '--state', 'xx', '--print').stdout
    b = out.split('# step 2')[0]; c = out.split('# step 2')[1]
    assert f'searched.py --ids {S}/batches/xx-ids.txt --topic tp --season 3' in b and f'--out {S}/xx/search-ids.txt' in b, b
    assert f'search-briefs' in b and f'--ids {S}/xx/search-ids.txt' in b, b
    assert f'--ids {S}/batches/xx-ids.txt' in c, 'everyone is still coded'



def fake_session(path, asks=0):
    """A tiny main transcript: two assistant turns an hour apart, `asks` AskUserQuestion calls."""
    L = [{'type': 'user', 'timestamp': '2026-12-01T10:00:00Z', 'message': {'content': 'go'}}]
    for i in range(asks):
        L.append({'type': 'assistant', 'timestamp': '2026-12-01T10:0%d:00Z' % (i + 1), 'message': {'id': f'q{i}', 'model': 'claude-opus-4', 'usage': {'input_tokens': 10, 'output_tokens': 2},
                  'content': [{'type': 'tool_use', 'id': f'u{i}', 'name': 'AskUserQuestion', 'input': {'questions': [{'question': 'Which?'}]}}]}})
    L.append({'type': 'assistant', 'timestamp': '2026-12-01T11:00:00Z', 'message': {'id': 'last', 'model': 'claude-opus-4', 'usage': {'input_tokens': 100, 'output_tokens': 10}, 'content': []}})
    open(path, 'w').write('\n'.join(json.dumps(x) for x in L) + '\n')


@check
def scorecard_writes_header_once_and_appends(t):
    """Two adds make one header and two rows; hours and questions come from the transcript; a different header is refused."""
    os.makedirs(t); fake_session(f'{t}/s.jsonl', asks=2); out = f'{t}/sc.tsv'
    run('scorecard.py', 'add', '--topic', 'k', '--stage', '5', '--unit', 'xx', '--session', f'{t}/s.jsonl', '--in-scope', '40', '--proposals', 'a,b', '--out', out)
    run('scorecard.py', 'add', '--topic', 'k', '--stage', '5', '--unit', 'yy', '--session', f'{t}/s.jsonl', '--out', out)
    L = open(out).read().split('\n')[:-1]
    assert L[0] == '\t'.join(('date topic stage unit sessions weighted_units hours questions proposal_ids waits_5min in_scope placed blank one_person lessons '
                                'auto_writes checks_held checks_failed list_items blocking_items reader_settled bill_splits').split()), L[0]
    assert len(L) == 3 and L[1].split('\t')[3] == 'xx' and L[2].split('\t')[3] == 'yy', L
    r = {h: v for h, v in zip(L[0].split('\t'), L[1].split('\t'))}
    assert r['hours'] == '1.0' and r['questions'] == '2' and r['proposal_ids'] == 'a,b' and r['in_scope'] == '40' and r['sessions'] == '1', r
    open(out, 'w').write('date\ttopic\n')
    p = run('scorecard.py', 'add', '--topic', 'k', '--stage', '5', '--session', f'{t}/s.jsonl', '--out', out, ok=False)
    assert p.returncode == 2 and 'header' in (p.stderr + p.stdout), p.stderr
    assert open(out).read() == 'date\ttopic\n', 'a refused add must not touch the file'


@check
def scorecard_and_close_state_refuse_the_default_scorecard_in_a_check_run(t):
    """Final review I6: under STAGE5_TEST=1 (set for this whole run) scorecard.py without --out and close_state.py leg B
    without --scorecard-out exit 2 and write nothing. HOME points into the check's folder, so a broken refusal would
    write there, never to the real scorecard."""
    os.makedirs(t); open(f'{t}/s.jsonl', 'w').write('')
    home = {'HOME': t}; default = f'{t}/Documents/GitHub/.planning/research/scorecard.tsv'
    p = run('scorecard.py', 'add', '--topic', 'k', '--stage', '5', '--session', f'{t}/s.jsonl', ok=False, env=home)
    assert p.returncode == 2 and 'STAGE5_TEST' in p.stderr and not os.path.exists(default), (p.returncode, p.stderr)
    P = profile(t)
    p = run('close_state.py', '--profile', P, '--state', 'zz', '--session', f'{t}/s.jsonl', ok=False, env=home)
    assert p.returncode == 2 and 'STAGE5_TEST' in p.stderr and not os.path.exists(default), (p.returncode, p.stderr)


NEW_COLS = 'auto_writes checks_held checks_failed list_items blocking_items reader_settled bill_splits'.split()


@check
def scorecard_writes_the_new_columns_and_empty_cells(t):
    """The seven new columns follow `lessons`, in order; a given count lands in its column, a count nobody gave is empty
    (a given 0 stays 0); a non-number is refused (exit 2) and writes nothing."""
    os.makedirs(t); fake_session(f'{t}/s.jsonl'); out = f'{t}/sc.tsv'
    run('scorecard.py', 'add', '--topic', 'k', '--stage', '5', '--session', f'{t}/s.jsonl', '--out', out, '--auto-writes', '3', '--checks-held', '5',
        '--checks-failed', '0', '--list-items', '7', '--blocking-items', '2', '--bill-splits', '1')
    L = open(out).read().split('\n')
    h = L[0].split('\t'); assert h[h.index('lessons') + 1:] == NEW_COLS, h
    r = dict(zip(h, L[1].split('\t'))); assert len(L[1].split('\t')) == len(h), L[1]
    assert (r['auto_writes'], r['checks_held'], r['checks_failed'], r['list_items'], r['blocking_items'], r['bill_splits']) == ('3', '5', '0', '7', '2', '1'), r
    assert r['reader_settled'] == '', ('not given: an empty cell, never 0', r)
    p = run('scorecard.py', 'add', '--topic', 'k', '--stage', '5', '--session', f'{t}/s.jsonl', '--out', out, '--list-items', 'many', ok=False)
    assert p.returncode != 0 and len(open(out).read().split('\n')) == 3, 'a refused add writes nothing'


@check
def scorecard_migrate_pads_old_rows(t):
    """`migrate --out` rewrites an old-header file with the new header and pads each old row with empty cells; it keeps the
    old cells; a second run changes nothing; any other header is refused (exit 2) and the file is not touched."""
    os.makedirs(t); out = f'{t}/sc.tsv'
    old = 'date topic stage unit sessions weighted_units hours questions proposal_ids waits_5min in_scope placed blank one_person lessons'.split()
    row = lambda v: '\t'.join(v) + '\n'
    open(out, 'w').write(row(old) + row([f'v{i}' for i in range(len(old))]) + row(['x'] * 4 + [''] * (len(old) - 4)))
    run('scorecard.py', 'migrate', '--out', out)
    L = [l.split('\t') for l in open(out).read().split('\n')[:-1]]
    assert L[0] == old + NEW_COLS and all(len(l) == len(old) + 7 for l in L), L
    assert L[1][:len(old)] == [f'v{i}' for i in range(len(old))] and L[1][len(old):] == [''] * 7, L[1]
    assert L[2][:4] == ['x'] * 4 and len(L) == 3, L
    before = open(out).read(); run('scorecard.py', 'migrate', '--out', out); assert open(out).read() == before, 'a migrated file is left as it is'
    for bad in ('date\ttopic\n1\t2\n', '\t'.join(reversed(old)) + '\n'):
        open(out, 'w').write(bad)
        p = run('scorecard.py', 'migrate', '--out', out, ok=False)
        assert p.returncode == 2 and 'header' in (p.stderr + p.stdout), (p.returncode, p.stderr)
        assert open(out).read() == bad, 'a refused migrate must not touch the file'
    p = run('scorecard.py', 'migrate', '--out', f'{t}/none.tsv', ok=False)
    assert p.returncode == 2 and not os.path.exists(f'{t}/none.tsv'), 'no file: refused, nothing created'


@check
def close_state_counts_auto_writes_and_list_items(t):
    """Leg B fills the new cells: auto_writes = ok write-set logs of the batch that a `WRITTEN (auto:` PREVIEW line follows;
    checks_held/failed = ok true/false logs; list_items = waiting.jsonl items first raised inside the sessions' window
    (a closing line is no new item; a re-raised item is); blocking = those whose blocks is not none; bill_splits and
    `questions` count kinds bill-split / question; reader_settled = bill-table rows settled by readers with settled_at in the window (B2 outside, B5 undated: not counted)."""
    P = profile(t); S = f'{t}/research/stage5'; R = f'{t}/research'; Bd = f'{S}/write/zz-01'
    os.makedirs(f'{S}/batches'); os.makedirs(f'{S}/waves/zz-search/out'); os.makedirs(Bd)
    open(f'{S}/batches/zz-ids.txt', 'w').write('a\nb\n')
    T = lambda h, m: f'2026-01-01T{h:02d}:{m:02d}:00.000Z'
    A = f'{t}/proj/main/aaaa.jsonl'
    transcript(A, [('say', T(1, 0), 'go'), ('step', T(1, 1), 0), ('step', T(1, 33), 0)])
    transcript(f'{t}/proj/agents/cccc.jsonl', [('say', T(1, 5), 'search'), ('step', T(1, 6), 0)])
    json.dump({'session_id': 'cccc'}, open(f'{S}/waves/zz-search/out/f.result.json', 'w'))
    log = lambda which, ok: json.dump({'set': which, 'ok': ok}, open(f'{Bd}/auto-yes-{which}.json', 'w'))
    log('batch-write', True); log('batch-approve', True); log('summary-write', False)
    open(f'{Bd}/PREVIEW.md', 'w').write('## WRITTEN (desk.py write)\n- WRITTEN (auto: batch-write abc)\n')
    line = lambda i, kind, blocks, at, closed=None: json.dumps({'id': i, 'kind': kind, 'topic': 'made-up-topic', 'unit': 'zz', 'blocks': blocks, 'what': 'w', 'answer_with': 'a',
                                                                'people': [], 'bills': [], 'at': at, 'closed': closed})
    open(f'{R}/waiting.jsonl', 'w').write('\n'.join([
        line('batch-held.a', 'batch-held', 'batch', '2026-01-01T01:10:00Z'), line('bill-split.b', 'bill-split', 'step', '2026-01-01T01:20:00Z'),
        line('question.c', 'question', 'none', '2026-01-01T01:25:00Z'), line('fault.old', 'fault', 'leg', '2026-01-01T00:30:00Z'),
        line('fault.late', 'fault', 'leg', '2026-01-01T03:00:00Z'),
        # another state's item inside the window: its own row counts it, this one does not (final review 2026-12-15)
        line('batch-held.a', 'batch-held', 'batch', '2026-01-01T01:11:00Z').replace('"unit": "zz"', '"unit": "yy"').replace('batch-held.a', 'batch-held.yy'),
        line('bill-split.b', 'bill-split', 'step', '2026-01-01T01:20:00Z', {'at': '2026-01-01T01:30:00Z', 'by': 'x', 'how': 'y'})]) + '\n')
    json.dump({'topic_key': 'made-up-topic', 'bills': {'B1': {'settled_by': 'readers', 'settled_at': '2026-01-01T01:15:00Z'}, 'B2': {'settled_by': 'readers', 'settled_at': '2025-12-01T01:15:00Z'}, 'B5': {'settled_by': 'readers'}, 'B3': {'settled_by': 'Chris Andrews'}, 'B4': {}}},
              open(f'{S}/bill-table-zz.json', 'w'))
    os.makedirs(f'{S}/zz/desk'); w = datetime.datetime(2026, 1, 1, 1, 12, tzinfo=datetime.timezone.utc).timestamp()   # the STOP file of question.c: one question, not two
    open(f'{S}/zz/desk/QUESTION-1.md', 'w').write('x\n'); os.utime(f'{S}/zz/desk/QUESTION-1.md', (w, w))
    sc = f'{t}/scorecard.tsv'
    run('close_state.py', '--profile', P, '--state', 'zz', '--projects', f'{t}/proj', '--scorecard-out', sc, '--local-root', f'{t}/local', '--batch', 'zz-01', '--session', A)
    L = open(sc).read().split('\n'); r = dict(zip(L[0].split('\t'), L[1].split('\t')))
    got = {c: r[c] for c in NEW_COLS}
    assert got == {'auto_writes': '1', 'checks_held': '2', 'checks_failed': '1', 'list_items': '3', 'blocking_items': '2', 'reader_settled': '1', 'bill_splits': '1'}, got
    assert r['questions'] == '2', ('max(1 file, 1 question item) + 1 bill-split item', r['questions'])
    # an ok write check that no automatic write followed (PREVIEW has no `WRITTEN (auto:` line) is a held check, not an auto write
    B2 = f'{S}/write/zz-02'; os.makedirs(B2); json.dump({'set': 'batch-write', 'ok': True}, open(f'{B2}/auto-yes-batch-write.json', 'w'))
    open(f'{B2}/PREVIEW.md', 'w').write('## On yes\n- WRITTEN (desk.py write, on the runner)\n')
    sc3 = f'{t}/scorecard3.tsv'
    run('close_state.py', '--profile', P, '--state', 'zz', '--projects', f'{t}/proj', '--scorecard-out', sc3, '--local-root', f'{t}/local', '--batch', 'zz-02', '--session', A)
    L = open(sc3).read().split('\n'); r = dict(zip(L[0].split('\t'), L[1].split('\t')))
    assert (r['auto_writes'], r['checks_held'], r['checks_failed']) == ('0', '1', '0'), r
    # no --batch: the log-based cells are empty (not measured), the list-based ones still count
    sc2 = f'{t}/scorecard2.tsv'
    run('close_state.py', '--profile', P, '--state', 'zz', '--projects', f'{t}/proj', '--scorecard-out', sc2, '--local-root', f'{t}/local', '--session', A)
    L = open(sc2).read().split('\n'); r = dict(zip(L[0].split('\t'), L[1].split('\t')))
    assert (r['auto_writes'], r['checks_held'], r['checks_failed'], r['list_items']) == ('', '', '', '3'), r


@check
def scorecard_leaves_unknown_counts_empty(t):
    """A count nobody gave is an empty cell, never 0 (a 0 would read as a measured zero)."""
    os.makedirs(t); fake_session(f'{t}/s.jsonl'); out = f'{t}/sc.tsv'
    run('scorecard.py', 'add', '--topic', 'k', '--stage', '5', '--session', f'{t}/s.jsonl', '--in-scope', '12', '--blank', '0', '--out', out)
    L = open(out).read().split('\n')
    r = dict(zip(L[0].split('\t'), L[1].split('\t')))
    assert r['placed'] == '' and r['one_person'] == '' and r['lessons'] == '' and r['unit'] == '' and r['proposal_ids'] == '', r
    assert r['blank'] == '0' and r['in_scope'] == '12', r   # a given zero stays a zero


@check
def scorecard_hours_span_two_sessions_and_counts_waits(t):
    """hours runs from the earliest first turn to the latest last turn across sessions (they may overlap or leave a gap);
    a runner message after 5+ minutes of silence counts one wait."""
    os.makedirs(t); out = f'{t}/sc.tsv'
    def sess(path, turns):
        L = [{'type': k, 'timestamp': ts_, 'message': {'id': ts_, 'model': 'claude-opus-4', 'usage': {'input_tokens': 1, 'output_tokens': 1}, 'content': 'go' if k == 'user' else []}} for k, ts_ in turns]
        open(path, 'w').write('\n'.join(json.dumps(x) for x in L) + '\n')
    # A: 10:00-10:30, with a 20-minute gap ended by a runner message at 10:30. B: 09:00-09:45 (starts earlier, ends before A does)
    sess(f'{t}/a.jsonl', [('user', '2026-12-01T10:00:00Z'), ('assistant', '2026-12-01T10:10:00Z'), ('user', '2026-12-01T10:30:00Z'), ('assistant', '2026-12-01T10:30:30Z')])
    sess(f'{t}/b.jsonl', [('user', '2026-12-01T09:00:00Z'), ('assistant', '2026-12-01T09:45:00Z')])
    run('scorecard.py', 'add', '--topic', 'k', '--stage', '5', '--session', f'{t}/a.jsonl', '--session', f'{t}/b.jsonl', '--out', out)
    L = open(out).read().split('\n')
    r = dict(zip(L[0].split('\t'), L[1].split('\t')))
    assert r['hours'] == '1.51' and r['sessions'] == '2', r      # 09:00 to 10:30:30
    assert r['waits_5min'] == '1', r


@check
def scorecard_out_flag_without_value_is_refused(t):
    """close_state.py must refuse a bare --scorecard-out (exit 2) instead of writing the real default scorecard.
    It is refused before any session file is read, so no profile or batch is needed."""
    p = run('close_state.py', '--profile', f'{t}/none.json', '--state', 'xx', '--session', f'{t}/none.jsonl', '--scorecard-out', ok=False)
    assert p.returncode == 2 and '--scorecard-out' in (p.stderr + p.stdout), (p.returncode, p.stderr)


OP_HEAD = 'date\tperson\tunit\tcause\tfindings\tside_a\tside_b\tfrom'


def op_add(S, pid, cause, unit='xx', a='5|a reason', b='0|b reason', src='test', ok=True):
    return run('one_person.py', 'add', '--stage5', S, '--person', pid, '--unit', unit, '--cause', cause, '--findings', f'{pid}1,{pid}2',
               '--sides', a, b, '--from', src, ok=ok)


def op_rows(S): return [dict(zip(OP_HEAD.split('\t'), l.split('\t'))) for l in open(f'{S}/one-person-cases.tsv').read().splitlines()[1:]]


@check
def one_person_add_appends_a_row(t):
    """`add` writes the header once and appends one row per case: person id, unit, cause, finding ids, both sides and the
    tool. The same case added again is not a second row (a dry run re-run must not double a group), and a person given
    as a name (anything with a space) or a side with no `|` is refused (exit 2) with nothing written."""
    os.makedirs(t)
    op_add(t, 'p1', 'two-sided', a='5|Yes on a ban\tand more', b='2|Yes on carry')
    op_add(t, 'p2', 'two-sided')
    op_add(t, 'p1', 'two-sided', a='5|Yes on a ban\tand more', b='2|Yes on carry')   # the same case again
    L = open(f'{t}/one-person-cases.tsv').read().splitlines()
    assert L[0] == OP_HEAD and len(L) == 3, L
    r = op_rows(t)[0]
    assert re.fullmatch(r'\d{4}-\d\d-\d\d', r['date']) and (r['person'], r['unit'], r['cause'], r['findings'], r['from']) == ('p1', 'xx', 'two-sided', 'p11,p12', 'test'), r
    assert r['side_a'] == '5|Yes on a ban and more' and r['side_b'] == '2|Yes on carry', r
    for bad in (dict(pid='Ann Able'), dict(pid='p3', a='no bar here')):
        p = op_add(t, bad.get('pid', 'p3'), 'two-sided', a=bad.get('a', '5|x'), ok=False)
        assert p.returncode == 2, (bad, p.returncode, p.stderr)
    assert len(open(f'{t}/one-person-cases.tsv').read().splitlines()) == 3


@check
def one_person_group_orders_largest_first(t):
    """`group` writes one-person-cases.md with one section per cause, largest group first, each listing its rows.
    The causes are named so that neither the order they were added nor their names sort them by size."""
    os.makedirs(t); json.dump({'topic_key': 'tp'}, open(f'{t}/topic-profile.json', 'w'))
    for pid in ('a1',): op_add(t, pid, 'alpha')
    for pid in ('b1', 'b2', 'b3'): op_add(t, pid, 'zeta')
    for pid in ('c1', 'c2'): op_add(t, pid, 'mid')
    run('one_person.py', 'group', '--stage5', t, '--local-root', f'{t}/local', '--repo-root', f'{t}/repo')
    md = open(f'{t}/one-person-cases.md').read()
    heads = re.findall(r'^## (\S+) \((\d+) people\)', md, re.M)
    assert heads == [('zeta', '3'), ('mid', '2'), ('alpha', '1')], heads
    assert md.index('b3') < md.index('c1') < md.index('a1'), md


@check
def one_person_group_prints_a_propose_command_only_at_three_or_more(t):
    """A group of 3+ with no proposal yet gets the whole `npm run rulings -- propose` command, with the id, topic, cause,
    count and two example rows filled in and placeholders for what the session must write. A group of 2 gets none, and
    neither does a group whose proposal file (id `one-person.<topic>.<cause>`) is already open in the local root.
    `group` never writes a proposal itself."""
    os.makedirs(t); json.dump({'topic_key': 'tp'}, open(f'{t}/topic-profile.json', 'w'))
    for pid in ('b1', 'b2', 'b3'): op_add(t, pid, 'big', a='5|fresh code', b='3|saved code')
    for pid in ('c1', 'c2'): op_add(t, pid, 'middle')
    G = lambda: run('one_person.py', 'group', '--stage5', t, '--local-root', f'{t}/local', '--repo-root', f'{t}/repo').stdout
    out = G()
    cmds = [l for l in out.splitlines() if l.startswith('npm run rulings -- propose')]
    assert len(cmds) == 1, out
    a = shlex.split(cmds[0])
    val = lambda k: a[a.index(k) + 1]
    assert val('--id') == 'one-person.tp.big' and val('--topic') == 'tp' and val('--kind') == 'coding', a
    assert val('--names-people') == 'true' and val('--names-instruments') == 'true', ('propose needs both (final review I4)', a)
    q = val('--question')
    assert 'big' in q and '3 ' in q and 'b1' in q and 'b2' in q and 'b3' not in q and 'fresh code' in q, q
    for k in ('--reading', '--recommend', '--cost', '--searched', '--nearest'): assert val(k).startswith('<SESSION WRITES'), (k, a)
    assert not os.path.exists(f'{t}/local/proposals'), 'group wrote a proposal'
    os.makedirs(f'{t}/local/proposals')
    open(f'{t}/local/proposals/one-person.tp.big.md', 'w').write('---\nid: one-person.tp.big\nstatus: proposed\n---\n- **Question:** x\n')
    out = G()
    assert 'npm run rulings -- propose' not in out and 'one-person.tp.big' in out and 'open' in out, out


def op_ruling(t, cause, status, extra=''):
    os.makedirs(f'{t}/local', exist_ok=True)
    open(f'{t}/local/one-person.tp.{cause}.md', 'w').write(f'---\nid: one-person.tp.{cause}\nstatus: {status}\n{extra}---\n- **Question:** x\n')


@check
def one_person_recode_writes_only_that_causes_ids(t):
    """`recode` writes the person ids of one cause, once each, and nobody from another cause, and releases them in
    one-person-released.tsv; only when the group's ruling is active. Not active (no file, waiting, proposed): exit 2,
    no ids file, nothing released. The cases stay in the TSV."""
    os.makedirs(t); json.dump({'topic_key': 'tp'}, open(f'{t}/topic-profile.json', 'w'))
    for pid, cause in (('a1', 'x'), ('b1', 'y'), ('a2', 'x'), ('a1', 'x')): op_add(t, pid, cause, a=f'5|{pid}{cause}{len(pid)}')
    op_add(t, 'a1', 'x', a='4|another finding')   # a second case for the same person
    R = lambda: run('one_person.py', 'recode', '--stage5', t, '--cause', 'x', '--out', f'{t}/ids.txt', '--local-root', f'{t}/local', '--repo-root', f'{t}/repo', ok=False)
    for status in (None, 'proposed', 'waiting'):
        if status: op_ruling(t, 'x', status, 'takes_effect_with: rev-9\n' if status == 'waiting' else '')
        p = R()
        assert p.returncode == 2 and not os.path.exists(f'{t}/ids.txt') and not os.path.exists(f'{t}/one-person-released.tsv'), (status, p.returncode, p.stderr)
    op_ruling(t, 'x', 'active')
    # Final review I1: active is not enough; the coder sheet must carry the ruling's id, or the re-code runs without it.
    for sheet in (None, '<!-- generated -->\n## Topic rulings (generated) {all}\n- [one-person.tp.y] other\n'):
        if sheet: open(f'{t}/coder-rulings.md', 'w').write(sheet)
        p = R()
        assert p.returncode == 2 and 'does not carry [one-person.tp.x]' in p.stderr and not os.path.exists(f'{t}/ids.txt') \
            and not os.path.exists(f'{t}/one-person-released.tsv'), (sheet, p.returncode, p.stderr)
    open(f'{t}/coder-rulings.md', 'a').write('- [one-person.tp.x] the group ruling\n')
    assert R().returncode == 0
    assert open(f'{t}/ids.txt').read().split() == ['a1', 'a2'], open(f'{t}/ids.txt').read()
    rel = [l.split('\t') for l in open(f'{t}/one-person-released.tsv').read().splitlines()]
    assert rel[0] == ['date', 'person', 'cause', 'ruling', 'rows'] and [r[1:] for r in rel[1:]] == [['a1', 'x', 'one-person.tp.x', '4'], ['a2', 'x', 'one-person.tp.x', '4']], rel
    assert R().returncode == 0 and len(open(f'{t}/one-person-released.tsv').read().splitlines()) == 3, 'a second recode releases no one twice'
    assert len(op_rows(t)) == 4, 'the cases stay in the TSV'


@check
def one_person_group_counts_people_not_rows(t):
    """Three rows of one person are one person: no propose command, heading "(1 people)", one row shown (the newest).
    A group of three people whose examples must be two different people."""
    os.makedirs(t); json.dump({'topic_key': 'tp'}, open(f'{t}/topic-profile.json', 'w'))
    for i in range(3): op_add(t, 'a1', 'same', a=f'5|case {i}')
    G = lambda: run('one_person.py', 'group', '--stage5', t, '--local-root', f'{t}/local', '--repo-root', f'{t}/repo').stdout
    out = G()
    md = open(f'{t}/one-person-cases.md').read()
    assert 'npm run rulings -- propose' not in out, out
    assert '## same (1 people)' in md and md.count('| a1 |') == 1 and '5/case 2' in md, md
    for pid in ('a2', 'a3'): op_add(t, pid, 'same')
    a = shlex.split([l for l in G().splitlines() if l.startswith('npm run rulings -- propose')][0])
    q = a[a.index('--question') + 1]
    assert q.startswith('3 people') and q.count('a1 (') == 1 and 'a2 (' in q, q


@check
def one_person_group_names_each_proposal_state(t):
    """active -> recode; waiting -> accepted, waits for its revision, do not re-code; refused -> refused. No command."""
    os.makedirs(t); json.dump({'topic_key': 'tp'}, open(f'{t}/topic-profile.json', 'w'))
    for cause in ('ca', 'cw', 'cr'):
        for pid in ('p1', 'p2', 'p3'): op_add(t, pid, cause)
    op_ruling(t, 'ca', 'active'); op_ruling(t, 'cw', 'waiting', 'takes_effect_with: rev-9\n'); op_ruling(t, 'cr', 'refused')
    out = run('one_person.py', 'group', '--stage5', t, '--local-root', f'{t}/local', '--repo-root', f'{t}/repo').stdout
    line = lambda c: [l for l in out.splitlines() if l.startswith(f'{c}:')][0]
    assert 'npm run rulings -- propose' not in out, out
    assert 'is active' in line('ca') and 'recode' in line('ca'), line('ca')
    assert 'accepted, waits for rev-9; do not re-code yet' in line('cw') and 'recode' not in line('cw'), line('cw')
    assert 'was refused' in line('cr') and 'a new proposal needs a new cause key' in line('cr') and 'recode' not in line('cr'), line('cr')


@check
def one_person_refuses_a_row_with_the_wrong_number_of_columns(t):
    """group and recode refuse a TSV row that does not have 8 columns, naming its line (exit 2)."""
    os.makedirs(t); json.dump({'topic_key': 'tp'}, open(f'{t}/topic-profile.json', 'w'))
    op_add(t, 'a1', 'x')
    open(f'{t}/one-person-cases.tsv', 'a').write('2026-12-11\ta2\txx\tx\n')
    for args in (('group',), ('recode', '--cause', 'x', '--out', f'{t}/ids.txt')):
        p = run('one_person.py', *args, '--stage5', t, '--local-root', f'{t}/local', '--repo-root', f'{t}/repo', ok=False)
        assert p.returncode == 2 and 'line 3' in p.stderr and '4 columns' in p.stderr, (args, p.returncode, p.stderr)


OP_FIX = os.path.join(TOOLS, 'fixtures', 'one-person-holds')


@check
def one_person_holds_match_the_shared_fixture(t):
    """The hold rule in Python (one_person.py held, read by run_recipe.py and write-batch.sh) is the rule in
    lib/stage5OnePerson.ts: the same fixture, checked by onePersonHold.test.ts too. Only seat causes hold
    (summary-checkers-disagree does not); an unknown cause holds, with a warning; a release holds no case dated on or
    before it, and a newer case holds again."""
    want = json.load(open(f'{OP_FIX}/expected.json'))
    p = run('one_person.py', 'held', '--stage5', OP_FIX)
    got = {l.split('\t')[0]: l.split('\t')[1].split(',') for l in p.stdout.splitlines() if l.strip()}
    assert got == want['held'], got
    for c in want['warn_causes']: assert c in p.stderr and 'warning' in p.stderr.lower(), p.stderr


@check
def one_person_hold_keeps_a_held_person_out_of_the_write(t):
    """A held person who already has a code file (a fresh-vs-saved-code re-test) is not in pids.txt (run_recipe.py
    write_pids) and is in skip-ids.txt, which write-batch.sh passes to the writer (a stub npx: no writer runs)."""
    S, B = f'{t}/stage5', f'{t}/stage5/write/xx-01'
    os.makedirs(f'{S}/codes'); os.makedirs(B)
    for pid in ('a', 'b', 'c'): json.dump({'politician_id': pid}, open(f'{S}/codes/{pid}.json', 'w'))
    open(f'{S}/roster.tsv', 'w').write('politician_id\tfull_name\tlevel\tstate\n' + ''.join(f'{p}\t{p.upper()}\tstate\txx\n' for p in 'abc'))
    open(f'{S}/one-person-cases.tsv', 'w').write(OP_HEAD + '\n' + '2026-12-11\ta\txx\tfresh-vs-saved-code\tf\t5|x\t3|y\tretest\n'
                                              + '2026-12-11\tc\txx\tsummary-checkers-disagree\tf\tpass|x\tfail|y\tsummary-write\n')
    sys.path.insert(0, TOOLS)
    import importlib; rr = importlib.import_module('run_recipe')
    rr.write_pids({'codes': f'{S}/codes', 'roster': f'{S}/roster.tsv', 'level': 'state', 'state': 'xx', 'stage5': S}, B)
    assert open(f'{B}/pids.txt').read().split() == ['b', 'c'], open(f'{B}/pids.txt').read()
    bin_ = f'{t}/bin'; os.makedirs(bin_); open(f'{bin_}/npx', 'w').write('#!/bin/sh\nexit 0\n'); os.chmod(f'{bin_}/npx', 0o755)
    p = subprocess.run(['zsh', os.path.join(TOOLS, 'write-batch.sh'), S, B, 'tp', 'state:xx', '0'], capture_output=True, text=True,
                       env={**os.environ, 'PATH': f'{bin_}:{os.environ["PATH"]}'})
    assert p.returncode == 0, p.stderr
    assert open(f'{B}/skip-ids.txt').read().split() == ['a'], open(f'{B}/skip-ids.txt').read()
    assert open(f'{B}/pids-write.txt').read().split() == ['b', 'c'], open(f'{B}/pids-write.txt').read()
    open(f'{S}/one-person-cases.tsv', 'a').write('2026-12-11\tb\txx\n')   # malformed: the write must not run
    p = subprocess.run(['zsh', os.path.join(TOOLS, 'write-batch.sh'), S, B, 'tp', 'state:xx', '0'], capture_output=True, text=True,
                       env={**os.environ, 'PATH': f'{bin_}:{os.environ["PATH"]}'})
    assert p.returncode != 0 and 'one-person' in p.stderr, (p.returncode, p.stderr)


@check
def one_person_group_min_asks_for_a_smaller_group(t):
    """`group --min 1` prints the propose command for a group of one person; the default (3) does not."""
    os.makedirs(t); json.dump({'topic_key': 'tp'}, open(f'{t}/topic-profile.json', 'w'))
    op_add(t, 'a1', 'lonely')
    G = lambda *x: run('one_person.py', 'group', '--stage5', t, '--local-root', f'{t}/local', '--repo-root', f'{t}/repo', *x).stdout
    assert 'npm run rulings -- propose' not in G()
    out = G('--min', '1')
    assert 'npm run rulings -- propose --id one-person.tp.lonely' in out, out


@check
def one_person_recode_refuses_a_malformed_release_file(t):
    """recode checks every row of one-person-released.tsv has 5 columns and a whole-number rows cell before appending
    (exit 2, nothing written); an old 4-column file (released by date) is refused with its own message."""
    os.makedirs(t); json.dump({'topic_key': 'tp'}, open(f'{t}/topic-profile.json', 'w'))
    op_add(t, 'a1', 'x'); op_ruling(t, 'x', 'active'); open(f'{t}/coder-rulings.md', 'w').write('- [one-person.tp.x] r\n')
    H = 'date\tperson\tcause\truling\trows\n'
    for rel, want in ((H + '2026-12-11\ta9\tx\n', 'line 2'), (H + '2026-12-11\ta9\tx\tone-person.tp.x\tmany\n', 'not a whole number'),
                      ('date\tperson\tcause\truling\n2026-12-11\ta9\tx\tone-person.tp.x\n', 'old release file')):
        open(f'{t}/one-person-released.tsv', 'w').write(rel)
        p = run('one_person.py', 'recode', '--stage5', t, '--cause', 'x', '--out', f'{t}/ids.txt', '--local-root', f'{t}/local', '--repo-root', f'{t}/repo', ok=False)
        assert p.returncode == 2 and want in p.stderr and not os.path.exists(f'{t}/ids.txt'), (want, p.returncode, p.stderr)
        assert open(f'{t}/one-person-released.tsv').read() == rel
        assert run('one_person.py', 'held', '--stage5', t, ok=False).returncode == 2, 'held refuses the same file'


@check
def one_person_release_is_by_row_position_and_add_after_it_holds_again(t):
    """Final review I2: a release records the case rows at that moment; a row after it holds again, even dated the
    same day. `add` drops a repeat only among the rows after the latest release of that person and cause, so the same
    case found again after a release is a new row and holds; bill_table.py questions (keep_released) never re-adds a
    released person for the same findings."""
    os.makedirs(t); json.dump({'topic_key': 'tp'}, open(f'{t}/topic-profile.json', 'w'))
    op_add(t, 'a1', 'x'); op_add(t, 'b1', 'x'); op_ruling(t, 'x', 'active'); open(f'{t}/coder-rulings.md', 'w').write('- [one-person.tp.x] r\n')
    held = lambda: run('one_person.py', 'held', '--stage5', t).stdout.split()
    assert held() == ['a1', 'x', 'b1', 'x'], held()
    run('one_person.py', 'recode', '--stage5', t, '--cause', 'x', '--out', f'{t}/ids.txt', '--local-root', f'{t}/local', '--repo-root', f'{t}/repo')
    assert held() == [], held()
    op_add(t, 'a1', 'x')   # the same case again, the same day, after the release: a new row that holds again
    assert len(op_rows(t)) == 3 and held() == ['a1', 'x'], (op_rows(t), held())
    op_add(t, 'a1', 'x')   # and once held, a repeat is dropped again
    assert len(op_rows(t)) == 3, op_rows(t)
    sys.path.insert(0, TOOLS)
    import importlib; op = importlib.import_module('one_person'); importlib.reload(op)
    sys.path.remove(TOOLS)
    assert op.add(t, 'b1', 'xx', 'x', ['b12', 'b11'], '5|b', '0|b', 'bill_table', keep_released=True) is False, 'released, same findings: not re-added'
    assert op.add(t, 'b1', 'xx', 'x', ['b13'], '5|b', '0|b', 'bill_table', keep_released=True) is True, 'new findings: a new case'
    assert held() == ['a1', 'x', 'b1', 'x'], held()


@check
def bill_table_questions_lists_two_sided_people_as_cases_not_questions(t):
    """A person with Yes acts on both sides of the middle rung is a one-person case (spec 6.4): a row in
    <stage5>/one-person-cases.tsv (cause yes-both-sides-of-middle, the state as unit, both sides' acts), and not a
    question in the --out file. A flagged bill is still a question there."""
    S = store(t, {'a': [('XX-HB-1-2025', 'yea', 'none'), ('XX-HB-2-2025', 'sponsor', 'none')],
                  'c': [('XX-HB-1-2025', 'yea', 'none')]},
              {'XX-HB-1-2025': 'x', 'XX-HB-2-2025': 'y'})
    os.makedirs(f'{t}/s5')
    json.dump({'topic_key': 'tp', 'bills': {'XX-HB-1-2025': {'rung': 4}, 'XX-HB-2-2025': {'rung': 2, 'flag': 'Is a fee cut rung 4?'}}}, open(f'{t}/s5/bill-table-xx.json', 'w'))
    open(f'{t}/ids', 'w').write('a c\n')
    p = run('bill_table.py', 'questions', f'{t}/s5/bill-table-xx.json', '--store', S, '--ids', f'{t}/ids', '--out', f'{t}/q.md')
    md = open(f'{t}/q.md').read()
    assert 'Is a fee cut rung 4?' in md and '- a:' not in md and 'a: ' not in md, md
    rows = op_rows(f'{t}/s5')
    assert [(r['person'], r['unit'], r['cause'], r['from']) for r in rows] == [('a', 'xx', 'yes-both-sides-of-middle', 'bill_table')], rows
    assert sorted(rows[0]['findings'].split(',')) == ['a0', 'a1'], rows
    assert 'XX-HB-2-2025 r2 sponsor' in rows[0]['side_a'] and 'XX-HB-1-2025 r4 yea' in rows[0]['side_b'], rows
    assert '1 flagged bill(s)' in p.stdout and '1 one-person case(s)' in p.stdout, p.stdout
    # Final review I2: once released (recode under an active ruling on the sheet), a re-run of questions on the same
    # findings does not add the person again, so they stay released.
    op_ruling(f'{t}/s5', 'yes-both-sides-of-middle', 'active'); open(f'{t}/s5/coder-rulings.md', 'w').write('- [one-person.tp.yes-both-sides-of-middle] r\n')
    run('one_person.py', 'recode', '--stage5', f'{t}/s5', '--cause', 'yes-both-sides-of-middle', '--topic', 'tp', '--out', f'{t}/ids.txt',
        '--local-root', f'{t}/s5/local', '--repo-root', f'{t}/s5/repo')
    run('bill_table.py', 'questions', f'{t}/s5/bill-table-xx.json', '--store', S, '--ids', f'{t}/ids', '--out', f'{t}/q.md')
    assert len(op_rows(f'{t}/s5')) == 1 and run('one_person.py', 'held', '--stage5', f'{t}/s5').stdout.strip() == '', op_rows(f'{t}/s5')


def impact_fixture(t, people, rungs, codes):
    """A stage5 folder for rule_impact.py: bill-table-xx.json from {bill: rung}, codes/<pid>.json from {pid: rung|outcome}."""
    S = store(t, people, {b: 'text' for b in rungs})
    os.makedirs(f'{t}/s5/codes')
    json.dump({'topic_key': 'tp', 'bills': {b: {'rung': r, 'why': 'w', 'flag': ''} for b, r in rungs.items()}}, open(f'{t}/s5/bill-table-xx.json', 'w'))
    json.dump({'topic_key': 'tp', 'bills': {'XX-HB-99-2025': {'rung': 1}}}, open(f'{t}/s5/bill-table-xx.json.bak-old', 'w'))   # never read
    for pid, c in codes.items():
        json.dump({'politician_id': pid, 'outcome': 'seated', 'value': c} if isinstance(c, int) else {'politician_id': pid, 'outcome': c},
                  open(f'{t}/s5/codes/{pid}.json', 'w'))
    return S


def impact(t, S, changes, *extra, ok=False):
    open(f'{t}/ch.tsv', 'w').write('# a note line\n' + ''.join(f'{b}\t{r}\n' for b, r in changes.items()))
    return run('rule_impact.py', 'check', '--stage5', f'{t}/s5', '--store', S, '--sides', '1,2,3/4,5', '--changes', f'{t}/ch.tsv', *extra, ok=ok)


@check
def rule_impact_warns_when_a_record_turns_two_sided_and_is_quiet_when_nothing_moves(t):
    """Positive control first: a rung 2 seat whose other Yes bill moves to rung 4 turns two-sided (exit 1, named). The same
    bill moved to rung 3 moves nobody (exit 0, no sign). A .bak table is never read (its bill would be unknown)."""
    S = impact_fixture(t, {'a': [('XX-HB-1-2025', 'yea', 'none'), ('XX-HB-2-2025', 'sponsor', 'none')]},
                       {'XX-HB-1-2025': 2, 'XX-HB-2-2025': None}, {'a': 2})
    p = impact(t, S, {'XX-HB-2-2025': 4})
    assert p.returncode == 1 and '[two-sided] 1 record(s) turn two-sided' in p.stdout and 'a code 2 plain 2 -> two-sided' in p.stdout, p.stdout
    q = impact(t, S, {'XX-HB-2-2025': 3})
    assert q.returncode == 0 and 'WARNING SIGNS: 0' in q.stdout and 'matches the code on file for 1/1' in q.stdout, q.stdout
    r = impact(t, S, {'XX-HB-99-2025': 3})
    assert r.returncode == 2 and 'in no bill table' in r.stderr, r.stderr


@check
def rule_impact_warns_on_moved_seats_other_side_backers_and_gated_bills(t):
    """Twelve rung 5 seats rest on one bill: moving it to rung 4 is `seats-move`. Backers seated at rung 2 of a bill moved
    to rung 4 are `other-side`. A bill whose Yes acts are mostly gated (near-unanimous) is `gated`."""
    people = {f'p{i}': [('XX-HB-5-2025', 'yea', 'none')] for i in range(12)}
    people.update({f'q{i}': [('XX-HB-6-2025', 'yea', 'none'), ('XX-HB-7-2025', 'yea', 'gate-near-unanimous')] for i in range(3)})
    people['r'] = [('XX-HB-7-2025', 'yea', 'none')]
    S = impact_fixture(t, people, {'XX-HB-5-2025': 5, 'XX-HB-6-2025': 2, 'XX-HB-7-2025': None},
                       {**{f'p{i}': 5 for i in range(12)}, **{f'q{i}': 2 for i in range(3)}, 'r': 'no-stance'})
    p = impact(t, S, {'XX-HB-5-2025': 4})
    assert p.returncode == 1 and '[seats-move] XX-HB-5-2025: 12 seat(s)' in p.stdout, p.stdout
    q = impact(t, S, {'XX-HB-6-2025': 4})
    assert q.returncode == 1 and '[other-side] XX-HB-6-2025: 3 of 3 seated backers' in q.stdout, q.stdout
    r = impact(t, S, {'XX-HB-7-2025': 3})
    assert '[gated] XX-HB-7-2025: 3 of 4 Yes acts are near-unanimous' in r.stdout, r.stdout


@check
def rule_impact_row_override_changes_before(t):
    """Decision checker spec 5.1: the replay gives the bill its pre-stop-1 row (--row) in place of the live one, so
    "before" is the table author's guess, not Chris's answer."""
    S = impact_fixture(t, {'a': [('XX-HB-1-2025', 'yea', 'none')]}, {'XX-HB-1-2025': 4}, {'a': 4})
    open(f'{t}/row.json', 'w').write(json.dumps({'rung': 2, 'why': 'w', 'flag': 'q?'}))
    p = impact(t, S, {'XX-HB-1-2025': 4})
    assert 'XX-HB-1-2025: 4 -> 4' in p.stdout, p.stdout
    q = impact(t, S, {'XX-HB-1-2025': 4}, '--row', f'XX-HB-1-2025={t}/row.json')
    assert 'XX-HB-1-2025: 2 -> 4' in q.stdout, q.stdout


@check
def rule_impact_uncoded_backers_leave_control(t):
    """--uncoded <bill>: that bill's backers count as having no code on file (live, a flagged bill's people are held and
    uncoded), so they leave the control and `other-side` cannot fire for them."""
    people = {f'q{i}': [('XX-HB-6-2025', 'yea', 'none')] for i in range(3)}
    S = impact_fixture(t, people, {'XX-HB-6-2025': 2}, {f'q{i}': 2 for i in range(3)})
    p = impact(t, S, {'XX-HB-6-2025': 4})
    assert '[other-side]' in p.stdout and 'for 3/3' in p.stdout, p.stdout
    q = impact(t, S, {'XX-HB-6-2025': 4}, '--uncoded', 'XX-HB-6-2025')
    assert '[other-side]' not in q.stdout and 'for 0/0' in q.stdout and '3 read by hand' in q.stdout, q.stdout


@check
def rule_impact_function_matches_cli(t):
    """impact() returns the signs the CLI prints."""
    people = {f'p{i}': [('XX-HB-5-2025', 'yea', 'none')] for i in range(12)}
    S = impact_fixture(t, people, {'XX-HB-5-2025': 5}, {f'p{i}': 5 for i in range(12)})
    sys.path.insert(0, TOOLS); import importlib; ri = importlib.import_module('rule_impact'); importlib.reload(ri); sys.path.remove(TOOLS)
    rows = ri.load_rows(f'{t}/s5'); F = ri.load_findings(S, 'tp')
    r = ri.impact(rows, {'XX-HB-5-2025': 4}, ri.parse_sides('1,2,3/4,5'), F, f'{t}/s5', 'tp')
    assert [x['kind'] for x in r['signs']] == ['seats-move'] and r['people'] == 12 and r['control'] == [12, 12], r
    assert '[seats-move]' in impact(t, S, {'XX-HB-5-2025': 4}).stdout


@check
def rule_impact_verify_scores_predictions_against_the_codes_after_the_recode(t):
    """The learning measurement: `verify` reads the saved run and the codes on file now. A code that differs from the
    prediction is a MISS (exit 1); once the code matches, exit 0. --log appends one row per run."""
    S = impact_fixture(t, {'a': [('XX-HB-1-2025', 'yea', 'none'), ('XX-HB-2-2025', 'yea', 'none')]},
                       {'XX-HB-1-2025': 4, 'XX-HB-2-2025': None}, {'a': 4})
    impact(t, S, {'XX-HB-2-2025': 5}, '--out', f'{t}/run.json', '--log', f'{t}/log.tsv')
    tb = json.load(open(f'{t}/s5/bill-table-xx.json')); tb['bills']['XX-HB-2-2025']['rung'] = 5; json.dump(tb, open(f'{t}/s5/bill-table-xx.json', 'w'))   # applied
    json.dump({'politician_id': 'a', 'outcome': 'seated', 'value': 4}, open(f'{t}/s5/codes/a.json', 'w'))
    p = run('rule_impact.py', 'verify', '--run', f'{t}/run.json', ok=False)
    assert p.returncode == 1 and 'MISS a: predicted 5, code on file now 4' in p.stdout, p.stdout
    json.dump({'politician_id': 'a', 'outcome': 'seated', 'value': 5}, open(f'{t}/s5/codes/a.json', 'w'))
    q = run('rule_impact.py', 'verify', '--run', f'{t}/run.json', ok=False)
    assert q.returncode == 0 and '1/1 predictions hold' in q.stdout, q.stdout
    rows = list(csv.reader(open(f'{t}/log.tsv'), delimiter='\t'))
    assert rows[0][:3] == ['date', 'topic', 'changes'] and rows[1][1:4] == ['tp', '1', '1'], rows


@check
def rule_impact_verify_scores_only_applied_changes_and_recoded_people(t):
    """Lessons 2026-12-16 gun-policy 5-3 and 2026-12-17 5-1: verify counted 137 people never re-coded as held predictions,
    and scored 10 misses on two changes held after the check and never applied. It now scores a person only when every
    bill that moved them is applied in the table now AND their code was written after the run file; it names the rest."""
    S = impact_fixture(t, {'a': [('XX-HB-2-2025', 'yea', 'none')], 'b': [('XX-HB-3-2025', 'yea', 'none')], 'c': [('XX-HB-2-2025', 'yea', 'none')]},
                       {'XX-HB-2-2025': None, 'XX-HB-3-2025': None}, {'a': 'no-stance', 'b': 'no-stance', 'c': 'no-stance'})
    impact(t, S, {'XX-HB-2-2025': 5, 'XX-HB-3-2025': 5}, '--out', f'{t}/run.json')
    old = os.path.getmtime(f'{t}/run.json') - 60
    for pid in 'abc': os.utime(f'{t}/s5/codes/{pid}.json', (old, old))
    tb = json.load(open(f'{t}/s5/bill-table-xx.json')); tb['bills']['XX-HB-2-2025']['rung'] = 5; json.dump(tb, open(f'{t}/s5/bill-table-xx.json', 'w'))
    json.dump({'politician_id': 'a', 'outcome': 'seated', 'value': 5}, open(f'{t}/s5/codes/a.json', 'w'))
    new = os.path.getmtime(f'{t}/run.json') + 60; os.utime(f'{t}/s5/codes/a.json', (new, new))
    p = run('rule_impact.py', 'verify', '--run', f'{t}/run.json', ok=False)
    assert p.returncode == 0 and '1/1 predictions hold' in p.stdout, p.stdout
    assert 'not scored: 1 on a change not applied now (XX-HB-3-2025)' in p.stdout and 'not scored: 1 not re-coded since the check' in p.stdout, p.stdout
    assert 'MISS' not in p.stdout, p.stdout


@check
def rule_impact_reads_a_yea_to_kill_the_bill_as_a_vote_against_it(t):
    """Review of #2246: the check read the literal act, so a Yea on a motion to kill the bill (`against_bill`) counted as
    backing it, and a Nay on that motion (a vote for the bill) was dropped. It reads `act_for_bill`, as bill_table does."""
    S = impact_fixture(t, {'k': [('XX-HB-1-2025', 'yea', 'none'), ('XX-HB-2-2025', 'yea', 'none')],
                           'f': [('XX-HB-1-2025', 'nay', 'none'), ('XX-HB-2-2025', 'yea', 'none')]},
                       {'XX-HB-1-2025': 2, 'XX-HB-2-2025': None}, {'k': 'no-stance', 'f': 2})
    for pid in ('k', 'f'):
        p = f'{S}/findings/{pid}.json'; d = json.load(open(p)); d['findings'][0]['against_bill'] = True; json.dump(d, open(p, 'w'))
    p = impact(t, S, {'XX-HB-2-2025': 4})
    assert p.returncode == 1 and '[two-sided] 1 record(s) turn two-sided' in p.stdout and 'f code 2 plain 2 -> two-sided' in p.stdout \
        and 'k code' not in p.stdout, p.stdout   # k's Yea to kill HB 1 is a No: k is a new seat (below its sign), never two-sided


@check
def rule_impact_refuses_sides_that_leave_a_middle_rung(t):
    """Review of #2246: the plain rule has no middle rung, so sides like 1,2/4,5 dropped rung 3 acts (a rung 3 seat read
    as blank) and refused a change to rung 3 as "not a rung". Sides must split 1..n with no gap and no overlap (exit 2)."""
    S = impact_fixture(t, {'a': [('XX-HB-1-2025', 'yea', 'none')]}, {'XX-HB-1-2025': 3}, {'a': 3})
    open(f'{t}/ch.tsv', 'w').write('XX-HB-1-2025\t4\n')
    for bad in ('1,2/4,5', '1,2,3/3,4,5', '2,3/4,5'):
        p = run('rule_impact.py', 'check', '--stage5', f'{t}/s5', '--store', S, '--sides', bad, '--changes', f'{t}/ch.tsv', ok=False)
        assert p.returncode == 2 and 'no middle rung' in p.stderr, (bad, p.returncode, p.stdout, p.stderr)
    assert impact(t, S, {'XX-HB-1-2025': 4}).returncode in (0, 1)


@check
def rule_impact_control_leaves_out_per_vote_and_uncoded_people(t):
    """Review of #2246: a backer of a per_vote bill, or one with no code on file, counted as a control mismatch while
    staying in the denominator, so enough of them raised `control` whatever the rule. They are read by hand and left out."""
    people = {f'a{i}': [('XX-HB-1-2025', 'yea', 'none')] for i in range(4)}
    people.update({f'v{i}': [('XX-HB-1-2025', 'yea', 'none'), ('XX-HB-3-2025', 'yea', 'none')] for i in range(3)})
    people['u'] = [('XX-HB-1-2025', 'yea', 'none')]
    S = impact_fixture(t, people, {'XX-HB-1-2025': 4, 'XX-HB-2-2025': None, 'XX-HB-3-2025': 4},
                       {**{f'a{i}': 4 for i in range(4)}, **{f'v{i}': 4 for i in range(3)}})
    T = f'{t}/s5/bill-table-xx.json'; d = json.load(open(T)); d['bills']['XX-HB-3-2025']['per_vote'] = {'rungs': [4, None]}; json.dump(d, open(T, 'w'))
    p = impact(t, S, {'XX-HB-1-2025': 5})
    assert 'matches the code on file for 4/4' in p.stdout and '4 read by hand' in p.stdout and '[control]' not in p.stdout, p.stdout


@check
def rule_impact_refuses_a_run_that_read_nothing(t):
    """Review of #2246: an empty or wrong --store gave "0 people", no sign, exit 0, so a large move looked harmless. A
    store with no findings file, or none on the topic, is exit 2; a store that holds the topic but no backer is exit 0."""
    S = impact_fixture(t, {'a': [('XX-HB-1-2025', 'yea', 'none')]}, {'XX-HB-1-2025': 5, 'XX-HB-2-2025': None}, {'a': 5})
    os.makedirs(f'{t}/empty/findings')
    p = impact(t, f'{t}/empty', {'XX-HB-1-2025': 4})
    assert p.returncode == 2 and 'no findings file' in p.stderr, (p.returncode, p.stdout, p.stderr)
    q = impact(t, S, {'XX-HB-1-2025': 4}, '--topic', 'other')
    assert q.returncode == 2 and 'no finding on topic other' in q.stderr, (q.returncode, q.stdout, q.stderr)
    r = impact(t, S, {'XX-HB-2-2025': 4})
    assert r.returncode == 0 and '0 people hold' in r.stdout and '1 findings file(s)' in r.stdout, (r.returncode, r.stdout, r.stderr)


@check
def rule_impact_out_makes_its_folder_and_a_crash_is_exit_2(t):
    """Review of #2246: the runbook sends --out to a new dated folder; writing there crashed with exit 1, which reads as
    "warning signs found", and no log row was written. --out makes its folder; any other crash is exit 2."""
    S = impact_fixture(t, {'a': [('XX-HB-1-2025', 'yea', 'none')]}, {'XX-HB-1-2025': 5}, {'a': 5})
    p = impact(t, S, {'XX-HB-1-2025': 4}, '--out', f'{t}/rule-impact-2026-12-15/run.json', '--log', f'{t}/log.tsv')
    assert p.returncode in (0, 1) and os.path.exists(f'{t}/rule-impact-2026-12-15/run.json') and os.path.exists(f'{t}/log.tsv'), (p.returncode, p.stderr)
    open(f'{t}/s5/codes/a.json', 'w').write('{not json')
    q = impact(t, S, {'XX-HB-1-2025': 4})
    assert q.returncode == 2, (q.returncode, q.stderr[-300:])


@check
def next_step_self_test_passes(t):
    """next_step.py's positive control (a fake topic folder walks every stage; each stage file removed alone must be
    reported) runs with the other checks, so a change to desk.py's picker or a stage file name that breaks it shows here."""
    r = run('next_step.py', '--self-test', ok=False)
    assert r.returncode == 0 and 'all checks pass' in r.stdout, r.stdout + r.stderr

@check
def switch_reads_only_an_active_ruling_as_on(t):
    """The draft-writes switch (process.draft-writes-free): only `status: active` is on; any other status or a missing
    file is off and says why. Both readers (_switch.py, draftWritesSwitch.ts) honour STAGE5_SWITCH_FILE."""
    sys.path.insert(0, TOOLS)
    import _switch
    os.makedirs(t, exist_ok=True)
    def ruling(status):
        p = f'{t}/{status}.md'; open(p, 'w').write(f'---\nid: process.draft-writes-free\nstatus: {status}\n---\n- body\n'); return p
    old = os.environ.get('STAGE5_SWITCH_FILE')
    try:
        os.environ['STAGE5_SWITCH_FILE'] = ruling('active')
        ok, why = _switch.draft_writes_free(); assert ok, why
        os.environ['STAGE5_SWITCH_FILE'] = ruling('replaced')
        ok, why = _switch.draft_writes_free(); assert not ok and 'replaced' in why, (ok, why)
        os.environ['STAGE5_SWITCH_FILE'] = f'{t}/nope.md'
        ok, why = _switch.draft_writes_free(); assert not ok and 'missing' in why, (ok, why)
        for name, body in (('body', b'---\nid: x\n---\nstatus: active\n'), ('quoted', b'---\nstatus: "active"\n---\n'),
                           ('binary', b'---\nstatus: active\n\xff\xfe\n---\n')):
            os.environ['STAGE5_SWITCH_FILE'] = f'{t}/{name}.md'; open(os.environ['STAGE5_SWITCH_FILE'], 'wb').write(body)
            ok, why = _switch.draft_writes_free(); assert not ok, (name, ok, why)
    finally:
        if old is None: os.environ.pop('STAGE5_SWITCH_FILE', None)
        else: os.environ['STAGE5_SWITCH_FILE'] = old


def _blocking_fixture(t, kind='waiting'):
    """A topic `tp` whose research folder holds one blocking item (kind 'waiting') or whose rulings roots hold one open ladder
    proposal (kind 'ladder'); returns (research folder, rulings env, the blocking id). Roots are temp folders (test mode)."""
    R = f'{t}/s3-prep-tp'; os.makedirs(R, exist_ok=True); repo, local = f'{t}/rrepo', f'{t}/rlocal'
    os.makedirs(repo, exist_ok=True); os.makedirs(f'{local}/proposals', exist_ok=True)
    env = {'STAGE5_RULINGS_REPO': repo, 'STAGE5_RULINGS_LOCAL': local}
    if kind == 'waiting':
        run('waiting.py', 'add', '--research', R, '--kind', 'question', '--topic', 'tp', '--blocks', 'topic', '--short', 'q1',
            '--what', 'which rung is a sunset clause', '--answer-with', 'x')
        return R, env, 'question.tp.all.q1'
    open(f'{local}/proposals/tp.ladder-q.md', 'w').write('---\nid: tp.ladder-q\nkind: ladder\nstatus: proposed\nscope:\n  topics:\n    - other\n    - tp\n---\n- body\n')
    open(f'{local}/proposals/zz.other.md', 'w').write('---\nid: zz.other\nkind: ladder\nstatus: proposed\nscope:\n  topics:\n    - zz\n---\n- body\n')
    open(f'{repo}/tp.census-q.md', 'w').write('---\nid: tp.census-q\nkind: census\nstatus: proposed\nscope:\n  topics: all\n---\n- body\n')
    open(f'{repo}/tp.answered.md', 'w').write('---\nid: tp.answered\nkind: ladder\nstatus: active\nscope:\n  topics: all\n---\n- body\n')
    return R, env, 'tp.ladder-q'


@check
def a_held_batch_is_skipped_and_an_unheld_written_state_is_approved(t):
    """Spec 2026-12-12 §5.1: on a held batch the desk files a batch-held item and moves on. desk.pick_state and
    next_step.decide skip a state with an OPEN batch-held item, or a fault that blocks a batch (`skip <xx>: waits on
    <id>`), and take the next; a written state with no open item is offered for `desk.py write --auto` (approve only),
    never "tell the runner". A fault that blocks nothing, and a closed item, hold nothing."""
    sys.path.insert(0, TOOLS)
    import importlib, desk as dk, next_step, blocked
    for m in (blocked, dk, next_step): importlib.reload(m)
    sys.path.remove(TOOLS)
    R = f'{t}/s3-prep-tp'; os.makedirs(f'{R}/stage5'); os.makedirs(f'{t}/rr'); os.makedirs(f'{t}/rl/proposals')
    add = lambda kind, xx, short, blocks: run('waiting.py', 'add', '--research', R, '--kind', kind, '--topic', 'tp', '--unit', xx,
                                              '--short', short, '--blocks', blocks, '--what', 'w', '--answer-with', 'a').stdout.strip()
    rows = [('1', 'Kansas', 'ks', False), ('2', 'North Dakota', 'nd', False), ('3', 'Colorado', 'co', False)]
    st = {'KS': 'to approve', 'ND': 'not started', 'CO': 'not started'}
    def ns():
        old = {k: os.environ.get(k) for k in ('STAGE5_RULINGS_REPO', 'STAGE5_RULINGS_LOCAL')}
        os.environ.update({'STAGE5_RULINGS_REPO': f'{t}/rr', 'STAGE5_RULINGS_LOCAL': f'{t}/rl'})
        try:
            f = next_step.gather('tp', {'id3': 'b', 'id2': 'a', 'date3': '2026-11-01'}, {}, root=t, live=False)
            f.update({'diagnosis': True, 'path': 'source', 'setup': {}, 'status': st, 'federal_open': 0, 'rows_q': rows, 'queue': f'{R}/stage5/STATE-QUEUE.md'})
            return next_step.decide(f)
        finally:
            for k, v in old.items():
                if v is None: os.environ.pop(k, None)
                else: os.environ[k] = v
    assert dk.held_units(R) == {}, 'no list, no holds'
    row, why = dk.pick_state(rows, st, dk.held_units(R))
    assert row[2] == 'ks' and 'desk.py write' in why and '--auto' in why and 'tell the runner' not in why, (row, why)
    s = ns(); assert s['step'].startswith('Stage 5 approve') and '--state ks --auto' in s['command'] and 'your' not in s['stops'], s
    hk = add('batch-held', 'ks', 'ks-01', 'batch')
    assert dk.held_units(R) == {'ks': hk}, dk.held_units(R)
    row, why = dk.pick_state(rows, st, dk.held_units(R)); assert row[2] == 'nd' and f'skip ks: waits on {hk}' in why, (row, why)
    s = ns(); assert s['step'] == 'Stage 5 North Dakota (nd)' and f'skip ks: waits on {hk}' in s['why'], s
    fn = add('fault', 'nd', 'nd-01-write', 'batch'); add('fault', 'co', 'co-x', 'none')
    row, why = dk.pick_state(rows, st, dk.held_units(R)); assert row[2] == 'co' and f'skip nd: waits on {fn}' in why, (row, why)
    run('waiting.py', 'close', '--research', R, '--id', hk, '--by', 'Chris Andrews', '--how', 'fixed')
    row, why = dk.pick_state(rows, st, dk.held_units(R)); assert row[2] == 'ks' and '--auto' in why, 'a closed item holds nothing'
    assert dk.pick_state(rows, {'KS': 'done', 'ND': 'not started'}, {'nd': fn})[0] is None, 'every open state held: nothing to start'
    src = open(os.path.join(TOOLS, 'desk.py')).read(); body = src[src.index('def start():'):src.index('def own_transcript')]
    branch = body[body.index("if status.get(XX) == 'to approve':"):body.index('pf = os.path.join')]
    assert 'APPROVE ONLY' in branch and 'sys.exit(7)' in branch and 'Exit 7: approve only' in dk.__doc__, 'approve only is exit 7, in the header'
    for used in (2, 3, 4, 5, 6): assert f'sys.exit({used})' not in branch, f'exit {used} already means something else'
    T = os.path.normpath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'templates'))
    assert 'exits 7 (approve only)' in open(f'{T}/stage5-card-desk.md').read(), 'the desk card says what to do on exit 7'


@check
def next_step_skips_a_topic_with_a_blocking_item(t):
    """spec §8: a topic with an open `blocks: topic` item, or an open ladder proposal naming it (or `all`), is skipped with
    `skip <topic>: waits on <id>`; an item that blocks something else, a non-ladder proposal, an answered ruling and another
    topic's proposal do not block it."""
    sys.path.insert(0, TOOLS)
    import importlib, blocked, next_step
    for m in (blocked, next_step): importlib.reload(m)
    sys.path.remove(TOOLS)
    pin = {'id3': 'b', 'id2': 'a', 'date3': '2026-11-01'}
    def shown(root, env):
        old = {k: os.environ.get(k) for k in env}; os.environ.update(env)
        try: return next_step.show(next_step.decide(next_step.gather('tp', pin, {}, root=root, live=False)))
        finally:
            for k, v in old.items():
                if v is None: os.environ.pop(k, None)
                else: os.environ[k] = v
    for kind in ('waiting', 'ladder'):
        root = f'{t}/{kind}'; os.makedirs(root)
        R, env, bid = _blocking_fixture(root, kind)
        assert shown(root, env) == f'skip tp: waits on {bid}', (kind, shown(root, env))
    root = f'{t}/none'; os.makedirs(root); R, env, _ = _blocking_fixture(root, 'ladder')
    os.remove(f'{env["STAGE5_RULINGS_LOCAL"]}/proposals/tp.ladder-q.md')
    run('waiting.py', 'add', '--research', f'{root}/s3-prep-tp', '--kind', 'fault', '--topic', 'tp', '--blocks', 'batch', '--short', 'f1', '--what', 'w', '--answer-with', 'x')
    assert not shown(root, env).startswith('skip'), shown(root, env)
    open(f'{env["STAGE5_RULINGS_REPO"]}/all.q.md', 'w').write('---\nid: all.q\nkind: ladder\nstatus: proposed\nscope:\n  topics: all\n---\n')
    assert shown(root, env) == 'skip tp: waits on all.q', shown(root, env)


@check
def run_state_searches_but_does_not_code_while_a_ladder_question_waits(t):
    """spec §8: with a blocking item or an open ladder proposal, steps plan and search run (on record codes that already
    exist); record, recode, code, adopt and check exit 4 printing exactly `topic waits on <id>: searching only`. Step 1
    (record) runs an Opus coding wave, so it stops too (Chris 2026-12-15). An unblocked topic runs all seven."""
    S = f'{t}/s3-prep-tp/stage5'; os.makedirs(S); prof = f'{t}/profile.json'
    json.dump({'topic_key': 'tp', 'label': 'tp', 'research': f'{t}/s3-prep-tp', 'stage5': S, 'control_groups': ['5,2:5']}, open(prof, 'w'))
    rs = lambda env, *a: run('run_state.py', '--profile', prof, '--state', 'xx', '--print', *a, ok=False, env=env)
    for kind in ('waiting', 'ladder'):
        shutil.rmtree(f'{t}/s3-prep-tp', ignore_errors=True); os.makedirs(S)
        R, env, bid = _blocking_fixture(t, kind)
        p = rs(env, '--from', '2', '--until', 'search'); assert p.returncode == 0 and '# step 3: search' in p.stdout, p.stdout + p.stderr
        for step in ('record', 'recode', 'code', 'adopt', 'check'):
            p = rs(env, '--from', {'record': '1', 'recode': '4', 'code': '5', 'adopt': '6', 'check': '7'}[step], '--until', step)
            assert p.returncode == 4 and f'\ntopic waits on {bid}: searching only\n' in p.stdout and 'python3 -I ' not in p.stdout, (kind, step, p.returncode, p.stdout)
        p = rs(env, '--round', 'r1'); assert p.returncode == 4 and f'topic waits on {bid}: searching only' in p.stdout, p.stdout
    empty = {'STAGE5_RULINGS_REPO': f'{t}/e1', 'STAGE5_RULINGS_LOCAL': f'{t}/e2'}
    shutil.rmtree(f'{t}/s3-prep-tp', ignore_errors=True); os.makedirs(S)
    p = rs(empty); assert p.returncode == 0 and '# step 7: check' in p.stdout, p.stdout


@check
def a_topic_with_no_control_groups_is_guarded_at_its_own_step_names(t):
    """A topic with no control groups runs search, code, check (steps 1-3): code and check stop, search runs."""
    S = f'{t}/s3-prep-tp/stage5'; os.makedirs(S); prof = f'{t}/profile.json'
    json.dump({'topic_key': 'tp', 'label': 'tp', 'research': f'{t}/s3-prep-tp', 'stage5': S, 'control_groups': []}, open(prof, 'w'))
    R, env, bid = _blocking_fixture(t, 'waiting')
    rs = lambda *a: run('run_state.py', '--profile', prof, '--state', 'xx', '--print', *a, ok=False, env=env)
    p = rs('--until', 'search'); assert p.returncode == 0 and '# step 1: search' in p.stdout, p.stdout + p.stderr
    for n in ('2', '3'):
        p = rs('--from', n, '--until', n)
        assert p.returncode == 4 and f'topic waits on {bid}: searching only' in p.stdout and 'python3 -I ' not in p.stdout, (n, p.stdout)


@check
def an_unreadable_proposal_or_list_blocks_the_topic_and_says_why(t):
    """A ruling file with no or an unclosed front-matter fence, no id, or a scope the reader does not know blocks with
    `unreadable:<file>`; a broken waiting.jsonl skips that topic in next_step.py and stops run_state.py's coding steps."""
    sys.path.insert(0, TOOLS)
    import importlib, blocked, next_step
    for m in (blocked, next_step): importlib.reload(m)
    sys.path.remove(TOOLS)
    pin = {'id3': 'b', 'id2': 'a', 'date3': '2026-11-01'}
    bad = {'nofence': 'just text\n', 'unclosed': '---\nid: a.b\nstatus: active\n', 'noid': '---\nstatus: active\n---\n',
           'badscope': '---\nid: a.b\nkind: ladder\nstatus: proposed\nscope:\n  levels: [local]\n---\n'}
    for name, text in bad.items():
        root = f'{t}/{name}'; os.makedirs(root); R, env, _ = _blocking_fixture(root, 'ladder')
        os.remove(f'{env["STAGE5_RULINGS_LOCAL"]}/proposals/tp.ladder-q.md')
        os.makedirs(f'{root}/s3-prep-tp', exist_ok=True)
        open(f'{env["STAGE5_RULINGS_LOCAL"]}/proposals/{name}.md', 'w').write(text)
        old = {k: os.environ.get(k) for k in env}; os.environ.update(env)
        try: got = next_step.show(next_step.decide(next_step.gather('tp', pin, {}, root=root, live=False)))
        finally:
            for k, v in old.items():
                if v is None: os.environ.pop(k, None)
                else: os.environ[k] = v
        assert got.startswith(f'skip tp: waits on unreadable:{name}.md (') , (name, got)
    root = f'{t}/badlist'; os.makedirs(f'{root}/s3-prep-tp/stage5'); open(f'{root}/s3-prep-tp/waiting.jsonl', 'w').write('not json\n')
    env = {'STAGE5_RULINGS_REPO': f'{t}/e1', 'STAGE5_RULINGS_LOCAL': f'{t}/e2'}
    old = {k: os.environ.get(k) for k in env}; os.environ.update(env)
    try: got = next_step.show(next_step.decide(next_step.gather('tp', pin, {}, root=root, live=False)))
    finally:
        for k, v in old.items():
            if v is None: os.environ.pop(k, None)
            else: os.environ[k] = v
    assert got.startswith('skip tp: waiting.jsonl unreadable: ') and 'line 1' in got, got
    prof = f'{root}/profile.json'
    json.dump({'topic_key': 'tp', 'label': 'tp', 'research': f'{root}/s3-prep-tp', 'stage5': f'{root}/s3-prep-tp/stage5', 'control_groups': ['5,2:5']}, open(prof, 'w'))
    p = run('run_state.py', '--profile', prof, '--state', 'xx', '--print', '--from', '5', '--until', 'code', ok=False, env=env)
    assert p.returncode == 4 and 'topic waits on unreadable:waiting.jsonl: searching only' in p.stdout and 'line 1' in p.stdout, p.stdout


OT_FIX = os.path.join(HERE, 'fixtures', 'official-text')


def _ot():
    """official_text.py from TOOLS (a tampered copy when --tools points at one)."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('official_text_under_test', os.path.join(TOOLS, 'official_text.py'))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m


def _ot_check(ot, bid, name, meta=None, page=''):
    """check_content on a saved fixture: (True, evidence) or (False, refusal reason)."""
    p = os.path.join(OT_FIX, name); blob = open(p, 'rb').read()
    text = blob.decode('utf-8', 'replace') if name.endswith('.txt') else ot.to_text(blob, p)
    raw = '' if name.endswith('.txt') else blob.decode('utf-8', 'replace')
    try: return True, ot.check_content(ot.parse_id(bid), text, raw, meta or {}, page)
    except ot.Refused as e: return False, str(e)


@check
def official_text_tx_refuses_a_wrong_number_session_or_empty_page(t):
    """TX: the real 89(R) HB 1040 page passes; the same page claimed as HB 1041, as the 88th Legislature, or as special
    session 1 is refused, each for its own reason; the 854-byte "not available" enrolled page is refused; an enrolled resolution passes on its spelled-out number."""
    ot = _ot()
    ok, ev = _ot_check(ot, 'TX-HB-1040-2025', 'tx-hb1040-89r.htm', {'title': 'Relating to the prosecution of the offense of possessing or carrying certain weapons'})
    assert ok and '89(R) HB 1040' in ev and 'title words 100%' in ev, ev
    ok, why = _ot_check(ot, 'TX-HB-1041-2025', 'tx-hb1040-89r.htm'); assert not ok and 'H.B. No. 1041' in why, why
    ok, why = _ot_check(ot, 'TX-SB-1040-2025', 'tx-hb1040-89r.htm'); assert not ok and 'S.B. No. 1040' in why, why
    ok, why = _ot_check(ot, 'TX-HB-1040-2023', 'tx-hb1040-89r.htm'); assert not ok and 'the id is the 88th' in why, why
    ok, why = _ot_check(ot, 'TX-HB-1040-2025', 'tx-hb1040-89r.htm', {'session': (89, '1')}); assert not ok and 'session R, the bill is session 1' in why, why
    ok, ev = _ot_check(ot, 'TX-HB-1-2025', 'tx-hb1-891.htm', {'session': (89, '1')}); assert ok and '89(1) HB 1' in ev, ev
    ok, why = _ot_check(ot, 'TX-HB-1-2025', 'tx-hb1-891.htm', {'session': (89, 'R')}); assert not ok and 'session 1, the bill is session R' in why, why
    ok, why = _ot_check(ot, 'TX-SB-1-2025', 'tx-sb1-89r-enrolled-not-available.htm'); assert not ok and 'characters of text' in why, why
    ok, ev = _ot_check(ot, 'TX-SR-174-2025', 'tx-sr174-89r-enrolled.htm'); assert ok and '89(R) SR 174' in ev, ev   # "SENATE RESOLUTION NO. 174"
    ok, why = _ot_check(ot, 'TX-SR-175-2025', 'tx-sr174-89r-enrolled.htm'); assert not ok and 'SENATE RESOLUTION No. 175' in why, why
    ok, why = _ot_check(ot, 'TX-HR-174-2025', 'tx-sr174-89r-enrolled.htm'); assert not ok and 'HOUSE RESOLUTION No. 174' in why, why
    ok, why = _ot_check(ot, 'TX-HB-1040-2025', 'tx-hb1040-89r.htm', {'title': 'Relating to municipal drainage utility fees and the issuance of revenue bonds'})
    assert not ok and 'title words' in why, why


@check
def official_text_pa_refuses_a_wrong_number_chamber_session_or_printers_number(t):
    """PA: HB 1099 PN 1213 (Session of 2025) passes; as SB 1099, HB 1098, the 2023 session or PN 1214 it is refused."""
    ot = _ot(); u = 'https://www.palegis.us/legislation/bills/text/PDF/2025/0/HB1099/PN1213'
    ok, ev = _ot_check(ot, 'PA-HB-1099-2025', 'pa-hb1099-2025-pn1213.txt', {'url': u, 'title': 'In firearms and other dangerous articles, providing for the offense of undetectable firearms.'})
    assert ok and 'Session of 2025' in ev and 'PN 1213' in ev, ev
    ok, why = _ot_check(ot, 'PA-SB-1099-2025', 'pa-hb1099-2025-pn1213.txt', {'url': u}); assert not ok and 'SENATE BILL No. 1099' in why, why
    ok, why = _ot_check(ot, 'PA-HB-1098-2025', 'pa-hb1099-2025-pn1213.txt', {'url': u}); assert not ok and 'HOUSE BILL No. 1098' in why, why
    ok, why = _ot_check(ot, 'PA-HB-1099-2023', 'pa-hb1099-2025-pn1213.txt', {'url': u}); assert not ok and 'session 2025, the id is 2023-2024' in why, why
    ok, why = _ot_check(ot, 'PA-HB-1099-2025', 'pa-hb1099-2025-pn1213.txt', {'url': u.replace('PN1213', 'PN1214')}); assert not ok and 'asked for 1214' in why, why
    ok, ev = _ot_check(ot, 'PA-HB-1099-2026', 'pa-hb1099-2025-pn1213.txt', {'url': u}); assert ok, ev   # 2026 is the same session
    ok, ev = _ot_check(ot, 'PA-HB-1099-2025', 'pa-hb1099-2025-pn1213.txt', {'url': u.replace('PN1213', 'PN01213')}); assert ok, ev   # zero-padded in old URLs
    # an amended bill lists its prior printer's number first: the current one must be the URL's, and the prior one is refused
    text = open(os.path.join(OT_FIX, 'pa-hb1099-2025-pn1213.txt'), encoding='utf-8').read()
    text = re.sub(r"PRINTER'S\s+NO\.\s*1213", "PRIOR PRINTER'S NO. 301 PRINTER'S NO. 1213", text, count=1)
    assert "PRIOR PRINTER'S NO. 301" in text
    assert 'PN 1213' in ot.check_content(ot.parse_id('PA-HB-1099-2025'), text, '', {'url': u})
    try: ot.check_content(ot.parse_id('PA-HB-1099-2025'), text, '', {'url': u.replace('PN1213', 'PN301')}); assert False, 'a prior printer number passed'
    except ot.Refused as e: assert "printer's number 1213, the URL asked for 301" in str(e), e


@check
def official_text_ma_refuses_a_wrong_number_chamber_or_general_court(t):
    """MA: H 1806 of the 193rd General Court (2023-2024) passes; as S 1806, H 180 or 2025 it is refused."""
    ot = _ot()
    ok, ev = _ot_check(ot, 'MA-H-1806-2023', 'ma-h1806-2023.txt', {'title': 'Ensuring the enforcement of mandatory minimums for firearm related crimes'})
    assert ok and '(2023-2024)' in ev, ev
    ok, why = _ot_check(ot, 'MA-S-1806-2023', 'ma-h1806-2023.txt'); assert not ok and 'SENATE ... No. 1806' in why, why
    ok, why = _ot_check(ot, 'MA-H-180-2023', 'ma-h1806-2023.txt'); assert not ok and 'HOUSE ... No. 180"' in why, why
    ok, why = _ot_check(ot, 'MA-H-1806-2025', 'ma-h1806-2023.txt'); assert not ok and '(2025-2026)' in why, why


@check
def official_text_mi_needs_the_bill_page_to_confirm_the_session_and_document(t):
    """MI: the text prints no session, so the bill page "House Bill 4144 of 2023" must list the fetched document. A wrong
    number, a 2025 id, or a document the page does not list is refused."""
    ot = _ot(); pg = open(os.path.join(OT_FIX, 'mi-billpage-2023-hb4144.htm'), encoding='utf-8').read()
    u = 'https://legislature.mi.gov/documents/2023-2024/billengrossed/House/htm/2023-HEBH-4144.htm'
    ok, ev = _ot_check(ot, 'MI-HB-4144-2023', 'mi-hb4144-2023-engrossed.htm', {'url': u}, pg)
    assert ok and 'House Bill 4144 of 2023 lists the document' in ev and 'title words: not used (MI)' in ev, ev
    ok, why = _ot_check(ot, 'MI-HB-4145-2023', 'mi-hb4144-2023-engrossed.htm', {'url': u}, pg); assert not ok and 'HOUSE BILL No. 4145' in why, why
    ok, why = _ot_check(ot, 'MI-HB-4144-2025', 'mi-hb4144-2023-engrossed.htm', {'url': u}, pg); assert not ok and 'bill page is of 2023' in why, why
    ok, why = _ot_check(ot, 'MI-HB-4144-2023', 'mi-hb4144-2023-engrossed.htm', {'url': u.replace('2023-HEBH', '2023-HEBS')}, pg); assert not ok and 'does not list' in why, why
    ok, why = _ot_check(ot, 'MI-HB-4144-2023', 'mi-hb4144-2023-engrossed.htm', {'url': u}, ''); assert not ok and 'no Michigan bill page' in why, why
    # a bill missing from the dataset reads the bill page's own list (unquoted hrefs): engrossed beats introduced here
    assert ot.mi_pick(pg) == (u, 'billengrossed'), ot.mi_pick(pg)
    assert ot.mi_pick('<a href="/documents/2023-2024/billintroduced/Senate/htm/2023-SIB-0080.htm">i</a> <a href=/documents/2023-2024/publicact/htm/2023-PA-0016.htm>p</a>') == ('https://legislature.mi.gov/documents/2023-2024/publicact/htm/2023-PA-0016.htm', 'publicact')


@check
def official_text_refuses_a_javascript_wall_and_a_block_phrase(t):
    """Virginia's LIS app page (a JavaScript wall, HTTP 200) is refused; so is a long page whose top says
    "enable JavaScript" (the phrase, not the length, refuses it)."""
    ot = _ot()
    ok, why = _ot_check(ot, 'TX-HB-1040-2025', 'va-lis-javascript-wall.htm'); assert not ok, why
    raw = open(os.path.join(OT_FIX, 'tx-hb1040-89r.htm'), encoding='utf-8').read()
    text = 'You need to enable JavaScript to run this app.\n' + ot.to_text(raw.encode(), os.path.join(OT_FIX, 'tx-hb1040-89r.htm'))
    try: ot.check_content(ot.parse_id('TX-HB-1040-2025'), text, raw, {}); assert False, 'a JavaScript wall passed'
    except ot.Refused as e: assert 'enable javascript' in str(e), e


def _ot_ds(root, st, sess, name, bill_id, texts, title='t'):
    d = f'{root}/{st}-1/{st}/{sess}/bill'; os.makedirs(d, exist_ok=True)
    json.dump({'bill': {'bill_id': bill_id, 'title': title, 'description': title, 'texts': texts}}, open(f'{d}/{name}.json', 'w'))


@check
def official_text_resolve_picks_the_session_from_a_finding_or_one_db_row_and_never_guesses(t):
    """A TX number held by the regular and a special session is refused unless a finding's LegSess code or a single DB
    row picks one; the dataset's Enrolled text beats a later Comm Sub; the locator says where the URL came from."""
    ot = _ot(); ds = f'{t}/ds'
    lk = lambda c, v: {'type': v, 'date': '2023-05-01', 'doc_id': 1, 'state_link': f'https://capitol.texas.gov/tlodocs/{c}/billtext/html/HB00106{v[0]}.htm'}
    _ot_ds(ds, 'TX', '2023-2024_88th_Legislature', 'HB106', 11, [lk('88R', 'Introduced'), lk('88R', 'Enrolled'), lk('88R', 'Comm Sub')])
    _ot_ds(ds, 'TX', '2023-2023_88th_Legislature_3rd_Special_Session', 'HB106', 33, [lk('883', 'Introduced')])
    b = ot.parse_id('TX-HB-106-2023')
    try: ot.resolve(b, ds, {}, {}); assert False, 'two sessions resolved with no evidence'
    except ot.Failed as e: assert '2 sessions hold this number' in str(e), e
    m = ot.resolve(b, ds, {}, {'TX-HB-106-2023': ['https://capitol.texas.gov/reports/report.aspx?ID=author&LegSess=883&Code=A1']})
    assert m['url'].endswith('/883/billtext/html/HB00106I.htm') and m['session'] == (88, '3') and m['locator'] == 'dataset', m
    m = ot.resolve(b, ds, {}, {'TX-HB-106-2023': ['https://capitol.texas.gov/reports/report.aspx?ID=author&LegSess=88R&Code=A1']})
    assert m['url'].endswith('HB00106E.htm') and m['version'] == 'Enrolled' and m['session'] == (88, 'R'), m
    row = lambda s, e: {'jurisdiction': 'texas', 'session': s, 'number': 'HB106', 'external_id': e, 'source': 'legiscan', 'url': 'https://legiscan.com/x', 'title': 'Relating to a db title'}
    one = {('TX', 'HB106'): [row('2023-2024 Texas Regular Session', 'legiscan-11')]}
    m = ot.resolve(b, ds, one, {}); assert m['locator'] == 'db+dataset' and m['title'] == 'Relating to a db title' and m['version'] == 'Enrolled', m
    two = {('TX', 'HB106'): [row('2023-2024 Texas Regular Session', 'legiscan-11'), row('883 Texas Special Session', 'ocd-bill/x')]}
    try: ot.resolve(b, ds, two, {}); assert False, 'two DB rows picked a session'
    except ot.Failed as e: assert '2 sessions' in str(e), e
    assert ot.resolve(ot.parse_id('MA-HD-352-2023'), ds, {}, {})['url'] == 'https://malegislature.gov/Bills/193/HD352.pdf'
    try: ot.resolve(ot.parse_id('PA-HB-1-2025'), ds, {}, {}); assert False
    except ot.Failed as e: assert 'not in the dataset' in str(e), e


@check
def official_text_fetch_writes_the_stage5_text_layout_and_logs_every_bill(t):
    """End to end on file:// copies: an ok bill is saved as <id>.<version>.htm plus a .txt whose first line names id,
    version, URL and sha256; a refused bill (a wrong-number claim on the same page) leaves no file; the log names the
    locator and the status of every bill."""
    ds = f'{t}/ds'; out = f'{t}/out'
    src = f'file://{OT_FIX}/tx-hb1040-89r.htm'
    _ot_ds(ds, 'TX', '2025-2026_89th_Legislature', 'HB1040', 7, [{'type': 'Introduced', 'date': '2024-11-12', 'doc_id': 9, 'state_link': src}], 'Relating to the prosecution of the offense of possessing or carrying certain weapons')
    _ot_ds(ds, 'TX', '2025-2026_89th_Legislature', 'HB1041', 8, [{'type': 'Introduced', 'date': '2024-11-12', 'doc_id': 10, 'state_link': src}])
    open(f'{t}/ids.txt', 'w').write('TX-HB-1040-2025\nTX-HB-1041-2025\nPA-HB-1-2025\n')
    os.makedirs(f'{t}/findings')
    p = run('official_text.py', 'fetch', '--ids', f'{t}/ids.txt', '--out', out, '--ds', ds, '--findings', f'{t}/findings', '--pace', '0')
    log = [l.split('\t') for l in open(f'{out}/fetch-log.tsv').read().splitlines()]
    assert log[0] == ['id', 'state', 'status', 'url', 'sha256', 'note'], log[0]
    got = {r[0]: r for r in log[1:]}
    sha = hashlib.sha256(open(f'{OT_FIX}/tx-hb1040-89r.htm', 'rb').read()).hexdigest()
    assert got['TX-HB-1040-2025'][2] == 'ok' and got['TX-HB-1040-2025'][4] == sha and got['TX-HB-1040-2025'][5].startswith('locator: dataset;'), got['TX-HB-1040-2025']
    assert got['TX-HB-1041-2025'][2] == 'refused' and 'H.B. No. 1041' in got['TX-HB-1041-2025'][5], got['TX-HB-1041-2025']
    assert got['PA-HB-1-2025'][2] == 'failed' and got['PA-HB-1-2025'][5].startswith('locator: none;'), got['PA-HB-1-2025']
    files = sorted(os.listdir(out))
    assert files == ['TX-HB-1040-2025.introduced.htm', 'TX-HB-1040-2025.introduced.txt', 'fetch-log.tsv'], files
    first = open(f'{out}/TX-HB-1040-2025.introduced.txt').readline()
    assert first.startswith('# TX-HB-1040-2025 | Introduced | 2024-11-12 | official copy, ') and first.rstrip().endswith(f'sha256 {sha}') and '(dataset doc 9)' in first, first
    p2 = run('official_text.py', 'fetch', '--ids', f'{t}/ids.txt', '--out', out, '--ds', ds, '--findings', f'{t}/findings', '--pace', '0', env={'STAGE5_TEST': '0'})
    assert 'file URL refused outside test mode' in p2.stdout, p2.stdout   # file:// never works for real


@check
def html_marked_reads_michigan_bold_new_words_as_added(t):
    """Michigan prints added words as span.mibillnew {font-weight:bold}; html_marked showed them unmarked while MARKS_NOTE
    told the reader added words show as {+...+} (11 of 27 MI texts, 2026-12-21). A bold SPAN class counts as added on a
    page that strikes by class; a bold paragraph class (p.mibillenactment, a heading) and a bold span on a page with no
    struck class do not."""
    sys.path.insert(0, TOOLS)
    import importlib; br = importlib.import_module('bill_readers'); importlib.reload(br)
    raw = open(os.path.join(HERE, 'fixtures', 'official-text', 'mi-hb4144-2023-engrossed.htm'), 'rb').read().decode('cp1252')
    got = br.html_marked(raw)
    assert re.search(r"\{\+Sec\. 9\. \(1\) An\s+individual who stores", got), got[:2000]
    assert '[-' in got
    page = ('<html><head><style>span.x{text-decoration:line-through} span.n{font-weight:bold} p.h{font-weight:bold}</style></head>'
            '<body><p class=h>ENACTING SECTION 1.</p><p>not more than <span class=x>five</span> <span class=n>ten</span> years</p></body></html>')
    got = br.html_marked(page)
    assert '{+ten+}' in got and '[-five-]' in got and '{+ENACTING' not in got, got
    plain = '<html><head><style>span.n{font-weight:bold}</style></head><body><p>a <span class=n>bold</span> word</p></body></html>'
    assert '{+' not in br.html_marked(plain), br.html_marked(plain)


@check
def official_text_tx_page_title_gate_refuses_a_bill_the_body_only_names(t):
    """The body of HB 1040 (a saved copy with a clause naming H.J.R. No. 3 near its top) passes the text gate for
    TX-HJR-3-2025; the page-title gate ("89(R) HB 1040") is the one that refuses it."""
    ot = _ot()
    raw = open(os.path.join(OT_FIX, 'tx-hb1040-89r-names-hjr3.htm'), encoding='utf-8').read()
    assert 'proposed by H.J.R. No. 3' in raw   # the tamper is present
    ok, why = _ot_check(ot, 'TX-HJR-3-2025', 'tx-hb1040-89r-names-hjr3.htm'); assert not ok and why == 'page title names HB 1040, not HJR 3', why
    ok, ev = _ot_check(ot, 'TX-HB-1040-2025', 'tx-hb1040-89r-names-hjr3.htm'); assert ok, ev


@check
def official_text_bill_number_must_be_in_the_front_matter(t):
    """A clause naming another bill late in the body is not the bill's number: each state's number gate reads the front
    matter only (FRONT). Each control puts the claimed number past the front and pins the front-matter refusal."""
    ot = _ot()
    def late(name, clause):
        p = os.path.join(OT_FIX, name); blob = open(p, 'rb').read()
        text = blob.decode('utf-8', 'replace') if name.endswith('.txt') else ot.to_text(blob, p)
        raw = '' if name.endswith('.txt') else blob.decode('utf-8', 'replace')
        text = text + '\n' + clause + '\n'
        assert len(ot.flat(text)) - len(clause) > 1500 and clause in text   # the clause lands past the front
        return text, raw
    pa_u = 'https://www.palegis.us/legislation/bills/text/PDF/2025/0/HB1099/PN1213'
    mi_pg = open(os.path.join(OT_FIX, 'mi-billpage-2023-hb4144.htm'), encoding='utf-8').read()
    cases = [('TX-HB-2222-2025', 'tx-hb1040-89r.htm', 'as provided by H.B. No. 2222, Acts of the 89th Legislature', {}, '', 1500),
             ('PA-HB-2222-2025', 'pa-hb1099-2025-pn1213.txt', 'as amended by HOUSE BILL No. 2222 of this session', {'url': pa_u}, '', 1500),
             ('MA-H-2222-2023', 'ma-h1806-2023.txt', 'see HOUSE . . . No. 2222', {}, '', 1500),
             ('MI-HB-4999-2023', 'mi-hb4144-2023-engrossed.htm', 'This act does not take effect unless HOUSE BILL NO. 4999 is enacted.',
              {'url': 'https://legislature.mi.gov/documents/2023-2024/billengrossed/House/htm/2023-HEBH-4144.htm'}, mi_pg, 2000)]
    for bid, name, clause, meta, page, front in cases:
        text, raw = late(name, clause)
        try: ot.check_content(ot.parse_id(bid), text, raw, meta, page); assert False, f'{bid}: a late clause passed as the bill number'
        except ot.Refused as e: assert f'in the first {front} characters' in str(e), (bid, str(e))
    text = open(os.path.join(OT_FIX, 'ma-h1806-2023.txt'), encoding='utf-8').read()
    assert 'HOUSE DOCKET No. 1120' in ot.check_content(ot.parse_id('MA-HD-1120-2023'), text, '', {})


@check
def official_text_resolve_refuses_a_db_dataset_disagreement_and_an_unpicked_session(t):
    """resolve refuses, never guesses: (a) the DB row's LegiScan id is not the only dataset bill on disk; (b) the DB holds
    the number in two sessions of the year, the dataset only one, and no finding names the session (a finding's
    LegSess code then resolves it)."""
    ot = _ot(); ds = f'{t}/ds'
    lk = {'type': 'Introduced', 'date': '2023-02-01', 'doc_id': 1, 'state_link': 'https://capitol.texas.gov/tlodocs/88R/billtext/html/HB00106I.htm'}
    _ot_ds(ds, 'TX', '2023-2024_88th_Legislature', 'HB106', 11, [lk])
    b = ot.parse_id('TX-HB-106-2023')
    row = lambda s, e: {'jurisdiction': 'texas', 'session': s, 'number': 'HB106', 'external_id': e, 'source': 'x', 'url': 'u', 'title': 'Relating to t'}
    try: ot.resolve(b, ds, {('TX', 'HB106'): [row('2023-2024 Texas Regular Session', 'legiscan-99')]}, {}); assert False, 'a DB/dataset disagreement resolved'
    except ot.Failed as e: assert 'the DB row names LegiScan bill 99, the only dataset bill on disk is 11' in str(e), e
    two = {('TX', 'HB106'): [row('2023-2024 Texas Regular Session', 'legiscan-11'), row('883 Texas Special Session', 'ocd-bill/x')]}
    try: ot.resolve(b, ds, two, {}); assert False, 'two DB sessions with one dataset file resolved'
    except ot.Failed as e: assert 'the DB holds this number in 2 sessions of 2023' in str(e), e
    m = ot.resolve(b, ds, two, {'TX-HB-106-2023': ['https://capitol.texas.gov/reports/report.aspx?ID=author&LegSess=88R&Code=A1']})
    assert m['locator'] == 'db+dataset' and m['session'] == (88, 'R'), m
    assert ot.resolve(b, ds, {('TX', 'HB106'): [row('2023-2024 Texas Regular Session', 'legiscan-11')]}, {})['locator'] == 'db+dataset'


@check
def official_text_an_unexpected_error_is_a_failed_row_not_a_stopped_run(t):
    """A dataset file that is not JSON raises inside resolve: that bill is logged failed with the error named, and the
    bills after it still run."""
    ds = f'{t}/ds'; out = f'{t}/out'
    _ot_ds(ds, 'TX', '2025-2026_89th_Legislature', 'HB1040', 7, [{'type': 'Introduced', 'date': '', 'doc_id': 9, 'state_link': f'file://{OT_FIX}/tx-hb1040-89r.htm'}],
           'Relating to the prosecution of the offense of possessing or carrying certain weapons')
    os.makedirs(f'{ds}/TX-1/TX/2025-2026_89th_Legislature/bill', exist_ok=True)
    open(f'{ds}/TX-1/TX/2025-2026_89th_Legislature/bill/HB1.json', 'w').write('{not json')
    open(f'{t}/ids.txt', 'w').write('TX-HB-1-2025\nTX-HB-1040-2025\n'); os.makedirs(f'{t}/findings')
    run('official_text.py', 'fetch', '--ids', f'{t}/ids.txt', '--out', out, '--ds', ds, '--findings', f'{t}/findings', '--pace', '0')
    got = {r[0]: r for r in (l.split('\t') for l in open(f'{out}/fetch-log.tsv').read().splitlines()[1:])}
    assert got['TX-HB-1-2025'][2] == 'failed' and 'unexpected JSONDecodeError' in got['TX-HB-1-2025'][5], got
    assert got['TX-HB-1040-2025'][2] == 'ok', got


@check
def check_run_left_the_default_scorecard_alone(t):
    """Final review I6: no check may create or change the real scorecard (scorecard.py's default --out). Runs last."""
    from_ = SCORECARD_BEFORE; now = file_state(SCORECARD_DEFAULT)
    assert now == from_, f'this check run created or changed {SCORECARD_DEFAULT} (before {from_[:2]}, after {now[:2]}): a check ran close_state.py or scorecard.py without --scorecard-out / --out'


fails = 0
GUARD = 'check_run_left_the_default_scorecard_alone'
CHECKS = [f for f in CHECKS if not ONLY or ONLY in f.__name__ or f.__name__ == GUARD]
with tempfile.TemporaryDirectory() as root:
    for i, f in enumerate(CHECKS):
        try:
            f(os.path.join(root, str(i))); print('ok  ', f.__name__)
        except Exception:
            fails += 1; print('FAIL', f.__name__); traceback.print_exc(limit=3)
print(f'{len(CHECKS) - fails}/{len(CHECKS)} checks pass')
sys.exit(1 if fails else 0)
