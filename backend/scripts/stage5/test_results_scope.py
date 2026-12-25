"""results_scope.py: only a result of 'won' makes a new winner.  Run: python3 -I scripts/stage5/test_results_scope.py"""
import json, os, subprocess, sys, tempfile, unittest

TOOL = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'results_scope.py')
COLS = ['politician_id', 'full_name', 'office_id', 'level', 'state', 'scope', 'leaving', 'race_ids', 'office']


def run(result):
    with tempfile.TemporaryDirectory() as d:
        row = lambda pid, name, res: dict(election='2026 General', race_id='r1', office_id='o1', position_name='House 12', district_type='STATE_LOWER',
                                          politician_id=pid, full_name=name, result=res, result_certainty=None, candidate_status='active')
        json.dump([row('new', 'New Person', result), row('old', 'Old Member', 'lost')], open(f'{d}/c.json', 'w'))
        json.dump([dict(office_id='o1', district_id='d1', district_type='STATE_LOWER')], open(f'{d}/o.json', 'w'))
        open(f'{d}/r.tsv', 'w').write('\t'.join(COLS) + '\n' + '\t'.join(['old', 'Old Member', 'o1', 'state', 'WA', 'sitting', 'no', '', 'Representative']) + '\n')
        p = subprocess.run([sys.executable, '-I', TOOL, '--state', 'WA', '--roster', f'{d}/r.tsv', '--cands', f'{d}/c.json', '--offices', f'{d}/o.json',
                            '--out', f'{d}/out', '--batches', f'{d}/b'], capture_output=True, text=True)
        read = lambda n: open(f'{d}/out/{n}').read().split() if os.path.exists(f'{d}/out/{n}') else None
        return p, read('keep-ids.txt'), read('close-ids.txt')


class NewWinner(unittest.TestCase):
    def test_won_is_kept(self):
        p, keep, close = run('won'); self.assertEqual((p.returncode, keep, close), (0, ['new'], []), p.stderr)

    def test_a_primary_result_or_none_is_not_a_win(self):
        for res in ('advanced', None):
            p, keep, close = run(res); self.assertEqual((p.returncode, keep, close), (0, [], ['new']), f'{res}: {p.stderr[-300:]}')


def come_back(old_rows):
    """The come-back list for one sitting member ('old') with the given candidate rows: (seat, position, district type, result)."""
    with tempfile.TemporaryDirectory() as d:
        json.dump([dict(election='2026 General', race_id=f'r{o}', office_id=o, position_name=pos, district_type=dt, politician_id=pid, full_name=n, result=res,
                        result_certainty=None, candidate_status='active') for o, pos, dt, pid, n, res in old_rows], open(f'{d}/c.json', 'w'))
        json.dump([dict(office_id=o, district_id='d' + o, district_type=dt) for o, dt in (('o1', 'STATE_LOWER'), ('o2', 'NATIONAL_LOWER'))], open(f'{d}/o.json', 'w'))
        open(f'{d}/r.tsv', 'w').write('\t'.join(COLS) + '\n' + '\t'.join(['old', 'Old Member', 'o1', 'state', 'WA', 'sitting', 'no', '', 'Representative']) + '\n')
        p = subprocess.run([sys.executable, '-I', TOOL, '--state', 'WA', '--roster', f'{d}/r.tsv', '--cands', f'{d}/c.json', '--offices', f'{d}/o.json',
                            '--out', f'{d}/out', '--batches', f'{d}/b'], capture_output=True, text=True)
        f = f'{d}/out/come-back.tsv'
        return p, [l.split('\t')[0] + ':' + l.split('\t')[2] for l in open(f).read().split('\n')[1:] if l] if os.path.exists(f) else None


class ComeBack(unittest.TestCase):
    """fossil-fuels step 26: 10 state officials who won a federal seat and the members in uncalled races were coded by nobody."""
    OPEN = ('o1', 'House 12', 'STATE_LOWER', 'x', 'Someone Else', 'won')

    def test_a_member_who_won_a_federal_seat_is_listed(self):
        p, got = come_back([self.OPEN, ('o2', 'U.S. House 3', 'NATIONAL_LOWER', 'old', 'Old Member', 'won')])
        self.assertEqual(got, ['old:won federal seat'], p.stderr[-300:]); self.assertIn('COME BACK', p.stdout)

    def test_a_member_in_an_uncalled_race_is_listed(self):
        p, got = come_back([('o1', 'House 12', 'STATE_LOWER', 'old', 'Old Member', None)]); self.assertEqual(got, ['old:race not called'], p.stderr[-300:])

    def test_a_member_who_lost_is_not(self):
        p, got = come_back([('o1', 'House 12', 'STATE_LOWER', 'old', 'Old Member', 'lost')]); self.assertEqual(got, [], p.stderr[-300:])


if __name__ == '__main__': unittest.main()
