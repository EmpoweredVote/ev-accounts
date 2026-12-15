"""Fetch, save and read an official statute page for cited_law.py (spec 2026-12-15-cited-law-wording-design.md, step 3
items 1-3). Only wording found word for word on a saved page from an allowed official host is ever shown.

  host_ok(state, url)   the URL is on the state's closed list of official hosts (the host itself or a subdomain of one)
  fetch(url, dir, name) curl with the whole browser header set (CC_0424), saved under dir/name; (path, sha256).
                        Judged by CONTENT, never by status: under 2,000 bytes, or a WAF / blocked page, is refused.
  page_text(path)       (normalised text, has_marks): HTML through bill_readers.html_marked, PDF through pdftotext
  norm(s)               the one normaliser, used for the anchors and the page alike
  extract(...)          the page's own text from start_words through end_words, or a ProofError
"""
import hashlib, html, os, re, subprocess, sys, unicodedata
from urllib.parse import urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

ALLOWED_HOSTS = {
    'fl': ['flsenate.gov', 'leg.state.fl.us'],
    'mn': ['revisor.mn.gov'],
    'or': ['oregonlegislature.gov'],
    'ut': ['le.utah.gov'],
    'me': ['legislature.maine.gov'],
    'oh': ['codes.ohio.gov', 'legislature.ohio.gov'],
    'ky': ['apps.legislature.ky.gov'],
    'tn': ['capitol.tn.gov', 'sos.tn.gov'],
    'sc': ['scstatehouse.gov'],
    'wa': ['app.leg.wa.gov'],
    'ca': ['leginfo.legislature.ca.gov'],
    'us': ['uscode.house.gov', 'govinfo.gov'],
}
MIN_BYTES = 2000
WAF_PHRASES = ('access denied', 'request rejected', 'captcha', 'just a moment')
HEADING_WINDOW = 300          # characters before start_words that must carry the cited number
CUT_NOTE = ' [cut at %d characters]'
BROWSER_HEADERS = {   # the whole set, worked in CC_0424: a User-Agent alone is not "a browser"
    'User-Agent': ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) '
                   'Chrome/124.0.0.0 Safari/537.36'),
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'sec-ch-ua': '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Site': 'none', 'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
}


class ProofError(Exception):
    """A page or anchor that cannot be shown as the cited section."""


def host_ok(state, url):
    """True when url is http(s) and its host is, or is a subdomain of, a host on the state's list. `evilflsenate.gov`
    and `flsenate.gov.evil.com` are not: the match is the whole host or a dot before the listed host."""
    try:
        u = urlsplit((url or '').strip())
        host = (u.hostname or '').lower().rstrip('.')
    except ValueError:
        return False
    if u.scheme not in ('http', 'https') or not host: return False
    return any(host == h or host.endswith('.' + h) for h in ALLOWED_HOSTS.get(state, []))


def visible(raw):
    """The words a reader sees: scripts, styles and tags dropped, entities decoded."""
    s = re.sub(r'(?is)<(script|style|head)\b.*?</\1\s*>', ' ', raw)
    return html.unescape(re.sub(r'(?s)<[^>]+>', ' ', s))


def fetch(url, dest_dir, name):
    """Save url as dest_dir/name; return (path, sha256). file:// is allowed only in test mode (STAGE5_TEST=1). A body
    under MIN_BYTES, or an HTML page whose visible text holds a WAF phrase, is refused and not kept. Status is never read."""
    if url.startswith('file://'):
        if os.environ.get('STAGE5_TEST') != '1': raise ProofError(f'file URL refused outside test mode: {url}')
    elif not re.match(r'(?i)https?://', url): raise ProofError(f'not an http(s) URL: {url}')
    os.makedirs(dest_dir, exist_ok=True)
    path = os.path.join(dest_dir, name); tmp = path + '.part'
    cmd = ['curl', '-sS', '-L', '--max-time', '90', '--max-redirs', '5', '--compressed', '-o', tmp]
    for k, v in BROWSER_HEADERS.items(): cmd += ['-H', f'{k}: {v}']
    p = subprocess.run(cmd + ['--', url], capture_output=True, text=True)
    try:
        if p.returncode != 0 or not os.path.exists(tmp): raise ProofError(f'fetch failed ({p.returncode}): {p.stderr.strip()[:200]}')
        body = open(tmp, 'rb').read()
        if len(body) < MIN_BYTES: raise ProofError(f'body is {len(body)} bytes, under the {MIN_BYTES}-byte floor (a block page is short)')
        if not body.startswith(b'%PDF'):
            low = visible(body.decode('utf-8', 'replace')).lower()
            hit = [w for w in WAF_PHRASES if w in low]
            if hit: raise ProofError(f'the page reads as blocked ({hit[0]!r}): {url}')
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp): os.remove(tmp)
    return path, hashlib.sha256(body).hexdigest()


_QUOTES = {'‘': "'", '’': "'", '‚': "'", '‛': "'", '“': '"', '”': '"', '„': '"', '‟': '"',
           '‐': '-', '‑': '-', '‒': '-', '–': '-', '—': '-', '―': '-', '−': '-'}


def norm(s):
    """The single normaliser: NFKC, curly quotes and dashes to ASCII, every run of whitespace to one space."""
    s = unicodedata.normalize('NFKC', s or '')
    s = ''.join(_QUOTES.get(c, c) for c in s)
    return re.sub(r'\s+', ' ', s).strip()


def page_text(path):
    """(normalised text of the saved page, has_marks). has_marks: change marks [- or {+ are in the text."""
    raw = open(path, 'rb').read()
    if raw.startswith(b'%PDF') or path.lower().endswith('.pdf'):
        p = subprocess.run(['pdftotext', '-enc', 'UTF-8', '-layout', path, '-'], capture_output=True)
        if p.returncode != 0: raise ProofError(f'pdftotext failed on {path}: {p.stderr.decode("utf-8", "replace")[:200]}')
        text = p.stdout.decode('utf-8', 'replace')
    else:
        from bill_readers import html_marked
        text = html_marked(raw.decode('utf-8', 'replace'))
    text = norm(text)
    return text, ('[-' in text or '{+' in text)


def extract(text, number, start_words, end_words, cap=12_000):
    """The page's own text from start_words through end_words, cut at cap characters (said so). ProofError unless each
    anchor occurs exactly once on the page, the start comes first, and the cited number is in the heading: the
    HEADING_WINDOW characters before start_words. A page that loads but is not the section (a search page, a block
    page, an edition index) fails the last test."""
    page, s, e = norm(text), norm(start_words), norm(end_words)
    for label, a in (('start_words', s), ('end_words', e)):
        if not a: raise ProofError(f'{label} is empty')
        n = page.count(a)
        if n != 1: raise ProofError(f'{label} occurs {n} times on the page, not once: {a[:80]!r}')
    i, j = page.index(s), page.index(e)
    if j < i + len(s): raise ProofError('end_words does not come after start_words (wrong order)')
    heading = page[max(0, i - HEADING_WINDOW):i]
    num = norm(number)
    if not num or not re.search(r'(?<![\w.-])' + re.escape(num) + r'(?![\w-]|\.\d)', heading):
        raise ProofError(f'the cited number {number!r} is not in the heading ({HEADING_WINDOW} characters before start_words): not the section')
    got = page[i:j + len(e)]
    return got if len(got) <= cap else got[:cap] + CUT_NOTE % cap
