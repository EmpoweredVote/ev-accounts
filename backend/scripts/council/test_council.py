"""Tests of `npm run council`: saved samples and made-up answers. No request leaves this computer."""
import contextlib, io, json, os, re, shutil, sys, tempfile, unittest, urllib.parse
from unittest import mock
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..', 'stage5')]
import ask as A, council, legistar, minutes, places, saved_pages  # noqa: E402,E401
from records import Answer, Item, Query, printed_votes, word_start  # noqa: E402
from systems import SYSTEMS  # noqa: E402

PLACES = places.load()
DULUTH = {'system': 'legistar', 'client': 'duluth-mn', 'base': 'https://duluth-mn.legistar.com/Calendar.aspx'}
with open(os.path.join(HERE, 'fixtures', 'legistar', 'duluth-25-016-O.json'), encoding='utf-8') as f: SAMPLE = json.load(f)


class Web:
    """A fetcher that answers from a dict, and writes down what was asked. What is not in it gives no answer."""
    def __init__(self, answers, robots='allowed'): self.answers, self.robots, self.asked = answers, robots, []
    def page(self, url):
        self.asked.append(url)
        if not self.robots.startswith('allowed'): return self.robots, '', None, None
        a = self.answers(url) if callable(self.answers) else self.answers.get(re.sub(r'le%20datetime%27\d{4}-\d\d-\d\d', 'le%20datetime%27TOMORROW', url))
        if a is None: return 'allowed', '000', b'', url
        return 'allowed', a[0], a[2].encode(), a[1] or url


def matter(n, title, intro='2024-01-05', passed=None, **k):
    d = lambda x: x and x + 'T00:00:00'
    return dict(MatterId=n, MatterFile=f'F-{n}', MatterName=None, MatterTitle=title, MatterStatusName='Passed', MatterBodyName='City Council', MatterIntroDate=d(intro), MatterAgendaDate=None, MatterPassedDate=d(passed), **k)


def council_web(matters, **more):
    """A small council: `matters` answer every search; the records run from 2015-06-02 to 2026-12-31."""
    def answer(u):
        for k, v in more.items():
            if k in u: return v
        if 'legistar.com/gateway' in u: return '200', 'https://x.legistar.com/LegislationDetail.aspx?ID=9&GUID=AB-1', '<html>File ' + re.search(r'key=(\d+)', u)[1] + ' F-' + re.search(r'key=(\d+)', u)[1] + '</html>'
        if 'orderby=MatterIntroDate%20asc&$top=1' in u: return '200', '', json.dumps([matter(1, 'x', '2015-06-02')])
        if 'orderby=MatterIntroDate%20desc&$top=1' in u and 'substringof' not in u: return '200', '', json.dumps([matter(2, 'x', '2026-12-31')])
        if '/events/' in u: return '200', '', '{}'
        return '200', '', json.dumps(matters if 'substringof' in u else [])
    return Web(answer)


def look(web, *words, **k): return legistar.search(dict(DULUTH, client='x'), Query(list(words), **k), A.Ask(None, web))


class Places(unittest.TestCase):
    def ids(self, t): return [p['id'] for p in places.find(t, PLACES)[0]]

    def test_names_and_numbers(self):
        for t in ('Duluth, MN', 'City of Duluth, Minnesota', 'duluth,mn', 'place:2717000'): self.assertEqual(self.ids(t), ['place:2717000'], t)
        self.assertEqual(self.ids('Saint Paul, MN'), self.ids('St. Paul, MN')); self.assertEqual(len(self.ids('St. Paul, MN')), 1)
        self.assertEqual(self.ids('Hennepin County, MN'), ['county:27053']); self.assertEqual(self.ids('San Francisco, CA'), ['place:0667000'])

    def test_a_county_is_never_given_for_a_city(self):
        hits, near = places.find('Riverside, CA', PLACES)
        self.assertEqual(hits, []); self.assertIn('Riverside County', [p['name'] for p in near])
        self.assertEqual(self.ids('Riverside County, CA'), ['county:06065'])

    def test_same_name_in_several_states(self):
        self.assertEqual(self.ids('Washington County, OR'), ['county:41067']); 
        for t in ('Columbus', 'Salem', 'Lake County', 'Rochester'): self.assertEqual(self.ids(t), [], t)   # each would be a namesake of the better-known place

    def test_the_list(self):
        self.assertGreater(len(PLACES), 700); self.assertEqual(len({p['id'] for p in PLACES}), len(PLACES)); clients = {}
        for p in PLACES:
            self.assertRegex(p['state'], r'^[A-Z]{2}$')
            for s in p['systems']:
                self.assertIn(s['system'], SYSTEMS, p['name']); self.assertTrue(s['confirmed'], p['name']); self.assertRegex(s['base'], r'^https?://[\w.-]+\.\w+(/|$)'); self.assertNotIn('&amp;', s['base'])
                if s['system'] == 'legistar': self.assertEqual(clients.setdefault(s['client'], p['id']), p['id'])

    def test_no_known_namesake_came_back(self):
        """12 governments of an older list had the record system of another place with the same name (found 2027-01-01)."""
        of = {s['client']: p for p in PLACES for s in p['systems'] if s['system'] == 'legistar'}
        for client, wrong in dict(columbus='GA', salem='UT', cityofrochester='WI', lakecounty='IN', stpaul='TX').items(): self.assertNotEqual(of.get(client, {}).get('state'), wrong, client)
        for client in ('alameda', 'fresno', 'riversideca', 'sacramento', 'santaclara', 'cityofracine'): self.assertNotIn('County', of.get(client, {}).get('name', ''), client)

    def test_no_site_names_another_state(self):
        """Seven places had the site of a namesake: Randolph County, Indiana, had randolphcountync.gov (2027-01-01)."""
        states = {p['state'] for p in PLACES} | {'NC', 'NM'}; wrong = lambda state, u: (m := re.match(r'https?://[^/]*?(?:county|-)([a-z]{2})\.(?:gov|org|us|com)(?:/|$)', u)) and m[1].upper() in states - {state}
        self.assertTrue(wrong('IN', 'https://www.randolphcountync.gov/')); self.assertEqual([(p['name'], u) for p in PLACES for u in [p.get('site') or '', *(s['base'] for s in p['systems'])] if wrong(p['state'], u)], [])

    def test_no_newspaper_is_given_as_the_website(self):
        for p in PLACES: self.assertNotRegex(p.get('site', ''), r'cagreens|washingtonblade|wichitaliberty|journal\.com|substack|herald|ktnv|wsoctv', p['name'])

    def test_every_reader_exists(self):
        for n, s in SYSTEMS.items():
            if s['reader']: self.assertTrue(os.path.exists(os.path.join(HERE, s['reader'] + '.py')), n); self.assertTrue(s['open'], n)
            self.assertTrue(s['open'] or s['why'], n)


