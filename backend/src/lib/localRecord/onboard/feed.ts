// Readers for the City of Bloomington OnBoard JSON feeds (legislation and meetings).
import type { FeedItem, PrintedTally } from '../types.js';

/** Read only the counts from a printed vote such as '5 - 2 (Flaherty, Ruff) - 0 (Zulich absent)'. */
export function parseFeedTally(vote: string): PrintedTally | null {
  const bare = vote.replace(/\([^)]*\)/g, ' ');
  const m = /^\s*(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(bare);
  if (!m) return null;
  return { yes: Number(m[1]), no: Number(m[2]), abstain: m[3] ? Number(m[3]) : 0 };
}

const PREFIX: Record<FeedItem['type'], string> = {
  Ordinance: 'Ord',
  Resolution: 'Res',
  'Appropriation Ordinance': 'App Ord',
};

const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseLegislationFeed(json: unknown, base: string): FeedItem[] {
  if (!Array.isArray(json)) return [];
  const items: FeedItem[] = [];
  for (const raw of json) {
    if (!isObj(raw)) continue;
    const type = raw.type as FeedItem['type'];
    const prefix = PREFIX[type];
    if (!prefix) continue;
    const printed = String(raw.number);
    const number = printed.replace(/\s*\([^)]*\)\s*$/, '');
    const status = String(raw.status ?? '');
    const finalAction = Array.isArray(raw.actions)
      ? raw.actions.find((a: any) => isObj(a) && a.name === 'Final')
      : undefined;
    let final: FeedItem['final'] = null;
    if (finalAction) {
      let outcome: 'passed' | 'failed' | 'vetoed';
      if (status === 'Vetoed') outcome = 'vetoed';
      else if (finalAction.outcome === 'pass') outcome = 'passed';
      else if (finalAction.outcome === 'fail') outcome = 'failed';
      else
        throw new Error(
          `Unknown Final outcome "${String(finalAction.outcome)}" for legislation feed id ${raw.id}`,
        );
      final = {
        date: String(finalAction.date),
        outcome,
        tally: parseFeedTally(String(finalAction.vote ?? '')),
      };
    }
    const actionDates = Array.isArray(raw.actions)
      ? raw.actions
          .map((a: any) => (isObj(a) && typeof a.date === 'string' && a.date !== '' ? a.date : null))
          .filter((d: string | null): d is string => d !== null)
          .sort()
      : [];
    items.push({
      feedId: Number(raw.id),
      type,
      number,
      ...(printed !== number ? { printedNumber: printed } : {}),
      itemNumber: `${prefix} ${number}`,
      title: String(raw.title ?? ''),
      synopsis: raw.synopsis == null ? null : String(raw.synopsis),
      status,
      final,
      firstActionDate: actionDates[0] ?? null,
      pageUrl: `${base}/council/legislation/${encodeURIComponent(type)}/${raw.year}/${encodeURIComponent(printed)}`,
    });
  }
  return items;
}

/** A council session's vote record: the clerk's Memorandum (posted within days) or the formal Minutes (months later). */
export type VoteDocumentKind = 'memorandum' | 'minutes';

export interface VoteDocument {
  meetingId: number;
  meetingDate: string;
  fileId: number;
  url: string;
  updated: string;
  kind: VoteDocumentKind;
  /** The file's name as posted ("2021.05.05.RS.Web_Memo.pdf"); it names the session or committee it covers. */
  fileName?: string;
  /** The meeting's title ("Common Council Regular Session and Special Session"). */
  meetingTitle?: string;
}

const DOCUMENT_TYPES: Record<string, VoteDocumentKind> = { Memorandum: 'memorandum', Minutes: 'minutes' };

/**
 * Memorandum and Minutes files of Common Council Session and Organizational meetings. The Memorandum confirms votes
 * first; the Minutes are read again when they appear, and they govern.
 */
export function listVoteDocuments(json: unknown): VoteDocument[] {
  const out: VoteDocument[] = [];
  if (!isObj(json)) return out;
  for (const [meetingDate, times] of Object.entries(json)) {
    if (!isObj(times)) continue;
    for (const meetings of Object.values(times)) {
      if (!Array.isArray(meetings)) continue;
      for (const meeting of meetings) {
        if (!isObj(meeting)) continue;
        const title = String(meeting.title ?? '');
        // Organizational Meetings (each January) hold roll calls too, such as the resolution adopting the year's rules.
        if (!title.includes('Common Council') || !(title.includes('Session') || title.includes('Organizational Meeting'))) continue;
        if (!isObj(meeting.files)) continue;
        for (const [type, kind] of Object.entries(DOCUMENT_TYPES)) {
          const files = meeting.files[type];
          if (!Array.isArray(files)) continue;
          for (const f of files) {
            if (!isObj(f) || f.type !== type) continue;
            out.push({
              meetingId: Number(meeting.id),
              meetingDate,
              fileId: Number(f.id),
              url: String(f.url),
              updated: String(f.updated),
              kind,
              fileName: String(f.filename ?? ''),
              meetingTitle: title,
            });
          }
        }
      }
    }
  }
  return out;
}

export interface PacketDocument {
  meetingId: number;
  meetingDate: string;
  fileId: number;
  url: string;
  updated: string;
  /** The file's name as posted ("Packet_Addendum_1_....pdf"). */
  fileName: string;
  meetingTitle: string;
}

/**
 * Packet files of Common Council meetings. Addenda and post-meeting packets are posted under the same `Packet` type.
 * `Agenda` is left out because the packet holds the agenda. Cancelled meetings and meetings with no title are skipped.
 */
export function listPacketDocuments(json: unknown): PacketDocument[] {
  const out: PacketDocument[] = [];
  if (!isObj(json)) return out;
  for (const [meetingDate, times] of Object.entries(json)) {
    if (!isObj(times)) continue;
    for (const meetings of Object.values(times)) {
      if (!Array.isArray(meetings)) continue;
      for (const meeting of meetings) {
        if (!isObj(meeting) || typeof meeting.title !== 'string') continue;
        const title = meeting.title;
        if (!title.includes('Common Council') || /^\s*cancel/i.test(title)) continue;
        if (!isObj(meeting.files) || !Array.isArray(meeting.files.Packet)) continue;
        for (const f of meeting.files.Packet) {
          if (!isObj(f) || f.type !== 'Packet') continue;
          out.push({
            meetingId: Number(meeting.id),
            meetingDate,
            fileId: Number(f.id),
            url: String(f.url),
            updated: String(f.updated),
            fileName: String(f.filename ?? ''),
            meetingTitle: title,
          });
        }
      }
    }
  }
  return out;
}

/** Fetch JSON with a generic browser-like User-Agent. No personal data in headers. */
export async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
      'Accept-Encoding': 'gzip',
      Accept: 'application/json',
    },
  });
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status}`);
  return res.json();
}

/** Like fetchJson, but also returns the exact bytes the city served (kept as the source document). */
export async function fetchJsonWithBytes(url: string): Promise<{ json: unknown; bytes: Uint8Array }> {
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
      'Accept-Encoding': 'gzip',
      Accept: 'application/json',
    },
  });
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  return { json: JSON.parse(new TextDecoder().decode(bytes)), bytes };
}
