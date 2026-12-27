"""Tests for mac_copies.py. No network, no key, no LegiScan. Needs Python 3.14+ (it packs with zstd).

Run from anywhere:  python3 backend/scripts/legiscan/test_mac_copies.py
"""
import os, sys, tempfile, unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mac_copies as mc  # noqa: E402

H = 'a' * 32


class MacCopies(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.addCleanup(self.t.cleanup)
        self.root = Path(self.t.name)
        self.ds = self.root / 'r' / 'AZ-1042'
        for n, body in {'vote/1.json': '{"v":1}', 'bill/HB1.json': '{"b":"Jos\u00e9"}', 'hash.md5': H}.items():
            p = self.ds / 'AZ' / '2013' / n
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(body, encoding='utf-8')
        self.store = {}
        for target in (mock.patch.object(mc, 'http', self.http), mock.patch.object(mc, 'INDEX', self.root / 'i.tsv')):
            target.start()
            self.addCleanup(target.stop)

    def http(self, method, path, body=None):
        if method == 'POST':
            if path in self.store:
                return 400, b'{"error":"Duplicate","message":"The resource already exists"}'
            self.store[path] = body
            return 200, b''
        return (200, self.store[path]) if path in self.store else (400, b'not found')

    def saved(self):
        said, _, row = mc.save_one(str(self.ds), False)
        self.assertEqual(said, 'saved')
        row['folder'] = 'r/AZ-1042'
        mc.write_index([row])
        return mc.read_index()[0]

    def test_saved_under_its_own_prefix_and_read_back(self):
        row = self.saved()
        self.assertEqual(row['path'], f'mac-copies/AZ/1042/{H}.tar.zst')
        self.assertEqual(row['files'], '3')
        self.assertEqual(mc.check_one(row, str(self.root))[0], 'ok')

    def test_check_sees_one_changed_file_in_the_folder(self):
        row = self.saved()
        (self.ds / 'AZ/2013/vote/1.json').write_text('{"v":2}')
        self.assertIn('1 files differ', mc.check_one(row, str(self.root))[0])

    def test_check_sees_a_missing_file(self):
        row = self.saved()
        (self.ds / 'AZ/2013/vote/2.json').write_text('{}')
        self.assertIn('1 files differ', mc.check_one(row, str(self.root))[0])

    def test_check_sees_changed_stored_bytes(self):
        row = self.saved()
        self.store[row['path']] += b'x'
        self.assertIn('stored bytes changed', mc.check_one(row, str(self.root))[0])

    def test_an_older_copy_of_other_files_is_not_taken_for_this_one(self):
        self.saved()
        (self.ds / 'AZ/2013/vote/1.json').write_text('{"v":2}')
        self.assertIn('does not hold the same files', mc.save_one(str(self.ds), False)[0])

    def test_an_original_in_the_bucket_is_not_copied_again(self):
        self.store[f'AZ/1042/{H}.zip'] = b'PK'
        self.assertIn('left-out', mc.save_one(str(self.ds), False)[0])

    def test_our_own_conversions_are_left_out(self):
        self.ds.rename(self.root / 'r' / 'AZ-900001')
        self.assertIn('Open States', mc.save_one(str(self.root / 'r' / 'AZ-900001'), False)[0])

    def test_a_folder_without_hash_md5_never_claims_a_version(self):
        (self.ds / 'AZ/2013/hash.md5').unlink()
        (self.ds / '.legiscan.json').write_text('{"dataset_hash": "%s"}' % H)
        self.assertRegex(self.saved()['version'], r'^partial-[0-9a-f]{16}$')

    def test_a_link_inside_stops_the_run(self):
        os.symlink('/etc/hosts', self.ds / 'AZ/2013/vote/9.json')
        with self.assertRaises(SystemExit):
            mc.save_one(str(self.ds), False)

    def test_get_unpacks_the_same_files(self):
        self.saved()
        mc.get('AZ-1042', str(self.root / 'out'))
        self.assertEqual(mc.disk_entries(self.root / 'out/AZ-1042'), mc.disk_entries(self.ds))


class FetchReadsThem(unittest.TestCase):
    """fetch.py must find a copy before it refuses or downloads, and must not take changed bytes."""

    def answer(self, stored, version=H):
        import hashlib, io
        with tempfile.TemporaryDirectory() as t:
            sha = hashlib.sha256(b'packed').hexdigest()
            Path(t, 'mac-copies.tsv').write_text(f'state\tsession_id\tversion\tpacked_sha256\tpath\nAZ\t1042\t{H}\t{sha}\tmac-copies/x\n')
            with mock.patch.object(mc.fetch, 'HERE', Path(t)), \
                    mock.patch.object(mc.fetch.urllib.request, 'urlopen', lambda *a, **k: io.BytesIO(stored)):
                return mc.fetch.from_mac_copy('AZ', 1042, version, 'https://x', 'k')

    def test_same_version(self):
        self.assertEqual(self.answer(b'packed'), b'packed')

    def test_another_version(self):
        self.assertIsNone(self.answer(b'packed', 'b' * 32))

    def test_changed_bytes(self):
        self.assertIsNone(self.answer(b'other'))


if __name__ == '__main__':
    unittest.main()
