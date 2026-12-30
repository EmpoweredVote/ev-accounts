"""pytest for earlier_offices.py: acts from an earlier office are found, namesakes are not. Fixtures only."""
import csv, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from earlier_offices import blind, missing, words

PEOPLE = {'p1': 'Robert F. Onder, Jr.', 'p2': 'Mary E. Miller', 'p3': 'Robert Garcia', 'p4': 'W. Gregory Steube'}
HOMES = {'p1': {'MO'}, 'p2': {'IL'}, 'p3': {'CA'}, 'p4': {'FL'}}


def bill(*members, sponsors=()):
    return {'sponsors': list(sponsors), 'votes': [{'date': '2021-04-20', 'motion': 'Third read', 'yes': 20, 'no': 9, 'members': list(members)}]}


INST = {'MO-SCR-16-2021': bill({'name': 'Robert Onder', 'vote': 'yea'}),
        'WI-AB-214-2017': bill(sponsors=[{'name': 'Mark Miller'}, {'name': 'Mary Miller'}]),
        'CA-AB-1448-2025': bill({'name': 'Robert Garcia', 'vote': 'yea', 'politician_id': 'someone-else'}),
        'FL-S-462-2018': bill(sponsors=[{'name': 'Greg Steube'}])}


def test_words_drop_suffix_and_accents():
    assert words('Robert F. Onder, Jr.') == ['robert', 'f', 'onder'] and words('Limón Peña') == ['limon', 'pena']


def test_only_the_same_person_matches():
    acts, near = missing(PEOPLE, HOMES, INST, set())
    assert [(a['politician_id'], a['bill'], a['act']) for a in acts] == [('p1', 'MO-SCR-16-2021', 'yea')]
    assert near == [('W. Gregory Steube', 'Greg Steube', 'FL-S-462-2018')]


def test_home_state_is_what_keeps_a_namesake_out():
    acts, _ = missing(PEOPLE, {**HOMES, 'p2': {'WI'}}, INST, set())
    assert ('p2', 'WI-AB-214-2017') in {(a['politician_id'], a['bill']) for a in acts}


def test_an_act_on_file_is_not_missing():
    assert missing(PEOPLE, HOMES, INST, {('p1', 'MO-SCR-16-2021')})[0] == []


def test_an_absence_is_not_an_act():
    assert missing(PEOPLE, HOMES, {'MO-SCR-16-2021': bill({'name': 'Robert Onder', 'vote': 'absent'})}, set())[0] == []


def test_a_roll_call_that_lists_only_linked_people_is_blind():
    linked = {'name': 'Robert Onder', 'vote': 'yea', 'politician_id': 'p1'}
    assert blind({'MO-SCR-16-2021': bill(linked)}) == [('MO-SCR-16-2021', '2021-04-20', 1, 29)]
    assert blind({'MO-SCR-16-2021': bill(linked, {'name': 'Someone Unlinked', 'vote': 'nay'})}) == []
    whole = bill(linked); whole['votes'][0].update(yes=1, no=0)
    assert blind({'MO-SCR-16-2021': whole}) == []


def test_exit_codes(tmp_path):
    s5, st = tmp_path / 's5', tmp_path / 'store'
    (st / 'instruments' / 'state').mkdir(parents=True); (st / 'findings').mkdir(); s5.mkdir()
    (st / 'instruments' / 'state' / 'MO-SCR-16-2021.json').write_text(json.dumps(INST['MO-SCR-16-2021']))
    (s5 / 'bill-table-mo.json').write_text(json.dumps({'bills': {'MO-SCR-16-2021': {'rung': 4}}}))
    (s5 / 'roster.tsv').write_text('politician_id\tfull_name\tlevel\np1\tRobert F. Onder, Jr.\tfederal\n')
    homes = tmp_path / 'h.tsv'; homes.write_text('politician_id\tstate\np1\tMO\n')
    run = lambda: subprocess.run([sys.executable, '-I', os.path.join(HERE, 'earlier_offices.py'), '--topic', 't', '--stage5', str(s5),
                                  '--homes', str(homes), '--store', str(st)], capture_output=True, text=True).returncode
    assert run() == 1
    (st / 'findings' / 'p1.json').write_text(json.dumps({'findings': [{'instrument_id': 'MO-SCR-16-2021', 'topic_keys': ['t']}]}))
    assert run() == 0
    seen = bill({'name': 'Robert Onder', 'vote': 'yea', 'politician_id': 'p1'})
    (st / 'instruments' / 'state' / 'MO-SCR-16-2021.json').write_text(json.dumps(seen))
    assert run() == 3   # nothing found, and the roll call could not have shown it
    homes.write_text('politician_id\tstate\n')
    assert run() == 2
