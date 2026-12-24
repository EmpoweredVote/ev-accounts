import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import same_day_votes as s


def v(i, yea, nay, desc, date='2017-04-24', chamber='H'):
    return dict(roll_call_id=i, date=date, chamber=chamber, yea=yea, nay=nay, desc=desc)


class SameDay(unittest.TestCase):
    def test_same_label_other_tally_is_listed(self):  # MO HB 194: previous question stored as passage
        r = s.doubtful({630177: 'MO'}, [v(630176, 117, 40, 'House: HB 194 HBs FOR THIRD READING'), v(630177, 110, 45, 'House: HB 194 HBs FOR THIRD READING')])
        self.assertEqual([(a['roll_call_id'], [o['roll_call_id'] for o in b]) for a, b in r], [(630177, [630176])])

    def test_numbered_labels_count_as_the_same(self):  # GA SB 98: "House Vote #794" was an amendment
        self.assertEqual(len(s.doubtful({2: 'GA'}, [v(1, 105, 64, 'House Vote #795'), v(2, 98, 67, 'House Vote #794')])), 1)

    def test_not_listed(self):
        ours = v(2, 121, 70, 'House Floor: SB 3, FP')
        for other in (v(1, 21, 14, 'Appropriations: Re-report'), v(1, 90, 9, ours['desc'], date='2017-04-25'),
                      v(1, 90, 9, ours['desc'], chamber='S'), v(1, 121, 70, ours['desc'])):
            self.assertEqual(s.doubtful({2: 'PA'}, [other, ours]), [])
        self.assertEqual(len(s.doubtful({2: 'PA'}, [v(1, 21, 14, 'Appropriations'), ours], every=True)), 1)

    def test_whole_run_and_nothing_to_compare(self):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(d + '/store/instruments/state-mo'); os.makedirs(d + '/ds/MO/vote'); os.makedirs(d + '/ds/MO/bill')
            put = lambda p, o: json.dump(o, open(d + p, 'w'))
            put('/store/instruments/state-mo/X.json', dict(id='X', votes=[dict(note='LegiScan roll call 2 (dataset on disk)')]))
            a = ['--store', d + '/store', '--datasets', d + '/ds']
            self.assertEqual(s.main(a), 3)
            put('/ds/MO/vote/2.json', dict(roll_call=dict(bill_id=9)))
            put('/ds/MO/bill/HB1.json', dict(bill=dict(bill_id=9, votes=[v(1, 117, 40, 'T'), v(2, 110, 45, 'T')])))
            self.assertEqual(s.main(a), 1)


if __name__ == '__main__':
    unittest.main()
