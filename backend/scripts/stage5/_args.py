"""Tiny argv helpers shared by the Stage 5 batch tools (run each tool with python3 -I from any directory).

An option the running tool does not have stops it (exit 2), before it reads or writes anything: a check run from an older
copy ignored an option that copy lacked, and the run read as "no differences" (2026-12-22). The options a tool has are the
`--words` written in its own file and in the tools of this folder it imports, so nothing needs a second list. Importing
this module is enough; a tool that reads sys.argv itself is covered too.
"""
import os, re, sys

HERE = os.path.dirname(os.path.realpath(__file__))
OPTION = re.compile(r'--[a-z][a-z0-9-]*')


def known_options(path):
    """Every `--option` named in the tool at `path` and in the modules beside it or in this folder that it imports."""
    out, todo, seen = set(), [os.path.realpath(path)], set()
    while todo:
        p = todo.pop()
        if p in seen or not os.path.exists(p): continue
        seen.add(p)
        text = open(p, encoding='utf-8', errors='replace').read()
        if p != os.path.realpath(__file__): out |= set(OPTION.findall(text))
        names = [n for a, b in re.findall(r'^\s*(?:from\s+(\w+)\s+import|import\s+([\w ,]+))', text, re.M)
                 for n in ([a] if a else [x.split()[0] for x in b.split(',') if x.split()])]
        todo += [os.path.join(d, n + '.py') for n in names for d in (os.path.dirname(p), HERE)]
    return out


def refuse_unknown():
    main = getattr(sys.modules.get('__main__'), '__file__', None)
    if not main or not os.path.realpath(main).startswith(os.path.dirname(HERE) + os.sep): return   # imported by something else
    strange = [a for a in sys.argv[1:] if OPTION.fullmatch(a.split('=', 1)[0])]
    if strange: strange = [a for a in strange if a.split('=', 1)[0] not in known_options(main) | {'--help'}]
    if strange:
        print(f'{os.path.basename(main)}: no such option {", ".join(strange)}. Nothing was done. Check the spelling, and that this copy of the tool is up to date.', file=sys.stderr)
        raise SystemExit(2)


refuse_unknown()


def opt(name, default=None, required=False, usage=''):
    a = sys.argv
    if name in a and a.index(name) + 1 < len(a): return a[a.index(name) + 1]
    if required: raise SystemExit(f'missing {name}. usage: {usage}')
    return default


def opts(name):
    a = sys.argv
    return [a[i + 1] for i, x in enumerate(a) if x == name and i + 1 < len(a)]


def positional(n, usage):
    out, skip = [], False
    for x in sys.argv[1:]:
        if skip: skip = False; continue
        if x.startswith('--'): skip = True; continue
        out.append(x)
    if len(out) < n: raise SystemExit('usage: ' + usage)
    return out
