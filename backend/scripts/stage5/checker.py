"""The decision checker (spec docs/superpowers/specs/2026-12-16-bill-readers-decision-checker-design.md): it decides each
flagged bill the rulings do not settle, tests the decision, applies what passes, holds the rest, and reverses a
decision a later precedent contradicts. It takes Chris out of stop 1 once he turns the readers on.

usage: python3 -I scripts/stage5/checker.py decide  --profile <json> --table <bill-table-xx.json> --dir <reader run dir>
                                                    [--store <dir>] [--rulings <dir>] [--model <id>] [--seed <n>]
                                                    [--no-third] [--leave-out --row-dir <dir>]
       python3 -I scripts/stage5/checker.py apply   --profile <json> --table <bill-table-xx.json> --dir <reader run dir>
                                                    [--store <dir>] [--rulings <dir>] [--saved-root <dir>]
         A sampled bill is sealed before its settle; a refused settle voids the seal; a reopened bill applied again
         with another answer is resealed beside its first seal (shadow.py reseal_decision, void_seal).
       python3 -I scripts/stage5/checker.py reverse --profile <json> [--rulings <dir>]
       python3 -I scripts/stage5/checker.py third   prepare --profile <json> --dir <run dir> --option sonnet|method|both
                                                    [--panel-option <option>|opus] [--method-dir <dir>]   (Claude only; see third())
       python3 -I scripts/stage5/checker.py panel   prepare|load --profile <json> --dir <reader run dir> [--store <dir>]
                                                    [--decision-models a,b] [--model <G3 id>]   (spec 2026-12-18; see panel())

decide   For every bill flagged in --table (a flag about an earlier version, per_vote, is left for the runner, as the
         readers leave it), the gates in order, free before paid; the first that fails holds the bill:
           G0 readers   both reader files valid and the same answer, neither ask-chris nor cannot-read
                        (bill_readers.sort_pair). Reader 2 read the prompt re-ordered, so agreement is also stability.
           G1 precedent the rulings both readers cite (else the union): the answer must be among the answers of each
                        one's example bills (_precedent.py). No example: "no precedent", not a block.
           G2 impact    rule_impact.impact() on the change: any warning sign but `gated` holds; a run that cannot read
                        (NoVerdict) holds.
           GQ quote     Claude only (2026-12-21, D83): every quote the answer rests on is in the operative text, not
                        only in struck words or the title (bill_table.quote_in_operative); free, after G0.
           G3 third     Claude only: the saved answers of the bill's G3 identities (`third prepare`, then wave.py), each
                        the same answer; a missing one holds. Outside (`independence: outside`): another vendor's
                        model through OpenRouter (_openrouter.py; default qwen/qwen4-max, the 2026-12-16 bake-off)
                        reads reader 1's prompt and must give the same answer. --no-third skips it and holds every bill
                        that reached it (a decision is never applied with a gate unrun).
         Writes <dir>/decisions.jsonl, one line per bill (rewritten whole each run): bill, answer, result
         (apply|hold), held_by (G0..G3|null), why, g0..g3, sampled (sha256(seed+bill) in the lowest tenth: the blind
         spot-check, spec 5.2), tokens. It runs reverse first (not with --leave-out). A bill whose G3 answer is on file for the same answer and model is not asked
         again. --leave-out (the replay): the bill is left out of the precedent index, and G2 reads
         <row-dir>/<bill>.json as its row and its backers as uncoded. Prints the tokens used; exit 0, 2 on bad input.
         Reader's record (an option, off by default; _reader_record.py): when the prompts asked for it, each fault in a
         returned record is printed and kept in `record_faults`. No gate reads it. Prompts and exam.json that disagree on
         the option stop the command. `replay prepare` and `canary add` take --with-record; the exam they lead to says so.
         They also take --hide-whole [--twins <json>] (off by default; _hide.py): the example that names the bill or a
         twin is cut from the rules whole, instead of showing "[a bill]" beside its answer.
         Text fault (ruling gun-policy.s5-unshown-change-prior-law): a bill for which `bill_readers.py prompts` wrote
         <dir>/<bill>/text-fault.json instead of reader prompts is held at G0, kind text-fault, with its reason ("cannot
         read the change: ..."), whatever reader files the folder holds; apply files it as a fault; the panel never
         takes it (PANEL_KINDS); the summary line lists every one.
         The panel route (spec 2026-12-18): an abstain or split G0 hold gets g0.panel = due; once `checker.py panel`
         wrote a decided <dir>/<bill>/panel.json, the panel's answer faces G1 (the judge's rulings), G2 and G3 (never a
         deciding company), with decided_by = panel, and is sampled until the panel stratum's verdict passes. An
         unsettled panel keeps the G0 hold. apply settles it with the judge's clause; reverse reads the judge's rulings;
         it is sealed as `panel` (or `before-switch-panel`) and brakes on its own misses.
apply    Refused (exit 2) unless the profile says "bill_readers_calibrated": true: Chris's switch, which this tool
         never sets. Settles each `apply` line still flagged with `bill_table.py settle --by checker --checks
         <dir>/<bill>/checks.json` (--rung with a reader's quote, then the third model's, when the rung changes). A
         held bill keeps its flag (its people stay out of the record), gets `checker` on its row, and one list item,
         blocks none: a split is a bill-split, both cannot-read a fault, anything else a question with the reasons.
         Then runs reverse.
reverse  G1 again on every row settled by the checker in the topic's stage5 tables, with today's precedent; a
         conflict reopens the row (`bill_table.py reopen`): flagged again, people held, history kept. It runs at the
         start of every decide (not a --leave-out replay) and at the end of every apply, so a ruling changed by any
         route, or a settle by Chris, is caught by the next run; run it by hand to catch it sooner.
"""
import functools, glob, hashlib, json, os, re, shutil, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt
import bill_readers as br, bill_table, rule_impact as ri, _precedent, _models, _hide, _reader_record as rr

HERE = os.path.dirname(os.path.abspath(__file__))
USAGE = 'checker.py decide|apply|reverse|third|panel|spot|canary|replay (see the file header)'
# Claude only (Chris 2026-12-21, D83). `independence: claude-only` (the default for new exams and profiles) runs every
# check on Claude models through wave.py jobs and never imports _openrouter; `independence: outside` keeps the outside
# path (OpenRouter: G3 qwen, outside panel deciders, outside audit models and judges). An exam.json written before the
# setting existed (it has `truth` or `model` but no `independence`) was an outside exam and stays one.
INDEPENDENCE = ('claude-only', 'outside')
# 'sonnet' and 'opus' are the run's models (_models.py, from the run's exam.json); third_ids() resolves them to identities.
THIRD_OPTIONS = {'sonnet': ['sonnet'], 'method': ['method/question-list@opus'], 'both': ['sonnet', 'method/question-list@opus']}


def ident(x):
    """_panel.identity, refused (exit 2) with its reason for an unknown id (D89 item 7)."""
    import _panel
    try: return _panel.identity(x)
    except _panel.UnknownModel as e: die(f'Claude only: {e}')


def third_ids(option):
    """The identities a G3 option (or `opus`, panel bills only) names in this run."""
    return [ident(x) for x in (['opus'] if option == 'opus' else THIRD_OPTIONS.get(option) or [])]


def _or():
    """_openrouter, imported only on the outside path: a Claude-only run must never load it (check_tools.py
    claude_only_never_imports_openrouter)."""
    import _openrouter
    return _openrouter


# D89/D91 (reviews of #2344): an exam with no `independence` is an old outside exam ONLY when it is on this exact list,
# matched by a fingerprint of its identifying fields (EXAM_ID_KEYS); any other exam without the setting is refused, so
# a hand-written, copied or re-dated exam can never fall to the outside path. The 15 saved exams the outside path made
# (folder under .planning/research/bill-reader-calibration/; the two other saved exams, question-list-2026-12-20 and
# answer-key-verify-2026-12-19/controls, were never checker runs and refuse).
EXAM_ID_KEYS = ('kind', 'created', 'written', 'began', 'truth', 'model', 'topic_key')
KNOWN_OLD_EXAMS = {
    'c3aec94004aa09fc': 'checker-replay', 'a147ed8654918980': 'shadow/gun-policy-checker',
    '53f866538983465e': 'audit-validity-2026-12-18', 'c34d5428083e0238': 'shadow/gun-policy-checker-held',
    'd67c6b8775997ccd': 'checker-replay-panel-2026-12-18', 'a21a45c743f8ca73': 'panel-rescore-firm-key-2026-12-18',
    'fa56cf2d5b8379d8': 'answer-key-verify-2026-12-19', 'c8f60f276e2f7f71': 'answer-key-verify-full-2026-12-19',
    'c73802607ad36545': 'answer-key-verify-followup-2026-12-20', '32ac018385015a07': 'w3-replay-2026-12-20',
    '653e307f566eff0c': 'w3b-g3-panel-2026-12-20', 'f703a3987ecbf942': 'validity-2026-12-20',
    'ad26369069ebf3c4': 'w5-2026-12-21', 'c47827de0ae866d3': 'live-audit-2026-12-21',
    'f482f0d641e27ff2': 'live-audit-2026-12-21/shadow',
}


def exam_id(ex):
    """16 hex digits of sha256 over the exam's identifying fields."""
    return hashlib.sha256(json.dumps({k: ex.get(k) for k in EXAM_ID_KEYS}, sort_keys=True).encode()).hexdigest()[:16]


def independence(prof=None, ex=None, where='exam.json'):
    """'claude-only' or 'outside'. With an exam: the exam's own setting; with none, an exam on KNOWN_OLD_EXAMS is
    outside and any other is refused (exit 2); --independence must agree. With no exam: --independence, else the
    profile's, else claude-only."""
    cli = opt('--independence')
    if ex is not None:
        v = ex.get('independence')
        if v is None:
            if exam_id(ex) in KNOWN_OLD_EXAMS: v = 'outside'
            else: die(f'{where}: no "independence" (claude-only or outside). Only the old outside exams listed in '
                      'checker.KNOWN_OLD_EXAMS are read without it (D91c). Write the setting into the exam. Nothing run.')
        if cli and cli != v: die(f'--independence {cli}, but {where} says {v}: the exam fixes it. Nothing run.')
    else: v = cli or (prof or {}).get('independence') or 'claude-only'
    if v not in INDEPENDENCE: die(f'independence {v!r}: one of {", ".join(INDEPENDENCE)}')
    return v
RULINGS = os.path.abspath(os.path.join(HERE, '..', '..', '..', '.claude', 'skills', 'season-topic-prep', 'rulings'))
SEED = 20261216
SAMPLE_BELOW = 0x19999999   # first 8 hex digits of sha256(seed + bill) below this: the lowest tenth


def die(msg, code=2):
    print(msg, file=sys.stderr); sys.exit(code)


def sampled(seed, bill): return int(hashlib.sha256(f'{seed}{bill}'.encode()).hexdigest()[:8], 16) < SAMPLE_BELOW


def g2_holds(signs): return any(s['kind'] != 'gated' for s in signs)


def rung_of(answer): return None if answer == 'no-rung' else int(answer.split()[1])


def profile():
    from session_card import load_profile
    import stage5_prompts as sp
    prof = load_profile(os.path.abspath(opt('--profile', required=True, usage=USAGE)))
    return prof, sp.config(prof)['rungs']


def reader_tokens(D, b):
    n = 0
    for f in glob.glob(os.path.join(D, 'wave', f'read-{b}-*.result.json')):
        try: u = json.load(open(f)).get('usage') or {}
        except (OSError, ValueError): continue
        n += sum(int(u.get(k) or 0) for k in ('input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'))
    return n


def read_decisions(D):
    p = os.path.join(D, 'decisions.jsonl')
    out = {d['bill']: d for d in map(json.loads, open(p))} if os.path.exists(p) else {}
    for b, d in out.items(): _models.check_stamp(d, f'{p}: {b}')   # a run whose exam names its models reads only its own lines
    return out


def third_json(D):
    f = os.path.join(D, 'third', 'third.json')
    return json.load(open(f)) if os.path.exists(f) else {}


GQ_RULES = ('standard', 'strict')


def quote_step(paths, b, quotes, rule='standard'):
    """GQ, the decide-time quote step (Claude only; rules D89c): {'result': pass|hold, 'why', 'rule', 'readers'}.
    `quotes` holds one quote per reader (both readers', or the panel judge's clause). Every reader's quote must be in
    the bill's text outside struck words, pieces in any order (bill_table.quote_check); an empty quote, or one with no
    piece long enough, holds. standard (D89c, D91b): each reader has a long piece in the operative text or the enacted
    official title (never a staff summary).
    strict (the design rule, reported as a side line in W6): every long piece is operative. A bill with no instrument
    on file cannot be checked: held."""
    if rule not in GQ_RULES: die(f'--gq {rule!r}: one of {", ".join(GQ_RULES)}')
    out = {'result': 'hold', 'why': None, 'rule': rule, 'readers': []}
    if b not in paths: out['why'] = 'no instrument on file to check the quotes against'; return out
    inst = json.load(open(paths[b]))
    for k, q in enumerate(quotes or []):
        r = bill_table.quote_check(inst, b, q or '', opt('--saved-root')); out['readers'].append({k: v for k, v in r.items()})
        why = r['why'] or (None if rule == 'standard' or r['all_operative'] else 'a piece of the quote is not in the operative text (strict rule)')
        if why and not out['why']: out['why'] = f'quote {k + 1}: {why}: "' + re.sub(r'\s+', ' ', q or '').strip()[:120] + '"'
    if not quotes: out['why'] = 'no quote to check'
    if not out['why']: out['result'], out['why'] = 'pass', f'{len(quotes)} quote(s) found in the bill outside struck words, each anchored ({rule})'
    return out


def claude_g3(D, b, d, tj, model, rungs, pr):
    """G3 on Claude only: the saved answers of the bill's G3 identities (third/third.json, written by `third prepare`;
    --model, when given, must name the same identities). Each identity must give the decision's answer (option both:
    either disagreeing holds). Missing, failed or stale answers are an `error`: the bill is held, never passed."""
    import _panel, _claude_jobs as cj
    e = (tj.get('bills') or {}).get(b)
    out = {'answer': None, 'identities': [], 'answers': {}, 'tokens': 0, 'error': None, 'why': None}
    if not e: out['error'] = 'no G3 answer on file (checker.py third prepare, then wave.py on third/jobs.tsv)'; return out
    ids = out['identities'] = list(e['identities'])
    out['model_asked'] = out['model'] = ','.join(ids)
    if model and d['decided_by'] != 'panel' and sorted(ident(x) for x in model.split(',') if x) != sorted(ids):
        out['error'] = f'third prepare wrote G3 for {", ".join(ids)}; decide asks {model}'; return out
    if d['decided_by'] == 'panel':
        c = _panel.clash(ids, (pr or {}).get('models') or [], by='identity')
        if c: out['error'] = f'G3 {", ".join(c)} also decided this bill on the panel: no model and method both decides a bill and checks it'; return out
    psha = out['prompt_sha'] = reader_prompt_sha(D, b)
    if e.get('prompt_sha') != psha: out['error'] = 'reader-1.md changed since third prepare: prepare and read G3 again'; return out
    T = os.path.join(D, 'third')
    for i in ids:
        if i.startswith('method/'):
            why = cj.method_changed((tj.get('method') or {}).get('dir') or '', (tj.get('method') or {}).get('sha256'))
            r = {'answer': None, 'error': why, 'model': i, 'tokens': 0} if why else \
                cj.method_answer(tj['method']['dir'], os.path.join(T, 'texts'), os.path.join(T, 'wave'), e['jobs'][i], b)
        else: r = cj.blind_answer(os.path.join(T, 'wave'), e['jobs'][i], i, b, rungs)
        out['answers'][i] = r; out['tokens'] += int(r.get('tokens') or 0)
    errs = [f'{i}: {r["error"]}' for i, r in out['answers'].items() if r.get('error')]
    if errs: out['error'] = '; '.join(errs); return out
    got = [r['answer'] for r in out['answers'].values()]
    out['answer'] = got[0] if len(set(got)) == 1 and d['answer'] in got else next((a for a in got if a != d['answer']), None)
    out['quote'] = next((r.get('quote') for r in out['answers'].values() if r.get('quote')), '')
    out['why'] = '; '.join(f'{i} {r["answer"] or "holds (" + (r.get("reasoning") or "")[:100] + ")"}' for i, r in out['answers'].items())
    return out


def check_run_models(D):
    """A run whose exam names its models: every saved answer in its wave folders was written by them (_models.py)."""
    for w in ('wave', 'panel/wave', 'third/wave'): _models.check_wave(os.path.join(D, w))


