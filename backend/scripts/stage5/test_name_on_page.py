"""pytest for name_on_page.py: the two pages of 2026-12-28 on which another person's words were filed for one of our people."""
import name_on_page as n

SMITH = 'Candidates for school board. Sarah E. Smith: My view is that book-banning at any public library is wrong. It cuts off access.'
SEATTLE = ('City Council Position 8 Alexis Mercedes Rinck (incumbent) Rachael Savage What would you do? ' + 'I will take a strong stance against book bans. '
           + 'Is there anything else? ' + 'My local library was my safe place growing up. ' * 12 + '(Did not respond) City Council Position 9 Sara Nelson Dionne Foster What books?')


def test_a_shared_surname_is_not_the_person():
    assert n.check('Katrina Smith', 'My view is that book-banning at any public library is wrong.', SMITH) == ('NOT ON PAGE', 'e 1x')


def test_the_person_who_does_speak_passes():
    assert n.check('Sarah Smith', 'My view is that book-banning at any public library is wrong.', SMITH)[0] is None


def test_the_answer_above_the_name_belongs_to_the_candidate_before():
    assert n.check('Dionne Foster', 'I will take a strong stance against book bans.', SEATTLE)[0] == 'ONLY BELOW'
    assert n.check('Alexis Mercedes Rinck', 'I will take a strong stance against book bans.', SEATTLE)[0] is None


def test_a_news_story_may_print_the_name_just_after_the_words():
    assert n.check('Connie Chan', 'we must move to preserve free access', 'At a time of book bans “we must move to preserve free access,” said Supervisor Connie Chan.')[0] is None


def test_accents_suffixes_and_nicknames_in_quotes():
    assert n.check('José "Chito" Vela', 'I love books', 'Jose Vela: I love books')[0] is None
    assert n.check('Thomas Hartnett, Jr.', 'I love books', 'Hartnett, Thomas. I love books')[0] is None


def test_a_passage_that_is_not_in_the_file_is_never_a_pass():
    assert n.check('Connie Chan', 'words from another page', 'Connie Chan said hello')[0] == 'NO QUOTE'
    assert n.check('Connie Chan', '', 'Connie Chan said hello')[0] == 'NO QUOTE'


def test_the_question_a_guide_repeats_does_not_hide_the_answer():
    guide = 'Ann Bell Should books be limited? Yes. ' + 'More words here. ' * 60 + 'Mamie Locke, 69 Should books be limited? No. Allow librarians to do their jobs.'
    assert n.check('Mamie E. Locke', 'Should books be limited? No. Allow librarians to do their jobs.', guide)[0] is None
