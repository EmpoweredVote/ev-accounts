// The BoardDocs meeting list (POST <site>/Board.nsf/BD-GetMeetingsList?open with current_committee_id): a JSON
// array of { unique, name, numberdate: 'YYYYMMDD', current, unid }. MCCSC's list (2026-12-12) has 371 meetings back
// to 2011 and one empty {} entry.

export interface BoardDocsMeeting {
  /** BoardDocs' meeting id ('DZAQGU6948D8'), the `id` every other request takes. */
  id: string;
  /** YYYY-MM-DD, from numberdate. */
  date: string;
  name: string;
}

export interface MeetingList {
  meetings: BoardDocsMeeting[];
  /** Entries that could not be read, verbatim; the empty {} entry is not one. */
  problems: string[];
}

export function parseMeetingList(raw: unknown): MeetingList {
  if (!Array.isArray(raw)) throw new Error('BoardDocs meeting list is not a JSON array');
  const meetings: BoardDocsMeeting[] = [];
  const problems: string[] = [];
  for (const e of raw as Record<string, unknown>[]) {
    if (!e || typeof e !== 'object' || Object.keys(e).length === 0) continue;
    const id = typeof e.unique === 'string' ? e.unique : '';
    const nd = typeof e.numberdate === 'string' ? e.numberdate : '';
    const name = typeof e.name === 'string' ? e.name.trim() : '';
    if (!/^[A-Z0-9]{8,16}$/.test(id) || !/^\d{8}$/.test(nd)) {
      problems.push(JSON.stringify(e));
      continue;
    }
    meetings.push({ id, date: `${nd.slice(0, 4)}-${nd.slice(4, 6)}-${nd.slice(6, 8)}`, name });
  }
  return { meetings, problems };
}

/**
 * The meetings the run reads: from `fromDate` up to today, oldest first. A meeting named only "Executive Session" is
 * closed and takes no public vote, so it is not read; every other kind is (a regular meeting can be listed as
 * "Executive Session & Regular Meeting").
 */
export function meetingsToRead(list: BoardDocsMeeting[], fromDate: string, today: string): BoardDocsMeeting[] {
  return list
    .filter((m) => m.date >= fromDate && m.date <= today && !/^executive session\.?$/i.test(m.name))
    .sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
}
