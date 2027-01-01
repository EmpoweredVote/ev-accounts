"""pytest for missed_sponsors.py: sponsors our act list had missed stood in line to be explained as "no answer"."""
import json
import missed_sponsors as m

HB = dict(politician_id='p1', full_name='Heather Bagnall', level='state', state='MD')
JG = dict(politician_id='p2', full_name='Johnny Garcia', level='federal', state='TX')
BY = m.surname_index([HB, JG, dict(politician_id='p3', full_name='Cassandra Garcia Hernandez', level='state', state='TX')])


def ids(*a, **k):
    return [p['politician_id'] for p, _ in m.missed(*a, **k)]


def test_a_surname_that_grew_a_second_word_is_found():   # the real fault
    assert ids('MD-HB-1283-2024', ['Heather Bagnall Tudball'], BY, set()) == ['p1']


def test_an_act_on_file_or_an_answer_clears_the_person():
    assert ids('B', ['Heather Bagnall'], BY, {('p1', 'B')}) == []
    assert ids('B', ['Heather Bagnall'], BY, {('p1', 'another')}) == ['p1']
    assert ids('B', ['Heather Bagnall'], BY, set(), {'p1'}) == []


def test_another_first_letter_is_another_person_and_a_namesake_stays_a_lead():
    assert ids('B', ['Ana Garcia'], BY, set()) == []
    assert ids('B', ['Josey Garcia'], BY, set()) == ['p2'], 'printed for a person to settle, never dropped in silence'


def test_one_bill_in_two_spellings():
    assert m.key('HB0055') == m.key('H55') and m.key('SB55') != m.key('H55') and m.key('HR55') != m.key('H55')


def run(t, sponsors, year=2024, history=()):
    (t / 'ds/MD-900001/MD/s/bill').mkdir(parents=True, exist_ok=True)
    (t / 'ds/MD-900001/MD/s/bill/HB1283.json').write_text(json.dumps({'bill': {'title': 'x', 'session': {'year_start': year, 'year_end': year}, 'history': list(history), 'sponsors': [{'name': s} for s in sponsors]}}))
    (t / 'bill-table-md.json').write_text(json.dumps({'bills': {'MD-HB-1283-2024': {'rung': 2}, 'MD-HB-9-2024': {'rung': None}}}))
    (t / 'acts.tsv').write_text('politician_id\tbill\n')
    (t / 'roster.tsv').write_text('politician_id\tfull_name\tlevel\tstate\np1\tHeather Bagnall\tstate\tMD\n')
    return m.main(['--tables', str(t / 'bill-table-??.json'), '--acts', str(t / 'acts.tsv'), '--roster', str(t / 'roster.tsv'), '--ds', str(t / 'ds'), '--out', str(t / 'o.tsv')])


def test_exit_codes(tmp_path, capsys):
    assert run(tmp_path, ['Heather Bagnall Tudball']) == 1 and 'Bagnall' in (tmp_path / 'o.tsv').read_text()
    assert run(tmp_path, ['Somebody Else']) == 0
    assert run(tmp_path, ['Heather Bagnall'], year=2019) == 2, 'another session of the same number is not a pass'
    assert 'NOT READ' in capsys.readouterr().out


def test_next_years_bill_of_the_same_number_is_left_out():   # Kentucky HB 130 of 2022 stood in for HB 130 of 2021
    a, b = ({'session': {'year_start': y, 'year_end': y}, 'history': []} for y in (2021, 2022))
    assert (m.fit(2021, a), m.fit(2021, b), m.fit(2019, a)) == (2, 1, 0)


LONG = 'An Act to ensure legal parentage equality'


