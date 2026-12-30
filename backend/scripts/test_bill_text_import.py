"""python3 -I scripts/test_bill_text_import.py: the import takes proven files only, changes none of them, and may be run twice."""
import contextlib, hashlib, io, json, os, sys, tempfile, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bill_text as bt, bill_text_import as im  # noqa: E402

TITLE = 'AN ACT relating to library books in public schools'
def page(num, title=TITLE): return (f'<html><body><p>H.B. No. {num}</p><p>{title}</p><p>2023. SECTION 1. Amended. ' + 'The board shall adopt the rule. ' * 40 + '</p></body></html>').encode()


class T(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory(); self.addCleanup(t.cleanup); self.t = t.name; self.d = f'{t.name}/s3/bills/raw'; os.makedirs(self.d)
        def cands(b): return [] if b['number'] == '99' else [{'state': 'GA', 'kind': 'HB', 'number': b['number'], 'start': 2023, 'end': 2023, 'session': '2023', 'special': '', 'title': TITLE, 'title2': None, 'legiscan_id': 7, 'bill_uuid': None,
                                   'texts': [{'type': 'Enrolled', 'date': '2023-05-01', 'state_link': f'https://ga.gov/2023/hb{b["number"]}', 'doc_id': 5, 'text_hash': hashlib.md5(page(b['number'])).hexdigest(), 'text_size': len(page(b['number']))}]}]
        old = (bt.dataset_candidates, im.R, im.FOLDERS); self.addCleanup(lambda: (setattr(bt, 'dataset_candidates', old[0]), setattr(im, 'R', old[1]), setattr(im, 'FOLDERS', old[2])))
        bt.dataset_candidates, im.R, im.FOLDERS = cands, t.name, ['s3/bills/raw']

    def file(self, name, blob, note=None):
        p = f'{self.d}/{name}'
        with open(p, 'wb') as f: f.write(blob)
        if note:
            with open(p.rsplit('.', 1)[0] + '.txt', 'w') as f: f.write(note)
        return p

    def judge(self, p): return im.judge((p, im.note_of(p)))[1:]

    def test_a_file_the_dataset_lists_is_proven_by_its_hash(self):
        v, r = self.judge(self.file('GA-HB-5-2023.x.html', page('5'))); self.assertEqual(v, 'in'); self.assertIn('md5 and size equal', r['evidence']); self.assertEqual(r['url'], 'https://ga.gov/2023/hb5')

    def test_what_is_not_proven_stays_out(self):
        note = '# GA-HB-6-2023 | Introduced | 2023-01-02 | official copy, https://ga.gov/2023/x6 | sha256 '
        def out(name, blob, why, n=None): v, r = self.judge(self.file(name, blob, n)); self.assertEqual(v, 'out', name); self.assertRegex(r, why)
        out('GA-HB-6-2023.a.html', page('6') + b' ', 'no recorded official address')
        out('GA-HB-6-2023.b.html', page('6') + b' ', 'not the one its own note', note + '0' * 64)
        out('GA-HB-6-2023.c.html', page('8'), 'not in the front', note + bt.sha(page('8')))
        out('GA-HB-6-2023.d.html', page('6', 'AN ACT about fishing licence fees'), 'title words', note + bt.sha(page('6', 'AN ACT about fishing licence fees')))
        out('GA-HB-99-2023.e.html', page('99'), 'no session bill', note + bt.sha(page('99')))
        out('MS-SB-2367-2023.f.html', page('2367'), 'DE-21')
        b = page('6') + b' '; self.assertEqual(self.judge(self.file('GA-HB-6-2023.g.html', b, note + bt.sha(b)))[0], 'in')   # the control: the same note, everything true

    def test_plan_then_apply_twice(self):
        self.file('GA-HB-5-2023.x.html', page('5')); self.file('GA-HB-6-2023.wrong', page('6')); p7 = self.file('GA-HB-7-2023.x.html', page('7'))
        class One:   # one process, so the stand-in dataset is seen
            def __init__(s, *_): pass
            def __enter__(s): return s
            def __exit__(s, *_): pass
            def map(s, f, it, chunksize=1): return map(f, it)
        keep, im.ProcessPoolExecutor = im.ProcessPoolExecutor, One; self.addCleanup(lambda: setattr(im, 'ProcessPoolExecutor', keep))
        before = {f: hashlib.sha256(open(f'{self.d}/{f}', 'rb').read()).hexdigest() for f in os.listdir(self.d)}
        def run(f, *a):
            with contextlib.redirect_stdout(io.StringIO()) as o: rc = f(*a)
            return rc, o.getvalue()
        run(im.plan, f'{self.t}/out'); m = f'{self.t}/out/manifest.jsonl'
        with open(m) as f: self.assertEqual([json.loads(l)['id'] for l in f], ['GA-HB-5-2023', 'GA-HB-7-2023'])
        self.assertEqual(before, {f: hashlib.sha256(open(f'{self.d}/{f}', 'rb').read()).hexdigest() for f in os.listdir(self.d)})
        with open(p7, 'ab') as f: f.write(b'changed later')
        os.environ['BILL_TEXT_STORE'] = f'{self.t}/store'; self.addCleanup(os.environ.pop, 'BILL_TEXT_STORE')
        rc, o = run(im.apply, m, None, 1); self.assertEqual(rc, 1); self.assertIn("'saved': 1", o); self.assertIn('changed since the plan', o)
        rc, o = run(im.apply, m, 1, 1); self.assertEqual((rc, o.strip()), (0, "{'held': 1}"))


if __name__ == '__main__': unittest.main()
