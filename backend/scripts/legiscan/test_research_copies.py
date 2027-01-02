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

    def test_two_names_of_one_file_are_both_stored_with_their_bytes(self):
        os.link(self.f / 'stage5/step1/x.json', self.f / 'stage5/step1/x2.json'); b = (self.f / 'stage5/step1/x.json').read_bytes()   # gun-policy, 2026-12-28: 10,734 such files
        with mock.patch.object(c, 'BATCH', 10**6): self.assertEqual(self.go('save', 'topic')[0], 0)
        self.go('free', 'topic', '--go'); self.assertFalse((self.f / 'stage5/step1/x2.json').exists())
        for _, n in c.index(): self.go('restore', 'topic', n)
        self.assertEqual([(self.f / 'stage5/step1' / n).read_bytes() for n in ('x.json', 'x2.json')], [b, b])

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

    def test_a_folder_with_a_list_gives_up_only_the_files_on_it(self):
        L = self.d / 'lists'; L.mkdir(); (L / 'topic.txt').write_text('stage5/step1/x.json\nstage5/write/gone.txt\nTRAIL.md\n')
        before = {str(p.relative_to(self.f)) for p in self.f.rglob('*') if p.is_file()}
        with mock.patch.object(c, 'LISTS', L):
            self.go('save', 'topic'); self.assertEqual({n for r in c.index().values() for n in c.entries_checked(r)}, {'TRAIL.md', 'stage5/step1/x.json'})
            self.go('free', 'topic', '--go')
            self.assertEqual(before - {str(p.relative_to(self.f)) for p in self.f.rglob('*') if p.is_file()}, {'stage5/step1/x.json'})   # a file at the top stays, listed or not
            (L / 'topic.txt').write_text('\n'); self.assertRaises(SystemExit, self.go, 'free', 'topic', '--go')

    def test_the_list_of_bill_history(self):
        L = c.listed_only('bill-history'); self.assertGreater(len(L), 1000)
        bad = [n for n in L if n.startswith(('2-9/', '54-mn/pages/', 'disk-gaps/', '49-add-only/', '/')) or '/fu6-statefp/' in n or n.endswith('.zip') or '/' not in n or '/ds/' in n or 'rollback' in n]
        self.assertEqual(bad, [])

    def test_the_rules_of_voting_rights(self):
        out, keep = c.rules('s3-prep-voting-rights')
        for n in ('stage5/legiscan/ds/x.json', 'stage5/remaining-states/ky/raw/a.json', 'stage5/remaining-states/ks/legiscan-masterlist/s.json', 'stage5/remaining-states/oh/bills/ga132/masterlist.json',
                  'stage5/write/az-01/legiscan/pairs.csv', 'stage5-r7/winners21/ds21/NH-2124/NH/x.json', 'stage5-r7/unread27/scan.json', 'stage5-r7/open17/live/profile/Default/Cookies', 'stage5/ut/HANDOVER-A.md'): self.assertTrue(out.search(n), n)
        for n in ('stage5/remaining-states/oh/raw/a.json', 'stage5-r7/winners21/people.json', 'stage5-r7/open17/live/page.mjs', 'stage5-r7/step8/people.json', 'stage5/write/az-01/evidence.csv', 'TRAIL.md'): self.assertFalse(out.search(n), n)
        for n in ('TRAIL.md', 'stage5-r7/roster.tsv', 'stage5-r7/open17/w/a.txt', 'stage5-r7/open28/vr28-01.txt', 'stage5-r7/amd27/write2/backup/x.json', 'stage5-r7/step15/unread-pages.tsv', 'stage5-r7/winners21/people.json', 'stage5/write/mi-01/x.csv',
                  'stage5/write/w3-r24/fed-warner/x', 'stage5-r7/step8/stage5/codes/a.json', 'stage5-r7/pages22/write/codes-now/a.json', 'stage5-r7/sc28/write/work/codes/a.json', 'stage4-f/owed/raw/nc/x.html', 'stage5-r7/bills/texts/x.txt'): self.assertTrue(keep.search(n), n)
        for n in ('stage5/write/az-011/x', 'stage5/write/w3-r24/other/x', 'stage5-r7/blanks/work/a.json', 'stage5-r7/amd27/write/backup/x.json', 'stage5-r7/open170/x'): self.assertFalse(keep.search(n), n)

    def test_the_rules_of_gun_policy(self):
        out, keep = c.rules('s3-prep-gun-policy')
        for n in ('stage5/legiscan/ds/ID-2168/x.json', 'stage5/legiscan/idmap.tsv', 'stage5/ca/openstates-pilot/ds/x', 'stage5/write/ak-s92/legiscan/pairs.csv', 'stage5/congress/bulk/BILLSTATUS-118-hr.zip', 'stage5/congress/bulk-2026-12-23/x.xml',
                  'stage5/recode-s107/sib.json', 'stage5/recode-s103/index.json', 'stage5/recode-s98/acts.json', 'stage5/recode-s102/acts.json', 'stage5/recode-s102/acts-before.json', 'stage5/recode-s103/new.json',
                  'stage5/prefill/unmatched.json', 'stage5/recode-s76/prefill/stage5/prefill/unmatched.json', 'stage5/search-all/p31/votes-ak-id.json'): self.assertTrue(out.search(n), n)
        for n in ('stage5/congress/fed-gun-bills.json', 'stage5/congress/texts/US-HR-38-2017.htm', 'stage5/congress/bulky.json', 'stage5/recode-s107/point.mts', 'stage5/recode-s98/miss.py', 'stage5/recode-s103/pages/x.html', 'stage0/raw/rollcalls-state.json',
                  'stage5/write/mi-01/legiscan-merge-log.json', 'stage5/co/no-legiscan-record.tsv', 'waiting.jsonl'): self.assertFalse(out.search(n), n)
        for n in ('waiting.jsonl', 'stage5/roster.tsv', 'stage5/codes/a.json', 'stage5/blind-check/x', 'stage5/legiscan/texts/x.pdf',                                                          # every topic
                  'stage5/search-all/p31/read/a.json', 'stage5/miss-test/pages/a.txt', 'stage5/recode-s125/news-page-votes.tsv', 'stage5/recode-s77/to-code.json', 'stage5/summaries/done.json', 'stage5/summaries/s93-01/x.jsonl',  # the start file
                  'stage5/more-local-rest/p64/pages/a.txt', 'stage5/reread/windows.py', 'stage5/waves/ca-search-1/out/find-1.result.json', 'stage5/co/scope.tsv', 'stage5/ms/codes-before-d64/codes/a.json', 'stage5/hi/desk/leg-A.json',     # scripts of other topics
                  'stage1/raw/T1-docs/x.pdf', 'stage5/congress/texts/x.htm', 'stage5/recode-s77/texts/x.txt', 'stage5/recode-s92/ak/x.pdf', 'stage5/prior-law/raw/x.pdf', 'stage5/recode-s98/journal/x.pdf', 'stage5/bills/MA-H-1.html',                                       # saved_copy
                  'stage5/codes-aside-pa-02-held/a.json', 'stage5/recode-s91/old-codes/a.json'): self.assertTrue(keep.search(n), n)
        for n in ('stage5/summaries/pr-all/x.jsonl', 'stage5/recode-s107/br/x.html', 'stage5/recode-s78/prefill/x.json', 'stage5/briefs/x.md', 'stage5/nd/pages/x.html', 'stage0/raw/x.pdf', 'stage5/congress/inst/x.json', 'stage5/recode-s1250/x'): self.assertFalse(keep.search(n), n)

    def test_topics_that_name_what_may_go(self):
        """Everything stays unless it is an original, a raw download or a named list. (left out, stays, may go) for each topic."""
        T = {'s3-prep-abortion': (('stage0-kinds/cache/os-bills.tsv', 'stage5/step25/ls/vote/1.json', 'stage5/step25/os/ca.json', 'stage5/bills/os/AZ-HB-1.txt', 'stage0/supplement-1/sc-official.json', 'stage5/step31/votes.json'),
              ('stage5/search-18/pages/a.txt', 'stage5/search-18/w/a.json', 'stage5/search-18/bt/x.html', 'stage5/bills/texts/x.html', 'stage5/step48-six/pages/x.pdf', 'stage5/pages-opened-2026-12-27d/ak-sb271-bill.html', 'stage5/step37/sp/out/pages/x.html',
               'stage5/step41/t/evid.py', 'stage5/step28/codes-before/a.json', 'stage5/step40/acts.tsv', 'stage0/raw/x.pdf', 'stage5/step36/src/x.txt', 'stage5/roster.tsv'),
              ('stage5/search-18/html/00274da75601906f986a841f', 'stage5/search-19/robots/a.com', 'stage5/step44/pages/some-other.pdf', 'stage5/step42/t/hits.tsv', 'stage5/step34/src/x.pdf')),
             's3-prep-2020-presidential-election': (('stage5/state-scan/ids.txt', 'stage5/search-all/pages/414fc3c08cd4412fbbc81546'),
              ('stage5/search-all/pages/8a419510a6d46f56dac52108', 'stage5/e58/tool/pages/CREC-1.htm', 'stage5/winners-333/pages/a.txt', 'stage5/pages-opened-2026-12-26/a.pdf', 'stage5/e64/otr/a.wav', 'stage5/g3/leads-not-coded.tsv', 'stage5/e30/sen/a.json'),
              ('stage5/e58/gran/CREC-1.htm', 'stage5/e58/tool/pages/m.xml', 'stage5/g3/press-kelo.com.json', 'stage5/papers/raw/x.pdf', 'stage5/trackers/raw/abc')),
             's3-prep-ranked-choice-voting': (('stage0/raw/ds-rollcalls-worker1.json', 'stage5/gate-blanks/db-votes.json'),
              ('stage5/write-last/official/pages/x.html', 'stage5/write-gov/official/pages/x.txt', 'stage1/raw/docs/x.pdf', 'stage5/early/official/x.html', 'stage0/raw/local-governments.json', 'stage5/nostance/work/a.json'),
              ('stage5/write-gov/official/pages/x.html', 'stage5/write-package/linkcache/030483f9', 'stage5/write-words/raw/a.raw')),
             's3-prep-education-library-books': (('stage5/step25/os/votesource.json', 'stage5/people/votes-TN.json', 'stage5/states/store-build/instruments.json', 'stage5/step17w/t/fits17.bak/x.json', 'stage5/step13/c.json'),
              ('stage5/search-all/crec19/pages/CREC-1.htm', 'stage5/us/res/x.pdf', 'stage5/bills/ver/x.html', 'stage5/sponsor/raw/x', 'school-evidence/out/pages/pm/x.html', 'school-evidence/out/pages/mixed/x.txt', 'stage5/step29/before-write.json',
               'stage5/step17/pcodes/a.json', 'stage5/step26/undo-all.mts', 'stage5/pages-opened-2026-12-29/a.pdf', 'stage5/search-all/people-15.json'),
              ('stage5/search-all/crec/out/pages/CREC-1.xml', 'stage5/search-all/crec16/out/pages/CREC-1.htm', 'stage5/search-all/crec17/out/pages/CREC-1.htm', 'stage5/step26/before-write.json', 'school-evidence/out/pages/mixed/x.pdf')),
             's3-prep-homelessness-response': (('stage5/save28/ext/texts.tsv', 'stage5/save28/os/pr.zip', 'stage5/winners-333/ls/rc1.json', 'stage5/save36/acts-1.json', 'stage5/nothing/votes0.json'),
              ('stage5/save42/pages/bc-portal.html', 'stage5/save36/gov/x.pdf', 'stage5/save30/dl/x.pdf', 'stage5/save31/closed/x.html', 'stage5/save32/pages/x.html', 'stage5/opened-1228/x.html', 'stage5/save41/before.json', 'stage5/save24/bk25/n260/stage5/summaries/x/people.json', 'stage5/save24/off/pages/x.html', 'stage5/winners-333/pages/a.txt', 'stage5/save24/LEFT.json', 'stage5/save24/undo.mjs'),
              ('stage5/save24/bk7/new1/stage5/summaries/hr24-new1/after.json', 'stage5/save24/s1e/dumps/before-xx-blank0.json', 'stage5/save36/before-apply.json')),
             's3-prep-healthcare': (('stage5/write14/dump/x_bill.jsonl', 'forecast/votes.json', 'stage5/acts.tsv', 'stage5/member-ids.tsv', 'stage5/bill-list-before-step12.json', 'stage5/state-scan/matched.json', 'stage5/read/acts-st6.json', 'stage5/write8/dbvotes.json', 'stage5/write/tx-01/legiscan/a.json', 'stage5/write/us-09/legiscan-by-state-122614/a.json'),
              ('stage5/words/record/pages/CREC-x.htm', 'stage5/step7/units/federal/record/pages/CREC-x.xml', 'stage5/step7/units/federal/pages/a.txt', 'stage5/read/by-hand/x.pdf', 'stage5/step7/letters/pages/x.pdf', 'stage5/write/me-02/official/x.pdf', 'stage5/write8c/pages/x.html', 'stage5/write32/before.json', 'stage5/write/tx-01/recipe.json', 'stage5/codes/a.json', 'stage5/step7/units/lt/crawl.py'),
              ('stage5/step7/units/federal/named-elsewhere.json', 'stage5/step7/units/local-1/windows.json', 'stage5/step7/units/local-1/before30/found.json', 'stage5/step7/units/local-1/html/x.html', 'stage5/write31/before.json', 'stage5/write8/before-write-8b.json', 'stage5/write34/idx.json')),
             's3-prep-same-sex-marriage': (('bill-check-1/os/allbills.tsv', 'bill-check-1/votes.json', 'stage5/all/dump/pv.tsv', 'stage5/all/disc-texts/a.txt', 'stage5/place/v.json', 'stage5/acts.tsv', 'stage5/acts.before36.tsv', 'stage5/step17/before52/acts.tsv', 'stage5/write25/before.acts.tsv',
               'stage5/older/acts-9.tsv', 'stage5/step17/narrow/votes-CA.json', 'stage5/write/tx-01/legiscan/a.json', 'stage5/write/ex-st/legiscan-by-state/a.json'),
              ('stage5/search/units/federal/pages/a.txt', 'stage5/search/units/federal/record/pages/CREC-x.xml', 'stage5/words/record/out/pages/CREC-x.htm', 'stage5/search/units/federal/sites.json', 'stage5/search/units/placed/people.json', 'stage5/search/new_unit.py',
               'stage5/blind-check/run2/pack.py', 'stage5/opened-1231/vpap/refused/a.html', 'stage5/write/md-03/pdf/x.pdf', 'stage5/write16/official/o38/x.html', 'stage5/step34b/snap-before.json', 'stage5/step17/narrow/hold-people.tsv', 'bill-check-1/bills.tsv',
               'stage5/step17/none34/stage5/codes/a.json', 'stage5/step17/undo-all.mts', 'stage5/codes/a.json', 'stage5/step17/me/cache/039c28736fe6e7da2e1fea15'),
              ('stage5/search/units/federal/html/x.html', 'stage5/search/units/local-1/windows.json', 'stage5/search/saved/named-fed.json', 'stage5/search/saved/hits-fed.tsv', 'stage5/step17/none/store/findings/a.json', 'stage5/step17/before-write.json', 'stage5/step42/after-write.json')),
             's3-prep-campaign-finance': (('forecast/votes.json', 'stage5/acts-before-step49.tsv', 'stage5/member-ids.tsv', 'stage5/state-scan/broad.jsonl', 'stage5/fed-scan/pool.json', 'stage5/step62/os/extracts/2026-11/dc/personvote.tsv', 'stage5/place/all-acts-before-step27.json',
               'stage5/read13/extra-acts.json', 'stage5/step22/db-acts.tsv', 'stage5/write29/pubinfo/2013/BILL_DETAIL_VOTE_TBL.dat', 'stage5/vague2/need.json', 'stage5/step59/acts.json', 'stage5/write/ex-w1/bill-votes.json', 'stage5/write/tx-01/legiscan/a.json', 'stage5/step68/os-work/supplements/a.json',
               'stage5/write/co-01/official-records.json'),
              ('stage5/step21/search/units/so2/pages/a.txt', 'stage5/step21/search/units/federal/record/pages/CREC-x.xml', 'stage5/words/record/pages/CREC-2017-03-24-pt1-PgH2393.htm', 'stage5/opened-0101/ksat-carr.html', 'stage5/write/ma-01/official/x.pdf', 'stage5/step62/pages/a.pdf', 'stage5/codes/a.json',
               'stage5/step66/asked.jsonl', 'stage5/read13/os-sessions.tsv', 'stage5/council34/rolls-ocr/a.png', 'stage5/step23c/snap-before.json', 'stage4-r5/build.py', 'ladder/test-S26/prompt.md', 'stage5/step21/search/letters/pages/x.pdf', 'stage5/place/placements.tsv'),
              ('stage5/step21/search/saved/named-nat.json', 'stage5/step21/search/saved/before37/near-nat.json', 'stage5/step21/search/units/so2/named-opened.json', 'stage5/step21/search/units/so2/pages/a.txt.over-limit', 'stage5/step21/search/units/so2/html/x.html', 'stage5/step22/saved-page-hits.tsv',
               'stage5/step23b/hits1.tsv.nobody.tsv', 'stage5/words2/windows-store.json', 'stage5/step56/crec/CREC-x.xml'))}
        for t, (left, stay, go) in T.items():
            out, keep = c.rules(t)
            for n in left: self.assertTrue(out.search(n), n)
            for n in stay: self.assertTrue(keep.search(n) and not out.search(n), n)
            for n in go: self.assertFalse(keep.search(n) or out.search(n), n)
        self.assertFalse(c.rules('some-other-topic')[1].search('stage5/w/a.json'))   # a topic without a list keeps the old rule


if __name__ == '__main__': unittest.main()
