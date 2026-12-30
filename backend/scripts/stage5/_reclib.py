"""Shared pieces of the reasoning record of bill decisions (build_record.py, check_record.py, where_used.py): the
sealed-folder guard, rule versions, the parts of a reader prompt, quote matching. Not the voting record. Every read is
of files; no model call, no database, nothing written.

Moved 2026-12-22 from .planning/research/bill-reader-learning-2026-12-22/record (trail D130). The prompt parts and the
quote matching are the proof test's own (proof-e1b-2026-12-22/e1lib.py), copied here so that this folder needs no research
file. bill_table.quote_check is not used: it reads today's stored bill, and a record must be checked against the text its
readers were shown."""
import glob, hashlib, io, json, os, re, subprocess, sys, tarfile, uuid
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
RULINGS = '.claude/skills/season-topic-prep/rulings'
ROOT = os.path.join(os.path.expanduser('~/Documents/GitHub'), '.planning', 'research', 'bill-reader-calibration')   # the run folders (--root)
SEALED = re.compile(r'/live-audit-2026-12-21/(run-p1|run-p2|shadow)', re.I)


class Refused(Exception): pass


def guard(p):
    """The path, or Refused: the readers' saved answers on the 66 live bills stay sealed (trail D125, step E)."""
    for q in (os.path.abspath(p), os.path.realpath(p)):
        if SEALED.search(q): raise Refused(f'sealed until step E, not opened: {q}')
    return p


def rd(p): return open(guard(p), encoding='utf-8', newline='').read()
def js(p): return json.loads(rd(p))
def jl(p): return [json.loads(l) for l in rd(p).splitlines() if l.strip()]
def sha(t): return hashlib.sha256(t.encode() if isinstance(t, str) else t).hexdigest()
def fsha(p): return sha(open(guard(p), 'rb').read())
def rid(*k): return str(uuid.uuid5(uuid.NAMESPACE_URL, 'ev-bill-record/' + '/'.join(k)))


# ---- the rules store: one version per ruling ----

def body_hash(body): return sha(body.strip())   # = bodyHash() in backend/scripts/rulings/store.ts, which makes coder_line_hash


def scalar(fm, name):
    """One text value of the front matter (double-quoted, single-quoted or plain; folded lines joined). None when absent.
    blocked.front reads id, status, kind and topics only, from a file; a record needs the coder line, also from git."""
    m = re.search(rf'^{name}:[ \t]*(.*(?:\n[ \t]+.*|\n(?=\n*[ \t]))*)', fm, re.M)
    if not m: return None
    s = re.sub(r'\s*\n\s*', ' ', m.group(1)).strip()
    if s[:1] in '|>': return re.sub(r'^[|>][-+]?\s*', '', s)
    if s[:1] == '"': return json.loads(s)
    if s[:1] == "'": return s[1:-1].replace("''", "'")
    return s or None


def parse_store(files):
    out = {}
    for name, t in files:
        m = re.match(r'---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$', t)
        if not m: continue
        fm, body = m.groups(); i = scalar(fm, 'id'); line = scalar(fm, 'coder_line')
        out[i] = {'version': body_hash(body), 'coder_line': line, 'line_version': sha(line) if line else None, 'status': scalar(fm, 'status'),
                  'said': scalar(fm, 'coder_line_hash')}
    return out


def folder_store(d):
    files = sorted(glob.glob(os.path.join(d, '*.md')))
    if not files: raise Refused(f'{d}: no ruling files')
    return parse_store((f, rd(f)) for f in files)


def git_store(ref='origin/master', repo=REPO):
    """-> (commit, store). Read from git objects; the working copy is not touched and may be old."""
    try:
        c = subprocess.run(['git', '-C', repo, 'rev-parse', ref], capture_output=True, text=True, check=True).stdout.strip()
        b = subprocess.run(['git', '-C', repo, 'archive', '--format=tar', c, RULINGS], capture_output=True, check=True).stdout
    except subprocess.CalledProcessError as e: raise Refused(f'git cannot read {RULINGS} at {ref}: {e.stderr if isinstance(e.stderr, str) else e.stderr.decode()}'.strip())
    t = tarfile.open(fileobj=io.BytesIO(b))
    return c, parse_store((m.name, t.extractfile(m).read().decode()) for m in t.getmembers()
                          if m.isfile() and m.name.endswith('.md') and os.path.dirname(m.name) == RULINGS)


