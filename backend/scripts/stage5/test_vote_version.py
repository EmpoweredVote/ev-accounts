"""pytest for vote_version.py: the South Dakota House voted on HB 1239 (2025) before the Senate replaced the whole text."""
import vote_version as v


def bill(version, *votes): return {'version': version, 'votes': [{'date': d, 'body': b, 'motion': m} for d, b, m in votes]}


SD = [('2025-02-20', 'SD House', 'Do Pass'), ('2025-03-10', 'SD Senate', 'Motion to amend'), ('2025-03-10', 'SD Senate', 'Do Pass Amended')]


def test_a_vote_before_the_other_chamber_amended_is_flagged():
    assert v.moved(bill('enrolled', *SD)) == [('SD House', '2025-02-20', '2025-03-10', 'amended')]


def test_a_later_vote_of_the_same_chamber_on_the_final_text_clears_it():
    assert v.moved(bill('enrolled', *SD, ('2025-03-11', 'SD House', 'Concur'))) == []


def test_the_introduced_text_on_file_is_not_flagged():
    assert v.moved(bill('introduced', *SD)) == []


def test_as_amended_by_the_senate_in_the_first_chambers_own_vote_is_not_an_amendment_vote():
    assert v.moved(bill('enrolled', ('2024-02-10', 'WA House', '3rd Reading & Final Passage'), ('2024-03-05', 'WA House', 'Final Passage as Amended by the Senate'))) == []


def test_two_chambers_and_no_amendment_vote_on_file_is_only_a_possible_change():
    b = bill('enrolled', ('2025-04-10', 'TN House', 'Passage'), ('2025-04-20', 'TN Senate', 'Passage'))
    assert v.moved(b) == [('TN House', '2025-04-10', '2025-04-20', 'possible')]


def test_a_single_chamber_is_never_flagged():
    assert v.moved(bill('enrolled', SD[0])) == []