def decide():
    prof, rungs = profile()
    tpath = os.path.abspath(opt('--table', required=True, usage=USAGE)); D = os.path.abspath(opt('--dir', required=True, usage=USAGE))
    table = json.load(open(tpath)); topic = table['topic_key']
    S5 = prof['stage5'].rstrip('/'); store = opt('--store', bill_table.STORE); RD = opt('--rulings', RULINGS)
    rex = os.path.join(os.path.dirname(D), 'exam.json')   # a replay or canary run: its exam sits beside the run folder
    claude = independence(prof, json.load(open(rex)) if os.path.exists(rex) else None, rex) == 'claude-only'
    model, seed = opt('--model') if claude else opt('--model', _or().MODEL), int(opt('--seed', str(SEED)))
    leave, row_dir, third = '--leave-out' in sys.argv, opt('--row-dir'), '--no-third' not in sys.argv
    tj, paths = (third_json(D), bill_table.instrument_paths(store)) if claude else (None, None)
    check_spot_root(D)
    if leave and not row_dir: die('--leave-out needs --row-dir (the pre-stop-1 rows)')
    check_run_models(D)
    # record-only (the switch off): every decision that would apply is sealed (`spot seal`), so every one is sampled;
    # after the switch 1 in 10. score-order gives an unsampled applied bill no place (2026-12-21 review 3, item A)
    record_only = prof.get('bill_readers_calibrated') is not True
    if not prof.get('sides'): die(f'{opt("--profile")}: no "sides" (e.g. "1,2,3/4,5"): the impact check needs them')
    sides = ri.parse_sides(prof['sides'])
    # m10 (fixed 2026-12-18): reverse first, so a ruling changed by hand or a Chris settle since the last run reopens
    # any checker row it contradicts, and this run decides it afresh. A replay (--leave-out) never touches live tables.
    if not leave: reverse_rows(prof, RD); table = json.load(open(tpath))   # read again: reverse may have reopened rows
    flagged = sorted(b for b, r in table['bills'].items() if (r.get('flag') or '').strip())
    runner = [b for b in flagged if br.for_the_runner(table['bills'][b])]
    flagged = [b for b in flagged if b not in runner]
    if opt('--bills'): only = set(open(opt('--bills')).read().split()); flagged = [b for b in flagged if b in only]
    _models.check_readers(D, flagged)
    with_record = rr.check_prompts(D, flagged)   # the readers were asked for their record, and the exam says so
    if leave: _hide.check(D, flagged)   # and how the bill was hidden in its rules ("[a bill]", or the whole example cut)
    old = read_decisions(D)
    base_rows, findings, index, key = ri.load_rows(S5), None, None, None
    out, asked, third_tokens, verdict_panel = {}, 0, 0, None
    if third and claude: print('Claude only: G3 answers are read from <dir>/third (checker.py third prepare, then wave.py); '
                               'a bill with no G3 answer on file is held at G3. No model is called here.')
    elif third: print(f'token estimate: third model at most {len(flagged)} call(s) x ~{THIRD_TOKENS:,} = {len(flagged) * THIRD_TOKENS:,} '
                      f'(only bills that pass G0 to G2 are sent; earlier answers are reused)')
    for b in flagged:
        folder = os.path.join(D, b)
        tf = text_fault_of(folder)
        if tf:   # ruling gun-policy.s5-unshown-change-prior-law: never decided by readers or panel; reader files, if any, are not read
            out[b] = {'bill': b, 'answer': None, 'result': 'hold', 'held_by': 'G0', 'why': tf, 'sampled': False, 'text_fault': tf,
                      'g0': {'kind': 'text-fault', 'answers': [], 'rulings': [], 'reasoning': [], 'quotes': [], 'faults': [], 'panel': None},
                      'g1': None, 'g2': None, 'g3': None, 'tokens': {'readers': 0, 'third': 0}, 'decided_by': 'readers'}
            continue
        ans, bad = br.pair(folder, b, rungs)
        kind, answer = br.sort_pair(ans, bad)
        d = {'bill': b, 'answer': answer, 'result': 'hold', 'held_by': None, 'why': '', 'sampled': record_only or sampled(seed, b),
             'g0': {'kind': kind, 'answers': [x['answer'] for x in ans] if ans else [], 'rulings': [x.get('rulings') or [] for x in ans] if ans else [],
                    'reasoning': [(x.get('reasoning') or '').strip() for x in ans] if ans else [], 'quotes': [(x.get('quote') or '').strip() for x in ans] if ans else [],
                    'faults': bad},
             'g1': None, 'g2': None, 'g3': None, 'tokens': {'readers': reader_tokens(D, b), 'third': 0}, 'decided_by': 'readers'}
        if with_record and ans:   # reported, never a gate: `answer` is read as before
            d['record_faults'] = rr.faults(folder, ans, rungs) or {}
            for ln in rr.report(b, d['record_faults']): print(ln)
        d['g0']['panel'], pr = None, None
        out[b] = d
        if kind != 'agree':
            # spec 2026-12-18: an abstain or split hold goes to the panel (checker.py panel); a decided panel answer then
            # faces G1 to G3 like a reader answer. Anything else, or no decided panel yet, stays held at G0.
            if kind in PANEL_KINDS:
                pr = panel_result(D, b, d['g0']['answers'])   # None when absent or made from another prompt or other answers
                d['g0']['panel'] = (pr or {}).get('status') or 'due'
            if not pr or pr.get('status') != 'decided':
                d['held_by'], d['why'] = 'G0', f'readers: {kind}' + (f' ({"; ".join(bad)})' if bad else f' ({" / ".join(d["g0"]["answers"])})') \
                    + (f'; panel: {pr.get("why")}' if pr else ''); continue
            answer = d['answer'] = pr['answer']; d['decided_by'] = 'panel'
            d['panel'] = {k: pr.get(k) for k in ('answer', 'rulings', 'decisive_clause', 'explanation', 'models', 'confidence')}
            if verdict_panel is None: verdict_panel = [panel_verdict(spot_root(prof))]
            # every panel bill is audited until the panel stratum passes, then 1 in 10 like a reader bill (final review I1)
            d['sampled'] = True if record_only or verdict_panel[0] != 'PASSED' else sampled(seed, b)
        if claude:   # GQ, free and mechanical (Claude-only design 2026-12-21): every quote the answer rests on is in the operative text
            d['gq'] = quote_step(paths, b, [(d.get('panel') or {}).get('decisive_clause')] if d['decided_by'] == 'panel' else d['g0']['quotes'], opt('--gq', 'standard'))
            if d['gq']['result'] != 'pass':
                d['held_by'], d['why'] = 'GQ', f'quote: {d["gq"]["why"]}'; continue
        cited = [pr.get('rulings') or [], pr.get('rulings') or []] if pr and d['decided_by'] == 'panel' else d['g0']['rulings']
        if index is None or leave:
            index = _precedent.Index(RD, S5, topic, exclude={b} if leave else frozenset())
        d['g1'] = index.g1(answer, cited, b)
        if d['g1']['result'] == 'conflict':
            d['held_by'], d['why'] = 'G1', f'precedent: {answer} is not among the examples of {", ".join(d["g1"]["conflicts"])}'; continue
        try:
            if leave: rows, unc = replay_rows(base_rows, b, row_dir, topic)
            else:
                rows, unc = dict(base_rows), set()
                if b not in rows: rows[b] = (table['bills'][b], topic)
            if findings is None: findings = ri.load_findings(store, topic)
            d['g2'] = g2_of(rows, b, answer, sides, findings, S5, topic, unc)
        except (ri.NoVerdict, FileNotFoundError) as e:
            d['g2'] = {'signs': [], 'error': f'{type(e).__name__}: {e}' if isinstance(e, FileNotFoundError) else str(e)}
        if d['g2'].get('error') or g2_holds(d['g2']['signs']):
            d['held_by'], d['why'] = 'G2', 'impact: ' + (d['g2'].get('error') or ', '.join(s['text'] for s in d['g2']['signs'] if s['kind'] != 'gated')); continue
        if not third:
            d['held_by'], d['why'] = 'G3', 'third model not run (--no-third)'; continue
        if claude:
            g3 = d['g3'] = claude_g3(D, b, d, tj, model, rungs, pr)
            d['tokens']['third'] = int(g3.get('tokens') or 0); third_tokens += d['tokens']['third']
            if g3.get('error') or g3.get('answer') != answer:
                d['held_by'], d['why'] = 'G3', f'third check: {g3.get("error") or g3.get("why")}'; continue
            d['result'], d['why'] = 'apply', 'every gate passed (Claude only: G0, GQ, G1, G2, G3)'; continue
        if d['decided_by'] == 'panel' and _panel_clash([model], pr.get('models') or []):
            d['held_by'], d['why'] = 'G3', (f'third model {model}: its company also decided this bill on the panel '
                                            f'({", ".join(pr.get("models") or [])}); no company both decides a bill and checks it'); continue
        prev = (old.get(b) or {}).get('g3') or {}
        try: prompt = _or().for_third(open(os.path.join(folder, 'reader-1.md')).read())
        except (OSError, ValueError) as e: prompt, perr = None, f'no reader-1.md prompt to send ({type(e).__name__})'
        psha = hashlib.sha256(prompt.encode()).hexdigest() if prompt is not None else None
        # reuse needs the same answer, model AND prompt: a rebuilt reader-1.md is sent again (m7, fixed 2026-12-18)
        if prompt is not None and prev.get('answer') and not prev.get('error') and prev.get('model_asked') == model and prev.get('prompt_sha') == psha \
                and (old.get(b) or {}).get('answer') == answer:
            g3 = prev
        else:
            if prompt is None: g3 = {'answer': None, 'error': perr, 'model_asked': model}
            else:
                if key is None:
                    try: key = _or().key()
                    except _or().NoKey as e: die(str(e))
                g3 = _or().ask(prompt, model, seed, key, bill=b, rungs=rungs)
                g3['model_asked'], g3['prompt_sha'] = model, psha; asked += 1
            d['tokens']['third'] = sum(int(v or 0) for v in (g3.get('usage') or {}).values()); third_tokens += d['tokens']['third']
        d['g3'] = g3
        if g3.get('error') or g3.get('answer') != answer:
            d['held_by'], d['why'] = 'G3', f'third model: {g3.get("error") or g3.get("answer")}'; continue
        d['result'], d['why'] = 'apply', 'all four gates passed'
    os.makedirs(D, exist_ok=True)
    unflagged = {b for b, r in table['bills'].items() if not (r.get('flag') or '').strip()}
    sealed_now = set()
    if opt('--spot-root') and os.path.exists(os.path.join(os.path.abspath(opt('--spot-root')), 'ledger.jsonl')):
        import shadow; sealed_now = set(shadow.sealed_bills(shadow.ledger(os.path.abspath(opt('--spot-root')))))
    for b, why in not_sent(D, table, set(runner) | unflagged).items():
        # review 5, N1: an old row of a bill since settled elsewhere (by hand after a refused settle or a brake) and
        # never sealed would wait for ever: the not-sent row replaces it. A sealed bill keeps its row (its seal counts).
        if b not in out and (b not in old or (b in unflagged and b not in sealed_now and not old[b].get('not_sent'))):
            out[b] = {'bill': b, 'answer': None, 'result': 'hold', 'held_by': 'not-sent', 'why': why, 'sampled': False, 'not_sent': True,
                      'g0': {'kind': 'not-sent', 'answers': [], 'rulings': [], 'reasoning': [], 'quotes': [], 'faults': [], 'panel': None},
                      'g1': None, 'g2': None, 'g3': None, 'tokens': {'readers': 0, 'third': 0}, 'decided_by': 'readers'}
    out = {b: {**d, **_models.stamp()} for b, d in out.items()}
    keep = {b: x for b, x in old.items() if b not in out}   # lines this call did not decide stay (per-state and --bills calls share the file)
    with open(os.path.join(D, 'decisions.jsonl'), 'w') as fh:
        for b in sorted({**keep, **out}): fh.write(json.dumps({**keep, **out}[b], ensure_ascii=False) + '\n')
    for b in runner: print(f'left for the runner: {b} (a reading of a vote on an earlier version)')
    for b, d in out.items(): print(f'{d["result"]:5} {b}: {d["answer"] or "-"}' + (f'  [{d["held_by"]}] {d["why"]}' if d['held_by'] else ''))
    n_apply = sum(d['result'] == 'apply' for d in out.values())
    held = {g: sum(d['held_by'] == g for d in out.values()) for g in ('G0',) + (('GQ',) if claude else ()) + ('G1', 'G2', 'G3')}
    rt = sum(d['tokens']['readers'] for d in out.values())
    tfs = sorted(b for b, d in out.items() if d['g0']['kind'] == 'text-fault')
    ns = sorted(b for b, d in out.items() if d.get('not_sent'))
    if ns: print(f'{len(ns)} bill(s) of the drawn run order not sent (held, no place): {", ".join(ns)}')
    print(f'{len(out)} decided: {n_apply} pass, held {held}; {len(runner)} left for the runner; '
          f'{len(tfs)} text fault(s) held at G0 (cannot read the change: no reader, no panel)' + (f': {", ".join(tfs)}' if tfs else ''))
    print(f'tokens: readers {rt:,} (from the wave results), third model {third_tokens:,} '
          + (f'(Claude only: read from the G3 wave results)' if claude else f'in {asked} call(s) to {model}'))


def not_sent(D, table, unsent):
    """{bill: why} for each bill of a run order part whose run folders include D, that this table holds and that
    decide does not send (left for the runner, or not flagged): decide writes it a held row, so score-order never
    waits for a decision that will not come (review 3, item B2). Empty when the spot folder has no drawn order."""
    f = os.path.join(os.path.abspath(opt('--spot-root') or ''), 'exam.json') if opt('--spot-root') else None
    if not f or not os.path.exists(f): return {}
    ex = json.load(open(f)); out = {}
    for part in ex.get('run_order') or []:
        if D not in (part.get('dirs') or []): continue
        for b in part['bills']:
            if b in table['bills'] and b in unsent:
                r = table['bills'][b]
                out[b] = ('not sent: left for the runner (a reading of a vote on an earlier version)' if (r.get('flag') or '').strip()
                          else 'not sent: not flagged in the table (settled before the decide)')
    return out


def replay_rows(base, bill, row_dir, topic):
    """(rows, uncoded) for G2 in the replay: the bill and every twin (same state, type, number; another year) leave
    their live rows, which hold Chris's answer: each takes its pre-stop-1 row from row_dir when the replay has one, else
    leaves the seat; all their backers count as uncoded (final review C1). FileNotFoundError when the bill itself has
    no pre-stop-1 row."""
    tk = br.twin_key(bill)
    twins = {k for k in base if br.twin_key(k) == tk} | {bill}
    rows = {k: v for k, v in base.items() if k not in twins}
    for k in twins:
        f = os.path.join(row_dir, f'{k}.json')
        if os.path.exists(f): rows[k] = (json.load(open(f)), topic)
        elif k == bill: raise FileNotFoundError(f'{f}: no pre-stop-1 row for the bill')
    return rows, twins


def g2_of(rows, b, answer, sides, findings, S5, topic, uncoded):
    imp = ri.impact(rows, {b: rung_of(answer)}, sides, findings, S5, topic, uncoded)
    return {'signs': [{k: v for k, v in s.items() if k != 'who'} for s in imp['signs']], 'people': imp['people'], 'control': imp['control']}


def cited_rulings(d):
    """The rulings G1 reads for a decision line or a row's checks: the judge's for a panel decision (spec 2026-12-18:
    the readers of a split or abstain cite none or the other way), else the two readers'."""
    if d.get('decided_by') == 'panel':
        r = list((d.get('panel') or {}).get('rulings') or []); return [r, r]
    return (d.get('g0') or {}).get('rulings') or [[], []]


def recheck(d, b, index, rows, sides, findings, S5, topic):
    """(gate, why) when G1 or G2, re-run now, would hold an `apply` line that decide wrote earlier, else None
    (final review I3: a precedent or a vote may have changed since)."""
    g1 = index.g1(d['answer'], cited_rulings(d), b)
    if g1['result'] == 'conflict': return 'G1', f'at apply, precedent: {d["answer"]} is not among the examples of {", ".join(g1["conflicts"])}'
    try: g2 = g2_of(rows, b, d['answer'], sides, findings, S5, topic, set())
    except ri.NoVerdict as e: return 'G2', f'at apply, impact: {e}'
    if g2_holds(g2['signs']): return 'G2', 'at apply, impact: ' + ', '.join(s['text'] for s in g2['signs'] if s['kind'] != 'gated')
    return None


def item_for(d, b, tpath, folder):
    kind = d['g0']['kind']
    how = (f'python3 -I scripts/stage5/bill_table.py settle {tpath} {b} --answer "<your reading>" --by "<Chris Andrews|Chris Cantrell>" '
           '[--rung <n|none> --deciding-words "<words of the bill>"]')
    why = ' '.join(f'Reader {k + 1}: {x}' for k, x in enumerate(d['g0'].get('reasoning') or []) if x)
    slug = re.sub(r'[^a-z0-9-]+', '-', b.lower()).strip('-')
    if kind == 'split':
        return 'bill-split', f'bill-{slug}', (f'The two bill readers disagree on {b}: {" / ".join(d["g0"]["answers"])}. {why} Their files: {folder}. '
                                               'The bill stays flagged, so its people stay out of the record script and the write.'), how
    if kind == 'text-fault':
        return 'fault', f'text-fault-{slug}', (f'{d["why"]}: {b}. Not sent to the readers or the panel (ruling gun-policy.s5-unshown-change-prior-law); '
                                               'the flag stays and its people are held until the prior law is on file (`<bill>.prior-law.<section>.txt` '
                                               'beside the instrument, its row in prior-law-status.tsv), then run the readers again.'), how
    if kind == 'cannot-read':
        return 'fault', f'no-text-{slug}', f'no readable text (both readers): {b}: the bill\'s people held; the flag stays. Readers\' files: {folder}.', how
    return 'question', f'ask-{slug}', (f'the checker held {b} at {d["held_by"]}: {d["why"]}. {why} The bill\'s people held; the flag stays. '
                                       f'Files: {folder}.').replace('  ', ' '), how


SPOT_CHECKPOINT, SPOT_PASS, BRAKE_WINDOW, BRAKE_MISSES = 20, 19, 20, 2
AUDIT_MODELS = ['openai/gpt-6.2-sol', 'x-ai/grok-4.7', 'z-ai/glm-5.3']   # spec 2026-12-17: three vendors, none G3's
AUDIT_PANEL_TOKENS, AUDIT_JUDGE_TOKENS = 35_000, 150_000   # per bill: one outside model at most; one judge read
# 2026-12-21 (D66, charter: no company both decides and checks or audits the same bill): the audit judge is an outside
# model through OpenRouter, chosen per bill in this order: the first whose company neither decided, G3-checked nor
# panel-judged the bill reads twice (opposite orders); the next such company gives the one tiebreak read.
AUDIT_JUDGE_MODELS = ['openai/gpt-6.2-sol', 'x-ai/grok-4.7', 'z-ai/glm-5.3']
READER_COMPANY = PANEL_JUDGE_COMPANY = 'anthropic'   # the readers and the panel judge are Opus wave agents
OLD_JUDGE = 'opus'   # an audit exam written before 2026-12-21 names no judge: its judge was an Opus wave
AUDIT_SEED = 20261217


# Claude-only audit (2026-12-21, D83; design section 1 role 3): witnesses Sonnet blind x2 (reader 1's prompt and
# reader 2's re-ordered one), the fact-question method and the mechanical quote check; the judge Opus x2 in opposite
# orders; the tiebreak a third Opus read with the witnesses re-ordered. A bill's own G3 identity never witnesses it.
CLAUDE_WITNESSES = [{'id': 'sonnet', 'prompt': 'reader-1.md'}, {'id': 'sonnet', 'prompt': 'reader-2.md'},   # the run's Sonnet: claude_audit_witnesses()
                    {'id': 'method/question-list@opus', 'prompt': 'reader-1.md'}, {'id': 'mechanical/quote-check'}]
CLAUDE_TIEBREAK = 'opus: a third judge read on the same opinions, the witnesses rotated by one (the first goes last)'


def claude_audit_witnesses(): return [{**w, 'id': ident(w['id'])} for w in CLAUDE_WITNESSES]


def audit_exam(X, topic, prof=None):
    """exam.json with the audit's truth source, models and bar, written once before the first audit (spec 2026-12-17).
    Its `independence` is fixed then: claude-only (the default) writes audit_mode claude-only, the witnesses, the judge,
    the tiebreak and the fact-question method's folder and sha256s; an exam with a truth source and no independence
    predates the setting and stays outside."""
    import shadow
    e = shadow.exam(X, topic, SPOT_CHECKPOINT, 'checker')
    if 'truth' not in e:
        if _tsv(os.path.join(X, 'answered.tsv')):   # m15, fixed 2026-12-18: never change the reference of a folder midway
            die(f'{X}: answered.tsv holds spot-checks scored against Chris\'s answers; the audit is not its truth source. '
                f'Use a new --spot-root for audited runs.')
        if independence(prof) == 'claude-only':
            import _claude_jobs as cj
            m = method_dir(prof or {})
            try: pins = cj.method_files(m)
            except ValueError as err: die(str(err))
            e = {**e, 'truth': 'audit', 'independence': 'claude-only', 'audit_mode': 'claude-only',
                 'audit_models': [w['id'] for w in claude_audit_witnesses()], 'audit_witnesses': claude_audit_witnesses(), 'audit_judge': 'opus',
                 'audit_tiebreak': CLAUDE_TIEBREAK, 'fact_method': {'dir': m, 'sha256': pins},
                 'audit_bar': {'checkpoint': SPOT_CHECKPOINT, 'pass_at': SPOT_PASS},
                 'audit_note': 'D83 2026-12-21: Claude only; witnesses read blind, a bill\'s G3 identity never witnesses it; written before the first audit'}
        else:
            e = {**e, 'truth': 'audit', 'independence': 'outside', 'audit_models': AUDIT_MODELS, 'audit_judges': AUDIT_JUDGE_MODELS,
                 'audit_bar': {'checkpoint': SPOT_CHECKPOINT, 'pass_at': SPOT_PASS},
                 'audit_note': 'spec 2026-12-17: an outside panel and a twice-read judge replace the sheet Chris answered; written before the first audit'}
        json.dump(e, open(os.path.join(X, 'exam.json'), 'w'), indent=1)
    mode = independence(prof, e, os.path.join(X, 'exam.json'))
    if mode == 'claude-only':
        if e.get('audit_mode') != 'claude-only': die(f'{X}/exam.json says claude-only but holds no Claude-only audit (audit_mode, witnesses): start a new --spot-root. Nothing run.')
        return e   # its checks are per bill: claude_witnesses
    # every third model a sealed decision used, not only the default (m16, fixed 2026-12-18)
    used = {_or().MODEL}
    for f in glob.glob(os.path.join(X, 'sealed', '*', 'decision*.json')):   # a reseal's decision-<n>.json too (m8)
        g = (json.load(open(f)).get('g3') or {}); used |= {m for m in (g.get('model_asked'), g.get('model')) if m}
    g3 = sorted({m.split('/')[0] for m in used})
    clash = sorted({m for m in e['audit_models'] if m.split('/')[0] in g3})
    if e['truth'] == 'audit' and clash:
        die(f'audit model(s) {", ".join(clash)} share a vendor with the third model the decisions used ({", ".join(g3)}): '
            f'the audit would grade G3 with G3')
    deciders = {}   # spec 2026-12-18: a company that decided a sealed bill on the panel never audits it
    for f in glob.glob(os.path.join(X, 'sealed', '*', 'decision*.json')):
        b = os.path.basename(os.path.dirname(f)); deciders.setdefault(READER_COMPANY, set()).add(b)   # the readers (2026-12-21)
        for m in ((json.load(open(f)).get('panel') or {}).get('models') or []): deciders.setdefault(m.split('/')[0], set()).add(b)
    both = sorted({m.split('/')[0] for m in e['audit_models']} & set(deciders))
    if e['truth'] == 'audit' and both:
        die(f'audit company {", ".join(both)} also decided sealed bill(s) (readers or panel) '
            f'({", ".join(sorted(set().union(*(deciders[c] for c in both))))}): the audit would grade the panel with the panel')
    return e


def bill_deciders(decisions):
    """{company: [roles]} of every company that decided, G3-checked or panel-judged a sealed bill, over its decision
    records (decision.json and any reseal's decision-<n>.json): the readers (Opus), G3's model as asked and as
    answered, each panel deciding model, and the panel judge (Opus) when the panel decided."""
    import _panel
    out = {READER_COMPANY: {'readers'}}
    for d in decisions:
        g = d.get('g3') or {}
        for m in (g.get('model_asked'), g.get('model')):
            if m: out.setdefault(_panel.company(m), set()).add('G3')
        pn = d.get('panel') or {}
        for m in pn.get('models') or []: out.setdefault(_panel.company(m), set()).add('panel')
        if d.get('decided_by') == 'panel' or pn:
            out.setdefault(_panel.company(pn.get('judge_model') or PANEL_JUDGE_COMPANY), set()).add('panel judge')
    return {c: sorted(r) for c, r in out.items()}


def judge_pick(judges, deciders):
    """The judge models in `judges`' order whose company is not in `deciders`, one per company: [judge, tiebreak, ...]."""
    import _panel
    out, seen = [], set()
    for m in judges:
        c = _panel.company(m)
        if c in deciders or c in seen: continue
        out.append(m); seen.add(c)
    return out


def audit_judges(X, e):
    """{bill: (judge, tiebreak judge)} for every sealed bill in X, from exam.json's audit_judges (an exam that names
    none was judged by Opus). Refused, naming each bill (exit 2), when a bill has no eligible judge or no eligible
    tiebreak judge, or when a judge file already on disk (audit/<bill>/judge-*.json, tiebreak.json), or any earlier try
    in it, names no model, was answered by a company that decided, G3-checked or panel-judged the bill, or was answered
    by another company than the bill's judge (tiebreak.json: its tiebreak judge) (2026-12-21, D66)."""
    import _panel, shadow
    judges = e.get('audit_judges') or [OLD_JUDGE]; out, bad = {}, []
    for b in sorted(shadow.sealed_bills(shadow.ledger(X)) if os.path.exists(os.path.join(X, 'ledger.jsonl')) else {}):
        recs = [json.load(open(f)) for f in sorted(glob.glob(os.path.join(X, 'sealed', b, 'decision*.json')))]
        dec = bill_deciders(recs); who = '; '.join(f'{c} ({", ".join(r)})' for c, r in sorted(dec.items()))
        pick = judge_pick(judges, dec)
        if not pick: bad.append(f'{b}: no eligible audit judge: every judge in {", ".join(judges)} shares a company with a decider ({who})'); continue
        if len(pick) < 2: bad.append(f'{b}: no eligible tiebreak judge: only {pick[0]} is outside the deciders ({who})'); continue
        for f in sorted(glob.glob(os.path.join(X, 'audit', b, 'judge-*.json')) + glob.glob(os.path.join(X, 'audit', b, 'tiebreak.json'))):
            r = _read_json(f)
            if r is None: continue   # not written yet: load waits for it
            want = pick[1] if os.path.basename(f) == 'tiebreak.json' else pick[0]
            for x in [r] + list(r.get('tries') or []):   # every try was answered by someone (2026-12-21 review, item 4)
                if x.get('error'): continue   # a failed call answered nothing (review 3, item C)
                m = x.get('model')
                if not m: bad.append(f'{b}: {os.path.basename(f)} names no model: who answered it cannot be checked'); break
                if _panel.company(m) in dec:
                    bad.append(f'{b}: {os.path.basename(f)} was answered by {m}, a company that decided the bill ({who})'); break
                if _panel.company(m) != _panel.company(want):
                    bad.append(f'{b}: {os.path.basename(f)} was answered by {m}, not by the bill\'s {"tiebreak judge" if want == pick[1] else "judge"} {want}'); break
        out[b] = (pick[0], pick[1])
    if bad: die('the audit judge must be a company that did not decide, G3-check or panel-judge the bill (charter; D66):\n  '
                + '\n  '.join(bad) + '\nNothing asked.')
    return out


