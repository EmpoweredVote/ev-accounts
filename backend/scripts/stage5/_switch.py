"""Reader of the draft-writes switch: the status of the ruling `process.draft-writes-free` in the rulings store.
draft_writes_free() -> (ok, why). ok only when the ruling's front matter says `status: active`.
STAGE5_SWITCH_FILE overrides the path ONLY in test mode (STAGE5_TEST=1, which check_tools.py sets for every tool it
runs); outside it a set override is ignored and `why` says so. ruling_path() -> (path read, note). Stdlib only."""
import os, re

_HERE = os.path.dirname(os.path.abspath(__file__))
_REPO = os.path.dirname(os.path.dirname(os.path.dirname(_HERE)))
RULING = os.path.join('.claude', 'skills', 'season-topic-prep', 'rulings', 'process.draft-writes-free.md')


def test_mode(): return os.environ.get('STAGE5_TEST') == '1'


def ruling_path(repo_root=None):
    """(the ruling file to read, a note when an override was set and ignored)."""
    real = os.path.join(repo_root or _REPO, RULING)
    o = os.environ.get('STAGE5_SWITCH_FILE')
    if o and test_mode(): return o, ''
    return real, (' (STAGE5_SWITCH_FILE is set but ignored outside test mode)' if o else '')


def draft_writes_free(repo_root=None):
    path, note = ruling_path(repo_root)
    ok, why = _status(path)
    return ok, why + note


def _status(path):
    try:
        with open(path, encoding='utf-8') as fh: text = fh.read()
    except OSError:
        return False, f'ruling file missing: {path}'
    except ValueError:
        return False, f'ruling file unreadable (not utf-8): {path}'
    lines = text.split('\n')
    if not lines or lines[0].strip() != '---': return False, f'no front matter in {path}'
    end = next((i for i in range(1, len(lines)) if lines[i].strip() == '---'), None)
    if end is None: return False, f'front matter not closed in {path}'
    for ln in lines[1:end]:
        m = re.match(r'status:\s*(\S+)\s*$', ln)
        if m:
            s = m.group(1)
            return (True, 'process.draft-writes-free is active') if s == 'active' else (False, f'process.draft-writes-free status is {s}, not active')
    return False, f'no status line in {path}'
