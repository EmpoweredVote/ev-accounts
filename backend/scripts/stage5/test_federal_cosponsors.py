"""python3 -m unittest scripts/stage5/test_federal_cosponsors.py (from backend/)"""
import os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from federal_cosponsors import api_path, missing

REC = dict(introduced='2015-02-12', sponsors=[{'bioguideId': 'A1'}], cosponsors=[
    {'bioguideId': 'B2', 'sponsorshipDate': '2015-02-12'}, {'bioguideId': 'C3', 'sponsorshipDate': '2015-07-07'},
    {'bioguideId': 'D4', 'sponsorshipDate': '2015-03-01', 'sponsorshipWithdrawnDate': '2015-04-01'}, {'bioguideId': 'Z9', 'sponsorshipDate': '2015-03-01'}])
BY = {'A1': ['a'], 'B2': ['b'], 'C3': ['c'], 'D4': ['d']}
B = 'US-HJRES-32-2015'


class T(unittest.TestCase):
    def test_path_uses_the_congress_of_both_years(self):
        self.assertEqual([api_path(x) for x in ('US-HR-5-2019', 'US-HR-7209-2020', B, 'US-S-5-2023')], ['116/hr/5', '116/hr/7209', '114/hjres/32', '118/s/5'])
        self.assertRaises(ValueError, api_path, 'TX-HB-5-2019')

    def test_a_partly_filled_list_is_reported(self):   # the real fault: we held one name of a bill and took the list for whole
        self.assertEqual(missing(B, REC, BY, {('a', B)}), [('b', B, '2015-02-12'), ('c', B, '2015-07-07')])

    def test_lead_sponsor_gets_the_filing_date(self):
        self.assertIn(('a', B, '2015-02-12'), missing(B, REC, BY, set()))

    def test_withdrawn_and_unknown_people_are_left_out(self):
        self.assertFalse({'d'} & {r[0] for r in missing(B, REC, BY, set())}); self.assertEqual(len(missing(B, REC, BY, set())), 3)

    def test_same_bill_number_of_another_year_does_not_count_as_held(self):
        self.assertEqual(len(missing(B, REC, BY, {('b', 'US-HJRES-32-2017')})), 3)


if __name__ == '__main__': unittest.main()