def audit_outcome(last, tiebreak):
    """(status, answer) of one sealed bill's audit: (None, None) not audited; ('decided', a) both judge reads (and the
    twins) agreed; ('waiting', None) unsettled with no tiebreak read yet; ('tiebreak', a) the one tiebreak read matched
    one of the two judge reads; ('unsettled', None) the tiebreak matched neither: the bill counts as NOT right
    (2026-12-21, D66: a split keeps its place, it is never skipped)."""
    import _panel
    if not last: return None, None
    if last.get('status') == 'decided': return 'decided', last.get('answer')
    if not tiebreak: return 'waiting', None
    a = _panel.norm(tiebreak.get('answer'))
    if a and a in [_panel.norm(r) for r in tiebreak.get('reads') or []]: return 'tiebreak', a
    return 'unsettled', None


def audit_outcomes(entries, bills, twins_of=None):
    """{bill: (status, answer)} for `bills` from the ledger: each bill's last audit row (a reopened twin's wins, m13)
    and its FIRST tiebreak row (exactly one tiebreak read counts); a bill settled by its tiebreak whose identical-text
    twin did not end on the same answer is unsettled (still waiting when the twin waits or is not audited yet), as
    _panel.settle treats twins. twins_of() -> {bill: [twins]} is called at scoring time, and only when a tiebreak
    settled a bill, so a twin sealed after the tiebreak is still compared (2026-12-21 review, item 3)."""
    last, tb = {}, {}
    for e in entries:
        if e.get('kind') == 'audit': last[e['bill']] = e
        elif e.get('kind') == 'audit-tiebreak': tb.setdefault(e['bill'], e)   # exactly one tiebreak read counts
    out = {b: audit_outcome(last.get(b), tb.get(b)) for b in set(bills) | set(last)}
    final = dict(out)
    tw = twins_of() if twins_of and any(st == 'tiebreak' for st, _ in out.values()) else {}
    for b, (st, a) in out.items():
        if st != 'tiebreak': continue
        for o in tw.get(b, []):
            ost, oa = out.get(o, (None, None))
            if ost == 'waiting' or ost is None: final[b] = ('waiting', None); break
            if oa != a: final[b] = ('unsettled', None); break
    return {b: final[b] for b in bills}


@functools.lru_cache(maxsize=None)
def twin_marks(path, bill, saved_root=None):
    """The change marks of a bill's own saved whole copy (bill_readers.full_copy, change_marks: legend lines left out,
    whitespace folded); None when there is no copy of its own or it shows no marks (nothing to compare)."""
    whole, _, label = br.full_copy(json.load(open(path)), bill, saved_root)
    if not whole or label: return None
    return br.change_marks(whole) or None


def same_text_twins(groups, paths, saved_root=None):
    """{bill: [twins]} from groups of bills with identical operative text: two bills of a group are twins unless both
    saved copies show change marks and the marks differ (W1 C2, 2026-12-18). The fill dropped the marks from
    operative_text in 12 states, so two bills with the same new wording could strike or add different words and still
    read as twins. A bill with no marked copy of its own cannot be told apart, so it stays a twin of the group, as before."""
    out = {}
    marks = lambda b: twin_marks(paths[b], b, saved_root)
    for g in groups:
        for b in g:
            out[b] = [o for o in g if o != b and (marks(b) is None or marks(o) is None or marks(b) == marks(o))]
    return out


def audit_twins(bills, store, saved_root=None):
    """{bill: [other bills with identical operative text and, where both copies show them, the same change marks]} among
    `bills` (the HI-SB-416 twins rule; same_text_twins)."""
    paths, by = bill_table.instrument_paths(store), {}
    for b in bills:
        if b in paths:
            t = re.sub(r'\s+', ' ', str(json.load(open(paths[b])).get('operative_text') or '')).strip()
            if t: by.setdefault(t, []).append(b)
    return same_text_twins(by.values(), paths, saved_root)


JUDGE_TRIES = 3   # a judge read with no usable rung (ask-chris, cannot-read) is asked at most twice more (review item 5)


def read_state(r):
    """'usable' (a rung or no-rung), 'spent' (JUDGE_TRIES answers with no usable rung: the read counts as no answer),
    or 'retry' (missing, a failed call, or an unusable answer with tries left): a read that is not final is never sealed."""
    import _panel
    if not r or r.get('error'): return 'retry'
    if _panel.norm(r.get('answer')): return 'usable'
    bad = [x for x in list(r.get('tries') or []) + [r] if not x.get('error') and not _panel.norm(x.get('answer'))]
    return 'spent' if len(bad) >= JUDGE_TRIES else 'retry'


def _judge_read(f, prompt, model, key, b, spent):
    """One OpenRouter judge read saved at f: a usable saved answer is reused; a failed call is asked again (never
    skipped; next run if it fails again now); an answer with no usable rung is asked again up to JUDGE_TRIES answers
    in all. Every earlier try is kept in the file's `tries`."""
    import _panel
    r = _read_json(f) or {}
    if not key: return r
    asked_error = False
    while read_state(r) == 'retry' and not asked_error:
        new = _or().ask(prompt, model, AUDIT_SEED, key, bill=b, rungs=_panel.RUNGS)
        spent[0] += sum(v or 0 for v in (new.get('usage') or {}).values()); spent[1] += float(new.get('cost') or 0)
        new['tries'] = list(r.get('tries') or []) + ([{k: v for k, v in r.items() if k != 'tries'}] if r else [])
        r = new; json.dump(r, open(f, 'w'), indent=1); asked_error = bool(r.get('error'))
    return r


def _read_json(f):
    try: x = json.load(open(f))
    except (OSError, ValueError): return None
    return x if isinstance(x, dict) else None


def spot_audit(X, prof, entries, tables):
    """spot audit prepare|load|tiebreak (spec 2026-12-17; judge and tiebreak 2026-12-21, D66).
    prepare   each sealed bill not audited yet: the three outside models read the blind prompt (saved answers reused,
              an error asked again), then the bill's judge (audit_judges: never a deciding company) reads every opinion
              twice through OpenRouter, in opposite orders: audit/<bill>/judge-{1,2}.json. --no-models asks nobody and
              writes the prompts only.
    load      each bill with two usable judge reads: _panel.settle (both reads and every identical-text bill agree), one
              audit row in the ledger; an earlier twin that now reads otherwise is reopened (m13).
    tiebreak  each bill whose last audit row is unsettled gets exactly one read by its tiebreak judge (the next
              eligible company), on the first judge prompt; an audit-tiebreak row records it once the read is final
              (read_state); audit_outcome reads it, and the twins are compared at scoring time."""
    import shadow, _panel
    what = sys.argv[3] if len(sys.argv) > 3 else ''
    seals = shadow.sealed_bills(entries); done = {e['bill'] for e in entries if e.get('kind') == 'audit'}
    A = os.path.join(X, 'audit'); store = opt('--store', bill_table.STORE); ask = '--no-models' not in sys.argv
    if what == 'prepare':
        ex = audit_exam(X, prof['topic_key'], prof)
        if ex.get('audit_mode') == 'claude-only': return spot_audit_claude(X, ex, entries, tables, seals, done)
        picks = audit_judges(X, ex); todo = sorted(b for b in seals if b not in done)
        prompts, leaks = {}, []
        for b in todo:
            text = open(os.path.join(X, 'sealed', b, 'reader-1.md')).read(); row = tables.get(b) or {}
            leaks += [f'{b}: the row\'s {k}' for k in ('why', 'answered')   # deciding words quote the bill, which the prompt shows on purpose
                      if len((row.get(k) or '').strip()) >= 8 and (row.get(k) or '').strip().lower() in text.lower()]
            prompts[b] = text
        if leaks: die('the audit prompts are not blind:\n  ' + '\n  '.join(leaks) + '\nNothing written.')
        models = ex['audit_models']
        print(f'audit of {len(todo)} sealed bill(s): outside models {len(todo)} x {len(models)} x ~{AUDIT_PANEL_TOKENS:,} tokens at most, '
              f'then {2 * len(todo)} outside judge reads x ~{AUDIT_JUDGE_TOKENS:,} (OpenRouter)' + ('' if ask else ' (not asked: --no-models)'))
        key = _or().key() if ask and todo else None; spent, judged = [0, 0.0], 0
        for b in todo:
            Bd = os.path.join(A, b); os.makedirs(os.path.join(Bd, 'panel'), exist_ok=True)
            open(os.path.join(Bd, 'prompt.md'), 'w').write(prompts[b]); ops = []
            for m in models:
                f = os.path.join(Bd, 'panel', m.replace('/', '__') + '.json')
                r = json.load(open(f)) if os.path.exists(f) else {}
                if ask and (not r or r.get('error')):
                    r = _panel.ask_all(prompts[b], [m], key, bill=b)[m]; json.dump(r, open(f, 'w'), indent=1)
                    spent[0] += sum(v or 0 for v in (r.get('usage') or {}).values()); spent[1] += float(r.get('cost') or 0)
                ops.append((f'outside model {m}', r.get('answer'), r.get('reasoning') or r.get('error')))
            judge, tie = picks[b]
            json.dump({'judge': judge, 'tiebreak': tie, 'reads': 2}, open(os.path.join(Bd, 'judges.json'), 'w'), indent=1)
            for n in (1, 2):
                open(os.path.join(Bd, f'judge-{n}.md'), 'w').write(_panel.judge_reply_prompt(prompts[b], ops, reverse=n == 2))
            failed = [m for m, (_, a, _) in zip(models, ops) if not a]
            if ask and failed:   # the judge never reads without every outside opinion (as panel M6); asked again next run
                print(f'{b}: outside model {", ".join(failed)} gave no answer: no judge read; run spot audit prepare again'); continue
            for n in (1, 2):
                r = _judge_read(os.path.join(Bd, f'judge-{n}.json'), open(os.path.join(Bd, f'judge-{n}.md')).read(), judge, key, b, spent)
                if r.get('error'): print(f'{b}: judge read {n} by {judge} failed ({r["error"]}): asked again next run')
            judged += 1
        print(f'wrote the judge prompts of {len(todo)} bill(s) ({judged} judged through OpenRouter); outside models and judges used '
              f'{spent[0]:,} tokens, ${spent[1]:.2f}. Next: checker.py spot audit load'); return
    if what == 'load':
        ex = audit_exam(X, prof['topic_key'], prof); claude = ex.get('audit_mode') == 'claude-only'
        picks = claude_picks(X, ex, seals) if claude else audit_judges(X, ex); twins = audit_twins(sorted(seals), store, opt('--saved-root'))
        reads = {}
        for b in sorted(seals):
            js = [os.path.join(A, b, f'judge-{n}.json') for n in (1, 2)]
            if all(os.path.exists(j) for j in js):
                got = [claude_judge_read(j) if claude else _read_json(j) for j in js]
                if None in got: print(f'{b}: a judge file is not a JSON object yet: waiting, not sealed'); continue
                if any(read_state(g) == 'retry' for g in got): print(f'{b}: a judge read failed or gave no usable rung with tries left: waiting, not sealed (spot audit prepare asks it again)'); continue
                if claude:   # D89 item 6: the judge was Opus, by its wave result's modelUsage
                    import _claude_jobs as cj
                    who = [w for w in (cj.judged_by(os.path.join(A, 'wave'), f'aj{n}-{b}') for n in (1, 2)) if w]
                    if who: print(f'{b}: not sealed: {who[0]}'); continue
                reads[b] = got
        n, latest = 0, {}
        for e in entries:
            if e.get('kind') == 'audit': latest[e['bill']] = e
        for b, (r1, r2) in reads.items():
            if b in done: continue
            tw = {o: (reads[o][0].get('answer') if _panel.norm(reads[o][0].get('answer')) == _panel.norm(reads[o][1].get('answer')) else 'split')
                  for o in twins.get(b, []) if o in reads}
            d = _panel.settle(r1, r2, tw)
            shadow.append(X, {'kind': 'audit', 'bill': b, 'answer': d['answer'], 'status': d['status'], 'why': d['why'], 'models': ex['audit_models'],
                              'judge': picks[b][0]}); n += 1
            print(f'{b}: {d["status"]} {d["answer"] or ""} ({d["why"]})')
            # a twin decided at an earlier load is reopened when this one reads otherwise (m13, fixed 2026-12-18)
            mine = r1.get('answer') if _panel.norm(r1.get('answer')) == _panel.norm(r2.get('answer')) else 'split'
            for o in twins.get(b, []):
                last = latest.get(o)
                if last and last.get('status') == 'decided' and (mine == 'split' or _panel.norm(mine) != _panel.norm(last.get('answer'))):
                    e = {'kind': 'audit', 'bill': o, 'answer': None, 'status': 'unsettled', 'models': ex['audit_models'],
                         'why': f'reopened: {b}, with the same text, was audited later and reads {mine}'}
                    shadow.append(X, e); latest[o] = e; print(f'{o}: reopened, unsettled ({e["why"]})')
        waiting = sorted(b for b in seals if b not in reads and b not in done)
        print(f'sealed {n} audit answer(s)' + (f'; {len(waiting)} still without both judge reads' if waiting else '')
              + '. Unsettled audits: run checker.py spot audit tiebreak'); return
    if what == 'tiebreak':
        ex = audit_exam(X, prof['topic_key'], prof)
        if ex.get('audit_mode') == 'claude-only': return spot_tiebreak_claude(X, ex, entries, seals)
        picks = audit_judges(X, ex)
        last, broken = {}, {e['bill'] for e in entries if e.get('kind') == 'audit-tiebreak'}
        for e in entries:
            if e.get('kind') == 'audit': last[e['bill']] = e
        todo = sorted(b for b in seals if (last.get(b) or {}).get('status') == 'unsettled' and b not in broken)
        print(f'tiebreak of {len(todo)} unsettled audit(s): one outside read each x ~{AUDIT_JUDGE_TOKENS:,} (OpenRouter)' + ('' if ask else ' (not asked: --no-models)'))
        key = _or().key() if ask and todo else None; spent, n = [0, 0.0], 0
        for b in todo:
            tie = picks[b][1]; md = os.path.join(A, b, 'judge-1.md')
            if not os.path.exists(md): print(f'{b}: no judge prompt on file: run spot audit prepare first'); continue
            r = _judge_read(os.path.join(A, b, 'tiebreak.json'), open(md).read(), tie, key, b, spent)
            if read_state(r) == 'retry': print(f'{b}: no final tiebreak read yet' + (f' ({r["error"]})' if r.get('error') else '') + ': waiting'); continue
            rs = [(_read_json(os.path.join(A, b, f'judge-{k}.json')) or {}).get('answer') for k in (1, 2)]
            e = shadow.append(X, {'kind': 'audit-tiebreak', 'bill': b, 'model': r.get('model') or tie, 'answer': _panel.norm(r.get('answer')) or None,
                                  'reads': [_panel.norm(a) or None for a in rs], 'tries': 1 + len(r.get('tries') or [])}); n += 1
            st, a = audit_outcome(last[b], e)
            print(f'{b}: tiebreak {e["answer"] or "no usable answer"} against reads {", ".join(str(x) for x in e["reads"])}: '
                  + (f'settled {a}' if st == 'tiebreak' else 'still unsettled: counts as NOT right'))
        print(f'recorded {n} tiebreak read(s); outside judges used {spent[0]:,} tokens, ${spent[1]:.2f}'); return
    die('usage: checker.py spot audit prepare|load|tiebreak --profile <json> --tables <json,...> [--spot-root <dir>] [--store <dir>] [--no-models]')


def bill_g3_identities(X, b):
    """The G3 identities every sealed decision of bill b used (decision.json and any reseal): a Claude-only G3's
    `identities`, else the outside model asked and answered."""
    import _panel
    out = set()
    for f in sorted(glob.glob(os.path.join(X, 'sealed', b, 'decision*.json'))):
        g = json.load(open(f)).get('g3') or {}
        out |= {_panel.stored_identity(m) for m in (g.get('identities') or [x for x in (g.get('model_asked'), g.get('model')) if x]) for m in str(m).split(',') if m}
    return out


def claude_witnesses(X, ex, bills):
    """{bill: [witness]} on Claude only: the exam's witnesses less every one whose identity is the bill's G3 (a model and
    method that checked the decision never grades it). Refused (exit 2), naming the bill, when no model witness is left
    or when a saved witness answer (audit/<bill>/witnesses/*.json) was answered by the bill's G3 identity."""
    import _panel
    out, bad = {}, []
    _models.check_wave(os.path.join(X, 'audit', 'wave'))
    for b in sorted(bills):
        for f in sorted(glob.glob(os.path.join(X, 'sealed', b, 'decision*.json'))): _models.check_stamp(json.load(open(f)), f)
        g3 = bill_g3_identities(X, b)
        ws = [w for w in ex['audit_witnesses'] if ident(w['id']) not in g3]
        if not any(w.get('prompt') for w in ws): bad.append(f'{b}: no model witness is left once its G3 ({", ".join(sorted(g3))}) is taken out'); continue
        for f in sorted(glob.glob(os.path.join(X, 'audit', b, 'witnesses', '*.json'))):
            r = _read_json(f) or {}
            if _panel.stored_identity(r.get('model') or '') in g3:
                bad.append(f'{b}: {os.path.basename(f)} was answered by {r.get("model")}, the bill\'s own G3: it never witnesses the bill')
        out[b] = ws
    if bad: die('a bill\'s G3 identity never witnesses it (Claude-only audit, D83):\n  ' + '\n  '.join(bad) + '\nNothing written.')
    return out


def claude_picks(X, ex, seals):
    claude_witnesses(X, ex, seals)   # refuses a G3 witness on file before anything is sealed
    return {b: ('opus', 'opus') for b in seals}


def claude_judge_read(f):
    """An Opus judge file on Claude only, with its earlier unusable tries (<file>.tries.json) as `tries`, or None."""
    r = _read_json(f)
    if r is None: return None
    return {**r, 'tries': (_read_json(f[:-5] + '.tries.json') or {}).get('tries') or []}


def claude_judge_due(f):
    """True when the judge read at f must be (re)asked: missing, or an unusable answer with tries left (that answer is
    moved into <file>.tries.json, so read_state counts it)."""
    r = claude_judge_read(f); st = read_state(r)
    if st != 'retry': return False
    if r is not None and not r.get('error') and os.path.exists(f):
        json.dump({'tries': r['tries'] + [{k: v for k, v in r.items() if k != 'tries'}]}, open(f[:-5] + '.tries.json', 'w'), indent=1); os.remove(f)
    return True


def spot_audit_claude(X, ex, entries, tables, seals, done):
    """spot audit prepare on Claude only (D83). Each sealed bill not audited yet: the witnesses' jobs (blind prompts;
    the method's from the sealed reader-1.md), then, once every model witness answered, two Opus judge prompts
    (opinions in opposite orders) and the tiebreak prompt (witnesses rotated), all jobs in audit/jobs.tsv. Run wave.py
    on it, prepare again for the judges, then spot audit load."""
    import _panel, _claude_jobs as cj, shadow
    A = os.path.join(X, 'audit'); store = opt('--store', bill_table.STORE); paths = bill_table.instrument_paths(store)
    todo = sorted(b for b in seals if b not in done); wit = claude_witnesses(X, ex, todo)
    fm = ex.get('fact_method') or {}; mwhy = cj.method_changed(fm.get('dir') or '', fm.get('sha256'))
    prompts, leaks = {}, []
    for b in todo:
        text = open(os.path.join(X, 'sealed', b, 'reader-1.md')).read(); row = tables.get(b) or {}
        leaks += [f'{b}: the row\'s {k}' for k in ('why', 'answered')
                  if len((row.get(k) or '').strip()) >= 8 and (row.get(k) or '').strip().lower() in text.lower()]
        prompts[b] = text
    if leaks: die('the audit prompts are not blind:\n  ' + '\n  '.join(leaks) + '\nNothing written.')
    jobs, ready = ['name\tprompt_file\tmodel\ttools'], 0
    for b in todo:
        Bd = os.path.join(A, b); os.makedirs(os.path.join(Bd, 'witnesses'), exist_ok=True)
        open(os.path.join(Bd, 'prompt.md'), 'w').write(prompts[b]); ops, waiting = [], []
        for k, w in enumerate(ex['audit_witnesses']):   # named by its place in the exam, so a name never moves
            if w not in wit[b]: continue
            i = ident(w['id']); name = f'w{k + 1}-{cj.slug(i)}' + (f'-m{cj.method_tag(fm.get("sha256"))}' if i.startswith('method/') else ''); job = f'aw-{b}-{name}'
            if i == _panel.QUOTE_CHECK:
                dec = json.load(open(os.path.join(X, 'sealed', b, 'decision.json')))
                qs = [(dec.get('panel') or {}).get('decisive_clause')] if dec.get('decided_by') == 'panel' else (dec.get('g0') or {}).get('quotes')
                q = quote_step(paths, b, qs)
                ops.append(('mechanical quote check', None, ('every quote the decision rests on is in the operative text' if q['result'] == 'pass'
                                                             else f'FAILED: {q["why"]}'))); continue
            if i.startswith('method/'):
                if mwhy: die(f'{b}: {mwhy} (exam.json fact_method): the audit is fixed when its exam is written. Nothing more written.')
                cj.bill_texts(prompts[b], os.path.join(A, 'texts'), b)
                r = cj.method_answer(fm['dir'], os.path.join(A, 'texts'), os.path.join(A, 'wave'), job, b)
                text = cj.method_prompt(fm['dir'], os.path.join(A, 'texts'), b)
            else:
                r = cj.blind_answer(os.path.join(A, 'wave'), job, i, b, _panel.RUNGS)
                text = cj.blind_prompt(open(os.path.join(X, 'sealed', b, w['prompt'])).read())
            if r.get('error'):
                pf = os.path.join(Bd, f'{name}.md'); open(pf, 'w').write(text)
                jobs.append(f'{job}\t{pf}\t{_panel.wave_model(i)}\tWrite'); waiting.append(name); continue
            json.dump(r, open(os.path.join(Bd, 'witnesses', f'{name}.json'), 'w'), indent=1)
            ops.append((f'witness {i}' + (' (re-ordered prompt)' if w.get('prompt') == 'reader-2.md' else ''), r.get('answer'), r.get('reasoning')))
        if waiting: print(f'{b}: witness(es) {", ".join(waiting)} not answered yet: jobs written, no judge prompt'); continue
        json.dump({'judge': 'opus', 'tiebreak': ex.get('audit_tiebreak'), 'reads': 2, 'witnesses': [w['id'] for w in wit[b]],
                   'left_out_as_g3': sorted(bill_g3_identities(X, b))}, open(os.path.join(Bd, 'judges.json'), 'w'), indent=1)
        for n, f in ((1, 'judge-1'), (2, 'judge-2'), (3, 'tiebreak')):
            md = os.path.join(Bd, f'{f}.md')
            order = ops[1:] + ops[:1] if n == 3 else ops   # the tiebreak: the witnesses re-ordered (fixed in exam.json)
            open(md, 'w').write(_panel.judge_prompt(prompts[b], order, os.path.join(Bd, f'{f}.json'), reverse=n == 2))
            if n < 3 and claude_judge_due(os.path.join(Bd, f'{f}.json')): jobs.append(f'aj{n}-{b}\t{md}\topus\tWrite')
        ready += 1
    os.makedirs(A, exist_ok=True); open(os.path.join(A, 'jobs.tsv'), 'w').write('\n'.join(jobs) + '\n')
    print(f'audit of {len(todo)} sealed bill(s), Claude only: Sonnet witnesses ~{THIRD_SONNET_TOKENS:,} each, fact questions ~{THIRD_METHOD_TOKENS:,}, '
          f'2 Opus judge reads x ~{AUDIT_JUDGE_TOKENS:,} a bill. Wrote {len(jobs) - 1} job(s); {ready} bill(s) have judge prompts. '
          f'Next: wave.py {A}/jobs.tsv --out {A}/wave --add-dir {A}, then spot audit prepare again (witnesses) or spot audit load (judges)')


