"""Is a topic blocked by a question only Chris can answer? (stance-skills project 2, spec 2026-12-12 §8.)

blocked_by(topic, research, repo_root=None, local_root=None) -> the id that blocks the topic, or None.

A topic is blocked when it has (1) an open waiting item with `blocks: "topic"` in <research>/waiting.jsonl (<research> is
the topic's s3-prep-<key> folder; waiting.py reads it), or in the research root's waiting.jsonl naming the topic or
`all`, or (2) an open ladder proposal in the rulings store whose scope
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


def _val(v):
    """A front-matter value without a YAML comment (`status: proposed  # waiting` is `proposed`, as js-yaml reads it in
    store.ts) and without quotes. A bare `# ...` value is empty."""
    v = re.sub(r'(^|\s+)#.*$', '', v).strip()
    return v.strip('\'"')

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


class Unreadable(Exception):
    pass


def front(path):
    """{id, status, kind, topics} from a ruling file's front matter; topics is 'all' or a list. Raises Unreadable, saying
    why, for a file store.ts would also refuse: unreadable, no opening or closing `---`, no id, or a scope.topics this
    reader does not recognise (not `all`, not a non-empty list of names)."""
    try: lines = open(path, encoding='utf-8').read().split('\n')
    except (OSError, ValueError) as e: raise Unreadable(f'cannot read the file: {e}')
    if not lines or lines[0].strip() != '---': raise Unreadable('no front matter (the file must start with "---")')
    end = next((i for i in range(1, len(lines)) if lines[i].strip() == '---'), None)
    if end is None: raise Unreadable('front matter is not closed with "---"')
    fm, topics = {}, None
    in_scope = in_topics = False
    for ln in lines[1:end]:
        if re.match(r'\S', ln):
            in_scope, in_topics = ln.startswith('scope:'), False
            m = re.match(r'(id|status|kind):\s*(.*?)\s*$', ln)
            if m: fm[m.group(1)] = _val(m.group(2))
            continue
        if not in_scope: continue
        m = re.match(r'\s+topics:\s*(.*?)\s*$', ln)
        if m:
            v = _val(m.group(1)) if not m.group(1).lstrip().startswith('[') else re.sub(r'\s+#.*$', '', m.group(1))
            in_topics = not v
            if v.startswith('['): topics = [x.strip().strip('\'"') for x in v.strip('[]').split(',') if x.strip()]
            elif v: topics = v.strip('\'"')
            else: topics = []
            continue
        m = re.match(r'\s+-\s*(.*?)\s*$', ln)
        if m and in_topics and isinstance(topics, list): topics.append(_val(m.group(1)))
        elif re.match(r'\s+\S', ln): in_topics = False
    if not fm.get('id'): raise Unreadable('no id line')
    if fm.get('status') == 'proposed' and fm.get('kind') == 'ladder' and not (topics == 'all' or (isinstance(topics, list) and topics)):
        raise Unreadable('scope.topics is not `all` or a list of topic keys')
    fm['topics'] = topics
    return fm


def open_ladder_proposals(topic, repo_root=None, local_root=None):
    """(sorted ids, {id: why}) of the open (`status: proposed`) ladder proposals whose scope names <topic> or `all`. A file
    that does not read counts as blocking, with the id `unreadable:<file name>` and the reason in the dict."""
    out, why = set(), {}
    for root in roots(repo_root, local_root):
        paths = glob.glob(os.path.join(root, '*.md')) + glob.glob(os.path.join(root, 'proposals', '*.md'))
        for p in paths:
            if os.path.basename(p) == '_frame.md': continue
            try: fm = front(p)
            except Unreadable as e:
                uid = f'unreadable:{os.path.basename(p)}'; out.add(uid); why[uid] = f'{p}: {e}'; continue
            if fm.get('status') != 'proposed' or fm.get('kind') != 'ladder': continue
            t = fm.get('topics')
            if t == 'all' or (isinstance(t, list) and topic in t): out.add(fm['id'])
    return sorted(out), why


def blocked_reason(topic, research, repo_root=None, local_root=None):
    """(id, text) for a blocked topic, else (None, ''). text is the words after `skip <topic>: ` in next_step.py."""
    try: items = waiting.open_items(research)
    except waiting.BadList as e: return 'unreadable:waiting.jsonl', f'waiting.jsonl unreadable: {e}'
    for it in items:
        if it.get('blocks') == 'topic': return it['id'], f'waits on {it["id"]}'
    # the research root's own list (the folder holding s3-prep-<key>), which `npm run waiting` also reads: an item there
    # for this topic or for `all` that blocks the topic blocks it here too (final review 2026-12-15)
    root = os.path.dirname(os.path.abspath(research))
    try: items = waiting.open_items(root)
    except waiting.BadList as e: return 'unreadable:waiting.jsonl', f'{waiting.path_of(root)} unreadable: {e}'
    for it in items:
        if it.get('blocks') == 'topic' and it.get('topic') in (topic, 'all'): return it['id'], f'waits on {it["id"]}'
    ids, why = open_ladder_proposals(topic, repo_root, local_root)
    if not ids: return None, ''
    i = ids[0]
    return i, f'waits on {i}' + (f' ({why[i]})' if i in why else '')


def blocked_by(topic, research, repo_root=None, local_root=None):
    return blocked_reason(topic, research, repo_root, local_root)[0]
