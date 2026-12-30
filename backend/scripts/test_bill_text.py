"""Tests for bill_text.py: a folder store and a local web server, never production or a state site.
   python3 -I scripts/test_bill_text.py        (each test's defect was put in on purpose and seen failing, 2026-12-22)"""
import http.server, json, os, sys, tempfile, threading, time, unittest, unittest.mock

os.environ['BILL_TEXT_RESEARCH'] = tempfile.mkdtemp()   # no datasets, no federal files: only what a test plants
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bill_text as bt

FILL = ' SECTION 2. This Act amends the Education Code and is enacted by the Legislature of this State.' * 12
LIBRARY = "Relating to a school district's library materials and catalog"
LEAVE = 'Relating to a paid parental leave policy at public schools'


def page(title, body, num='S.B. No. 13'): return f'<html><head><title>bill</title></head><body><p>{num}</p><p>{title}</p><p>{body}{FILL}</p></body></html>'


PAGES = {
    '/lib': (200, page(LIBRARY, 'A library <s>may not remove a book because of its ideas</s> <u>shall remove harmful material</u>.')),
    '/leave': (200, page(LEAVE, 'A school shall offer parental leave.')),
    '/plain': (200, page(LIBRARY, 'A library shall keep a catalog.')),
    '/shell': (200, '<html><head><title>IGA</title></head><body><noscript>You need to enable JavaScript to run this app.</noscript><div id="root"></div></body></html>'),
    '/empty': (200, '<html><body></body></html>'), '/denied': (403, 'Access denied'), '/busy': (503, 'busy'),
    '/private/x': (200, page(LIBRARY, 'x')),
}


ROBOTS = {'body': 'User-agent: *\nDisallow: /private/\n'}


