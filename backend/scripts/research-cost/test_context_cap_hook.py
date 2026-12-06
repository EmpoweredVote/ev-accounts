"""Checks for context_cap_hook.py. Run: python3 -I test_context_cap_hook.py (no network, no database)."""
import json, os, subprocess, sys, tempfile, unittest

HOOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'context_cap_hook.py')


def transcript(sizes, sidechain_last=None):
    """A fake transcript with one assistant turn per size; optional trailing sidechain turn."""
    f = tempfile.NamedTemporaryFile('w', suffix='.jsonl', delete=False)
    for i, s in enumerate(sizes):
        f.write(json.dumps({'type': 'assistant', 'message': {'id': f'm{i}', 'usage': {
            'input_tokens': 10, 'cache_read_input_tokens': s - 10, 'cache_creation_input_tokens': 0}}}) + '\n')
        f.write(json.dumps({'type': 'user', 'message': {'content': 'x'}}) + '\n')
    if sidechain_last:
        f.write(json.dumps({'type': 'assistant', 'isSidechain': True, 'message': {'id': 'side', 'usage': {
            'input_tokens': sidechain_last}}}) + '\n')
    f.close()
    return f.name


def run(path, warn=150000, stop=200000, sid=None):
    env = dict(os.environ, RESEARCH_CTX_WARN=str(warn), RESEARCH_CTX_STOP=str(stop))
    sid = sid or os.path.basename(path)
    p = subprocess.run([sys.executable, '-I', HOOK], input=json.dumps({'transcript_path': path, 'session_id': sid}),
                       capture_output=True, text=True, env=env)
    assert p.returncode == 0, p.stderr
    return json.loads(p.stdout) if p.stdout.strip() else None


class Hook(unittest.TestCase):
    def test_below_warn_is_silent(self):
        self.assertIsNone(run(transcript([20000, 90000])))

    def test_warn_adds_one_line(self):
        out = run(transcript([20000, 160000]))
        self.assertIn('160,000', out['hookSpecificOutput']['additionalContext'])
        self.assertNotIn('continue', out)

    def test_warn_not_repeated_until_25k_growth(self):
        sid = 'repeat-check'
        mark = os.path.join(tempfile.gettempdir(), f'ctxcap-{sid}')
        if os.path.exists(mark): os.remove(mark)
        self.assertIsNotNone(run(transcript([160000]), sid=sid))
        self.assertIsNone(run(transcript([170000]), sid=sid))
        self.assertIsNotNone(run(transcript([190000]), sid=sid))

    def test_stop_ends_run(self):
        out = run(transcript([150000, 210000]))
        self.assertIs(out['continue'], False)
        self.assertIn('210,000', out['stopReason'])

    def test_uses_last_turn_not_largest(self):
        # a compacted session shrinks: the hook must read the latest size
        self.assertIsNone(run(transcript([250000, 40000])))

    def test_sidechain_turn_ignored(self):
        self.assertIsNone(run(transcript([40000], sidechain_last=900000)))

    def test_bad_input_never_fails_the_tool(self):
        p = subprocess.run([sys.executable, '-I', HOOK], input='not json', capture_output=True, text=True)
        self.assertEqual((p.returncode, p.stdout), (0, ''))


if __name__ == '__main__':
    unittest.main()
