"""locked_text.py <saved page.html>... : does a saved page hold text that a reader may not see (a subscriber lock)?

A script reads the words under a lock: they stand in the page's code, blurred or cut off for a reader. Such words are not
ours to use (STAGE5.md section 9, item 8). On 2026-12-26 the answers of three people were read, sorted and nearly written
from an archived copy that showed a reader only two paragraphs.
Prints CLEAR, or LOOK with the marks found; exit 1 if any page says LOOK, 2 if a file is missing or empty.
LOOK is not a verdict: some papers print the marks and still show the whole text. Open the page in the visible browser,
scroll to the words, take a picture. Blurred, cut off or under a box: do not use them. Run it on the HTML, not on the text."""
import re, sys

MARKS = re.compile(r'''class=["'][^"']*\b(?:wk-)?(?<!non-)pay-?wall(?:ed)?\b[^"']*["']|id=["'][^"']*paywall[^"']*["']|"?isAccessibleForFree"?\s*:\s*"?false|class=["'][^"']*\b(?:subscriber-only|premium-content|meter(?:ed)?-content|encrypted-content)\b''', re.I)


def marks(html):
    """The different lock marks in a page's HTML, in order. `wk-non-paywall` (the free part of a page) is none."""
    return list(dict.fromkeys(re.sub(r'\s+', ' ', m.group(0))[:80] for m in MARKS.finditer(html)))


def main(files):
    if not files: print(__doc__); return 2
    worst = 0
    for f in files:
        try: t = open(f, errors='replace').read()
        except OSError as e: print(f'MISSING {f}: {e}'); worst = 2; continue
        if len(t) < 200 or '<' not in t: print(f'NOT A PAGE {f}: give the saved HTML'); worst = 2; continue
        m = marks(t); print(f"{'LOOK ' if m else 'CLEAR'} {f}" + (': ' + ' | '.join(m[:5]) if m else ''))
        worst = max(worst, 1 if m else 0)
    return worst


if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
