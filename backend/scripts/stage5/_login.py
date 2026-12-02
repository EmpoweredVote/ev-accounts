"""Which Claude login a headless `claude -p` agent uses.

On a machine with a `~/.claude-ev` config folder (Chris Andrews' Mac: the Empowered Vote account, the `claude-ev`
alias), agents run with CLAUDE_CONFIG_DIR pointing at it. Plain `claude` there is a personal login, and a wave run
on it hit that account's 5-hour limit (Maine, 2026-12-01: 91 of 91 searches failed). Where the folder does not
exist (a machine with one login, Windows included), nothing changes: plain `claude`. A CLAUDE_CONFIG_DIR already
set in the environment, or a tool's own `--profile`, wins.
"""
import os


def claude_env(env=None):
    """A copy of `env` (default: os.environ) that points `claude` at ~/.claude-ev when that folder exists."""
    env = dict(os.environ if env is None else env)
    if not env.get('CLAUDE_CONFIG_DIR'):
        ev = os.path.expanduser('~/.claude-ev')
        if os.path.isdir(ev): env['CLAUDE_CONFIG_DIR'] = ev
    return env