class Legistar(unittest.TestCase):
    def test_one_real_file(self):
        web = Web(SAMPLE); a = legistar.search(DULUTH, Query(file='25-016-O', text=True), A.Ask(None, web)); x, = a.items; v = x.actions[-1]
        self.assertEqual((a.first, a.last), ('2015-06-02', '2026-12-31'))
        self.assertEqual(x.cite, 'https://duluth-mn.legistar.com/LegislationDetail.aspx?ID=7446371&GUID=CF3F60DE-80C7-4012-BB9C-66E8A224303D')
        self.assertEqual((v.date, v.result, len(v.votes['Yea']), v.votes['Nay']), ('2025-07-01', 'Pass', 6, ['Azrin Awal', 'Wendy Durrwachter']))
        self.assertIn('made by President Tomanek', v.what); self.assertIn('passed 6-2', v.what)
        self.assertEqual(v.page, 'https://duluth-mn.legistar.com/HistoryDetail.aspx?ID=33824740&GUID=A97CCC09-B47E-48EA-AA91-9ADCC047A4C5')
        self.assertTrue(all(u.startswith('https://duluth-mn.legistar.com/View.ashx?') for _, u in x.papers)); self.assertTrue(x.papers)
        self.assertIn('[STRUCK: establish a reasonable time, not to exceed 180 days.]', x.text); self.assertIn('[NEW: provide a timeline]', x.text)
        self.assertFalse([u for u in web.asked if 'legistar1' in u or 'granicus' in u])

    def test_words(self):
        web = council_web([matter(3, 'Rental license'), matter(4, 'CONCURRENT USE PERMIT'), matter(5, 'Rent\r\n control')]); a = look(web, 'rent')
        self.assertEqual({x.number for x in a.items}, {'F-3', 'F-5'}); self.assertIn('1 titles have the words apart, or only inside a longer word', ' '.join(a.notes)); self.assertIn('Only titles', a.notes[0])
        self.assertEqual([x.number for x in look(web, 'rent control').items], ['F-5'])
        web = council_web([matter(3, "Tenant's rights & duties")]); a = look(web, "tenant's rights & duties"); u = next(u for u in web.asked if 'substringof' in u)
        self.assertIn('(substringof(%27tenant%27,MatterTitle)%20or%20substringof(%27tenant%27,MatterName))%20and%20(substringof(%27rights%27', u); self.assertNotIn('%26', u); self.assertEqual(len(a.items), 1)

    def test_voted_in_the_period_but_introduced_before_it(self):
        web = council_web([matter(3, 'Rent', '2023-11-01', '2024-02-01'), matter(4, 'Rent', '2023-01-01', '2023-02-01')])
        self.assertEqual([x.number for x in look(web, 'rent', start='2024-01-01', end='2024-12-31').items], ['F-3'])

    def test_phrases_that_the_service_cannot_see(self):
        """It compares letter by letter: a line break or a curly apostrophe inside the phrase hid the title (Duluth, 2027-01-01)."""
        L = [matter(3, 'AGREEMENT FOR THE EXPANSION\r\nDECC'), matter(4, 'The City’s plan'), matter(5, 'DECC roof, then the expansion')]
        def literal(u):   # searches as the real service does
            if 'substringof' not in u: return None
            t = urllib.parse.unquote(u); want = re.findall(r"substringof\('([^']*)',MatterTitle\)", t); return '200', '', json.dumps([m for m in L if all(w.lower() in m['MatterTitle'].lower() for w in want)])
        web = council_web([]); base = web.answers; web.answers = lambda u: literal(u) or base(u)
        self.assertEqual([x.number for x in look(web, 'expansion decc').items], ['F-3']); self.assertEqual([x.number for x in look(web, "city's plan").items], ['F-4'])

    def test_voted_down_in_the_period(self):
        """A failed bill has no "passed" date. It was left out without a word."""
        m = matter(3, 'Rent', '2023-11-01', MatterLastModifiedUtc='2024-02-03T00:00:00'); h = dict(MatterHistoryId=7, MatterHistoryActionDate='2024-02-01T00:00:00', MatterHistoryActionName='failed'); span = dict(start='2024-01-01', end='2024-12-31')
        self.assertEqual([x.number for x in look(council_web([m], histories=('200', '', json.dumps([h]))), 'rent', **span).items], ['F-3'])
        self.assertEqual(look(council_web([m], histories=('200', '', json.dumps([dict(h, MatterHistoryActionDate='2023-12-01T00:00:00')]))), 'rent', **span).items, [])
        self.assertEqual(look(council_web([dict(m, MatterLastModifiedUtc='2023-12-03T00:00:00')]), 'rent', **span).unread, [])
        many = [dict(m, MatterId=n) for n in range(100, 130)]; self.assertIn('10 older records may have been acted on', look(council_web(many), 'rent', **span).unread[0])

    def test_a_cap_is_not_no_match(self):
        full = [matter(n, 'Rent', '2024-01-05') for n in range(10, 1010)]; a = look(council_web(full), 'rent', start='2016-01-01', end='2016-12-31'); self.assertIn('more than 5,000 titles', a.unread[0])
        self.assertEqual(council.outcome([({'system': 's'}, 'ok', a)], Query(['rent'], '2016-01-01', '2016-12-31'), False)[0], 'COULD NOT CHECK')

    def test_one_record_that_cannot_be_read_does_not_hide_the_others(self):
        web = council_web([matter(3, 'Rent'), matter(4, 'Rent')], **{'matters/3/histories': ('500', '', '')}); a = look(web, 'rent'); self.assertEqual(len(a.items), 2); self.assertEqual(sum('NOT READ IN FULL' in ' '.join(x.notes) for x in a.items), 1)

    def test_more_than_one_page_and_the_limit(self):
        many = [matter(n, 'Rent', '2024-01-05') for n in range(10, 1010)]; web = council_web(many, **{'$skip=1000': ('200', '', json.dumps([matter(5, 'Rent', '2024-01-06')]))})
        a = look(web, 'rent', limit=1)
        self.assertEqual(a.items[0].number, 'F-5'); self.assertEqual((a.items[0].full, a.items[1].full, len(a.items), a.more), (True, False, 201, 800))

    def test_a_vote_without_names_says_so(self):
        h = dict(MatterHistoryId=7, MatterHistoryEventId=70, MatterHistoryActionDate='2024-02-01T00:00:00', MatterHistoryActionName='adopted', MatterHistoryPassedFlagName=None)
        web = council_web([matter(3, 'Rent')], histories=('200', '', json.dumps([h])), **{'events/70': ('200', '', json.dumps({'EventInSiteURL': 'https://x.legistar.com/MeetingDetail.aspx?LEGID=70'}))})
        self.assertIn('no names for a vote: the minutes are linked on https://x.legistar.com/MeetingDetail.aspx?LEGID=70', look(web, 'rent').items[0].notes[0])

    def test_names_printed_in_a_sentence(self):
        said = 'the resolution was adopted; yeas 3 (Breadon, Coletta Zapata and Weber), nays 1 (Flynn), not present 1 (Durkan).'; want = {'yeas': ['Breadon', 'Coletta Zapata', 'Weber'], 'nays': ['Flynn'], 'not present': ['Durkan']}
        h = dict(MatterHistoryId=7, MatterHistoryEventId=70, MatterHistoryActionDate='2024-02-01T00:00:00', MatterHistoryActionName='adopted', MatterHistoryActionText=said)
        for hist, title in ((h, 'Rent'), (dict(h, MatterHistoryActionText=' '), 'Rent. ' + said)):
            x = look(council_web([matter(3, title)], histories=('200', '', json.dumps([hist]))), 'rent').items[0]; self.assertEqual(x.actions[0].votes, want); self.assertEqual(x.notes, [])
        x = look(council_web([matter(3, 'Rent')], histories=('200', '', json.dumps([dict(h, MatterHistoryActionText=said.replace('yeas 3', 'yeas 4'))]))), 'rent').items[0]; self.assertEqual(x.actions[0].votes, {}); self.assertTrue(x.notes)

    def test_names_in_the_title_go_to_the_vote(self):
        h = [dict(MatterHistoryId=7, MatterHistoryEventId=70, MatterHistoryActionDate='2024-02-01T00:00:00', MatterHistoryActionName=n) for n in ('Referred to committee', 'Adopted')]
        x = look(council_web([matter(3, 'Rent: yeas 2 (Breadon and Weber), nays 1 (Flynn)')], histories=('200', '', json.dumps(h))), 'rent').items[0]; self.assertEqual([bool(a.votes) for a in x.actions], [False, True])

    def test_half_a_printed_vote_is_none(self):
        for t in ('yeas 2 (Breadon and Weber), nays 1: Flynn', 'Present 3 (A, B and C)', 'yeas 2 (Breadon)'): self.assertEqual(printed_votes(t), {}, t)
        self.assertEqual(printed_votes('yeas 2 (Breadon and Weber), nays 0'), {'yeas': ['Breadon', 'Weber']})

    def test_a_page_of_another_file_is_not_cited(self):
        x = look(council_web([matter(3, 'Rent')], gateway=('200', 'https://x.legistar.com/LegislationDetail.aspx?ID=9&GUID=AB-1', 'File F-31')), 'rent').items[0]
        self.assertEqual(x.cite, ''); self.assertIn('another file number', x.notes[0])

    def test_two_votes_that_look_the_same_get_no_vote_page(self):
        acts = [legistar.Action(date='2024-02-01', name='adopted') for _ in '12']
        legistar.vote_pages(acts, '<tr><td>2/1/2024</td><td>adopted</td><td>HistoryDetail.aspx?ID=1&amp;GUID=A-1</td></tr>' * 2, 'https://x.legistar.com/'); self.assertEqual([a.page for a in acts], ['', ''])
        acts = [legistar.Action(date='2024-02-01', name=n) for n in ('approved', 'approved as amended', '')]
        legistar.vote_pages(acts, '<tr><td>2/1/2024</td><td>Approved as\n amended</td><td>HistoryDetail.aspx?ID=1&amp;GUID=A-1</td></tr>', 'https://x.legistar.com/'); self.assertEqual([bool(a.page) for a in acts], [False, True, False])

    def test_refused_is_closed_and_silent_is_down(self):
        # a data service that wants a key, while the public page is open, is not closed
        with self.assertRaises(A.Down) as e: look(Web(lambda u: ('403', '', '')), 'rent')
        self.assertEqual(e.exception.page, 'https://x.legistar.com/Legislation.aspx')
        for a in (None, ('503', '', ''), ('429', '', ''), ('200', '', '<html>maintenance</html>')):
            with self.assertRaises(A.Down): look(Web(lambda u, a=a: a), 'rent')
        with self.assertRaises(A.Closed): A.Ask(None, Web({}, 'bars every robot')).json('https://a.org/x')

    def test_marks(self):
        t = legistar.marked_text(r"{\rtf1\ansi{\fonttbl{\f0 Arial;}}{\*\generator x;}old \strike struck words\strike0  and {\ul new} caf\'e9 \u8220?x\u8221?\par plain}")
        self.assertEqual(t, 'old [STRUCK: struck words] and [NEW: new] café “x”\nplain'); self.assertEqual(legistar.marked_text(r'{\rtf1 \u-10179?\u-8704?}').encode(), '😀'.encode())


