"""Sites whose robots.txt names Claude: no unattended tool opens them (ruling stage5.guide-questionnaires, 2026-12-24). The same list as
scripts/lib/barredSites.ts; barredSites.test.ts compares the two. Used by build_evidence.py, which reads such a page only
when its text already lies in <batch>/pages (saved by a person, or with the runner present)."""
from urllib.parse import urlsplit

BARRED_SITES = ['ivoterguide.com']
# From when the store refuses a finding there that no person saved: REFUSED_FROM in barredSites.ts, which says why akleg.gov has its own date.
REFUSED_FROM = {'ivoterguide.com': '2026-12-24T21:00:00.000Z', 'akleg.gov': '2026-12-28T06:00:00.000Z'}


def is_barred(url):
    try: h = (urlsplit(url.strip()).hostname or '').lower()
    except ValueError: return False
    return any(h == b or h.endswith('.' + b) for b in BARRED_SITES)


def refused_from(url):
    """The date in REFUSED_FROM for this address, or None."""
    h = (urlsplit(url.strip()).hostname or '').lower()
    return next((d for b, d in REFUSED_FROM.items() if h == b or h.endswith('.' + b)), None)


_ask = []


def bars_claude(url):
    """Does the site's robots.txt name Claude and shut it out for this address? Asked once a site. The www.mainelegislature.org,
    www.leg.state.nv.us and akleg.gov files do since December 2026, after these tools were written: step 7 read nine Maine
    bill texts there on 2026-12-29 before anybody noticed. A page a person saved is read from <batch>/pages, never asked for."""
    if is_barred(url): return True
    if not _ask:
        import page_store   # here, not above: page_store reads this file
        _ask.append(page_store.Fetcher())
    return _ask[0].allowed(url) == 'bars Claude by name'
