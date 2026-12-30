"""Tests for fetch.py that need no network, no database and no LegiScan key.

Run from anywhere:  python3 -I backend/scripts/legiscan/test_fetch.py
"""
import filecmp, importlib.util, io, os, shutil, subprocess, sys, tarfile, tempfile, unittest, urllib.error, zipfile
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent


def load(env=None):
    with mock.patch.dict(os.environ, env or {}, clear=False):
        spec = importlib.util.spec_from_file_location('fetch_under_test', HERE / 'fetch.py')
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        return m


def zstd_compress(data):
    try:
        from compression import zstd
        return zstd.compress(data)
    except ImportError:
        pass
    try:
        import zstandard
        return zstandard.ZstdCompressor().compress(data)
    except ImportError:
        pass
    if shutil.which('zstd'):
        return subprocess.run(['zstd', '-q', '-c'], input=data, capture_output=True, check=True).stdout
    raise unittest.SkipTest('no zstd writer on this machine')


FILES = {
    'US/2025-2026_119th_Congress/bill/HB1.json': b'{"bill":{"bill_id":1}}',
    'US/2025-2026_119th_Congress/vote/678841.json': b'{"roll_call":{"roll_call_id":678841}}',
    'US/2025-2026_119th_Congress/hash.md5': b'abc',
    'unicode/\u00fc-\u00e9.json': '{"name":"Jos\u00e9"}'.encode('utf-8'),
}
D = {'session_id': 2199, 'dataset_hash': 'abc123', 'year_start': 2025, 'year_end': 2026}


def make_zip():
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, body in FILES.items():
            z.writestr(n, body)
    return b.getvalue()


def make_tar_zst():
    b = io.BytesIO()
    with tarfile.open(fileobj=b, mode='w', format=tarfile.USTAR_FORMAT) as t:
        for n, body in FILES.items():
            info = tarfile.TarInfo(n)
            info.size = len(body)
            t.addfile(info, io.BytesIO(body))
    return zstd_compress(b.getvalue())


def same_tree(a, b):
    c = filecmp.dircmp(a, b, ignore=['.legiscan.json'])
    if c.left_only or c.right_only or c.diff_files or c.funny_files:
        return False
    if any(not filecmp.cmp(os.path.join(a, f), os.path.join(b, f), shallow=False) for f in c.common_files):
        return False
    return all(same_tree(os.path.join(a, d), os.path.join(b, d)) for d in c.common_dirs)


