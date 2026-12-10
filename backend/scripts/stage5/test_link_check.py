"""pytest for link_check.py's lead finders (task ID-8): a record the map does not link must never leave without a lead.

Fixture datasets only; the database is never read (--member-ids reads a saved export)."""
import csv, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(os.path.dirname(HERE))

ROSTER = [  # politician_id, full_name, office
    ('p-kjensen', 'Kevin D. Jensen', 'State Representative'),
    ('p-otten', 'Ernie Otten', 'State Senator'),
    ('p-rjackson', 'Reginald Jackson', 'State Senator'),
    ('p-cperry', 'Carl Perry', 'State Representative'),
    ('p-weiss', 'Mike Weissman', 'State Representative'),
    ('p-fisher', 'Mark N. Fisher', 'Delegate'),             # Maryland's House office says "Delegate"
    ('p-speterson', 'Sue Peterson', 'State Senator'),       # a representative until 2024, a senator now
]
OCD = {pid: f'ocd-person/{pid}' for pid, _, _ in ROSTER}
PEOPLE = [  # people_id, name, first, last, role, Open States part
    (9000101, 'Kevin Jensen', 'Kevin', 'Jensen', 'Rep', {'person_id': OCD['p-kjensen']}),
    (9000102, 'Ernie Otten', 'Ernie', 'Otten', 'Sen', {'person_id': OCD['p-otten']}),
    (9000103, 'Reginald Jackson', 'Reginald', 'Jackson', 'Sen', {'person_id': OCD['p-rjackson']}),
    (9000104, 'Carl Perry', 'Carl', 'Perry', 'Rep', {'person_id': OCD['p-cperry']}),
    (9000105, 'Mike Weissman', 'Mike', 'Weissman', 'Rep', {'person_id': OCD['p-weiss']}),
    (9000106, 'Mark N. Fisher', 'Mark', 'Fisher', 'Rep', {'person_id': OCD['p-fisher']}),
    (9000107, 'Sue Peterson', 'Sue', 'Peterson', 'Sen', {'person_id': OCD['p-speterson']}),
    # records the map does not link
    (9000201, 'Jensen (Kevin)', '', 'Jensen', 'Rep', {'person_id': None, 'name_only': True}),   # SD label
    (9000202, 'Otten', '', 'Otten', 'Sen', {'person_id': None, 'name_only': True}),            # bare family name
    (9000203, 'Robert L. Jackson', '', 'Jackson', 'Sen', {'person_id': None, 'name_only': True}),  # a namesake
    (9000204, 'Michael Weissman', '', 'Weissman', 'Rep', {'person_id': None, 'name_only': True}),  # formal given name
    (9000205, 'Absent or those Otten', '', 'Otten', 'Sen', {'person_id': None, 'name_only': True}),  # a misread line
    (9000206, 'Tad Perry', 'Tad', 'Perry', 'Rep', {'person_id': 'ocd-person/tad'}),           # only a hand line knew it
    # task ID-8 step 3: records the chamber-bound finders missed
    (9000207, 'Fisher', '', 'Fisher', 'Rep', {'person_id': None, 'name_only': True, 'override_key': 'SD:2018:H:Fisher'}),
    (9000208, 'Peterson (Sue)', '', 'Peterson', 'Rep', {'person_id': None, 'name_only': True, 'override_key': 'SD:2019:H:Peterson (Sue)'}),
    (9000209, 'Peterson (Sue)', '', 'Peterson', 'Rep', {'person_id': None, 'name_only': True, 'override_key': 'SD:2018:L:Peterson (Sue)'}),
    (9000210, 'Jackson', '', 'Jackson', 'Rep', {'person_id': None, 'name_only': True, 'override_key': 'SD:2018:H:Jackson'}),
]


