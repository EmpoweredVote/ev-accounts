"""Is a cited address the person's own site? The surname (4 letters or more), or the full name, stands in the host.
An archive.org copy counts as the site it copies (healthcare step 31: two own campaign pages, cited from the archive
because the sites are gone, came back "below-threshold" as if a stranger had printed them)."""
import re


def site_host(url):
    m = re.match(r'https?://web\.archive\.org/web/\d+[a-z_]*/(.+)$', url)
    u = m[1] if m else url
    u = u if '://' in u else 'http://' + u
    return u.split('/')[2].lower().split(':')[0]


def is_own_site(url, surname, full_name=''):
    host = site_host(url).replace('-', '')
    if 'ballotpedia' in host:
        return False
    full = re.sub(r'[^a-z]', '', full_name.lower())
    sur = surname.lower()
    return (len(sur) >= 4 and sur in host) or (len(full) >= 6 and full in host)
