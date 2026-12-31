"""Step 7's plan, roll calls and pairs for a batch whose people sit in several states (run_recipe.py calls it when
recipe.json holds "vote_states").

Why: state_legiscan.py reads one state, with that state's host and flags. School vouchers os-07 (2026-12-31) moved 18
people of twelve states whose old votes stay cited; the recipe could run step 7 for one of them only, and the write
gate rightly refused a batch whose step 7 had not run.

  "vote_states": [{"state": "PA", "official_host": "www.palegis.us"}, {"state": "WA", "official_host": "app.leg.wa.gov",
                   "legiscan_args": "--session-start odd"}]

  python3 -I scripts/stage5/state_votes_multi.py <batch dir> <store findings dir> --topic <key>

Each state runs in its own copy of the batch's top-level files (<batch>/legiscan/by-state/<st>/), so no state overwrites
another's vote-pages.json. The states' files are then joined under <batch>/legiscan/, where the rest of step 7 reads
them. It stops when a state of the batch's unit is not listed (its votes would be left out and nobody would hear of it),
and when any state's command fails."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, positional
import csv, json, shlex, shutil, subprocess
from concurrent.futures import ThreadPoolExecutor

USAGE = 'state_votes_multi.py <batch dir> <findings dir> --topic <key>'
JSONS = ('needs.json', 'rollcall-hits.json', 'rollcall-map.json', 'sponsor-own-page.json', 'sponsor-text-no-line.json', 'unmapped.json', 'vote-pages.json')
CSVS = ('pairs.csv', 'sponsor-text-lines.csv')
HERE = os.path.dirname(os.path.abspath(__file__)); BACKEND = os.path.normpath(os.path.join(HERE, '..', '..'))


def unlisted(recipe):
    """The states of the batch's unit that vote_states does not name."""
    unit = {u.split(':')[1].strip().upper() for u in (recipe.get('unit') or '').split(',') if ':' in u}
    return sorted(unit - {v['state'].upper() for v in recipe['vote_states']})


def commands(d, findings, topic, v):
    st, host = v['state'].upper(), v['official_host']; more = shlex.split(v.get('legiscan_args') or '')
    tool = ['python3', '-I', os.path.join(HERE, 'state_legiscan.py')]
    return [tool + ['plan', d, findings, '--state', st, '--host', host, *more],
            ['npx', 'tsx', '--env-file=.env', 'scripts/stage5/legiscan-rollcalls.ts', st, f'{d}/legiscan/vote-pages.json', f'{d}/legiscan/rollcall-hits.json'],
            tool + ['pairs', d, findings, '--state', st, '--host', host, '--topic', topic, *more]]


def join(folders, out):
    """One set of files from the states' own. A list is added to, a map is merged; two states never share a key's value."""
    n = {}
    for f in JSONS:
        got = [json.load(open(os.path.join(d, f))) for d in folders if os.path.exists(os.path.join(d, f))]
        if not got: continue
        if len({type(x) for x in got}) != 1: sys.exit(f'{f}: a list in one state and a map in another')
        if isinstance(got[0], list): all_ = [r for x in got for r in x]
        else:
            all_ = {}
            for x in got:
                for k, val in x.items():
                    if k in all_ and all_[k] != val: sys.exit(f'{f}: two states give {k} different values')
                    all_[k] = val
        json.dump(all_, open(os.path.join(out, f), 'w'), indent=1); n[f] = len(all_)
    for f in CSVS:
        got = [list(csv.reader(open(os.path.join(d, f), newline=''))) for d in folders if os.path.exists(os.path.join(d, f))]
        got = [x for x in got if x]
        if not got: continue
        if len({tuple(x[0]) for x in got}) != 1: sys.exit(f'{f}: the states print different columns')
        with open(os.path.join(out, f), 'w', newline='') as h: csv.writer(h).writerows([got[0][0]] + [r for x in got for r in x[1:]])
        n[f] = sum(len(x) - 1 for x in got)
    return n


def main():
    b, findings = positional(2, USAGE); b, findings = os.path.abspath(b), os.path.abspath(findings); topic = opt('--topic', required=True, usage=USAGE)
    recipe = json.load(open(f'{b}/recipe.json')); left = unlisted(recipe)
    if left: sys.exit(f'recipe.json "vote_states" does not name {", ".join(left)}, and the batch holds people of it: their votes would be left out')
    root = f'{b}/legiscan/by-state'; shutil.rmtree(root, ignore_errors=True)
    for f in JSONS + CSVS:   # an earlier run's files never stand in for a state that gives none now
        if os.path.exists(f'{b}/legiscan/{f}'): os.remove(f'{b}/legiscan/{f}')

    def one(v):
        d = f"{root}/{v['state'].lower()}"; os.makedirs(f'{d}/legiscan'); said = ''
        for f in os.listdir(b):
            if os.path.isfile(f'{b}/{f}') and f.endswith(('.json', '.csv', '.txt')): shutil.copyfile(f'{b}/{f}', f'{d}/{f}')
        env = {**os.environ, 'ADMIN_INGEST_TOKEN': 'placeholder'}
        if env.get('LEGISCAN_DATASETS'): env['LEGISCAN_DATASET_STATES'] = v['state'].upper()
        for cmd in commands(d, findings, topic, v):
            p = subprocess.run(cmd, cwd=BACKEND, env=env, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT); said += p.stdout
            if p.returncode: return p.returncode, said
        return 0, said
    with ThreadPoolExecutor(4) as ex: done = list(ex.map(one, recipe['vote_states']))
    bad = []
    for v, (code, said) in zip(recipe['vote_states'], done):
        print(f"-- {v['state'].upper()}: exit {code}"); print('\n'.join('   ' + l[:300] for l in said.strip().splitlines()[-6 if not code else -30:]))
        if code: bad.append(v['state'].upper())
    if bad: sys.exit(f'step 7 failed for {", ".join(bad)}')
    print('joined:', join([f"{root}/{v['state'].lower()}/legiscan" for v in recipe['vote_states']], f'{b}/legiscan'))


if __name__ == '__main__': main()
