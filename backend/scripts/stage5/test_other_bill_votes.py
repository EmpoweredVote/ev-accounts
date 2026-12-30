"""pytest for other_bill_votes.py: Missouri's votes on the budget bill HB 10 (2023) were filed under HB 464."""
import json
import other_bill_votes as v


def test_a_motion_that_names_another_bill_is_flagged():
    assert v.names_other('MO-HB-464-2023', 'House: HABs FOR THIRD READING - HCS HB 10 HABs FOR THIRD READING') == ['10']
    assert v.names_other('MO-HB-464-2023', 'H.B. 10 Third Reading') == ['10']


def test_its_own_number_clears_it():
    assert v.names_other('MO-HB-780-2017', 'HB 780 HBs FOR THIRD READING') == []
    assert v.names_other('MO-HB-780-2017', 'HCS HB 780 and HB 12') == []
    assert v.names_other('MN-HF-5-2017', 'H.F. No. 0005 Third Reading Passage') == []


def test_a_bare_number_is_not_a_bill():
    assert v.names_other('OH-HB-1-2019', 'House passed, 2 absent, roll call 88') == []


def store(t, n, motion):
    i = f'MO-HB-{n}-2023'; (t / 'instruments/state-mo').mkdir(parents=True, exist_ok=True); (t / 'findings').mkdir(exist_ok=True)
    (t / f'instruments/state-mo/{i}.json').write_text(json.dumps({'id': i, 'votes': [{'date': '2023-03-30', 'body': 'MO House', 'motion': motion}]}))
    (t / f'findings/p{n}.json').write_text(json.dumps({'politician_id': f'p{n}', 'findings': [{'topic_keys': ['tp'], 'instrument_id': i, 'act': 'yea', 'date': '2023-03-30'}]}))


def test_the_exit_code_and_the_empty_store(tmp_path, capsys):
    assert v.main(['--store', str(tmp_path), '--topic', 'tp']) == 2, 'nothing read is not a pass'
    store(tmp_path, 780, 'HB 780 THIRD READING'); assert v.main(['--store', str(tmp_path), '--topic', 'tp']) == 0
    store(tmp_path, 464, 'HCS HB 10 THIRD READING'); assert v.main(['--store', str(tmp_path), '--topic', 'tp']) == 1
    assert 'MO-HB-464-2023' in capsys.readouterr().out
