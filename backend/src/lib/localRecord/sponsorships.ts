// Resolve and check council sponsorships.
//
// Takes the sponsor sentences found in the legislation feed, memorandums and minutes, and turns each printed name
// into a politician seated on the item's date. An exception is always preferred to a wrong sponsor: a sentence is
// written only when every name in it resolves, and a subject is written only when every source that names its
// sponsors agrees.
import { resolveName, type NameFile, type TermSpan } from './names.js';
import type { SponsorSentence } from './onboard/sponsors.js';

export interface SponsorFinding {
  itemNumber: string; // "Ord 2025-41"
  label: string | null;
  /** Seating date: the document's meeting date, or the feed's firstActionDate (a packet sentence: the item's date). */
  date: string;
  /** More dates every name must seat the same member on (a packet sentence: the packet's meeting date). */
  alsoSeatedOn?: string[];
  /** A packet finding: the packet's meeting date, when `date` is the item's own date. */
  documentDate?: string;
  sourceKind: 'legislation_feed' | 'memorandum' | 'minutes' | 'packet';
  /** Set by the caller once the document is saved. */
  sourceDocumentId: string | null;
  /** Where the source can be opened (the document, or the feed URL). For checks that run before documents are saved. */
  sourceUrl?: string | null;
  found: SponsorSentence;
  /** The 1-based PDF page the sentence is printed on (locate.ts); absent or null when not known. */
  documentPage?: number | null;
  /** The amendment's or condition's Synopsis paragraph, verbatim (locate.ts); absent or null when not found. */
  synopsis?: string | null;
}

export interface Sponsorship {
  itemNumber: string;
  label: string | null;
  politicianId: string;
  role: 'sponsor' | 'cosponsor';
  nameAsPrinted: string;
  sentence: string;
  sourceKind: SponsorFinding['sourceKind'];
  sourceDocumentId: string | null;
  sourceUrl?: string | null;
  /** From the governing finding: the page of its document the sentence is on. */
  documentPage?: number | null;
  /** From the governing finding: the amendment's Synopsis in the same document. Never set on an item row. */
  synopsis?: string | null;
}

export interface SponsorProblem {
  cause: 'sponsor_unresolved' | 'sponsor_disagrees';
  subject: string;
  detail: unknown;
}

export function sponsorSubject(itemNumber: string, label: string | null): string {
  return label ? `${itemNumber} / ${label}` : itemNumber;
}

/**
 * Older documents and some feed years print "Ord 21-03"; newer ones print "Ord 2021-03". The four-digit form, so that
 * two sources naming one bill are compared as one subject.
 */
export const normaliseItemNumber = (s: string): string =>
  s.replace(/^(Ord|Res|App Ord) (\d{2})-(\d+)$/, (_m, t: string, y: string, n: string) => `${t} 20${y}-${n}`);

/** Governing source first: minutes over memorandum over legislation feed over packet (a packet never governs). */
const RANK: Record<SponsorFinding['sourceKind'], number> = { minutes: 0, memorandum: 1, legislation_feed: 2, packet: 3 };

/** "PiedmontSmith" is "Piedmont-Smith" with the hyphen lost. Returns the hyphenated form, or null. */
function hyphenated(printed: string): string | null {
  const m = /^([A-Z][a-z]+)([A-Z][a-z]+)$/.exec(printed.trim());
  return m ? `${m[1]}-${m[2]}` : null;
}

function resolvePrinted(printed: string, date: string, names: NameFile, terms: TermSpan[]) {
  const first = resolveName(printed, date, names, terms);
  if ('politicianId' in first || first.error !== 'unknown_name') return first;
  const alt = hyphenated(printed);
  if (!alt) return first;
  const second = resolveName(alt, date, names, terms);
  return 'politicianId' in second ? second : first;
}

interface Resolved {
  finding: SponsorFinding;
  members: { politicianId: string; role: 'sponsor' | 'cosponsor'; printed: string }[];
}

