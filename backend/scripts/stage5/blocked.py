"""Is a topic blocked by a question only Chris can answer? (stance-skills project 2, spec 2026-12-12 §8.)

blocked_by(topic, research, repo_root=None, local_root=None) -> the id that blocks the topic, or None.

A topic is blocked when it has (1) an open waiting item with `blocks: "topic"` in <research>/waiting.jsonl (<research> is
the topic's s3-prep-<key> folder; waiting.py reads it), or (2) an open ladder proposal in the rulings store whose scope
names the topic or `all`. A blocked topic keeps searching but does not code or write (run_state.py), and next_step.py
skips it. The id returned is the waiting item's id or the proposal's id; waiting items are looked at first, then
proposals in id order.

The store is read the way scripts/rulings/store.ts reads it: every *.md in the repo root (.claude/skills/
season-topic-prep/rulings) and the local root (default ~/Documents/GitHub/.planning/research/rulings-local), and each
root's proposals/ folder; a file counts when its front matter says `status: proposed` and `kind: ladder`.
STAGE5_RULINGS_REPO and STAGE5_RULINGS_LOCAL replace the two roots ONLY in test mode (STAGE5_TEST=1, set by
check_tools.py); outside it a set override is ignored. Stdlib only.
"""
import glob, os, re, sys

_HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, _HERE)  # -I drops the script dir
import waiting

_REPO = os.path.dirname(os.path.dirname(os.path.dirname(_HERE)))
REPO_RULINGS = os.path.join('.claude', 'skills', 'season-topic-prep', 'rulings')


def test_mode(): return os.environ.get('STAGE5_TEST') == '1'


def roots(repo_root=None, local_root=None):
    repo = repo_root or os.path.join(_REPO, REPO_RULINGS)
    local = local_root or os.path.join(os.path.expanduser('~'), 'Documents', 'GitHub', '.planning', 'research', 'rulings-local')
    if test_mode():
        repo = os.environ.get('STAGE5_RULINGS_REPO') or repo
        local = os.environ.get('STAGE5_RULINGS_LOCAL') or local
    return repo, local


def front(path):
    """{id, status, kind, topics} from a ruling file's front matter; topics is 'all' or a list. None if unreadable."""
    try: lines = open(path, encoding='utf-8').read().split('\n')
    except (OSError, ValueError): return None
    if not lines or lines[0].strip() != '---': return None
    end = next((i for i in range(1, len(lines)) if lines[i].strip() == '---'), None)
    if end is None: return None
    fm, topics, i, body = {}, None, 1, lines[1:end]
    in_scope = in_topics = False
    for ln in body:
        if re.match(r'\S', ln):
            in_scope, in_topics = ln.startswith('scope:'), False
            m = re.match(r'(id|status|kind):\s*(.*?)\s*$', ln)
            if m: fm[m.group(1)] = m.group(2).strip('\'"')
            continue
        if not in_scope: continue
        m = re.match(r'\s+topics:\s*(.*?)\s*$', ln)
        if m:
            v = m.group(1)
            in_topics = not v
            if v.startswith('['): topics = [x.strip().strip('\'"') for x in v.strip('[]').split(',') if x.strip()]
            elif v: topics = v.strip('\'"')
            else: topics = []
            continue
        m = re.match(r'\s+-\s*(.*?)\s*$', ln)
        if m and in_topics and isinstance(topics, list): topics.append(m.group(1).strip('\'"'))
        elif re.match(r'\s+\S', ln): in_topics = False
    fm['topics'] = topics
    return fm


def open_ladder_proposals(topic, repo_root=None, local_root=None):
    """Sorted ids of the open (`status: proposed`) ladder proposals whose scope names <topic> or `all`."""
    out = set()
    for root in roots(repo_root, local_root):
        for p in glob.glob(os.path.join(root, '*.md')) + glob.glob(os.path.join(root, 'proposals', '*.md')):
            fm = front(p)
            if not fm or fm.get('status') != 'proposed' or fm.get('kind') != 'ladder' or not fm.get('id'): continue
            t = fm.get('topics')
            if t == 'all' or (isinstance(t, list) and topic in t): out.add(fm['id'])
    return sorted(out)


def blocked_by(topic, research, repo_root=None, local_root=None):
    for it in waiting.open_items(research):
        if it.get('blocks') == 'topic': return it['id']
    ids = open_ladder_proposals(topic, repo_root, local_root)
    return ids[0] if ids else None
