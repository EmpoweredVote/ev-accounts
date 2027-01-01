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


GA = bill('enrolled', ('2021-03-08', 'GA Senate', 'Passage By Substitute'), ('2022-03-25', 'GA House', 'Passage'), ('2022-03-30', 'GA Senate', 'Agree To House Substitute'))


def test_a_person_who_voted_only_the_first_time_is_listed():
    assert v.earlier_only(GA, {'a': {'2021-03-08'}, 'b': {'2021-03-08', '2022-03-30'}, 'c': {'2022-03-25'}, 'd': {'2022-03-30'}}) == [('GA Senate', '2021-03-08', '2022-03-30', ['a'])]


def test_two_readings_in_one_chamber_are_the_same_text_for_this_check():
    b = bill('enrolled', ('2023-02-08', 'SC House', '2nd reading'), ('2023-02-09', 'SC House', '3rd reading'), ('2023-05-01', 'SC Senate', '3rd reading'))
    assert v.earlier_only(b, {'a': {'2023-02-08'}}) == []


# Nevada prints the version beside each vote. AB 291 of 2019: the court orders came in the 2nd Reprint, after the Assembly's only named vote,
# and 11 explanations gave them to Assembly members. The bill's text was on file as "other", so nothing was listed (late additions step 34, 2026-12-31).
NV = [('2019-04-23', 'NV House', 'House Assembly final passage (1st Reprint) passed'), ('2019-05-29', 'NV Senate', 'Senate Senate final passage (2nd Reprint) passed')]


def test_a_printed_earlier_version_is_flagged_whatever_the_text_on_file_is_called():
    assert v.moved(bill('other', *NV)) == [('NV House', '2019-04-23', '2019-05-29', 'amended')]


def test_the_same_printed_version_in_both_chambers_is_not_a_change():
    b = bill('enrolled', ('2025-05-26', 'NV House', 'final passage (1st Reprint) passed'), ('2025-05-30', 'NV Senate', 'final passage (1st Reprint) passed'))
    assert v.moved(b) == []


def test_as_introduced_comes_before_the_first_reprint():
    b = bill('other', ('2017-04-01', 'NV Senate', 'final passage (As Introduced) passed'), ('2017-05-01', 'NV House', 'final passage (1st Reprint) passed'))
    assert v.moved(b) == [('NV Senate', '2017-04-01', '2017-05-01', 'amended')]


def test_a_chamber_that_votes_again_on_the_later_version_is_not_flagged():
    assert v.moved(bill('other', *NV, ('2019-06-01', 'NV House', 'concurrence (2nd Reprint) passed'))) == []
