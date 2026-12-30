"""The decision checker's precedent index and gate G1 (spec 2026-12-16 §4.2): a decision must agree with the bills
already decided under the same ruling.

The key is the ruling. Each active ruling of the topic names example bills in its `coder_line` and its proposal
readings: its instances. An instance's answer is its current bill-table row ("rung n" or "no-rung"), from any
bill-table-xx.json in the stage5 folder or one folder below (backups, parts and agent copies are not read). Rows settled
by the readers or the checker, and rows still flagged (the author's guess), are never precedent; every other row passed stop 1 and the season
review. An example with no row is no example (`missing`). Bills are matched by full row key only ("SD-HB-1182-2020",
case folded): a human form ("HB 1182") names no state or year.

G1: take the rulings both readers cite (when they share none, the union). For each with an instance other than the bill
itself, an answer outside that ruling's instance answers is a conflict. Set membership, not uniformity: one ruling can
name bills at two rungs. A ruling whose examples sit both on a rung and on no rung decides by each bill's facts: its
mismatch is `mixed`, not a conflict. No cited ruling with an instance, or only mixed mismatches: no precedent (not a
block; recorded). A ruling of a scope kind (record-kind, source) is never a conflict: listed as `scope`.
"""
import glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
import blocked

KEY = re.compile(r'\b[A-Za-z]{2}-[A-Za-z]+-\d+-\d{4}\b')
NOT_PRECEDENT = ('readers', 'checker')
# a ruling of these kinds says which records count or where to look, not which rung: the rungs of its example bills are
# incidental, so a mismatch is `scope`, never a conflict (2026-12-18: s5-main-subject held 5 right answers on the replay
# and caught none; measured for harm on the replay and the 12-17 live run, 5 right released, 0 wrong)
SCOPE_KINDS = ('record-kind', 'source')


def label(r): return 'no-rung' if r is None else f'rung {r}'


def instance_text(path):
    """The coder_line and the proposal readings of a ruling file: the words that name its example bills. Never the
    cost, the search notes or the body, which can name counter-examples."""
    lines = open(path, encoding='utf-8').read().split('\n')
    end = next((i for i in range(1, len(lines)) if lines[i].strip() == '---'), len(lines))
    head = lines[1:end]
    # only the reading chosen names examples (m11, fixed 2026-12-18): an accepted answer takes the recommendation's
    # letter; with no letter on file every reading counts, as before
    rec = next((re.match(r"\s*recommend:\s*['\"]?([A-Z])\b", ln) for ln in head if re.match(r'\s*recommend:', ln)), None)
    accepted = any(re.match(r'\s*decision:\s*accept\b', ln) for ln in head)
    chosen = rec.group(1) if rec and accepted else None
    out, mode, keep = [], None, True
    for ln in head:
        if re.match(r'\S', ln): mode = 'line' if ln.startswith('coder_line:') else None
        elif re.match(r'  \S', ln): mode = 'readings' if ln.strip().startswith('readings:') else (None if mode != 'line' else mode)
        if mode == 'readings':
            m = re.match(r"    - ['\"]?([A-Z]):", ln)
            if m: keep = chosen is None or m.group(1) == chosen
            if not keep: continue
        if mode: out.append(ln)
    return '\n'.join(out)


def table_rows(stage5):
    rows = {}
    for f in sorted(glob.glob(os.path.join(stage5, 'bill-table-*.json'))):   # top level only, as rule_impact.load_rows: a copy in a subfolder is stale (final review I4)
        if not re.fullmatch(r'bill-table-[a-z]{2}\.json', os.path.basename(f)): continue
        for b, r in json.load(open(f))['bills'].items(): rows[b.upper()] = (b, r)
    return rows


class Index:
    def __init__(self, rulings_dir, stage5, topic, exclude=frozenset()):
        rows = table_rows(stage5)
        excl = {re.sub(r'-\d{4}$', '', b.upper()) for b in exclude}   # a left-out bill's twins too (final review C1)
        self._inst, self.missing, self.scope = {}, {}, set()
        for f in sorted(glob.glob(os.path.join(rulings_dir, '*.md'))):
            try: fm = blocked.front(f)
            except blocked.Unreadable: continue
            if fm.get('status') != 'active': continue
            tp = fm.get('topics')
            if not (tp == 'all' or (isinstance(tp, list) and topic in tp)): continue
            inst, miss = {}, []
            for k in dict.fromkeys(m.group(0).upper() for m in KEY.finditer(instance_text(f))):
                if re.sub(r'-\d{4}$', '', k) in excl: continue
                if k not in rows: miss.append(k); continue
                b, r = rows[k]
                if r.get('settled_by') in NOT_PRECEDENT or (r.get('flag') or '').strip(): continue   # a flagged row holds only a guess
                inst[b] = label(r.get('rung'))
            self._inst[fm['id']] = inst
            if fm.get('kind') in SCOPE_KINDS: self.scope.add(fm['id'])
            if miss: self.missing[fm['id']] = miss

    def instances(self, ruling_id):
        return dict(self._inst.get(ruling_id, {}))

    def g1(self, answer, cited, bill):
        a, b = (list(dict.fromkeys(c or [])) for c in (cited + [[], []])[:2])
        rulings = [r for r in a if r in b] or list(dict.fromkeys(a + b))
        consulted = {r: {k: v for k, v in self.instances(r).items() if k.upper() != bill.upper()} for r in rulings}
        scope = [r for r in rulings if r in self.scope]
        live = {r: v for r, v in consulted.items() if v and r not in self.scope}
        # a ruling whose examples sit on a rung and on no rung decides by each bill's facts: a mismatch is `mixed`, not a
        # conflict (replay 2026-12-16: s5-two-way-bills held 9 right answers and caught 1)
        onoff = lambda v: 'no-rung' in set(v.values()) and any(x != 'no-rung' for x in v.values())
        miss = [r for r, v in live.items() if answer not in set(v.values())]
        mixed = [r for r in miss if onoff(live[r])]
        conflicts = [r for r in miss if r not in mixed]
        result = 'conflict' if conflicts else 'pass' if len(live) > len(mixed) else 'no-precedent'
        return {'result': result, 'rulings': rulings, 'consulted': consulted, 'conflicts': conflicts, 'mixed': mixed, 'scope': scope}