class Save(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.m = load()

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def test_zip_and_tar_zst_unpack_to_the_same_files(self):
        a, b = os.path.join(self.tmp, 'US-a'), os.path.join(self.tmp, 'US-b')
        self.m.save(a, 'US', D, make_zip(), 'test')
        self.m.save(b, 'US', D, make_tar_zst(), 'test')
        self.assertTrue(same_tree(a, b))
        for n, body in FILES.items():
            self.assertEqual(Path(b, n).read_bytes(), body)
        # Control: the comparison sees a one-byte change.
        p = Path(b, 'US/2025-2026_119th_Congress/hash.md5')
        p.write_bytes(b'abd')
        self.assertFalse(same_tree(a, b))

    def test_marker_is_written_as_utf8(self):
        a = os.path.join(self.tmp, 'US-a')
        self.m.save(a, 'US', D, make_zip(), 'test')
        self.assertEqual(self.m.read_marker(a)['dataset_hash'], 'abc123')

    def test_save_replaces_an_existing_folder(self):
        a = os.path.join(self.tmp, 'US-a')
        self.m.save(a, 'US', D, make_zip(), 'first')
        self.m.save(a, 'US', D, make_zip(), 'second')
        self.assertEqual(self.m.read_marker(a)['source'], 'second')
        self.assertEqual(len([d for d in os.listdir(self.tmp) if d.startswith('US-a.old-')]), 1)


class Unzstd(unittest.TestCase):
    def test_every_reader_gives_the_same_bytes(self):
        m = load()
        raw = b'x' * 5000 + b'end'
        packed = zstd_compress(raw)
        self.assertEqual(m.unzstd(packed), raw)
        if shutil.which('zstd'):
            with mock.patch.dict(sys.modules, {'compression': None, 'zstandard': None}):
                self.assertEqual(m.unzstd(packed), raw)  # the command-line fallback


class FromProductionArchive(unittest.TestCase):
    def fake(self, bodies):
        calls = []

        class R(io.BytesIO):
            def __enter__(self): return self
            def __exit__(self, *a): return False

        def urlopen(req, timeout=None):
            calls.append(req.full_url.rsplit('/', 1)[1])
            body = bodies.get(req.full_url.rsplit('.', 1)[-1] if not req.full_url.endswith('.tar.zst') else 'tar.zst')
            if body is None:
                raise urllib.error.HTTPError(req.full_url, 404, 'not found', None, None)
            return R(body)
        return urlopen, calls

    def run_with(self, bodies):
        m = load()
        urlopen, calls = self.fake(bodies)
        with mock.patch.object(m, 'env_value', lambda n: 'https://x.supabase.co' if n == 'SUPABASE_URL' else 'k'), \
                mock.patch.object(m.urllib.request, 'urlopen', urlopen):
            return m.from_production_archive('US', 2199, 'abc123'), calls

    def test_prefers_the_zip(self):
        out, calls = self.run_with({'zip': b'PK\x03\x04zip', 'tar.zst': b'\x28\xb5\x2f\xfdzst'})
        self.assertEqual(out, b'PK\x03\x04zip')
        self.assertEqual(calls, ['abc123.zip'])

    def test_falls_back_to_tar_zst(self):
        out, calls = self.run_with({'tar.zst': b'\x28\xb5\x2f\xfdzst'})
        self.assertEqual(out[:4], b'\x28\xb5\x2f\xfd')
        self.assertEqual(calls, ['abc123.zip', 'abc123.tar.zst'])

    def test_an_error_page_is_not_a_copy(self):
        out, _ = self.run_with({'zip': b'<html>error</html>', 'tar.zst': b'{"error":"x"}'})
        self.assertIsNone(out)


class ToProductionArchive(unittest.TestCase):
    """A dataset research downloads from LegiScan is saved to the bucket, so nobody downloads that version again."""

    def run_with(self, response, size=10):
        m = load()
        seen = []

        def urlopen(req, timeout=None):
            seen.append(req)
            if isinstance(response, Exception):
                raise response
            return io.BytesIO(response)

        data = b'PK\x03\x04' + b'x' * (size - 4)
        with mock.patch.object(m, 'env_value', lambda n: 'https://x.supabase.co' if n == 'SUPABASE_URL' else 'k'), \
                mock.patch.object(m.urllib.request, 'urlopen', urlopen):
            return m.to_production_archive('WA', 2037, 'abc123', data), seen, m

    def test_saves_the_zip_under_the_jobs_path(self):
        out, seen, _ = self.run_with(b'{"Key":"legiscan-datasets/WA/2037/abc123.zip"}')
        self.assertEqual(out, 'saved')
        self.assertEqual(len(seen), 1)
        req = seen[0]
        self.assertEqual(req.get_method(), 'POST')
        self.assertTrue(req.full_url.endswith('/storage/v1/object/legiscan-datasets/WA/2037/abc123.zip'))
        self.assertEqual(req.get_header('Content-type'), 'application/zip')
        self.assertEqual(req.get_header('X-upsert'), 'false')
        self.assertEqual(req.get_header('Authorization'), 'Bearer k')

    def test_an_existing_object_is_already_saved(self):
        err = urllib.error.HTTPError('u', 409, 'Conflict', {}, io.BytesIO(b'{"error":"Duplicate","message":"The resource already exists"}'))
        self.assertEqual(self.run_with(err)[0], 'already-saved')

    def test_a_refusal_or_network_error_never_raises(self):
        err = urllib.error.HTTPError('u', 413, 'Payload Too Large', {}, io.BytesIO(b'too large'))
        self.assertEqual(self.run_with(err)[0], 'failed')
        self.assertEqual(self.run_with(OSError('network down'))[0], 'failed')

    def test_a_zip_over_the_limit_is_repacked_with_the_same_files(self):
        m = load(); b = io.BytesIO(); files = {'US/s/bill/HB1.json': b'{"a": 1}', 'US/s/vote/' + 'v' * 120 + '.json': b'{"b": 2}'}
        with zipfile.ZipFile(b, 'w') as z:
            for n, x in files.items(): z.writestr(n, x)
        kind, body = m.fit_for_storage(b.getvalue(), 10)
        self.assertEqual(kind, 'tar.zst')
        with tarfile.open(fileobj=io.BytesIO(m.unzstd(body)), mode='r:') as t: self.assertEqual({i.name: t.extractfile(i).read() for i in t}, files)
        self.assertEqual(m.fit_for_storage(b.getvalue()), ('zip', b.getvalue()))

    def test_a_big_file_that_is_no_zip_is_not_sent(self):
        m = load()
        out, seen, _ = self.run_with(b'', size=m.COMPACT_ABOVE_BYTES + 1)
        self.assertEqual((out, seen), ('too-big', []))


class Api(unittest.TestCase):
    def test_every_call_goes_through_the_counted_gate(self):
        m = load()
        fake = mock.MagicMock()
        fake.LegiscanRefused = type('LegiscanRefused', (RuntimeError,), {})
        fake.query.return_value = {'status': 'OK', 'datasetlist': []}
        with mock.patch.dict(sys.modules, {'legiscan_counted': fake}), \
                mock.patch.object(m, 'env_value', lambda n: 'postgres://example'), \
                mock.patch.dict(os.environ, {}, clear=False):
            self.assertEqual(m.api('k', op='getDatasetList', state='US')['datasetlist'], [])
            fake.query.side_effect = fake.LegiscanRefused('share spent')
            with mock.patch.object(m, 'queries_this_month', lambda: 1500), self.assertRaises(SystemExit):
                m.api('k', op='getDataset', id=1)
        fake.query.assert_any_call('getDatasetList', state='US')


class Paths(unittest.TestCase):
    def test_env_file_is_backend_env_next_to_the_script(self):
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop('LEGISCAN_ENV_FILE', None)
            m = load()
        self.assertEqual(Path(m.ENV), HERE.parents[1] / '.env')

    def test_cache_override_accepts_a_windows_path(self):
        m = load({'LEGISCAN_CACHE': 'C:\\research\\legiscan\\datasets'})
        self.assertEqual(m.CACHE, 'C:/research/legiscan/datasets')


if __name__ == '__main__':
    unittest.main(verbosity=1)
