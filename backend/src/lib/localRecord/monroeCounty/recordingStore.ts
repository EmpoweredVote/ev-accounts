// A stand-in for the database step of the county run: it keeps everything in memory and records each write it would
// make, in order. Used by the end-to-end stand-in run (scripts/local-record/county-standin-run.ts) and the tests. It
// follows the same rules as sqlStore.ts (one current copy per URL, one exception per cause and subject, an exception
// is new only when its detail changed), so a run against it behaves as a run against production would.
import type { ExceptionCause } from '../types.js';
import { sha256Hex } from '../store.js';
import type { CountyRollCallWrite, CountyStore, StoredRollCall } from './run.js';

export type RecordedWrite =
  | { kind: 'document'; url: string; sha256: string; id: string; bytes: number; contentType?: string }
  | { kind: 'roll_call'; documentId: string; rollCall: CountyRollCallWrite }
  | { kind: 'exception'; cause: ExceptionCause; subject: string; detail: Record<string, unknown>; isNew: boolean };

interface Doc { id: string; url: string; sha256: string; bytes: Uint8Array; current: boolean }

export interface RecordingStore extends CountyStore {
  /** Every write, in the order the run made it. */
  writes: RecordedWrite[];
  /** Roll calls held now, by external id (a later write of the same id replaces the earlier one). */
  rollCalls: Map<string, { documentId: string; rollCall: CountyRollCallWrite }>;
  exceptions: Map<string, { cause: ExceptionCause; subject: string; detail: Record<string, unknown>; status: 'open' | 'resolved' }>;
  documents: Doc[];
}

const canon = (v: unknown): string =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  );

export function recordingStore(): RecordingStore {
  const writes: RecordedWrite[] = [];
  const documents: Doc[] = [];
  const rollCalls = new Map<string, { documentId: string; rollCall: CountyRollCallWrite }>();
  const exceptions = new Map<string, { cause: ExceptionCause; subject: string; detail: Record<string, unknown>; status: 'open' | 'resolved' }>();
  let n = 0;
  const storedFor = (documentId: string): StoredRollCall[] =>
    [...rollCalls.values()]
      .filter((r) => r.documentId === documentId)
      .map(({ rollCall: w }) => ({
        externalVoteId: w.externalVoteId, outcome: w.outcome, yes: w.tally.yes, no: w.tally.no, abstain: w.tally.abstain,
        votes: w.votes.map((v) => ({ politicianId: v.politicianId, position: v.position })),
      }));

  return {
    writes, documents, rollCalls, exceptions,
    async saveDocument({ url, bytes, contentType }) {
      const sha256 = sha256Hex(bytes);
      const same = documents.find((d) => d.url === url && d.sha256 === sha256);
      const wasCurrent = same?.current ?? false;
      const doc = same ?? { id: `doc-${++n}`, url, sha256, bytes, current: true };
      if (!same) {
        documents.push(doc);
        writes.push({ kind: 'document', url, sha256, id: doc.id, bytes: bytes.byteLength, ...(contentType ? { contentType } : {}) });
      }
      for (const d of documents) if (d.url === url) d.current = d === doc;
      return { id: doc.id, sha256, isNew: !same || !wasCurrent };
    },
    async knownUrls() {
      return new Set(documents.map((d) => d.url));
    },
    async confirmedMeetings() {
      const out = new Map<string, { documentId: string; url: string }>();
      for (const { documentId, rollCall } of rollCalls.values()) {
        out.set(rollCall.meetingDate, { documentId, url: documents.find((d) => d.id === documentId)!.url });
      }
      return out;
    },
    async openFileChanged() {
      return [...exceptions.values()].filter((e) => e.cause === 'file_changed' && e.status === 'open').map((e) => e.subject);
    },
    async writeRollCall(rc, documentId) {
      rollCalls.set(rc.externalVoteId, { documentId, rollCall: rc });
      writes.push({ kind: 'roll_call', documentId, rollCall: rc });
    },
    async raise(cause, subject, detail) {
      const key = `${cause}\u0000${subject}`;
      const prior = exceptions.get(key);
      const isNew = !prior || canon(prior.detail) !== canon(detail);
      exceptions.set(key, { cause, subject, detail, status: isNew ? 'open' : prior!.status });
      writes.push({ kind: 'exception', cause, subject, detail, isNew });
      return isNew;
    },
    async storedRollCalls(documentId) {
      return storedFor(documentId);
    },
    async controlCandidate(seed) {
      const dates = [...new Set([...rollCalls.values()].map((r) => `${r.rollCall.meetingDate}\u0000${r.documentId}`))].sort();
      if (!dates.length) return null;
      const [date, documentId] = dates[parseInt(sha256Hex(new TextEncoder().encode(seed)).slice(0, 8), 16) % dates.length].split('\u0000');
      return { date, documentId, bytes: documents.find((d) => d.id === documentId)!.bytes, stored: storedFor(documentId) };
    },
  };
}
