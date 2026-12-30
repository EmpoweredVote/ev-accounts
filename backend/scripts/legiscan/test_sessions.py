"""Tests of sessions.py: a workspace of its own and a dictionary for the bucket; no network."""
import contextlib, glob, gzip, io, json, os, shutil, sys, tempfile, unittest, zipfile
from pathlib import Path
from unittest import mock
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ['BILL_SESSIONS_PACKED'] = '0'   # these tests are about folders; packed.py has its own
import cache_copies as cc, fetch, mac_copies as mc, sessions as s

DS, OS_ = 'research/s3-prep-gun-policy/stage5/legiscan/ds', 'research/legiscan-cache/datasets-openstates'


def tree(d): return {str(x.relative_to(d)): x.read_bytes() if x.is_file() else None for x in sorted(Path(d).rglob('*'))}


class T(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory(); self.addCleanup(t.cleanup); self.d = Path(t.name).resolve() / '.planning'; self.bucket = {}; self.calls = []
        for x in (mock.patch.dict(os.environ, BILL_SESSIONS_ROOT=str(self.d)), mock.patch.object(s, 'LIST', self.d / 'sessions.tsv'), mock.patch.object(s, 'CALLS', self.d / 'rollcalls.gz'), mock.patch.object(mc, 'INDEX', self.d / 'mac.tsv'),
                  mock.patch.object(cc, 'INDEX', self.d / 'cache.tsv'), mock.patch.object(mc, 'http', self.http), mock.patch.object(s, 'ROOM', 0),
                  mock.patch.object(fetch, 'api', side_effect=AssertionError('LegiScan was called')), mock.patch.object(fetch, 'download', side_effect=AssertionError('LegiScan was called'))): x.start(); self.addCleanup(x.stop)
        self.mac = self.make('research/ky/legiscan/1027', 'KY', 1027, 2014, '1' * 32, vote=False)
        self.orig = self.make(f'{DS}/UT-2214', 'UT', 2214, 2026, '2' * 32)
        self.os = self.make(f'{OS_}/KY-900294', 'KY', 900294, 2011, None)
        (self.d / DS / 'KY-1027').symlink_to(self.mac); (self.d / DS / 'KY-900294').symlink_to(self.os)
        (self.d / 'research/legiscan-cache/datasets').symlink_to(self.d / DS)
        (self.d / 'research/legiscan-cache/openstates/supplements').mkdir(parents=True)
        for f in ('id_registry.json', 'name_overrides.json'): (self.d / 'research/legiscan-cache/openstates' / f).write_text('{}')
        b = io.BytesIO()
        with zipfile.ZipFile(b, 'w') as z:
            for x in sorted(self.orig.rglob('*')):
                if x.is_file() and x.name != '.legiscan.json': z.write(x, x.relative_to(self.orig))
        self.bucket[f"UT/2214/{'2' * 32}.zip"] = b.getvalue()
        said, _, row = mc.save_one(str(self.mac), False); self.assertEqual(said, 'saved'); mc.write_index([row])
        with mock.patch.object(sys, 'argv', ['x', 'save', '--only', 'session-', '--jobs', '1', '--cache', str(self.d / 'research/legiscan-cache')]), contextlib.redirect_stdout(io.StringIO()): self.assertEqual(cc.main(), 0)
        s.calls.cache_clear(); self.addCleanup(s.calls.cache_clear); self.assertEqual(self.run_('relist')[0], 0)

    def make(self, at, st, sid, year, version, vote=True):
        d = self.d / at; x = d / st / f'{year}-{year}_Regular'; (x / 'bill').mkdir(parents=True); (x / 'vote').mkdir()
        (x / 'bill/HB1.json').write_text(json.dumps({'bill': {'session': {'session_id': sid, 'year_start': year, 'year_end': year}}}))
        if vote: (x / 'vote/7.json').write_text('{"roll_call": {}}')
        if version: (x / 'hash.md5').write_text(version); (d / '.legiscan.json').write_text('{\n "session_id": %d\n}' % sid)
        return d
    def http(self, method, path, body=None):
        self.calls.append((method, path))
        if method == 'POST': self.bucket[path] = body; return 200, b''
        return (200, self.bucket[path]) if path in self.bucket else (400, b'not found')
    def run_(self, *a):
        o, e = io.StringIO(), io.StringIO()
        with mock.patch.object(sys, 'argv', ['x', *a]), contextlib.redirect_stdout(o), contextlib.redirect_stderr(e): return s.main(), o.getvalue(), e.getvalue()
    def quiet(self, f, *a):
        with contextlib.redirect_stderr(io.StringIO()): return f(*a)

    def test_a_session_that_is_here_is_its_path_without_storage(self):
        self.calls.clear(); self.assertEqual(s.session('UT-2214'), self.orig); self.assertEqual(s.session('KY-1027'), self.mac); self.assertEqual(self.calls, [])
        self.assertTrue((self.d / 'research/legiscan-cache/last-used/UT-2214').exists())

    def test_each_kind_comes_back_identical_at_its_old_path_and_links_work_again(self):
        for name, d in (('KY-1027', self.mac), ('UT-2214', self.orig), ('KY-900294', self.os)):
            before = tree(d); shutil.rmtree(d); self.assertEqual(self.quiet(s.session, name), d); self.assertEqual(tree(d), before)
        self.assertIn('KY/2014-2014_Regular/vote', tree(self.mac))                     # an empty vote folder is a true "no votes"
        self.assertTrue((self.d / DS / 'KY-1027/KY').is_dir()); self.assertTrue((self.d / DS / 'KY-900294/KY').is_dir())
        self.assertEqual([x.name for p in (self.mac, self.orig, self.os) for x in p.parent.iterdir() if x.name.startswith('.unpacking')], [])

    def test_a_topic_folder_gets_its_links_back(self):
        t = self.d / 'research/s3-prep-x/ds'; t.mkdir(parents=True); (t / 'KY-900294').symlink_to(self.os); shutil.rmtree(self.os)
        self.assertEqual([r['name'] for r in s.held('KY', t)], ['KY-900294']); self.assertEqual(self.quiet(s.on_hand, 'ky', t), [t / 'KY-900294']); self.assertTrue((t / 'KY-900294/KY').is_dir())

    def test_the_list_names_sessions_that_are_not_on_the_disk(self):
        shutil.rmtree(self.mac); shutil.rmtree(self.orig); code, out, _ = self.run_('sessions', 'KY')
        self.assertEqual((code, out), (0, 'KY-900294\topenstates\t2011-2011\there\nKY-1027\tmac\t2014-2014\tstored\n'))
        self.assertEqual([r['name'] for r in s.held('UT', self.d / DS)], ['UT-2214'])   # its own folder leaves nothing behind

    def test_no_copy_no_network_or_a_wrong_copy_stops(self):
        with self.assertRaisesRegex(s.Missing, 'no stored copy'): s.session('KY-5')
        with self.assertRaisesRegex(s.Missing, 'no session of this state'): s.held('WY')
        with self.assertRaisesRegex(s.Missing, 'no such folder'): s.held('KY', self.d / 'nowhere')
        for d in (self.mac, self.orig, self.os): shutil.rmtree(d)
        with mock.patch.object(mc, 'http', lambda *a: (0, b'offline')):
            for n in ('KY-1027', 'UT-2214', 'KY-900294'):
                code, out, err = self.run_('session', n); self.assertEqual((code, out), (3, '')); self.assertIn('STOP', err)
            self.assertEqual(self.run_('all', 'KY')[:2], (3, ''))
        L = s.listed(); L['UT-2214']['files_sha256'] = '0' * 64
        with mock.patch.object(s, 'listed', lambda: L), self.assertRaisesRegex(s.Missing, 'does not match'): self.quiet(s.session, 'UT-2214')
        for d in (self.mac, self.orig, self.os): self.assertFalse(d.exists())
        with mock.patch.object(s, 'ROOM', 2**60), self.assertRaisesRegex(s.Missing, 'too full'): s.session('UT-2214')

    def test_a_hollow_folder_or_a_strange_link_stops_and_is_left_alone(self):
        shutil.rmtree(self.orig); (self.orig / 'UT').mkdir(parents=True)
        with self.assertRaisesRegex(s.Missing, 'not a session'): s.session('UT-2214')
        self.assertTrue((self.orig / 'UT').is_dir())
        t = self.d / 'research/t'; t.mkdir(); (t / 'KY-1027').symlink_to(self.d / 'elsewhere')
        with self.assertRaisesRegex(s.Missing, 'a link to a place'): s.on_hand('KY', t)

    def test_another_tool_that_was_first_is_fine(self):
        keep = self.d / 'keep'; shutil.move(self.orig, keep); real = s.unpack
        def slow(r, tmp): real(r, tmp); shutil.copytree(keep, self.orig)
        with mock.patch.object(s, 'unpack', slow): self.assertEqual(self.quiet(s.session, 'UT-2214'), self.orig)

    def test_files_reads_like_glob_and_brings_back_what_a_dangling_link_hides(self):
        g = lambda: sorted(glob.glob(str(self.d / DS / 'KY-*/*/*/bill/*.json'))); before = g(); self.assertEqual(len(before), 2)
        self.assertEqual(sorted(s.files(self.d / DS, 'KY', '*', '*', 'bill', '*.json')), before)
        shutil.rmtree(self.mac); shutil.rmtree(self.os); self.assertEqual(g(), [])      # the fault: the links are there, glob sees no bill
        self.assertEqual(len(glob.glob(str(self.d / DS / 'KY-*'))), 2)
        with mock.patch.object(mc, 'http', lambda *a: (0, b'')), contextlib.redirect_stderr(io.StringIO()):
            try: s.files(self.d / DS, 'KY', '*'); said = 'went on'
            except Exception: said = 'a reader could swallow it'
            except SystemExit as e: said = str(e)
        self.assertIn('not brought back', said)
        self.assertEqual(sorted(self.quiet(s.files, self.d / DS, 'KY', '*', '*', 'bill', '*.json')), before)

    def test_files_says_none_only_for_a_folder_that_names_none(self):
        self.assertEqual(s.files(self.d / DS, 'WY', '*'), []); self.assertEqual(self.run_('all', 'WY', '--in', str(self.d / DS), '--or-none')[:2], (0, ''))
        with self.assertRaisesRegex(s.Missing, 'no such folder'): s.files(self.d / 'nowhere', 'KY', '*')
        shutil.rmtree(self.d / DS); self.assertEqual(len(self.quiet(s.files, self.d / DS, 'UT', '*', '*', 'bill', '*.json')), 1)   # its own folder is gone, not empty

    def test_real_leaves_the_conversions_alone(self):
        shutil.rmtree(self.os); self.assertEqual(s.files(self.d / DS, 'KY', real=True), [str(self.d / DS / 'KY-1027')]); self.assertFalse(self.os.exists())

    def test_a_roll_call_names_its_session_when_the_session_is_gone(self):
        x = self.make(f'{DS}/UT-2300', 'UT', 2300, 2027, '3' * 32); v = next(x.glob('*/*/vote')); (v / '7.json').unlink()
        for n in (12, 13, 900): (v / f'{n}.json').write_text('{}')
        b = io.BytesIO()
        with zipfile.ZipFile(b, 'w') as z:
            for f in x.rglob('*'):
                if f.is_file() and f.name != '.legiscan.json': z.write(f, f.relative_to(x))
        self.bucket[f"UT/2300/{'3' * 32}.zip"] = b.getvalue(); self.assertEqual(self.run_('relist')[0], 0)
        shutil.rmtree(x); self.assertEqual([s.session_of_call(n) for n in (12, '13', 900, 14)], ['UT-2300'] * 3 + [None])
        self.assertEqual(self.run_('rollcall', '900')[:2], (0, 'UT-2300\n')); self.assertEqual(self.run_('rollcall', '14')[0], 3)

    def test_keep_stores_a_new_conversion_with_its_registry_and_lists_it(self):
        n = self.make(f'{OS_}/KY-900300', 'KY', 900300, 2015, None); (self.d / 'research/legiscan-cache/openstates/id_registry.json').write_text('{"new": 1}')
        code, out, _ = self.run_('keep', str(n)); self.assertEqual(code, 0, out)
        self.assertEqual((s.listed()['KY-900300']['kind'], s.listed()['KY-900300']['year_start']), ('openstates', '2015')); self.assertIn('id_registry.json', cc.index())
        before = tree(n); shutil.rmtree(n); self.assertEqual(self.quiet(s.session, 'KY-900300'), n); self.assertEqual(tree(n), before)

    def test_keep_replaces_the_line_of_a_session_that_changed(self):
        for d, name, kind in ((self.os, 'KY-900294', 'openstates'), (self.mac, 'KY-1027', 'mac')):
            (d / 'KY').joinpath('2011-2011_Regular' if kind == 'openstates' else '2014-2014_Regular', 'vote/9.json').write_text('{"roll_call": {}}')
            if kind == 'mac': (self.mac / 'KY/2014-2014_Regular/hash.md5').write_text('4' * 32)
            code, out, _ = self.run_('keep', str(d)); self.assertEqual(code, 0, out); self.assertEqual(s.listed()[name]['kind'], kind)
            before = tree(d); shutil.rmtree(d); self.quiet(s.session, name); self.assertEqual(tree(d), before)   # the new form, not the old
        self.assertEqual(s.session_of_call(9), 'KY-900294' if s.session_of_call(9) == 'KY-900294' else 'KY-1027')

    def test_keep_takes_the_original_when_the_bucket_holds_it(self):
        before = s.listed()['UT-2214']; self.assertEqual(self.run_('keep', str(self.orig))[0], 0); self.assertEqual(s.listed()['UT-2214'], before)

    def test_a_failed_save_says_so_keeps_the_folder_and_changes_no_list(self):
        n = self.make(f'{OS_}/KY-900300', 'KY', 900300, 2015, None); m = self.make(f'{DS}/KY-77', 'KY', 77, 2016, '7' * 32); L, C = s.LIST.read_bytes(), cc.INDEX.read_bytes()
        with mock.patch.object(mc, 'http', lambda *a, **k: (0, b'no network')):
            code, out, _ = self.run_('keep', str(n), str(m))
        self.assertEqual(code, 1); self.assertEqual(out.count('NOT STORED'), 2, out); self.assertTrue(n.is_dir() and m.is_dir()); self.assertEqual((s.LIST.read_bytes(), cc.INDEX.read_bytes()), (L, C))

    def test_keep_leaves_a_folder_outside_the_workspace_alone(self):
        with tempfile.TemporaryDirectory() as t:
            d = Path(t) / 'KY-900301/KY/2015'; (d / 'bill').mkdir(parents=True); n = len(self.bucket)
            code, out, _ = self.run_('keep', str(Path(t) / 'KY-900301')); self.assertEqual((code, len(self.bucket)), (1, n)); self.assertIn('NOT STORED', out)

    def test_the_repo_list_covers_every_stored_copy(self):
        here = Path(s.__file__).parent; names = lambda f, k: {k(l.split('\t')) for l in (here / f).read_text().splitlines()[1:]}
        L = names('sessions.tsv', lambda x: x[0]); stored = names('mac-copies.tsv', lambda x: f'{x[0]}-{x[1]}') | {n[8:] for n in names('cache-copies.tsv', lambda x: x[0]) if n.startswith('session-')}
        self.assertGreater(len(stored), 600); self.assertEqual(stored - L, set(), 'run: sessions.py relist')
        s.calls.cache_clear()
        with mock.patch.object(s, 'CALLS', here / 'rollcalls.gz'):
            with gzip.open(s.CALLS, 'rt') as f: self.assertEqual({x.split('\t')[0] for x in f}, L)
            self.assertGreater(len(s.calls()), 900000)


if __name__ == '__main__': unittest.main()
