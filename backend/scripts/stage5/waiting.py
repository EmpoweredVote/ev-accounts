"""What waits on Chris: the per-topic list file and its writer (stance-skills project 2, spec 2026-12-12 §6).

  python3 -I scripts/stage5/waiting.py add --research <dir> --kind K --topic T [--unit xx] [--short s] --blocks B
                                           --what "…" --answer-with "…" [--people id,…] [--bills id,…]
  python3 -I scripts/stage5/waiting.py close --research <dir> --id ID --by "<who>" --how "…"

<dir> is the topic's research folder (s3-prep-<topic>); the list is <dir>/waiting.jsonl, one JSON object per line:
  {"id": "<kind>.<topic>.<unit|all>.<short>", "kind", "topic", "unit": str|null, "blocks", "what", "answer_with",
   "people": [politician_id], "bills": [bill_id], "at": iso, "closed": null | {"at", "by", "how"}}
It is append-only: closing appends a new line with the same id and `closed` set, and the last line per id wins.

add     prints the id. <short> is --short (a-z, 0-9 and -), else the first 10 hex of the sha256 of what, people and
        bills. The same id while it is open is no new line (the first line's text stays); a closed id added again is
        a new, open line. A person is a politician id: a value with a space is refused (never a name).
close   appends the closing line. An id already closed: no new line, exit 0. An id not in the list: exit 2.
Exit 2 on a bad argument or a list line that does not read; nothing written.

kind    batch-held (desk.py, an auto_yes.py check holds a batch)  row-held (desk.py, a review row the automatic
        approval left pending)  bill-split (two bill readers disagree)  fault (a command failed)  question (a slim
        session's STOP question that is not a ruling)  decision (the season review decision, spec §9.0).
blocks  topic | batch | leg | step | none.

open_items(research) -> [item]: the open items (last line per id, `closed` null). No file is no items; a line that is
not JSON or has no id raises BadList, naming the line. auto_yes.py's no-held-person condition reads bill-split
items through it. `npm run waiting --prefix backend` (scripts/rulings/waiting.ts) reads every list.
"""
import argparse, datetime, fcntl, hashlib, json, os, re, sys

FILE = 'waiting.jsonl'
KINDS = ('batch-held', 'row-held', 'bill-split', 'fault', 'question', 'decision')
BLOCKS = ('topic', 'batch', 'leg', 'step', 'none')
SHORT = re.compile(r'^[a-z0-9][a-z0-9-]*$')
TOKEN = re.compile(r'^[A-Za-z0-9][A-Za-z0-9._:-]*$')   # a topic, unit, person or bill id: no spaces


class BadList(Exception):
    pass


def path_of(research): return os.path.join(research, FILE)


def now(): return datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def latest(research):
    """{id: the last line for that id}, in first-seen order. Raises BadList on a line that does not read."""
    p = path_of(research)
    if not os.path.exists(p): return {}
    last = {}
    for n, l in enumerate(open(p, encoding='utf-8').read().splitlines(), start=1):
        if not l.strip(): continue
        try: it = json.loads(l)
        except ValueError: raise BadList(f'{p} line {n} is not JSON.')
        if not isinstance(it, dict) or not it.get('id'): raise BadList(f'{p} line {n} has no id.')
        last[it['id']] = it
    return last


def open_items(research):
    """The open items of <research>/waiting.jsonl: the last line per id, where `closed` is null."""
    return [it for it in latest(research).values() if it.get('closed') is None]


def item_id(kind, topic, unit, short): return f'{kind}.{topic}.{unit or "all"}.{short}'


def _append(research, line):
    os.makedirs(research, exist_ok=True)
    with open(path_of(research), 'a', encoding='utf-8') as fh:
        fh.write(json.dumps(line, ensure_ascii=False) + '\n')


class _Lock:
    """One writer at a time: read, decide, append under an exclusive lock on a side file."""
    def __init__(self, research): self.p = os.path.join(research, '.waiting.lock')
    def __enter__(self):
        os.makedirs(os.path.dirname(self.p), exist_ok=True); self.fh = open(self.p, 'a'); fcntl.flock(self.fh, fcntl.LOCK_EX); return self
    def __exit__(self, *a): fcntl.flock(self.fh, fcntl.LOCK_UN); self.fh.close()


