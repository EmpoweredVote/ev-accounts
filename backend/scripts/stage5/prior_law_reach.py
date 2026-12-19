"""Reach gate for prior law (W1 C3b, 2026-12-18): does the quoted text of each `<bill>.prior-law.<section>.txt` file in
the store reach the reader prompts that `bill_readers.py prompts` builds for that bill?

usage: python3 -I scripts/stage5/prior_law_reach.py [<bill>...] [--store <dir>] [--profile <json>] [--ds <dir>]
                                                    [--dates <tsv>] [--out <dir> | --prompts <dir>] [--workers 8]
                                                    [--expect <n>]

The bills are every bill with a `<bill>.prior-law.*.txt` file under <store>/instruments/*/ (or the bills named). For
each bill the real prompts are built by running `bill_readers.py prompts` (STAGE5_NO_NODE=1, no model call) on a
table that flags that bill alone, with the topic profile (default: gun-policy's), --ds and --dates, into
<out>/<bill>/ (default: a temporary folder). --prompts <dir> reads prompts already built there instead
(<dir>/<bill>/<bill>/reader-1.md), so a tampered store can be checked against prompts built from the real one.

The fingerprint of a file is the first and the last 12 words of its quoted text (every line that is not a `# `
header line, less our own "What the bill changes" paragraphs), read here, not by the code under test. Each of
our own paragraphs must be absent: its first 12 words in either prompt is a `miss` (D34). Whitespace is collapsed on both sides. One row per file:
  bill | file | words | first-12 in reader 1/2 | last-12 in reader 1/2 | verdict | reason
Verdicts: `ok` (both fingerprints in both prompts); `cut` (the first fingerprint is in both prompts, the last is not,
and both prompts carry the "cut at" note naming the file as "prior law, <section>": the CITED_MAX cut, said and named); `miss`
(anything else, a prompt not built included). Exit 1 on any `miss`, or when --expect is given and the number of
bills examined differs. The count of bills and files examined is printed last."""
import glob, json, os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from _args import opt
import bill_table

USAGE = __doc__.split('\n\n')[1]
GH = os.path.expanduser('~/Documents/GitHub')
R = os.path.join(GH, '.planning/research')
PROFILE = os.path.join(R, 's3-prep-gun-policy/stage5/topic-profile.json')
DS = os.path.join(R, 's3-prep-gun-policy/stage5/legiscan/ds')
DATES = os.path.join(R, 'cited-law/run-2026-12-15/dates.tsv')
N = 12
CUT = re.compile(r'\(The law above is cut at [\d,]+ characters; the rest is not shown\. Cut short or left out: (.*?)\.\)(?=\s|$)', re.S)   # the prompt is read with its whitespace collapsed: the note ends at ".)" then a space


def words(s): return s.split()


OURS = re.compile(r'^\s*What the bill changes\b')   # our own summary paragraphs: they must NOT reach the prompt (D34)


def fingerprint(path):
    """(first 12 words, last 12 words, word count, section, [first 12 words of each of our own paragraphs]) of a
    prior-law file's quoted text: the state's words only, our "What the bill changes" paragraphs apart."""
    lines = open(path, encoding='utf-8').read().split('\n')
    paras = re.split(r'\n[ \t]*\n', '\n'.join(l for l in lines if not l.startswith('# ')))
    ours = [' '.join(words(p)[:N]) for p in paras if OURS.match(p)]
    w = words(' '.join(p for p in paras if not OURS.match(p)))
    head = lines[0][2:].split(' | ') if lines and lines[0].startswith('# ') else []
    section = head[2].strip() if len(head) > 2 else ''
    return ' '.join(w[:N]), ' '.join(w[-N:]), len(w), section, ours


def prior_files(store, only):
    out = {}
    for f in sorted(glob.glob(os.path.join(store, 'instruments', '*', '*.prior-law.*.txt'))):
        b = os.path.basename(f).split('.prior-law.')[0]
        if not only or b in only: out.setdefault(b, []).append(f)
    return out


