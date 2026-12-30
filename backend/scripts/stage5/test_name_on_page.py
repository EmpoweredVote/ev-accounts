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


RECORD = ("[[Page S2197]] Mr. SCHUMER. Very soon, Mr. President, AI will reshape life. I yield the floor.\n The ACTING PRESIDENT pro tempore. The majority "
          "whip.\n Mr. DURBIN. Mr. President, I want to follow the remarks of the majority leader. These book bans are\n\n[[Page S2199]]\n\nan affront. "
          "Ms. GARCIA of Texas. Mr. Speaker, we must put books over bans. Mr. McCONNELL. I object to the bill.")


def test_the_record_words_of_the_next_speaker_are_not_this_persons():
    words = 'These book bans are an affront.'
    assert n.record_speaker('Chuck Schumer', words, RECORD) == ('WRONG SPEAKER', 'DURBIN')
    assert n.record_speaker('Richard Durbin', words, RECORD)[0] is None
    assert n.record_speaker('Chuck Schumer', 'AI will reshape life.', RECORD)[0] is None


def test_the_record_prints_a_state_and_mixed_case_names():
    assert n.record_speaker('Sylvia Garcia', 'we must put books over bans', RECORD)[0] is None
    assert n.record_speaker('Mitch McConnell', 'I object to the bill.', RECORD)[0] is None
    assert n.record_speaker('Sylvia Garcia', 'I object to the bill.', RECORD) == ('WRONG SPEAKER', 'McCONNELL')
    assert n.record_speaker('Jenniffer González-Colón', 'secure our borders', 'Mr. KATKO. I yield. Miss GONZÁLEZ-COLÓN of Puerto Rico. Let us secure our borders.')[0] is None
    assert n.record_speaker('Sylvia Garcia', 'words that are not there', RECORD)[0] == 'NO QUOTE'


def test_main_uses_the_speaker_check_on_a_record_page(tmp_path, capsys):
    import json
    page = tmp_path / 'p.htm'; page.write_text(RECORD); quotes = tmp_path / 'q.json'
    quotes.write_text(json.dumps([{'name': 'Chuck Schumer', 'passage': 'These book bans are an affront.', 'file': str(page), 'url': 'https://www.govinfo.gov/content/pkg/CREC-2023-06-22/html/x.htm'}]))
    assert n.main([str(quotes)]) == 1
    assert 'WRONG SPEAKER\tChuck Schumer\tDURBIN' in capsys.readouterr().out


# homelessness-response, 2026-12-28: four of 95 cited quotes were another candidate's, with the right full name on the page
GUIDE = "Shannon Bird's Response In the legislature I increased funding for homelessness services. Manny Rutinel's Response Our diversity is our strength. Shannon Bird's Response More."
FORMS = ('Three vie, among them Jack Tibbetts. Nicole De Graff Party: Republican Age: 52 I would support real solutions for affordable housing. '
         'Jack Tibbetts Party: Republican Age: 36 Stop new taxes.')
COLUMNS = ('Kori Rodley is a life-long                      Occupation: Director,\n'
           'old Calvin. They are expecting their second               prevent homelessness. Provide shelter for unhoused\n'
           'grandchild in late October of 2020.                       residents.\n')


def test_an_answer_under_another_candidates_heading():
    q = 'I increased funding for homelessness services.'
    assert n.check('Manny Rutinel', q, GUIDE) == ('OTHER SECTION', "Shannon Bird's Response")
    assert n.check('Shannon Bird', q, GUIDE)[0] is None
    assert n.check('Manny Rutinel', 'Our diversity is our strength.', GUIDE)[0] is None
    q = 'I would support real solutions for affordable housing.'
    assert n.check('Jack Tibbetts', q, FORMS)[0] == 'OTHER SECTION'
    assert n.check('Nicole De Graff', q, FORMS)[0] is None


def test_one_form_of_one_person_has_no_other_section():
    assert n.check('Will Mbah', 'Shelter alone is not enough.', 'Candidate: Will Mbah Office Sought: House Party: Democrat Shelter alone is not enough.')[0] is None


def test_two_columns_side_by_side_must_be_looked_at():
    assert n.check('Kori Rodley', 'prevent homelessness. Provide shelter for unhoused', COLUMNS)[0] == 'TWO COLUMNS'
    assert n.check('Kori Rodley', 'I back shelters for all.', 'Kori Rodley\nI back shelters for all.\n')[0] is None


def test_a_web_form_or_a_page_saved_on_one_line_is_not_a_second_candidate():
    page = 'Ann Bell for House. We need more shelters. Name: Email: Name: Phone: ' + 'word ' * 60 + '   Skip to main content of page'
    assert n.check('Ann Bell', 'We need more shelters.', page)[0] is None
    assert n.check('Ann Bell', 'We need more shelters.', 'Name: Email Name: Email ' + page)[0] is None


POST = ("Leave the Safety On: Implementing Universal Background Checks in Georgia State Representative District 122 Menu About Capitol Corner Donate Leave the Safety On "
        "Posted October 24, 2025 By Addison Denney Capitol Corner Tagged Civil Rights There is one thing in Georgia. The time for gun control is now. "
        "Addison Denney is a second-year at the University of Georgia. ©2026 Spencer Frye State House 122.")


def test_a_post_by_another_author_on_the_persons_own_site():
    words, own = 'The time for gun control is now.', 'https://www.spencerfrye.com/?p=3733'
    assert n.check('Spencer Frye', words, POST, own) == ('OTHER AUTHOR', 'Addison Denney Capitol Corner')
    assert n.check('Spencer Frye', words, POST.replace('By Addison Denney', 'By Spencer Frye'), own)[0] is None
    assert n.check('Spencer Frye', words, POST.replace('By Addison Denney', 'By Campaign Staff'), own)[0] is None


def test_a_reporters_name_on_a_news_page_is_not_another_author():
    story = 'Posted May 3, 2025 By Ann Bell. “I love books,” said Spencer Frye.'
    assert n.check('Spencer Frye', 'I love books', story, 'https://www.example-news.com/frye')[0] is None
    assert not n.own_site('Spencer Frye', 'https://www.example-news.com/spencer-frye')
    assert n.own_site('Ravi Simon', 'https://simonforrep.com/issues') and not n.own_site('Jo Lee', 'https://leesburgtoday.com/a')


def test_a_date_and_a_small_by_in_running_text_is_no_author_line():
    letter = 'Dear Chairman: the Complaint filed on March 10, 2021, by Representative Ann Bell makes a claim. My objections were based on the Constitution.'
    assert n.check('Spencer Frye', 'My objections were based on the Constitution.', letter + ' Spencer Frye', 'https://frye.house.gov/a')[0] is None
