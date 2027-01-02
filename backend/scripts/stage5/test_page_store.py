"""Tests of the page store and its command: a folder store and a local web server, no database, no outside site."""
import hashlib, http.server, json, os, shutil, subprocess, sys, tempfile, threading, unittest, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from unittest import mock as m
import page_store as ps  # noqa: E402
A, B = '7e09d11d-b6cf-5d7d-b90b-8a84838cc9d9', '11111111-1111-4111-8111-111111111111'

PICTURE = b'\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\1,' + bytes(range(32, 250)) * 15   # no page: 3,270 bytes that look like letters


def columns_pdf(left, right):
    """A one-page PDF with two columns of text."""
    s = 'BT /F 10 Tf ' + ' '.join(f'1 0 0 1 {x} {700 - 12 * i} Tm ({w}) Tj' for x, c in ((50, left), (320, right)) for i, w in enumerate(c)) + ' ET'
    objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>',
            f'<</Length {len(s)}>>stream\n{s}\nendstream', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
    out, at = b'%PDF-1.4\n', []
    for i, o in enumerate(objs, 1): at.append(len(out)); out += f'{i} 0 obj{o}endobj\n'.encode()
    x = len(out); return out + f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode() + b''.join(f'{a:010} 00000 n \n'.encode() for a in at) + f'trailer<</Size {len(objs) + 1}/Root 1 0 R>>\nstartxref\n{x}\n%%EOF'.encode()


class Site(http.server.BaseHTTPRequestHandler):
    robots, seen = 'User-agent: *\nDisallow: /shut\n', []
    def do_GET(self):
        Site.seen.append(self.path)
        code, body = (200, Site.robots) if self.path == '/robots.txt' else (404, 'page not found') if self.path == '/gone' else (200, '<html><body><p>I will carry the lamp.</p>' + '<p>word</p>' * 100 + '</body></html>')
        if self.path == '/moved-to-a-picture': self.send_response(302); self.send_header('Location', '/placeholder.png'); self.end_headers(); return
        if self.path == '/placeholder.png': body = PICTURE
        self.send_response(code); self.end_headers(); self.wfile.write(body if isinstance(body, bytes) else body.encode())
    def log_message(self, *a): pass


