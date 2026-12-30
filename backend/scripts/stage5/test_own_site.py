"""pytest for _own_site.py: the person's own site, and the archive.org copy of it."""
from _own_site import is_own_site

A = 'https://web.archive.org/web/20210127203941/'
CASES = [
    ('https://www.example-siegel.org/issues/', 'Siegel', 'Mike Siegel', True),
    (A + 'https://www.siegelfortexas.org/issues/', 'Siegel', 'Mike Siegel', True),
    (A + 'siegelfortexas.org/issues/', 'Siegel', 'Mike Siegel', True),
    ('https://web.archive.org/web/20260603022344/https://www.thienhoca.com/issues', 'Ho', 'Thien Ho', True),
    ('https://www.houston.gov/x', 'Ho', 'Thien Ho', False),
    # the name in the path of somebody else's site is not a site of one's own
    (A + 'https://www.kvue.com/article/siegelfortexas.org', 'Siegel', 'Mike Siegel', False),
    (A + 'https://ballotpedia.org/Mike_Siegel', 'Siegel', 'Mike Siegel', False),
    ('https://siegel.ballotpedia.org/', 'Siegel', 'Mike Siegel', False),
]

def test_own_site_and_its_archive_copy():
    assert [c for c in CASES if is_own_site(c[0], c[1], c[2]) != c[3]] == []