class Keeps(unittest.TestCase):
    def setUp(self): self.d = tempfile.mkdtemp()
    def tearDown(self): shutil.rmtree(self.d)

    def test_an_answer_is_asked_once(self):
        web = Web({'https://a.org/x': ('200', '', '{"a": 1}'), 'https://a.org/p': ('200', 'https://a.org/final', 'page')})
        for _ in range(2): k = A.Ask(self.d, web); self.assertEqual(k.json('https://a.org/x', kind=dict), {'a': 1}); self.assertEqual(k.page('https://a.org/p'), ('https://a.org/final', 'page'))
        self.assertEqual(len(web.asked), 2); self.assertEqual(k.opened, {})   # a page kept from another day is not saved as opened today
        k.json('https://a.org/x', days=0, kind=dict); self.assertEqual(len(web.asked), 3); k.page('https://a.org/p', 0); self.assertEqual(A.Opened(k).page('https://a.org/final')[2], b'page'); self.assertEqual(len(web.asked), 4)

    def test_a_refusal_is_not_kept(self):
        for a in (None, ('200', '', '{"Message": "An error has occurred."}'), ('200', '', '<html>maintenance</html>')):
            with self.assertRaises(A.Down): A.Ask(self.d, Web(lambda u, a=a: a)).json('https://a.org/x')
        with self.assertRaises(A.Down): A.Ask(self.d, Web(lambda u: ('200', '', '<html>Just a moment... verify you are human before you go on to this site</html>'))).page('https://a.org/x')
        self.assertEqual(os.listdir(self.d), [])


