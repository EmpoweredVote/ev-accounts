"""Tests of research_copies.py: a folder of its own and a dictionary for the bucket; no network."""
import contextlib, io, os, sys, tempfile, unittest
from pathlib import Path
from unittest import mock
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import research_copies as c


class T(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory(); self.addCleanup(t.cleanup); self.d = Path(t.name); self.f = self.d / 'topic'; self.bucket = {}
        for n, b in {'TRAIL.md': b'trail', 'stage5/profile.json': b'{}', 'stage5/codes/a.json': b'1', 'stage5/step1/x.json': os.urandom(3000), 'stage5/step1/y.txt': b'y', 'stage5/write/undo.sql': b'u'}.items():
            p = self.f / n; p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(b)
        out = self.d / 'elsewhere'; out.mkdir(); (out / 'session.json').write_text('LegiScan'); os.symlink(out, self.f / 'stage5/ds'); self.outside = out / 'session.json'
        for x in (mock.patch.object(c, 'INDEX', self.d / 'list.tsv'), mock.patch.object(c, 'BATCH', 3000), mock.patch.object(c.cc, 'PART', 1000), mock.patch.object(c.mc, 'http', self.http),
                  mock.patch.object(c, 'secrets', lambda: {'KEY': b'very-secret-value-000'})): x.start(); self.addCleanup(x.stop)
    def http(self, method, path, body=None):
        if method == 'POST':
            if path in self.bucket: return 400, b'{"error":"Duplicate"}'
            self.bucket[path] = body; return 200, b''
        return (200, self.bucket[path]) if path in self.bucket else (400, b'not found')
    def go(self, *a):
        with contextlib.redirect_stdout(io.StringIO()) as o: return c.main([*a, '--root', str(self.d)]), o.getvalue()

    def test_save_free_restore_brings_every_file_back(self):
        before = {str(p.relative_to(self.f)): p.read_bytes() for p in c.files_of(self.f)}
        self.assertEqual(self.go('save', 'topic')[0], 0); self.assertGreater(len(c.index()), 1); self.assertEqual(self.go('check', 'topic')[0], 0)
        self.go('free', 'topic'); self.assertTrue((self.f / 'stage5/step1/x.json').exists())            # a plan deletes nothing
        self.go('free', 'topic', '--go')
        self.assertEqual({str(p.relative_to(self.f)) for p in c.files_of(self.f)}, {'TRAIL.md', 'stage5/profile.json', 'stage5/codes/a.json'})
        self.assertTrue(self.outside.exists() and (self.f / 'stage5/ds').is_symlink())                    # a link and what it points at stay
        for _, n in c.index(): self.go('restore', 'topic', n)
        self.assertEqual({str(p.relative_to(self.f)): p.read_bytes() for p in c.files_of(self.f)}, before)

    def test_a_file_changed_after_the_save_is_not_deleted(self):
        self.go('save', 'topic'); (self.f / 'stage5/step1/y.txt').write_text('newer'); self.go('free', 'topic', '--go')
        self.assertEqual((self.f / 'stage5/step1/y.txt').read_text(), 'newer'); n = len(c.index())
        self.go('save', 'topic'); self.assertEqual(len(c.index()), n + 1); self.go('free', 'topic', '--go'); self.assertFalse((self.f / 'stage5/step1/y.txt').exists())

    def test_free_stops_when_a_stored_part_is_damaged(self):
        self.go('save', 'topic'); p = sorted(self.bucket)[0]; self.bucket[p] = self.bucket[p][:-5] + b'xxxxx'
        with self.assertRaises(Exception): self.go('free', 'topic', '--go')
        self.assertTrue((self.f / 'stage5/write/undo.sql').exists() and (self.f / 'stage5/step1/x.json').exists())

    def test_a_file_with_a_secret_is_not_stored(self):
        (self.f / 'stage5/write/undo.sql').write_text('x very-secret-value-000 x'); code, said = self.go('save', 'topic')
        self.assertEqual(code, 1); self.assertIn('holds the value of KEY', said); self.assertNotIn('very-secret', said)
        self.go('free', 'topic', '--go'); self.assertTrue((self.f / 'stage5/write/undo.sql').exists())

    def test_a_link_is_not_taken_as_the_topic(self):
        os.symlink(self.f, self.d / 'other')
        with self.assertRaises(SystemExit): self.go('save', 'other')


if __name__ == '__main__': unittest.main()
