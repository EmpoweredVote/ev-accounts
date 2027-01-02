"""Tests of `npm run council`: saved samples and made-up answers. No request leaves this computer."""
import contextlib, io, json, os, re, shutil, sys, tempfile, unittest, urllib.parse
from unittest import mock
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..', 'stage5')]
import ask as A, council, legistar, places, saved_pages  # noqa: E402,E401
from records import Answer, Item, Query, printed_votes  # noqa: E402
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
        code, _, last = self.run_('--words', 'rent', '--from', '2020-01-01', '--to', '2024-12-31'); self.assertEqual((code, last), (0, 'OUTCOME\tNO MATCH\tthe records go from 2015-06-02 to 2026-12-31'))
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
        self.assertEqual(code, 0); self.assertIn('EVERY PLACE ASKED\nCity of Town1, MN\tFOUND\nCity of Town3, MN\tFOUND', out.getvalue())

    def test_the_answer_as_a_file(self):
        f = os.path.join(self.d, 'o.json'); self.run_('--words', 'rent', '--no-save', '--out', f, web=council_web([matter(3, 'Rent')])); j = json.load(open(f)); self.assertEqual((j['outcome'], j['systems'][0]['items'][0]['number']), ('FOUND', 'F-3'))

    def test_wrong_use_is_refused(self):
        for a in (['--from', '2024-1-1', '--words', 'x'], ['--words', ' '], ['--words', 'x', '--from', '2025-01-01', '--to', '2024-01-01'], ['--words', 'x', '--person', 'Jane']):
            with self.assertRaises(SystemExit) as e: self.run_(*a)
            self.assertEqual(e.exception.code, 2)


if __name__ == '__main__': unittest.main()