class Command(unittest.TestCase):
    def setUp(self): self.d = tempfile.mkdtemp()
    def tearDown(self): shutil.rmtree(self.d)

    def run_(self, *argv, web=None, systems=('legistar',), held=('', False, '')):
        """(exit code, what was printed, the last line)."""
        p = dict(id='place:1', name='City of Example', state='MN', systems=[dict(DULUTH, client='x', system=s) for s in systems])
        out = io.StringIO(); env = dict(EV_RESEARCH=self.d, SAVED_PAGES_STORE=os.path.join(self.d, 'store'), SAVED_PAGES_CACHE=os.path.join(self.d, 'cache'))
        with mock.patch.object(places, 'load', lambda: [p]), mock.patch.object(council, 'held', lambda *a: held), mock.patch.dict(os.environ, env), contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = council.main(['Example, MN', *argv], A.Ask(None, web or council_web([])))
        return code, out.getvalue(), out.getvalue().strip().split('\n')[-1]

    def test_the_six_outcomes(self):
        code, _, last = self.run_('--words', 'rent', '--no-save', web=council_web([matter(3, 'Rent')])); self.assertEqual((code, last), (0, 'OUTCOME\tFOUND'))
        code, _, last = self.run_('--words', 'rent', '--from', '2020-01-01', '--to', '2024-12-31'); self.assertEqual((code, last), (0, 'OUTCOME\tNO MATCH\tlegistar: titles only, records of 2015-06-02 to 2026-12-31'))
        code, _, last = self.run_('--words', 'rent', '--from', '2009-01-01', '--to', '2012-12-31'); self.assertEqual(code, 0); self.assertIn('RECORDS DO NOT GO THAT FAR', last); self.assertIn('all of 2009-01-01 to 2012-12-31', last)
        code, said, last = self.run_('--words', 'rent', systems=['granicus']); self.assertEqual(code, 3); self.assertIn('CLOSED TO US', last); self.assertIn(DULUTH['base'], last)
        code, _, last = self.run_('--words', 'rent', web=Web({})); self.assertEqual(code, 4); self.assertIn('COULD NOT CHECK', last); self.assertIn(DULUTH['base'], last)
        code, _, last = self.run_('--words', 'rent', systems=[]); self.assertEqual(code, 2); self.assertIn('PLACE UNKNOWN', last)

    def test_an_answer_of_another_form_is_not_no_match(self):
        code, _, last = self.run_('--words', 'rent', web=Web(lambda u: ('200', '', '{"Message": "An error has occurred."}'))); self.assertEqual(code, 4); self.assertIn('something else than data', last)
        code, _, last = self.run_('--words', 'rent', web=Web(lambda u: ('200', '', '[{"Other": 1}]'))); self.assertEqual(code, 4); self.assertIn('a form our reader does not know', last)

    def test_part_of_the_period_is_named(self):
        _, _, last = self.run_('--words', 'rent', '--from', '2012-01-01', '--to', '2020-01-01'); self.assertIn('RECORDS DO NOT GO THAT FAR', last); self.assertIn('2012-01-01 to 2015-06-02', last)
        _, _, last = self.run_('--words', 'rent', '--from', '2012-01-01', '--no-save', web=council_web([matter(3, 'Rent')])); self.assertIn('FOUND\tnot covered: 2012-01-01 to 2015-06-02', last)

    def test_a_system_that_stopped_is_not_no_match(self):
        """Detroit's data ends in 2017, and a search of it finds nothing newer: that is not "nothing found"."""
        ok = lambda first, last: [({'system': 's'}, 'ok', Answer(first=first, last=last))]
        self.assertEqual(council.outcome(ok('2005-01-01', '2017-05-01'), Query(['x']), False, today='2027-01-01')[0], 'RECORDS DO NOT GO THAT FAR')
        self.assertEqual(council.outcome(ok('2005-01-01', '2026-12-20'), Query(['x']), False, today='2027-01-01')[0], 'NO MATCH')
        self.assertEqual(council.outcome(ok('', ''), Query(['x']), False, today='2027-01-01')[0], 'RECORDS DO NOT GO THAT FAR')
        for q in (Query(file='2024-1'), Query(['x'], '2026-12-25', '2026-12-31'), Query(['x'], '2004-12-01', '2004-12-31'), Query(['x'], '2027-03-01', '2027-04-01')):
            self.assertEqual(council.outcome(ok('2005-01-01', '2017-05-01' if q.file else '2026-12-20'), q, False, today='2027-01-01')[0], 'RECORDS DO NOT GO THAT FAR', q)

    def test_a_system_not_read_outranks_no_match(self):
        ok, shut, down = ({'system': 'a'}, 'ok', Answer(first='2000-01-01', last='2026-12-31')), ({'system': 'b'}, 'closed', 'w'), ({'system': 'c'}, 'down', 'w'); q = Query(['x'], '2020-01-01', '2021-01-01')
        self.assertEqual(council.outcome([ok, shut], q, False)[0], 'CLOSED TO US'); self.assertEqual(council.outcome([ok, shut, down], q, False)[0], 'COULD NOT CHECK')
        self.assertEqual(council.outcome([shut, down], q, True)[0], 'FOUND'); self.assertEqual(council.outcome([({'system': 'a'}, 'ok', Answer([Item()], '2000-01-01', '2026-12-31')), down], q, False), ('FOUND', 'not read: c'))

    def test_pages_are_saved_once_and_not_opened_twice(self):
        web = council_web([matter(3, 'Rent')], gateway=('200', 'https://x.legistar.com/LegislationDetail.aspx?ID=9&GUID=AB-1', '<html><body>F-3 ' + '<p>the council voted</p>' * 60 + '</body></html>'))
        _, said, _ = self.run_('--words', 'rent', '--topic', 'rent-test', web=web); self.assertIn('SAVED\thttps://x.legistar.com/LegislationDetail.aspx?ID=9&GUID=AB-1', said)
        self.assertEqual(len([u for u in web.asked if 'Detail' in u]), 0)
        _, said, _ = self.run_('--words', 'rent', '--topic', 'rent-test', web=web); self.assertIn('ON FILE\thttps://x.legistar.com/LegislationDetail', said)

    def test_our_own_documents_come_first(self):
        _, said, last = self.run_('--words', 'rent', held=('OUR OWN DOCUMENTS of place:1', True, '')); self.assertLess(said.index('OUR OWN DOCUMENTS'), said.index('SEARCHED')); self.assertIn('FOUND', last)
        code, _, last = self.run_('--words', 'rent', held=('OUR OWN DOCUMENTS', True, ''), systems=[]); self.assertEqual((code, last), (0, 'OUTCOME\tFOUND'))
        code, _, last = self.run_('--words', 'rent', held=('OUR OWN DOCUMENTS', False, 'our own documents were not read')); self.assertEqual((code, last), (4, 'OUTCOME\tCOULD NOT CHECK\tour own documents were not read'))

    def test_our_own_documents_are_read_for_a_place_we_hold(self):
        class R: stdout, stderr = '"rent": in 2 of 9 document(s) read.', ''
        with mock.patch.object(council.subprocess, 'run', return_value=R) as r:
            self.assertTrue(council.held({'id': 'place:1805860'}, Query(['rent'], '2024-01-01'))[1]); self.assertEqual(r.call_args[0][0][3:], ['--scope', 'place:1805860', '--search', 'rent', '--from', '2024-01-01'])
            self.assertEqual(council.held({'id': 'place:2717000'}, Query(['rent'])), ('', False, '')); self.assertEqual(r.call_count, 1)
            R.stdout = 'NOT READ 2020-12-16  minutes     https://a/1 (no text: a scan)'; self.assertEqual(council.held({'id': 'place:1805860'}, Query(['rent', 'x']))[2], '1 of our own documents were not read, or only in part (scans)')
            R.stdout, R.stderr = '', 'no DATABASE_URL'; said, found, bad = council.held({'id': 'place:1805860'}, Query(['rent'])); self.assertFalse(found); self.assertTrue(bad); self.assertIn('NOT READ: no DATABASE_URL', said)

    def test_every_place(self):
        L = [dict(id=f'place:{n}', name=f'City of Town{n}', state='MN', systems=[dict(DULUTH, client='x', system=s)]) for n, s in ((1, 'legistar'), (2, 'granicus'), (3, 'legistar'))]; out = io.StringIO()
        with mock.patch.object(places, 'load', lambda: L), contextlib.redirect_stdout(out): code = council.main(['ALL', '--words', 'rent', '--no-save'], A.Ask(None, council_web([matter(3, 'Rent')])))
        with mock.patch.object(places, 'load', lambda: L), contextlib.redirect_stdout(io.StringIO()), mock.patch.object(council, 'new_ask', side_effect=lambda: A.Ask(None, council_web([]))) as one: council.main(['ALL', '--words', 'rent']); self.assertEqual(one.call_count, 1)
        L2 = [dict(next(p for p in PLACES if p['name'] == 'Sedgwick County'))]
        with mock.patch.object(places, 'load', lambda: L2), contextlib.redirect_stdout(io.StringIO()) as said: council.main(['ALL', '--words', 'rent', '--no-save'], A.Ask(None, council_web([])))
        self.assertIn('not asked in a search of every place', said.getvalue())
        self.assertEqual(code, 0); self.assertIn('EVERY PLACE ASKED\nCity of Town1, MN\tFOUND\nCity of Town3, MN\tFOUND', out.getvalue())

    def test_the_answer_as_a_file(self):
        f = os.path.join(self.d, 'o.json'); self.run_('--words', 'rent', '--no-save', '--out', f, web=council_web([matter(3, 'Rent')])); j = json.load(open(f)); self.assertEqual((j['outcome'], j['systems'][0]['items'][0]['number']), ('FOUND', 'F-3'))

    def test_wrong_use_is_refused(self):
        for a in (['--from', '2024-1-1', '--words', 'x'], ['--words', ' '], ['--words', 'x', '--from', '2025-01-01', '--to', '2024-01-01'], ['--words', 'x', '--person', 'Jane']):
            with self.assertRaises(SystemExit) as e: self.run_(*a)
            self.assertEqual(e.exception.code, 2)


