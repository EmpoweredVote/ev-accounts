"""Tests for the CA_0753 dataset gate in legiscan_counted.py. Run: python3 -m unittest discover -s scripts/lib -p 'test_legiscan_counted.py'
(src/lib/legiscan/datasetGate.py.test.ts runs this file in CI). No network, no database: psql and urlopen are faked."""
import base64, io, json, os, sys, unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import legiscan_counted as lc  # noqa: E402

ENV = {'DATABASE_URL': 'postgres://u:p@h:5432/db', 'LEGISCAN_API_KEY': 'k', 'LEGISCAN_CACHE': 'none'}


class Fake:
    """psql answers: the claim with `claim` ('t'/'f'), take_query with a row; urlopen with `reply`."""
    def __init__(self, claim='t', reply=None):
        self.claim, self.reply, self.sql, self.urls = claim, reply, [], []

    def run(self, args, input=None, **kw):
        text = input if input is not None else args[args.index('-c') + 1]
        self.sql.append(text)
        out = self.claim if 'legiscan_claim_dataset' in text else ('5\t1' if 'legiscan_take_query' in text else '')
        return mock.Mock(returncode=0, stdout=out + '\n', stderr='')

    def urlopen(self, req, timeout=None):
        self.urls.append(req.full_url)
        return io.BytesIO(json.dumps(self.reply).encode())


def patched(fake):
    return [mock.patch.object(lc.subprocess, 'run', fake.run), mock.patch.object(lc.urllib.request, 'urlopen', fake.urlopen),
            mock.patch.dict(os.environ, ENV), mock.patch.object(lc, 'MIN_GAP_S', 0)]


class DatasetGate(unittest.TestCase):
    def setUp(self):
        lc._suspended.clear()

    def go(self, fake, fn):
        ps = patched(fake)
        for p in ps:
            p.start()
        try:
            return fn()
        finally:
            for p in reversed(ps):
                p.stop()

    def test_control_a_never_sent_version_is_claimed_then_downloaded_and_stamped(self):
        fake = Fake('t', {'status': 'OK', 'dataset': {'zip': base64.b64encode(b'PKzip').decode()}})
        z = self.go(fake, lambda: lc.dataset(2252, 'abcdef0123', 'ak', state='OR', caller='t'))
        self.assertEqual(z, b'PKzip')
        self.assertEqual(len(fake.urls), 1)
        self.assertIn('op=getDataset', fake.urls[0])
        kinds = ['claim' if 'claim_dataset' in s else 'take' if 'take_query' in s else 'mark' if 'mark_received' in s else '?' for s in fake.sql]
        self.assertEqual(kinds, ['claim', 'take', 'mark'])  # claimed before the query is reserved

    def test_a_version_sent_before_is_refused_with_no_query_and_no_call(self):
        fake = Fake('f')
        with self.assertRaises(lc.DatasetRefused) as cm:
            self.go(fake, lambda: lc.dataset(1848, '333abf543389d806200d3832cf2a55aa', 'ak', state='ND', caller='t'))
        self.assertEqual(cm.exception.kind, 'repeat')
        self.assertEqual(fake.urls, [])
        self.assertFalse(any('take_query' in s for s in fake.sql))

    def test_the_values_go_in_as_psql_variables_not_pasted_into_sql(self):
        fake = Fake('f')
        with self.assertRaises(lc.DatasetRefused):
            self.go(fake, lambda: lc.dataset(1848, "x'; drop table y; --", 'ak', state='ND', caller='t'))
        self.assertNotIn('drop table', fake.sql[0])

    def test_legiscan_suspension_is_a_legiscan_refusal(self):
        fake = Fake('t', {'status': 'ERROR', 'alert': {'message': 'Your access to datasets has been suspended because of '
                                                                  'excessive downloads of unchanged datasets'}})
        with self.assertRaises(lc.DatasetRefused) as cm:
            self.go(fake, lambda: lc.dataset(1848, 'abcdef0123', 'ak', state='ND', caller='t'))
        self.assertEqual(cm.exception.kind, 'legiscan')
        # Marked refused (claimable again later, CA_0754), never received.
        self.assertTrue(any('legiscan_mark_refused' in s for s in fake.sql))
        self.assertFalse(any('legiscan_mark_received' in s for s in fake.sql))
        # The same process asks for nothing more: no claim, no call.
        fake2 = Fake('t', {'status': 'OK'})
        with self.assertRaises(lc.DatasetRefused) as cm2:
            self.go(fake2, lambda: lc.dataset(1849, 'abcdef0124', 'ak', state='ND', caller='t'))
        self.assertIn('not asked', str(cm2.exception))
        self.assertEqual((fake2.sql, fake2.urls), ([], []))

    def test_query_refuses_getDataset_before_any_query_or_call(self):
        fake = Fake('t', {'status': 'OK'})
        with self.assertRaises(RuntimeError) as cm:
            self.go(fake, lambda: lc.query('getDataset', id=1848, access_key='ak'))
        self.assertIn('refuses getDataset', str(cm.exception))
        self.assertEqual((fake.urls, fake.sql), ([], []))

    def test_control_query_still_serves_other_ops(self):
        fake = Fake('t', {'status': 'OK', 'sessions': []})
        self.assertEqual(self.go(fake, lambda: lc.query('getSessionList', state='ME'))['status'], 'OK')
        self.assertEqual(len(fake.urls), 1)


