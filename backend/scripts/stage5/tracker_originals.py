"""tracker_originals.py: a tracker page is never evidence, but it often links to the original: a signed candidate form, the person's own page, a bill page.
  --pages <tsv: politician_id, name, url> --html <dir of saved pages, named sha256(url)[:24].html> --out <tsv>
Reads saved pages only and opens nothing. Writes one row per statement that has a link: politician_id, name, tracker, statement, date, label, original.
Open the ORIGINAL next (its robots file first), check the name, the office and the signature, and cite only that. The statement is the tracker's wording, so
never quote it. Knows the page layout of choicetracker.org ("feed-item" boxes). Exit 2 when no page could be read."""
import argparse, csv, hashlib, html, os, re, sys
COLS = ['politician_id', 'name', 'tracker', 'statement', 'date', 'label', 'original']
plain = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for k in ('pages', 'html', 'out'): p.add_argument('--' + k, required=True)
    a = p.parse_args(); rows, read, missing, bare = [], 0, 0, 0
    for r in csv.DictReader(open(a.pages), delimiter='\t'):
        f = os.path.join(a.html, hashlib.sha256(r['url'].encode()).hexdigest()[:24] + '.html')
        if not os.path.exists(f): missing += 1; continue
        read += 1
        for box in re.split(r'<div class="feed-item person|<div class="feed-item (?=\w)', open(f, errors='replace').read())[1:]:
            text = re.search(r'context-box">(.*?)</div>', box, re.S); date = re.search(r'details">\s*<p>(.*?)</p>', box, re.S); link = re.search(r'<a href="(https?://[^"]+)"[^>]*>(.*?)</a>', box, re.S)
            if not text: continue
            if not link: bare += 1; continue
            rows.append(dict(politician_id=r['politician_id'], name=r['name'], tracker=r['url'], statement=plain(text[1]), date=plain(date[1]) if date else '', label=plain(link[2]), original=html.unescape(link[1])))
    s = lambda n, w: f"{n} {w}{'' if n == 1 else 's'}"
    if not read: print('NOTHING READ: no saved page matches --pages', file=sys.stderr); return 2
    with open(a.out, 'w', newline='') as h: w = csv.DictWriter(h, COLS, delimiter='\t'); w.writeheader(); w.writerows(rows)
    print(f"{s(read, 'page')} read, {s(missing, 'page')} not saved, {s(len(rows), 'statement')} with a link, {s(bare, 'statement')} without a link"); return 0


if __name__ == '__main__': sys.exit(main())