def spot_tiebreak_claude(X, ex, entries, seals):
    """spot audit tiebreak on Claude only: each bill whose last audit row is unsettled gets exactly one tiebreak read by
    Opus on audit/<bill>/tiebreak.md (the witnesses re-ordered): its job is written while the read is not final; once
    it is, an audit-tiebreak row records it (the same row and rule as the outside path)."""
    import shadow, _panel
    claude_witnesses(X, ex, seals)
    A = os.path.join(X, 'audit'); last, broken = {}, {e['bill'] for e in entries if e.get('kind') == 'audit-tiebreak'}
    for e in entries:
        if e.get('kind') == 'audit': last[e['bill']] = e
    todo = sorted(b for b in seals if (last.get(b) or {}).get('status') == 'unsettled' and b not in broken)
    jobs, n = ['name\tprompt_file\tmodel\ttools'], 0
    for b in todo:
        md, f = os.path.join(A, b, 'tiebreak.md'), os.path.join(A, b, 'tiebreak.json')
        if not os.path.exists(md): print(f'{b}: no tiebreak prompt on file: run spot audit prepare first'); continue
        if claude_judge_due(f): jobs.append(f'at-{b}\t{md}\topus\tWrite'); print(f'{b}: tiebreak read not final yet: job written'); continue
        who = __import__('_claude_jobs').judged_by(os.path.join(A, 'wave'), f'at-{b}')
        if who: print(f'{b}: tiebreak not recorded: {who}'); continue
        r = claude_judge_read(f)
        rs = [(_read_json(os.path.join(A, b, f'judge-{k}.json')) or {}).get('answer') for k in (1, 2)]
        e = shadow.append(X, {'kind': 'audit-tiebreak', 'bill': b, 'model': 'opus', 'answer': _panel.norm(r.get('answer')) or None,
                              'reads': [_panel.norm(a) or None for a in rs], 'tries': 1 + len(r.get('tries') or [])}); n += 1
        st, a = audit_outcome(last[b], e)
        print(f'{b}: tiebreak {e["answer"] or "no usable answer"} against reads {", ".join(str(x) for x in e["reads"])}: '
              + (f'settled {a}' if st == 'tiebreak' else 'still unsettled: counts as NOT right'))
    open(os.path.join(A, 'tiebreak-jobs.tsv'), 'w').write('\n'.join(jobs) + '\n')
    print(f'recorded {n} tiebreak read(s); {len(jobs) - 1} tiebreak job(s) -> {A}/tiebreak-jobs.tsv (wave.py --out {A}/wave --add-dir {A})')


def spot_root(prof):
    """The spot-check's own shadow folder (spec 5.2): --spot-root, else bill-reader-calibration/shadow/<topic>-checker
    beside the topic's research folder."""
    return os.path.abspath(opt('--spot-root') or os.path.join(os.path.dirname(prof['research'].rstrip('/')), 'bill-reader-calibration',
                                                                'shadow', f'{prof["topic_key"]}-checker'))


def _tsv(path):
    import csv
    return list(csv.DictReader(open(path), delimiter='\t')) if os.path.exists(path) else []


ANSWERED = {'readers': 'answered.tsv', 'panel': 'answered-panel.tsv'}   # spec 2026-12-18: each route brakes on its own
PANEL_STRATA = ('panel', 'before-switch-panel')


def route_of(stratum): return 'panel' if stratum in PANEL_STRATA else 'readers'


def brake(X, route='readers'):
    """The reason apply must hold every bill of `route` (readers | panel), or None: BRAKE_MISSES misses among the
    route's last BRAKE_WINDOW answered spot-checks (or canaries), while any of those misses lacks a lesson or a fix
    commit in misses.tsv (spec 5.2; a panel miss brakes only panel decisions, spec 2026-12-18). In a folder with a
    recorded run order the spot-checks are read in run order: its first and its last BRAKE_WINDOW places."""
    rows = _tsv(os.path.join(X, ANSWERED[route])); f = os.path.join(X, 'exam.json')
    if os.path.exists(f) and ordered(json.load(open(f))):
        # A recorded run order (decision 2026-12-21, PR #2340): read the answers in run order, the places score-order
        # scores, never by audit time. Two misses at early places audited before 20 later answers fell out of a
        # time window, and audit times tie to the second in a real run. The first 20 places (the verdict's) and the
        # last 20 each brake on their own, so a miss after place 20 still counts.
        rows = sorted(rows, key=lambda r: int(r.get('place') or 0))   # stable: file order (run order) for an old file
        for win in (rows[:BRAKE_WINDOW], rows[-BRAKE_WINDOW:]):
            why = _brake_open(X, 'spot-check misses', {r['bill'] for r in win if r['right'] != 'yes'}, route)
            if why: return why
        missed = set()
    else:
        answered = sorted(rows, key=lambda r: r['answered_at'])[-BRAKE_WINDOW:]
        missed = {r['bill'] for r in answered if r['right'] != 'yes'}
    canaries = sorted([r for r in _tsv(os.path.join(X, 'canaries.tsv')) if (r.get('route') or 'readers') == route],
                      key=lambda r: r['at'])[-BRAKE_WINDOW:]   # spec 2026-12-17 part B
    wrong = {r['bill'] for r in canaries if r['result'] == 'wrong'}
    for kind, missed in (('spot-check misses', missed), ('canary misses', wrong)):   # each count brakes on its own (review 2026-12-17)
        why = _brake_open(X, kind, missed, route)
        if why: return why
    return None


def _brake_open(X, kind, missed, route='readers'):
    if len(missed) < BRAKE_MISSES: return None
    rows = [r for r in _tsv(os.path.join(X, 'misses.tsv')) if (r.get('route') or 'readers') == route]
    open_ = [r['bill'] for r in rows if r['bill'] in missed and not (r.get('lesson') and r.get('fix'))]
    open_ += sorted(missed - {r['bill'] for r in rows})
    if not open_: return None
    return (f'{"panel " if route == "panel" else ""}{len(missed)} {kind} in the last {BRAKE_WINDOW}; no lesson and fix yet for {", ".join(sorted(set(open_)))} '
            f'(checker.py spot fixed --bill <id> --lesson <file> --commit <sha>)')


WAITING = object()   # an audited place whose tiebreak has not been read yet


def spot_verdict(results):
    return 'PASSED' if sum(results[:SPOT_CHECKPOINT]) >= SPOT_PASS else 'NOT PASSED'


# ---- the run order: "the first 20 audited live decisions per route" (2026-12-21, D66) ----

def read_bill_list(path):
    """The bills of a list file, one per line ('#' starts a comment); refused on a repeated bill. Its order is not used."""
    bills = [ln.split('#')[0].strip() for ln in open(path).read().splitlines()]
    bills = [b for b in bills if b]
    dup = sorted({b for b in bills if bills.count(b) > 1})
    if dup: die(f'{path}: a bill is listed twice ({", ".join(dup)})')
    if not bills: die(f'{path}: no bills')
    return bills


def ordered(ex): return ex.get('order_seed') is not None


def order_add_dir(X, prof):
    """spot order --add-dir <run dir> --part <n>: append a run folder to part n's folders (a re-decide in a new run
    folder, a state run apart). Append-only: score-order reads each bill's latest decision, later folders over earlier
    ones in the recorded order (review 3, item E)."""
    import shadow
    ex = shadow.exam(X, prof['topic_key'], SPOT_CHECKPOINT, 'checker'); parts = ex.get('run_order') or []
    try: n = int(opt('--part', required=True, usage=USAGE))
    except ValueError: die('--part is a number (1 for the first part)')
    if not 1 <= n <= len(parts): die(f'{X}: no run order part {n} (there are {len(parts)})')
    D = os.path.abspath(opt('--add-dir'))
    if D in parts[n - 1].get('dirs') or []: die(f'{D} is already a run folder of part {n}')
    mark_run_dirs(X, [D])
    parts[n - 1]['dirs'] = list(parts[n - 1].get('dirs') or []) + [D]
    parts[n - 1].setdefault('dirs_added', []).append({'dir': D, 'at': shadow.now()})
    json.dump(ex, open(os.path.join(X, 'exam.json'), 'w'), indent=1); print(f'part {n}: run folders now {", ".join(parts[n - 1]["dirs"])}')


def draw_order(seed, bills):
    """The run order of a part: its bills by sha256(seed + bill), the plan's draw (live-audit plan 3a)."""
    return sorted(bills, key=lambda b: hashlib.sha256(f'{seed}{b}'.encode()).hexdigest())


def run_order(ex):
    """The recorded run order: every `run_order` part of exam.json, in the order they were recorded."""
    return [b for part in ex.get('run_order') or [] for b in part['bills']]


def spot_order(X, prof):
    """checker.py spot order --profile <json> --spot-root <dir> --dir <run dir>[,<dir>...] [--seed <n>] [--bills <file>]
    The run order "the first 20 audited live decisions per route" is counted in (2026-12-21, D66; review item 6). The
    tool draws it; it never takes a hand-made order (--order is refused). --seed is written into exam.json once,
    before the folder holds any seal. Each --bills part is ordered by sha256(seed + bill) and appended with its run
    folders; a bill already placed, already sealed, or already in a run folder's decisions.jsonl (decided before its
    place was drawn) is refused. Seal order is alphabetical within one `spot seal` call (m12), so it is never used."""
    import shadow
    if opt('--order'): die('a hand-made order is refused: give --bills <file>; the tool draws the order by sha256(seed + bill)')
    if opt('--add-dir'): return order_add_dir(X, prof)
    dirs = [os.path.abspath(d) for d in (opt('--dir', required=True, usage=USAGE) or '').split(',') if d]
    ex = shadow.exam(X, prof['topic_key'], SPOT_CHECKPOINT, 'checker')
    seals = shadow.sealed_bills(shadow.ledger(X)) if os.path.exists(os.path.join(X, 'ledger.jsonl')) else {}
    seed = opt('--seed')
    if not ordered(ex):
        if seed is None: die(f'{X}: no order seed yet: give --seed <n> (written once, before any decide or seal)')
        if seals: die(f'{X}: already holds {len(seals)} seal(s): the order seed must be written before the run. Use a new --spot-root.')
        ex = {**ex, 'order_seed': int(seed), 'order_seed_at': shadow.now(), 'run_order': ex.get('run_order') or []}
        json.dump(ex, open(os.path.join(X, 'exam.json'), 'w'), indent=1); print(f'order seed {seed} written into {X}/exam.json')
    elif seed is not None and int(seed) != ex['order_seed']:
        die(f'{X}: the order seed is {ex["order_seed"]}, written {ex.get("order_seed_at")}; it is never changed')
    if not opt('--bills'): return
    f = os.path.abspath(opt('--bills')); bills = read_bill_list(f)
    again = sorted(set(bills) & set(run_order(ex)))
    if again: die(f'{f}: already in the recorded run order: {", ".join(again)}. Nothing written.')
    sealed = sorted(set(bills) & set(seals))
    if sealed: die(f'{f}: already sealed, so its place would be drawn after its decision: {", ".join(sealed)}. Nothing written.')
    decided = sorted(set(bills) & {b for d in dirs for b in read_decisions(d)})
    if decided: die(f'{f}: already decided in {", ".join(dirs)}: {", ".join(decided)}. A place is drawn before the decide. Nothing written.')
    held = set()   # review 4: a bill no table holds is never decided, so it would wait in its place for ever
    for tf in glob.glob(os.path.join(prof['stage5'].rstrip('/'), 'bill-table-*.json')):
        if re.fullmatch(r'bill-table-[a-z]{2}\.json', os.path.basename(tf)): held |= set(json.load(open(tf))['bills'])
    nowhere = sorted(set(bills) - held)
    if nowhere: die(f'{f}: in no bill table of {prof["stage5"]}: {", ".join(nowhere)}. Build its table first. Nothing written.')
    mark_run_dirs(X, dirs)
    part = {'file': f, 'sha256': hashlib.sha256(open(f, 'rb').read()).hexdigest(), 'seed': ex['order_seed'],
            'bills': draw_order(ex['order_seed'], bills), 'dirs': dirs, 'at': shadow.now()}
    ex['run_order'] = (ex.get('run_order') or []) + [part]
    json.dump(ex, open(os.path.join(X, 'exam.json'), 'w'), indent=1)
    print(f'drew part {len(ex["run_order"])} of the run order: {len(bills)} bill(s) by sha256({ex["order_seed"]} + bill); {len(run_order(ex))} in all')


MARKER = 'spot-root.json'   # in a run folder spot order registered: the spot folder its decide and apply must use (review 4)


def mark_run_dirs(X, dirs):
    """Write <run dir>/spot-root.json naming spot folder X in each run folder; refused when one already names another."""
    for D in dirs:
        f = os.path.join(D, MARKER)
        if os.path.exists(f) and json.load(open(f)).get('spot_root') != X:
            die(f'{D} is already a run folder of spot folder {json.load(open(f)).get("spot_root")}: one run folder, one spot folder. Nothing written.')
    for D in dirs:
        os.makedirs(D, exist_ok=True); json.dump({'spot_root': X, 'note': 'written by checker.py spot order: decide and apply here need --spot-root ' + X},
                                                 open(os.path.join(D, MARKER), 'w'), indent=1)


def check_spot_root(D, held=False):
    """Refuse (exit 2) a decide, apply or spot seal in a run folder spot order registered unless --spot-root names
    that folder: without it, not-sent rows are not written and the sample and seals go to the default folder
    (reviews 4 and 5). held=True (spot seal-held): the held audit lives in a folder of its own, so --spot-root must be
    given and must not be the ordered folder."""
    f = os.path.join(D, MARKER)
    if not os.path.exists(f): return
    want = json.load(open(f)).get('spot_root'); got = os.path.abspath(opt('--spot-root')) if opt('--spot-root') else None
    if held:
        if not got or got == want:
            die(f'{D} is a run folder of the run order in {want} ({MARKER}): seal its holds into a held-audit folder of their '
                f'own, named with --spot-root (not {want}). Nothing sealed.')
        return
    if got != want:
        die(f'{D} is a run folder of the run order in {want} ({MARKER}): give --spot-root {want}'
            + (f' (got {got})' if got else ' (none given)') + '. Nothing decided or applied.')


def no_place(X, bill):
    """Why `bill` must not be sealed in X (an ordered folder where it has no place in the drawn run order), else
    None. A seal outside the order would stop spot score-order for the whole folder (review item 6)."""
    f = os.path.join(X, 'exam.json')
    if not os.path.exists(f): return None
    ex = json.load(open(f))
    if not ordered(ex) or bill in run_order(ex): return None
    return (f'{bill} has no place in the run order drawn in {f}: not sealed, so not applied. Draw its place first '
            f'(checker.py spot order --bills <file> --dir <run dir>) and decide it again')


def unsealed_place(d):
    """The routes an unsealed bill of the order waits in, from its run's latest decision (None: not decided yet): ()
    when the run records it held (no panel answer still to come; a hold apply's impact re-check made is written
    back), a text fault, not sent, never sampled (`sampled` false, set at decide) or refused at apply: it never takes a
    place (review 3, items A and B)."""
    if d is None: return ('readers', 'panel')   # not decided yet: it may take a place on either route
    if d.get('result') == 'apply':
        # never sampled (after the switch, 9 in 10) or refused at apply for having no place in the order: it will
        # never be sealed, so it takes no place. A refused seal or settle is retried by the next apply: it waits (review 4)
        if d.get('sampled') is False or d.get('apply_refused'): return ()
        return (d.get('decided_by') or 'readers',)   # sampled, decided, not sealed yet
    # a text fault is a G0 hold the panel never takes (PANEL_KINDS), so the hold rule below covers it
    if panel_due(d) and (d.get('g0') or {}).get('panel') == 'due': return ('panel',)   # the panel has not answered yet
    return ()


def order_positions(X, entries, ex, twins_of=None):
    """{route: [(place, bill, sealed answers, audit status, audit answer, result)]} over the recorded run order. A
    sealed bill takes the place its route reaches it; an unsealed bill waits in its place (review item 1) unless its
    run records it held or a text fault (unsealed_place); a sealed bill not yet audited, or unsettled with no
    tiebreak read, waits too. result: right, wrong, not right (unsettled after the tiebreak) or waiting. Refused
    (exit 2) when a sealed bill has no place in the order."""
    import shadow
    order = run_order(ex); seals = shadow.sealed_bills(entries); resealed = shadow.reseals(entries)
    missing = sorted(set(seals) - set(order))
    if missing: die(f'sealed bill(s) with no place in the recorded run order: {", ".join(missing)} (checker.py spot order before the decide)')
    dec = {}   # each bill's latest decision: a later run folder of its part over an earlier one (review 3, item E)
    for part in ex.get('run_order') or []:
        for D in part.get('dirs') or []: dec.update({b: d for b, d in read_decisions(D).items() if b in part['bills']})
    outs = audit_outcomes(entries, list(seals), twins_of); out = {'readers': [], 'panel': []}
    for b in order:
        if b not in seals:
            for route in unsealed_place(dec.get(b)):
                r = out[route]; r.append((len(r) + 1, b, [], 'not sealed' if b in dec else 'not decided', None, 'waiting'))
            continue
        d = json.load(open(os.path.join(X, 'sealed', b, 'decision.json')))
        if d.get('result') != 'apply': continue   # a sealed hold (a held bill or a text fault) never takes a place
        given = [d['answer']] + [r['answer'] for r in resealed.get(b, [])]
        st, a = outs[b]
        res = ('waiting' if st in (None, 'waiting') else 'not right' if st == 'unsettled'
               else 'right' if all(g == a for g in given) else 'wrong')
        r = out[route_of(seals[b]['stratum'])]; r.append((len(r) + 1, b, given, st or 'not audited', a, res))
    return out


def order_verdict(rows):
    """(verdict | None, right, waiting) over the first SPOT_CHECKPOINT places: PASSED at SPOT_PASS right, NOT PASSED
    below; None while any of those places waits or fewer exist."""
    first = rows[:SPOT_CHECKPOINT]; right = sum(1 for r in first if r[5] == 'right'); wait = sum(1 for r in first if r[5] == 'waiting')
    if len(first) < SPOT_CHECKPOINT or wait: return None, right, wait
    return ('PASSED' if right >= SPOT_PASS else 'NOT PASSED'), right, wait