def twin_run(t, title, table_extra=None):   # S 947 stood unsorted beside its House bill of the same title (same-sex-marriage step 42)
    d = t / 'ds/MD-900001/MD/s/bill'
    d.mkdir(parents=True, exist_ok=True)
    for n, ti, sp in (('HB1283', LONG, 'Somebody Else'), ('SB947', title, 'Heather Bagnall')):
        (d / f'{n}.json').write_text(json.dumps({'bill': {'bill_number': n, 'title': ti, 'session': {'year_start': 2024, 'year_end': 2024}, 'history': [], 'sponsors': [{'name': sp}]}}))
    (t / 'bill-table-md.json').write_text(json.dumps({'bills': {'MD-HB-1283-2024': {'rung': 2}, **(table_extra or {})}}))
    (t / 'acts.tsv').write_text('politician_id\tbill\n')
    (t / 'roster.tsv').write_text('politician_id\tfull_name\tlevel\tstate\np1\tHeather Bagnall\tstate\tMD\n')
    return m.main(['--tables', str(t / 'bill-table-??.json'), '--acts', str(t / 'acts.tsv'), '--roster', str(t / 'roster.tsv'), '--ds', str(t / 'ds'), '--out', str(t / 'o.tsv'), '--twins', str(t / 'tw.tsv')])


def test_a_bill_of_the_same_title_that_nobody_sorted_is_a_lead(tmp_path, capsys):
    assert twin_run(tmp_path, LONG.upper() + '.') == 1
    row = (tmp_path / 'tw.tsv').read_text().splitlines()[1]
    assert 'MD-SB-947-2024' in row and 'MD-HB-1283-2024' in row and 'Heather Bagnall' in row
    assert '1 unsorted' in capsys.readouterr().out


def test_another_title_or_a_sorted_bill_is_no_twin(tmp_path):
    assert twin_run(tmp_path, 'An Act about something else entirely, at length') == 0
    assert twin_run(tmp_path, LONG, {'MD-SB-947-2024': {'rung': None}}) == 0, 'already read and sorted as placing nobody'


def hist(*lines):
    return [{'date': f'2023-11-{i + 1:02d}', 'action': a} for i, a in enumerate(lines)]


def test_a_name_added_after_filing_stands_only_in_the_bill_history(tmp_path):   # Wisconsin AB 657 of 2023 (school library books step 32)
    assert m.added(hist('Introduced by Representatives Clancy and Hong', 'Representative Billings added as a coauthor')) == ['Billings']
    assert m.added(hist('Representatives Moed, Candelaria Reardon and Smith, V. added as coauthors', 'Senators R. Young and Brown, C. added as cosponsors.')) == ['Moed', 'Reardon', 'V. Smith', 'R. Young', 'C. Brown']
    assert m.added(hist('Senator Lassa added as a coauthor', 'Senator Lassa withdrawn as a coauthor')) == [], 'a name taken off again is no sponsor'
    assert m.added(hist('Representative Brown, T. added as coauthor', 'Representative Brown, T. removed as coauthor', 'Representative Brown, T. added as coauthor')) == ['T. Brown']
    assert m.added(hist('Representatives Miller D, Baird J and T. Brown added as coauthors')) == ['D. Miller', 'J. Baird', 'T. Brown'], 'a lone letter is never a surname'
    assert m.added(hist('Amendment 1 added', 'Read first time and referred')) == [] == m.added([])
    assert run(tmp_path, ['Somebody Else'], history=hist('Representative Bagnall added as a cosponsor')) == 1
    assert 'Bagnall' in (tmp_path / 'o.tsv').read_text()