def build(b, store, out, prof):
    """Run bill_readers.py prompts for bill b alone; '' or the reason no prompt was made."""
    xx = b.split('-')[0].lower()
    d = os.path.join(out, b); os.makedirs(d, exist_ok=True)
    t = os.path.join(d, f'bill-table-{xx}.json')
    topic = json.load(open(prof))['topic_key']
    json.dump({'topic_key': topic, 'bills': {b: {'rung': None, 'flag': 'prior-law reach check'}}}, open(t, 'w'))
    p = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'bill_readers.py'), 'prompts', '--profile', prof, '--table', t,
                        '--state', xx, '--out', d, '--store', store, '--ds', opt('--ds', DS), '--dates', opt('--dates', DATES)],
                       capture_output=True, text=True, env={**os.environ, 'STAGE5_NO_NODE': '1'})
    if p.returncode or not os.path.exists(os.path.join(d, b, 'reader-1.md')):
        return 'no prompt: ' + ' / '.join((p.stderr or p.stdout).strip().splitlines()[-2:])
    return ''


def main():
    store = opt('--store', bill_table.STORE)
    only = {a for a in sys.argv[1:] if re.match(r'^[A-Z]{2}-[A-Z]+\d*-', a)}
    files = prior_files(store, only)
    paths = bill_table.instrument_paths(store)
    given = opt('--prompts')
    out = given or opt('--out') or tempfile.mkdtemp(prefix='prior-law-reach-')
    why = {}
    if not given:
        prof = opt('--profile', PROFILE)
        todo = [b for b in files if b in paths]
        with ThreadPoolExecutor(max_workers=int(opt('--workers', '8'))) as ex:
            for b, w in zip(todo, ex.map(lambda b: build(b, store, out, prof), todo)): why[b] = w
        print(f'prompts built in {out}', file=sys.stderr)
    print('bill\tfile\twords\tfirst12_r1\tfirst12_r2\tlast12_r1\tlast12_r2\tverdict\treason')
    tally, missed = {}, []
    for b, fs in files.items():
        texts = {}
        for n in (1, 2):
            p = os.path.join(out, b, b, f'reader-{n}.md')
            texts[n] = ' '.join(words(open(p, encoding='utf-8').read())) if os.path.exists(p) else None
        for f in fs:
            first, last, nw, section, ours = fingerprint(f)
            leak = [o for o in ours if any(texts[n] and o in texts[n] for n in (1, 2))]
            fh = [bool(texts[n]) and first in texts[n] for n in (1, 2)]
            la = [bool(texts[n]) and last in texts[n] for n in (1, 2)]
            if b not in paths: v, reason = 'miss', 'no instrument file in the store'
            elif texts[1] is None or texts[2] is None: v, reason = 'miss', why.get(b) or 'no prompt in ' + out
            elif leak: v, reason = 'miss', f'our own "What the bill changes" paragraph is in the prompt ({len(leak)})'
            elif all(fh) and all(la): v, reason = 'ok', ''
            elif all(fh):
                notes = [CUT.search(texts[n]) for n in (1, 2)]
                named = all(m and section and 'prior law, ' + ' '.join(words(section)) in m.group(1) for m in notes)   # the label cited_block cuts
                v, reason = ('cut', 'cut at CITED_MAX; the note names it') if named else ('miss', 'the end is not in the prompt and no cut note names it')
            else: v, reason = 'miss', 'the quoted text is not in the prompt'
            tally[v] = tally.get(v, 0) + 1
            if v == 'miss': missed.append(b)
            yn = lambda x: 'yes' if x else 'no'
            print(f'{b}\t{os.path.basename(f)}\t{nw}\t{yn(fh[0])}\t{yn(fh[1])}\t{yn(la[0])}\t{yn(la[1])}\t{v}\t{reason}')
    nb, nf = len(files), sum(len(x) for x in files.values())
    print(f'\nSUMMARY examined {nb} bill(s), {nf} file(s): ' + ', '.join(f'{k} {n}' for k, n in sorted(tally.items())))
    bad = False
    if missed:
        print(f'MISSED ({len(set(missed))} bill(s)): ' + ', '.join(sorted(set(missed)))); bad = True
    if opt('--expect') and int(opt('--expect')) != nb:
        print(f'EXPECTED {opt("--expect")} bill(s), examined {nb}'); bad = True
    if bad: sys.exit(1)
    print('every prior-law file reaches both reader prompts (or is cut and named)')


if __name__ == '__main__':
    main()