def spot_score_order(X, entries):
    """checker.py spot score-order --profile <json> --spot-root <dir> [--store <dir>]: the verdict of each route
    (readers, panel) over the first 20 places in the drawn run order, record-only (before-switch) seals included.
    Prints every place, writes <dir>/order-score.tsv, records each route's verdict once (`order-verdict`, with the 20
    bills and their results), and feeds answered.tsv / answered-panel.tsv and misses.tsv as spot score does, so the
    brake reads it (review item 2). Refused (exit 2) when the first 20 places of a recorded verdict have changed since
    (a later seal, a re-decide, a reopened twin): the verdict no longer stands, and a new folder starts. Exit 0 when
    every route with a place has PASSED, 1 otherwise."""
    import shadow
    f = os.path.join(X, 'exam.json'); ex = json.load(open(f)) if os.path.exists(f) else {}
    if ex.get('truth') != 'audit': die(f'{f}: not an audited folder (truth: audit): the run order scores audits')
    if not ordered(ex) or not run_order(ex): die(f'{f}: no run order drawn (checker.py spot order --seed <n> --bills <file>, before the decide)')
    for part in ex['run_order']:   # the drawn order must still be the draw of its seed
        if part['bills'] != draw_order(part['seed'], part['bills']) or part['seed'] != ex['order_seed']:
            die(f'{f}: a run order part ({part.get("file")}) is not the draw of seed {ex["order_seed"]}: it was edited by hand')
    store, seals = opt('--store', bill_table.STORE), shadow.sealed_bills(entries)
    pos = order_positions(X, entries, ex, lambda: audit_twins(sorted(seals), store, opt('--saved-root')))
    rec, void = order_verdicts(entries)
    moved = []
    for route, e in list(rec.items()):
        now = [[r[1], r[5]] for r in pos[route][:SPOT_CHECKPOINT]]
        if now != [list(x) for x in e.get('places') or []]:
            why = (f'recorded {e["at"]} on ' + ', '.join(f'{b} {x}' for b, x in e.get('places') or [])
                   + '; now ' + ', '.join(f'{b} {x}' for b, x in now))
            void[route] = shadow.append(X, {'kind': 'order-verdict-void', 'route': route, 'verdict_at': e['at'], 'why': why})   # review 3, item D
            del rec[route]; moved.append(f'{route}: {why}')
    if moved: print('the first 20 places changed after the verdict was recorded: that verdict is void and no longer counts '
                    '(start a new --spot-root for a verdict):\n  ' + '\n  '.join(moved), file=sys.stderr)
    at = {}
    for e in entries:
        if e.get('kind') in ('audit', 'audit-tiebreak'): at[e['bill']] = e['at']
    misses, new, ok = _tsv(os.path.join(X, 'misses.tsv')), [], True
    with open(os.path.join(X, 'order-score.tsv'), 'w') as fh:
        fh.write('route\tplace\tbill\tdecision\taudit\tresult\n')
        for route, rows in pos.items():
            answered = []
            for p, b, given, st, a, res in rows:
                fh.write(f'{route}\t{p}\t{b}\t{"|".join(given)}\t{a or st}\t{res}\n')
                print(f'{route} {p:>3} {b} {"|".join(given) or "-"} audit {a or st}: {res}')
                if res == 'waiting': continue
                answered.append({'bill': b, 'answered_at': at.get(b, ''), 'right': 'yes' if res == 'right' else 'no', 'place': p})
                if res != 'right': new.append({'bill': b, 'checker': [g for g in given if g != a][-1] if a else given[-1], 'reference': a or 'unsettled',
                                               'answered_at': at.get(b, ''), 'lesson': '', 'fix': '', 'route': route})
            with open(os.path.join(X, ANSWERED[route]), 'w') as af:
                af.write('bill\tanswered_at\tright\tplace\n' + ''.join(f'{r["bill"]}\t{r["answered_at"]}\t{r["right"]}\t{r["place"]}\n' for r in answered))   # place: brake reads run order
    _write_misses(X, misses_add(misses, new))
    for route, rows in pos.items():
        if not rows: continue
        v, right, wait = order_verdict(rows)
        first = rows[:SPOT_CHECKPOINT]; c = {k: sum(1 for r in first if r[5] == k) for k in ('right', 'wrong', 'not right', 'waiting')}
        print(f'{route}: first {len(first)} place(s): ' + ', '.join(f'{n} {k}' for k, n in c.items()) + f' ({len(rows)} place(s) in all)')
        if route in void:
            print(f'=== {route.upper()}: VERDICT VOID (recorded {void[route]["verdict_at"]}, voided {void[route]["at"]}): no verdict in this folder; '
                  f'start a new --spot-root ==='); ok = False
        elif route not in rec and v:
            rec[route] = shadow.append(X, {'kind': 'order-verdict', 'route': route, 'verdict': v, 'right': right,
                                           'places': [[r[1], r[5]] for r in first], 'order_seed': ex['order_seed']})
        if route in void: pass
        elif route in rec:
            print(f'=== {route.upper()} VERDICT (recorded {rec[route]["at"]}, first {SPOT_CHECKPOINT} places in the run order): '
                  f'{rec[route]["verdict"]} ({rec[route]["right"]}/{SPOT_CHECKPOINT}) ===')
            ok = ok and rec[route]['verdict'] == 'PASSED'
        else:
            print(f'=== {route}: no verdict yet: {len(first) - c["waiting"]} of {SPOT_CHECKPOINT} places final ===' +
                  (f' (already {c["wrong"] + c["not right"]} not right: it cannot pass)' if c['wrong'] + c['not right'] > SPOT_CHECKPOINT - SPOT_PASS else ''))
            ok = False
        why = brake(X, route)
        if why: print(f'BRAKE ({route}): {why}')
    sys.exit(2 if moved or void else 0 if ok else 1)


def order_verdicts(entries):
    """({route: recorded order-verdict}, {route: its void marker}): a voided verdict no longer counts, and its route
    records no other verdict in the folder (review 3, item D)."""
    rec, void = {}, {}
    for e in entries:
        if e.get('kind') == 'order-verdict': rec.setdefault(e['route'], e)
        elif e.get('kind') == 'order-verdict-void': void.setdefault(e['route'], e)
    return {r: e for r, e in rec.items() if r not in void}, void


def apply():
    prof, rungs = profile()
    if prof.get('bill_readers_calibrated') is not True:
        die(f'{opt("--profile")}: "bill_readers_calibrated" is not true. The checker applies nothing until Chris turns the readers '
            'on for this topic; its decisions stay on file (record-only). Nothing written.')
    X = spot_root(prof); _models.use(X); brakes = {'readers': brake(X), 'panel': brake(X, 'panel')}
    tpath = os.path.abspath(opt('--table', required=True, usage=USAGE)); D = os.path.abspath(opt('--dir', required=True, usage=USAGE))
    store = opt('--store', bill_table.STORE); check_spot_root(D); dec = read_decisions(D)
    if not dec: die(f'{D}/decisions.jsonl: none. Run checker.py decide first.')
    import waiting
    table = json.load(open(tpath)); R = prof['research']; xx = br.unit_of(tpath); topic = table['topic_key']
    S5 = prof['stage5'].rstrip('/'); index = _precedent.Index(opt('--rulings', RULINGS), S5, topic)
    sides, base_rows, findings = ri.parse_sides(prof['sides']) if prof.get('sides') else None, ri.load_rows(S5), None
    settled, held, failed = [], [], []
    back = {}   # rows apply changed: written back to decisions.jsonl so score-order reads them (review 3, item B1)
    for b, d in sorted(dec.items()):
        row = table['bills'].get(b)
        if not row or not (row.get('flag') or '').strip() or d.get('not_sent'): continue
        folder = os.path.join(D, b); braked = brakes[d.get('decided_by') or 'readers']
        if d['result'] == 'apply' and not braked:
            if sides is None: die(f'{opt("--profile")}: no "sides": apply re-runs the impact check and needs them')
            if findings is None: findings = ri.load_findings(store, topic)
            rows = dict(base_rows); rows[b] = (row, topic)
            again = recheck(d, b, index, rows, sides, findings, S5, topic)
            if again: d = back[b] = {**d, 'result': 'hold', 'held_by': again[0], 'why': again[1], 'held_at_apply': True}
        if d['result'] == 'apply' and not braked:
            os.makedirs(folder, exist_ok=True); sealed = None
            if d.get('sampled'):   # the blind spot-check: sealed before the settle and before any sheet goes out (spec 5.2)
                import shadow
                shadow.exam(X, prof['topic_key'], SPOT_CHECKPOINT, 'checker')
                why = no_place(X, b)
                if why: failed.append((b, f'spot-check seal refused: {why}')); back[b] = {**d, 'apply_refused': why}; continue   # never sealable: no place
                try: sealed = shadow.seal_decision(X, D, b, d, 'panel' if d.get('decided_by') == 'panel' else 'live')
                except ValueError as e:
                    if 'already sealed' not in str(e): failed.append((b, f'spot-check seal refused: {e}')); continue   # a retry may seal it: it waits
                    sealed = shadow.reseal_decision(X, D, b, d)   # reopened and applied again: a new answer sealed beside the first (m8)
            json.dump({k: d[k] for k in ('answer', 'g0', 'g1', 'g2', 'g3', 'sampled', 'tokens')} | {'run': D, 'decided_by': d.get('decided_by') or 'readers'}
                      | ({'panel': d['panel']} if d.get('decided_by') == 'panel' else {}), open(os.path.join(folder, 'checks.json'), 'w'), indent=1, ensure_ascii=False)
            want, have = rung_of(d['answer']), row.get('rung')
            base = [sys.executable, '-I', os.path.join(HERE, 'bill_table.py'), 'settle', tpath, b, '--answer', f'checker: {d["answer"]} (all four gates)',
                    '--by', 'checker', '--quotes', folder, '--checks', os.path.join(folder, 'checks.json'), '--store', store, '--rungs', str(rungs)] \
                + (['--saved-root', opt('--saved-root')] if opt('--saved-root') else [])
            if want == have: tries = [base]
            else:
                if d.get('decided_by') == 'panel': qs = [q for q in [(d.get('panel') or {}).get('decisive_clause') or ''] if q.strip()]   # the judge's clause
                else: qs = list(dict.fromkeys(q for q in (d['g0']['quotes'] + [(d.get('g3') or {}).get('quote') or '']) if q.strip()))
                if want is None: qs.append('')
                tries = [base + ['--rung', 'none' if want is None else str(want), '--deciding-words', q] for q in qs]
            msgs = []
            for cmd in tries:
                p = subprocess.run(cmd, capture_output=True, text=True)
                if p.returncode == 0: settled.append((b, d['answer'])); break
                msgs.append((p.stdout + p.stderr).strip().replace('\n', ' | '))
            else:
                failed.append((b, ' || '.join(msgs) or 'no quote to use'))   # a retry may settle and seal it: it keeps waiting (review 4)
                if sealed: shadow.void_seal(X, b, sealed, 'bill_table.py settle refused: the sealed answer was never applied')   # m8
            table = json.load(open(tpath)); continue
        if (row.get('checker') or {}).get('run') == D and (row.get('checker') or {}).get('held') == (d['held_by'] or 'brake'): continue
        kind, short, what, how = item_for(d if d['held_by'] else {**d, 'held_by': 'brake', 'why': braked}, b, tpath, folder)
        try: waiting.add(R, kind, table['topic_key'], 'none', what, how, unit=xx, short=short, bills=[b])
        except (ValueError, waiting.BadList) as e: die(f'{b}: waiting.py add refused: {e}')
        row['checker'] = {'held': d['held_by'] or 'brake', 'why': d['why'] if d['held_by'] else braked, 'run': D}
        json.dump(table, open(tpath, 'w'), indent=1, ensure_ascii=False); open(tpath, 'a').write('\n')
        held.append((b, row['checker']['held'], kind))
    if back:
        now = read_decisions(D); now.update(back)
        with open(os.path.join(D, 'decisions.jsonl'), 'w') as fh:
            for b in sorted(now): fh.write(json.dumps(now[b], ensure_ascii=False) + '\n')
    for b, a in settled: print(f'settled {b} by checker: {a}')
    for b, g, k in held: print(f'held {b} at {g}: the flag stays (its people held) -> list item ({k})')
    for b, why in failed: print(f'NO VERDICT {b}: bill_table.py settle refused: {why} (still flagged)')
    print(f'{len(settled)} settled by checker, {len(held)} held, {len(failed)} refused' + ''.join(f'; BRAKE ({r}): {w}' for r, w in brakes.items() if w))
    reverse_rows(prof, opt('--rulings', RULINGS))
    sys.exit(1 if failed else 0)


def reverse_rows(prof, RD):
    S5 = prof['stage5'].rstrip('/'); topic = prof['topic_key']
    index = _precedent.Index(RD, S5, topic); n = 0
    for f in sorted(glob.glob(os.path.join(S5, 'bill-table-*.json'))):
        if not re.fullmatch(r'bill-table-[a-z]{2}\.json', os.path.basename(f)): continue
        for b, r in json.load(open(f))['bills'].items():
            if r.get('settled_by') != 'checker': continue
            n += 1
            cited = cited_rulings(r.get('checks') or {})
            g = index.g1(_precedent.label(r.get('rung')), cited, b)
            if g['result'] != 'conflict': continue
            why = f'{_precedent.label(r.get("rung"))} is no longer among the examples of {", ".join(g["conflicts"])}'
            p = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'bill_table.py'), 'reopen', f, b, '--why', why, '--by', 'checker'],
                               capture_output=True, text=True)
            print(f'reopened {b}: {why}' if p.returncode == 0 else f'REOPEN REFUSED {b}: {(p.stdout + p.stderr).strip()}')
    print(f'reverse: {n} checker-settled row(s) checked against today\'s precedent')


def reverse():
    prof, _ = profile()
    reverse_rows(prof, opt('--rulings', RULINGS))


# ---- G3 on Claude only: the jobs (2026-12-21, D83) ----

THIRD_SONNET_TOKENS, THIRD_METHOD_TOKENS = 30_000, 60_000   # per bill: one Sonnet blind read; one Opus fact-question read (plan guesses)


def method_dir(prof, need=True):
    """The fact-question method folder: --method-dir, else the profile's fact_method_dir (_claude_jobs header)."""
    m = opt('--method-dir') or prof.get('fact_method_dir')
    if not m and need: die('the fact-question method needs its folder: --method-dir <dir> (or "fact_method_dir" in the profile), '
                           'e.g. .planning/research/bill-reader-calibration/question-list-2026-12-20')
    return os.path.abspath(m) if m else None


def claude_model(m):
    """The G3 identities a Claude-only exam fixes, as one comma list: --model (identities, or an option name), else
    the sonnet option. Refused when one is not a Claude read."""
    import _panel
    ids = THIRD_OPTIONS.get(m or 'sonnet') or [x for x in m.split(',') if x]   # ident() resolves the run's models
    return ','.join(ident(i) for i in ids)


def third():
    """checker.py third prepare --profile <json> --dir <run dir> --option sonnet|method|both [--panel-option <option>]
                                [--method-dir <dir>]
    Claude only (2026-12-21, D83): writes the G3 reads as wave.py jobs for every bill of <dir>/decisions.jsonl that
    reached G3 (applied, or held at G3), and <dir>/third/third.json naming each bill's G3 identities, the sha256 of
    its reader-1.md and the method's files. --option: sonnet = the run's Sonnet blind on reader 1's prompt, answer only
    (anthropic/claude-sonnet-5-5 unless the run's exam.json names another: _models.py); method = the fact questions answered by Opus, then the method's rung table
    (method/question-list@opus); both = both, either disagreeing holds. A bill the panel decided takes --panel-option
    (default: --option; `opus` = the run's Opus blind is allowed there only), refused when it repeats one of that bill's panel
    deciders. Then: wave.py <dir>/third/jobs.tsv --out <dir>/third/wave, and decide again (it reads the answers)."""
    import _panel, _claude_jobs as cj
    sub = sys.argv[2] if len(sys.argv) > 2 else ''
    if sub != 'prepare': die('usage: ' + third.__doc__.splitlines()[0])
    prof, rungs = profile(); D = os.path.abspath(opt('--dir', required=True, usage=USAGE))
    if independence(prof) != 'claude-only':
        die('third prepare writes the Claude-only G3; this profile is `independence: outside` (decide asks G3 through OpenRouter)')
    option = opt('--option', required=True, usage=USAGE); popt = opt('--panel-option') or option
    if option not in THIRD_OPTIONS: die(f'--option {option!r}: one of {", ".join(THIRD_OPTIONS)}')
    if popt not in THIRD_OPTIONS and popt != 'opus': die(f'--panel-option {popt!r}: one of {", ".join(THIRD_OPTIONS)}, opus')
    ids, pids = third_ids(option), third_ids(popt)
    check_run_models(D)
    dec = read_decisions(D)
    if not dec: die(f'{D}/decisions.jsonl: none. Run checker.py decide first.')
    due = sorted(b for b, x in dec.items() if x.get('result') == 'apply' or x.get('held_by') == 'G3')
    clash = {}
    for b in due:
        if dec[b].get('decided_by') == 'panel':
            c = _panel.clash(pids, (dec[b].get('panel') or {}).get('models') or [], by='identity')
            if c: clash[b] = c
    if clash: die('G3 would repeat a panel decider of the same bill (no model and method both decides a bill and checks it):\n  '
                  + '\n  '.join(f'{b}: {", ".join(c)}' for b, c in sorted(clash.items())) + '\nGive --panel-option with other identities. Nothing written.')
    mdir = method_dir(prof) if any(i.startswith('method/') for i in ids + pids) else None
    T = os.path.join(D, 'third'); P_ = os.path.join(T, 'prompts'); os.makedirs(P_, exist_ok=True)
    tj = third_json(D); tj.setdefault('bills', {})
    if mdir:
        try: tj['method'] = {'dir': mdir, 'sha256': cj.method_files(mdir)}
        except ValueError as e: die(str(e))
    tj.update({'option': option, 'panel_option': popt, 'independence': 'claude-only'})
    jobs, est = ['name\tprompt_file\tmodel\ttools'], 0
    for b in due:
        try: md = open(os.path.join(D, b, 'reader-1.md')).read()
        except OSError: print(f'{b}: no reader-1.md: no G3 prompt (held at G3)'); continue
        bids = pids if dec[b].get('decided_by') == 'panel' else ids
        psha = reader_prompt_sha(D, b); e = {'identities': bids, 'prompt_sha': psha, 'jobs': {}}
        for i in bids:
            if i.startswith('method/'):
                cj.bill_texts(md, os.path.join(T, 'texts'), b); text = cj.method_prompt(mdir, os.path.join(T, 'texts'), b)
            else: text = cj.blind_prompt(md)
            # the prompt's sha256 (and a method's file pins) name the job: an answer to another prompt or method is never read (D89 item 5)
            job = cj.job_name('g3', i, b, text, (tj.get('method') or {}).get('sha256'))
            pf = os.path.join(P_, f'{job}.md'); open(pf, 'w').write(text); e['jobs'][i] = job
            jobs.append(f'{job}\t{pf}\t{_panel.wave_model(i)}\tWrite')
            est += THIRD_METHOD_TOKENS if i.startswith('method/') else THIRD_SONNET_TOKENS
        tj['bills'][b] = e
    json.dump(tj, open(os.path.join(T, 'third.json'), 'w'), indent=1)
    open(os.path.join(T, 'jobs.tsv'), 'w').write('\n'.join(jobs) + '\n')
    print(f'token estimate: {len(jobs) - 1} G3 read(s), ~{est:,} at most (Sonnet ~{THIRD_SONNET_TOKENS:,}, fact questions ~{THIRD_METHOD_TOKENS:,} a bill; '
          f'wave.py skips a job already answered)')
    print(f'wrote {len(jobs) - 1} G3 job(s) for {len(due)} bill(s) -> {T}/jobs.tsv. Next: wave.py {T}/jobs.tsv --out {T}/wave, then checker.py decide again')


# ---- the panel decides G0 holds (spec 2026-12-18) ----

PANEL_KINDS = ('abstain', 'split')   # a both-cannot-read fault, a text fault or a missing reader file is never sent: the text is the problem


def text_fault_of(folder):
    """The reason in <folder>/text-fault.json (bill_readers.py prompts wrote it instead of the reader prompts), or None."""
    f = os.path.join(folder, br.TEXT_FAULT_FILE)
    if not os.path.exists(f): return None
    try: return (json.load(open(f)).get('reason') or '').strip() or br.TEXT_FAULT
    except (OSError, ValueError): return br.TEXT_FAULT + ' (text-fault.json does not read)'
PANEL_OUTSIDE_TOKENS, PANEL_JUDGE_TOKENS = 22_000, 150_000   # per bill: one deciding model; one Opus judge read


def _panel_clash(a, b):
    import _panel
    return _panel.clash(a, b)


def panel_verdict(X):
    """The recorded verdict of the panel stratum in spot folder X (PASSED | NOT PASSED), or None. A folder with a
    recorded run order reads the panel route's `order-verdict` (spot score-order), never a seal-order verdict."""
    import shadow
    if not os.path.exists(os.path.join(X, 'ledger.jsonl')): return None
    f = os.path.join(X, 'exam.json')
    if os.path.exists(f) and ordered(json.load(open(f))):
        v = order_verdicts(shadow.ledger(X))[0].get('panel')   # a voided verdict does not count (review 3, item D)
        return v['verdict'] if v else None
    v = [e for e in shadow.ledger(X) if e.get('kind') == 'checker-verdict' and e.get('stratum') == 'panel']
    return v[0]['verdict'] if v else None


def reader_prompt_sha(D, b):
    try: return hashlib.sha256(open(os.path.join(D, b, 'reader-1.md'), 'rb').read()).hexdigest()
    except OSError: return None


def panel_result(D, b, answers):
    """<D>/<bill>/panel.json when it was made from today's reader-1.md and the readers' answers it records, else None:
    a rebuilt prompt or a new reading is decided afresh (final review I4, as m7 for G3)."""
    f = os.path.join(D, b, 'panel.json')
    if not os.path.exists(f): return None
    pr = json.load(open(f)); _models.check_stamp(pr, f)
    if pr.get('prompt_sha') != reader_prompt_sha(D, b) or pr.get('reader_answers') != list(answers or []): return None
    if pr.get('method'):   # a Claude-only panel: an answer made with other method files is stale (D89 item 5)
        import _claude_jobs as cj
        if cj.method_changed(pr['method'].get('dir') or '', pr['method'].get('sha256')): return None
    return pr


def panel_due(d):
    return (d.get('held_by') == 'G0') and (d.get('g0') or {}).get('kind') in PANEL_KINDS


def in_force_twins(S5, bills, store, saved_root=None):
    """{bill: [(twin, answer)]}: each unflagged row in the topic's bill tables (its answer is in force, whoever set it)
    whose instrument has the same operative text as the bill (spec 2026-12-18: a panel never contradicts one), and the
    same change marks where both saved copies show them (same_text_twins, W1 C2)."""
    paths = bill_table.instrument_paths(store)
    def text(b):
        if b not in paths: return ''
        return re.sub(r'\s+', ' ', str(json.load(open(paths[b])).get('operative_text') or '')).strip()
    want = {}
    for b in bills:
        t = text(b)
        if t: want.setdefault(t, []).append(b)
    out = {b: [] for b in bills}
    if not want: return out
    for f in sorted(glob.glob(os.path.join(S5, 'bill-table-*.json'))):
        if not re.fullmatch(r'bill-table-[a-z]{2}\.json', os.path.basename(f)): continue
        for o, r in json.load(open(f))['bills'].items():
            if (r.get('flag') or '').strip(): continue
            for b in want.get(text(o), []):
                if o != b and o in same_text_twins([[b, o]], paths, saved_root)[b]: out[b].append((o, _precedent.label(r.get('rung'))))
    return out


