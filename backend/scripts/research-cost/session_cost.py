#!/usr/bin/env python3
"""Measure token cost of Claude Code sessions from their JSONL logs.

Per assistant turn (deduplicated by message id), "context" = input_tokens +
cache_read_input_tokens + cache_creation_input_tokens. A session's read cost is
the sum of context over its turns. Reads only local log files; no network, no DB.
"Weighted units" follow stage5_usage.py: one new Opus input token = 1, a cache read 0.1, a cache write 1.25,
an output token 5; Sonnet counts half and Haiku 0.2.
Turns are counted once per message id: the log writes one line per content block, so counting lines roughly
doubles both the turn count and the tokens (measured 2026-12-03: 810 lines, 364 turns; 360M vs 162M).

usage: session_cost.py [--match REGEX] [--since YYYY-MM-DD] [--json OUT] [--top N] PATH...
  PATH may be a .jsonl file or a directory (searched recursively; subagent logs
  under */subagents/ are counted separately and attributed to their parent).
"""
import argparse, json, os, re, statistics, sys
from collections import Counter, defaultdict

def iter_files(paths):
    for p in paths:
        if os.path.isfile(p):
            yield p
        else:
            for root, _, files in os.walk(p):
                for f in files:
                    if f.endswith(".jsonl"):
                        yield os.path.join(root, f)

def text_of(content):
    if isinstance(content, str):
        return content
    out = []
    for c in content or []:
        if isinstance(c, dict) and c.get("type") == "text":
            out.append(c.get("text", ""))
    return "\n".join(out)

def tool_result_len(content):
    n = 0
    if isinstance(content, list):
        for c in content:
            if isinstance(c, dict) and c.get("type") == "tool_result":
                cc = c.get("content")
                n += len(cc) if isinstance(cc, str) else len(json.dumps(cc))
    return n

def bash_sig(cmd):
    """Short signature of a Bash command: the script/tool it runs, flags kept."""
    cmd = re.sub(r"^\s*cd [^&;]+(&&|;)\s*", "", cmd.strip())
    cmd = re.sub(r"^(set -a.*?set \+a\s*(&&|;)\s*)", "", cmd)
    m = re.search(r"([\w./-]+\.(?:py|ts|mjs|js|sh))((?:\s+--?[\w-]+)*)", cmd)
    if m:
        script = os.path.basename(m.group(1))
        sub = re.findall(r"--[\w-]+", cmd)[:3]
        return script + (" " + " ".join(sub) if sub else "")
    return cmd.split()[0] if cmd.split() else ""

def measure(path):
    turns = {}          # msg id -> (ctx, out, model, ts)
    order = []
    first_user = None
    user_text = []
    tools = Counter()
    bash = []
    tool_out = 0
    for line in open(path, errors="replace"):
        try:
            e = json.loads(line)
        except Exception:
            continue
        t = e.get("type")
        msg = e.get("message") or {}
        if t == "user":
            c = msg.get("content")
            tool_out += tool_result_len(c)
            tx = text_of(c)
            if tx and not e.get("isMeta"):
                if first_user is None and not tx.startswith("<"):
                    first_user = tx[:300]
                user_text.append(tx[:4000])
        elif t == "assistant":
            u = msg.get("usage") or {}
            mid = msg.get("id") or e.get("uuid")
            ctx = (u.get("input_tokens") or 0) + (u.get("cache_read_input_tokens") or 0) + (u.get("cache_creation_input_tokens") or 0)
            if mid not in turns:
                order.append(mid)
            m = (msg.get("model") or "").lower()
            f = 0.5 if "sonnet" in m else 0.2 if "haiku" in m else 1.0
            w = f * ((u.get("input_tokens") or 0) + 0.1 * (u.get("cache_read_input_tokens") or 0)
                     + 1.25 * (u.get("cache_creation_input_tokens") or 0) + 5 * (u.get("output_tokens") or 0))
            turns[mid] = (ctx, u.get("output_tokens") or 0, msg.get("model"), e.get("timestamp"), w)
            for c in msg.get("content") or []:
                if isinstance(c, dict) and c.get("type") == "tool_use":
                    tools[c.get("name")] += 1
                    if c.get("name") == "Bash":
                        bash.append(bash_sig((c.get("input") or {}).get("command", "")))
    ctxs = [turns[m][0] for m in order if turns[m][0] > 0]
    if not ctxs:
        return None
    models = Counter(turns[m][2] for m in order)
    return {
        "file": path,
        "subagent": "/subagents/" in path,
        "start": turns[order[0]][3],
        "model": models.most_common(1)[0][0],
        "turns": len(ctxs),
        "first_ctx": ctxs[0],
        "median_ctx": int(statistics.median(ctxs)),
        "max_ctx": max(ctxs),
        "read_total": sum(ctxs),
        "output_total": sum(turns[m][1] for m in order),
        "weighted_units": round(sum(turns[m][4] for m in order)),
        "tool_output_chars": tool_out,
        "tools": dict(tools),
        "bash_sigs": bash,
        "first_user": first_user,
        "_text": "\n".join(user_text),
    }

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("paths", nargs="+")
    ap.add_argument("--match", help="regex on the session's user text (case-insensitive)")
    ap.add_argument("--since")
    ap.add_argument("--json")
    ap.add_argument("--top", type=int, default=30)
    a = ap.parse_args()
    rows = []
    for f in iter_files(a.paths):
        r = measure(f)
        if not r:
            continue
        if a.since and (r["start"] or "") < a.since:
            continue
        rows.append(r)
    parents = {os.path.splitext(os.path.basename(r["file"]))[0]: r for r in rows if not r["subagent"]}
    sub_by_parent = defaultdict(list)
    for r in rows:
        if r["subagent"]:
            pid = os.path.basename(os.path.dirname(os.path.dirname(r["file"])))
            sub_by_parent[pid].append(r)
    sel = []
    rx = re.compile(a.match, re.I) if a.match else None
    for sid, r in parents.items():
        if rx and not rx.search(r["_text"]):
            continue
        subs = sub_by_parent.get(sid, [])
        r["sub_read_total"] = sum(s["read_total"] for s in subs)
        r["sub_models"] = dict(Counter(s["model"] for s in subs))
        sel.append(r)
    sel.sort(key=lambda r: r["start"] or "", reverse=True)
    print(f"{'start':16} {'model':16} {'turns':>5} {'first':>7} {'median':>7} {'max':>7} {'readM':>7} {'wU_M':>6} {'outM':>5} {'subM':>6}  first user line")
    for r in sel[: a.top]:
        print(f"{(r['start'] or '')[:16]:16} {str(r['model'])[:16]:16} {r['turns']:5} {r['first_ctx']//1000:6}k {r['median_ctx']//1000:6}k {r['max_ctx']//1000:6}k {r['read_total']/1e6:7.1f} {r['weighted_units']/1e6:6.2f} {r['output_total']/1e6:5.2f} {r['sub_read_total']/1e6:6.1f}  {(r['first_user'] or '').replace(chr(10),' ')[:70]}")
    if a.json:
        for r in sel:
            r.pop("_text", None)
        json.dump(sel, open(a.json, "w"), indent=1)

if __name__ == "__main__":
    main()
