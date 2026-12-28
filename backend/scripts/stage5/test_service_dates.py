"""python3 -I scripts/stage5/test_service_dates.py : a vote filed to a namesake of another chamber or an earlier term is caught."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from service_dates import chamber, matches, person_of, verdict

NEW = person_of("name: Reginald Jackson\ngiven_name: Reginald\nroles:\n- type: upper\n  start_date: '2024-01-02'\n  jurisdiction: x\nother_names:\n- name: Reggie Jackson\n")
OPEN = person_of("name: Kim Daniels\nroles:\n- type: lower\n  end_date: '2020-12-31'\n")
vote = lambda ch, date: {'act': 'yea', 'instrument_id': 'MS-HB-1-2018', 'note': f'{ch} passage, 50-2', 'date': date}

assert NEW['roles'] == [{'type': 'upper', 'start_date': '2024-01-02', 'jurisdiction': 'x'}]
assert verdict(vote('Senate', '2024-03-01'), [NEW]) == 'ok'
assert verdict(vote('Senate', '2018-03-01'), [NEW]) == 'wrong'   # an earlier member with the same surname
assert verdict(vote('House', '2024-03-01'), [NEW]) == 'wrong'    # the representative with the same surname
assert verdict(vote('Senate', '2024-03-01'), []) == 'unknown'    # not in the list is not a pass
assert verdict(vote('House', '2019-03-01'), [OPEN]) == 'unknown' # a role with no start date
assert verdict(vote('House', '2022-03-01'), [OPEN]) == 'wrong'
assert chamber({'act': 'sponsor', 'instrument_id': 'NV-AB-1-2021'}) == 'lower'
assert chamber({'act': 'sponsor', 'instrument_id': 'MS-SB-1-2021'}) == 'upper'
assert matches('Reggie Jackson', [NEW, OPEN]) == [NEW]
assert matches('Mark Jackson', [NEW]) == []
print('service_dates: 11 checks pass')
