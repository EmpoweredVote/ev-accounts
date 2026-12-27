"""pytest for stale_text.py: a batch built before a code file's text was corrected must not be written (fossil fuels, r41ak)."""
import csv, json
import stale_text

PID = '11111111-1111-4111-8111-111111111111'


def batch(tmp_path, code, built, now, rung=('5', '5', '5')):
    codes = tmp_path / 'codes'; B = tmp_path / 'write' / 'xx-01'; codes.mkdir(); B.mkdir(parents=True)
    (codes / f'{PID}.json').write_text(json.dumps({'reasoning': code, 'value': int(rung[0]), 'outcome': 'seat'}))
    (B / 'politicians.json').write_text(json.dumps([{'full_name': 'Ann Able', 'politician_id': PID}]))
    for name, text, v in (('research-stage5-1.csv', built, rung[1]), ('research.csv', now, rung[2])):
        with open(B / name, 'w', newline='') as h:
            w = csv.writer(h); w.writerow(['full_name', 'topic_key', 'value', 'reasoning']); w.writerow(['Ann Able', 't', v, text])
    return str(B), str(codes)


def test_a_code_corrected_after_the_build_is_stale(tmp_path):
    assert stale_text.stale(*batch(tmp_path, 'new', 'old', 'old')) == ([PID], 1)


def test_a_rung_changed_after_the_build_is_stale(tmp_path):
    assert stale_text.stale(*batch(tmp_path, 'same', 'same', 'same', ('4', '5', '5'))) == ([PID], 1)


def test_an_edit_made_in_the_batch_after_a_build_from_the_code_is_not(tmp_path):
    assert stale_text.stale(*batch(tmp_path, 'code', 'code', 'code, with a link')) == ([], 1)


def test_the_batch_corrected_by_hand_to_match_the_code_is_not(tmp_path):
    assert stale_text.stale(*batch(tmp_path, 'new', 'old', 'new')) == ([], 1)


def test_the_same_text_everywhere_is_not(tmp_path):
    assert stale_text.stale(*batch(tmp_path, 'a', 'a', 'a')) == ([], 1)


def test_desk_write_stops_on_a_stale_batch(tmp_path):
    """No editor id in the profile: without the guard desk.py stops there instead, so this test can never write."""
    import os, subprocess, sys
    B, codes = batch(tmp_path, 'new', 'old', 'old')
    open(f'{B}/PREVIEW.md', 'w').write('# p\n'); json.dump({'stage5': str(tmp_path), 'codes': codes}, open(f'{B}/recipe.json', 'w'))
    prof = tmp_path / 'p.json'; prof.write_text(json.dumps({'stage5': str(tmp_path), 'topic_key': 't'}))
    here = os.path.dirname(os.path.abspath(__file__))
    r = subprocess.run([sys.executable, '-I', f'{here}/desk.py', 'write', '--profile', str(prof), '--state', 'xx', '--yes', 'x'],
                       capture_output=True, text=True, env={k: v for k, v in os.environ.items() if k != 'STAGE5_NO_DB_WRITE'})
    assert r.returncode == 2 and 'before the code file was corrected' in r.stdout and PID in r.stdout, r.stdout + r.stderr