def rulings_sha(d):
    """The sha256 checker.replay_inputs writes in exam.json `inputs.rulings` for this folder."""
    h = hashlib.sha256()
    for f in sorted(glob.glob(os.path.join(d, '*.md'))): h.update(os.path.basename(f).encode() + b'\0' + open(guard(f), 'rb').read() + b'\0')
    return h.hexdigest()


def run_store(exam, given=None):
    """The rules a run used: --rulings, or the folder its exam pins. Refused when the exam's own hash says otherwise."""
    d = given or exam.get('rulings_dir')
    if not d: raise Refused('this run\'s exam names no rulings folder: give the rules it used with --rulings <dir>')
    want = (exam.get('inputs') or {}).get('rulings')
    if want and rulings_sha(d) != want: raise Refused(f'{d}: not the rules this run used (sha256 differs from exam.json inputs.rulings)')
    return folder_store(d)


# ---- the parts of a reader prompt ----

def bill_section(prompt):
    """'## The bill' up to '## What to answer', without the line that says why the bill was sent."""
    s = prompt[prompt.index('\n## The bill\n') + 1:prompt.index('\n## What to answer')]
    if '\n## The rulings that apply' in s: s = s[:s.index('\n## The rulings that apply')]   # reader 2's order
    return re.sub(r'^- Why it was sent to you:.*\n', '', s, count=1, flags=re.M).strip() + '\n'


def rules_part(prompt):
    """The ladder and the rulings, exactly as the prompt gave them."""
    a, b, r, w = (prompt.index(x) for x in ('## The question and its ladder', '\n## The bill\n', '## The rulings that apply', '\n## What to answer'))
    return (prompt[a:b] if r < b else prompt[a:b] + '\n' + prompt[r:w]).strip() + '\n'


LINE = re.compile(r'^- (?:\{[^}]*\} )?(?:SUPERSEDED[^\[]*)?\[([a-z-]+\.[a-z0-9.-]+)\] ')
PREFIX = re.compile(r'^- (?:\{[^}]*\} )?(?:SUPERSEDED[^\[]*)?\[[^\]]+\] ')


def rule_lines(rules):
    """{id: [line, ...]}: the lines that open with a ruling id; one id may open more than one."""
    out = {}
    for l in rules.split('\n'):
        m = LINE.match(l)
        if m: out.setdefault(m.group(1), []).append(l)
    return out


def ladder_part(rules): return rules[:rules.index('## The rulings that apply')].strip() + '\n'
def question(rules): return re.search(r'^Question: "?(.*?)"?\s*$', rules, re.M).group(1)
def rung_line(rules, n): return re.search(rf'^\s*{n}\. .*$', ladder_part(rules), re.M).group(0)
def rung_texts(rules): return {n: t.strip() for n, t in re.findall(r'^\s*([1-9])\. +(.*)$', ladder_part(rules), re.M)}


def rule_text(rules, lines, rule, result):
    """The words a rule's quote must come from: the ruling's lines; for the ladder, the rung of `result`, else the question."""
    if rule != 'ladder': return ' '.join(lines.get(rule, []))
    n = result[5:] if result.startswith('rung ') else None
    return rung_line(rules, n) if n in rung_texts(rules) else question(rules)


# ---- quotes: word for word, white space folded. Marks and printed line numbers are layout, not words. ----

def fold(s):
    s = s.translate({0x201c: '"', 0x201d: '"', 0x2018: "'", 0x2019: "'", 0xa0: ' ', 0x2011: '-', 0xad: None}); return re.sub(r'\s+', ' ', s).strip()


FURNITURE = re.compile(r"""^(?:-\ \d+\ -.*|\d\d-\d\d\ \d\d:\d\d\ .*|[HS]\.B\.\ \d+\ \d\d-\d\d-\d\d\ .*|Page\ \d+\ of\ \d+|.*\bJacketed|UNOFFICIAL\ COPY.*|.*\b[HS]\.\ ?B\.\ N[oO]\.\ \d+\ .*P(?:age|AGE)\ \d+
    |As\ (?:Introduced|Reported\ by|Passed\ by).{0,60}|CODING:\ Words.*)$""", re.M | re.X)   # whole lines that only head or foot a printed page


