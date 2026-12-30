"""Where a cited passage goes into evidence.csv: the window must reach the END of a short passage.

A voter-guide answer stands after its statement ("... to alter this definition. Strongly Agree"). The passage was cut at
120 characters before the window was made, so the evidence showed the statement and not the person's answer
(same-sex-marriage step 28: 148 of 266 people)."""
import re

SHORT = 400  # characters: a longer passage keeps the old window around its first 120


def passage_anchor(passage):
    """The part of a stored passage to look for: all of a short one, the first 120 characters of a long one."""
    return passage if len(passage) <= SHORT else passage[:120]


def anchor_window(window, t, i, q):
    """window() around all of q; when no window of that size holds (a party name after it, say), around its first 120."""
    return window(t, i, i + len(q)) or window(t, i, i + min(len(q), 120))


# The lines we write on top of a page somebody saved by hand. They are ours, not the page's: one of them says who sat at
# the browser, and it had become a passage of the evidence (same-sex-marriage step 28; healthcare open-05, 9 passages).
SAVED_HEAD = re.compile(r'\A\s*Address: \S+\s+(?:Title: .*?\s+)?Opened: \d{4}-\d\d-\d\d\S*(?: with [^\W\d_]+ present)?\s+', re.S)


def drop_saved_head(t):
    return SAVED_HEAD.sub('', t, count=1)
