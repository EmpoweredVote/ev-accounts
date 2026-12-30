"""pytest for _anchor.py, on the real window() of build_evidence.py (a script, so the function is cut out of it)."""
import ast, os
from _anchor import anchor_window, drop_saved_head, passage_anchor

SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_evidence.py')).read()
FN = next(n for n in ast.parse(SRC).body if isinstance(n, ast.FunctionDef) and n.name == 'window')
NS = {'names_party': lambda s: 'Republican' in s}
exec(compile(ast.Module([FN], []), 'window', 'exec'), NS)
window = NS['window']

STATEMENT = 'Marriage is a God-ordained, sacred and legal union of one man and one woman. No government has the authority to alter this definition.'
BEFORE = 'Schools should let parents see what is taught in every class of the year. Strongly Agree '
PAGE = BEFORE + STATEMENT + ' Strongly Agree Taxes should be lower for families and for small firms in every county of the state.'
PASSAGE = STATEMENT + ' Strongly Agree'


def cut(page, passage):
    q = passage_anchor(passage)
    return anchor_window(window, page, page.find(q[:100]), q)


def test_the_answer_after_the_statement_is_in_the_evidence():
    assert STATEMENT + ' Strongly Agree' in cut(PAGE, PASSAGE)


def test_the_old_cut_lost_it():
    i = PAGE.find(STATEMENT)
    assert STATEMENT + ' Strongly Agree' not in window(PAGE, i, i + 120)


def test_a_party_name_after_the_first_words_falls_back_to_the_old_window():
    passage = STATEMENT + ' ' + 'word ' * 8 + 'Republican voters'
    page = 'Some words that stand before it here. ' + passage + ' and more'
    assert 'one man and one woman' in cut(page, passage) and 'Republican' not in cut(page, passage)


def test_a_long_passage_keeps_the_old_window():
    long = STATEMENT + ' More text.' * 60
    assert passage_anchor(long) == long[:120]


def test_build_evidence_uses_it():
    assert "passage_anchor(norm(f['passage']))" in SRC and 'anchor_window(window, t, i, q)' in SRC


def test_our_own_lines_on_top_of_a_saved_page_are_dropped():
    page = 'My Voter Guide Pat Example Opened: the shop in 2019'
    one = 'Address: https://guide.example/1 Title: Voter Guide Profile - Pat Example Opened: 2026-12-27T12:53:48.190Z with Sam present '
    assert drop_saved_head(one + page) == page
    assert drop_saved_head('Address: https://guide.example/1\nOpened: 2026-12-27\n\n' + page) == page
    assert drop_saved_head(page) == page
    assert 'drop_saved_head(open(f).read())' in SRC