def add(research, kind, topic, blocks, what, answer_with, unit=None, short=None, people=(), bills=()):
    """(id, added). Raises ValueError on a bad argument, BadList on a list that does not read; nothing written."""
    people = [p.strip() for p in people if p and p.strip()]; bills = [b.strip() for b in bills if b and b.strip()]
    if kind not in KINDS: raise ValueError(f'--kind {kind!r}: one of {", ".join(KINDS)}')
    if blocks not in BLOCKS: raise ValueError(f'--blocks {blocks!r}: one of {", ".join(BLOCKS)}')
    if not TOKEN.match(topic or ''): raise ValueError(f'--topic {topic!r}: the topic key (or all), no spaces')
    if unit is not None and not TOKEN.match(unit): raise ValueError(f'--unit {unit!r}: the unit, e.g. the state code')
    for p in people:
        if not TOKEN.match(p): raise ValueError(f'--people {p!r}: politician ids only, never a name')
    for b in bills:
        if not TOKEN.match(b): raise ValueError(f'--bills {b!r}: bill ids, no spaces')
    if not (what or '').strip(): raise ValueError('--what is empty: say what waits')
    if not (answer_with or '').strip(): raise ValueError('--answer-with is empty: give the one command that answers it')
    if short is None: short = hashlib.sha256(json.dumps([what.strip(), people, bills]).encode()).hexdigest()[:10]
    if not SHORT.match(short): raise ValueError(f'--short {short!r}: a-z, 0-9 and - only')
    iid = item_id(kind, topic, unit, short)
    with _Lock(research):
        have = latest(research).get(iid)
        if have is not None and have.get('closed') is None: return iid, False
        _append(research, {'id': iid, 'kind': kind, 'topic': topic, 'unit': unit, 'blocks': blocks, 'what': what.strip(),
                           'answer_with': answer_with.strip(), 'people': people, 'bills': bills, 'at': now(), 'closed': None})
    return iid, True


def close(research, iid, by, how):
    """True when a closing line was appended; False when the id was already closed. Raises KeyError for an unknown id."""
    if not (by or '').strip() or not (how or '').strip(): raise ValueError('--by and --how are both needed')
    with _Lock(research):
        have = latest(research).get(iid)
        if have is None: raise KeyError(iid)
        if have.get('closed') is not None: return False
        _append(research, {**have, 'closed': {'at': now(), 'by': by.strip(), 'how': how.strip()}})
    return True


def main():
    ap = argparse.ArgumentParser(prog='waiting.py', description=__doc__.split('\n\n')[0])
    sub = ap.add_subparsers(dest='cmd', required=True)
    a = sub.add_parser('add')
    a.add_argument('--research', required=True); a.add_argument('--kind', required=True); a.add_argument('--topic', required=True)
    a.add_argument('--unit'); a.add_argument('--short'); a.add_argument('--blocks', required=True); a.add_argument('--what', required=True)
    a.add_argument('--answer-with', required=True); a.add_argument('--people', default=''); a.add_argument('--bills', default='')
    c = sub.add_parser('close')
    c.add_argument('--research', required=True); c.add_argument('--id', required=True); c.add_argument('--by', required=True); c.add_argument('--how', required=True)
    o = ap.parse_args()
    try:
        if o.cmd == 'add':
            iid, new = add(o.research, o.kind, o.topic, o.blocks, o.what, o.answer_with, unit=o.unit, short=o.short,
                           people=o.people.split(','), bills=o.bills.split(','))
            print(iid)
            if not new: print('already open: no new line', file=sys.stderr)
        else:
            done = close(o.research, o.id, o.by, o.how)
            print(f'{o.id}: ' + ('closed' if done else 'already closed: no new line'))
    except KeyError as e:
        print(f'no item {e.args[0]!r} in {path_of(o.research)}; nothing written', file=sys.stderr); sys.exit(2)
    except (ValueError, BadList) as e:
        print(f'{e} Nothing written.', file=sys.stderr); sys.exit(2)


if __name__ == '__main__':
    main()