def views(text):
    """The text as printed; as it reads once passed (struck words out); as it read before (added words out); marks only
    removed; each also without printed line numbers, and once more without lettered line numbers (184b), the arrows Utah
    prints round an amendment, page heads and feet, and Hawaii's second pair of brackets round struck words."""
    out = []
    bare = FURNITURE.sub(' ', re.sub('ª†|†∫', ' ', re.sub(r'\[(\[-[^\[\]]*-\])\]', r'\1', text)))
    for t in (text, re.sub(r'^\s*\d{1,3}\s+(?=\S)|\s+\d{1,3}\s*$', ' ', text, flags=re.M), re.sub(r'^\s*\d{1,3}[a-z]?\s+(?=\S)|\s+\d{1,3}\s*$', ' ', bare, flags=re.M)):
        st, ad = re.compile(r'\[-(.*?)-\]', re.S), re.compile(r'\{\+(.*?)\+\}', re.S)
        out += [t, ad.sub(r'\1', st.sub('', t)), st.sub(r'\1', ad.sub('', t)), ad.sub(r'\1', st.sub(r'\1', t))]
    return [fold(v) for v in out] + [re.sub(r' ?\* \* \* ?', ' ', fold(v)) for v in out[1:4]]


def quoted(q, vs):
    q = fold(q or ''); return len(q.split()) >= 3 and any(q in v for v in vs)


def found(q, vs):
    """'exact': word for word. 'words': the same letters and digits in the same order, only marks and punctuation differ.
    False: neither. None: no quote."""
    if not q: return None
    if quoted(q, vs): return 'exact'
    f = lambda s: re.sub(r'[^a-z0-9]+', ' ', re.sub(r'(\w)- (?=[a-z])', r'\1', s.lower())).strip(); q = f(q)
    return 'words' if len(q.split()) >= 3 and any(f' {q} ' in f' {f(x)} ' for x in vs) else False


# ---- one rule as a record holds it ----

HIDDEN = re.compile(r'\[a bill\]|\[some bills\]|\[a person\]|an earlier answer|a state code section')


def same_but_names(shown, coder_line):
    """True when the line in the prompt is the store's coder line, apart from bill and person names the prompt hid."""
    f = lambda s: re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()
    whole, at = f(coder_line), 0
    for piece in HIDDEN.split(shown):
        p = f(piece)
        if not p: continue
        k = whole.find(p, at)
        if k < 0: return False
        at = k + len(p)
    return True


def rule_ref(i, lines, store, role, by, **more):
    """A version is given only when the line this prompt showed is that store text."""
    r = {'id': i, 'role': role, 'by': by, 'version': None, 'line_version': None, 'shown_sha256': None, 'version_basis': None, **more}
    L = lines.get(i)
    if L: r['shown_sha256'] = sha('\n'.join(L))
    s = store.get(i)
    if not s: r['version_basis'] = 'unknown: ' + ('the prompt showed this rule, but it is not in the shared store (a local rule)' if L else 'no such rule: neither the prompt nor the store has this id')
    elif not L: r['version_basis'] = 'unknown: the prompt did not show this rule'
    elif not s['coder_line']: r['version_basis'] = 'unknown: the store holds no coder line to compare'
    elif (hit := [l for l in L if same_but_names(PREFIX.sub('', l), s['coder_line'])]):
        r.update(version=s['version'], line_version=s['line_version'], version_basis='the prompt showed this store text (bill and person names may be hidden)'
                 + (f'; {len(L) - len(hit)} more line(s) under this id came from the local store and have no version' if len(L) > len(hit) else ''))
    else: r['version_basis'] = 'unknown: the line in the prompt differs from the store text of this run'
    return r


# ---- the ladder ----

