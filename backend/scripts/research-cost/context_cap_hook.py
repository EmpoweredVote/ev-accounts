#!/usr/bin/env python3
"""PostToolUse hook: warn, then stop, when the conversation passes a size limit.

Reads the hook's JSON on stdin, finds the last assistant turn's context size in the transcript
(input + cache read + cache write tokens), and:
  - below WARN: prints nothing (the hook adds nothing to the conversation);
  - WARN..STOP: adds one line telling the session to write its hand-off file now;
  - at or past STOP: ends the run ({"continue": false}) with the hand-off reminder as the reason.
Limits come from env RESEARCH_CTX_WARN / RESEARCH_CTX_STOP (tokens; defaults 150000 / 200000).
The warning is sent once per 25,000 tokens of growth, not on every tool call (state in a temp file per session).
Never fails the tool call: any error exits 0 silently.
"""
import json, os, sys, tempfile

def last_ctx(path):
    size = 0
    with open(path, 'rb') as f:
        f.seek(0, 2); n = f.tell(); f.seek(max(0, n - 400_000))
        for line in f.read().decode('utf-8', 'replace').splitlines():
            if '"usage"' not in line: continue
            try: e = json.loads(line)
            except ValueError: continue
            if e.get('type') != 'assistant' or e.get('isSidechain'): continue
            u = (e.get('message') or {}).get('usage') or {}
            s = (u.get('input_tokens') or 0) + (u.get('cache_read_input_tokens') or 0) + (u.get('cache_creation_input_tokens') or 0)
            if s: size = s
    return size

def main():
    try:
        h = json.load(sys.stdin)
        warn = int(os.environ.get('RESEARCH_CTX_WARN', 150000)); stop = int(os.environ.get('RESEARCH_CTX_STOP', 200000))
        size = last_ctx(h['transcript_path'])
        handoff = os.environ.get('RESEARCH_HANDOFF_FILE', 'the hand-off file your card names')
        if size >= stop:
            print(json.dumps({'continue': False, 'stopReason': f'context {size:,} tokens >= {stop:,}: hand over ({handoff}) and start a fresh session'}))
            return
        if size >= warn:
            mark = os.path.join(tempfile.gettempdir(), f"ctxcap-{h.get('session_id','x')}")
            last = int(open(mark).read()) if os.path.exists(mark) else 0
            if size - last >= 25000:
                open(mark, 'w').write(str(size))
                print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PostToolUse', 'additionalContext':
                    f'Context is {size:,} tokens (stop at {stop:,}). Finish the current person, write {handoff}, then end.'}}))
    except Exception:
        pass

if __name__ == '__main__':
    main()
