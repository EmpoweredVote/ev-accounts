"""Sites whose robots.txt names Claude: no unattended tool opens them (ruling stage5.guide-questionnaires, 2026-12-24). The same list as
scripts/lib/barredSites.ts; barredSites.test.ts compares the two. Used by build_evidence.py, which reads such a page only
when its text already lies in <batch>/pages (saved by a person, or with the runner present)."""
from urllib.parse import urlsplit

BARRED_SITES = ['ivoterguide.com']


def is_barred(url):
    try: h = (urlsplit(url.strip()).hostname or '').lower()
    except ValueError: return False
    return any(h == b or h.endswith('.' + b) for b in BARRED_SITES)
