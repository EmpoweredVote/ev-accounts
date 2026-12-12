// Downloads from a BoardDocs public site (Diligent), for any board that uses one: the site path ('in/mccsc') and the
// committee id ('AAL89X1D4770', in the Public page's source) are the only inputs. The endpoints are the ones the
// site's own scripts call (meetings.js, agenda.js; read 2026-12-11):
//
//   POST https://go.boarddocs.com/<site>/Board.nsf/BD-GetMeetingsList?open   current_committee_id
//   POST https://go.boarddocs.com/<site>/Board.nsf/BD-GetMinutes?open        id, current_committee_id
//   POST https://go.boarddocs.com/<site>/Board.nsf/PRINT-AgendaDetailed?open id, current_committee_id
//
// CloudFront in front of BoardDocs refuses a plain client with HTTP 403 "Request blocked". A browser's whole header set
// gets through (CC_0424; the same set as the scout script fetch-boarddocs.sh). Each answer is checked on its content,
// never on its status alone: a WAF page is an error here, not an empty list.
import { BROWSER_HEADERS } from '../monroeCounty/fetch.js';

export const BOARDDOCS_HOST = 'go.boarddocs.com';
const SITE = /^[a-z]{2}\/[A-Za-z0-9_-]+$/;
const ID = /^[A-Z0-9]{8,16}$/;

interface FetchOpts {
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** The headers of the page's own XHR calls: a browser sends these, not the navigation set, for a POST from the page. */
export function xhrHeaders(site: string): Record<string, string> {
  const { Accept: _a, 'Sec-Fetch-Dest': _d, 'Sec-Fetch-Mode': _m, 'Sec-Fetch-Site': _s, 'Sec-Fetch-User': _u, 'Upgrade-Insecure-Requests': _i, ...base } =
    BROWSER_HEADERS;
  return {
    ...base,
    Accept: '*/*',
    'X-Requested-With': 'XMLHttpRequest',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
    Origin: `https://${BOARDDOCS_HOST}`,
    Referer: `https://${BOARDDOCS_HOST}/${site}/Board.nsf/Public`,
    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
  };
}

async function post(site: string, endpoint: string, form: Record<string, string>, opts: FetchOpts): Promise<{ status: number; body: string }> {
  if (!SITE.test(site)) throw new Error(`BoardDocs site "${site}" is not <state>/<name>`);
  for (const [k, v] of Object.entries(form)) if (!ID.test(v)) throw new Error(`BoardDocs ${k} "${v}" is not an id`);
  const url = `https://${BOARDDOCS_HOST}/${site}/Board.nsf/${endpoint}?open`;
  const res = await (opts.fetch ?? fetch)(url, {
    method: 'POST',
    headers: xhrHeaders(site),
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
  });
  const body = await res.text();
  if (/Request blocked/i.test(body) && /cloudfront/i.test(body)) {
    throw new Error(`POST ${url}: CloudFront refused the request (HTTP ${res.status}): the header set no longer passes`);
  }
  return { status: res.status, body };
}

/** The meeting list as the site returns it (a JSON array). A 200 that is not a JSON array is refused. */
export async function fetchBoardDocsMeetings(site: string, committeeId: string, opts: FetchOpts = {}): Promise<string> {
  const r = await post(site, 'BD-GetMeetingsList', { current_committee_id: committeeId }, opts);
  if (r.status !== 200) throw new Error(`BoardDocs meeting list for ${site}: HTTP ${r.status}`);
  if (!r.body.trimStart().startsWith('[')) throw new Error(`BoardDocs meeting list for ${site}: not a JSON array (${r.body.slice(0, 60)})`);
  return r.body;
}

/**
 * Minutes not posted yet: the site answers HTTP 403 with one short element, measured 2026-12-12 (MCCSC 2026-11-17):
 * `<div class="minutes-unavailable" data-minutes-unavailable="1">Minutes are not available.</div>`. Read on the
 * marker and the size together, so minutes that happen to quote the sentence are never taken for "not posted".
 */
export function minutesNotPosted(body: string): boolean {
  return body.length < 400 && /data-minutes-unavailable="1"/.test(body) && /Minutes are not available/i.test(body);
}

/** The minutes of one meeting as HTML, or null when the site says they are not posted. */
export async function fetchBoardDocsMinutes(site: string, committeeId: string, meetingId: string, opts: FetchOpts = {}): Promise<string | null> {
  const r = await post(site, 'BD-GetMinutes', { id: meetingId, current_committee_id: committeeId }, opts);
  if (minutesNotPosted(r.body)) return null;
  if (r.status !== 200) throw new Error(`BoardDocs minutes ${meetingId}: HTTP ${r.status}: ${JSON.stringify(r.body.slice(0, 200))}`);
  return r.body;
}

/** The detailed agenda of one meeting (every item, with its motion blocks), as HTML. */
export async function fetchBoardDocsAgenda(site: string, committeeId: string, meetingId: string, opts: FetchOpts = {}): Promise<string> {
  const r = await post(site, 'PRINT-AgendaDetailed', { id: meetingId, current_committee_id: committeeId }, opts);
  if (r.status !== 200) throw new Error(`BoardDocs agenda ${meetingId}: HTTP ${r.status}`);
  if (!/class="[^"]*\bitem\b/.test(r.body)) throw new Error(`BoardDocs agenda ${meetingId}: no agenda items in ${r.body.length} characters`);
  return r.body;
}