class H(http.server.BaseHTTPRequestHandler):
    hits = []
    def do_GET(self):
        if self.path == '/robots.txt': code, body = 200, ROBOTS['body']
        else: H.hits.append(self.path); time.sleep(.15); code, body = PAGES.get(self.path, (404, 'none'))
        b = body.encode(); self.send_response(code); self.send_header('Content-Type', 'text/plain' if 'robots' in self.path else 'text/html'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass


SRV = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=SRV.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{SRV.server_port}'


def cand(path, title=LIBRARY, special='', typ='Enrolled', date='2023-06-12'):
    return {'start': 2023, 'end': 2024, 'special': special, 'title': title, 'title2': '', 'legiscan_id': 1, 'session': 'test', 'texts': [{'type': typ, 'date': date, 'state_link': BASE + path}] if path else []}


class T(unittest.TestCase):
    ID = 'TX-SB-13-2023'
    def setUp(self): H.hits.clear(); bt.REQUESTS.clear(); self.dir = tempfile.mkdtemp(); self.s = bt.FolderStore(self.dir)
    def plant(self, *c): self.s._t('candidates', save={'TX-SB-13': list(c)})
    def text(self, d): return self.s.read(d['marked_path'] or d['plain_path']).decode()

    def test_moved_state_sites_are_asked_at_the_address_that_answers(self):
        oh = 'https://search-prod.lis.state.oh.us/solarapi/v1/general_assembly_134/bills/hb507/EN/06/hb507_06_EN?format=pdf'
        self.assertEqual(bt.live_url(oh), 'https://search-prod.lis.state.oh.us/api/v2/general_assembly_134/legislation/hb507/06_EN/pdf/')
        self.assertEqual(bt.live_url('http://www.lrc.ky.gov/recorddocuments/bill/18RS/HB137/bill.pdf'), 'https://apps.legislature.ky.gov/recorddocuments/bill/18RS/HB137/bill.pdf')
        for same in ('https://content.leg.colorado.gov/x/2024a_159_01.pdf', oh.replace('?format=pdf', ''), 'https://apps.legislature.ky.gov/recorddocuments/bill/25RS/hb137/bill.pdf'): self.assertEqual(bt.live_url(same), same)
        with tempfile.TemporaryDirectory() as d:   # the datasets' own list must come through it
            os.makedirs(d + '/OH-900049/OH/134th_Legislature_2021-2022/bill')
            json.dump({'bill': {'title': 'x', 'bill_id': 1, 'session': {'session_name': 's', 'year_start': 2021, 'year_end': 2022}, 'texts': [{'type': 'Enrolled', 'state_link': oh}]}}, open(d + '/OH-900049/OH/134th_Legislature_2021-2022/bill/HB507.json', 'w'))
            old, bt.DATASETS = bt.DATASETS, [d]
            try: got = bt.dataset_candidates({'state': 'OH', 'kind': 'HB', 'number': '507', 'year': 2021})
            finally: bt.DATASETS = old
        self.assertEqual(got[0]['texts'][0]['state_link'], bt.live_url(oh))

    def test_remake_reads_the_saved_original_again(self):
        """A fault in the text tool left wrong marks on saved Michigan texts (2026-12-23): remake them from the original, with no request."""
        import tempfile
        page = (b'<html><head><style>span.mibillstrike{text-decoration:line-through;} span.mibillnew{font-weight:bold;text-line-through:none;}</style></head><body>'
                b'<p>HOUSE BILL NO. 4317. A bill to amend 1994 PA 451. Sec. 1. <span class=mibillnew>The supervisor shall not issue a permit.</span></p></body></html>')
        with tempfile.TemporaryDirectory() as d:
            st = bt.FolderStore(d); c = {'state': 'MI', 'kind': 'HB', 'number': '4317', 'start': 2019, 'end': 2020, 'special': '', 'title': 'x'}
            row = bt.save(st, c, 'Introduced', None, 'https://www.legislature.mi.gov/a.htm', page, 'state-site', 'curl', 'test'); self.assertEqual((row['marks_struck'], row['marks_added']), (0, 1))
            st.write('mi/old.txt', b'[-The supervisor shall not issue a permit.-]', 'text/plain')
            st.remade(row['id'], {'marks_status': 'marks', 'marks_struck': 1, 'marks_added': 0, 'marks_note': None, 'text_tool': 'bill-text/5', 'plain_path': row['plain_path'], 'marked_path': 'mi/old.txt'})
            n = len(bt.REQUESTS); got = bt.remake(st, 'MI-HB-4317-2019'); self.assertEqual(len(bt.REQUESTS), n)
            self.assertEqual([(o, w) for _, o, w in got], [((1, 0), (0, 1))])
            now = st.docs(row['bill_key'])[0]; self.assertIn('{+The supervisor shall not issue a permit.+}', st.read(now['marked_path']).decode()); self.assertEqual(now['text_tool'], bt.TOOL)
            self.assertEqual(bt.remake(st, 'MI-HB-4317-2019'), [])   # nothing left to change
            st.remade(row['id'], {'marks_status': 'no-changes', 'marks_struck': None, 'marks_added': None, 'marks_note': 'a person checked', 'text_tool': 'bill-text/5', 'plain_path': row['plain_path'], 'marked_path': None})
            self.assertEqual(bt.remake(st, 'MI-HB-4317-2019'), [])   # a person's answer is never overwritten

    def test_one_session_under_two_year_ranges_is_one_bill(self):
        """Georgia: LegiScan prints 2019-2020, Open States 2019-2019, and both list a text, so 10 bills were refused as two (2026-12-23)."""
        def c(a, b, title, special=''): return {'state': 'GA', 'kind': 'HR', 'number': '48', 'start': a, 'end': b, 'special': special, 'title': title, 'title2': '', 'texts': [{'type': 'Introduced', 'state_link': f'u{a}{b}'}], 'session': 's'}
        b = {'id': 'GA-HR-48-2019', 'state': 'GA', 'kind': 'HR', 'number': '48', 'special': ''}; t = "Georgia's coastal tourism and fisheries; support"
        for pair in ([c(2019, 2020, t), c(2019, 2019, t)], [c(2019, 2019, t), c(2019, 2020, t)]):
            self.assertEqual(bt.choose(b, pair)['end'], 2020)
        with self.assertRaises(bt.Stop): bt.choose(b, [c(2019, 2020, t), c(2019, 2019, 'Wholly other matter; honor a school band')])
        with self.assertRaises(bt.Stop): bt.choose(b, [c(2019, 2020, t), c(2020, 2020, t)])
        self.assertEqual(bt.choose(b, [c(2019, 2020, t), c(2019, 2019, t, '1')])['end'], 2020)

    def test_minnesota_resolution_address(self):
        """revisor.mn.gov answers 404 on the listed text.php address of a resolution (type=resolution) and the page on the new one."""
        q = 'https://www.revisor.mn.gov/bills/text.php?number=SF4192&version=0&session=ls92&session_year=2022&session_number=0&type=resolution&format=pdf'
        self.assertEqual(bt.live_url(q), 'https://www.revisor.mn.gov/bills/92/2022/0/SF/4192/versions/0/pdf/')
        bill = 'https://www.revisor.mn.gov/bills/text.php?number=HF840&version=0&session=ls92&session_year=2021&session_number=0&format=pdf'
        self.assertEqual(bt.live_url(bill), bill)

    def test_a_maine_joint_resolution_prints_no_paper_number(self):
        """HP 1390 (2023), a joint resolution, prints only its draft number (131LR2652) and was refused as another document (2026-12-23)."""
        c = {'state': 'ME', 'kind': 'HP', 'number': '1390', 'start': 2023, 'end': 2024, 'title': 'Joint Resolution Affirming The Goals Of The Paris Climate Agreement', 'title2': ''}
        text = "STATE OF MAINE JOINT RESOLUTION AFFIRMING THE GOALS OF THE PARIS CLIMATE AGREEMENT WHEREAS, x Page 1 - 131LR2652(01)"
        u = 'https://www.mainelegislature.org/legis/bills/getPDF.asp?paper=HP1390&item=1&snum=131'
        self.assertTrue(bt.unnumbered_draft(c, text, u, True))
        self.assertFalse(bt.unnumbered_draft(c, text, u, None))
        self.assertFalse(bt.unnumbered_draft(c, text, u.replace('HP1390', 'HP1391'), True))
        self.assertFalse(bt.unnumbered_draft(c, text, u.replace('snum=131', 'snum=130'), True))
        self.assertFalse(bt.unnumbered_draft(c, text.replace('131LR', '130LR'), u, True))
        self.assertFalse(bt.unnumbered_draft(c, text.replace('PARIS CLIMATE AGREEMENT', 'SCHOOL BAND'), u, True))

    def test_missouri_title_on_file_is_a_summary(self):
        """LegiScan's Missouri title is the House's summary line, which no bill prints; three bills were refused (2026-12-23). The number, Assembly and session must match instead."""
        c = {'state': 'MO', 'kind': 'HB', 'number': '2738', 'start': 2026, 'end': 2026, 'special': '', 'title': 'Restricts areas relating to mining operations', 'title2': ''}
        text = 'SECOND REGULAR SESSION HOUSE BILL NO. 2738 103RD GENERAL ASSEMBLY INTRODUCED BY REPRESENTATIVE WOODS. AN ACT To repeal section 444.771, RSMo, and to enact in lieu thereof one new section. Be it enacted by the General Assembly.' + FILL
        def go(t, c=c): return bt.check_identity(c, t.encode(), 'pdf', t, 'u', 'listed')
        self.assertTrue(go(text))
        for bad in (text.replace('103RD', '102ND'), text.replace('SECOND', 'FIRST'), text.replace('REGULAR', 'EXTRAORDINARY')):
            with self.assertRaisesRegex(bt.Refusal, 'title words'): go(bad)
        with self.assertRaisesRegex(bt.Refusal, 'front of the document'): go(text.replace('NO. 2738', 'NO. 2739'))
        with self.assertRaisesRegex(bt.Refusal, 'title words'): go(text, {**c, 'special': '1'})

    def test_michigan_and_north_carolina_moved(self):
        """Michigan answers 404 on http and the page on https; North Carolina's old host sends you to ncleg.gov (60 and 8 bills refused, 2026-12-23)."""
        d = 'legislature.mi.gov/documents/2013-2014/billintroduced/House/htm/2013-HIB-4061.htm'
        for old in ('http://www.' + d, 'http://' + d, 'https://www.' + d): self.assertEqual(bt.live_url(old), 'https://www.' + d)
        self.assertEqual(bt.live_url('http://www.ncga.state.nc.us/Sessions/2013/Bills/Senate/HTML/S786v8.html'), 'https://www.ncleg.gov/Sessions/2013/Bills/Senate/HTML/S786v8.html')
        self.assertEqual(bt.live_url('http://example.org/legislature.mi.gov/x'), 'http://example.org/legislature.mi.gov/x')

    def test_massachusetts_2013_address_moved(self):
        """The 188th General Court's listed addresses send you to the home page (5 bills refused, 2026-12-23)."""
        for old in ('http://www.malegislature.gov/Document/Bill/188/House/H707.pdf', 'https://malegislature.gov/Document/Bill/188/House/H707.pdf'):
            self.assertEqual(bt.live_url(old), 'https://malegislature.gov/Bills/188/H707.pdf')
        self.assertEqual(bt.live_url('https://malegislature.gov/Bills/191/H785.pdf'), 'https://malegislature.gov/Bills/191/H785.pdf')

    def test_hawaii_number_is_stamped_on_paper(self):
        """Hawaii's PDF is a scan: the number is hand-stamped and the text layer loses it ("S B N O 11 so"). Its listed address names the bill and the year (22 bills refused, 2026-12-23)."""
        c = {'state': 'HI', 'kind': 'SB', 'number': '2780', 'start': 2020, 'end': 2020, 'special': '', 'title': 'RELATING TO OFFSHORE DRILLING.', 'title2': ''}
        text = 'S B N O 11 so THE SENATE THIRTIETH LEGISLATURE, 2020 STATE 0F HAWAII A BILL FOR AN ACT RELATING TO OFFSHORE DRILLING. BE IT ENACTED BY THE LEGISLATURE OF THE STATE OF HAWAII: SECTION 1.' + FILL
        u = 'https://data.capitol.hawaii.gov/sessions/session2020/bills/SB2780_.PDF'
        def go(t=text, u=u, listed='listed', c=c): return bt.check_identity(c, t.encode(), 'pdf', t, u, listed)
        self.assertTrue(go())
        self.assertTrue(go(u=u.replace('SB2780_.PDF', 'SB2780_CD1_.PDF')))
        for bad in ({'u': u.replace('2780', '2781')}, {'u': u.replace('session2020', 'session2018')}, {'listed': None}, {'u': 'https://example.org/sessions/session2020/bills/SB2780_.PDF'},
                    {'t': text.replace('RELATING TO OFFSHORE DRILLING', 'RELATING TO HOUSING')}, {'t': text.replace('LEGISLATURE, 2020', 'LEGISLATURE, 2018')}):
            with self.assertRaisesRegex(bt.Refusal, 'front of the document'): go(**bad)
        r = {**c, 'kind': 'HCR', 'number': '57', 'title': 'DECLARING A CLIMATE EMERGENCY AND REQUESTING STATEWIDE COLLABORATION TOWARD AN IMMEDIATE JUST TRANSITION.'}
        rt = 'STATE OF HAWAII H .C. R. NO. HOUSE CONCURRENT RESOLUTION ' + r['title'] + ' WHEREAS, x; BE IT RESOLVED' + FILL; ru = u.replace('SB2780', 'HCR57')
        self.assertTrue(go(rt, ru, c=r))   # a resolution prints no year: its long title is the proof
        with self.assertRaisesRegex(bt.Refusal, 'front of the document'): go(rt, ru, c={**r, 'title': 'RELATING TO CLIMATE.'})

    def test_utah_answers_only_over_https(self):
        """le.utah.gov stopped answering http, so every Utah text listed under http:// read as "no answer" (2026-12-24)."""
        for old in ('http://le.utah.gov', 'http://www.le.utah.gov', 'https://le.utah.gov'):
            self.assertEqual(bt.live_url(old + '/~2018/bills/sbillenr/SB0191.pdf'), 'https://le.utah.gov/~2018/bills/sbillenr/SB0191.pdf')
        self.assertEqual(bt.live_url('http://example.org/le.utah.gov/x'), 'http://example.org/le.utah.gov/x')

    def test_louisiana_answers_only_over_https(self):
        """legis.la.gov stopped answering http, so every Louisiana text listed under http:// read as "no answer" (2026-12-29)."""
        for old in ('http://www.legis.la.gov', 'http://legis.la.gov', 'https://www.legis.la.gov'):
            self.assertEqual(bt.live_url(old + '/legis/ViewDocument.aspx?d=1286073'), 'https://www.legis.la.gov/legis/ViewDocument.aspx?d=1286073')

    def test_texas_and_pennsylvania_moved(self):
        """Both old hosts only send you to the new one, so the reader refused 23 bills as another site's document (2026-12-23)."""
        self.assertEqual(bt.live_url('http://www.legis.state.tx.us/tlodocs/86R/billtext/pdf/HB00896I.PDF'), 'https://capitol.texas.gov/tlodocs/86R/billtext/pdf/HB00896I.PDF')
        pa = '://www.legis.state.pa.us/%s?txtType=PDF&sessYr=2021&sessInd=0&billBody=H&billTyp=B&billNbr=%s&pn=2121'
        for old in ('http' + pa % ('CFDOCS/Legis/PN/Public/btCheck.cfm', '1872'), 'https' + pa % ('cfdocs/legis/PN/Public/btCheck.cfm', '1872')):
            self.assertEqual(bt.live_url(old), 'https://www.palegis.us/legislation/bills/text/PDF/2021/0/HB1872/PN2121')
        self.assertEqual(bt.live_url('http' + pa % ('CFDOCS/Legis/PN/Public/btCheck.cfm', '351')), 'https://www.palegis.us/legislation/bills/text/PDF/2021/0/HB0351/PN2121')   # HB351 answers 404
        short = 'http://www.legis.state.pa.us/cfdocs/legis/PN/Public/btCheck.cfm?billNbr=5'
        self.assertEqual(bt.live_url(short), short)   # an address with parts missing stays as it is

    def test_florida_and_north_carolina_number_resolutions_with_the_bills(self):
        """The dataset lists HR 319 of Florida as H 319, and H.R. 1083 of North Carolina as H 1083: one number series a chamber."""
        fl = {'kind': 'H', 'number': '319', 'state': 'FL', 'start': 2018, 'end': 2018}
        for ok in ('HR 319 2018', 'HM 319', 'HB 319', 'HCR 319', 'HJR 319'): self.assertTrue(bt.number_seen(fl, 'HOUSE OF REPRESENTATIVES ' + ok), ok)
        for wrong in ('HR 3190', 'SR 319', 'HR 31'): self.assertFalse(bt.number_seen(fl, wrong), wrong)
        self.assertTrue(bt.number_seen(dict(fl, kind='S', number='828'), 'Florida Senate - 2018 SJR 828'))
        self.assertTrue(bt.number_seen(dict(fl, state='NC', number='1083'), 'H.R. 1083 GENERAL ASSEMBLY OF NORTH CAROLINA'))
        self.assertFalse(bt.number_seen(dict(fl, state='UT'), 'HR 319'))   # elsewhere a resolution has its own series

    def test_a_memorial_is_known_by_its_spelled_name(self):
        """Idaho prints HOUSE JOINT MEMORIAL NO. 14 and no abbreviation: six right documents were refused (2026-12-23)."""
        c = {'kind': 'HJM', 'number': '14', 'state': 'ID', 'start': 2018, 'end': 2018}
        self.assertTrue(bt.number_seen(c, 'IN THE HOUSE OF REPRESENTATIVES HOUSE JOINT MEMORIAL NO. 14 BY WAYS AND MEANS COMMITTEE'))
        self.assertTrue(bt.number_seen(dict(c, kind='SJM', number='102'), 'IN THE SENATE SENATE JOINT MEMORIAL NO. 102'))
        for wrong in ('HOUSE JOINT MEMORIAL NO. 144', 'SENATE JOINT MEMORIAL NO. 14', 'HOUSE CONCURRENT MEMORIAL 14', 'HOUSE JOINT RESOLUTION NO. 14'): self.assertFalse(bt.number_seen(c, wrong), wrong)

    def test_a_memorial_that_prays_has_the_words_of_a_bill(self):
        """Arizona's memorials say "Your memorialist prays" and need not hold enact, section or resolve (SCM 1001 of 2015)."""
        self.assertTrue(bt.BILL_WORDS.search('Your memorialist, the Senate of the State of Arizona, prays: 1. That the President not designate a monument.'))
        self.assertFalse(bt.BILL_WORDS.search('Meetings and agendas. Find a legislator. Contact us.'))

    def test_an_idaho_amendment_is_not_taken_for_the_bill(self):
        u = 'https://legislature.idaho.gov/wp-content/uploads/sessioninfo/2023/legislation/'
        L = [{'type': t, 'state_link': u + f} for t, f in (('Introduced', 'H0120.pdf'), ('Engrossed', 'H0120E1.pdf'), ('Amendment', 'H0120A1.pdf'))]
        self.assertEqual(bt.wanted(L, None)['state_link'], u + 'H0120E1.pdf')

    def test_an_amendment_is_not_taken_for_the_bill(self):
        ky = ['https://apps.legislature.ky.gov/recorddocuments/bill/18RS/SB249/bill.pdf', 'https://apps.legislature.ky.gov/recorddocuments/bill/18RS/SB249/SCA1.pdf']
        co = ['https://content.leg.colorado.gov/sites/default/files/documents/2024A/bills/2024a_159_01.pdf', 'https://content.leg.colorado.gov/sites/default/files/2024a_sb159_s_agr_001.pdf']
        for pair in (ky, co): self.assertEqual(bt.wanted([{'type': 'Draft', 'state_link': u} for u in pair], None)['state_link'], pair[0])
        eng = 'https://content.leg.colorado.gov/sites/default/files/documents/2023A/bills/2023a_159_h_awn_01.pdf'   # a committee's version of the whole bill stays
        self.assertEqual(bt.wanted([{'type': 'Draft', 'state_link': u} for u in (co[0], eng)], None)['state_link'], eng)

    def test_colorado_file_names_say_which_version_it_is(self):   # HB 1007 (2019): the signed act came back as the introduced text, and "enrolled" found nothing
        new = 'https://content.leg.colorado.gov/sites/default/files/documents/2019A/bills/2019a_1007'
        L = [{'type': k, 'date': '', 'state_link': u} for k, u in (('Introduced', 'https://content.leg.colorado.gov/sites/default/files/2019a_1007_signed.pdf'), ('Introduced', f'{new}_enr.pdf'), ('Introduced', f'{new}_rer.pdf'),
             ('Introduced', f'{new}_rev.pdf'), ('Introduced', f'{new}_01.pdf'), ('Introduced', f'{new}app.pdf'), ('Introduced', f'{new}_s_sa_01.pdf'), ('Engrossed', f'{new}_ren.pdf'), ('Engrossed', f'{new}_eng.pdf'))]
        end = lambda texts, v: bt.wanted(texts, v)['state_link'].rsplit('1007', 1)[1]
        self.assertEqual([end(L, v) for v in ('introduced', 'enrolled', 'engrossed', None)], ['_01.pdf', '_signed.pdf', '_ren.pdf', '_signed.pdf'])
        self.assertEqual(end(L[4:], None), '_ren.pdf')   # not passed: the last text of the first chamber, not the older one listed after it
        self.assertIsNone(bt.wanted(L[:4], 'introduced'))   # the text as filed is not listed: never another one in its place

    def test_georgia_mississippi_and_kentucky_list_the_newest_first(self):   # GA HB 328 (2025), MS HB 2 (2026), KY HB 1 (2026): a later version was given for the bill as filed
        t = lambda base, *n: [{'type': k, 'date': '', 'state_link': base + x} for k, x in n]; I = 'Introduced'
        end = lambda L, v: (bt.wanted(L, v) or {'state_link': 'none'})['state_link'].split('/')[-1]
        ga = t('https://www.legis.ga.gov/Legislation/20252026/', (I, '249076.pdf'), (I, '246950.pdf'), (I, '231674.pdf'), ('Amended', '249999.pdf'))
        self.assertEqual([end(ga, v) for v in ('introduced', None, '246950')], ['231674.pdf', '249076.pdf', '246950.pdf'])
        self.assertEqual(bt.wanted(ga, None)['type'], 'Later version')   # never saved as "Introduced"
        ms = t('https://billstatus.ls.state.ms.us/documents/2026/pdf/HB/0001-0099/', (I, 'HB0002PS.pdf'), (I, 'HB0002IN.pdf'), ('Comm Sub', 'HB0002CS.pdf')) + t('https://billstatus.ls.state.ms.us/documents/2026/pdf/ham/', ('Amended', 'HB0002_H_Amend_01.pdf'))
        self.assertEqual([end(ms, v) for v in ('introduced', None, 'committee')], ['HB0002IN.pdf', 'HB0002PS.pdf', 'HB0002CS.pdf'])
        ky = t('https://apps.legislature.ky.gov/recorddocuments/bill/26RS/hb1/', (I, 'bill.pdf'), (I, 'orig_bill.pdf')) + t('https://apps.legislature.ky.gov/law/acts/26RS/documents/', ('Chaptered', '0004.pdf'))
        self.assertEqual([end(ky, v) for v in ('introduced', None, 'current')], ['orig_bill.pdf', '0004.pdf', 'bill.pdf'])
        one = t('https://apps.legislature.ky.gov/recorddocuments/bill/25RS/hb9/', (I, 'bill.pdf')); self.assertEqual(end(one, 'introduced'), 'bill.pdf')   # the only text there is

    def test_introduced_is_the_first_text_when_a_state_calls_every_version_introduced(self):   # Ohio SB 219 (2025): the House version was given for the introduced one
        L = [{'type': 'Introduced', 'date': '', 'state_link': f'https://search-prod.lis.state.oh.us/api/v2/general_assembly_136/legislation/sb219/{c}/pdf/'} for c in ('00_IN', '01_RS', '02_PS', '04_PH')]
        self.assertIn('00_IN', bt.wanted(L, 'introduced')['state_link'])
        self.assertIn('02_PS', bt.wanted(L, '02_PS')['state_link'])
        D = [{'type': 'Introduced', 'date': d, 'state_link': f'https://x.gov/{d}'} for d in ('2025-03-01', '2025-01-01')]
        self.assertIn('2025-01-01', bt.wanted(D, 'introduced')['state_link'])
        self.assertIn('04_PH', bt.wanted(L, None)['state_link'])

    def test_held_bill_makes_no_request(self):
        self.plant(cand('/lib')); d, how = bt.get(self.s, self.ID); self.assertEqual((how, H.hits), ('fetched', ['/lib']))
        H.hits.clear(); bt.REQUESTS.clear(); d2, how = bt.get(self.s, self.ID)
        self.assertEqual((how, H.hits, bt.REQUESTS, d2['id']), ('held', [], [], d['id']))

    def test_held_bill_needs_no_claim(self):   # the first look at the store, alone
        self.plant(cand('/lib')); bt.get(self.s, self.ID); self.s.claim = lambda *a: self.fail('a held bill was claimed')
        d, how = bt.get(self.s, self.ID, offline=True); self.assertEqual((how, '_note' in d), ('held', False))

    def test_copy_that_lands_before_our_claim_is_used(self):   # the second look, alone
        self.plant(cand('/lib')); real = self.s.claim
        def claim(key, by):
            self.s.claim = real; bt.get(self.s, self.ID); H.hits.clear(); return real(key, by)
        self.s.claim = claim; self.assertEqual((bt.get(self.s, self.ID)[1], H.hits), ('held', []))

    def test_regular_and_special_session_are_two_bills(self):
        self.plant(cand('/lib'), cand('/leave', LEAVE, '4'))
        with self.assertRaisesRegex(bt.Stop, '2 sessions hold this number'): bt.get(self.s, self.ID)
        a, _ = bt.get(self.s, self.ID, special=''); b, _ = bt.get(self.s, self.ID, title=LEAVE)
        self.assertNotEqual(a['bill_key'], b['bill_key']); self.assertIn('library', self.text(a)); self.assertIn('parental', self.text(b))

    def test_wrong_title_is_refused(self):
        self.plant(cand('/lib'))
        with self.assertRaisesRegex(bt.Stop, "not this bill's"): bt.get(self.s, self.ID, title=LEAVE)
        self.plant(cand('/leave'))   # the list says library bill, the address serves the leave bill
        with self.assertRaisesRegex(bt.Stop, 'title words'): bt.get(self.s, self.ID)
        self.assertEqual(self.s._t('docs', []), [])

    def test_each_state_prints_its_number_its_own_way(self):
        def see(st, k, n, y, text): return bt.number_seen({'state': st, 'kind': k, 'number': n, 'start': y, 'end': y + (st in ('SC', 'MA'))}, text)
        for c in (('CO', 'HB', '1062', 2025, 'HOUSE BILL 25-1062 BY'), ('CO', 'SJR', '5', 2024, 'SENATE JOINT RESOLUTION 24-005'), ('SC', 'H', '3009', 2021, 'Session, 2021-2022 Bill 3009'),
                  ('SC', 'S', '129', 2021, 'Session Bill 129'), ('MA', 'HD', '352', 2023, 'HOUSE DOCKET, NO. 352 FILED'), ('TX', 'HB', '3466', 2023, 'H.B.ANo.A3466 1 AN ACT')): self.assertTrue(see(*c), c)
        for c in (('CO', 'HB', '1062', 2024, 'HOUSE BILL 25-1062 BY'), ('CO', 'SB', '1062', 2025, 'HOUSE BILL 25-1062 BY'), ('CO', 'HB', '106', 2025, 'HOUSE BILL 25-1062 BY'), ('CO', 'HB', '25', 2025, 'HOUSE BILL 25-1062 BY'), ('SC', 'S', '3009', 2021, 'Bill 3009'),
                  ('GA', 'HB', '3009', 2021, 'Bill 3009'), ('SC', 'H', '3009', 2021, 'Bill 30091'), ('MA', 'HD', '352', 2023, 'HOUSE DOCKET, NO. 3520'), ('MA', 'SD', '352', 2023, 'HOUSE DOCKET, NO. 352'), ('TX', 'HB', '346', 2023, 'H.B.ANo.A3466')): self.assertFalse(see(*c), c)

    def test_the_page_title_names_the_bill_when_a_menu_comes_first(self):
        c = {'state': 'MN', 'kind': 'HF', 'number': '1056', 'start': 2021, 'end': 2022, 'special': '', 'title': 'Firearms permits required', 'title2': None}
        def b(n): return f'<html><head><title>HF {n} Introduction - 92nd Legislature (2021 - 2022)</title></head><body><p>{"menu " * 900}</p><p>A bill for an act relating to firearms permits required; section 1.{FILL}</p></body></html>'.encode()
        def go(n): return bt.check_identity(c, b(n), 'html', bt.make_text_for_check(b(n), 'MN'), 'x')
        self.assertIn('number in the document', go('1056'))
        with self.assertRaisesRegex(bt.Refusal, 'not in the front'): go('1057')

    def test_without_a_listed_address_the_document_must_show_its_year(self):
        c = {'state': 'FL', 'kind': 'H', 'number': '6001', 'start': 2020, 'end': 2020, 'special': '', 'title': 'Licenses to carry', 'title2': None}
        def go(y, url='https://x.gov/a.pdf', proof=None): t = f'HB 6001 {y} An act relating to licenses to carry; amending section 790.' + FILL; return bt.check_identity(c, t.encode(), 'pdf', t, url, proof)
        self.assertTrue(go('2020')); self.assertTrue(go('', 'https://x.gov/Bill/2020/6001')); self.assertTrue(go('', proof='address listed for 2020'))
        for k in (('2021',), ('',), ('', 'https://x.gov/Bill/2021/6001'), ('2020', 'https://x.gov/Bill/2021/6001')):
            with self.assertRaisesRegex(bt.Refusal, 'which session'): go(*k)

    def test_a_pdf_and_a_web_page_of_one_version_are_one_text(self):
        V = 'https://lis.virginia.gov/cgi-bin/legp604.exe?221+ful+'; W = 'http://lawfilesext.leg.wa.gov/Biennium/2023-24/'; X = 'capitol.texas.gov/tlodocs/88R/billtext/'; M = 'legis/bills/getPDF.asp?paper=HP0644&snum=131&item='
        for a, b in ((V + 'SB275+hil', V + 'SB275+pdf'), (W + 'Pdf/Bills/1609.pdf', W + 'Htm/Bills/1609.htm'), ('https://' + X + 'html/HB03832E.htm', 'http://' + X + 'pdf/HB03832E.PDF'),
                     ('https://legislature.maine.gov/' + M + '1', 'https://www.mainelegislature.org/' + M + '1')): self.assertEqual(bt.one_text(a), bt.one_text(b))
        for a, b in ((V + 'SB275+hil', V + 'SB275S1+pdf'), (W + 'Pdf/Bills/1609.pdf', W + 'Htm/Bills/1609-S.htm'), ('https://' + X + 'html/HB03832E.htm', 'https://' + X + 'pdf/HB03832F.pdf'),
                     ('https://legislature.maine.gov/' + M + '1', 'https://www.mainelegislature.org/' + M + '2'), (W + 'a/1609.htm', W + 'b/1609.htm')): self.assertNotEqual(bt.one_text(a), bt.one_text(b))
        self.plant(cand('/lib')); bt.get(self.s, self.ID); n = len(H.hits); c = cand('/lib'); c['texts'][0].update(state_link=BASE + '/lib.pdf', date='2020-01-01'); self.plant(c)
        self.assertEqual(bt.get(self.s, self.ID)[1], 'held'); self.assertEqual(len(H.hits), n)

    def test_one_page_for_every_version_is_not_one_text(self):   # California: the introduced text was given for the chaptered one
        U = 'https://leginfo.legislature.ca.gov/faces/billTextClient.xhtml?bill_id=201720180SB221'
        def d(name, date, url=U): return {'version_name': name, 'version_date': date, 'source_url': url}
        def t(name, date, url=U): return {'type': name, 'date': date, 'state_link': url}
        intro = d('Introduced', '2017-02-02')
        self.assertIs(bt.held([intro], t('Introduced', '2017-02-02'), None), intro)
        for x in (t('Chaptered', '2018-09-04'), t('Amended', '2017-02-02'), t('Introduced', '2017-03-03'), t('Chaptered', '2018-09-04', U + '#94CHP')): self.assertIsNone(bt.held([intro], x, None), x)
        am = d('Amended', '2018-05-17', U + '#96AMD'); self.assertIs(bt.held([intro, am], t('Amended', '', U + '#96AMD'), None), am); self.assertIsNone(bt.held([am], t('Amended', '', U + '#95AMD'), None))
        p = U.replace('billTextClient', 'billPdf') + '&version=20170SB22199INT'; self.assertTrue(bt.held([d('Introduced', '', p)], t('Introduced', '', p), None))
        I = 'https://iga.in.gov/legislative/2023/bills/senate/158/'; self.assertIsNone(bt.held([d('Enrolled', '2023-04-05', I + '#5.ENRH')], t('Introduced', '2023-01-09', I), None))
        self.assertEqual(bt.version_url(U, 'Comm Sub', '2018-01-02'), U + '#Comm-Sub-2018-01-02'); self.assertEqual(bt.version_url(U + '#94CHP', 'x', ''), U + '#94CHP'); self.assertEqual(bt.version_url('https://x.gov/a', 'x', ''), 'https://x.gov/a')

    def test_an_older_california_version_is_never_fetched_as_that_version(self):
        U = 'https://leginfo.legislature.ca.gov/faces/billTextClient.xhtml?bill_id=202320240SB13'; c = {**cand(None), 'state': 'CA'}
        c['texts'] = [{'type': n, 'date': x, 'state_link': U, 'doc_id': i} for i, (n, x) in enumerate((('Introduced', '2023-01-02'), ('Chaptered', '2023-06-01')))]
        self.s._t('candidates', save={'CA-SB-13': [c]}); n = len(bt.REQUESTS)
        with self.assertRaisesRegex(bt.Stop, 'shows only the newest version'): bt.get(self.s, 'CA-SB-13-2023', version='Introduced')
        self.assertEqual(len(bt.REQUESTS), n)

    def test_two_names_for_one_address_are_said_out_loud(self):
        a = 'https://x.gov/HB5337H.pdf'; x = {'version_name': 'Introduced', 'version_date': None, 'source_url': a}
        self.assertIn('we hold it as "Introduced"', bt.held([x], {'type': 'Comm Sub', 'date': '', 'state_link': a}, None)['_note'])
        y = {'version_name': '1st Engrossment', 'version_date': None, 'source_url': a}; self.assertNotIn('_note', bt.held([y], {'type': 'Engrossed', 'date': '', 'state_link': a}, None))

    def test_a_kentucky_draft_needs_its_listed_address(self):
        c = {'state': 'KY', 'kind': 'HB', 'number': '108', 'start': 2017, 'end': 2017, 'special': '', 'title': 'AN ACT relating to firearms, including ammunition', 'title2': None}
        u = 'https://apps.legislature.ky.gov/recorddocuments/bill/17RS/HB108/bill.pdf'; t = 'UNOFFICIAL COPY 17 RS BR 816 1 AN ACT relating to firearms, including ammunition. SECTION 1.' + FILL
        def go(c=c, u=u, t=t, listed='listed'): return bt.check_identity(c, t.encode(), 'pdf', t, u, listed)
        self.assertIn('listed address names the bill', go())
        for k in ({'listed': None}, {'u': u.replace('HB108', 'HB1080')}, {'u': u.replace('17RS', '18RS')}, {'t': t.replace('17 RS', '18 RS')}, {'c': {**c, 'title': 'AN ACT relating to public school libraries and books'}}, {'c': {**c, 'state': 'OH'}}):
            with self.assertRaises(bt.Refusal, msg=k): go(**k)

    def test_hawaii_orders_its_versions_by_the_file_name(self):
        """Hawaii lists every version as "Introduced", with no date, in any order: HB 648's House draft was given for the text as filed (2026-12-24)."""
        t = lambda *n: [{'type': 'Introduced', 'date': '', 'state_link': f'https://data.capitol.hawaii.gov/sessions/session2023/bills/{x}.PDF'} for x in n]
        first = lambda *n: bt.wanted(t(*n), 'introduced')['state_link'].split('/')[-1]; last = lambda *n: bt.wanted(t(*n), None)['state_link'].split('/')[-1]
        self.assertEqual(first('HB648_HD1_', 'HB648_'), 'HB648_.PDF'); self.assertEqual(last('HB648_HD1_', 'HB648_'), 'HB648_HD1_.PDF')
        self.assertEqual(last('HB9_CD1_', 'HB9_SD2_', 'HB9_HD1_', 'HB9_'), 'HB9_CD1_.PDF')
        self.assertEqual(last('HB9_SD1_', 'HB9_HD2_', 'HB9_'), 'HB9_SD1_.PDF')   # a House bill's Senate draft comes after its House drafts
        self.assertEqual(last('SB9_SD2_', 'SB9_HD1_', 'SB9_'), 'SB9_HD1_.PDF')   # and the other way round
        self.assertEqual(last('SB9_SD1_SFA10_', 'SB9_HD1_PROPOSED_', 'SB9_SD1_', 'SB9_'), 'SB9_SD1_.PDF')   # a floor amendment or a proposal is not a version
        self.assertEqual([bt.wanted(t('HB9_HD1_', 'HB9_'), v)['type'] for v in ('introduced', None)], ['Introduced', 'HD1'])   # a later draft is not saved as "Introduced"
        with self.assertRaisesRegex(bt.Stop, 'as filed is not listed'): bt.wanted(t('HB648_HD1_'), 'introduced')

    def test_ohio_orders_its_versions_by_the_code_in_the_address(self):
        """Ohio's list has the newest version first, undated, all called "Introduced": SB 215's Senate-passed text was given for the text as filed (2026-12-29)."""
        t = lambda *n: [{'type': 'Introduced', 'date': '', 'state_link': f'https://search-prod.lis.state.oh.us/api/v2/general_assembly_135/legislation/sb215/{x}/pdf/'} for x in n]
        w = lambda v, *n: bt.wanted(t(*n), v)
        for n in (('02_PS', '01_RS', '00_IN'), ('00_IN', '01_RS', '02_PS')):
            self.assertIn('/00_IN/', w('introduced', *n)['state_link']); self.assertIn('/02_PS/', w(None, *n)['state_link'])
            self.assertEqual(w(None, *n)['type'], '02_PS'); self.assertIn('/01_RS/', w('01_RS', *n)['state_link'])
        self.assertIsNone(w('introduced', '02_PS', '01_RS'))   # the text as filed is not listed: never a later one in its place
        old = [dict(x, state_link=f'https://search-prod.lis.state.oh.us/solarapi/v1/general_assembly_135/bills/hb1/{c}/hb1_{c[3:]}_{c[:2]}?format=pdf') for x, c in zip(t('a', 'b'), ('PH/02', 'IN/00'))]
        self.assertIn('/IN/00/', bt.wanted(old, 'introduced')['state_link'])

    def test_a_hawaii_stamp_that_does_not_scan_needs_its_listed_address(self):
        """Hawaii stamps the number by hand and the page text loses it ("H B N _ _"): 28 good bills were refused (2026-12-24)."""
        c = {'state': 'HI', 'kind': 'HB', 'number': '1489', 'start': 2025, 'end': 2025, 'special': '', 'title': 'RELATING TO HOMELESSNESS.', 'title2': None}
        u = 'https://data.capitol.hawaii.gov/sessions/session2025/bills/HB1489_.PDF'
        t = 'HOUSE OF REPRESENTATIVES THIRTY-THIRD LEGISLATURE, 2025 STATE 0F HAWAII H B N _ _ A BILL FOR AN ACT RELATING TO HOMELESSNESS. BE IT ENACTED BY THE LEGISLATURE' + FILL
        def go(c=c, u=u, t=t, listed='listed'): return bt.check_identity(c, t.encode(), 'pdf', t, u, listed)
        self.assertIn('listed address names the bill', go())
        self.assertIn('listed address names the bill', go(t='STATE OF HAWAII H B NO a a A BILL FOR AN ACT RELATING TO HOMELESSNESS. BE IT ENACTED BY THE LEGISLATURE OF THE STATE OF HAWAII' + FILL))   # the header can be lost too: only a contradiction refuses
        self.assertIn('listed address names the bill', go(t=t.replace('H B N _ _', 'H B. N 0. .')))   # the O of "NO." read as a zero is not another number
        for k in ({'listed': None}, {'u': u.replace('HB1489', 'HB14890')}, {'u': u.replace('HB1489', 'SB1489')}, {'u': u.replace('session2025', 'session2024')}, {'t': t.replace('LEGISLATURE, 2025', 'LEGISLATURE, 2024')},
                  {'t': t.replace('H B N _ _', 'H.B. NO. 1488')}, {'t': t.replace('H B N _ _', 'H.C.R. NO. 88')}, {'t': t.replace('HOUSE OF REPRESENTATIVES', 'THE SENATE')}, {'c': {**c, 'title': 'RELATING TO PUBLIC SCHOOL LIBRARIES.'}}, {'t': t.replace('HAWAII', 'OHIO')}):
            with self.assertRaises(bt.Refusal, msg=k): go(**k)

    def test_pennsylvania_moved(self):
        old = 'http://www.legis.state.pa.us/CFDOCS/Legis/PN/Public/btCheck.cfm?txtType=PDF&sessYr=2021&sessInd=0&billBody=H&billTyp=B&billNbr=0653&pn=0609'
        self.assertEqual(bt.live_url(old), 'https://www.palegis.us/legislation/bills/text/PDF/2021/0/HB0653/PN0609')
        self.assertEqual(bt.live_url(old.replace('PDF', 'HTM').replace('http:', 'https:')), 'https://www.palegis.us/legislation/bills/text/HTM/2021/0/HB0653/PN0609')
        self.assertEqual(bt.live_url(old.split('&pn=')[0]), old.split('&pn=')[0])

    def test_a_tennessee_amendment_is_not_taken_for_the_bill(self):
        L = [{'type': 'Introduced', 'date': '', 'state_link': 'https://capitol.tn.gov/Bills/114/Bill/SB1240.pdf'}, {'type': 'Amended', 'date': '', 'state_link': 'https://capitol.tn.gov/Bills/114/Amend/HA0400.pdf'}]
        self.assertEqual(bt.wanted(L, None), L[0])

    def test_an_amendment_or_a_vote_sheet_is_not_taken_for_the_bill(self):
        """They stand last in the lists, so `get` asked for them in the place of the bill (campaign-finance, 2026-12-29)."""
        for bill, papers in {
            'https://documents.house.mo.gov/billtracking/bills251/hlrbillspdf/0304H.02P.pdf': ['https://documents.house.mo.gov/billtracking/bills251/amendpdf/0304H02.05H.pdf',
                'http://www.house.mo.gov/billtracking/bills201/rollcalls/028.003.pdf', 'http://www.senate.mo.gov/22info/BTS_Web/ShowAmendment.aspx?Id=4805'],
            'https://www.leg.state.nv.us/Session/82nd2023/Bills/AB/AB190.pdf': ['https://www.leg.state.nv.us/Session/82nd2023/Bills/Amendments/A_AB190_384.pdf'],
            'http://billstatus.ls.state.ms.us/documents/2023/pdf/HB/1300-1399/HB1310SG.pdf': ['http://billstatus.ls.state.ms.us/documents/2023/pdf/sam/HB1310_S_Cmte_Amend_01.pdf', 'http://billstatus.ls.state.ms.us/documents/2023/pdf/ham/HB1310_H_Amend_02.htm'],
            'https://olis.oregonlegislature.gov/liz/2025R1/Downloads/MeasureDocument/HB3390/Introduced': ['https://olis.oregonlegislature.gov/liz/2025R1/Downloads/ProposedAmendment/29710',
                'https://olis.oregonlegislature.gov/liz/2025R1/Downloads/MeasureDocument/HB3390/House%20Amendments%20to%20Introduced', 'https://olis.oregonlegislature.gov/liz/2019R1/Downloads/MeasureDocument/HB3390/Senate Amendments to A-Engrossed'],
            'https://le.utah.gov/Session/2025/bills/introduced/HB0300S04.pdf': ['https://le.utah.gov/Session/2025/bills/amended/HB0300S04.Samd.1.pdf', 'https://le.utah.gov/~2024/bills/hbillamd/HB0214.pdf'],
            'https://docs.legis.wisconsin.gov/document/proposaltext/2021/REG/SB213.pdf': ['https://docs.legis.wisconsin.gov/document/amends/2021/REG/SB213-SA2.pdf'],
            'https://www.azleg.gov/legtext/55leg/2r/bills/sb1460s.pdf': ['https://www.azleg.gov/legtext/55leg/2r/adopted/s.1460floorshope.pdf'],
        }.items():
            for x in papers:
                L = [{'type': 'Introduced', 'date': '', 'state_link': bill}, {'type': 'Amended', 'date': '', 'state_link': x}]
                self.assertEqual(bt.wanted(L, None)['state_link'], L[0]['state_link'], x)

    def test_one_session_listed_by_two_sources_is_one_bill(self):
        """Wisconsin's and Georgia's two-year sessions are one year long in Open States' lists: 17 bills stopped as "2 sessions" (2026-12-24)."""
        b = {'id': 'WI-AB-689-2023', 'special': None}; x = {'state': 'WI', 'kind': 'AB', 'number': '689', 'special': '', 'title2': '', 'session': 's', 'texts': [{'state_link': 'https://x'}]}
        own = dict(x, start=2023, end=2024, title='Pay for performance grant requirements, use of public lands', legiscan_id=5); os_ = dict(x, start=2023, end=2023, title='Relating to: pay for performance grant requirements, use of public lands', legiscan_id=None, bill_uuid='u')
        for L in ([own, os_], [os_, own]): got = bt.choose(b, [dict(y) for y in L]); self.assertEqual((got['end'], got.get('bill_uuid')), (2024, 'u'))
        for k in ({'title': 'Relating to: hunting licenses for minors'}, {'special': '1'}, {'start': 2025, 'end': 2025}):
            with self.assertRaisesRegex(bt.Stop, '2 sessions', msg=k): bt.choose(b, [dict(own), dict(os_, **k)])

    def test_only_sessions_of_the_year_are_searched(self):
        """Every lookup read all of a state's bills: 9 GB a day (2026-12-30)."""
        S = [{'id': 'a', 'name': '2021-2022 Regular Session', 'y': 2021}, {'id': 'b', 'name': '2023-2024 Regular Session', 'y': 2023},
             {'id': 'c', 'name': '2023-2024 First Special Session', 'y': 2023}, {'id': 'd', 'name': 'unnamed', 'y': None}]
        asked = []
        class L(bt.LiveStore):
            def _json(self, sql, **v):
                if 'legislative_bills' not in sql: return S
                asked.append(v); return [{'id': 'u1', 'title': 'x', 'session_id': 'b'}, {'id': 'u2', 'title': '', 'session_id': 'c'}]
        b = {'state': 'GA', 'kind': 'HB', 'number': '5', 'year': 2024}; got = L().candidates(b)
        self.assertEqual(asked[0]['ids'], 'b,c'); self.assertEqual([(c['bill_uuid'], c['start'], c['end'], c['special'], c['session']) for c in got], [('u1', 2023, 2024, '', S[1]['name'])])
        asked.clear(); self.assertEqual(L().candidates(dict(b, year=1999)), []); self.assertEqual(asked, [])

    def test_200_that_is_not_a_text_is_not_saved(self):
        for p in ('/shell', '/empty'):
            self.plant(cand(p))
            with self.assertRaisesRegex(bt.Stop, 'error-page'): bt.get(self.s, self.ID)
        self.assertEqual(self.s._t('docs', []), [])

    def test_deleted_words_stay_visible(self):
        self.plant(cand('/lib')); d, _ = bt.get(self.s, self.ID)
        self.assertEqual((d['marks_status'], d['marks_struck'], d['marks_added']), ('marks', 1, 1))
        self.assertIn('[-may not remove a book because of its ideas-]', self.text(d)); self.assertIn('{+shall remove harmful material+}', self.text(d))
        self.assertNotIn('ideas', self.s.read(d['plain_path']).decode())

    def test_a_printed_legend_is_not_a_change(self):
        m = bt.make_text(page(LIBRARY, 'Deletions appear in <s>this style type</s>.').encode(), 'html', 'IN')
        self.assertEqual((m['status'], m['struck']), ('unknown', 0)); self.assertIn('bold', m['note'])

    def test_arizonas_new_words_stand_in_a_span_of_their_own(self):
        """AZ HB 2723 of 2021 came back with 4 struck and 0 added: new words stand in <span class=UP>, which no reader knew."""
        page = b"""<html><body><p>16-926. The report shall list a <span
class=UP>new <span style='font-size:10pt'>inner</span> rule</span> and gifts of more than <s>$50</s> <span class=UP>$100</span> by <span class=SNUM>name</span>.</p></body></html>"""
        m = bt.make_text(page, 'html', 'AZ')
        self.assertEqual((m['struck'], m['added']), (1, 2)); self.assertRegex(m['marked'], r'\{\+new\s+inner\s+rule\+\} and gifts'); self.assertIn('{+$100+}', m['marked'])
        self.assertNotIn('{+name', m['marked']); self.assertIn('rule and gifts', m['plain'])
        self.assertEqual(bt.make_text(page, 'html', 'KS')['added'], 0)   # only Arizona's style sheet gives the class this meaning

    def test_arizonas_plural_title_words_are_found_in_the_singular(self):
        """AZ HB 2150 of 2014 and SB 1431 of 2017 were refused as another document: the title says scholarships and families, the law scholarship and family."""
        c = dict(state='AZ', kind='HB', number='2150', start=2014, end=2014, special='', title='Empowerment scholarships; military families', title2='')
        text = 'House Engrossed State of Arizona 2014 HOUSE BILL 2150. Be it enacted by the Legislature. Section 15-2401 is amended: an empowerment scholarship account for the family of a member of the armed forces. ' * 4
        self.assertIn('title words', bt.check_identity(c, text.encode(), 'html', text, 'https://x/2014/hb2150h.htm'))
        other = 'House Engrossed State of Arizona 2014 HOUSE BILL 2150. Be it enacted by the Legislature. Section 28-101 is amended: a motor vehicle dealer. ' * 5
        with self.assertRaisesRegex(bt.Refusal, 'title words'): bt.check_identity(c, other.encode(), 'html', other, 'https://x/2014/hb2150h.htm')
        with self.assertRaisesRegex(bt.Refusal, 'title words'): bt.check_identity(dict(c, state='KS'), text.encode(), 'html', text, 'https://x/2014/hb2150h.htm')

    def test_no_marks_is_unknown_until_a_person_checks(self):
        self.plant(cand('/plain')); d, _ = bt.get(self.s, self.ID); self.assertEqual(d['marks_status'], 'unknown')
        self.s.no_changes(d['id'], 'read the page: a new act'); self.assertEqual(bt.get(self.s, self.ID)[0]['marks_status'], 'no-changes')

    def test_two_runs_download_once(self):
        self.plant(cand('/lib')); out = []
        ts = [threading.Thread(target=lambda: out.append(bt.get(self.s, self.ID)[1])) for _ in range(5)]
        [t.start() for t in ts]; [t.join() for t in ts]
        self.assertEqual((H.hits, sorted(out)), (['/lib'], ['fetched'] + ['held'] * 4)); self.assertEqual(self.s._t('claims'), {})

    def test_refused_address_is_not_tried_again(self):
        self.plant(cand('/denied'))
        with self.assertRaisesRegex(bt.Stop, 'blocked'): bt.get(self.s, self.ID)
        with self.assertRaisesRegex(bt.Stop, 'refused us before'): bt.get(self.s, self.ID)
        self.assertEqual(H.hits, ['/denied'])
        with self.assertRaises(bt.Stop): bt.get(self.s, self.ID, retry='a person')
        self.assertEqual(H.hits, ['/denied'] * 2); self.assertIsNone(self.s.refusal(BASE + '/denied')['retry_allowed_by'])

    def test_a_wrong_document_is_judged_again_by_a_later_tool(self):
        self.plant(cand('/leave'))
        for _ in range(2):
            with self.assertRaises(bt.Stop): bt.get(self.s, self.ID)
        self.assertEqual(H.hits, ['/leave']); tool = bt.TOOL; bt.TOOL = 'bill-text/99'
        try:
            with self.assertRaises(bt.Stop): bt.get(self.s, self.ID)
        finally: bt.TOOL = tool
        self.assertEqual(H.hits, ['/leave'] * 2)

    XML = ('<?xml version="1.0"?><resolution><form><congress>115th CONGRESS</congress><session>1st Session</session><legis-num>H. J. RES. 45</legis-num>'
           '<current-chamber>IN THE HOUSE</current-chamber><legis-type>JOINT RESOLUTION</legis-type><official-title>Disapproving the oil and gas rule.</official-title></form>'
           '<text>That Congress disapproves the rule<quote>s</quote>, ' + 'and such rule shall have no force or effect. ' * 12 + '</text></resolution>').encode()

    def test_federal_xml_pieces_do_not_run_together(self):
        c = {'state': 'US', 'kind': 'HJRES', 'number': '45', 'start': 2017, 'end': 2018, 'special': '', 'session': '115', 'title': '', 'title2': ''}
        for text in (bt.make_text(self.XML, 'xml', 'US')['plain'], bt.make_text_for_check(self.XML, 'US')):
            self.assertIn('Session H. J. RES. 45 IN THE HOUSE', text); self.assertIn('rules,', text)     # a piece inside a sentence stays joined
            self.assertIn('number in the document', bt.check_identity(c, self.XML, 'xml', text, 'u'))
            with self.assertRaisesRegex(bt.Refusal, 'which session'): bt.check_identity({**c, 'start': 2019, 'end': 2020}, self.XML, 'xml', text, 'u')
            with self.assertRaisesRegex(bt.Refusal, 'HJRES 46 is not'): bt.check_identity({**c, 'number': '46'}, self.XML, 'xml', text, 'u')

    def test_colorado_prints_the_year_before_the_number(self):
        def seen(kind, n, head, year=2024): return bt.number_seen({'state': 'CO', 'kind': kind, 'number': n, 'start': year, 'end': year}, head)
        self.assertTrue(seen('HB', '1247', 'LLS NO. 24-0851.01 HOUSE BILL 24-1247 HOUSE SPONSORSHIP'))
        self.assertTrue(seen('SB', '49', 'INTRODUCED SENATE BILL 24-049 SENATE SPONSORSHIP'))
        self.assertTrue(seen('SJR', '3', 'SENATE JOINT RESOLUTION 24-003'))
        self.assertFalse(seen('SB', '49', 'INTRODUCED SENATE BILL 24-050 SENATE SPONSORSHIP'))         # another number
        self.assertFalse(seen('SB', '49', 'INTRODUCED SENATE BILL 23-049 SENATE SPONSORSHIP'))         # another year
        self.assertFalse(seen('HB', '49', 'INTRODUCED SENATE BILL 24-049 SENATE SPONSORSHIP'))         # the other chamber
        self.assertFalse(seen('SB', '49', 'LLS NO. 24-0049.01 SENATE SPONSORSHIP'))                   # the drafting number
        self.assertFalse(bt.number_seen({'state': 'TX', 'kind': 'SB', 'number': '49', 'start': 2024, 'end': 2024}, 'SENATE BILL 24-049'))

    def test_a_busy_site_is_not_a_refusal(self):
        self.plant(cand('/busy'))
        with self.assertRaisesRegex(bt.Stop, 'nothing recorded'): bt.get(self.s, self.ID)
        self.assertIsNone(self.s.refusal(BASE + '/busy')); self.assertEqual(self.s._t('claims'), {})

    def test_robots_is_followed(self):
        self.plant(cand('/private/x'))
        with self.assertRaisesRegex(bt.Stop, 'robots'): bt.get(self.s, self.ID)
        self.assertEqual(H.hits, [])

    def test_a_site_that_bars_claude_by_name_is_not_asked(self):   # akleg.gov, 2026-12-27: open to everybody, closed to ClaudeBot; two Alaska bills were fetched
        self.plant(cand('/plain'))
        with unittest.mock.patch.dict(ROBOTS, body='User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n'), unittest.mock.patch.dict(bt._robots, clear=True):
            with self.assertRaisesRegex(bt.Stop, 'robots.*Claude by name'): bt.get(self.s, self.ID)
        self.assertEqual(H.hits, []); self.assertEqual(self.s.refusal(BASE + '/plain')['kind'], 'robots')

    def test_a_site_that_bars_only_other_robots_is_asked(self):
        self.plant(cand('/plain'))
        with unittest.mock.patch.dict(ROBOTS, body='User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /\n'), unittest.mock.patch.dict(bt._robots, clear=True): bt.get(self.s, self.ID)
        self.assertEqual(H.hits, ['/plain'])

    def test_pennsylvania_printings_go_by_printer_number(self):   # Open States lists the newest first, undated, all "Introduced" (2026-12-24)
        u = 'https://www.palegis.us/legislation/bills/text/PDF/2019/0/SB0694/PN'
        L = [{'type': 'Introduced', 'date': '', 'state_link': u + n} for n in ('1284', '1191', '0832')]
        L.append({'type': 'Amended', 'date': '', 'state_link': 'http://www.legis.state.pa.us/CFDOCS/Legis/HA/Public/HaCheck.cfm?txtType=PDF&sYear=2019&sInd=0&body=S&type=B&bn=0694&pn=1191&aYear=2019&an=03308'})
        last, first = bt.wanted(L, None), bt.wanted(L, 'introduced')
        self.assertEqual((last['state_link'][-4:], last['type']), ('1284', 'Amended'))
        self.assertEqual((first['state_link'][-4:], first['type']), ('0832', 'Introduced'))
        self.assertEqual(bt.wanted(L, 'amended')['state_link'][-4:], '1284')

    def test_pennsylvania_new_site_amendments_are_not_the_bill(self):   # HB 479 and HB 2632 (2023, 2025): the new site's amendment address stopped the sort, so "introduced" was the newest printing (2026-12-30)
        u = 'https://www.palegis.us/legislation/'
        L = [{'type': 'Introduced', 'date': '', 'state_link': u + 'bills/text/PDF/2023/0/HB0479/PN' + n} for n in ('1815', '1804', '0447')]
        L.append({'type': 'Amended', 'date': '', 'state_link': u + 'amendments/text/2023/0/A01648'})
        self.assertEqual(bt.wanted(L, 'introduced')['state_link'][-4:], '0447')
        self.assertEqual(bt.wanted(L, None)['state_link'][-4:], '1815')

    def test_maine_lists_amendments_as_introduced(self):   # ME LD 1083, 322, 253 (2021, 2019) and 1365 (2023): a committee amendment was stored as the bill as filed
        u = 'https://www.mainelegislature.org/legis/bills/getPDF.asp?paper=HP0798&item=%d&snum=130'
        L = [{'type': 'Introduced', 'date': '', 'state_link': u % n} for n in (3, 1, 2)]
        first, last = bt.wanted(L, 'introduced'), bt.wanted(L, None)
        self.assertEqual((first['state_link'], first['type']), (u % 1, 'Introduced'))
        self.assertEqual((last['state_link'], last['type']), (u % 3, 'Item 3, not as filed'))
        self.assertIsNone(bt.wanted([L[0]], 'introduced'))   # only an amendment listed: a gap, never called the bill as filed
        named = [L[1], dict(L[2], type='Amended')]; self.assertEqual(bt.wanted(named, None)['type'], 'Amended')
        d = {'version_name': 'Introduced', 'version_date': None, 'source_url': u % 3}   # stored under the wrong name before this fix
        self.assertIn('check on the page itself', bt.held([d], last, None)['_note'])

    def test_mississippi_file_names_say_which_version_it_is(self):   # SB 2413 (2022) and eight more: the version passed by the Senate was given as the bill as filed
        u = 'http://billstatus.ls.state.ms.us/documents/2022/pdf/SB/2400-2499/SB2413%s.pdf'
        L = [dict(type=t, date='', state_link=u % c) for t, c in (('Introduced', 'PS'), ('Introduced', 'IN'), ('Comm Sub', 'CS'))]
        self.assertEqual(bt.wanted(L, 'introduced')['state_link'], u % 'IN')
        self.assertEqual(bt.wanted(L, None)['state_link'], u % 'PS')
        self.assertNotIn('introduced', bt.wanted(L, None)['type'].lower())
        self.assertEqual(bt.wanted(L + [dict(type='Introduced', date='', state_link=u % 'SG')], None)['state_link'], u % 'SG')
        self.assertIsNone(bt.wanted([L[0]], 'introduced'))   # the text as filed is not listed: never a later one in its place

    def test_a_south_dakota_amendment_is_not_taken_for_the_bill(self):   # SB 201 (2025) and six more: amendments are listed undated, as "Introduced"
        u = 'https://mylrc.sdlegislature.gov/api/Documents/%s.pdf'
        L = [dict(type=t, date=d, state_link=u % n) for t, d, n in (('Introduced', '', 282824), ('Introduced', '2025-02-05', 280784), ('Engrossed', '2025-02-25', 283001))]
        self.assertEqual(bt.wanted(L, 'introduced')['state_link'], u % 280784)
        self.assertEqual(bt.wanted(L[:2], None)['state_link'], u % 280784)
        self.assertIsNone(bt.wanted(L[:1], 'introduced')); self.assertIsNone(bt.wanted(L[:1], None))   # HB 1319 (2022): only an amendment is listed

    def test_a_new_version_is_a_new_row(self):
        self.plant(cand('/plain', typ='Introduced', date='2023-01-10')); bt.get(self.s, self.ID)
        self.plant(cand('/lib')); d, how = bt.get(self.s, self.ID); self.assertEqual((how, d['version_name'], len(self.s._t('docs'))), ('fetched', 'Enrolled', 2))
        old = PAGES['/lib']; c = dict(cand('/lib'), state='TX', kind='SB', number='13')
        bt.save(self.s, c, 'Enrolled', '2023-06-12', BASE + '/lib', PAGES['/plain'][1].encode(), 'state-site', 'curl', 'test')
        rows = [x for x in self.s._t('docs') if x['source_url'].endswith('/lib')]; self.assertEqual([bool(x.get('superseded_by')) for x in rows], [True, False]); self.assertEqual(old, PAGES['/lib'])

    def test_an_older_version_is_never_given_silently(self):
        self.plant(cand('/plain', typ='Introduced', date='2023-01-10')); bt.get(self.s, self.ID); self.plant(cand('/denied'))
        d, how = bt.get(self.s, self.ID); self.assertEqual((how, d['version_name']), ('held', 'Introduced')); self.assertIn('refused', d['_note'])

    def test_legiscan_is_closed_before_the_date(self):
        real = bt.datetime.date
        class Day(real):
            today = classmethod(lambda cls: real(2026, 12, 23))
        bt.datetime.date = Day
        try:
            with self.assertRaisesRegex(bt.Stop, 'no call made'): bt.legiscan_copy({}, {'doc_id': 1})
        finally: bt.datetime.date = real
        self.assertEqual(bt.REQUESTS, [])

    def test_legiscan_copy_asks_with_legiscans_own_document_number(self):
        """2026-12-24, CA AB 2223: Open States' list replaced LegiScan's list of the same session, and its invented doc_id was sent."""
        t = lambda n, d='2022-09-27': dict(type='Chaptered', date=d, state_link=f'https://x.gov/{n}', doc_id=n)
        tx = dict(cand(None), state='TX', kind='SB', number='13')
        own = dict(tx, legiscan_id=5, texts=[t(1, '2022-01-01'), t(2609184)]); os_ = dict(tx, legiscan_id=None, texts=[t(90769431, '2022-01-01'), t(90769432)])
        asked = []; old, bt.lc.bill_text_document = bt.lc.bill_text_document, lambda i: asked.append(i) or {'text': {'doc': 'eA=='}}
        real = bt.LEGISCAN_FROM; bt.LEGISCAN_FROM = bt.datetime.date(2000, 1, 1)
        try:
            for order in ([own, os_], [os_, own]):
                c = bt.choose(bt.parse_id(self.ID), [dict(x) for x in order]); bt.legiscan_copy(c, bt.wanted(c['texts'], None))
            self.assertEqual(asked, [2609184, 2609184])
            with self.assertRaisesRegex(bt.Stop, 'no call made'): bt.legiscan_copy(os_, os_['texts'][1])   # Open States' list alone: no number to ask with
            self.assertEqual(len(asked), 2)
        finally: bt.lc.bill_text_document = old; bt.LEGISCAN_FROM = real

    def test_put_checks_the_document(self):
        self.plant(cand(None))
        with self.assertRaisesRegex(bt.Stop, 'not saved'): bt.put(self.s, self.ID, PAGES['/leave'][1].encode(), BASE + '/2023/x', 'Enrolled')
        self.assertEqual(bt.put(self.s, self.ID, PAGES['/lib'][1].encode(), BASE + '/2023/x', 'Enrolled')[1], 'saved')

    def test_a_bill_filed_early_is_not_taken_for_its_namesake(self):
        """2026-12-29: 50 bills filed in November or December, asked for under the filing year, gave another bill of that number with no error."""
        import contextlib, io
        self.plant(cand('/lib')); os.environ['BILL_TEXT_STORE'] = self.dir; tsv = os.path.join(self.dir, 't.tsv'); outd = os.path.join(self.dir, 'out')
        def run(*x):
            b = io.StringIO()
            with contextlib.redirect_stdout(b): code = bt.main(['get', self.ID, '--out', outd, *x])
            return code, b.getvalue()
        try:
            code, out = run(); self.assertEqual(code, 0); self.assertIn('title: ' + LIBRARY, out)   # a person can see which bill came
            open(tsv, 'w').write(f'{self.ID}\t{LEAVE}\n'); code, out = run('--titles', tsv); self.assertEqual(code, 1); self.assertIn("not this bill's", out)
            open(tsv, 'w').write(f'{self.ID}\t{LIBRARY}\n'); self.assertEqual(run('--titles', tsv)[0], 0)
            open(tsv, 'w').write('TX-SB-14-2023\tx\n')
            with self.assertRaises(SystemExit), contextlib.redirect_stderr(io.StringIO()): run('--titles', tsv)
        finally: del os.environ['BILL_TEXT_STORE']

    def test_ids_and_sessions(self):
        self.assertEqual([bt.special_code(0, n) for n in ('2023-2024 Texas Regular Session', '884 Texas Special Session', '2025-2025_2nd_Special_Session', '2020 First Special Session', '2020 Special Session I', '2021_Special_Session')], ['', '4', '2', '1', '1', '1'])
        self.assertEqual([(b['kind'], b['number'], b['special']) for b in map(bt.parse_id, ('WA-ESSB-5044-2021', 'MN-HF-29-S1-2021', 'FL-HB-31-2026', 'MA-H5090-2021', 'TN-HB-0843-2023'))], [('SB', '5044', None), ('HF', '29', '1'), ('H', '31', None), ('H', '5090', None), ('HB', '843', None)])


if __name__ == '__main__': unittest.main(verbosity=1)
