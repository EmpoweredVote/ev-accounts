"""Which rows of a batch carry a text or rung from before the code file was last corrected?

    python3 -I scripts/stage5/stale_text.py <batch dir>...      exit 0 none, 2 at least one (or nothing to compare)

A batch is a copy of the code files made when it was built. When a code is corrected after that, the write puts the
old text in the draft, and the read-back does not see it: it compares the draft with the batch (fossil fuels, r41ak,
2026-12-27, three people). A row is stale when the text or rung it was BUILT with (research-stage5-1.csv) and the one
it has NOW (research.csv) both differ from the code file. A row edited in the batch after a build from the same code
is not stale: only the first differs. desk.py write runs this before every write. Names people by id only.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
import csv, json


def rows(path):
    with open(path, newline='') as h: return {r['full_name']: (r['reasoning'].strip(), rung(r['value'])) for r in csv.DictReader(h)}


def rung(v): return str(v if v is not None else 0).strip().removesuffix('.0') or '0'


def stale(B, codes):
    """(politician ids whose built and present text or rung both differ from the code file, rows compared)."""
    built, now = rows(f'{B}/research-stage5-1.csv'), rows(f'{B}/research.csv')
    people = json.load(open(f'{B}/politicians.json')); out, n = [], 0
    for p in people if isinstance(people, list) else people['politicians']:
        name, pid = p['full_name'], p.get('politician_id') or p['id']; f = f'{codes}/{pid}.json'
        if name not in now or name not in built or not os.path.exists(f): continue
        c = json.load(open(f)); code = (c['reasoning'].strip(), rung(c.get('value'))); n += 1
        if any(built[name][i] != code[i] and now[name][i] != code[i] for i in (0, 1)): out.append(pid)
    return out, n


def of_batch(B):
    """stale() for a batch directory with a recipe.json; ([], 0) when it holds no first dry run to compare."""
    if not all(os.path.exists(f'{B}/{f}') for f in ('research-stage5-1.csv', 'research.csv', 'politicians.json')): return [], 0
    c = json.load(open(f'{B}/recipe.json'))
    return stale(B, c.get('codes') or f"{c['stage5']}/codes")


if __name__ == '__main__':
    bad = not sys.argv[1:]
    for B in sys.argv[1:]:
        ids, n = of_batch(B.rstrip('/')); bad = bad or bool(ids) or not n
        print(f"{B}: {n} rows compared, {len(ids)} stale{': ' + ', '.join(ids) if ids else ''}")
    sys.exit(2 if bad else 0)
