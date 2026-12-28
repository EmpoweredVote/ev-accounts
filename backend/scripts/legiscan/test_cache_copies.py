"""Tests of cache_copies.py: a folder of its own and a dictionary for the bucket; no network."""
import contextlib, io, os, sys, tempfile, unittest
from pathlib import Path
from unittest import mock
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cache_copies as c


class T(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory(); self.addCleanup(t.cleanup); self.d = Path(t.name); o = self.d / 'cache/openstates'
        (o / 'supplements/KS/a').mkdir(parents=True); (o / 'id_registry.json').write_bytes(os.urandom(3000)); (o / 'name_overrides.json').write_text('{}')
        (o / 'supplements/KS/a/v.json').write_text('{"vote": 1}'); self.bucket = {}
        for x in (mock.patch.object(c, 'INDEX', self.d / 'list.tsv'), mock.patch.object(c, 'PART', 1000), mock.patch.object(c.mc, 'http', self.http)): x.start(); self.addCleanup(x.stop)
    def http(self, method, path, body=None):
        if method == 'POST':
            if path in self.bucket: return 400, b'{"error":"Duplicate"}'
            self.bucket[path] = body; return 200, b''
        return (200, self.bucket[path]) if path in self.bucket else (400, b'not found')
    def run_(self, *a):
        with mock.patch.object(sys, 'argv', ['x', *a, '--jobs', '1']), contextlib.redirect_stdout(io.StringIO()) as o: return c.main(), o.getvalue()
    def save(self): return self.run_('save', '--cache', str(self.d / 'cache'))

    def test_saves_in_parts_reads_back_and_leaves_what_is_there(self):
        self.assertEqual(self.save()[0], 0); self.assertGreater(len([p for p in self.bucket if 'id_registry' in p]), 1); self.assertEqual(self.run_('check')[0], 0)
        n = len(self.bucket); code, said = self.save(); self.assertEqual((code, said.count('already there'), len(self.bucket)), (0, 3, n))
        self.run_('get', 'supplements-KS', '--out', str(self.d / 'out')); self.assertEqual((self.d / 'out/supplements/KS/a/v.json').read_text(), '{"vote": 1}')

    def test_restore_puts_an_extract_back_and_never_writes_over_a_file(self):
        f = self.d / 'cache/openstates/extracts/2026-11/ks/personvote.tsv'; f.parent.mkdir(parents=True); f.write_text('a\tb\n'); self.save(); go = ('restore', 'extracts-2026-11-ks', '--cache', str(self.d / 'cache'))
        with self.assertRaises(SystemExit) as e: self.run_(*go)
        self.assertIn('already on this computer', str(e.exception)); f.unlink(); f.parent.rmdir()
        self.assertEqual(self.save()[0], 0); self.assertIn('extracts-2026-11-ks', c.index())   # deleted here: its line stays in the list
        self.assertEqual(self.run_(*go)[0], 0); self.assertEqual(f.read_text(), 'a\tb\n')

    def test_check_fails_for_a_changed_part(self):
        self.save(); p = next(p for p in self.bucket if 'name_overrides' in p); q = next(p for p in self.bucket if 'supplements-KS' in p); self.bucket[p] = self.bucket[q]
        code, said = self.run_('check'); self.assertEqual(code, 1); self.assertIn('FAILED name_overrides.json', said)

    def test_a_changed_file_is_stored_again_beside_the_old_one(self):
        self.save(); n = len(self.bucket); (self.d / 'cache/openstates/name_overrides.json').write_text('{"a": 1}'); self.save(); self.assertEqual(len(self.bucket), n + 1)

    def session(self):
        s = self.d / 'cache/datasets-openstates/KS-900001'; (s / 'KS/2025/bill').mkdir(parents=True); (s / 'KS/2025/vote').mkdir()
        (s / '.openstates.json').write_text('{}'); (s / 'KS/2025/bill/1.json').write_text('{"bill": 1}'); return s

    def test_a_converted_session_comes_back_to_its_own_path_with_its_empty_folders(self):
        s = self.session(); self.assertEqual(self.save()[0], 0); r = c.index()['session-KS-900001']; self.assertEqual(r['files'], '3')   # two files, one empty folder
        go = ('restore', 'session-KS-900001', '--cache', str(self.d / 'cache'))
        with self.assertRaises(SystemExit) as e: self.run_(*go)
        self.assertIn('already on this computer', str(e.exception)); s.rename(self.d / 'aside'); self.run_(*go)
        self.assertEqual((s / 'KS/2025/bill/1.json').read_text(), '{"bill": 1}'); self.assertTrue((s / 'KS/2025/vote').is_dir()); self.assertTrue((s / '.openstates.json').exists())
        self.assertEqual([x.name for x in s.parent.iterdir()], ['KS-900001']); self.assertIn('already there session-KS-900001', self.save()[1])

    def test_a_session_whose_unpacking_stops_halfway_never_looks_whole(self):
        s = self.session(); self.save(); s.rename(self.d / 'aside')
        with mock.patch.object(c.tarfile.TarFile, 'extractall', side_effect=OSError('No space left on device')), self.assertRaises(OSError): self.run_('restore', 'session-KS-900001', '--cache', str(self.d / 'cache'))
        self.assertFalse(s.exists())
        def half(t, base, **k): (Path(base) / 'KS-900001').mkdir()
        with mock.patch.object(c.tarfile.TarFile, 'extractall', half), self.assertRaises(SystemExit): self.run_('restore', 'session-KS-900001', '--cache', str(self.d / 'cache'))
        self.assertFalse(s.exists()); self.run_('restore', 'session-KS-900001', '--cache', str(self.d / 'cache')); self.assertTrue(s.exists())

    def test_a_link_inside_a_session_stops_the_save(self):
        s = self.session(); (s / 'KS/2025/people').symlink_to(self.d)
        with self.assertRaises(SystemExit) as e: self.save()
        self.assertIn('not a plain file', str(e.exception)); self.assertFalse([p for p in self.bucket if 'session-' in p])

    def test_a_refused_upload_fails_that_piece_only(self):
        self.session(); real = self.http
        with mock.patch.object(c.mc, 'http', lambda m, p, b=None: (500, b'down') if 'session-' in p else real(m, p, b)): code, said = self.save()
        self.assertEqual(code, 1); self.assertIn('FAILED session-KS-900001', said); self.assertIn('id_registry.json', c.index()); self.assertNotIn('session-KS-900001', c.index())


if __name__ == '__main__': unittest.main()
