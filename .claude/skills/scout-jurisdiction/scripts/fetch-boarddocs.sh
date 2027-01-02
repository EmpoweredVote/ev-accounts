#!/usr/bin/env bash
# Read a BoardDocs public site (many school boards use it) for scouting.
#
#   bash fetch-boarddocs.sh page      <site> <out>                       the Public page (gives committee ids)
#   bash fetch-boarddocs.sh script    <site> <name.js> <out>             one of the page's own scripts
#   bash fetch-boarddocs.sh meetings  <site> <committee-id> <out.json>   the committee's meeting list
#   bash fetch-boarddocs.sh agenda    <site> <committee-id> <meeting-id> <out.html>
#   bash fetch-boarddocs.sh minutes   <site> <committee-id> <meeting-id> <out.html>
#   bash fetch-boarddocs.sh item      <site> <committee-id> <item-id> <out.html>     one agenda item (motions, votes)
#   bash fetch-boarddocs.sh itemfiles <site> <committee-id> <item-id> <out.html>     an item's public attachments
#   bash fetch-boarddocs.sh file      <site> <files-path> <out>          an attachment: files/<id>/$file/<name>
#
# Endpoints and form fields are the ones the site's own scripts call (meetings.js, agenda.js, main.js, read
# 2026-12-12): every POST carries current_committee_id (meetings.js $.ajaxPrefilter), plus id=<meeting or item>.
# <site> is the path after the host, e.g. in/mccsc (from https://go.boarddocs.com/in/mccsc/Board.nsf/Public).
# The committee id is in the Public page: committeeid="XXXXXXXXXXXX" (fetch-boarddocs.sh page prints them).
#
# BoardDocs' CloudFront firewall answers a plain client with HTTP 403 "Request blocked" (2026-12-12), so this
# sends the full browser header set (the CC_0424 method). Chris approved that (2026-12-12) for go.boarddocs.com and
# www.boarddocs.com, GET and POST, for public board pages, meeting lists, agendas and minutes only: the script
# reaches nothing else. Output goes under <repo>/.scout-cache/ or ~/Documents/GitHub/.planning/research/.
set -euo pipefail
cmd="${1:?usage: see the header of this file}"; shift
repo=$(cd "$(dirname "${BASH_SOURCE[0]}")" && git rev-parse --show-toplevel)

die() { echo "refused: $*" >&2; exit 2; }
check_site() { [[ "$1" =~ ^[a-z]{2,4}/[A-Za-z0-9_-]+$ ]] || die "site must look like 'in/mccsc', got '$1'"; }
check_id() { [[ "$1" =~ ^[A-Z0-9]{8,16}$ ]] || die "id must be 8-16 capitals or digits, got '$1'"; }
check_out() {
  mkdir -p "$(dirname "$1")"
  local abs; abs=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
  case "$abs" in
    "$repo/.scout-cache/"*|"$HOME/Documents/GitHub/.planning/research/"*) ;;
    *) die "output must be under $repo/.scout-cache/ or ~/Documents/GitHub/.planning/research/";;
  esac
  printf '%s' "$abs"
}

# The browser header set from CC_0424. Sec-Fetch-* differ between a page load and the page's own XHR calls.
UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
base_headers=(-H "User-Agent: $UA" -H 'Accept-Language: en-US,en;q=0.9'
  -H 'sec-ch-ua: "Chromium";v="131", "Not_A Brand";v="24"' -H 'sec-ch-ua-mobile: ?0' -H 'sec-ch-ua-platform: "Windows"')
nav_headers=(-H 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8'
  -H 'Sec-Fetch-Dest: document' -H 'Sec-Fetch-Mode: navigate' -H 'Sec-Fetch-Site: none' -H 'Sec-Fetch-User: ?1'
  -H 'Upgrade-Insecure-Requests: 1')
xhr_headers=(-H 'Accept: */*' -H 'X-Requested-With: XMLHttpRequest' -H 'Sec-Fetch-Dest: empty' -H 'Sec-Fetch-Mode: cors'
  -H 'Sec-Fetch-Site: same-origin')

# fetch <host> <method> <path-under-site> <out> [form...]
fetch() {
  local host="$1" method="$2" path="$3" out="$4"; shift 4
  case "$host" in go.boarddocs.com|www.boarddocs.com) ;; *) die "host $host";; esac
  local url="https://$host/$site/Board.nsf/$path" abs; abs=$(check_out "$out")
  local args=(-sS --max-time 300 --compressed "${base_headers[@]}" -o "$abs" -w '%{http_code}')
  if [[ "$method" == POST ]]; then
    args+=("${xhr_headers[@]}" -H "Origin: https://$host" -H "Referer: https://$host/$site/Board.nsf/Public"
      -H 'Content-Type: application/x-www-form-urlencoded; charset=UTF-8')
    local kv; for kv in "$@"; do args+=(--data-urlencode "$kv"); done
  else
    args+=("${nav_headers[@]}")
  fi
  local code; code=$(curl "${args[@]}" "$url")
  if head -c 2000 "$abs" | grep -q 'Request blocked'; then echo "blocked: BoardDocs' firewall refused $url" >&2; exit 1; fi
  local sum; sum=$( (command -v sha256sum >/dev/null && sha256sum "$abs" || shasum -a 256 "$abs") | cut -c1-64)
  echo "$code $method $url -> $(wc -c < "$abs" | tr -d ' ') bytes sha256=$sum"
  [[ "$code" == 200 ]] || exit 1
}

case "$cmd" in
  page)
    site="$1"; check_site "$site"
    fetch go.boarddocs.com GET 'Public' "$2"
    grep -oE 'committeeid="[A-Z0-9]+"[^>]*>[^<]*' "$(check_out "$2")" | sort -u || echo "no committee ids found" >&2 ;;
  script)
    site="$1"; check_site "$site"
    [[ "$2" =~ ^[A-Za-z0-9_.-]+\.js$ ]] || die "script name '$2'"
    fetch go.boarddocs.com GET "javascript/$2" "$3" ;;
  meetings)
    site="$1"; check_site "$site"; check_id "$2"
    fetch go.boarddocs.com POST 'BD-GetMeetingsList?open' "$3" "current_committee_id=$2" ;;
  agenda)
    site="$1"; check_site "$site"; check_id "$2"; check_id "$3"
    fetch go.boarddocs.com POST 'PRINT-AgendaDetailed?open' "$4" "id=$3" "current_committee_id=$2" ;;
  minutes)
    site="$1"; check_site "$site"; check_id "$2"; check_id "$3"
    fetch go.boarddocs.com POST 'BD-GetMinutes?open' "$4" "id=$3" "current_committee_id=$2" ;;
  item)
    site="$1"; check_site "$site"; check_id "$2"; check_id "$3"
    fetch go.boarddocs.com POST 'BD-GetAgendaItem?open' "$4" "id=$3" "current_committee_id=$2" ;;
  itemfiles)
    site="$1"; check_site "$site"; check_id "$2"; check_id "$3"
    fetch go.boarddocs.com POST 'BD-GetPublicFiles?open' "$4" "id=$3" "current_committee_id=$2" ;;
  file)
    site="$1"; check_site "$site"
    [[ "$2" =~ ^files/[A-Z0-9]+/\$file/[^/]+$ ]] || die "files path must be files/<id>/\$file/<name>, got '$2'"
    fetch www.boarddocs.com GET "$2" "$3" ;;
  *) die "unknown command '$cmd'";;
esac
