#!/bin/zsh
# save-from-own-browser.sh <out dir> <url> : opens one page in the person's own Vivaldi, saves it with the browser's own
# save command as <out dir>/<key>.html, writes its text beside it as .txt, and closes only that tab. macOS only.
#
# 🔴 Only with the person present, and only for pages they said yes to in this session. One page at a time.
# 🔴 Exit 3 = a human check or a block page: stop there. The person answers it or the page stays closed.
# Only a tab that was not open before is saved and closed, so the person's own tabs on the same site are safe (first used
# in a browser on 2027-01-01: page saved). Under bash it opened nothing and still ended with 0, so it now refuses.
# Exit 1 = usage, 2 = no matching tab, nothing saved, or the site sent us to its front page. A PDF is kept as .pdf with its .txt. WAIT=<seconds> gives a slow page longer (default 7).
# The file goes to the store after: npm run page -- save --manifest <tsv> (how: "opened with <person> present").
[ -n "${ZSH_VERSION:-}" ] || { echo "run this with zsh, not bash: nothing opened"; exit 1; }
set -u
[ $# -eq 2 ] && [ -d "$1" ] || { echo "usage: $0 <out dir> <url>"; exit 1; }
B=${1:A}; u=$2
[[ $u == http://* || $u == https://* ]] || { echo "not a web address: $u"; exit 1; }
n=$(printf '%s' "$u" | md5 | cut -c1-8)
f=$B/$n.html; k=${u#*://}; k=${k%%/*}
# The last two parts of the host name: news.yahoo.com sends you on to www.yahoo.com (missed 8 pages on 2027-01-01).
kp=(${(s:.:)k}); (( $#kp > 2 )) && k="${kp[-2]}.${kp[-1]}"
[ -e "$f" -o -e "$B/$n.pdf" ] && { echo "already saved: $f"; exit 1; }
before=$(osascript -e 'tell application "Vivaldi" to get id of tabs of windows' 2>/dev/null)
[ -n "$before" ] || { echo "cannot list the open tabs (start Vivaldi with one tab, allow Automation): nothing opened"; exit 2; }
open -a Vivaldi "$u"; sleep ${WAIT:-7}
timeout 25 osascript - "$f" "$k" ", ${before}, " > "$f.tab" <<'A'
on run argv
 set p to item 1 of argv
 set k to item 2 of argv
 set old to item 3 of argv
 tell application "Vivaldi"
  repeat with w in windows
   repeat with t in tabs of w
    if (URL of t) contains k and old does not contain (", " & (id of t) & ", ") then
     -- by id from here: "t" is a place in the row of tabs, and it shifts when the person closes one of their own
     set i to id of t
     set j to id of w
     set r to (title of tab id i of window id j) & " | " & (URL of tab id i of window id j)
     save (tab id i of window id j) in (POSIX file p) as "only html"
     delay 2
     close (tab id i of window id j)
     return r
    end if
   end repeat
  end repeat
 end tell
 return "NO TAB"
end run
A
r=$(<"$f.tab"); rm -f "$f.tab"; print -r -- "$r"
[ -s "$f" ] || { echo "nothing saved"; exit 2; }
# An address inside a site that ends on the front page: the article is gone. aol.com did this four times and counted as saved (2027-01-01).
inside() { local p=${1#*://}; p=${p%%[?#]*}; [[ $p == */?* ]]; }
if [[ $r == *" | http"* ]] && inside "$u" && ! inside "${r##* | }"; then rm -f "$f"; echo "FRONT PAGE, not the page you asked for: nothing kept"; exit 2; fi
# A PDF is kept as the PDF, with its text beside it.
if [ "$(head -c 4 "$f")" = "%PDF" ]; then
 mv "$f" "$B/$n.pdf"; pdftotext -layout "$B/$n.pdf" "$B/$n.txt" || { echo "PDF saved, text not read: $B/$n.pdf"; exit 2; }
 echo "PDF $(wc -c < "$B/$n.txt") $(head -c 300 "$B/$n.txt" | tr '\n' ' ')"; exit 0
fi
python3 -I - "$f" <<'P' || exit 3
import html, re, sys
h = open(sys.argv[1], errors='ignore').read()
b = re.sub(r'(?is)<(script|style|noscript)\b.*?</\1>', ' ', h)
t = html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'(?i)</?(br|p|div|li|h\d)[^>]*>', '\n', b)))
t = re.sub(r'\n\s*\n+', '\n', re.sub(r'[ \t\r\xa0]+', ' ', t))
# iVoterGuide hides a "Just a Moment" box in every page (2027-01-01), so the words count only on a page with little text.
if len(t) < 3000 and re.search(r'just a moment|cf-chl|verify you are human|you have been blocked|access denied', h, re.I):
    print('HUMAN CHECK OR BLOCK: stop here'); sys.exit(1)
open(sys.argv[1][:-5] + '.txt', 'w').write(t)
print(len(t), re.sub(r'\s+', ' ', t)[:300])
P