class T(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp(); os.makedirs(os.path.join(self.d, 'person-pages')); Site.seen = []; self.store = os.path.join(self.d, 'store')
        self.srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Site); threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.u = f'http://127.0.0.1:{self.srv.server_port}'
    def tearDown(self): self.srv.shutdown(); self.srv.server_close(); shutil.rmtree(self.d)
    def run_(self, *a, store=None):
        return subprocess.run([sys.executable, '-I', os.path.join(HERE, 'saved_pages.py'), *a, '--research', self.d], capture_output=True, text=True,
                              env=dict(os.environ, SAVED_PAGES_STORE=store or self.store, SAVED_PAGES_CACHE=os.path.join(self.d, 'cache')))
    def file(self, name, body):
        p = os.path.join(self.d, name); os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'w') as f: f.write(body)
        return p
    def manifest(self, *rows): return self.file('m.tsv', '\n'.join('\t'.join(r) for r in [('file', 'url', 'people', 'topic', 'how', 'date'), *rows]) + '\n')
    def pages(self): return list(ps.FolderStore(self.store)._t('pages').values())

    def test_sites_take_turns(self):
        """A list sorted by address must not put every worker on one site."""
        import saved_pages as sp
        want = [(f'https://a.org/{n}', '') for n in range(9)] + [('https://b.org/1', 'x'), ('https://c.org/1', '')]
        got = sp.mixed_sites(want)
        self.assertEqual([u for u, _ in got[:4]], ['https://a.org/0', 'https://b.org/1', 'https://c.org/1', 'https://a.org/1'])
        self.assertEqual(sorted(got), sorted(want)); self.assertEqual(sp.mixed_sites([]), [])

    def test_member_sites_on_one_server_are_one_site_and_refusals_stop(self):
        """2026-12-29: hundreds of <member>.house.gov sites were asked side by side; the server refused, and 2,000 requests followed."""
        class F(ps.Fetcher): PACE = 0
        f, asked = F(), []
        def get(u):
            asked.append(u); return ('200', b'', u) if u.endswith('robots.txt') else ('403', b'Access Denied', u)
        f.get = get
        r = [f.page(f'https://member{n}.house.gov/issues') for n in range(9)]
        self.assertEqual([x[1] for x in r[:5]], ['403'] * 5); self.assertEqual(len([u for u in asked if u.endswith('/issues')]), 5)
        self.assertTrue(all(x[0].startswith('not asked') and x[2] is None for x in r[5:])); self.assertEqual(f.page('https://other.org/a')[1], '403')
        g = F(); codes = iter(['403'] * 4 + ['200'] + ['403'] * 4); g.get = lambda u: ('200' if u.endswith('robots.txt') else next(codes), b'x', u)
        self.assertEqual([g.page(f'https://a.senate.gov/{n}')[1] for n in range(9)], ['403'] * 4 + ['200'] + ['403'] * 4)   # an answer in between starts the count again
        self.assertEqual([ps.Fetcher.site(u) for u in ('https://a.house.gov/x', 'https://nothouse.gov/', 'https://WWW.b.org/')], ['house.gov', 'nothouse.gov', 'www.b.org'])

    def test_a_site_that_never_answers_is_left_alone(self):
        """2026-12-29: one site let every request hang for 60 seconds, and the 100 pages of other sites in the same run waited behind it."""
        class F(ps.Fetcher): PACE = 0
        f, asked = F(), []
        def get(u):
            asked.append(u); return ('200', b'', u) if u.endswith('robots.txt') else ('000', b'', u) if 'mute.org' in u else ('200', b'x', u)
        f.get = get
        r = [f.page(f'https://mute.org/{n}') for n in range(9)]
        self.assertEqual([x[1] for x in r[:5]], ['000'] * 5); self.assertEqual(len([u for u in asked if not u.endswith('robots.txt')]), 5)
        self.assertTrue(all(x[0].startswith('not readable') and x[2] is None for x in r[5:]))   # "not readable": save's check for a dead network counts these words
        self.assertEqual(f.page('https://other.org/a')[1], '200')
        g = F(); codes = iter(['000'] * 4 + ['200'] + ['000'] * 4); g.get = lambda u: ('200' if u.endswith('robots.txt') else next(codes), b'x', u)
        self.assertEqual([g.page(f'https://b.org/{n}')[1] for n in range(9)], ['000'] * 4 + ['200'] + ['000'] * 4)

    def test_a_part_of_a_site_that_leads_to_a_dead_server_is_left_alone(self):
        """The real case of that day: /directory/<name> led to a port that never answers; curl says 301, not 000. The articles of the same site are fine."""
        dead = subprocess.CompletedProcess([], 28, b'\n301 http://directory.b.org:3194/x ', b'timed out'); good = subprocess.CompletedProcess([], 0, b'x\n200 https://b.org/2024/a ', b'')
        with m.patch.object(ps.subprocess, 'run', return_value=dead): self.assertEqual(ps.Fetcher().get('https://b.org/directory/x')[0], 'DEAD END')
        with m.patch.object(ps.subprocess, 'run', return_value=good): self.assertEqual(ps.Fetcher().get('https://b.org/2024/a')[0], '200')
        class F(ps.Fetcher): PACE = 0
        f, asked = F(), []
        def get(u):
            asked.append(u); return ('200', b'', u) if u.endswith('robots.txt') and ':3194' not in u else ('DEAD END', b'', 'http://directory.b.org:3194/x') if '/directory/' in u else ('000', b'', u) if ':3194' in u else ('200', b'x', u)
        f.get = get
        r = [f.page(f'https://b.org/{p}/{n}') for n in range(9) for p in ('directory', '2024')]
        self.assertEqual(len([u for u in asked if '/directory/' in u]), 5); self.assertEqual([x[1] for x in r[1::2]], ['200'] * 9)
        self.assertTrue(all(x[0].startswith('not readable') and x[2] is None for x in r[::2]))

    def test_save_keeps_the_page_here_and_in_the_store(self):
        r = self.run_('save', '--url', self.u + '/a', '--topic', 'lamps', '--people', A)
        self.assertEqual(r.returncode, 0, r.stderr); p, = self.pages()
        self.assertEqual((p['address'], p['people'], p['topics'], p['list'], p['usable'], p['state']), (self.u + '/a', [A], ['lamps'], 'command', True, 'text'))
        self.assertTrue(p['original_sha256']); txt = open(os.path.join(self.d, p['local_file'])).read()
        self.assertIn('Address: ' + self.u + '/a', txt); self.assertIn('I will carry the lamp.', txt)
        self.assertIn('lamp', self.run_('find', '--words', 'carry the lamp', '--person', A).stdout)
        self.assertEqual(self.run_('verify').returncode, 0)

    def test_an_address_listed_for_two_people_is_opened_once(self):
        """2027-01-02: one list held a page once for each person it names. It was fetched twice at the same time, the second copy replaced
        the first, and the first then waited for ever: "changed since it was saved"."""
        f = self.file('u.tsv', f'{self.u}/a\t{A}\n{self.u}/b\t{A}\n{self.u}/a\t{B}\n'); r = self.run_('save', '--urls', f, '--topic', 'lamps')
        self.assertEqual((r.returncode, Site.seen.count('/a'), r.stdout.count(self.u + '/a\t')), (0, 1, 1), r.stdout + r.stderr)
        self.assertEqual({p['address'][-1]: p['people'] for p in self.pages()}, {'a': sorted([A, B]), 'b': [A]})

    def test_a_page_on_file_is_not_opened_again(self):
        go = lambda *x, **k: self.run_('save', '--url', self.u + '/a', '--topic', *x, **k)
        go('lamps', '--people', A); Site.seen = []; r = go('oil', '--people', B)
        self.assertEqual((r.returncode, Site.seen), (0, []), r.stderr); self.assertIn('ON FILE', r.stdout); p, = self.pages()
        self.assertEqual((p['people'], p['topics']), (sorted([A, B]), ['lamps', 'oil'])); self.assertIn('I will carry the lamp.', open(r.stdout.strip().split('\t')[-1]).read())
        os.remove(os.path.join(self.d, p['local_file'])); self.assertIn('I will carry the lamp.', open(go('oil', '--nobody').stdout.strip().split('\t')[-1]).read())   # another computer
        self.assertEqual(Site.seen, []); go('oil', '--people', B, '--again'); self.assertIn('/a', Site.seen)
        Site.seen = []; r = go('oil', '--people', B, store='down'); self.assertIn('not known whether', r.stderr); self.assertIn('/a', Site.seen)

    def test_a_picture_is_never_a_page_that_was_read(self):
        """joewilsonforcongress.com/home/?page_id=12 leads to a placeholder picture; it was SAVED with 2,577 characters (2027-01-01)."""
        self.assertIn(b'IHDR', PICTURE); self.assertEqual(ps.page_text(PICTURE), '')
        for b in (b'\xff\xd8\xff\xe0\0\x10JFIF' + PICTURE, b'GIF89a\1\0' + PICTURE, b'RIFF\1\2\3\4WEBPVP8 ' + PICTURE, b'\xff\xd8\xff\xdb' + b'word ' * 900): self.assertEqual(ps.page_text(b), '')
        r = self.run_('save', '--url', self.u + '/moved-to-a-picture', '--topic', 'lamps', '--people', A)
        self.assertNotIn('SAVED', r.stdout); self.assertTrue(r.stdout.startswith('EMPTY'), r.stdout); self.assertIn('/placeholder.png', Site.seen)
        p, = self.pages(); self.assertEqual((p['state'], p['usable']), ('empty', False))
        self.assertEqual(ps.page_text('GIF89a is a word on a page. '.encode() * 3), 'GIF89a is a word on a page. ' * 3)   # text stays text

    def test_a_copy_we_may_not_use_is_never_offered(self):
        f = self.file('s3-prep-lamps/pages/v.txt', 'voter guide words ' * 60); S = ps.FolderStore(self.store); sys.path.insert(0, HERE); import saved_pages as sp
        r, files, blobs = sp.page_row(os.path.join(self.d, 'person-pages'), self.d, f, 'https://x.org/v', [A], ['lamps'], 'scan', '2026-12-01', 'scan', 'bars us', False); ps.send(S, [(r, files, blobs)])
        self.assertEqual(S.on_file([r['address_key']]), {})

    def test_a_shut_page_is_never_asked_for(self):
        r = self.run_('save', '--url', self.u + '/shut/x', '--topic', 'lamps', '--people', A)
        self.assertIn('NOT OPENED', r.stdout); self.assertEqual(Site.seen, ['/robots.txt']); self.assertEqual(self.pages(), [])

    def test_a_closed_site_is_not_even_asked_for_robots(self):
        f = ps.Fetcher(); f.get = lambda u: self.fail('asked ' + u)
        for u in ('https://ivoterguide.com/x', 'https://web.archive.org/web/2024/https://ivoterguide.com/x', 'https://onyourballot.vote411.org/x'): self.assertIsNone(f.page(u)[2], u)

    def test_store_down_waits_then_goes(self):
        r = self.run_('save', '--url', self.u + '/a', '--topic', 'lamps', '--people', A, store='down')
        self.assertEqual(r.returncode, 0); self.assertIn('1 waiting', r.stderr); self.assertEqual(self.pages(), [])
        self.assertEqual(self.run_('check', '--topic', 'lamps').returncode, 1)
        self.assertEqual(self.run_('sync').returncode, 0); self.assertEqual(len(self.pages()), 1)
        c = self.run_('check', '--topic', 'lamps'); self.assertEqual(c.returncode, 0, c.stdout + c.stderr)

    def test_one_refused_page_does_not_hold_the_others(self):
        good, bad = self.file('s3-prep-lamps/pages/g.txt', 'good words ' * 60), self.file('s3-prep-lamps/pages/b.txt', 'bad words ' * 60)
        self.run_('add', '--manifest', self.manifest((bad, 'https://x.org/b', A, 'lamps', 'by hand', '2026-12-27'), (good, 'https://x.org/g', A, 'lamps', 'by hand', '2026-12-27')), store='down')
        open(bad, 'a').write('changed'); r = self.run_('sync')
        self.assertEqual(r.returncode, 1); self.assertIn('changed since it was saved', r.stderr); self.assertEqual([p['address'] for p in self.pages()], ['https://x.org/g'])

    def test_a_waiting_page_whose_original_was_fetched_again_still_goes(self):
        """2026-12-28: three such pages waited for hours; each save after them sent its first hundred pages one by one, with the lock held."""
        r = self.run_('save', '--url', self.u + '/a', '--people', A, '--topic', 'lamps', store='down'); self.assertIn('1 waiting', r.stderr)
        f = next(os.path.join(p, x) for p, _, L in os.walk(os.path.join(self.d, 'saved-pages')) for x in L if x.endswith('.html'))
        with open(f, 'a') as h: h.write('<!-- another token -->')
        r = self.run_('sync'); self.assertEqual(r.returncode, 0, r.stderr); p, = self.pages()
        with open(f, 'rb') as h: self.assertEqual(p['original_sha256'], ps.sha(h.read()))

    def test_no_address_or_date_is_refused(self):
        f = self.file('p.txt', 'words')
        for url, date in (('', '2026-12-27'), ('x.org/a', '2026-12-27'), ('https://x.org', ''), ('https://x.org', 'today')):
            self.assertNotEqual(self.run_('add', '--manifest', self.manifest((f, url, A, 'lamps', 'by hand', date))).returncode, 0, (url, date))
        self.assertEqual(self.pages(), []); self.assertFalse(os.path.exists(os.path.join(self.d, 'person-pages/hand-pages.tsv')))

    def lists(self, *rows):
        cols = 'address file hash topic run date_saved people robots state chars best copies address_from'.split()
        self.file('person-pages/pages.tsv', '\n'.join('\t'.join(x) for x in [cols, *([r.get(c, '') for c in cols] for r in rows)]) + '\n')
    def line(self, u, f, robots='allowed', people=A): return dict(address=u, file=f, hash='0' * 15 + f[-5], topic='lamps', run='r', date_saved='2026-12-24', people=people, robots=robots, state='text', best='yes')

    def test_lists_go_in_closed_pages_are_kept_and_never_found(self):
        for n in '123': self.file(f'p{n}.txt', f'lamp page {n} ' * 50)
        L = [self.line('https://a.org/1', 'p1.txt', people=f'{A},{B}'), self.line('https://ivoterguide.com/2', 'p2.txt', 'bars Claude by name'), self.line('https://x.vote411.org/3', 'p3.txt')]
        self.lists(*L); r = self.run_('sync', '--lists'); self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual({p['address']: p['usable'] for p in self.pages()}, {'https://a.org/1': True, 'https://ivoterguide.com/2': False, 'https://x.vote411.org/3': False})
        out = self.run_('find', '--words', 'lamp', '--person', B).stdout; self.assertIn('a.org/1', out)
        out = self.run_('find', '--words', 'lamp', '--person', A).stdout; self.assertNotIn('ivoterguide', out); self.assertNotIn('vote411', out)
        self.assertIn('0 list lines', self.run_('sync', '--lists').stdout)
        L[2]['people'] = f'{A},{B}'; self.lists(*L); self.assertIn('1 list lines', self.run_('sync', '--lists').stdout)   # more people later
        self.assertIn(B, next(p for p in self.pages() if '411' in p['address'])['people'])

    def test_a_refused_page_does_not_hold_back_the_lists(self):
        """2026-12-31: 12 changed files of other topics waited, so `sync --lists` stopped before the lists; healthcare's five pages stayed here without a word."""
        self.file('w.txt', 'a lamp that waits ' * 40); self.manifest((os.path.join(self.d, 'w.txt'), 'https://a.org/w', A, 'lamps', 'opened', '2026-12-31'))
        self.run_('add', '--manifest', os.path.join(self.d, 'm.tsv'), store='down'); self.assertEqual(self.pages(), [])
        self.file('w.txt', 'changed since ' * 40); self.file('p1.txt', 'the lamp ' * 60); self.lists(self.line('https://a.org/1', 'p1.txt'))
        r = self.run_('sync', '--lists'); self.assertIn('REFUSED, still waiting', r.stderr); self.assertEqual(r.returncode, 1)
        self.assertIn('https://a.org/1', [x['address'] for x in self.pages()])

    def test_a_file_the_store_refuses_does_not_hold_back_the_other_lists_pages(self):
        """2027-01-01: one 50 MB download of campaign-finance was refused as too large, `sync --lists` died there, and no page of any other topic went in."""
        from unittest import mock
        self.file('p1.txt', 'the lamp one'); self.file('big.txt', 'the lamp is big ' * 50); self.file('p2.txt', 'the lamp two')
        self.lists(self.line('https://a.org/1', 'p1.txt'), self.line('https://a.org/big', 'big.txt'), self.line('https://a.org/2', 'p2.txt'))
        with mock.patch.dict(os.environ, SAVED_PAGES_TEST_LIMIT='300'): r = self.run_('sync', '--lists')
        self.assertEqual(sorted(x['address'] for x in self.pages()), ['https://a.org/1', 'https://a.org/2'], r.stderr[-300:])
        self.assertEqual(r.returncode, 1); self.assertIn('NOT SENT', r.stdout); self.assertIn('https://a.org/big', r.stdout); self.assertIn('too large', r.stdout)

    def test_a_page_over_the_limit_also_as_text_is_never_sent(self):
        import unittest.mock as mock, saved_pages as sp
        item = lambda n, b: (dict(address=f'https://a.org/{n}', local_file=n), [], {n: ('text', b)}); sent = []
        with mock.patch.object(ps, 'MAX_FILE', 100), mock.patch.object(ps, 'send', lambda s, i: sent.extend(x[0]['local_file'] for x in i) or len(i)):
            new, bad = sp.send_apart(None, [item('one', b'x'), item('big', b'x' * 101), item('two', b'x')])
        self.assertEqual((new, sent), (2, ['one', 'two'])); self.assertEqual(len(bad), 1); self.assertIn('https://a.org/big', bad[0])

    def test_a_vote_smart_404_is_a_moved_page_not_a_gone_one(self):
        """2026-12-31: votesmart.org answers 404 for its old addresses; the statement stands on justfacts.votesmart.org. 205 addresses had counted as read."""
        import saved_pages as sp
        self.lists(*[dict(self.line(u, 'none.txt'), state='gone', chars='847') for u in ('https://votesmart.org/public-statement/1/issue-position-lamps', 'https://a.org/gone')])
        got = sp.short_pages(os.path.join(self.d, 'person-pages'), self.d); self.assertEqual([g['url'] for g in got.values()], ['https://votesmart.org/public-statement/1/issue-position-lamps'])
        self.assertIn('moved', list(got.values())[0]['why'])

    def test_two_syncs_take_turns(self):
        import fcntl
        self.file('p1.txt', 'the lamp'); self.lists(self.line('https://a.org/1', 'p1.txt')); g = open(os.path.join(self.d, 'person-pages/.sync-lists'), 'w'); fcntl.flock(g, fcntl.LOCK_EX)
        p = subprocess.Popen([sys.executable, '-I', os.path.join(HERE, 'saved_pages.py'), 'sync', '--lists', '--research', self.d], stdout=subprocess.PIPE, text=True, env=dict(os.environ, SAVED_PAGES_STORE=self.store))
        self.assertIn('another session', p.stdout.readline()); time.sleep(0.3); self.assertIsNone(p.poll()); self.assertEqual(self.pages(), [])
        g.close(); self.assertIn('1 new', p.communicate(timeout=30)[0]); self.assertEqual(len(self.pages()), 1)

    def test_another_computer_reads_from_the_store(self):
        self.file('p1.txt', 'the lamp is mine'); self.lists(self.line('https://a.org/1', 'p1.txt')); self.run_('sync', '--lists')
        os.remove(os.path.join(self.d, 'p1.txt')); os.remove(os.path.join(self.d, 'person-pages/pages.tsv'))
        self.assertIn('the lamp is mine', self.run_('find', '--words', 'lamp', '--person', A).stdout)
        r = self.run_('find', '--words', 'lamp', '--person', A, store='down'); self.assertIn('did not answer', r.stderr)

    def test_a_listed_page_whose_file_was_deleted_comes_from_the_store(self):
        """2026-12-27: 42,945 stored files were deleted here to free the disk. The list line stayed, hid the store's copy, and find saw nothing."""
        self.file('p1.txt', 'the lamp is mine'); self.file('p2.txt', 'a lamp for all'); self.lists(self.line('https://a.org/1', 'p1.txt'), self.line('https://a.org/2', 'p2.txt', people=''))
        self.run_('sync', '--lists'); out = os.path.join(self.d, 'o.tsv'); find = lambda **k: self.run_('find', '--words', 'lamp', '--person', A, '--out', out, **k)
        self.assertNotIn('not files here', find().stderr)
        for n in '12': os.remove(os.path.join(self.d, f'p{n}.txt'))
        r = find(); self.assertIn(' 0 files gone', r.stderr); self.assertIn('the lamp is mine', open(out).read()); self.assertIn('1 pages with hits are not files here', r.stderr)   # 2026-12-30: a scan skipped 3,378 of them without a word
        self.assertIn('a lamp for all', open(out + '.nobody.tsv').read())
        self.assertIn(' 2 files gone', find(store='down').stderr)   # still said when nothing else has the page

    def test_check_names_a_file_nobody_gave_an_address(self):
        old = self.file('s3-prep-lamps/stage5/pages/old.html', '<p>old</p>'); os.utime(old, (1.7e9, 1.7e9))
        r = self.run_('check', '--topic', 'lamps'); self.assertEqual(r.returncode, 0, r.stdout); self.assertIn('1 older', r.stdout)
        p = self.file('s3-prep-lamps/stage5/pages/new.html', '<p>new</p>'); t = time.time() + 5 * 86400
        import page_scan, saved_pages; n = page_scan.check(os.path.join(self.d, 'person-pages'), self.d, 'lamps', [], saved_pages.missing_lines, ps.FolderStore(self.store), '2026-01-01')
        self.assertEqual(n, 1); self.assertEqual(self.run_('check', '--topic', 'lampz').returncode, 2)

    def test_check_goes_on_when_the_cleanup_deletes_a_file_under_it(self):
        """2026-12-30: the runner's cleanup deleted an original between the listing and the reading, and the closing check broke off."""
        self.file('s3-prep-lamps/stage5/pages/a.html', '<p>a</p>'); self.file('s3-prep-lamps/stage5/pages/b.html', '<p>b</p>')
        import page_scan, saved_pages
        def gone(path, *a, **k):
            if str(path).endswith('a.html'): raise FileNotFoundError(path)
            return open(path, *a, **k)
        with m.patch.object(page_scan, 'open', gone, create=True), m.patch('builtins.print') as said:
            n = page_scan.check(os.path.join(self.d, 'person-pages'), self.d, 'lamps', [], saved_pages.missing_lines, ps.FolderStore(self.store), '2026-01-01')
        text = ' '.join(str(c.args[0]) + ' ' + str(c.args[1:]) for c in said.call_args_list)
        self.assertEqual(n, 1); self.assertIn('b.html', text); self.assertNotIn('a.html', text)

    def test_html_is_stored_compressed_and_comes_back_whole(self):
        """HTML goes to the store as gzip under the same name; the sha256 stays that of the page. What was stored before is read as it is."""
        import gzip, unittest.mock as m
        page = ('<p>' + 'the lamp is mine ' * 400 + '</p>').encode(); pdf = b'%PDF-1.4 ' + b'x' * 500; tiny = b'<p>a</p>'; gz = gzip.compress(b'a file that was gzip when we saved it' * 9)
        F = {ps.sha(b): (k, b) for k, b in (('html', page), ('pdf', pdf), ('html', tiny), ('other', gz))}; held = {}
        def http(self, method, path, body=None, ctype=None):
            if method == 'POST': held[path] = (body, ctype); return 200, b''
            return (200, held[path][0]) if path in held else (404, b'')
        with m.patch.object(ps.LiveStore, 'http', http):
            s = ps.LiveStore(); s.put(F)
            b, ctype = held[ps.path_of(ps.sha(page), 'html')]
            self.assertLess(len(b), len(page) / 4); self.assertEqual((gzip.decompress(b), ctype), (page, 'application/gzip'))
            self.assertEqual(held[ps.path_of(ps.sha(pdf), 'pdf')], (pdf, 'application/pdf')); self.assertEqual(held[ps.path_of(ps.sha(tiny), 'html')], (tiny, 'text/html'))
            for h, (k, x) in F.items(): self.assertEqual(s.read(h, k), x)
            held[ps.path_of(ps.sha(page), 'html')] = (page, 'text/html'); self.assertEqual(s.read(ps.sha(page), 'html'), page)          # stored before 2026-12-30
            held[ps.path_of(ps.sha(page), 'html')] = (b[:-20], ''); self.assertRaises(ps.Refused, s.read, ps.sha(page), 'html')            # cut short
            held[ps.path_of(ps.sha(page), 'html')] = (gzip.compress(b'another page'), ''); self.assertNotEqual(ps.sha(s.read(ps.sha(page), 'html')), ps.sha(page))   # verify sees it
        d = ps.FolderStore(self.store); d.put(F); self.assertEqual({h: d.read(h, k) for h, (k, _) in F.items()}, {h: x for h, (_, x) in F.items()})
        self.assertLess(os.path.getsize(os.path.join(self.store, 'files', ps.sha(page) + '.html')), len(page) / 4)

    def test_verify_sees_a_changed_file(self):
        self.file('p1.txt', 'the lamp'); self.lists(self.line('https://a.org/1', 'p1.txt')); self.run_('sync', '--lists')
        d = os.path.join(self.store, 'files'); open(os.path.join(d, os.listdir(d)[0]), 'a').write('x')
        r = self.run_('verify'); self.assertEqual(r.returncode, 1); self.assertIn('DOES NOT MATCH', r.stdout)

    def test_tidy_deletes_only_originals_the_store_gave_back(self):
        """One page for each reason to stay, and one that goes. The search still finds it, and `original` brings it back whole."""
        for n in 'abcde': self.run_('save', '--url', f'{self.u}/{n}', '--topic', 'lamps', '--people', A)
        P = {p['address'][-1]: p for p in self.pages()}; txt = {n: os.path.join(self.d, p['local_file']) for n, p in P.items()}
        orig = {n: next(t[:-4] + e for e in ('.html', '.htm', '.raw', '.pdf') if os.path.exists(t[:-4] + e)) for n, t in txt.items()}
        for n in 'bcde': open(orig[n], 'a').write(f'<p>{n}</p>')   # the test site gives one body for every address: make each its own
        store = ps.FolderStore(self.store); F = lambda: store._t('files')
        for n in 'cde': b = open(orig[n], 'rb').read(); s = ps.sha(b); store.put({s: ('html', b)}); store._t('files', {**F(), s: dict(sha256=s, byte_size=len(b), file_type='html', body_text='')})
        whole = open(orig['a'], 'rb').read(); tidy = lambda *a: self.run_('tidy', *a)
        self.assertIn('would delete 0', tidy('--hours', '0').stdout); self.assertIn('not read back yet', tidy('--hours', '0').stdout)
        self.assertEqual(self.run_('verify').returncode, 0)
        os.rename(txt['c'], txt['c'] + '.away')                                                        # c: no text beside it
        with open(os.path.join(self.d, 'person-pages', 'waiting.jsonl'), 'w') as f: f.write(json.dumps(P['d']) + '\n')   # d waits
        t = time.time() + 3600; os.utime(orig['e'], (t, t))                                          # e is young; b is not in the store
        r = tidy('--hours', '0'); self.assertIn('would delete 1 originals', r.stdout, r.stderr); self.assertTrue(all(map(os.path.exists, orig.values())))
        self.assertIn('would delete 0', tidy().stdout)                                               # 24 hours without being asked
        r = tidy('--hours', '0', '--go'); self.assertIn('deleted 1 originals', r.stdout, r.stderr)
        for why in ('no text beside it', 'waits for the store', 'saved in the last', 'not in the store'): self.assertIn(why, r.stdout)
        self.assertEqual({n for n, p in orig.items() if not os.path.exists(p)}, {'a'}); self.assertTrue(os.path.exists(txt['a']))
        os.remove(os.path.join(self.d, 'person-pages', 'waiting.jsonl')); os.rename(txt['c'] + '.away', txt['c'])
        self.assertIn(self.u + '/a', self.run_('find', '--words', 'carry the lamp', '--person', A).stdout)
        out = os.path.join(self.d, 'back.html'); r = self.run_('original', '--url', self.u + '/a', '--out', out)
        self.assertEqual(r.returncode, 0, r.stderr); self.assertEqual(open(out, 'rb').read(), whole)
        self.assertEqual(self.run_('original', '--url', self.u + '/zz', '--out', out + '2').returncode, 1)

    def test_tidy_takes_the_originals_of_finished_searches(self):
        """A topic's search keeps page originals of its own (<unit>/html/orig-<hash>.html): 4.2 GB stood there on 2027-01-01, 99% of it in the store."""
        store = ps.FolderStore(self.store); old = time.time() - 30 * 3600
        def unit(name, n, stored=True, when=old, file=None):
            d = os.path.join(self.d, 's3-prep-lamps', 'stage5', 'search', name); os.makedirs(os.path.join(d, 'html'), exist_ok=True)
            p = os.path.join(d, 'html', file or 'orig-%024x.html' % n); b = f'<html><p>lamp {n}</p></html>'.encode(); open(p, 'wb').write(b)
            if stored: s = ps.sha(b); store.put({s: ('html', b)}); store._t('files', {**store._t('files'), s: dict(sha256=s, byte_size=len(b), file_type='html', body_text='')})
            os.utime(p, (when, when)); return p
        goes = unit('quiet', 1); missing = unit('quiet', 2, stored=False); other = unit('quiet', 3, file='notes.html')
        busy = unit('busy', 4); note = os.path.join(os.path.dirname(os.path.dirname(busy)), 'results.json'); open(note, 'w').write('{}')   # somebody works in this unit now
        young = unit('young', 5, when=time.time() - 3600); link = os.path.join(os.path.dirname(goes), 'orig-%024x.html' % 9); os.symlink(other, link); os.utime(link, (old, old), follow_symlinks=False)
        r = self.run_('tidy', '--hours', '3', '--go'); self.assertIn('not read back yet', r.stdout, r.stderr); self.assertTrue(os.path.exists(goes))
        self.assertEqual(self.run_('verify').returncode, 0)
        r = self.run_('tidy', '--hours', '3'); self.assertIn('would delete 1 originals', r.stdout, r.stderr); self.assertTrue(os.path.exists(goes))
        r = self.run_('tidy', '--hours', '3', '--go'); self.assertIn('deleted 1 originals', r.stdout, r.stderr); self.assertFalse(os.path.exists(goes))
        for p in (missing, other, busy, note, young): self.assertTrue(os.path.exists(p), p)
        self.assertTrue(os.path.islink(link)); self.assertIn('a search worked here in the last 24 hours', r.stdout); self.assertIn('not in the store', r.stdout)
        os.utime(note, (old, old)); self.assertIn('deleted 1 originals', self.run_('tidy', '--hours', '3', '--go').stdout); self.assertFalse(os.path.exists(busy))

    def test_clean_reads_back_then_deletes_in_one_go(self):
        """What the topic runner starts before each step: `verify` and `tidy` together, one at a time on this Mac."""
        import fcntl
        self.run_('save', '--url', self.u + '/a', '--topic', 'lamps', '--people', A)
        top = os.path.join(self.d, 'saved-pages'); left = lambda *e: [f for _, _, fs in os.walk(top) for f in fs if f.endswith(e)]
        self.assertEqual(len(left('.html')), 1)
        r = self.run_('clean', '--hours', '0', store='down'); self.assertEqual(r.returncode, 1); self.assertEqual(len(left('.html')), 1)
        r = self.run_('clean', '--hours', '0'); self.assertIn('would delete 1 originals', r.stdout, r.stderr); self.assertEqual(len(left('.html')), 1)
        r = self.run_('clean', '--go'); self.assertIn('deleted 0 originals', r.stdout, r.stderr); self.assertEqual(len(left('.html')), 1)
        with open(os.path.join(self.d, 'person-pages', 'clean.lock'), 'w') as f:
            fcntl.flock(f, fcntl.LOCK_EX)
            r = self.run_('clean', '--hours', '0', '--go'); self.assertEqual(r.returncode, 0); self.assertIn('already running', r.stdout); self.assertEqual(len(left('.html')), 1)
        r = self.run_('clean', '--hours', '0', '--go'); self.assertIn('deleted 1 originals', r.stdout, r.stderr); self.assertEqual((left('.html'), len(left('.txt'))), ([], 1))

    def test_tidy_stops_when_the_store_does_not_answer(self):
        self.run_('save', '--url', self.u + '/a', '--topic', 'lamps', '--people', A); self.run_('verify')
        r = self.run_('tidy', '--hours', '0', '--go', store='down'); self.assertEqual(r.returncode, 1)
        t = os.path.join(self.d, self.pages()[0]['local_file']); self.assertTrue(any(os.path.exists(t[:-4] + e) for e in ('.html', '.htm', '.raw', '.pdf')))

    def test_copy_of_needs_the_words_on_the_page(self):
        self.file('p1.txt', 'the lamp is mine'); self.lists(self.line('https://a.org/1', 'p1.txt')); self.run_('sync', '--lists')
        self.assertEqual(json.loads(self.run_('copy-of', '--url', 'http://www.a.org/1/', '--quote', 'The lamp, is mine').stdout)['sha256'], self.pages()[0]['file_sha256'])
        self.assertEqual(self.run_('copy-of', '--url', 'https://a.org/1', '--quote', 'the lamp is yours').returncode, 1)

    def findings(self, *f):
        d = os.path.join(self.d, 'findings'); os.makedirs(d, exist_ok=True); p = os.path.join(d, A + '.json')
        J = {'politician_id': A, 'findings': [{'id': str(i), 'kind': 'own-words', 'url': u, **({'passage': w} if w else {}), 'topic_keys': ['lamps'], 'provenance': {'fetched_at': 'x'}} for i, (u, w) in enumerate(f)]}
        with open(p, 'w') as h: h.write(json.dumps(J, indent=2, ensure_ascii=False) + '\n')
        return p, lambda: [x['provenance'].get('saved_copy', {}).get('sha256') for x in json.load(open(p))['findings']]

    def test_link_points_only_where_the_words_stand(self):
        self.file('p1.txt', 'She said: \u201cthe lamp is mine and I will carry it,\u201d on the first day of the long session.'); self.lists(self.line('https://a.org/1', 'p1.txt')); self.run_('sync', '--lists')
        sha = self.pages()[0]['file_sha256']
        p, got = self.findings(('http://www.a.org/1/', 'The lamp is mine \u2026 I will carry it'), ('https://a.org/1', 'the lamp is yours and I will not'), ('https://a.org/1', 'I will carry it \u2026 the lamp is mine'), ('https://a.org/1', None), ('https://b.org/1', 'the lamp is mine and I will carry it'))
        before = open(p).read(); go = ('link', '--findings', os.path.dirname(p), '--out', os.path.join(self.d, 'left.tsv'))
        self.assertEqual(self.run_(*go).returncode, 0); self.assertEqual(open(p).read(), before)   # nothing without --write
        r = self.run_(*go, '--write'); self.assertEqual(r.returncode, 0, r.stderr); self.assertEqual(got(), [sha, None, None, None, None])
        self.assertEqual([x['url'] for x in json.load(open(p))['findings']][0], 'http://www.a.org/1/')
        left = open(os.path.join(self.d, 'left.tsv')).read(); self.assertIn('https://b.org/1\tpage not in the store', left); self.assertIn('the words are not on our copy', left)
        after = open(p).read(); self.run_(*go, '--write'); self.assertEqual(open(p).read(), after)

    def test_link_sets_the_method_when_a_person_opened_the_page(self):
        u, w = 'https://ivoterguide.com/candidate/1', 'the lamp should stay lit all night'
        self.run_('save', '--manifest', self.manifest((self.file('s3-prep-lamps/v.txt', w + ' and the door stays open'), u, A, 'lamps', 'opened by a person', '2026-12-27')))
        p, got = self.findings((u, w), (u, 'the lamp should be put out at once'), (u, w), ('https://ivoterguide.com/candidate/2', w)); J = json.load(open(p))
        for x, at in zip(J['findings'], ('2026-12-27T18:00:00Z', '2026-12-27T18:00:00Z', '2026-11-01T00:00:00Z', '2026-12-27T18:00:00Z')): x.update(note='n'); x['provenance'] = {'fetched_at': at, 'method': 'curl', 'saved_copy': {'path': 'x', 'sha256': 'x'}}
        open(p, 'w').write(json.dumps(J, indent=2, ensure_ascii=False) + '\n'); r = self.run_('link', '--findings', os.path.dirname(p), '--write'); self.assertEqual(r.returncode, 0, r.stderr)
        F = json.load(open(p))['findings']; self.assertEqual([x['provenance']['method'] for x in F], ['hand-saved', 'curl', 'curl', 'curl'])   # other words, an old finding, no such page
        self.assertEqual(F[0]['provenance']['saved_copy']['sha256'], self.pages()[0]['file_sha256']); self.assertIn('2026-12-27', F[0]['note'])

    def test_link_reads_past_tags_and_apostrophes_but_not_past_a_changed_word(self):
        import link_copies as lc; t = lc.letters(lc.flat('It\u2019s the <'.replace('<', '') + "\n people\n ' s lamp, not the king ' s"))
        self.assertTrue(lc.stands(lc.pieces("It's the people\u2019s lamp"), t)); self.assertFalse(lc.stands(lc.pieces("It is the people's lamp"), t)); self.assertFalse(lc.stands(lc.pieces('the people'), t))

    def test_link_reads_past_what_the_page_itself_puts_into_the_words(self):
        import link_copies as lc
        def ok(passage, page): return lc.on_page(passage, page)
        W = 'The lamp must stay lit. We will carry it home'
        for page in ('\u201cThe lamp must stay lit,\u201d said Rep. Ann Lee (D-Texas). \u201cWe will carry it home.\u201d', '"The lamp must stay lit," Lee, a member of the house, said in an interview. "We will carry it home."',
                     'The lamp must stay lit.2 We will carry it home', 'The lamp must stay\n\n[[Page H4274]]\n\nlit. We will carry it home'): self.assertTrue(ok(W, page), page)
        for page in ('\u201cThe lamp must stay lit,\u201d said Lee. Smith said, \u201cWe will carry it home.\u201d',                      # two speakers
                     '\u201cThe lamp must stay lit,\u201d said Lee. \u201cOnly on Mondays. We will carry it home.\u201d',                   # the speaker's own words left out
                     'The lamp must stay lit, said Lee. We will carry it home', '\u201cThe lamp must stay lit.\u201d \u201cWe will not carry it home.\u201d'): self.assertFalse(ok(W, page), page)
        rows = ['the lamp of the', 'village must stay lit', 'through the night and', 'all of us will carry', 'it home at dawn']
        self.assertTrue(ok('must stay lit through the night and all of us', ''.join(f'{n}    {r}\n\n' for n, r in enumerate(rows, 1))))
        self.assertFalse(ok('must stay lit through the night and all of us', 'village must stay lit\n40    through the night and\n75    all of us will carry'))   # figures, not line numbers

    def test_link_takes_a_short_heading_only_as_a_whole_line(self):
        import link_copies as lc
        self.assertTrue(lc.on_page('Keep it lit', 'Issues\n \u2022 Keep it lit!\nHome')); self.assertFalse(lc.on_page('Keep it lit', 'They say keep it lit no more')); self.assertFalse(lc.on_page('Lit', 'Lit\n'))

    def test_link_reads_a_pdf_of_two_columns(self):
        if not shutil.which('pdftotext'):   # the CI machine has none: a stand-in that prints this page as the real program does
            f = self.file('bin/pdftotext', "#!/bin/sh\ncat >/dev/null\n[ \"$1\" = -layout ] && printf 'the lamp of the village    another speaker wants\\nmust stay lit all night    to sell it at the fair\\n' || printf 'the lamp of the village\\nmust stay lit all night\\n\\nanother speaker wants\\nto sell it at the fair\\n'\n")
            os.chmod(f, 0o755); old = os.environ['PATH']; os.environ['PATH'] = os.path.dirname(f) + os.pathsep + old; self.addCleanup(os.environ.__setitem__, 'PATH', old)
        pdf = columns_pdf(['the lamp of the village', 'must stay lit all night'], ['another speaker wants', 'to sell it at the fair'])
        self.assertNotIn('village must stay', ' '.join(ps.page_text(pdf).split())); f = self.file('p1.txt', ps.page_text(pdf))
        with open(f[:-4] + '.pdf', 'wb') as h: h.write(pdf)
        self.run_('save', '--manifest', self.manifest((f, 'https://a.org/1', A, 'lamps', 'opened by a person', '2026-12-27')))
        p, got = self.findings(('https://a.org/1', 'the lamp of the village must stay lit all night'), ('https://a.org/1', 'the lamp of the village another speaker wants to sell it at the fair'))
        for f in ('p1.txt', 'p1.pdf'): os.remove(os.path.join(self.d, f))   # another computer: the store has them
        r = self.run_('link', '--findings', os.path.dirname(p), '--write'); self.assertEqual(r.returncode, 0, r.stderr); self.assertEqual(got(), [self.pages()[0]['file_sha256'], None])

    def test_an_article_kept_in_a_script_is_read(self):
        art = '<p>The lamp must stay lit, she said &ldquo;all night&rdquo;.</p>' + '<p>And so it was in the village.</p>' * 20; data = 'window.M = ' + json.dumps({'css': 'p { x }', 'story': art})
        t = ps.page_text(f'<html><body><p>Menu</p><script>{data}</script></body></html>'.encode()); self.assertIn('The lamp must stay lit, she said \u201call night\u201d.', t); self.assertNotIn('{ x }', t)
        t = ps.page_text(f'<html><body>{art}<script>{data}</script></body></html>'.encode()); self.assertEqual(t.count('must stay lit'), 1)   # shown already: not twice
    def test_link_reads_web_codes_left_in_an_older_text(self):
        """Older scans kept a page's text with its codes in it: "I&#8217;m&nbsp;also". The words are there (abortion step 48, 2026-12-27: 20 quotes)."""
        self.file('p1.txt', 'He said: &ldquo;I&#8217;m also&nbsp;a farmer and I&rsquo;ll carry the lamp,&rdquo; and left. The baker didn&amp;rsquo;t.'); self.lists(self.line('https://a.org/1', 'p1.txt')); self.run_('sync', '--lists')
        p, got = self.findings(('https://a.org/1', 'I\u2019m also a farmer and I\u2019ll carry the lamp'), ('https://a.org/1', 'I\u2019m also a farmer and I\u2019ll drop the lamp'))
        r = self.run_('link', '--findings', os.path.dirname(p), '--write'); self.assertEqual(r.returncode, 0, r.stderr); self.assertEqual(got(), [self.pages()[0]['file_sha256'], None])

    def test_link_says_when_a_quote_is_too_short_to_prove(self):
        self.file('p1.txt', 'the lamp is mine'); self.lists(self.line('https://a.org/1', 'p1.txt')); self.run_('sync', '--lists')
        p, got = self.findings(('https://a.org/1', 'the lamp'), ('https://a.org/1', 'the lamp is yours')); out = os.path.join(self.d, 'left.tsv')
        r = self.run_('link', '--findings', os.path.dirname(p), '--out', out, '--write'); self.assertEqual(r.returncode, 0, r.stderr); self.assertEqual(got(), [None, None])
        left = open(out).read(); self.assertEqual(left.count('under four words'), 1); self.assertEqual(left.count('the words are not on our copy'), 1)
        self.assertRegex(r.stdout, r'1 under four words'); self.assertRegex(r.stdout, r'1 words not on our copy')

    def test_link_never_reformats_a_file(self):
        self.file('p1.txt', 'the lamp is mine and I will carry it'); self.lists(self.line('https://a.org/1', 'p1.txt')); self.run_('sync', '--lists')
        p, got = self.findings(('https://a.org/1', 'the lamp is mine and')); J = json.load(open(p)); open(p, 'w').write(json.dumps(J)); raw = open(p).read()
        self.assertEqual(self.run_('link', '--findings', os.path.dirname(p), '--write').returncode, 1); self.assertEqual(open(p).read(), raw)

    def test_a_script_hands_its_pages_over(self):
        f, g = self.file('s3-prep-lamps/b/pages/1.txt', 'the lamp ' * 60), self.file('s3-prep-lamps/b/pages/2.txt', 'a shut lamp ' * 60)
        code = f"import sys; sys.path.insert(0, {HERE!r}); import saved_pages as s; print(s.keep([({f!r}, {self.u + '/a'!r}, ['{A}']), ({g!r}, {self.u + '/shut'!r}, ['{A}']), ('/etc/hosts', 'https://x.org', [])], ['lamps'], 'a test'))"
        r = subprocess.run([sys.executable, '-c', code], capture_output=True, text=True, env=dict(os.environ, EV_RESEARCH=self.d)); self.assertEqual(r.stdout.strip(), '2', r.stderr)
        self.assertEqual(self.run_('check', '--topic', 'lamps').returncode, 1); self.assertEqual(self.run_('sync').returncode, 0)
        self.assertEqual({p['address'][len(self.u):]: p['usable'] for p in self.pages()}, {'/a': True, '/shut': False}); self.assertEqual(self.run_('check', '--topic', 'lamps').returncode, 0)

    def test_a_working_copy_is_known_by_the_page_map_of_its_script(self):
        """A search script writes pages/<hash of the address>.txt from pages the store already has (5,206 files, 2026-12-28)."""
        import hashlib, page_scan, saved_pages
        self.run_('save', '--url', self.u + '/a', '--topic', 'lamps', '--people', A); name = lambda u: hashlib.sha256(u.encode()).hexdigest()[:24]
        go = lambda: page_scan.check(os.path.join(self.d, 'person-pages'), self.d, 'lamps', [], saved_pages.missing_lines, ps.FolderStore(self.store), '2026-01-01')
        w = 's3-prep-lamps/stage5/w/'; self.file(w + f"pages/{name(self.u + '/a')}.txt", '200\nI will carry the lamp.'); self.assertEqual(go(), 1, 'no map: nobody knows the address')
        self.file(w + 'pagemap.json', json.dumps({self.u + '/a': ['text', 'on file', 'x'], self.u + '/lost': ['text', 'allowed', 'y']})); self.assertEqual(go(), 0)
        lost = self.file(w + f"pages/{name(self.u + '/lost')}.txt", '200\nA page the store never got.'); self.assertEqual(go(), 1, 'in the map, not in the store'); os.remove(lost)
        self.file(w + 'pages/' + 'ab' * 12 + '.txt', '200\nNot in the map.'); self.assertEqual(go(), 1)

    def test_a_batchs_working_copy_is_known_by_the_page_map_beside_it(self):
        """The write tools name a batch's pages sha1(address).txt: 2,721 such copies of stored pages kept a topic's check red (2027-01-01)."""
        import hashlib, page_scan
        u, lost = 'https://b.org/2', 'https://b.org/lost'; n = lambda x: 's3-prep-lamps/stage5/write/w/pages/' + hashlib.sha1(x.encode()).hexdigest() + '.txt'
        rels = [n(u), n(lost), n('https://b.org/not-in-the-map')]
        self.assertEqual(page_scan.mapped_copies(self.d, rels, {'b.org/2'}), set(), 'no map: nobody knows the address')
        self.file('s3-prep-lamps/stage5/write/w/pagemap.json', json.dumps({u: 1, lost: 1}))
        self.assertEqual(page_scan.mapped_copies(self.d, rels, {'b.org/2'}), {n(u)}, 'only the address that the store has')

    def test_a_bill_text_in_the_bill_store_needs_no_saved_page(self):
        """A bill text kept byte for byte in the bill store has its address there (168 files, 2027-01-01). Any other file still needs one."""
        import page_scan, saved_pages
        go = lambda: page_scan.check(os.path.join(self.d, 'person-pages'), self.d, 'lamps', [], saved_pages.missing_lines, ps.FolderStore(self.store), '2026-01-01')
        b = b'A BILL to light every lamp.'; self.file('s3-prep-lamps/stage5/texts/law/x.html', b.decode()); self.assertEqual(go(), 1, 'not in the bill store')
        json.dump({ps.sha(b): {}}, open(os.path.join(self.store, 'bills.json'), 'w')); self.assertEqual(go(), 0)
        self.file('s3-prep-lamps/stage5/texts/law/y.html', 'Another text.'); self.assertEqual(go(), 1)

    def test_a_congressional_record_page_is_known_by_its_name(self):
        """The same Record page fetched twice differs by a few bytes; 17 such files kept a topic's check red (2026-12-28)."""
        import page_scan
        u, d = 'govinfo.gov/content/pkg/CREC-2014-09-09/html/', 's3-prep-lamps/stage5/pages/'
        known, other, plain = d + 'CREC-2014-09-09-pt1-PgS5409.htm', d + 'CREC-2014-09-09-pt1-PgS5410.htm', d + 'index.htm'
        self.assertEqual(page_scan.mapped_copies(self.d, [known, other, plain], {u + 'CREC-2014-09-09-pt1-PgS5409.htm', 'a.org/index.htm'}), {known})

    def test_check_asks_for_its_own_topic_first(self):
        import page_scan, saved_pages; asked = []
        class S(ps.FolderStore):
            def held(self, topic=None): asked.append(topic); return super().held(topic)
        self.file('p1.txt', 'the lamp'); self.lists(self.line('https://a.org/1', 'p1.txt')); self.run_('sync', '--lists'); go = lambda t: page_scan.check(os.path.join(self.d, 'person-pages'), self.d, t, [], saved_pages.missing_lines, S(self.store), '2026-12-28')
        self.assertEqual(go('lamps'), 0); self.assertEqual(asked, ['lamps'])

    def test_a_working_copy_of_another_topics_page_is_known(self):
        import page_scan
        d = os.path.join(self.d, 's3-prep-lamps/stage5/w'); os.makedirs(d + '/pages'); u = 'https://b.org/2'
        json.dump({u: 1}, open(d + '/pagemap.json', 'w')); rel = 's3-prep-lamps/stage5/w/pages/' + hashlib.sha256(u.encode()).hexdigest()[:24] + '.txt'
        self.assertEqual(page_scan.mapped_keys(self.d, [rel, 's3-prep-lamps/none/pages/x.txt']), {'b.org/2'}); self.assertEqual(page_scan.mapped_copies(self.d, [rel], {'b.org/2'}), {rel})

    def test_check_never_reads_the_whole_index(self):
        """A page stored under another topic's name is found by its address: the whole index was 160 MB a look (2026-12-30)."""
        import page_scan, saved_pages; asked = []
        class S(ps.FolderStore):
            def held(self, topic=None): asked.append(topic); return super().held(topic)
            def held_at(self, keys): asked.append(sorted(keys)); return [h for h in super().held() if h[0] in keys]
        self.file('p1.txt', 'the lamp'); self.lists(self.line('https://a.org/1', 'p1.txt')); self.run_('sync', '--lists')
        P = json.load(open(os.path.join(self.store, 'pages.json')))
        for r in P.values(): r['topics'] = ['chairs']
        json.dump(P, open(os.path.join(self.store, 'pages.json'), 'w'))
        page_scan.check(os.path.join(self.d, 'person-pages'), self.d, 'lamps', [], saved_pages.missing_lines, S(self.store), '2026-12-28')
        self.assertEqual(asked[:2], ['lamps', ['a.org/1']]); self.assertEqual(asked.count(None), 0)

    def test_a_lost_connection_is_asked_again_once_and_a_refusal_is_not(self):
        import unittest.mock as m; s = ps.LiveStore()
        for said, n in (('SSL connection has been closed unexpectedly', 2), ('violates check constraint', 1)):
            with m.patch.object(ps.time, 'sleep'), m.patch.object(s, '_sql', side_effect=(ps.StoreDown if n == 2 else ps.Refused)(said)) as q:
                with self.assertRaises((ps.StoreDown, ps.Refused)): s.sql('x')
                self.assertEqual(q.call_count, n)

    def test_a_text_with_odd_line_breaks_comes_back_whole(self):
        import unittest.mock as m; t = 'one\u2028two\x85three\x0cfour'   # str.splitlines() breaks a line at each of these; the database does not
        with m.patch.object(ps.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0, json.dumps({'s': 'k', 't': t}, ensure_ascii=False) + '\n', '')), m.patch.object(ps.lc, '_pg_env', return_value={}):
            self.assertEqual(ps.LiveStore().texts(['k']), {'k': t})

    def test_a_file_over_the_limit_is_kept_as_text_and_does_not_hold_the_topic(self):
        import unittest.mock as m, saved_pages as sp
        f = self.file('s3-prep-lamps/pages/big.html', '<p>the lamp is big</p>' * 20); self.run_('add', '--manifest', self.manifest((f, 'https://x.org/big', A, 'lamps', 'by hand', '2026-12-27')), store='down')
        root = os.path.join(self.d, 'person-pages')
        with m.patch.object(ps, 'MAX_FILE', 100): r, files, blobs = sp.hand_row(root, self.d, sp.rows(root + '/hand-pages.tsv')[0])
        self.assertTrue(files[0]['body_text'].startswith('Text only: the file itself')); self.assertIn('the lamp is big', files[0]['body_text']); S = ps.FolderStore(self.store); ps.send(S, [(r, files, blobs)])
        self.assertEqual(sp.missing_lines(root, S.held()), [])

    def test_a_long_error_page_is_never_read_as_the_page(self):
        """budzinski.house.gov answers 404 with its whole menu: 7,579 characters, 1,762 without the blank space. It was stored as a page we had read."""
        menu = 'Page Not Found | A Member' + ''.join(f'\n{" " * 60}\nMenu item {i}' for i in range(130))
        self.assertGreater(len(menu), 6000); self.assertEqual(ps.state_of('404', menu), 'gone')
        self.assertEqual(ps.state_of('404', 'word ' * 3000), 'gone')                     # a 404 is gone at any length
        shut = 'Sorry, this page is closed to you.' + ('\n' + ' ' * 60 + '\nMenu item') * 80
        self.assertGreater(len(shut), 3000); self.assertEqual(ps.state_of('403', shut), 'refused')
        self.assertEqual(ps.state_of('200', 'I will carry the lamp. ' * 300), 'text')    # a real page stays a page
        form = 'Supervisor Lamp, District 9. ' * 40 + ('\n' + ' ' * 60) * 40 + 'captcha'
        self.assertGreater(len(form), 3000); self.assertEqual(ps.state_of('200', form), 'text')   # so does a short one with a captcha in its form

    def test_a_menu_entry_or_a_sentence_is_not_an_error_page(self):
        """chrisforhamiltoncounty.com, 2027-01-02: a Webflow template lists its own "404 Not Found" page in the menu of every page, and three
        posts were marked gone. nrcc.org tells in a sentence that a page "leads to a Page not found error". Of 157 saved pages with the words, these 4 were real."""
        post = '\nThe lamps on Main Street should be lit. ' * 60
        menu = 'Stable Lamps - A Member\nHome\nUtility pages\nStyleguide\nPassword Protected\n404 Not Found\nLicenses\nChangelog' + post
        self.assertLess(len(menu), 6000); self.assertEqual(ps.state_of('200', menu), 'text')
        said = 'News\nThe lamp page of the member has been taken down, which now leads to a "Page not found" error for anyone who tries to open it, the lamp club said on Monday in a letter to its friends.' + post
        self.assertEqual(ps.state_of('200', said), 'text')
        for top in ('404 Not Found | Lamp Club', 'Lamp Club - Page Not Found', 'Home\nContact\nPage Not Found\nThere is nothing to see here', 'Home\n404 Not Found\nSorry'):
            self.assertEqual(ps.state_of('200', top + post), 'gone', top)               # a real error page that answers 200 stays gone

    def test_a_backslash_in_an_address_does_not_grow(self):
        """2026-12-28: the writer escaped what the reader does not unescape, so each save doubled the backslashes of one address: 10 of them became 5.4 GB."""
        f, L = self.file('s3-prep-lamps/pages/g.txt', 'good words ' * 60), os.path.join(self.d, 'person-pages/hand-pages.tsv')
        u = 'https://x.org/\\\\a\\"b"'; self.run_('add', '--manifest', self.manifest((f, u, A, 'lamps', 'by\\hand', '2026-12-28'))); one = open(L).read()
        self.assertIn(u + '\t', one); self.assertIn('\tby\\hand\t', one)
        for i in range(2): self.run_('add', '--manifest', self.manifest((self.file(f's3-prep-lamps/pages/{i}.txt', f'words {i} ' * 60), f'https://x.org/{i}', A, 'lamps', 'by hand', '2026-12-28')))
        self.assertEqual(open(L).read()[:len(one)], one)

    def test_a_slider_page_is_not_the_page(self):
        """law.alaska.gov, 2026-12-28: 711 characters of "Slide right to secure your access" counted as a page we had read."""
        self.assertEqual(ps.state_of('', 'Verification Required\nThis visual verification may not be accessible to you.\nSlide right to secure your access\n' + 'Need help? Submit feedback. ' * 20), 'refused')
        self.assertEqual(ps.state_of('', 'We detected unusual activity from your device or network. ' + 'Reasons may include taps. ' * 20), 'refused')
        self.assertEqual(ps.state_of('', 'She asked for verification of the unusual activity in the lamp fund. ' * 10), 'text')

    def test_a_manifest_says_whom_each_file_is_for(self):
        """2026-12-28: a row for Amy Tatom held the id of another candidate of the same pamphlet. Both names stand in the file, so only the name beside the id shows it."""
        self.file('s3-prep-lamps/stage5/roster.tsv', f'politician_id\tfull_name\n{A}\tKina Lamp\n')
        f = self.file('s3-prep-lamps/stage5/pages/g.txt', 'good words ' * 60); B = '0' * 8 + '-0000-4000-8000-' + '0' * 12
        r = self.run_('save', '--manifest', self.manifest((f, 'https://x.org/g', f'{A} {B}', 'lamps', 'by hand', '2026-12-28')))
        self.assertEqual(r.returncode, 0, r.stderr); self.assertIn(f'FOR\tg.txt\tKina Lamp; {B} (not on the roster)', r.stdout)
        g = self.file('s3-prep-lamps/pages/h.txt', 'other words ' * 60)   # no roster above it: nothing to say, and no error
        r = self.run_('save', '--manifest', self.manifest((g, 'https://x.org/h', A, 'lamps', 'by hand', '2026-12-28')))
        self.assertEqual(r.returncode, 0, r.stderr); self.assertNotIn('FOR\t', r.stdout)

    def test_a_loose_end_tag_does_not_swallow_the_page(self):
        """capito.senate.gov closes a script with </script >: everything up to the next script was dropped, the statement with it."""
        t = ps.page_text(b'<html><body><p>Menu</p><script>var a = 1;</script >\n<p>The lamp is mine.</p><script>var b = 2;</script></body></html>')
        self.assertIn('The lamp is mine.', t); self.assertNotIn('var', t)

    def test_a_dead_network_is_not_a_result(self):
        """28 December 2026: the network dropped, 1,773 pages came back "not readable", the save ended with exit 0 and 500 people looked as if nothing had been found."""
        import unittest.mock as m
        dead = self.file('dead.tsv', ''.join(f'http://127.0.0.1:1/p{i}\t{A}\n' for i in range(20)))
        with m.patch.dict(os.environ, SAVED_PAGES_CONTROL='http://127.0.0.1:1/'): r = self.run_('save', '--urls', dead, '--topic', 'lamps')
        self.assertEqual(r.stdout.count('NOT OPENED'), 20, r.stdout + r.stderr); self.assertEqual(r.returncode, 3, r.stderr); self.assertIn('NOT A RESULT', r.stderr)
        with m.patch.dict(os.environ, SAVED_PAGES_CONTROL=self.u + '/a'): r = self.run_('save', '--urls', dead, '--topic', 'lamps')   # the sites are silent, the network is fine
        self.assertEqual(r.returncode, 0, r.stderr); self.assertNotIn('NOT A RESULT', r.stderr)

    def test_a_short_drop_is_seen_after_the_network_is_back(self):
        """The control answers again by the time it is asked; a site that was silent and answers now gives the drop away."""
        import saved_pages as sp
        class Net:
            def __init__(self, up): self.up = up
            def get(self, u): return ('200', b'', u) if any(x in u for x in self.up) else ('000', b'', u)
        silent = [f'https://s{i}.org/p' for i in range(30)]
        self.assertTrue(sp.network_was_down(Net(['s1', 'example.com']), silent)); self.assertFalse(sp.network_was_down(Net(['s7.org', 'example.com']), silent)); self.assertTrue(sp.network_was_down(Net([]), silent))

    def test_robots_longest_rule_and_both_groups(self):
        g = lambda t: ps.robots_groups('200', t); a = ps.robots_answer
        self.assertEqual(a(g('User-agent: *\nDisallow: /a\nAllow: /a/b'), 'https://x.org/a/b/c'), 'allowed'); self.assertEqual(a(g('User-agent: *\nDisallow: /a\nAllow: /a/b'), 'https://x.org/a/c'), 'bars every robot')
        self.assertEqual(a(g('User-agent: ClaudeBot\nDisallow: /\n\nUser-agent: *\nAllow: /'), 'https://x.org/'), 'bars Claude by name')
        self.assertEqual(a(ps.robots_groups('503', ''), 'https://x.org/'), 'not readable'); self.assertEqual(a(ps.robots_groups('404', ''), 'https://x.org/'), 'allowed (no robots.txt)')


    def test_the_browser_name_stays_on_council_record_sites(self):
        """Founder's decision of 2026-12-29: <city>.legistar.com only. A redirect to another site is not followed."""
        def curl(sends):
            asked = []
            def run(cmd, **k):
                url, name = cmd[-1], cmd[cmd.index('-A') + 1]; asked.append((url, name, '-L' in cmd)); to = sends.get(url, '')
                return subprocess.CompletedProcess(cmd, 0, f"page\n{'302' if to else '200'} {url} {to}".encode(), b'')
            return asked, m.patch.object(ps.subprocess, 'run', run)
        C = 'https://longbeach.legistar.com/View.ashx?ID=1'; D = 'https://longbeach.legistar.com/D.aspx'; O = 'https://longbeach.legistar1.com/a.pdf'
        asked, p = curl({C: D})
        with p: self.assertEqual(ps.Fetcher().get(C), ('200', b'page', D))
        self.assertEqual(asked, [(C, ps.COUNCIL_UA, False), (D, ps.COUNCIL_UA, False)])
        asked, p = curl({C: O})
        with p: self.assertEqual(ps.Fetcher().get(C), ('000', b'', C))
        self.assertEqual([x[0] for x in asked], [C])
        asked, p = curl({})
        with p: ps.Fetcher().get(O)
        self.assertEqual(asked, [(O, ps.UA, True)])


if __name__ == '__main__': unittest.main()