def town(name, rows):
    """A board's part of an Agenda Center page. rows: (MMDDYYYY, number, has minutes?)"""
    years = sorted({r[0][4:] for r in rows}, reverse=True)
    return f'<h2 class="active" data-cp-toggle="collapse">{name}</h2>' + ''.join(f'<button onclick="changeYear({y}, 2)">' for y in years) + ''.join(
        f'<tr id="row{n}" class="catAgendaRow"><td><a href="/AgendaCenter/ViewFile/Agenda/_{d}-{n}?html=true">x</a></td><td class="minutes">' + (f'<a href="/AgendaCenter/ViewFile/Minutes/_{d}-{n}">m</a>' if m else '') + '</td></tr>' for d, n, m in rows)


class MadeUpPdf(unittest.TestCase):
    """ps.page_text is replaced: a made-up PDF here is "%PDF " and its words."""
    def setUp(self):
        import page_store as ps
        real = ps.page_text; p = mock.patch.object(ps, 'page_text', lambda b: b.decode()[5:] if b[:4] == b'%PDF' else real(b)); p.start(); self.addCleanup(p.stop)


class CivicPlus(MadeUpPdf):
    ROWS = [('02062024', 9, True), ('01092024', 8, True)] + [(f'{m:02}07{y}', f'{y}{m}', True) for y in (2016, 2022, 2023) for m in range(1, 13)]
    def web(self, files, rows=None, other=()):
        """Like the real site: a period shows each board's newest year only."""
        L = self.ROWS if rows is None else rows
        def answer(u):
            if 'ViewFile' in u:
                x = files.get(re.search(r'-(\d+)', u.split('_')[-1])[1], 'Minutes of an ordinary evening. ' * 20); return None if x is None else ('200', '', x if x.startswith('<') else '%PDF ' + x)
            m = re.search(r'startDate=(\d\d)/(\d\d)/(\d{4})&endDate=(\d\d)/(\d\d)/(\d{4})', u); show = []
            for name, R in (('City Council', L), *other):
                R = [r for r in R if not m or m[3] + m[1] + m[2] <= r[0][4:] + r[0][:4] <= m[6] + m[4] + m[5]]
                if R: top = max(r[0][4:] for r in R); show.append(town(name, R if not m else [r for r in R if r[0][4:] == top]))
            return '200', '', '<html>AgendaCenter' + ''.join(show) + '</html>'
        return Web(answer)
    def look(self, web, *words, **k):
        import civicplus
        return civicplus.search({'system': 'civicplus-agendacenter', 'base': 'https://t.gov/AgendaCenter'}, Query(list(words), **k), A.Ask(None, web))

    def test_reads_every_year_of_the_period(self):
        """One question over two years shows only the newest: the older year must be asked too."""
        said = 'Opening words. ' * 40 + 'Motion on rent control. Yes: Lee, Diaz. No: Roe. ' + 'Closing words. ' * 90
        a = self.look(self.web({'20233': said, '8': said}), 'rent control', start='2023-01-01', end='2024-02-29'); self.assertEqual([x.dates['meeting'] for x in a.items], ['2024-01-09', '2023-03-07'])
        self.assertEqual(a.items[0].cite, 'https://t.gov/AgendaCenter/ViewFile/Minutes/_01092024-8'); self.assertIn('No: Roe', a.items[0].quotes[0][1]); self.assertEqual((a.first, a.last, a.unread), ('2016-01-07', '2024-02-06', [])); self.assertIn('Read: 14 minutes.', a.notes[0])

    def test_nothing_is_no_match_only_when_all_was_read(self):
        out = lambda a, **k: council.outcome([({'system': 's'}, 'ok', a)], Query(['x'], **k), False, today='2024-03-01')[0]; span = dict(start='2024-01-01', end='2024-02-29')
        self.assertEqual(out(self.look(self.web({}), 'rent', **span), **span), 'NO MATCH')
        for files, word in (({'9': 'scan'}, 'no text (scans)'), ({'9': None}, 'could not be opened')):
            a = self.look(self.web(files), 'rent', **span); self.assertIn('1 files ' + word if 'scan' not in word else word, a.unread[0]); self.assertEqual(out(a, **span), 'COULD NOT CHECK')
        a = self.look(self.web({}), 'rent', read=1, **span); self.assertIn('1 more files, of 2024-01-09 to 2024-01-09', a.unread[0]); self.assertEqual(out(a, **span), 'COULD NOT CHECK')
        k = dict(start='2019-01-01', end='2023-12-31'); a = self.look(self.web({}), 'rent', **k); self.assertIn('no meeting of the council is listed from 2019-01-01 to 2022-01-07', a.unread[0])

    def test_years_before_the_records_are_not_missing_files(self): self.assertEqual(self.look(self.web({}), 'rent', start='2014-01-01', end='2016-12-31', read=12).unread, [])

    def test_no_from_says_so(self): self.assertIn('without --from only the minutes from', self.look(self.web({}), 'rent').unread[0])

    def test_other_boards(self):
        other = [('Planning Commission', [('01102024', 20, True)])]; k = dict(start='2024-01-01', end='2024-02-29'); files = {'20': 'rent ' * 90}
        a = self.look(self.web(files, other=other), 'rent', **k); self.assertEqual(a.items, []); self.assertIn('Planning Commission', a.notes[1]); self.assertIn('not read: other boards (Planning Commission)', council.outcome([({'system': 's'}, 'ok', a)], Query(['rent'], **k), False, today='2024-03-01')[1])
        self.assertEqual(len(self.look(self.web(files, other=other), 'rent', boards=True, **k).items), 1)
        a = self.look(self.web(files, rows=[], other=other), 'rent', **k); self.assertIn('no minutes of the council or board itself', a.unread[0])

    def test_an_agenda_is_called_an_agenda(self):
        a = self.look(self.web({'9': 'rent ' * 90}, rows=[('02062024', 9, False)]), 'rent', start='2024-01-01', end='2024-02-29'); self.assertIn('/Agenda/', a.items[0].cite); self.assertIn('planned, not what was done', a.items[0].notes[0])

    def test_not_an_agenda_center(self):
        with self.assertRaises(A.Down): self.look(Web(lambda u: ('200', '', '<html>Welcome to our town</html>')), 'rent')

    def test_which_boards_govern(self):
        for b in ('City Council', 'City Council Workshop', 'Board of County Commissioners - Regular Meeting', 'Board of Supervisors', 'School Committee', 'Select Board', 'Common Council', 'County Commission', 'Board of Education', 'Board of Selectmen', 'City Council, Successor Agency and Housing Authority City Council', 'City Council and Planning Commission', 'Mayor & Council - Regular', 'Commissioner', 'Commission Agendas', 'Town Board Planning Session', 'Board of Commissioners Zoning Meeting', 'Board of School Trustees', 'Township Board', 'Board of Alders', 'Governing Body', 'Fiscal Court', 'Quorum Court', 'Police Jury', 'Council & Commissioners Joint Session', 'BOCC Regular Meeting (Board of County Commissioners Regular Meeting)'): self.assertTrue(minutes.governs(b), b)
        for b in ('Planning Commission', 'Tree Board', 'Arts Council', 'City Council Advisory Board', 'Finance Committee', 'Library Board of Trustees', 'Board of Appeals', 'Weekly Full Packets', 'Academic Council', 'Council on Aging Board', 'Disaster Council', 'Environmental Sustainability Council', 'Board of Aviation Commissioners', 'School Building Committee', 'City Council Subcommittee - Library'): self.assertFalse(minutes.governs(b), b)

    def test_each_board_must_cover_the_period(self):
        """Fountain County, Indiana: the commissioners' files start in 2007, the county council's in 2013, and 2010 came out as NO MATCH."""
        rows = [(f'{m:02}15{y}', f'{y}{m}5', True) for y in (2022, 2023) for m in range(1, 13)]; k = dict(start='2022-02-01', end='2022-12-31')
        a = self.look(self.web({}, rows=[r for r in self.ROWS if r[0][4:] != '2022'], other=[('County Commissioners', rows)]), 'rent', **k)
        self.assertEqual(a.unread, ['no meeting of the council is listed from 2022-02-01 to 2022-12-31'])
        a = self.look(self.web({}, other=[('Sustainability Council', rows)], rows=[]), 'rent', **k); self.assertIn('no minutes of the council or board itself', a.unread[0])

    def test_a_long_hole_inside_the_period(self):
        a = self.look(self.web({}, rows=[('01102023', 1, True), ('12102023', 2, True)]), 'rent', start='2023-01-01', end='2023-12-31'); self.assertIn('from 2023-01-10 to 2023-12-10', a.unread[0])

    def test_a_meeting_without_a_file(self):
        row = '<tr class="catAgendaRow"><td><h3 id="_02202024-77"></h3></td></tr>'; w = self.web({}); real = w.answers; w.answers = lambda u: (lambda r: r if 'ViewFile' in u or '2024' not in u else (*r[:2], r[2].replace('</html>', row + '</html>')))(real(u))
        self.assertIn('1 meetings are listed without any file, 2024-02-20', self.look(w, 'rent', start='2024-01-01', end='2024-02-29').unread[0])

    def test_a_page_in_place_of_the_file(self):
        a = self.look(self.web({'9': '<html><p>' + 'The file is not available. ' * 20 + '</p></html>'}), 'rent', start='2024-01-01', end='2024-02-29'); self.assertIn('a page instead of the file', a.unread[0])

    def test_years_are_limited_to_the_records(self):
        w = self.web({}); self.look(w, 'rent', start='1900-01-01', end='2099-12-31', read=1); self.assertLess(len(w.asked), 20)

    def test_words_broken_at_a_line_end(self):
        for said, words in (('rent stabili-\n   zation law', 'stabilization'), ('short-\n term rental', 'short-term rental'), ('short-term rental', 'short term rental'), ('\ufb01rearms', 'firearm'), ('same sex marriage', 'same-sex marriage')):
            self.assertEqual(len(minutes.quotes('Words. ' * 20 + said, [word_start(words)])), 1, said)
        self.assertEqual(len(minutes.unbroken('ab-\n  cd ef')), len('ab-\n  cd ef'))

    def test_the_page_number_is_that_of_the_words(self):
        self.assertEqual(minutes.quotes('rent\f' + 'x ' * 900, [word_start('rent')])[0][0], 1); self.assertEqual(minutes.quotes('a\fb\frent', [word_start('rent')])[0][0], 3)

    def test_a_scanned_page_in_a_typed_file(self):
        """Westbrook attaches scans to its minutes: the file was counted as read."""
        listing = lambda *a, **k: mock.Mock(returncode=0, stdout=b'page num type width height\n----\n   2     0 image    1700  2200 gray\n   4     1 image     200   100 gray\n')
        with mock.patch.object(A.subprocess, 'run', listing): t = A.pictures(b'', 'typed ' * 20 + '\f \f \f \f'); self.assertEqual([A.MARK in p for p in t.split('\f')], [False, True, False, False, False])
        a = self.look(self.web({'9': 'typed words ' * 40 + A.MARK}), 'rent', start='2024-01-01', end='2024-02-29'); self.assertIn('1 files were read only in part', a.unread[0])

    @unittest.skipUnless(shutil.which('pdfimages'), 'needs poppler')
    def test_the_picture_check_with_the_real_program(self):
        """The call was wrong, the program answered with its help text, and every scanned page passed as empty. Only a live try showed it."""
        objects = [b'<</Type/Catalog/Pages 2 0 R>>', b'<</Type/Pages/Kids[3 0 R 6 0 R]/Count 2>>', b'<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 5 0 R/Resources<</XObject<</I 4 0 R>>>>>>',
                   b'<</Type/XObject/Subtype/Image/Width 800/Height 800/ColorSpace/DeviceGray/BitsPerComponent 1/Length 80000>>stream\n' + b'\xaa' * 80000 + b'\nendstream', b'<</Length 27>>stream\nq 600 0 0 800 0 0 cm /I Do Q\nendstream', b'<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]>>']
        out, at = b'%PDF-1.4\n', []
        for n, o in enumerate(objects, 1): at.append(len(out)); out += b'%d 0 obj' % n + o + b'endobj\n'
        pdf = out + b'xref\n0 7\n0000000000 65535 f \n' + b''.join(b'%010d 00000 n \n' % x for x in at) + b'trailer<</Size 7/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF' % len(out)
        self.assertEqual([A.MARK in p for p in A.pictures(pdf, ' \f \f').split('\f')], [True, False, False])
        with mock.patch.object(A.subprocess, 'run', lambda *a, **k: mock.Mock(returncode=99, stdout=b'')): self.assertIn(A.MARK, A.pictures(pdf, ' \f \f'))

    def test_young_minutes_are_read_again(self):
        """Votes are entered after the meeting: a copy made in those weeks is good for 7 days only."""
        import time
        with tempfile.TemporaryDirectory() as d:
            w = Web(lambda u: ('200', '', '%PDF ' + 'words ' * 50)); k = A.Ask(d, w); day = lambda n: time.strftime('%Y-%m-%d', time.localtime(time.time() - n * 86400))
            for age, asked in ((20, 2), (300, 1)):
                w.asked.clear(); u = f'https://a.org/{age}'; k.text(u, settled=day(age + 30)); f = max((os.path.join(d, x) for x in os.listdir(d)), key=os.path.getmtime); t = time.time() - 30 * 86400; os.utime(f, (t, t)); k.text(u, settled=day(age + 30)); self.assertEqual(len(w.asked), asked, age)

    def test_an_error_page_is_not_kept(self):
        with tempfile.TemporaryDirectory() as d:
            for t, ok in (('<html>Error</html>', False), ('<html>AgendaCenter</html>', True)):
                k = A.Ask(d, Web(lambda u, t=t: ('200', '', t)))
                if ok: k.page('https://t.gov/A', must='AgendaCenter', why='no')
                else:
                    with self.assertRaises(A.Down): k.page('https://t.gov/A', must='AgendaCenter', why='no')

    def test_a_file_is_opened_once(self):
        with tempfile.TemporaryDirectory() as d:
            w = self.web({'9': 'rent ' * 90}); a = A.Ask(d, w); a.text('https://t.gov/ViewFile/Minutes/_02062024-9'); a.text('https://t.gov/ViewFile/Minutes/_02062024-9'); self.assertEqual(len(w.asked), 1)


