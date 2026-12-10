#!/usr/bin/env bash
# Download one public government document to a file under .planning/research/.
# Only hosts listed in ALLOWED_HOSTS are fetched. Add a host when a new jurisdiction is scouted.
#   fetch-public-record.sh <url> <output-file>
set -euo pipefail
ALLOWED_HOSTS=(
  monroecounty99.sharepoint.com   # Monroe County IN (council minutes, agenda packets)
  www.in.gov                      # Indiana state-hosted county pages
)
url="${1:?usage: fetch-public-record.sh <url> <output-file>}"
out="${2:?usage: fetch-public-record.sh <url> <output-file>}"
host=$(printf '%s' "$url" | sed -E 's#^https://([^/:?]+).*#\1#')
[[ "$url" == https://* ]] || { echo "refused: https only" >&2; exit 2; }
ok=0; for h in "${ALLOWED_HOSTS[@]}"; do [[ "$host" == "$h" ]] && ok=1; done
[[ $ok == 1 ]] || { echo "refused: host $host is not in ALLOWED_HOSTS" >&2; exit 2; }
root="$HOME/Documents/GitHub/.planning/research/"
mkdir -p "$(dirname "$out")"
abs=$(cd "$(dirname "$out")" && pwd)/$(basename "$out")
[[ "$abs" == "$root"* ]] || { echo "refused: output must be under $root" >&2; exit 2; }
# SharePoint share links serve the file itself with download=1.
case "$host" in *.sharepoint.com) [[ "$url" == *download=1* ]] || url="${url}$([[ "$url" == *\?* ]] && echo '&' || echo '?')download=1";; esac
# A cookie jar is required: an anonymous SharePoint link sets a guest cookie on its first redirect and sends a
# cookie-less client to the sign-in page instead (seen 2026-12-10).
jar=$(mktemp); trap 'rm -f "$jar"' EXIT
code=$(curl -sSL --max-time 300 -A "Mozilla/5.0" -c "$jar" -b "$jar" -o "$abs" -w '%{http_code}' "$url")
if head -c 2000 "$abs" | grep -qi '<title>Sign in'; then echo "refused: got a sign-in page, not the file (retry later or download by hand)" >&2; rm -f "$abs"; exit 1; fi
echo "$code $(file -b "$abs" | cut -c1-60) $(wc -c < "$abs" | tr -d ' ') bytes sha256=$(shasum -a 256 "$abs" | cut -c1-64)"
[[ "$code" == 200 ]] || exit 1