# The ladder revision a topic's runs were read against: the migration that wrote it. A topic not listed has no revision
# number in its records (its question and rung hashes are still recorded).
REVISION = {'gun-policy': (6, 'CA_0412_gun_policy_s3_rev6_rung4_rewrite.sql')}
# Which side of the ladder is which, for the two values CA_0751 allows. A topic not listed: the direction is unknown.
SIDES = {'gun-policy': ({'1': 'restricting', '2': 'restricting', '3': 'restricting', '4': 'loosening', '5': 'loosening'},
                        'the side of the ladder the answer is on (rungs 1-3 restricting, 4-5 loosening)')}


def side(topic, answer): return SIDES[topic][0].get(answer[5:]) if topic in SIDES and (answer or '').startswith('rung ') else None


def revision(topic):
    if topic not in REVISION: return {'revision': None, 'question': None, 'rungs': None, 'basis': None, 'topic_id': None}
    n, f = REVISION[topic]; t = rd(os.path.join(REPO, 'backend', 'migrations', f))
    return {'revision': n, 'question': re.search(r'\$q\$(.*?)\$q\$', t).group(1), 'rungs': dict(re.findall(r"'value', (\d), 'text', \$r\d\$(.*?)\$r\d\$", t)),
            'basis': f'question and five rungs equal revision {n} in {"_".join(f.split("_")[:2])}, word for word',
            'topic_id': re.search(r"v_topic\s+CONSTANT uuid := '([0-9a-f-]+)'", t).group(1)}


def ladder_ref(rules, rev):
    q, rungs = question(rules), rung_texts(rules); known = q == rev['question'] and rungs == rev['rungs']
    return {'revision': rev['revision'] if known else None, 'revision_basis': rev['basis'] if known else 'unknown: the texts match no revision on file',
            'question_sha256': sha(q), 'rung_sha256': {n: sha(t) for n, t in rungs.items()}}


# ---- what a rule's own line says ----

def stated(text):
    """The results a rule's line names. 'not rung 4' is taken out first. Empty: the line names none that this reads."""
    t = re.sub(r'\bnot (?:an? |a new )?rung \d(?: act)?', ' ', text.lower()); out = set()
    for a, b in re.findall(r'\brungs? (\d)(?:(?:\s*(?:,|and|or|to|-|/)\s*)(?:rung )?(\d)\b)?', t): out |= {f'rung {x}' for x in (a, b) if x}
    if re.search(r'direction[- ]only|shows? (?:a|one|the \w+) (?:direction|side)|direction only', t): out.add('direction-only')
    if re.search(r'out of scope|adjacent|not counted|not weighed|too narrow|neither seats|copies? a ban|no act|does not count|not a rung|no direction|changes nothing', t): out.add('not-counted')
    if re.search(r'no rung|multi-subject', t): out.add('no-rung')
    return out


def fits(result, said):
    """Does a rule whose line names `said` name this result? None when the line names none."""
    many = {'not-counted': {'not-counted'}, 'other-topic': {'no-rung'}, 'no-rung': {'no-rung', 'direction-only', 'not-counted'}}
    return bool(said & many.get(result, {result})) if said else None


# ---- a run folder ----

def run_id(folder, root):
    r = os.path.relpath(os.path.realpath(guard(folder)), os.path.realpath(root))
    if r.startswith('..') or r == '.': raise Refused(f'{folder} is not under {root}: a record names its files from there (--root)')
    return r


def proof_tools(folder):
    """The proof test's own code (e1lib.py, k4.py), run from its folder: the test is pinned there and is not part of this repo."""
    old = sys.dont_write_bytecode; sys.dont_write_bytecode = True; sys.path.insert(0, guard(os.path.abspath(folder)))   # nothing is written in a finished run
    try: import e1lib, k4
    finally: sys.path.pop(0); sys.dont_write_bytecode = old
    if os.path.dirname(os.path.realpath(e1lib.__file__)) != os.path.realpath(folder): raise Refused(f'{folder}: another proof test is already loaded')
    return e1lib, k4


def run_only(e1):
    """Rules a proof test used that were never in the store."""
    t = e1.SUPPORT_TEXT
    return {e1.SUPPORT: {'version': body_hash(t), 'coder_line': t, 'line_version': sha(t), 'status': 'run-only proposal (D122), withdrawn (D124)', 'said': None}}
