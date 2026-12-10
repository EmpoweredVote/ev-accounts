#!/usr/bin/env bash
# Download one public government document for scouting.
#   bash fetch-public-record.sh <url> <output-file>
# Only hosts listed in backend/data/local-record/allowed-hosts.txt are fetched (https only).
# The output must be under <repo>/.scout-cache/ (git-ignored; works in cloud sessions) or, on Chris's Mac,
# ~/Documents/GitHub/.planning/research/.
set -euo pipefail
url="${1:?usage: fetch-public-record.sh <url> <output-file>}"
out="${2:?usage: fetch-public-record.sh <url> <output-file>}"
repo=$(cd "$(dirname "${BASH_SOURCE[0]}")" && git rev-parse --show-toplevel)
hosts_file="$repo/backend/data/local-record/allowed-hosts.txt"
[[ "$url" == https://* ]] || { echo "refused: https only" >&2; exit 2; }
host=$(printf '%s' "$url" | sed -E 's#^https://([^/:?]+).*#\1#')
grep -v '^\s*#' "$hosts_file" | awk '{print $1}' | grep -qxF "$host" \
  || { echo "refused: host $host is not in $hosts_file" >&2; exit 2; }
mkdir -p "$(dirname "$out")"
abs=$(cd "$(dirname "$out")" && pwd)/$(basename "$out")
case "$abs" in
  "$repo/.scout-cache/"*|"$HOME/Documents/GitHub/.planning/research/"*) ;;
  *) echo "refused: output must be under $repo/.scout-cache/ or ~/Documents/GitHub/.planning/research/" >&2; exit 2;;
esac
# SharePoint share links serve the file itself with download=1.
case "$host" in *.sharepoint.com) [[ "$url" == *download=1* ]] || url="${url}$([[ "$url" == *\?* ]] && echo '&' || echo '?')download=1";; esac
# A cookie jar is required: an anonymous SharePoint link sets a guest cookie on its first redirect and sends a
# cookie-less client to the sign-in page instead (seen 2026-12-10).
jar=$(mktemp); trap 'rm -f "$jar"' EXIT
code=$(curl -sSL --max-time 300 -A "Mozilla/5.0" -c "$jar" -b "$jar" -o "$abs" -w '%{http_code}' "$url")
if head -c 2000 "$abs" | grep -qi '<title>Sign in'; then echo "refused: got a sign-in page, not the file (retry later or download by hand)" >&2; rm -f "$abs"; exit 1; fi
sum=$( (command -v sha256sum >/dev/null && sha256sum "$abs" || shasum -a 256 "$abs") | cut -c1-64)
echo "$code $(file -b "$abs" 2>/dev/null | cut -c1-60) $(wc -c < "$abs" | tr -d ' ') bytes sha256=$sum"
[[ "$code" == 200 ]] || exit 1
