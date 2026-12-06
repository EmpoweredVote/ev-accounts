import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _login import claude_env


def test_uses_claude_ev_when_the_folder_exists(tmp_path, monkeypatch):
    monkeypatch.setenv('HOME', str(tmp_path)); (tmp_path / '.claude-ev').mkdir()
    assert claude_env({'PATH': '/bin'})['CLAUDE_CONFIG_DIR'] == str(tmp_path / '.claude-ev')


def test_plain_claude_when_there_is_no_claude_ev(tmp_path, monkeypatch):
    monkeypatch.setenv('HOME', str(tmp_path))
    assert 'CLAUDE_CONFIG_DIR' not in claude_env({'PATH': '/bin'})


def test_a_set_config_dir_wins(tmp_path, monkeypatch):
    monkeypatch.setenv('HOME', str(tmp_path)); (tmp_path / '.claude-ev').mkdir()
    assert claude_env({'CLAUDE_CONFIG_DIR': '/x'})['CLAUDE_CONFIG_DIR'] == '/x'


def test_does_not_change_the_callers_env(tmp_path, monkeypatch):
    monkeypatch.setenv('HOME', str(tmp_path)); (tmp_path / '.claude-ev').mkdir()
    env = {'PATH': '/bin'}; claude_env(env)
    assert env == {'PATH': '/bin'}
