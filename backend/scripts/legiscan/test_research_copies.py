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

    def test_a_left_out_folder_or_file_is_never_stored_and_never_deleted(self):
        for n in ('stage5/legiscan-pass2/votes.json', 'stage5/states/ky/a.json', 'stage5/step1/scan.json', 'stage5/states/oh/b.json'):
            (self.f / n).parent.mkdir(parents=True, exist_ok=True); (self.f / n).write_text('data ' + n)
        (self.f / 'stage5/states/ky/empty').mkdir(); os.symlink(self.outside, self.f / 'stage5/states/ky/link.json')
        with mock.patch.dict(c.TOPICS, {'topic': (r'stage5/states/ky/|stage5/step1/scan\.json$', r'(?!)')}):
            self.assertEqual(self.go('save', 'topic')[0], 0); held = self.go('find', 'topic', '.')[1]
            for n in ('legiscan', 'states/ky', 'scan.json'): self.assertNotIn(n, held)
            self.assertIn('stage5/states/oh/b.json', held)                                                # its neighbour is an ordinary file
            said = self.go('free', 'topic', '--go')[1]
        self.assertIn('stage5/legiscan-pass2/', said); self.assertIn('stage5/states/ky/', said); self.assertIn('stage5/step1/scan.json', said)
        for n in ('stage5/legiscan-pass2/votes.json', 'stage5/states/ky/a.json', 'stage5/step1/scan.json', 'stage5/states/ky/empty'): self.assertTrue((self.f / n).exists(), n)
        self.assertTrue((self.f / 'stage5/states/ky/link.json').is_symlink()); self.assertFalse((self.f / 'stage5/states/oh').exists())

    def test_a_left_out_file_stays_even_when_an_older_save_stored_it(self):
        self.go('save', 'topic')
        with mock.patch.dict(c.TOPICS, {'topic': (r'stage5/write/', r'(?!)')}): self.go('free', 'topic', '--go')
        self.assertTrue((self.f / 'stage5/write/undo.sql').exists()); self.assertFalse((self.f / 'stage5/step1/x.json').exists())

    def test_a_topic_can_keep_more_folders_and_they_are_stored_too(self):
        with mock.patch.dict(c.TOPICS, {'topic': (r'(?!)', r'stage5/write/')}):
            self.go('save', 'topic'); self.assertIn('stage5/write/undo.sql', self.go('find', 'topic', '.')[1]); self.go('free', 'topic', '--go')
        self.assertTrue((self.f / 'stage5/write/undo.sql').exists()); self.assertFalse((self.f / 'stage5/step1/y.txt').exists())

    def test_the_rules_of_voting_rights(self):
        out, keep = c.rules('s3-prep-voting-rights')
        for n in ('stage5/legiscan/ds/x.json', 'stage5/remaining-states/ky/raw/a.json', 'stage5/remaining-states/ks/legiscan-masterlist/s.json', 'stage5/remaining-states/oh/bills/ga132/masterlist.json',
                  'stage5/write/az-01/legiscan/pairs.csv', 'stage5-r7/winners21/ds21/NH-2124/NH/x.json', 'stage5-r7/unread27/scan.json', 'stage5-r7/open17/live/profile/Default/Cookies', 'stage5/ut/HANDOVER-A.md'): self.assertTrue(out.search(n), n)
        for n in ('stage5/remaining-states/oh/raw/a.json', 'stage5-r7/winners21/people.json', 'stage5-r7/open17/live/page.mjs', 'stage5-r7/step8/people.json', 'stage5/write/az-01/evidence.csv', 'TRAIL.md'): self.assertFalse(out.search(n), n)
        for n in ('TRAIL.md', 'stage5-r7/roster.tsv', 'stage5-r7/open17/w/a.txt', 'stage5-r7/open28/vr28-01.txt', 'stage5-r7/amd27/write2/backup/x.json', 'stage5-r7/step15/unread-pages.tsv', 'stage5-r7/winners21/people.json', 'stage5/write/mi-01/x.csv',
                  'stage5/write/w3-r24/fed-warner/x', 'stage5-r7/step8/stage5/codes/a.json', 'stage5-r7/pages22/write/codes-now/a.json', 'stage5-r7/sc28/write/work/codes/a.json', 'stage4-f/owed/raw/nc/x.html', 'stage5-r7/bills/texts/x.txt'): self.assertTrue(keep.search(n), n)
        for n in ('stage5/write/az-011/x', 'stage5/write/w3-r24/other/x', 'stage5-r7/blanks/work/a.json', 'stage5-r7/amd27/write/backup/x.json', 'stage5-r7/open170/x'): self.assertFalse(keep.search(n), n)


if __name__ == '__main__': unittest.main()