class MeetingLists(MadeUpPdf):
    """OnBase, eSCRIBE and BoardDocs."""
    def sample(self, name):
        with open(os.path.join(HERE, 'fixtures', 'onbase', name + '.html'), encoding='utf-8') as f: return f.read()

    def test_onbase_forms(self):
        import onbase
        for name, root, want in (('table-glendora', 'https://g.us/OnBaseAgendaOnline', [('2024-02-13', 'minutes')]), ('links-sandiego', 'https://s.com/211agendaonlinecouncil', [('2024-03-26', 'minutes'), ('2024-03-25', 'minutes')]), ('data-sedgwick-akron', 'https://k.org/OnBaseAgendaOnline', [('2024-03-20', 'minutes'), ('2024-03-25', 'nothing')])):
            L = onbase.listed(self.sample(name), root); self.assertEqual([(d.day, d.kind) for d in L], want, name); self.assertTrue(all(minutes.governs(d.body) for d in L), name)
            self.assertTrue(L[0].url.startswith(root + '/Documents/DownloadFileBytes/')); self.assertIn('documentType=2&meetingId=', L[0].url)

    def onbase(self, answer, *words, **k):
        import onbase
        w = Web(answer); return onbase.search({'system': 'onbase', 'base': 'https://o.gov/OnBase'}, Query(list(words), **k), A.Ask(None, w)), w

    def page(self, days, note=''):
        L = [dict(ID=n, Name='City Council', MeetingTypeName='Regular', Time=d + 'T18:00:00', IsMinutesAvailable=True, MinutesUniqueName=f'm{n}', IsAgendaAvailable=False, AgendaUniqueName='a', IsSummaryAvailable=False, SummaryUniqueName='s') for n, d in enumerate(days)]
        return '200', '', '<html>Meeting Search Results ' + note + ' x({"Meetings":' + json.dumps(L) + '})</html>'

    def test_onbase_asks_again_in_halves(self):
        """A full answer is cut off at the site's limit, without the older meetings."""
        days = [f'2024-{m:02}-{d:02}' for m in range(1, 7) for d in range(1, 29)]
        def answer(u):
            if 'Documents' in u: return '200', '', '%PDF ' + 'plain words ' * 40
            g = re.search(r'dropsv=(\d\d)%2F(\d\d)%2F(\d+)&dropev=(\d\d)%2F(\d\d)%2F(\d+)', u).groups(); a, b = f'{g[2]}-{g[0]}-{g[1]}', f'{g[5]}-{g[3]}-{g[4]}'
            return self.page([d for d in days if a <= d <= b][-50:])
        a, _ = self.onbase(answer, 'rent', start='2024-01-01', end='2024-06-30', read=500); self.assertIn('Read: 168 minutes', a.notes[0]); self.assertEqual(a.unread, [])

    def test_onbase_limit_sentence_in_a_script(self):
        """Akron and Sedgwick have the sentence in every page: the reader went on halving to single days and never ended."""
        js = '<script>if (this.WarningCode == "SEARCHLIMITHIT") { return "The Search Limit has been reached, please refine"; }</script>'
        _, w = self.onbase(lambda u: self.page([], js), 'rent', start='2024-02-01', end='2024-02-29'); self.assertEqual(len(w.asked), 3)

    def test_onbase_second_address_and_error_pages(self):
        def answer(u):
            if 'DownloadFileBytes' in u: return '200', '', '<html>Error - OnBase Agenda Online ' + 'rent ' * 90 + '</html>'
            if 'ViewDocument' in u: return '200', '', '%PDF ' + 'rent ' * 90
            return self.page(['2024-02-01', '2024-02-08'] if '02%2F01%2F2024' in u else [])
        k = dict(start='2024-02-01', end='2024-02-29'); a, w = self.onbase(answer, 'rent', **k); self.assertEqual(len(a.items), 2); self.assertIn('/ViewDocument/', a.items[0].cite); self.assertEqual(sum('DownloadFileBytes' in u for u in w.asked), 1)
        a, _ = self.onbase(lambda u: None if 'ViewDocument' in u else answer(u), 'rent', **k); self.assertEqual(a.items, []); self.assertIn('2 files could not be opened', a.unread[0])
        with self.assertRaises(A.Down): self.onbase(lambda u: ('200', '', '<html>Error - OnBase Agenda Online</html>'), 'rent', **k)

    def test_onbase_meetings_without_a_file(self):
        t = self.page(['2024-02-01'])[2].replace('"IsMinutesAvailable": true', '"IsMinutesAvailable": false'); a, _ = self.onbase(lambda u: ('200', '', t if '02%2F01%2F2024' in u else self.page([])[2]), 'rent', start='2024-02-01', end='2024-02-29')
        self.assertIn('1 meetings are listed without any file', a.unread[0])

    def test_escribe(self):
        import escribe
        link = lambda t, n, f='.pdf': dict(Type=t, Format=f, Url=f'/FileStream.ashx?DocumentId={n}'); m = lambda d, name, *L: dict(StartDate=d + ' 10:00:00', MeetingName=name, MeetingType=name, MeetingDocumentLink=list(L))
        data = {'d': [m('2023/05/01', 'City Council Formal Session', link('Agenda', 1), link('PostMinutes', 2), link('PostMinutes', 3, 'HTML')), m('2023/05/08', 'City Council Formal Session', link('Agenda', 4)), m('2023/05/09', 'Cancelled City Council', link('Agenda', 5)), m('2021/01/01', 'City Council Formal Session', link('PostMinutes', 6))]}
        class Posts(Web):
            def page(self, url, data=None): self.sent = data or self.sent; return super().page(url)
            sent = None
        w = Posts(lambda u: ('200', '', json.dumps(data) if 'GetCalendar' in u else '%PDF ' + 'rent ' * 90)); ask = A.Ask(None, w); s = {'system': 'escribe', 'base': 'https://pub-x.escribemeetings.com/'}
        a = escribe.search(s, Query(['rent'], '2023-01-01', '2023-06-30'), ask); self.assertEqual([x.cite[-1] for x in a.items], ['4', '2']); self.assertEqual(a.first, '2021-01-01'); self.assertIn('calendarStartDate', w.sent); self.assertIn('planned, not what was done', a.items[0].notes[0])
        q = Query(['rent'], '2015-01-01', '2016-12-31'); self.assertEqual(council.outcome([(s, 'ok', escribe.search(s, q, ask))], q, False)[0], 'RECORDS DO NOT GO THAT FAR')

    def test_boarddocs(self):
        import boarddocs
        asked = []; page = b'<a committeeid="AAA1AAAA" aria-label="Main Governing Board">x</a><a committeeid="BBB1BBBB" aria-label="Arts &amp; Music Committee">x</a>'
        meets = json.dumps([dict(unique='M1AAAAAA', name='Regular Meeting', numberdate='20240326'), dict(unique='M2AAAAAA', name='Regular Meeting', numberdate='20110714'), dict(unique='M3AAAAAA', name='Later', numberdate='20990101'), {}])
        def run(*a): asked.append(a); return {'page': page, 'meetings': b'\xef\xbb\xbf' + meets.encode(), 'agenda': b'<html><p>Motion by Shurr to adopt library books policy. Yea: Shurr, Grimes. Nay: Wyatt.' + b' More words.' * 40 + b'</p></html>'}[a[0]]
        s = {'system': 'boarddocs', 'base': 'https://go.boarddocs.com/in/x/Board.nsf/Public'}; q = Query(['library books'], '2024-01-01', '2024-12-31')
        with tempfile.TemporaryDirectory() as d, mock.patch.object(boarddocs, 'run', run):
            k = A.Ask(d, Web({})); a = boarddocs.search(s, q, k); x = a.items[0]; self.assertEqual((x.cite, a.first, a.last), ('https://go.boarddocs.com/in/x/Board.nsf/goto?open&id=M1AAAAAA', '2011-07-14', '2024-03-26')); self.assertIn('Nay: Wyatt', x.quotes[0][1]); self.assertEqual(x.notes, [])
            self.assertIn(b'Nay: Wyatt', A.Opened(k).page(x.cite)[2]); self.assertEqual([a[0] for a in asked], ['page', 'meetings', 'agenda']); self.assertNotIn(('meetings', 'in/x', 'BBB1BBBB'), asked)
            k = A.Ask(d, Web({})); boarddocs.search(s, q, k); self.assertEqual(len(asked), 3)   # all kept
            self.assertIn(b'Nay: Wyatt', A.Opened(k).page(x.cite)[2]); self.assertEqual(len(asked), 4)   # to save a page it is opened again, by the same script

    def test_boarddocs_stops_after_two_refusals(self):
        import boarddocs
        n = []; meets = json.dumps([dict(unique=f'M{m:07}', name='Community Conversation: Youth', numberdate=f'2024{m:02}10') for m in range(1, 13)]).encode()
        def run(*a):
            if a[0] == 'page': return b'<a committeeid="AAA1AAAA" aria-label="Leonardtown">'   # the only board of the site
            if a[0] == 'meetings': return meets
            n.append(a)
            if len(n) > 1: raise A.Closed('BoardDocs refused our tools')
            return b'<html><p>' + b'No motions here. ' * 40 + b'</p></html>'
        with mock.patch.object(boarddocs, 'run', run): a = boarddocs.search({'system': 'boarddocs', 'base': 'https://go.boarddocs.com/in/x/Board.nsf/Public'}, Query(['rent'], '2024-01-01', '2024-12-31'), A.Ask(None, Web({})))
        self.assertEqual(len(n), 3); self.assertIn('9 more files were not asked for', ' '.join(a.unread)); self.assertEqual(a.skipped, '')   # the meeting's name does not make it another board

    def test_boarddocs_refusal_is_closed(self):
        import boarddocs
        with self.assertRaises(A.Down): boarddocs.committees('<html>Maintenance</html>')
        for out, err, want in (('403 GET https://x -> 9 bytes', '', A.Closed), ('', "blocked: BoardDocs' firewall refused https://x", A.Closed), ('404 GET https://x -> 9 bytes', '', A.Down)):
            with mock.patch.object(boarddocs.subprocess, 'run', lambda *a, **k: mock.Mock(stdout=out, stderr=err, returncode=1)), mock.patch.object(boarddocs.time, 'sleep'), self.assertRaises(want): boarddocs.run('page', 'in/x')

    def test_years_between_two_systems(self):
        two = [({'system': 'old'}, 'ok', Answer(first='2010-01-01', last='2019-07-23')), ({'system': 'new'}, 'ok', Answer(first='2023-12-06', last='2024-05-22'))]; f = lambda a, b: council.outcome(two, Query(['x'], a, b), False, today='2024-06-01')
        self.assertEqual(f('2018-01-01', '2024-03-01')[0], 'RECORDS DO NOT GO THAT FAR'); self.assertIn('2019-07-23 to 2023-12-06', f('2018-01-01', '2024-03-01')[1]); self.assertIn('all of 2020-01-01', f('2020-01-01', '2021-01-01')[1]); self.assertEqual(f('2012-01-01', '2013-01-01')[0], 'NO MATCH')
        two[1] = ({'system': 'new'}, 'closed', 'it refuses'); self.assertEqual(f('2024-01-01', '2024-02-01')[0], 'CLOSED TO US')

    def test_refused_files_are_closed(self):
        """Detroit's eSCRIBE lists its meetings and answers 403 for every file."""
        a = Web(lambda u: ('403', '', '') if 'Documents' in u else self.page(['2024-02-01', '2024-02-08', '2024-02-15'] if '02%2F01%2F2024' in u else []))
        import onbase
        with self.assertRaises(A.Closed) as e: onbase.search({'system': 'onbase', 'base': 'https://o.gov/OnBase'}, Query(['rent'], '2024-02-01', '2024-02-29'), A.Ask(None, a))
        self.assertIn('lists 3 meetings', str(e.exception)); self.assertIn('2024-02-01 minutes https://', str(e.exception)); self.assertEqual(sum('Documents' in u for u in a.asked), 2)   # two refusals, and never the second address of a refused file

    def test_a_file_we_cannot_read_is_not_read(self):
        with self.assertRaises(A.Down): A.Ask(None, Web(lambda u: ('200', '', 'PK\x00\x00 a Word file'))).text('https://a.org/x.docx')


if __name__ == '__main__': unittest.main()