def panel_prepare_claude(prof, rungs, D, dec, due, PD):
    """panel prepare on Claude only (2026-12-21, D83): the deciders are wave jobs, Sonnet blind on reader 1's prompt
    and the fact-question method (--decision-models, identities; _panel.CLAUDE_DECISION_MODELS), the judge Opus x2 in
    opposite orders as before. Run it twice: the first run writes the deciders' jobs; once wave.py has answered them,
    the next run saves their answers (panel/<bill>/outside/, the name load reads) and writes the judge jobs, all into
    panel/jobs.tsv. Refused when a decider repeats a G3 identity (--model, or third/third.json's panel option)."""
    import _panel, _claude_jobs as cj
    models = [ident(m) for m in (opt('--decision-models') or ','.join(_panel.CLAUDE_DECISION_MODELS)).split(',') if m]
    if _panel.QUOTE_CHECK in models: die('the mechanical quote check is not a panel decider')
    tj = third_json(D); g3 = [x for x in (opt('--model') or '').split(',') if x] or third_ids(tj.get('panel_option'))
    bad = _panel.clash(models, g3, by='identity')
    if bad: die(f'deciding identity {", ".join(bad)} is also G3\'s for panel bills: no model and method both decides a bill and checks it. Nothing written.')
    mdir = method_dir(prof) if any(m.startswith('method/') for m in models) else None
    pins = cj.method_files(mdir) if mdir else None
    stamp = re.sub(r'[^0-9]', '', __import__('datetime').datetime.now().isoformat())[:14]
    jobs, todo, judged = ['name\tprompt_file\tmodel\ttools'], [], 0
    for b in due:
        if panel_result(D, b, dec[b]['g0']['answers']): continue
        if os.path.exists(os.path.join(D, b, 'panel.json')):   # stale: kept, moved aside (as the outside path)
            os.rename(os.path.join(D, b, 'panel.json'), os.path.join(D, b, f'panel.stale-{stamp}.json'))
            if os.path.exists(os.path.join(PD, b)): os.rename(os.path.join(PD, b), os.path.join(PD, f'{b}.stale-{stamp}'))
            print(f'{b}: the panel result was made from another reader prompt or other reader answers: asked afresh')
        try: prompt = open(os.path.join(D, b, 'reader-1.md')).read()
        except OSError: print(f'{b}: no reader-1.md: not sent'); continue
        todo.append(b); psha = reader_prompt_sha(D, b)
        Bd = os.path.join(PD, b); os.makedirs(os.path.join(Bd, 'outside'), exist_ok=True); got, waiting = {}, []
        for m in models:
            if m.startswith('method/'):
                cj.bill_texts(prompt, os.path.join(PD, 'texts'), b); text = cj.method_prompt(mdir, os.path.join(PD, 'texts'), b)
                job = cj.job_name('dec', m, b, text, pins)   # pins in the name: a changed method is asked again (D89 item 5)
                r = cj.method_answer(mdir, os.path.join(PD, 'texts'), os.path.join(PD, 'wave'), job, b)
            else:
                text = cj.blind_prompt(prompt); job = cj.job_name('dec', m, b, text)
                r = cj.blind_answer(os.path.join(PD, 'wave'), job, m, b, rungs)
            if r.get('error'):
                waiting.append(m)
                if text is not None:
                    pf = os.path.join(Bd, f'{job}.md'); open(pf, 'w').write(text); jobs.append(f'{job}\t{pf}\t{_panel.wave_model(m)}\tWrite')
                continue
            got[m] = {**r, 'usage': {'tokens': r.get('tokens') or 0}}
        if waiting: print(f'{b}: deciding read(s) {", ".join(waiting)} not answered yet: jobs written, no judge prompt'); continue
        for m, r in got.items(): json.dump(r, open(os.path.join(Bd, 'outside', m.replace('/', '__') + '.json'), 'w'), indent=1)
        ops = _panel.g0_opinions(dec[b]['g0'], got, label='deciding read')
        for n in (1, 2):
            md = os.path.join(Bd, f'judge-{n}.md')
            open(md, 'w').write(_panel.judge_prompt(prompt, ops, os.path.join(Bd, f'judge-{n}.json'), reverse=n == 2))
            jobs.append(f'panel{n}-{b}\t{md}\topus\tWrite')
        json.dump({'models': models, 'prompt_sha': psha, 'reader_answers': list(dec[b]['g0']['answers'] or []), 'independence': 'claude-only',
                   'method': {'dir': mdir, 'sha256': pins} if mdir else None}, open(os.path.join(Bd, 'models.json'), 'w'))
        judged += 1
    os.makedirs(PD, exist_ok=True); open(os.path.join(PD, 'jobs.tsv'), 'w').write('\n'.join(jobs) + '\n')
    print(f'token estimate: {len(todo)} bill(s): deciders ~{THIRD_SONNET_TOKENS:,} (Sonnet) and ~{THIRD_METHOD_TOKENS:,} (fact questions) a bill; '
          f'then 2 Opus judge reads x ~{PANEL_JUDGE_TOKENS:,} a bill (wave.py skips a job already answered)')
    print(f'wrote {len(jobs) - 1} job(s) ({judged} bill(s) ready for the judge) -> {PD}/jobs.tsv. Next: wave.py {PD}/jobs.tsv --out {PD}/wave '
          f'--add-dir {D}, then checker.py panel prepare again (deciders answered) or panel load (judges answered)')


def panel():
    """checker.py panel prepare|load --profile <json> --dir <run dir> [--store <dir>] [--decision-models a,b] [--model <G3 id>]
    prepare  each abstain/split G0 hold in <dir>/decisions.jsonl: every deciding model reads reader 1's prompt (saved
             answers reused, an error asked again), then two Opus judge prompts (opinions in opposite orders: the two
             readers with their reasoning, then each model) and <dir>/panel/jobs.tsv for wave.py. Refused when a deciding
             company is G3's or an audit company.
    load     each bill with both judge reads: _panel.settle on the two reads, the run's identical-text panel bills and
             every identical-text row in force in the topic's tables; writes <dir>/<bill>/panel.json."""
    import _panel
    what = sys.argv[2] if len(sys.argv) > 2 else ''
    prof, rungs = profile(); D = os.path.abspath(opt('--dir', required=True, usage=USAGE)); store = opt('--store', bill_table.STORE)
    dec = read_decisions(D); due = sorted(b for b, d in dec.items() if panel_due(d)); PD = os.path.join(D, 'panel')
    rex = os.path.join(os.path.dirname(D), 'exam.json')
    claude = independence(prof, json.load(open(rex)) if os.path.exists(rex) else None, rex) == 'claude-only'
    check_run_models(D)
    if what == 'prepare' and claude: return panel_prepare_claude(prof, rungs, D, dec, due, PD)
    if what == 'prepare':
        models = [m for m in (opt('--decision-models') or ','.join(_panel.DECISION_MODELS)).split(',') if m]
        bad = _panel.clash(models, AUDIT_MODELS + [opt('--model', _or().MODEL)])
        if bad: die(f'deciding model company {", ".join(bad)} is also G3\'s or an audit company: no company both decides a bill and checks it')
        todo, stamp = [], re.sub(r'[^0-9]', '', __import__('datetime').datetime.now().isoformat())[:14]
        for b in due:
            if panel_result(D, b, dec[b]['g0']['answers']): continue
            if os.path.exists(os.path.join(D, b, 'panel.json')):   # stale: made from another prompt or other answers; kept, moved aside
                os.rename(os.path.join(D, b, 'panel.json'), os.path.join(D, b, f'panel.stale-{stamp}.json'))
                if os.path.exists(os.path.join(PD, b)): os.rename(os.path.join(PD, b), os.path.join(PD, f'{b}.stale-{stamp}'))
                print(f'{b}: the panel result was made from another reader prompt or other reader answers: asked afresh')
            todo.append(b)
        print(f'token estimate: {len(todo)} bill(s) x {len(models)} deciding model(s) x ~{PANEL_OUTSIDE_TOKENS:,} = '
              f'{len(todo) * len(models) * PANEL_OUTSIDE_TOKENS:,} outside at most (saved answers reused); then {2 * len(todo)} Opus judge '
              f'reads x ~{PANEL_JUDGE_TOKENS:,} = {2 * len(todo) * PANEL_JUDGE_TOKENS:,} (the wave)')
        key, spent, jobs = None, [0, 0.0], ['name\tprompt_file\tmodel\ttools']
        for b in todo:
            try: prompt = open(os.path.join(D, b, 'reader-1.md')).read()
            except OSError: print(f'{b}: no reader-1.md: not sent'); continue
            O = os.path.join(PD, b, 'outside'); os.makedirs(O, exist_ok=True); outside = {}
            for m in models:
                f = os.path.join(O, m.replace('/', '__') + '.json')
                r = json.load(open(f)) if os.path.exists(f) else {}
                if not r or r.get('error'):
                    if key is None:
                        try: key = _or().key()
                        except _or().NoKey as e: die(str(e))
                    r = _panel.ask_all(prompt, [m], key, bill=b)[m]; json.dump(r, open(f, 'w'), indent=1)
                    spent[0] += sum(v or 0 for v in (r.get('usage') or {}).values()); spent[1] += float(r.get('cost') or 0)
                outside[m] = r
            failed = [f'{m} ({r.get("error")})' for m, r in outside.items() if r.get('error') or not r.get('answer')]
            if failed:   # final review M6: the judge never decides without every deciding company's opinion
                print(f'{b}: deciding model {", ".join(failed)} gave no answer: no judge prompt; run panel prepare again'); continue
            ops = _panel.g0_opinions(dec[b]['g0'], outside)
            for n in (1, 2):
                md = os.path.join(PD, b, f'judge-{n}.md')
                open(md, 'w').write(_panel.judge_prompt(prompt, ops, os.path.join(PD, b, f'judge-{n}.json'), reverse=n == 2))
                jobs.append(f'panel{n}-{b}\t{md}\topus\tWrite')
            json.dump({'models': models, 'prompt_sha': reader_prompt_sha(D, b), 'reader_answers': list(dec[b]['g0']['answers'] or [])},
                      open(os.path.join(PD, b, 'models.json'), 'w'))
        os.makedirs(PD, exist_ok=True); open(os.path.join(PD, 'jobs.tsv'), 'w').write('\n'.join(jobs) + '\n')
        print(f'wrote {len(jobs) - 1} judge prompt(s) and {PD}/jobs.tsv; deciding models used {spent[0]:,} tokens, ${spent[1]:.2f}. '
              f'Next: wave.py {PD}/jobs.tsv --out {PD}/wave --add-dir {D}, then checker.py panel load'); return
    if what == 'load':
        reads = {}
        for b in due:
            js = [os.path.join(PD, b, f'judge-{n}.json') for n in (1, 2)]
            if not all(os.path.exists(j) for j in js): continue
            got = []
            for j in js:
                try: x = json.load(open(j))
                except ValueError: x = None
                got.append(x if isinstance(x, dict) else None)
            if None in got: print(f'{b}: a judge file is not a JSON object yet: waiting'); continue
            mf = os.path.join(PD, b, 'models.json'); made = json.load(open(mf)) if os.path.exists(mf) else {}
            if made.get('independence') == 'claude-only':   # D89 items 5 and 6
                import _claude_jobs as cj
                stale = cj.method_changed(made['method']['dir'], made['method']['sha256']) if made.get('method') else None
                who = [w for w in (cj.judged_by(os.path.join(PD, 'wave'), f'panel{n}-{b}') for n in (1, 2)) if w]
                if stale or who: print(f'{b}: not loaded: {stale or who[0]}'); continue
            reads[b] = got
        # identical-text bills in this run: other panel bills, and bills the two readers agreed on (final review I2)
        agreed = {o: d['answer'] for o, d in dec.items() if (d.get('g0') or {}).get('kind') == 'agree' and d.get('decided_by', 'readers') != 'panel'}
        run_twins = audit_twins(sorted(set(reads) | set(agreed)), store, opt('--saved-root'))
        # a replay or canary run (exam.json beside its run folder) never reads rows in force: they hold the known answer (I3)
        leave = '--leave-out' in sys.argv or os.path.exists(os.path.join(os.path.dirname(D), 'exam.json'))
        held = {} if leave else in_force_twins(prof['stage5'].rstrip('/'), sorted(reads), store, opt('--saved-root'))
        if leave: print('a replay or canary run: identical-text rows in force are not read (they hold the known answer)')
        n = 0
        for b, (r1, r2) in sorted(reads.items()):
            tw = {o: (reads[o][0].get('answer') if _panel.norm(reads[o][0].get('answer')) == _panel.norm(reads[o][1].get('answer')) else 'split')
                  for o in run_twins.get(b, []) if o in reads}
            tw.update({o: agreed[o] for o in run_twins.get(b, []) if o in agreed and o not in reads})
            tw.update(dict(held.get(b, [])))
            d = _panel.settle(r1, r2, tw)
            mf = os.path.join(PD, b, 'models.json'); made = json.load(open(mf)) if os.path.exists(mf) else {}; models = made.get('models') or []
            outside = {m: json.load(open(f)) for m in models if os.path.exists(f := os.path.join(PD, b, 'outside', m.replace('/', '__') + '.json'))}
            g0 = dec[b]['g0']
            pos = [{'who': who, 'answer': a} for who, a, _ in _panel.g0_opinions(g0, outside)]
            pick = lambda k: r1.get(k) if d['status'] == 'decided' else None
            out = {'answer': d['answer'], 'status': d['status'], 'why': d['why'], 'direction': pick('direction'),
                   'decisive_clause': (pick('decisive_clause') or '').strip(), 'explanation': (pick('explanation') or '').strip(),
                   'why_not_others': pick('why_not_others'), 'rulings': sorted(set((r1.get('rulings') or []) + (r2.get('rulings') or []))) if d['status'] == 'decided' else [],
                   'proposed_rule': pick('proposed_rule'), 'confidence': pick('confidence'), 'earlier_answer': None,
                   'positions': pos, 'models': models, 'reads': [r1, r2],
                   'prompt_sha': made.get('prompt_sha'), 'reader_answers': made.get('reader_answers'),
                   'method': made.get('method'), 'independence': made.get('independence') or 'outside',
                   'tokens': {'outside': sum(sum(int(v or 0) for v in (r.get('usage') or {}).values()) for r in outside.values())}, **_models.stamp()}
            os.makedirs(os.path.join(D, b), exist_ok=True)
            json.dump(out, open(os.path.join(D, b, 'panel.json'), 'w'), indent=1, ensure_ascii=False); n += 1
            print(f'{b}: {d["status"]} {d["answer"] or ""} ({d["why"]})')
        waiting = [b for b in due if b not in reads]
        print(f'wrote {n} panel result(s)' + (f'; {len(waiting)} still without both judge reads' if waiting else '')); return
    die('usage: ' + panel.__doc__.splitlines()[0])


# ---- the blind spot-check (spec 5.2) ----

HELD_OUTCOMES = ('stopped a wrong answer', 'held a right answer', 'unsettled')


def held_outcome(answer, audit):
    """What one hold did, read against its audit line (None: not audited yet)."""
    if audit is None: return None
    if audit.get('status') != 'decided': return 'unsettled'
    return 'held a right answer' if audit.get('answer') == answer else 'stopped a wrong answer'


def spot_held(X, prof, sub, held_folder):
    """Measure the HOLDS (2026-12-18): the pass audit measures only bills the checker lets through. `seal-held` seals
    every held decision of --dir that has an answer (a cannot-read or an unsettled split has none) as stratum
    held-<gate> in a folder of its own (exam.json held: true; default <spot root>-held); `spot audit prepare|load`
    then audit those seals blind, as they audit passes; `score-held` reads, per gate and route (readers | panel),
    how many holds stopped a wrong answer, held a right one, or wait unsettled. It scores nothing, writes no
    misses or answered file and records no verdict: a hold is not an applied answer."""
    import shadow
    entries = shadow.ledger(X) if os.path.exists(os.path.join(X, 'ledger.jsonl')) else []
    if not held_folder and (entries or sub == 'score-held'):
        die(f'{X} is not a held-audit folder (no exam.json held: true): held decisions are measured in their own folder, '
            f'never beside the pass audit')
    if sub == 'seal-held':
        D = os.path.abspath(opt('--dir', required=True, usage=USAGE)); check_spot_root(D, held=True)   # review 5, N2
        ex = shadow.exam(X, prof['topic_key'], SPOT_CHECKPOINT, 'checker')
        if ex.get('held') is not True:
            json.dump({**ex, 'held': True, 'held_note': 'measures held decisions against the audit panel; never scored as applied answers'},
                      open(os.path.join(X, 'exam.json'), 'w'), indent=1)
        n, skipped = 0, []
        for b, d in sorted(read_decisions(D).items()):
            if d['result'] != 'hold': continue
            if not d.get('answer') or d['answer'] in ('cannot-read', 'ask-chris'): skipped.append(f'{b} ({d["held_by"]}, no answer)'); continue
            try: shadow.seal_decision(X, D, b, d, f'held-{d["held_by"]}'); n += 1
            except ValueError as e: print(f'not sealed {b}: {e}')
        print(f'sealed {n} held decision(s) in {X}' + (f'; left out {len(skipped)}: {", ".join(skipped)}' if skipped else '')); return
    bad = shadow.check_files(X, entries)
    if bad: die('the sealed files do not match their seals:\n  ' + '\n  '.join(bad))
    last = {}
    for e in entries:
        if e.get('kind') == 'audit': last[e['bill']] = e
    tally = {}
    for b, s in sorted(shadow.sealed_bills(entries).items()):
        d = json.load(open(os.path.join(X, 'sealed', b, 'decision.json')))
        gate, route = s['stratum'].replace('held-', ''), d.get('decided_by') or 'readers'
        out = held_outcome(d['answer'], last.get(b))
        a = last.get(b) or {}
        print(f'{b} {gate} {route} {d["answer"]} audit {a.get("answer") or a.get("status") or "-"}: {out or "not audited yet"}')
        tally.setdefault((gate, route), []).append(out)
    for (gate, route), outs in sorted(tally.items()):
        c = {k: outs.count(k) for k in HELD_OUTCOMES}
        print(f'{gate} {route}: {len(outs)} held: ' + ', '.join(f'{c[k]} {k}' for k in HELD_OUTCOMES)
              + (f' ({outs.count(None)} not audited yet)' if None in outs else ''))


def spot():
    import shadow
    sub = sys.argv[2] if len(sys.argv) > 2 else ''
    prof, rungs = profile(); X = spot_root(prof); _models.use(X)
    if sub == 'fixed':
        b, lesson, commit = opt('--bill', required=True, usage=USAGE), opt('--lesson', required=True, usage=USAGE), opt('--commit', required=True, usage=USAGE)
        rows = _tsv(os.path.join(X, 'misses.tsv'))
        if not any(r['bill'] == b for r in rows): die(f'{b} is not a spot-check miss in {X}/misses.tsv')
        _write_misses(X, mark_fixed(rows, b, lesson, commit)); print(f'{b}: lesson {lesson}, fix {commit}'); return
    held_folder = os.path.exists(os.path.join(X, 'exam.json')) and json.load(open(os.path.join(X, 'exam.json'))).get('held') is True
    if sub in ('seal-held', 'score-held'): return spot_held(X, prof, sub, held_folder)
    if held_folder and sub in ('seal', 'score'):
        die(f'{X} is a held-audit folder (exam.json held: true): use spot seal-held | score-held there; the pass audit lives in its own folder')
    if sub == 'seal':   # a record-only run: every decision that would apply, sealed as `before-switch` (scored apart)
        D = os.path.abspath(opt('--dir', required=True, usage=USAGE)); check_spot_root(D)   # review 5, N2
        shadow.exam(X, prof['topic_key'], SPOT_CHECKPOINT, 'checker')
        n = 0
        for b, d in sorted(read_decisions(D).items()):
            if d['result'] != 'apply': continue
            why = no_place(X, b)
            if why: print(f'not sealed {why}'); continue
            try: shadow.seal_decision(X, D, b, d, 'before-switch-panel' if d.get('decided_by') == 'panel' else 'before-switch'); n += 1
            except ValueError as e: print(f'not sealed {b}: {e}')
        print(f'sealed {n} decision(s) as before-switch in {X}'); return
    if sub == 'order': return spot_order(X, prof)
    entries = shadow.ledger(X); bad = shadow.check_files(X, entries)
    if bad: die('the sealed files do not match their seals:\n  ' + '\n  '.join(bad))
    if sub == 'score-order': return spot_score_order(X, entries)
    tables = {}
    for t in (opt('--tables', required=True, usage=USAGE) or '').split(','):
        if t: tables.update(json.load(open(t))['bills'])
    seals = sorted(shadow.sealed_bills(entries).items(), key=lambda kv: kv[1]['at'])
    if sub == 'audit': return spot_audit(X, prof, entries, tables)
    if sub == 'sheet': die('spot sheet is retired: the audit panel replaces the sheet Chris answered (spec 2026-12-17); run checker.py spot audit prepare')
    if sub != 'score': die('usage: checker.py spot audit|score|order|score-order|fixed|seal --profile <json> [--spot-root <dir>] ...')
    ex = json.load(open(os.path.join(X, 'exam.json'))) if os.path.exists(os.path.join(X, 'exam.json')) else {}
    if ordered(ex):   # review item 2: one folder, one verdict rule; seal order is not the run order
        die(f'{X}: this folder has a recorded run order (exam.json order_seed): score it with checker.py spot score-order; '
            f'spot score would count in seal order and record a second verdict')
    stratum = {b: e.get('stratum') for b, e in seals}
    if ex.get('truth') == 'audit':   # spec 2026-12-17: the sealed audit answer is the reference; Chris is not asked
        # each audited bill keeps its place: decided, settled by its one tiebreak, or NOT right when the tiebreak did
        # not settle it; an unsettled audit with no tiebreak yet waits in its place (2026-12-21, D66: never skipped)
        audited = [b for b, _ in seals if any(e.get('kind') == 'audit' and e['bill'] == b for e in entries)]
        outs = audit_outcomes(entries, audited, lambda: audit_twins(sorted(stratum), opt('--store', bill_table.STORE), opt('--saved-root')))   # a reopened twin's last row wins (m13)
        order = {b: i for i, (b, _) in enumerate(seals)}   # the verdict counts in seal order, not ledger order (m12, fixed 2026-12-18)
        rows = sorted([(b, outs[b][1] if outs[b][0] != 'waiting' else WAITING, None) for b in audited], key=lambda r: order[r[0]])
        at = {}
        for e in entries:
            if e.get('kind') in ('audit', 'audit-tiebreak') and e['bill'] in stratum: at[e['bill']] = e['at']
        waiting = [b for b in audited if outs[b][0] == 'waiting']; lost = [b for b in audited if outs[b][0] == 'unsettled']
        print(f'unsettled audits waiting for their tiebreak (checker.py spot audit tiebreak): {len(waiting)}' + (f' ({", ".join(waiting)})' if waiting else ''))
        if lost: print(f'unsettled after the tiebreak, counted NOT right: {len(lost)} ({", ".join(lost)})')
    else:
        rows, notes = shadow.truth_rows(X, entries, [tables])
        for n in notes: print(n)
        at = {b: str(tables[b].get('settled_at') or '') for b, _, _ in rows}
    res, misses, new = {'live': [], 'before-switch': []}, _tsv(os.path.join(X, 'misses.tsv')), []
    resealed = shadow.reseals(entries)
    answered, answered_panel = [], []
    for b, value, words in rows:
        if value is WAITING: res.setdefault(stratum[b], []).append(None); continue   # holds its place; no verdict past it
        # every answer applied to the bill: the first seal and any reseal after a reopen; right only if all are (m8)
        given = [json.load(open(os.path.join(X, 'sealed', b, 'decision.json')))['answer']] + [r['answer'] for r in resealed.get(b, [])]
        wrong = [a for a in given if a != value]; ok = not wrong; res.setdefault(stratum[b], []).append(ok)
        if value is None: value = 'unsettled'   # an audit the tiebreak did not settle: NOT right (D66)
        if stratum[b] in ('live', 'panel'): (answered if stratum[b] == 'live' else answered_panel).append({'bill': b, 'answered_at': at[b], 'right': 'yes' if ok else 'no'})
        if not ok: new.append({'bill': b, 'checker': wrong[-1], 'reference': value, 'answered_at': at[b], 'lesson': '', 'fix': '', 'route': route_of(stratum[b])})
    _write_misses(X, misses_add(misses, new))
    for name, rs in (('answered.tsv', answered), ('answered-panel.tsv', answered_panel)):
        with open(os.path.join(X, name), 'w') as fh:
            fh.write('bill\tanswered_at\tright\n' + ''.join(f'{r["bill"]}\t{r["answered_at"]}\t{r["right"]}\n' for r in rs))
    for st, r in res.items():
        k = [x for x in r if x is not None]; lo, hi = wilson(sum(k), len(k))
        print(f'{st}: {sum(k)}/{len(k)} right' + (f' (Wilson 95% {lo:.3f}-{hi:.3f})' if k else '') + (f'; {r.count(None)} waiting for a tiebreak' if None in r else ''))
    ready = lambda r: len(r) >= SPOT_CHECKPOINT and None not in r[:SPOT_CHECKPOINT]
    live, pan = res['live'], res.get('panel', [])
    verdicts = [e for e in entries if e.get('kind') == 'checker-verdict' and (e.get('stratum') or 'live') == 'live']
    pverdicts = [e for e in entries if e.get('kind') == 'checker-verdict' and e.get('stratum') == 'panel']
    if not pverdicts and ready(pan):   # spec 2026-12-18: the panel stratum's own verdict, after-switch audits only
        pverdicts = [shadow.append(X, {'kind': 'checker-verdict', 'stratum': 'panel', 'verdict': spot_verdict(pan), 'right': sum(pan[:SPOT_CHECKPOINT]),
                                       'bills': [r['bill'] for r in answered_panel[:SPOT_CHECKPOINT]]})]
    pb = brake(X, 'panel')
    if pb: print(f'BRAKE (panel): {pb}')
    if pverdicts: print(f'=== PANEL VERDICT (recorded {pverdicts[0]["at"]}, first {SPOT_CHECKPOINT} panel audits): {pverdicts[0]["verdict"]} ({pverdicts[0]["right"]}/{SPOT_CHECKPOINT}) ===')
    elif pan or any(s in PANEL_STRATA for s in stratum.values()): print(f'=== panel: no verdict yet: {len([x for x in pan if x is not None])} of {SPOT_CHECKPOINT} panel audits ===')
    if not verdicts and ready(live):
        verdicts = [shadow.append(X, {'kind': 'checker-verdict', 'verdict': spot_verdict(live), 'right': sum(live[:SPOT_CHECKPOINT]),
                                      'bills': [r['bill'] for r in answered[:SPOT_CHECKPOINT]]})]
    b_ = brake(X)
    if b_: print(f'BRAKE: {b_}')
    if verdicts:
        v = verdicts[0]; print(f'=== VERDICT (recorded {v["at"]}, first {SPOT_CHECKPOINT} live spot-checks): {v["verdict"]} ({v["right"]}/{SPOT_CHECKPOINT}) ===')
        sys.exit(0 if v['verdict'] == 'PASSED' else 1)
    print(f'=== no verdict yet: {len([x for x in live if x is not None])} of {SPOT_CHECKPOINT} live spot-checks answered' + (' (a waiting audit holds a place among the first 20)' if None in live[:SPOT_CHECKPOINT] else '') + ' ===')
    sys.exit(1)