def test_names_added_later_in_each_states_own_words():
    """Real history lines. Step 33 of education-library-books: read for Wisconsin's wording only, the tool saw none of these."""
    assert m.added(hist('Cosponsors: Representatives Teshka J, McGuire J, Speedy')) == ['J. Teshka', 'J. McGuire', 'Speedy']   # Indiana SB 12 of 2023
    assert m.added(hist('Coauthored by Representatives King and Carbaugh')) == ['King', 'Carbaugh']
    assert m.added(hist('Senator Kruse added as second author', 'Senator Freeman added as third author')) == ['Kruse', 'Freeman']
    assert m.added(hist('Author added Lee, F.')) == ['F. Lee']   # Minnesota
    assert m.added(hist('Added Chief Co-Sponsor Rep. Maura Hirschauer', 'Added Co-Sponsor Rep. Sonya M. Harper', 'Added Co-Sponsor Rep. Carol Ammons', 'Removed Co-Sponsor Rep. Carol Ammons')) == ['Maura Hirschauer', 'Sonya M. Harper']   # Illinois prints full names
    assert m.added(hist('Author added Berg; Hanson, J.; Hollins and Freiberg')) == ['Berg', 'J. Hanson', 'Hollins', 'Freiberg']
    assert m.added(hist('Member(s) request name added as sponsor: Taylor, S.Jones, M.M.Smith')) == ['Taylor', 'S. Jones', 'M. Smith']   # South Carolina


def test_a_name_taken_off_again_is_gone_in_the_new_wordings_too():
    assert m.added(hist('Senator Kruse added as second author', 'Senator Kruse removed as second author')) == []
    assert m.added(hist('Member(s) request name added as sponsor: Yow, Hager', 'Member(s) request name removed as sponsor: Yow')) == ['Hager']


def test_lines_that_are_about_sponsors_but_name_nobody_give_no_name():
    lines = hist('Sponsor(s) Added.', 'Additional sponsor(s) authorized', 'Withdrawn by Sponsor', 'Stricken at request of Patron in Courts of Justice (14-Y 0-N)')
    assert m.added(lines) == []
    assert m.nameless(lines) == 2, 'Tennessee and Texas say that names were added, and not whose: the tool must say it could not read them'


def test_a_bill_read_from_the_neighbouring_session_is_said(tmp_path):
    """Washington: the 2023-24 session was not on disk, and the same number of 2025-26 gave sponsors of another bill."""
    import os
    d = tmp_path / 'WA-1' / 'WA' / '2025-2026_Regular_Session' / 'bill'; os.makedirs(d)
    (d / 'HB1000.json').write_text(json.dumps({'bill': dict(title='Another bill', session=dict(year_start=2025, year_end=2026), sponsors=[dict(name='Heather Bagnall')], history=[dict(date='2024-12-20', action='Prefiled')])}))
    rows, read, near = m.scan('WA', ['WA-HB-1000-2024'], BY, set(), set(), str(tmp_path))
    assert [r[1] for r in rows] == ['p1'] and near == {'WA-HB-1000-2024': '2025-2026'}


def test_bills_whose_history_names_nobody_are_printed(tmp_path, capsys):
    assert run(tmp_path, ['Somebody Else'], history=hist('Sponsor(s) Added.')) in (0, 1)
    assert 'NAMES NOT PRINTED: the history of 1 bills' in capsys.readouterr().out


def test_a_bill_of_congress_is_not_read_from_the_resolution_of_the_same_number(tmp_path):
    """LegiScan files H.R. 863 as HB863 and H.Res. 863 as HR863: three members were leads on a book bill for an impeachment."""
    import os
    d = tmp_path / 'US-1' / 'US' / '2023-2024_118th_Congress' / 'bill'; os.makedirs(d)
    for n, t, who in (('HR863', 'Impeaching a secretary', 'Johnny Garcia'), ('HB863', 'A bill on school books', 'Heather Bagnall')):
        (d / f'{n}.json').write_text(json.dumps({'bill': dict(title=t, session=dict(year_start=2023, year_end=2024), sponsors=[dict(name=who)], history=[])}))
    assert [(r[1], r[5]) for r in m.scan('US', ['US-HR-863-2023'], BY, set(), set(), str(tmp_path))[0]] == [('p1', 'A bill on school books')]
    assert [(r[1], r[5]) for r in m.scan('US', ['US-HRES-863-2023'], BY, set(), set(), str(tmp_path))[0]] == [('p2', 'Impeaching a secretary')]
