"""Tests of packed.py: the workspace of test_sessions.py, each check in a program of its own (install() changes open and os for good)."""
import json, os, shutil, subprocess, sys, unittest
from pathlib import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cache_copies as cc, mac_copies as mc, sessions as s
from test_sessions import DS, T as Base, tree

HERE = os.path.dirname(os.path.abspath(__file__))
START = '''
import sys, os, json, pickle, glob
from pathlib import Path
sys.path.insert(0, sys.argv[1]); d = Path(sys.argv[2])
import cache_copies as cc, mac_copies as mc
mc.INDEX, cc.INDEX = d / 'mac.tsv', d / 'cache.tsv'
bucket = pickle.loads((d / 'bucket').read_bytes()); asked = []
def http(method, path, body=None): asked.append(path); return (200, bucket[path]) if path in bucket else (400, b'not found')
mc.http = http
import sessions as s, packed
s.LIST, s.CALLS = d / 'sessions.tsv', d / 'rollcalls.gz'; packed.reload()
def tree(x): return {str(p.relative_to(x)): p.read_bytes() if p.is_file() else None for p in sorted(Path(x).rglob('*'))}
def stops(f):
    try: f()
    except s.Missing as e: return str(e)
    raise AssertionError('it did not stop')
'''


class P(Base):
    def setUp(self):
        super().setUp(); self.before = {n: tree(d) for n, d in self.all().items()}
        for d in self.all().values(): shutil.rmtree(d)
    def all(self): return {'KY-1027': self.mac, 'UT-2214': self.orig, 'KY-900294': self.os}
    def go(self, code, how='1'):
        import pickle
        (self.d / 'bucket').write_bytes(pickle.dumps(self.bucket)); (self.d / 'before').write_bytes(pickle.dumps(self.before))
        r = subprocess.run([sys.executable, '-I', '-c', START + code, HERE, str(self.d)], capture_output=True, text=True, env={**os.environ, 'BILL_SESSIONS_PACKED': how})
        self.assertEqual(r.returncode, 0, r.stderr[-1500:]); return r.stdout

    def test_every_kind_reads_the_same_and_nothing_is_put_on_the_disk(self):
        self.go('''
before = pickle.loads((d / 'before').read_bytes()); assert len(before) == 3
for n, was in before.items(): assert tree(s.session(n)) == was, n''')
        for x in self.all().values(): self.assertFalse(os.path.lexists(x))

    def test_glob_and_links_and_an_empty_vote_folder(self):
        self.go('ds = d / ' + repr(DS) + '''
got = s.files(ds, 'KY', 'KY', '*', 'bill', '*.json'); assert len(got) == 2, got
assert json.load(open(got[0]))['bill'] and os.path.exists(got[0]) and not os.path.exists(got[0] + 'x')
assert s.files(ds, 'KY', 'KY', '*', 'vote') and len(s.files(ds, 'KY', 'KY', '*', 'vote', '*.json')) == 1
assert glob.glob(str(ds / 'KY-*/KY/*/bill/*.json')) and [x for x in Path(ds / 'KY-1027').glob('KY/*/bill/HB1.json')]
assert len(glob.glob(str(ds / '*/*/*/bill/*.json'))) == 3    # two links, and UT-2214 whose own place this is
assert sorted(os.listdir(ds)) == ['KY-1027', 'KY-900294', 'UT-2214'] and len(list(ds.glob('*/*/*/bill/*.json'))) == 3
assert {w[0].rsplit('/', 1)[1] for w in os.walk(ds, followlinks=True) if w[0].count('/') == str(ds).count('/') + 1} == {'KY-1027', 'KY-900294', 'UT-2214'}''')

    def test_the_pack_is_asked_for_once_and_then_read_here(self):
        self.go('s.session("KY-1027"); assert len(asked) == 1'); self.go('s.session("KY-1027"); assert asked == []')

    def test_a_damaged_a_missing_and_a_swapped_pack_stop(self):
        self.go('s.session("KY-1027")'); f = next((self.d / 'research/legiscan-cache/packed-copies/mac-copies').rglob('*.zst')); good = f.read_bytes()
        f.write_bytes(good[:40] + bytes([good[40] ^ 1]) + good[41:]); self.go('assert "KY-1027" in stops(lambda: s.session("KY-1027"))')
        self.bucket.clear(); f.unlink(); self.go('assert "400" in stops(lambda: s.session("KY-1027")); stops(lambda: s.files(d / "x", "KY"))')
        other = self.d / 'other'; (other / 'KY-1027/KY/2014-2014_Regular/bill').mkdir(parents=True); (other / 'KY-1027/KY/2014-2014_Regular/bill/HB1.json').write_text('{}')
        f.write_bytes(mc.pack(str(other / 'KY-1027'))); self.go('assert "does not match the list" in stops(lambda: s.session("KY-1027"))')

    def test_a_write_and_another_program_stop(self):
        self.go('''
import subprocess
p = s.session("KY-1027")
stops(lambda: open(p / "new.json", "w")); stops(lambda: subprocess.run(["ls", str(p)])); stops(lambda: subprocess.run(f"grep -r x {p}/KY", shell=True))
subprocess.run(["true", str(d)], check=True)''')

    def test_a_folder_that_is_here_is_used_and_force_ignores_it(self):
        x = self.d / 'research/ky/legiscan/1027/KY/2014-2014_Regular/bill'; x.mkdir(parents=True); (x / 'HB1.json').write_text('"the folder"')
        code = 'print(json.load(open(s.session("KY-1027") / "KY/2014-2014_Regular/bill/HB1.json")))'
        self.assertIn('the folder', self.go(code)); self.assertNotIn('the folder', self.go(code, 'force'))

    def test_it_is_on_without_a_setting(self):
        env = {k: v for k, v in os.environ.items() if k != 'BILL_SESSIONS_PACKED'}
        r = subprocess.run([sys.executable, '-I', '-c', f'import sys; sys.path.insert(0, {HERE!r}); import sessions, builtins; print(builtins.open.__module__)'], capture_output=True, text=True, env=env)
        self.assertEqual(r.stdout.strip(), 'packed', r.stderr[-500:])

    def test_tidy_takes_only_an_equal_folder_that_nobody_asked_for_lately(self):
        for n in self.all(): self.quiet(s.session, n)
        self.assertIn('would delete 0', self.run_('tidy')[1])                              # asked for just now
        self.assertIn('would delete 3', self.run_('tidy', '--hours', '0')[1]); self.assertTrue(s.whole(self.mac))
        (self.mac / 'KY/2014-2014_Regular/bill/HB1.json').write_text('changed'); (self.os / 'KY/2011-2011_Regular/new').mkdir()
        code, said, _ = self.run_('tidy', '--hours', '0', '--go')
        self.assertEqual(code, 1); self.assertIn('STAYS KY-1027', said); self.assertIn('STAYS KY-900294', said); self.assertIn('deleted 1 ', said)
        self.assertTrue(s.whole(self.mac) and s.whole(self.os)); self.assertFalse(os.path.lexists(self.orig)); self.assertTrue(os.path.islink(self.d / DS / 'KY-1027'))
        self.assertEqual([x for x in self.d.rglob('.leaving-*')], [])


for n in [n for n in dir(Base) if n.startswith('test_')]: setattr(P, n, None)   # the tests of sessions.py run in their own file
del Base
if __name__ == '__main__': unittest.main()