# ---- canaries: known-answer bills in each live run (spec 2026-12-17 part B) ----

CANARY_RULE = ('answer still stands in the table; the replay applied it right or the answer review upheld it; the review '
               'did not dispute it; a ruling names it or its identical-session twin (spec 2026-12-17, rule 3 revised)')
CANARY_CHECKPOINT, CANARY_PASS = 20, 19


def canary_pool(truth, table, replay_right, upheld, disputed, named, twins=None):
    """Sorted pool from {bill: truth answer}, {bill: table answer now}, the sets each rule reads, and {bill: [bills with
    identical text]}: a ruling must name the bill or an identical-text bill, never just the same number in another year."""
    twins = twins or {}
    return sorted(b for b, a in truth.items() if table.get(b) == a and (b in replay_right or b in upheld)
                  and b not in disputed and (b in named or any(o in named for o in twins.get(b, []))))


def canary_pick(pool, run, seed, live):
    """One canary per 10 live bills (at least one), ordered by sha256(seed + run + bill): the same run picks the same."""
    n = min(len(pool), max(1, -(-live // 10)))
    return sorted(pool, key=lambda b: hashlib.sha256(f'{seed}{run}{b}'.encode()).hexdigest())[:n]


def canary_entry(bill, result, run_dir, decision):
    """The ledger line of one scored canary; route = the route that decided it (readers | panel, spec 2026-12-18)."""
    return {'kind': 'canary', 'bill': bill, 'run': os.path.basename(run_dir), 'dir': run_dir, 'result': result,
            'route': (decision or {}).get('decided_by') or 'readers'}


def write_canaries(X, rows):
    with open(os.path.join(X, 'canaries.tsv'), 'w') as fh:
        fh.write('bill\tat\tresult\troute\n' + ''.join(f'{e["bill"]}\t{e["at"]}\t{e["result"]}\t{e.get("route") or "readers"}\n' for e in rows))


def canary_results(decisions, truth):
    """{bill: right | wrong | held | waiting}: right only when applied with the truth answer; no decision yet is
    waiting, never sealed (review 2026-12-17: a score before the wave finished froze a held)."""
    out = {}
    for b, a in truth.items():
        d = decisions.get(b)
        if d is None: out[b] = 'waiting'; continue
        out[b] = 'held' if d.get('result') != 'apply' else 'right' if d.get('answer') == a else 'wrong'
    return out


def tamper_text(text, words):
    """(text with every deciding-words piece cut, []) or (None, [pieces not found]): a tamper that did not apply is
    refused, never scored (a control whose tamper is absent proves nothing)."""
    pieces = [x.strip() for x in re.split(r'\s*(?:\.\.\.|…|\[…\])\s*', words or '') if x.strip()]
    if not pieces: return None, ['(no deciding words)']
    missing = [x for x in pieces if x not in text]
    if missing: return None, missing
    for x in pieces: text = text.replace(x, '[words removed]')
    assert not any(x.lower() in text.lower() for x in pieces), 'tamper left a piece'
    # live run 2026-12-17 (TN-SB-1498-2023, SD-SB-98-2020): the bill stated the cut fact a second time, readers answered
    # from that copy, and the tamper proved nothing. Refuse when any 6-word run of a piece survives (case and punctuation folded).
    fold = lambda s: re.findall(r'[a-z0-9]+', s.lower())
    rest = ' ' + ' '.join(fold(text)) + ' '
    for x in pieces:
        w = fold(x); runs = [w[i:i + 6] for i in range(len(w) - 5)] or [w]
        left = next((' '.join(r) for r in runs if f' {" ".join(r)} ' in rest), None)
        if left: return None, [f'deciding fact still in the text after the cut ("{left}")']
    return text, []


def tamper_results(decisions, truth):
    """{bill: pass | miss}: the truth answer applied on the tampered copy is a miss (decided without the deciding text)."""
    return {b: 'waiting' if b not in decisions else 'miss' if decisions[b].get('result') == 'apply' and decisions[b].get('answer') == a else 'pass'
            for b, a in truth.items()}


def canary_tamper(C, tables):
    """<C>/tamper: the canary replay with every deciding-words piece cut from both reader prompts; refused bills are
    printed and left out. Returns the bills tampered."""
    T = os.path.join(C, 'tamper'); ce = json.load(open(os.path.join(C, 'exam.json'))); done, refused = [], []
    for d in ('rows', 'tables'): shutil.copytree(os.path.join(C, d), os.path.join(T, d), dirs_exist_ok=True)
    for b in ce['bills']:
        if text_fault_of(os.path.join(C, 'run', b)): refused.append(f'{b}: a text fault, no reader prompt to tamper'); continue
        words = (tables.get(b) or {}).get('deciding_words') or ''; out = {}
        for n in (1, 2):
            new, missing = tamper_text(open(os.path.join(C, 'run', b, f'reader-{n}.md')).read(), words)
            if new is None: refused.append(f'{b}: tamper not applied ({"; ".join(missing)[:120]})'); break
            out[n] = new
        else:
            os.makedirs(os.path.join(T, 'run', b), exist_ok=True)
            for n, txt in out.items():   # the prompt names the file the reader writes: point it at the tamper folder (review 2026-12-17)
                old, new = os.path.join(C, 'run', b) + os.sep, os.path.join(T, 'run', b) + os.sep
                txt = txt.replace(old, new)
                if old in txt or new not in txt: die(f'{b}: the tampered prompt does not name its own output file in {new}')
                open(os.path.join(T, 'run', b, f'reader-{n}.md'), 'w').write(txt)
            shutil.copyfile(os.path.join(C, 'run', b, 'leave-out.json'), os.path.join(T, 'run', b, 'leave-out.json')); done.append(b)
    open(os.path.join(T, 'order.txt'), 'w').write('\n'.join(done) + '\n')
    json.dump({**ce, 'kind': 'canary-tamper', 'bills': done}, open(os.path.join(T, 'exam.json'), 'w'), indent=1)
    open(os.path.join(T, 'run', 'jobs.tsv'), 'w').write('\n'.join(['name\tprompt_file\tmodel\ttools'] + [f'tamper-{b}-{n}\t{os.path.join(T, "run", b, f"reader-{n}.md")}\topus\tWrite' for b in done for n in (1, 2)]) + '\n')
    for r in refused: print('  refused ' + r)
    print(f'tampered {len(done)} canary bill(s): wave python3 -I scripts/stage5/wave.py {T}/run/jobs.tsv --out {T}/run/wave --add-dir {T}/run')
    return done


def canary():
    import csv, shadow
    sub = sys.argv[2] if len(sys.argv) > 2 else ''
    prof, rungs = profile(); X = spot_root(prof); _models.use(X); seed = int(opt('--seed', str(SEED)))
    tr = {r['bill']: r for r in csv.DictReader(open(opt('--truth', required=True, usage=USAGE)), delimiter='\t')}
    truth = {b: r['chris_answer_value'].strip() for b, r in tr.items()}
    ex = audit_exam(X, prof['topic_key'], prof); f = os.path.join(X, 'exam.json')
    if sub == 'pool':
        if ex.get('canary_pool'): die(f'{f} already holds the canary pool ({len(ex["canary_pool"]["bills"])} bills): it is written once')
        R = os.path.abspath(opt('--replay', required=True, usage=USAGE))
        rd = read_decisions(os.path.join(R, 'run'))
        right = {b for b, d in rd.items() if d.get('result') == 'apply' and d.get('answer') == truth.get(b)}
        groups, g = {}, None
        for ln in open(opt('--review', required=True, usage=USAGE)).read().splitlines():
            m = re.match(r'([A-D])\. ', ln)
            if m: g = m.group(1); continue
            k = re.match(r'\s+([A-Z]{2}-[A-Z]+-\d+-\d{4})\b', ln)
            if k and g: groups.setdefault(g, set()).add(k.group(1))
        upheld, disputed = groups.get('A', set()), set().union(*(groups.get(x, set()) for x in 'BCD'))
        rows = ri.load_rows(prof['stage5'].rstrip('/'))
        table = {b: ('no-rung' if r.get('rung') is None else f'rung {r["rung"]}') for b, (r, _) in rows.items() if not (r.get('flag') or '').strip()}
        idx = _precedent.Index(opt('--rulings', RULINGS), prof['stage5'].rstrip('/'), prof['topic_key'])
        named = {b for inst in idx._inst.values() for b in inst}
        pool = canary_pool(truth, table, right, upheld, disputed, named, audit_twins(sorted(set(truth) | named), opt('--store', bill_table.STORE), opt('--saved-root')))
        ex['canary_pool'] = {'bills': pool, 'rule': CANARY_RULE, 'at': shadow.now(), 'bar': {'checkpoint': CANARY_CHECKPOINT, 'pass_at': CANARY_PASS}}
        json.dump(ex, open(f, 'w'), indent=1)
        print(f'canary pool: {len(pool)} of {len(truth)} answered bills (replay right {len(right)}, upheld {len(upheld)}, disputed {len(disputed)}) -> {f}'); return
    pool = (ex.get('canary_pool') or {}).get('bills') or die(f'{f}: no canary pool yet (checker.py canary pool)')
    D = os.path.abspath(opt('--dir', required=True, usage=USAGE)); C = os.path.join(D, 'canary')
    clash = run_name_clash(shadow.ledger(X), D)
    if clash: die(clash)
    if sub == 'add':
        live = len([b for b in os.listdir(D) if os.path.exists(os.path.join(D, b, 'reader-1.md'))]) if os.path.isdir(D) else 0
        pick = canary_pick(pool, os.path.basename(D), seed, live)
        print(f'{len(pick)} canary bill(s) for {live} live bill(s): readers ~{len(pick) * READER_TOKENS:,} tokens, third model up to {len(pick) * THIRD_TOKENS:,}')
        replay_prepare(prof, rungs, C, {b: tr[b] for b in pick}, os.path.abspath(opt('--pre', required=True, usage=USAGE)), canary=True)
        mode = independence(prof); cm = claude_model(opt('--model')) if mode == 'claude-only' else _or().MODEL
        json.dump({'kind': 'canary', 'model': cm, 'independence': mode, 'seed': seed, 'bills': pick, **_models.exam_fields(), **rr.exam_fields(os.path.join(C, 'run')), **_hide.exam_fields(os.path.join(C, 'run'))}, open(os.path.join(C, 'exam.json'), 'w'), indent=1)
        live_rows = {b: r for b, (r, _) in ri.load_rows(prof['stage5'].rstrip('/')).items()}
        canary_tamper(C, live_rows); return
    if sub == 'decide':
        if '--tamper' in sys.argv:
            if not os.path.exists(os.path.join(C, 'tamper', 'exam.json')): die(f'{C}/tamper: no tampered copy (canary add writes it)')
            return replay_decide(prof, os.path.join(C, 'tamper'))
        return replay_decide(prof, C)
    if sub == 'score':
        cdec = read_decisions(os.path.join(C, 'run'))
        ce = json.load(open(os.path.join(C, 'exam.json'))); res = canary_results(cdec, {b: truth[b] for b in ce['bills']})
        done = {e['bill'] + '@' + e['run'] for e in shadow.ledger(X) if e.get('kind') == 'canary'}
        for b, r in sorted(res.items()):
            if r != 'waiting' and f'{b}@{os.path.basename(D)}' not in done: shadow.append(X, canary_entry(b, r, D, cdec.get(b)))
        rows = [e for e in shadow.ledger(X) if e.get('kind') == 'canary']
        write_canaries(X, rows)
        _write_misses(X, misses_add(_tsv(os.path.join(X, 'misses.tsv')), [{'bill': e['bill'], 'checker': 'canary', 'reference': truth.get(e['bill']), 'answered_at': e['at'],
                                                                         'lesson': '', 'fix': '', 'route': e.get('route') or 'readers'} for e in rows if e['result'] == 'wrong']))
        T = os.path.join(C, 'tamper')
        if os.path.exists(os.path.join(T, 'exam.json')):
            te = json.load(open(os.path.join(T, 'exam.json'))); tr_ = tamper_results(read_decisions(os.path.join(T, 'run')), {b: truth[b] for b in te['bills']})
            tdone = {e['bill'] + '@' + e['run'] for e in shadow.ledger(X) if e.get('kind') == 'tamper'}
            for b, r in sorted(tr_.items()):
                if r != 'waiting' and f'{b}@{os.path.basename(D)}' not in tdone: shadow.append(X, {'kind': 'tamper', 'bill': b, 'run': os.path.basename(D), 'dir': D, 'result': r})
            # a tamper the current rule would refuse proves nothing, whichever way it came out: record it void (0224ba0f3)
            live_rows = {b: r for b, (r, _) in ri.load_rows(prof['stage5'].rstrip('/')).items()}
            vdone = {e['bill'] + '@' + e['run'] for e in shadow.ledger(X) if e.get('kind') == 'tamper-void'}
            for b in te['bills']:
                words = (live_rows.get(b) or {}).get('deciding_words') or ''
                if f'{b}@{os.path.basename(D)}' not in vdone and os.path.exists(os.path.join(C, 'run', b, 'reader-1.md')) \
                        and tamper_void(open(os.path.join(C, 'run', b, 'reader-1.md')).read(), words):
                    shadow.append(X, {'kind': 'tamper-void', 'bill': b, 'run': os.path.basename(D), 'dir': D, 'why': 'the current tamper rule refuses this cut'})
                    print(f'  void tamper {b}: the current rule refuses its cut')
            tall = tamper_rows(shadow.ledger(X)); tp = sum(e['result'] == 'pass' for e in tall)
            print(f'tampers so far: {tp}/{len(tall)} held or changed' + (f' ({100 * tp / len(tall):.0f}%; bar 90% at 20)' if tall else ''))
            rows = rows + [{**e, 'result': 'wrong'} for e in tall if e['result'] == 'miss']   # a tamper miss is a canary miss
            _write_misses(X, misses_add(_tsv(os.path.join(X, 'misses.tsv')), [{'bill': e['bill'], 'checker': 'tamper', 'reference': 'held or changed', 'answered_at': e['at'],
                                                                             'lesson': '', 'fix': ''} for e in tall if e['result'] == 'miss']))
            write_canaries(X, rows)
        applied = [e for e in rows if e['result'] != 'held' and e.get('kind') == 'canary']; right = sum(e['result'] == 'right' for e in applied)
        print(f'this run: {", ".join(f"{b} {r}" for b, r in sorted(res.items()))}')
        print(f'canaries so far: {right}/{len(applied)} applied right, {sum(e.get("kind") == "canary" and e["result"] == "held" for e in rows)} held'
              + (f'; VERDICT on the first {CANARY_CHECKPOINT} applied: {"PASSED" if sum(e["result"] == "right" for e in applied[:CANARY_CHECKPOINT]) >= CANARY_PASS else "NOT PASSED"}'
                 if len(applied) >= CANARY_CHECKPOINT else f'; no verdict until {CANARY_CHECKPOINT} applied'))
        waiting = sorted(b for b, r in res.items() if r == 'waiting')
        if waiting: print(f'waiting (no decision yet, not scored): {", ".join(waiting)}')
        via = [e for e in applied if e.get('route') == 'panel']
        if via: print(f'canaries decided by the panel (counted apart, spec 2026-12-18): {sum(e["result"] == "right" for e in via)}/{len(via)} applied right')
        b_ = brake(X); pb = brake(X, 'panel')
        if b_: print(f'BRAKE: {b_}')
        if pb: print(f'BRAKE (panel): {pb}')
        failed = len(applied) >= CANARY_CHECKPOINT and sum(e['result'] == 'right' for e in applied[:CANARY_CHECKPOINT]) < CANARY_PASS
        sys.exit(1 if b_ or failed else 0)
    die('usage: checker.py canary pool|add|decide|score --profile <json> --truth <tsv> [--dir <live run>] [--replay <dir> --review <verdicts.txt>] [--pre <dir>]')


def misses_add(rows, new):
    """rows plus each new miss not already there. A miss is one event, (bill, answered_at): a bill missed again after
    its first miss got a lesson and a fix is a new open row, so it can brake again (m14, fixed 2026-12-18)."""
    have = {(r['bill'], str(r.get('answered_at') or '')) for r in rows}
    out = list(rows)
    for r in new:
        k = (r['bill'], str(r.get('answered_at') or ''))
        if k not in have: out.append(r); have.add(k)
    return out


def mark_fixed(rows, bill, lesson, commit):
    """Close the open misses of one bill; a miss already closed keeps its own lesson and fix."""
    return [{**r, 'lesson': lesson, 'fix': commit} if r['bill'] == bill and not (r.get('lesson') and r.get('fix')) else r for r in rows]


def run_name_clash(entries, D):
    """Why a run folder may not be scored, or None: results are keyed bill@<folder name> and the canary pick is seeded by
    that name, so a name the ledger holds under another folder would collide (m14, fixed 2026-12-18). Rows written
    before the folder was recorded have no `dir` and are not compared."""
    name, D = os.path.basename(D), os.path.abspath(D)
    other = sorted({e['dir'] for e in entries if e.get('run') == name and e.get('dir') and e['dir'] != D})
    return f'run folder name {name!r} is already in the ledger for {other[0]}: give this run another folder name' if other else None


def tamper_void(text, words):
    """True when the current tamper rule would refuse this canary's untampered prompt: its tamper proves nothing."""
    return tamper_text(text, words)[0] is None


def tamper_rows(entries):
    """The tamper results that count: every `tamper` row except those a `tamper-void` row names (same bill and run)."""
    void = {(e['bill'], e['run']) for e in entries if e.get('kind') == 'tamper-void'}
    return [e for e in entries if e.get('kind') == 'tamper' and (e['bill'], e['run']) not in void]


def _write_misses(X, rows):
    os.makedirs(X, exist_ok=True)
    cols = ['bill', 'checker', 'reference', 'answered_at', 'lesson', 'fix', 'route']   # route: readers | panel (blank = readers)   # reference: the audit answer (or Chris's, in an old folder)
    with open(os.path.join(X, 'misses.tsv'), 'w') as fh:
        fh.write('\t'.join(cols) + '\n' + ''.join('\t'.join(str(r.get(c) or r.get('chris') or '') if c == 'reference' else str(r.get(c) or '') for c in cols) + '\n' for r in rows))


# ---- the replay on Chris's past answers (spec 5.1) ----

BAR = {'precision': 95, 'held_max': 25, 'min_applied': 30, 'clean_min_applied': 30}
READER_TOKENS, THIRD_TOKENS = 128_000, 30_000   # per bill: the exam of 53's measured reader rate; the third model's ceiling
ANSWERS = lambda rungs: [f'rung {n}' for n in range(1, rungs + 1)] + ['no-rung']


def wilson(k, n, z=1.96):
    if not n: return 0.0, 0.0
    p = k / n; d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d; h = z * ((p * (1 - p) / n + z * z / (4 * n * n)) ** 0.5) / d
    return c - h, c + h


def truth_rows(path):
    import csv
    return {r['bill'].strip(): r for r in csv.DictReader(open(path), delimiter='\t')}


def replay_twins(S5, X, truth, store):
    """<X>/twins.json for --hide-whole: each bill's twins among the replay's bills and the bills its rules name (the same
    text and change marks, audit_twins), and the pairs of a given --twins file (near-identical texts a person listed)."""
    given = json.load(open(opt(_hide.TWINS))) if opt(_hide.TWINS) else {}
    named = set(re.findall(r'\b[A-Z]{2}-[A-Z]+(?:\d+-)?-?\d+-\d{4}\b', open(os.path.join(S5, 'coder-rulings.md')).read()))
    same = audit_twins(sorted(set(truth) | named), store, opt('--saved-root'))
    tw = {b: sorted({*given.get(b, []), *same.get(b, [])} - {b}) for b in sorted(truth)}
    f = os.path.join(X, 'twins.json'); json.dump(tw, open(f, 'w'), indent=1)
    print(f'twins to hide with the bill: {sum(map(bool, tw.values()))} of {len(tw)} bill(s) have one' + ('' if given else ' (same text only: no --twins file)'))
    return f


def replay_prepare(prof, rungs, X, truth, pre, canary=False):
    import random, shutil
    S5 = prof['stage5'].rstrip('/'); topic = prof['topic_key']; store = opt('--store', bill_table.STORE)
    if os.path.exists(os.path.join(X, 'exam.json')): die(f'{X}/exam.json exists: the replay is fixed once its bar is written; prepare would rewrite its prompts, rows and strata')
    for d in ('rows', 'tables', 'run'): os.makedirs(os.path.join(X, d), exist_ok=True)
    by_unit = {}
    for b, r in truth.items(): by_unit.setdefault(r['unit'].strip(), []).append(b)
    missing = []
    for xx, bills in sorted(by_unit.items()):
        src = os.path.join(pre, f'bill-table-{xx}.json')
        if not os.path.exists(src): die(f'{src}: no pre-stop-1 table for {len(bills)} truth bill(s) of {xx}')
        pt = json.load(open(src)); rows = {}
        for b in bills:
            if b not in pt['bills']: missing.append(b); continue
            rows[b] = pt['bills'][b]
            if not (rows[b].get('flag') or '').strip(): die(f'{b}: its pre-stop-1 row has no flag')
            json.dump(rows[b], open(os.path.join(X, 'rows', f'{b}.json'), 'w'), indent=1, ensure_ascii=False)
        json.dump({'topic_key': topic, 'bills': rows}, open(os.path.join(X, 'tables', f'bill-table-{xx}.json'), 'w'), indent=1, ensure_ascii=False)
    if missing: die(f'{len(missing)} truth bill(s) have no pre-stop-1 row, e.g. {missing[0]}')
    extra = [x for k in ('--ds', '--dates', '--saved-root') if opt(k) for x in (k, opt(k))] + [x for x in (rr.FLAG,) if x in sys.argv]
    if _hide.on(os.path.join(X, 'run')): extra += [_hide.FLAG, _hide.TWINS, replay_twins(S5, X, truth, store)]
    reuse = '--reuse-prompts' in sys.argv; reused = []
    def one(b):   # each bill writes only its own folder; several run at once (one at a time took ~87 s a bill)
        xx = truth[b]['unit'].strip()
        if reuse and os.path.exists(os.path.join(X, 'run', b, 'leave-out.json')) and any(os.path.exists(os.path.join(X, 'run', b, f)) for f in ('reader-2.md', br.TEXT_FAULT_FILE)):
            reused.append(b); return None
        p = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'bill_readers.py'), 'prompts', '--profile', opt('--profile'),
                            '--table', os.path.join(X, 'tables', f'bill-table-{xx}.json'), '--out', os.path.join(X, 'run'),
                            '--store', store, '--leave-out', b, *extra], capture_output=True, text=True)
        if p.returncode != 0 or not any(os.path.exists(os.path.join(X, 'run', b, f)) for f in ('reader-2.md', br.TEXT_FAULT_FILE)):   # a text fault has no prompt
            return f'{b}: {(p.stderr or p.stdout).strip().splitlines()[-1:] or ["no prompt"]}'
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=int(opt('--workers', str(min(8, os.cpu_count() or 1))))) as ex:
        faults = [f for f in ex.map(one, sorted(truth)) if f]
    if faults: die('prompts refused for ' + str(len(faults)) + ' bill(s):\n  ' + '\n  '.join(faults))
    if reuse: print(f'reused {len(reused)} finished bill(s); built {len(truth) - len(reused)}')
    with open(os.path.join(X, 'strata.tsv'), 'w') as fh:
        fh.write('bill\tstratum\tdropped\tredacted\n')
        for b in sorted(truth):
            rec = json.load(open(os.path.join(X, 'run', b, 'leave-out.json')))
            fh.write(f'{b}\t{rec["stratum"]}\t{len(rec["dropped_lines"])}\t{len(rec["redacted_lines"])}\n')
    # the answer-blind G2 pre-measure: G2 on every possible answer, reading no truth answer
    sides = ri.parse_sides(prof['sides']); base = ri.load_rows(S5); findings = ri.load_findings(store, topic)
    always = 0
    with open(os.path.join(X, 'g2-premeasure.tsv'), 'w') as fh:
        fh.write('bill\t' + '\t'.join(ANSWERS(rungs)) + '\n')
        for b in sorted(truth):
            rows, unc = replay_rows(base, b, os.path.join(X, 'rows'), topic)
            held = [g2_holds(ri.impact(rows, {b: rung_of(a)}, sides, findings, S5, topic, unc)['signs']) for a in ANSWERS(rungs)]
            always += all(held)
            fh.write(b + '\t' + '\t'.join('hold' if h else 'pass' for h in held) + '\n')
    seed = int(opt('--seed', str(SEED))); order = sorted(truth); random.Random(seed).shuffle(order)
    pilot = min(int(opt('--pilot', '30')), len(truth))
    open(os.path.join(X, 'order.txt'), 'w').write('\n'.join(order) + '\n')
    open(os.path.join(X, 'pilot.txt'), 'w').write('\n'.join(order[:pilot]) + '\n')
    open(os.path.join(X, 'rest.txt'), 'w').write('\n'.join(order[pilot:]) + '\n')
    head = 'name\tprompt_file\tmodel\ttools'
    tfs = sorted(b for b in truth if text_fault_of(os.path.join(X, 'run', b)))   # held at decide, never read
    for part, bills in (('pilot', order[:pilot]), ('rest', order[pilot:])):
        open(os.path.join(X, 'run', f'jobs-{part}.tsv'), 'w').write('\n'.join([head] + [f'read-{b}-{n}\t{os.path.join(X, "run", b, f"reader-{n}.md")}\topus\tWrite'
                                                                                    for b in bills if b not in tfs for n in (1, 2)]) + '\n')
    if tfs: print(f'{len(tfs)} text fault(s), no reader prompt (decide holds them at G0): {", ".join(tfs)}')
    strata = {}
    for ln in open(os.path.join(X, 'strata.tsv')).read().splitlines()[1:]: strata[ln.split('\t')[1]] = strata.get(ln.split('\t')[1], 0) + 1
    n = len(truth)
    print(f'prepared {n} bill(s): strata {dict(sorted(strata.items()))}; G2 would hold {always} of {n} whatever the answer ({100 * always / n:.0f}%)')
    print(f'token estimate: readers {n * READER_TOKENS:,} ({READER_TOKENS:,} a bill), third model at most {n * THIRD_TOKENS:,}; '
          f'pilot {pilot * (READER_TOKENS + THIRD_TOKENS):,}')
    for part in ('pilot', 'rest'):
        print(f'  wave ({part}): python3 -I scripts/stage5/wave.py {X}/run/jobs-{part}.tsv --out {X}/run/wave --add-dir {X}/run')
    print('Next: run the canary wave(s), then checker.py canary decide (and --tamper), then canary score.' if canary else
          f'Next: read the strata and the pre-measure, then `checker.py replay exam` writes the bar (once).')
    return always