class OurCopyFirst(unittest.TestCase):
    """Chris 2026-12-17: always check our own copy first. Controls: what we do not hold, and LEGISCAN_LIVE=1, reach LegiScan."""
    def setUp(self):
        import tempfile
        self.root = tempfile.mkdtemp()
        def put(sub, name, body):
            d = os.path.join(self.root, 'UT-2214', 'UT', '2026_General', sub)
            os.makedirs(d, exist_ok=True)
            json.dump(body, open(os.path.join(d, name), 'w'))
        put('bill', 'HB1.json', {'bill': {'bill_id': 9001, 'title': 'ours'}})
        put('vote', '7001.json', {'roll_call': {'roll_call_id': 7001, 'yea': 60}})
        put('people', 'a.json', {'person': {'people_id': 1}})

    def run_q(self, op, claim_rows='2214', live=False, **params):
        fake = Fake('t', {'status': 'OK', 'live': True})
        real_run = fake.run
        def run(args, input=None, **kw):
            if input and 'legislative_bills' in input:
                fake.sql.append(input)
                return mock.Mock(returncode=0, stdout=(claim_rows + '\n') if claim_rows else '', stderr='')
            return real_run(args, input=input, **kw)
        env = dict(ENV, LEGISCAN_CACHE=self.root, **({'LEGISCAN_LIVE': '1'} if live else {}))
        with mock.patch.object(lc.subprocess, 'run', run), mock.patch.object(lc.urllib.request, 'urlopen', fake.urlopen), \
                mock.patch.dict(os.environ, env), mock.patch.object(lc, 'MIN_GAP_S', 0):
            return lc.query(op, **params), fake

    def test_held_roll_call_people_and_bill_come_from_our_copy_with_no_query(self):
        for op, params, check in [('getRollCall', {'id': 7001}, lambda r: r['roll_call']['yea'] == 60),
                                  ('getSessionPeople', {'id': 2214}, lambda r: r['sessionpeople']['people'][0]['people_id'] == 1),
                                  ('getBill', {'id': 9001}, lambda r: r['bill']['title'] == 'ours')]:
            r, fake = self.run_q(op, **params)
            self.assertTrue(check(r), op)
            self.assertEqual(fake.urls, [], op)
            self.assertFalse(any('take_query' in s for s in fake.sql), op)

    def test_a_session_we_hold_that_is_gone_stops_and_never_asks_legiscan(self):
        # MI-2183 is in sessions.tsv and holds roll call 1729151 (rollcalls.gz). No storage here: it cannot come back.
        for op, params in [('getRollCall', {'id': 1729151}), ('getSessionPeople', {'id': 2183}), ('getBill', {'id': 9001}), ('getRollCall', {'id': 99999999})]:
            sent = []
            with mock.patch.dict(os.environ, BILL_SESSIONS_ROOT=self.root + '/none', LEGISCAN_ENV_FILE='/nonexistent'), \
                    mock.patch.object(Fake, 'urlopen', lambda *a, **k: sent.append(1)), \
                    mock.patch.object(lc._door().mc, 'http', lambda *a: (0, b'')):
                with self.assertRaises(SystemExit, msg=op) as cm:
                    self.run_q(op, claim_rows='2183', **params)
            self.assertRegex(str(cm.exception), 'not brought back|Open States'); self.assertEqual(sent, [], op)

    def test_control_what_we_do_not_hold_is_asked_of_legiscan(self):
        for op, params, rows in [('getRollCall', {'id': 7999}, '2214'), ('getSessionPeople', {'id': 9999}, '2214'),
                                 ('getBill', {'id': 9001}, '')]:
            r, fake = self.run_q(op, claim_rows=rows, **params)
            self.assertTrue(r.get('live'), op)
            self.assertEqual(len(fake.urls), 1, op)

    def test_control_legiscan_live_skips_our_copy(self):
        r, fake = self.run_q('getRollCall', live=True, id=7001)
        self.assertTrue(r.get('live'))


if __name__ == '__main__':
    unittest.main()
