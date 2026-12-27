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
        with mock.patch.object(sys, 'argv', ['x', *a]), contextlib.redirect_stdout(io.StringIO()) as o: return c.main(), o.getvalue()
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


if __name__ == '__main__': unittest.main()