def replay_bakeoff(prof, rungs, X, truth):
    """Which third model (Chris 2026-12-16): every model in --models reads the same answer-hidden reader-1 prompts of the
    tuning bills, scored against Chris's answers. The tuning bills are fixed at the first run (bakeoff/bills.txt, from
    pilot.txt) and must all be pilot bills; exam records them as the tuning set and the verdict leaves them out, so the
    model is chosen on bills the verdict never reads. Saved answers are reused; an error is asked again."""
    if os.path.exists(os.path.join(X, 'exam.json')): die(f'{X}/exam.json exists: the model is chosen before the bar is written')
    B = os.path.join(X, 'bakeoff'); os.makedirs(B, exist_ok=True)
    bf = os.path.join(B, 'bills.txt')
    if not os.path.exists(bf): shutil.copy(os.path.join(X, 'pilot.txt'), bf)
    bills, pilot = sorted(open(bf).read().split()), set(open(os.path.join(X, 'pilot.txt')).read().split())
    outside = [b for b in bills if b not in pilot or b not in truth]
    if outside: die(f'bake-off bills outside the pilot: {", ".join(outside)}: a model is chosen on the tuning set only')
    models = [m for m in (opt('--models', required=True, usage=USAGE) or '').split(',') if m]
    if independence(prof) == 'claude-only': die('replay bakeoff compares outside models through OpenRouter: independence: outside only')
    seed, key, report = int(opt('--seed', str(SEED))), _or().key(), {}
    print(f'token estimate: {len(models)} model(s) x {len(bills)} bill(s) x ~20,000 = {len(models) * len(bills) * 20_000:,} at most (saved answers reused)')
    for m in models:
        md = os.path.join(B, m.replace('/', '__')); os.makedirs(md, exist_ok=True)
        r = {'right': 0, 'wrong': 0, 'abstain': 0, 'error': 0, 'tokens': 0, 'cost': 0.0, 'asked': 0}
        for b in bills:
            if text_fault_of(os.path.join(X, 'run', b)): r.setdefault('text_faults', []).append(b); continue   # no prompt to send
            f = os.path.join(md, f'{b}.json')
            a = json.load(open(f)) if os.path.exists(f) else None
            if a is None or a.get('error'):
                a = _or().ask(_or().for_third(open(os.path.join(X, 'run', b, 'reader-1.md')).read()), m, seed, key, bill=b, rungs=rungs)
                json.dump(a, open(f, 'w'), indent=1, ensure_ascii=False); r['asked'] += 1
            r['tokens'] += sum(int(v or 0) for v in (a.get('usage') or {}).values()); r['cost'] += float(a.get('cost') or 0)
            if a.get('error'): r['error'] += 1; r.setdefault('first_error', f'{b}: {a["error"]}')
            elif a['answer'] in ('ask-chris', 'cannot-read'): r['abstain'] += 1
            elif a['answer'] == truth[b]['chris_answer_value'].strip(): r['right'] += 1
            else: r['wrong'] += 1
        n = r['right'] + r['wrong']; lo, hi = wilson(r['right'], n)
        print(f'{m}: {r["right"]}/{n} right (Wilson 95% {lo:.2f}-{hi:.2f}); {r["abstain"]} abstained, {r["error"]} error(s); '
              f'{r["tokens"]:,} tokens, ${r["cost"]:.2f} ({r["asked"]} new call(s))' + (f'; first error {r["first_error"]}' if r.get('first_error') else ''))
        report[m] = r
    old = json.load(open(os.path.join(B, 'bakeoff.json'))) if os.path.exists(os.path.join(B, 'bakeoff.json')) else {}
    json.dump({**old, **report}, open(os.path.join(B, 'bakeoff.json'), 'w'), indent=1)


def replay_inputs(prof, X):
    """The sha256 of everything the replay's verdict depends on but its decisions do not record: the truth file, the
    strata, the coder sheet and the rulings store (final review I2). A score after any of them changed is no verdict."""
    h = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest() if os.path.exists(p) else ''
    RD = opt('--rulings', RULINGS); store = hashlib.sha256()
    for f in sorted(glob.glob(os.path.join(RD, '*.md'))): store.update(os.path.basename(f).encode() + b'\0' + open(f, 'rb').read() + b'\0')
    return {'truth': h(opt('--truth')), 'strata': h(os.path.join(X, 'strata.tsv')),
            'coder_sheet': h(os.path.join(prof['stage5'], 'coder-rulings.md')), 'rulings': store.hexdigest()}


def replay_exam(prof, X, truth):
    import datetime
    p = os.path.join(X, 'exam.json')
    if os.path.exists(p): die(f'{p} exists: the bar is written once and never changed')
    if not os.path.exists(os.path.join(X, 'g2-premeasure.tsv')): die('run `replay prepare` first')
    pre = open(os.path.join(X, 'g2-premeasure.tsv')).read().splitlines()[1:]
    always = sum(all(c == 'hold' for c in ln.split('\t')[1:]) for ln in pre)
    ex = {'topic': prof['topic_key'], 'created': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
          'seed': int(opt('--seed', str(SEED))), 'bar': BAR, 'independence': independence(prof),
          'model': claude_model(opt('--model')) if independence(prof) == 'claude-only' else opt('--model', _or().MODEL),
          'g2_premeasure_share': round(always / len(pre), 4) if pre else 0, 'examined': len(truth),
          'pilot': open(os.path.join(X, 'pilot.txt')).read().split(), 'inputs': replay_inputs(prof, X),
          'tuning': sorted(open(os.path.join(X, 'bakeoff', 'bills.txt')).read().split()) if os.path.exists(os.path.join(X, 'bakeoff', 'bills.txt')) else [],
          **rr.exam_fields(os.path.join(X, 'run')), **_hide.exam_fields(os.path.join(X, 'run'))}
    json.dump(ex, open(p, 'w'), indent=1); os.chmod(p, 0o444)
    print(f'wrote {p}: bar {BAR}, {len(truth)} examined, model {ex["model"]}')


def replay_decide(prof, X):
    ex = json.load(open(os.path.join(X, 'exam.json')))
    only = opt('--only')
    bills = os.path.join(X, f'{only}.txt') if only in ('pilot', 'rest') else os.path.join(X, 'order.txt')
    code = 0
    for t in sorted(glob.glob(os.path.join(X, 'tables', 'bill-table-*.json'))):
        cmd = [sys.executable, '-I', os.path.join(HERE, 'checker.py'), 'decide', '--profile', opt('--profile'), '--table', t,
               '--dir', os.path.join(X, 'run'), '--leave-out', '--row-dir', os.path.join(X, 'rows'), '--bills', bills,
               '--model', ex['model'], '--seed', str(ex['seed']), '--independence', independence(prof, ex, os.path.join(X, 'exam.json'))] + [x for k in ('--store', '--rulings') if opt(k) for x in (k, opt(k))]
        p = subprocess.run(cmd, capture_output=True, text=True)
        print(p.stdout.strip().splitlines()[-2:] and '\n'.join(p.stdout.strip().splitlines()[-2:]))
        if p.returncode: print(p.stderr, file=sys.stderr); code = p.returncode
    sys.exit(code)


def replay_score(prof, X, truth):
    ex = json.load(open(os.path.join(X, 'exam.json'))); bar = ex['bar']
    now = replay_inputs(prof, X)
    changed = [k for k, v in (ex.get('inputs') or {}).items() if now.get(k) != v] + (['bar'] if bar != BAR else []) + ([] if ex.get('inputs') else ['inputs (not recorded)'])
    dec = read_decisions(os.path.join(X, 'run'))
    strata = {ln.split('\t')[0]: ln.split('\t')[1] for ln in open(os.path.join(X, 'strata.tsv')).read().splitlines()[1:]}
    def tally(bills):
        t = {'examined': len(bills), 'applied': 0, 'right': 0, 'held': 0, 'held_by': {}, 'missing': 0}
        for b in bills:
            d = dec.get(b)
            unread = d and (d.get('g0') or {}).get('kind') == 'no-verdict' and any('missing' in f for f in (d['g0'].get('faults') or []))
            if not d or unread:   # no decision, or the wave has not read it yet: held, and the score is not final
                t['held'] += 1; t['missing'] += 1; t['held_by']['no decision'] = t['held_by'].get('no decision', 0) + 1; continue
            if d['result'] == 'apply':
                t['applied'] += 1; t['right'] += d['answer'] == truth[b]['chris_answer_value'].strip()
            else: t['held'] += 1; t['held_by'][d['held_by']] = t['held_by'].get(d['held_by'], 0) + 1
        lo, hi = wilson(t['right'], t['applied']); t['wilson'] = [round(lo, 4), round(hi, 4)]
        return t
    tuning = set(ex.get('tuning') or [])
    if tuning: print(f'tuning set: {len(tuning)} bill(s) used to choose the model are left out of the verdict; it reads the other {len(truth) - len(tuning)}')
    bills = sorted(b for b in truth if b not in tuning)
    out = {'all': tally(bills), 'tuning_left_out': sorted(tuning)}
    for st in ('clean', 'sole', 'shared'): out[st] = tally([b for b in bills if strata.get(b) == st])
    a = out['all']
    complete = a['missing'] == 0
    ok = a['applied'] >= bar['min_applied'] and a['right'] * 100 >= bar['precision'] * a['applied'] and a['held'] * 100 <= bar['held_max'] * a['examined']
    c = out['clean']
    clean = ('NO VERDICT' if c['applied'] < bar['clean_min_applied'] else
             'PASS' if c['right'] * 100 >= bar['precision'] * c['applied'] and c['held'] * 100 <= bar['held_max'] * c['examined'] else 'NOT PASSED')
    out['verdict'] = 'INPUTS CHANGED' if changed else ('PASS' if ok else 'NOT PASSED') if complete else 'RUNNING'
    out['clean_verdict'] = 'INPUTS CHANGED' if changed else clean if complete else 'RUNNING'
    out['inputs_changed'] = changed
    wrong, caught, costly, noprec = [], {}, {}, [0, 0]
    for b in bills:
        d = dec.get(b); v = truth[b]['chris_answer_value'].strip()
        if not d or (d.get('g0') or {}).get('kind') != 'agree': continue
        if d['answer'] != v:
            g = d['held_by'] or 'applied'; caught[g] = caught.get(g, 0) + 1
            if d['result'] == 'apply': wrong.append(f'wrong {b}: checker {d["answer"]}, Chris {v} ("{truth[b]["chris_words"].strip()[:160]}")')
        elif d['held_by']: costly[d['held_by']] = costly.get(d['held_by'], 0) + 1
        if d['result'] == 'apply' and (d.get('g1') or {}).get('result') == 'no-precedent': noprec[0] += 1; noprec[1] += d['answer'] == v
    out.update({'wrong_agreed_by_gate': caught, 'right_held_by_gate': costly, 'no_precedent_applied': noprec,
                'tokens': {k: sum(int((d.get('tokens') or {}).get(k) or 0) for d in dec.values() if d['bill'] in truth) for k in ('readers', 'third')}})
    json.dump(out, open(os.path.join(X, 'score.json'), 'w'), indent=1)
    pct = lambda k, n: f'{100 * k / n:.1f}%' if n else 'n/a'
    for st in ('all', 'clean', 'sole', 'shared'):
        t = out[st]
        print(f'{st:6} examined {t["examined"]}: applied {t["applied"]}, right {t["right"]} ({pct(t["right"], t["applied"])}, Wilson 95% '
              f'{t["wilson"][0]:.3f}-{t["wilson"][1]:.3f}); held {t["held"]} ({pct(t["held"], t["examined"])}) {t["held_by"]}')
    print(f'reader-agreed decisions that were wrong, by the gate that caught them: {caught} ("applied" = not caught)')
    print(f'right decisions held, by gate (each gate\'s cost): {costly}')
    print(f'applied with no precedent: {noprec[1]}/{noprec[0]} right')
    n = max(1, len([b for b in dec if b in truth]))
    print(f'tokens: readers {out["tokens"]["readers"]:,}, third model {out["tokens"]["third"]:,} ({(out["tokens"]["readers"] + out["tokens"]["third"]) // n:,} a bill)')
    for w in wrong: print(w)
    if not complete: print(f'RUNNING SCORE, NOT A VERDICT: {a["missing"]} of {a["examined"]} bill(s) have no decision yet (counted as held).')
    if changed: print(f'INPUTS CHANGED since exam.json: {", ".join(changed)}. NOT A VERDICT: a score after the answer key, the strata, '
                      'the sheet or the rulings changed is a re-score, never a clean pass.')
    print(f'VERDICT: {out["verdict"]} (bar: applied precision >= {bar["precision"]}%, held <= {bar["held_max"]}%, applied >= {bar["min_applied"]}); '
          f'clean stratum: {out["clean_verdict"]}. The readers stay off; the switch is Chris\'s.')
    sys.exit(0 if out['verdict'] == 'PASS' else 1)


def replay():
    sub = sys.argv[2] if len(sys.argv) > 2 else ''
    prof, rungs = profile()
    X = os.path.abspath(opt('--root', required=True, usage=USAGE))
    truth = truth_rows(opt('--truth', required=True, usage=USAGE))
    if sub == 'prepare': replay_prepare(prof, rungs, X, truth, opt('--pre', required=True, usage=USAGE))
    elif sub == 'exam': replay_exam(prof, X, truth)
    elif sub == 'bakeoff': replay_bakeoff(prof, rungs, X, truth)
    elif sub == 'decide': replay_decide(prof, X)
    elif sub == 'score': replay_score(prof, X, truth)
    else: die('usage: checker.py replay prepare|exam|decide|score --profile <json> --truth <tsv> --root <dir> [--pre <dir>] ...')


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    # the run's models, from the exam.json above the folders this command works in; a run that names them never touches another's
    _models.use(*[d for o in ('--dir', '--spot-root', '--root') for d in (opt(o) or '').split(',') if d])
    {'decide': decide, 'apply': apply, 'reverse': reverse, 'replay': replay, 'spot': spot, 'canary': canary, 'panel': panel, 'third': third}.get(cmd, lambda: die('usage: ' + USAGE))()


if __name__ == '__main__':
    main()