def setup(tmp):
    ds = os.path.join(tmp, 'ds', 'SD-900001', 'SD', '2024')
    os.makedirs(os.path.join(ds, 'people')); os.makedirs(os.path.join(ds, 'bill'))
    json.dump({'bill': {'session': {'year_end': 2024}}}, open(os.path.join(ds, 'bill', 'HB1.json'), 'w'))
    for ls, name, first, last, role, o in PEOPLE:
        json.dump({'person': {'people_id': ls, 'name': name, 'first_name': first, 'last_name': last, 'role': role,
                              'district': '', '_openstates': o}}, open(os.path.join(ds, 'people', f'{ls}.json'), 'w'))
    roster = os.path.join(tmp, 'roster.tsv')
    with open(roster, 'w') as fh:
        fh.write('politician_id\tfull_name\toffice\tscope\n')
        for pid, name, office in ROSTER: fh.write(f'{pid}\t{name}\t{office}\tsitting\n')
    mids = os.path.join(tmp, 'member-ids.tsv')
    with open(mids, 'w') as fh:
        fh.write('politician_id\tid_type\tid_value\tmatch_method\n')
        for pid, _, _ in ROSTER: fh.write(f'{pid}\topenstates\t{OCD[pid]}\tseat\n')
    idmap = os.path.join(tmp, 'idmap.tsv')
    with open(idmap, 'w') as fh:  # an old, hand-made file: one line the map will not take over
        fh.write('9000206\tp-cperry\t# Carl Perry <- Tad Perry (SD member lists)\n')
    return roster, os.path.join(tmp, 'ds'), idmap, mids


def run(tmp, roster, ds, idmap, mids):
    leads = os.path.join(tmp, 'leads.tsv')
    r = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'link_check.py'), '--state', 'SD', '--roster', roster,
                        '--ds', ds, '--idmap', idmap, '--member-ids', mids, '--write', '--leads', leads],
                       cwd=BACKEND, capture_output=True, text=True)
    assert r.returncode in (0, 1), r.stdout + r.stderr
    return {int(x['people_id']): x for x in csv.DictReader(open(leads), delimiter='\t')}, r


def test_every_unlinked_record_of_a_member_is_a_lead(tmp_path):
    args = setup(str(tmp_path))
    leads, r = run(str(tmp_path), *args)
    assert leads[9000201]['politician_id'] == 'p-kjensen'      # "Jensen (Kevin)"
    assert 'first two letters' in leads[9000201]['kind']
    assert leads[9000202]['politician_id'] == 'p-otten'        # bare "Otten"
    assert 'family name only' in leads[9000202]['kind']
    assert leads[9000204]['politician_id'] == 'p-weiss'        # "Michael" for Mike
    assert leads[9000206]['politician_id'] == 'p-cperry'       # the hand line
    assert 'old idmap.tsv held' in leads[9000206]['kind']
    assert r.returncode == 1                                    # undecided leads about linked members


def test_a_namesake_or_a_misread_line_is_not_a_lead(tmp_path):
    leads, _ = run(str(tmp_path), *setup(str(tmp_path)))
    assert 9000203 not in leads                                 # Robert L. Jackson is not Reginald Jackson
    assert 9000205 not in leads                                 # "Absent or those Otten"


def test_a_lead_survives_the_run_that_dropped_its_line(tmp_path):
    args = setup(str(tmp_path))
    first, _ = run(str(tmp_path), *args)
    assert '9000206' not in open(args[2]).read()                # --write took the hand line out of idmap.tsv
    second, _ = run(str(tmp_path), *args)
    assert set(second) == set(first)
    assert second[9000206]['kind'] == first[9000206]['kind']


def test_a_member_in_another_chamber_or_a_roll_call_with_no_chamber_is_a_lead(tmp_path):
    # task ID-8 step 3: Maryland's "Delegate" office, a member who moved to the Senate, a roll call placed in no chamber
    leads, _ = run(str(tmp_path), *setup(str(tmp_path)))
    assert leads[9000207]['politician_id'] == 'p-fisher' and 'of its chamber' in leads[9000207]['kind']
    assert leads[9000208]['politician_id'] == 'p-speterson' and 'the other chamber' in leads[9000208]['kind']
    assert leads[9000209]['politician_id'] == 'p-speterson' and 'no chamber placed' in leads[9000209]['kind']
    # the other chamber is searched only when the record's own has no one, and still needs one member alone
    assert 9000210 in leads and leads[9000210]['politician_id'] == 'p-rjackson' and 'the other chamber' in leads[9000210]['kind']
    assert leads[9000201]['kind'].endswith('of one member of its chamber (check the roll call: a former namesake?)')  # same text as before