export function resolveSponsorships(
  findings: SponsorFinding[],
  names: NameFile,
  terms: TermSpan[],
): { sponsorships: Sponsorship[]; problems: SponsorProblem[] } {
  const sponsorships: Sponsorship[] = [];
  const problems: SponsorProblem[] = [];

  // Grouped by the four-digit item number: "Ord 21-06" and "Ord 2021-06" are one bill, so their sources are compared.
  const bySubject = new Map<string, SponsorFinding[]>();
  for (const f of findings) {
    const key = sponsorSubject(normaliseItemNumber(f.itemNumber), f.label);
    const list = bySubject.get(key);
    if (list) list.push(f);
    else bySubject.set(key, [f]);
  }

  for (const [, group] of bySubject) {
    // A subject is named as its governing source prints it (as each finding's own problems are).
    const first = [...group].sort((a, b) => RANK[a.sourceKind] - RANK[b.sourceKind])[0];
    const groupSubject = sponsorSubject(first.itemNumber, first.label);
    const resolved: Resolved[] = [];
    for (const finding of group) {
      const { found } = finding;
      const subject = sponsorSubject(finding.itemNumber, finding.label);
      if (found.placeholder) {
        problems.push({
          cause: 'sponsor_unresolved',
          subject,
          detail: { reason: 'placeholder', sentence: found.sentence },
        });
        continue;
      }
      const members: Resolved['members'] = [];
      const failures: { printed: string; error: string; detail: string }[] = [];
      const also = finding.alsoSeatedOn ?? [];
      for (const n of found.names) {
        const r = resolvePrinted(n.printed, finding.date, names, terms);
        if (!('politicianId' in r)) {
          failures.push({ printed: n.printed, error: r.error, detail: r.detail });
          continue;
        }
        // Every other date must seat the same member, or the name is not proved.
        const other = also.map((d) => ({ d, r: resolvePrinted(n.printed, d, names, terms) }))
          .filter((x) => !('politicianId' in x.r) || x.r.politicianId !== r.politicianId);
        if (other.length) {
          failures.push({
            printed: n.printed, error: 'seating_dates',
            detail: `"${n.printed}" is ${r.politicianId} on ${finding.date} but ${other.map((x) => `${'politicianId' in x.r ? x.r.politicianId : x.r.error} on ${x.d}`).join(', ')}`,
          });
          continue;
        }
        members.push({ politicianId: r.politicianId, role: n.role, printed: n.printed });
      }
      if (failures.length > 0 || members.length === 0) {
        // Seated on more than one date: a member not seated on one of them is a seating problem, named with the dates.
        const seating = also.length > 0 && failures.some((f) => f.error === 'seating_dates' || f.error === 'not_seated');
        problems.push({
          cause: 'sponsor_unresolved',
          subject,
          detail: seating
            ? { reason: 'seating_dates', sentence: found.sentence, dates: [finding.date, ...also], failures }
            : { reason: 'name', sentence: found.sentence, date: finding.date, failures },
        });
        continue;
      }
      resolved.push({ finding, members });
    }
    if (resolved.length === 0) continue;

    const keyOf = (r: Resolved) =>
      [...new Set(r.members.map((m) => `${m.politicianId}:${m.role}`))].sort().join('|');
    if (new Set(resolved.map(keyOf)).size > 1) {
      problems.push({
        cause: 'sponsor_disagrees',
        subject: groupSubject,
        detail: resolved.map((r) => ({
          sourceKind: r.finding.sourceKind,
          date: r.finding.date,
          sentence: r.finding.found.sentence,
          names: r.members.map((m) => ({ printed: m.printed, politicianId: m.politicianId, role: m.role })),
        })),
      });
      continue;
    }

    const governing = [...resolved].sort((a, b) => RANK[a.finding.sourceKind] - RANK[b.finding.sourceKind])[0];
    const seen = new Set<string>();
    for (const m of governing.members) {
      const k = `${m.politicianId}:${m.role}`;
      if (seen.has(k)) continue;
      seen.add(k);
      sponsorships.push({
        itemNumber: governing.finding.itemNumber,
        label: governing.finding.label,
        politicianId: m.politicianId,
        role: m.role,
        nameAsPrinted: m.printed,
        sentence: governing.finding.found.sentence,
        sourceKind: governing.finding.sourceKind,
        sourceDocumentId: governing.finding.sourceDocumentId,
        sourceUrl: governing.finding.sourceUrl,
        documentPage: governing.finding.documentPage ?? null,
        synopsis: governing.finding.label ? governing.finding.synopsis ?? null : null,
      });
    }
  }
  return { sponsorships, problems };
}
