"""The only way a reader reaches the web: the polite fetcher of page_store.py (robots file first, 2 seconds between two pages of a site,
the names it may use). Answers of a data service and pages are kept in
<research>/council/answers, so the next topic does not ask again. The pages we cite go to the store too, through saved_pages.py."""
import hashlib, json, os, sys, time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'stage5'))
import page_store as ps  # noqa: E402

SEARCH, RECORD = 7, 90   # days an answer is good for


class Closed(Exception):
    """The site says no to our tools. Never worked around: a person may open `page` (default: the system's own address)."""
    def __init__(self, why, page=None): super().__init__(why); self.page = page


class Down(Exception):
    """No usable answer. It says nothing about the records. `page`: where to look instead."""
    def __init__(self, why, page=None): super().__init__(why); self.page = page


class Ask:
    def __init__(self, folder=None, fetcher=None): self.folder, self.F, self.asked, self.opened = folder, fetcher or ps.Fetcher(), 0, {}

    def get(self, url):
        """(final address, bytes) of a page that answered 200."""
        robots, code, body, final = self.F.page(url)
        if body is None:
            if robots.startswith('bars') or robots.startswith('not asked: VOTE'): raise Closed(robots)
            raise Down(robots)
        self.asked += 1
        if code in ('401', '403', '451'): raise Closed(f'it refused our tools (HTTP {code})')
        if code != '200': raise Down('no answer' if code == '000' else 'it asked us to slow down (HTTP 429)' if code == '429' else f'HTTP {code}')
        return final, body

    def kept(self, url, days, read):
        p = self.folder and os.path.join(self.folder, hashlib.sha256(url.encode()).hexdigest()[:24] + '.json')
        if p and os.path.exists(p) and time.time() - os.path.getmtime(p) < days * 86400:
            with open(p, encoding='utf-8') as f: return json.load(f)['answer']
        out = read(*self.get(url))
        if p:
            os.makedirs(self.folder, exist_ok=True); part = f'{p}.{os.getpid()}'
            with open(part, 'w', encoding='utf-8') as f: json.dump({'address': url, 'answer': out}, f)
            os.replace(part, p)
        return out

    def page(self, url, days=RECORD):
        """(final address, text). Kept in memory too, for the command to save without opening the page again."""
        def read(final, body):
            if (state := ps.state_of('200', ps.page_text(body))) in ('refused', 'gone'): raise Down(f'the page says "{state}"')
            self.opened[final] = body.decode('utf-8', 'replace'); return [final, self.opened[final]]   # only what was opened today: the store writes the day down
        return tuple(self.kept(url, days, read))

    def json(self, url, days=RECORD, kind=list):
        def read(_, body):   # an error can come with HTTP 200: it must not be kept as the answer
            try: r = json.loads(body)
            except ValueError: r = None
            if not isinstance(r, kind): raise Down('the data service answered with something else than data')
            return r
        return self.kept(url, days, read)


class Opened:
    """For saved_pages.save: gives a page this run has read already, and fetches any other."""
    def __init__(self, ask): self.ask = ask
    def page(self, url):
        t = self.ask.opened.get(url)
        return self.ask.F.page(url) if t is None else ('allowed', '200', t.encode(), url)
