// Run one minutes reader end to end (Monroe County Council's PDF minutes, or any board on BoardDocs), with the
// database step replaced by a stand-in that records what WOULD be written. Nothing touches the database or the
// storage bucket. The reader is the one the cities.json row names (`reader`), as in the weekly job.
//
//   npx tsx scripts/local-record/county-standin-run.ts --dates 2026-05-12,2026-08-25 [--now 2026-12-10] [--out file.json]
//   npx tsx scripts/local-record/county-standin-run.ts --all [--no-ocr]
//   npx tsx scripts/local-record/county-standin-run.ts --scope <cities.json scope> --all --summary mine.json
//
//   --scope <scope>  the cities.json row to run (default county:18105, Monroe County). The row need not be enabled.
//
// It runs the production code. Ellettsville: the real document-center listing and files (ellettsville/fetch.ts),
// countyPdfText, scan detection and OCR, and runEllettsville. Monroe County: the real list page, real SharePoint downloads (fetchSharePointFile),
// the job's own PDF text (countyPdfText, pdfjs), scan detection and OCR (scanDetect.ts, ocr.ts, as refresh.ts wires
// them), the reader, the checks and runCounty. BoardDocs: the real meeting list, minutes and agendas
// (boardDocs/fetch.ts) and runBoardDocs. Only the store is the stand-in (monroeCounty/recordingStore.ts). The terms
// are names.json's termStart/termEnd (the job itself reads office_terms): for Monroe County a copy of the rows CA_0708
// wrote; for a body whose names.json has a `standIn` block, dates read from the minutes for this run only. A member
// with no politicianId stands in as "standin-<key>". The cities.json hold (holdFrom) applies as in the job.
//
//   --twice          run a second time over the same store (as next week's job would) and report what is new
//   --labels <date>  print each roll call's label and verbatim motion for one meeting
//   --all            every meeting the page lists, as the weekly job reads them (instead of --dates)
//   --no-ocr         leave OCR out, as the job ran before OCR: scans come out needs_ocr (Monroe County only)
//   --cache <dir>    keep each download (by URL or request) and each OCR result (by the file's sha256 and the engine)
//                    in <dir>, and reuse them on the next run. For working on the reader without 25 minutes of OCR per
//                    run; a report that measures OCR, or what the site serves today, must run without it.
//   --summary <file> write the per-meeting summary of the first run (monroeCounty/summary.ts), the same JSON
//                    county-dry-run.ts --summary writes; compare two with county-summary-compare.ts
//   --reread-scans   read again every scan already OCR'd, outside the re-check window too (runCounty rereadScans), as
//                    the local-record-reread-scans job does. Only meaningful with --twice: the second run re-reads.
//   --any-node       run on a Node major other than backend/.node-version (refused by default, see render-environment.ts)
//
// In a cloud session Node's fetch needs the proxy: NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=<bundle>.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { NameFile, TermSpan } from '../../src/lib/localRecord/names.js';
import { fetchListingPage, fetchSharePointFile } from '../../src/lib/localRecord/monroeCounty/fetch.js';
import { ocrEngine, ocrPdf } from '../../src/lib/localRecord/monroeCounty/ocr.js';
import { countyPdfText } from '../../src/lib/localRecord/monroeCounty/pdf.js';
import { recordingStore } from '../../src/lib/localRecord/monroeCounty/recordingStore.js';
import { runCounty, type CountyDeps } from '../../src/lib/localRecord/monroeCounty/run.js';
import { detectScan } from '../../src/lib/localRecord/monroeCounty/scanDetect.js';
import { countySummary } from '../../src/lib/localRecord/monroeCounty/summary.js';
import { parseCityConfigs, type CityConfig } from '../../src/lib/localRecord/refresh.js';
import { fetchBoardDocsAgenda, fetchBoardDocsMeetings, fetchBoardDocsMinutes } from '../../src/lib/localRecord/boardDocs/fetch.js';
import { BOARDDOCS_READER, runBoardDocs } from '../../src/lib/localRecord/boardDocs/run.js';
import { COUNTY_READER } from '../../src/lib/localRecord/monroeCounty/run.js';
import { fetchEllettsvilleFile, fetchEllettsvilleText, fetchListing as fetchEllettsvilleListing } from '../../src/lib/localRecord/ellettsville/fetch.js';
import { ELLETTSVILLE_READER, runEllettsville } from '../../src/lib/localRecord/ellettsville/run.js';
import type { CountyRunResult, CountyStore } from '../../src/lib/localRecord/monroeCounty/run.js';
import { checkRenderEnvironment } from './render-environment.js';

const data = (p: string) => new URL(`../../data/local-record/${p}`, import.meta.url);

async function main() {
  const { values } = parseArgs({
    options: {
      dates: { type: 'string' }, now: { type: 'string' }, out: { type: 'string' }, summary: { type: 'string' }, twice: { type: 'boolean' }, labels: { type: 'string' },
      all: { type: 'boolean' }, 'no-ocr': { type: 'boolean' }, cache: { type: 'string' }, 'reread-scans': { type: 'boolean' }, 'any-node': { type: 'boolean' },
      scope: { type: 'string' },
    },
  });
  const scope = values.scope ?? 'county:18105';
  if (!values.dates && !values.all) throw new Error('--dates (comma-separated meeting dates) or --all is required');
  const only = values.all ? undefined : values.dates!.split(',').map((s) => s.trim());
  const now = new Date(`${values.now ?? new Date().toISOString().slice(0, 10)}T12:00:00Z`);

  const city = parseCityConfigs(JSON.parse(readFileSync(data('cities.json'), 'utf8'))).find((c) => c.scope === scope);
  if (!city) throw new Error(`cities.json has no ${scope} row`);
  if ((city.reader === COUNTY_READER || city.reader === ELLETTSVILLE_READER) && !values['no-ocr']) for (const l of checkRenderEnvironment(values['any-node'] ?? false, undefined, undefined, city.slug)) console.error(l);
  const file = JSON.parse(readFileSync(data(`${city.slug}/names.json`), 'utf8')) as {
    city: string;
    members: { key: string; politicianId: string | null; onboardId: string | null; variants: string[]; termStart?: string; termEnd?: string | null }[];
  };
  const idOf = (m: { key: string; politicianId: string | null }) => m.politicianId ?? `standin-${m.key}`;
  const names: NameFile = {
    city: file.city,
    members: file.members.map((m) => ({ politicianId: idOf(m), onboardId: null, variants: m.variants })),
  };
  const terms: TermSpan[] = file.members.map((m) => {
    if (!m.termStart) throw new Error(`names.json: ${m.key} has no termStart`);
    return { politicianId: idOf(m), start: m.termStart, end: m.termEnd ?? null };
  });

  const cache = values.cache;
  if (cache) mkdirSync(cache, { recursive: true });
  const hex = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');
  const fetchFile = async (u: string): Promise<Uint8Array> => {
    const f = cache ? join(cache, `file-${hex(u)}.pdf`) : null;
    if (f && existsSync(f)) return new Uint8Array(readFileSync(f));
    const b = city.reader === ELLETTSVILLE_READER ? await fetchEllettsvilleFile(u) : await fetchSharePointFile(u);
    if (f) writeFileSync(f, b);
    return b;
  };
  const runOnce = standinRunner(city, names, terms, { cache, noOcr: values['no-ocr'] ?? false, fetchFile });
  const store = recordingStore();
  const result = await runOnce(store, `standin-${now.toISOString()}`, now, { only });

  if (values.summary) {
    const sum = countySummary(result.meetings, { scope: city.scope, now: now.toISOString().slice(0, 10), producedBy: `stand-in, node ${process.versions.node} ${process.arch}` });
    writeFileSync(values.summary, `${JSON.stringify(sum, null, 2)}\n`);
    console.log(`wrote summary ${values.summary}`);
  }
  const missing = (only ?? []).filter((d) => !result.meetings.some((m) => m.date === d));
  console.log(`control: ${result.controlFailed ? JSON.stringify(result.controlFailed) : 'nothing confirmed yet, no control to run'}`);
  if (missing.length) console.log(`not among the meetings the reader lists: ${missing.join(', ')}`);
  console.log('date        status       source  signed  roll calls  passed  votes  voice  exceptions');
  for (const m of result.meetings) {
    const ex = m.exceptions.length ? m.exceptions.join('; ') : '-';
    console.log(
      `${m.date}  ${m.status.padEnd(11)}  ${(m.textSource ?? '-').padEnd(6)}  ${String(m.signed).padEnd(6)}  ${String(m.rollCalls).padStart(10)}  ${String(m.confirmed).padStart(6)}  ${String(m.votes).padStart(5)}  ${String(m.voiceVotes).padStart(5)}  ${ex}${m.reason ? ` (${m.reason})` : ''}`,
    );
  }
  const kinds = store.writes.reduce<Record<string, number>>((a, w) => ({ ...a, [w.kind]: (a[w.kind] ?? 0) + 1 }), {});
  const bills = new Set([...store.rollCalls.values()].map((r) => r.rollCall.bill.externalId));
  const sessions = new Set([...store.rollCalls.values()].map((r) => r.rollCall.bill.year));
  console.log(
    `would write: ${kinds.document ?? 0} source documents, ${sessions.size} sessions, ${bills.size} bills, ` +
      `${kinds.roll_call ?? 0} roll calls, ${result.votesWritten} votes, ${kinds.exception ?? 0} exceptions ` +
      `(new by cause: ${JSON.stringify(result.exceptions)})`,
  );
  if (values.labels) {
    console.log(`labels, ${values.labels}:`);
    for (const { rollCall: w } of store.rollCalls.values()) {
      if (w.meetingDate !== values.labels) continue;
      console.log(`  ${w.bill.number.replace(/^.* item /, '').padEnd(4)} ${w.outcome.padEnd(6)} ${w.question}\n         motion: ${w.motion ?? '(none printed)'}`);
    }
  }
  if (values.twice) {
    const before = store.writes.length;
    const again = await runOnce(store, `standin-2-${now.toISOString()}`, now, { only, rereadScans: values['reread-scans'] });
    const w2 = store.writes.slice(before).reduce<Record<string, number>>((a, w) => ({ ...a, [w.kind]: (a[w.kind] ?? 0) + 1 }), {});
    console.log(
      `second run: control ${again.controlFailed ? 'FAILED' : 'ok'}; new exceptions ${JSON.stringify(again.exceptions)}; ` +
        `writes ${JSON.stringify(w2)}; statuses ${again.meetings.map((m) => `${m.date} ${m.status}${m.status === 'error' || m.status === 'blocked' ? ` (${m.reason ?? 'no reason'})` : ''}`).join(', ')}`,
    );
    console.log(`the job would exit ${Object.values(again.exceptions).some((n) => (n ?? 0) > 0) || again.controlFailed ? 'non-zero' : '0'}`);
  }
  if (values.out) {
    writeFileSync(
      values.out,
      JSON.stringify(
        {
          ranAt: new Date().toISOString(), now: now.toISOString(), dates: only ?? 'all', meetings: result.meetings,
          writes: store.writes.map((w) => (w.kind === 'document' ? w : w.kind === 'roll_call' ? { kind: w.kind, documentId: w.documentId, ...w.rollCall } : w)),
        },
        null,
        2,
      ),
    );
    console.log(`wrote ${values.out}`);
  }
}

/** The run of the reader the cities.json row names, with the stand-in's own downloads (cache) wired in. */
function standinRunner(
  city: CityConfig,
  names: NameFile,
  terms: TermSpan[],
  o: { cache: string | undefined; noOcr: boolean; fetchFile: (u: string) => Promise<Uint8Array> },
): (store: CountyStore, runId: string, now: Date, opts: { only?: string[]; rereadScans?: boolean }) => Promise<CountyRunResult> {
  const hex = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');
  if (city.reader === COUNTY_READER) {
    if (!city.listUrl) throw new Error(`cities.json: ${city.scope} has no listUrl`);
    const engineKey = JSON.stringify(ocrEngine());
    const ocrText = async (bytes: Uint8Array) => {
      const f = o.cache ? join(o.cache, `ocr-${hex(bytes)}-${hex(engineKey).slice(0, 12)}.json`) : null;
      if (f && existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
      const out = await ocrPdf(bytes);
      if (f) writeFileSync(f, JSON.stringify(out));
      return out;
    };
    const deps: CountyDeps = {
      fetchListing: fetchListingPage, fetchFile: o.fetchFile, pdfText: countyPdfText, names, terms,
      ...(o.noOcr ? {} : { detectScan, ocrText }),
    };
    const cfg = { scope: city.scope, slug: city.slug, listUrl: city.listUrl, holdFrom: city.holdFrom, holdReason: city.holdReason };
    return (store, runId, now, opts) => runCounty(store, cfg, runId, now, deps, opts);
  }
  if (city.reader === BOARDDOCS_READER) {
    const bd = city.boardDocs;
    if (!bd) throw new Error(`cities.json: ${city.scope} has no boardDocs block`);
    // One cache file per request: "not posted" is cached too, so a cached run asks nothing of the site.
    const cached = async <T>(key: string, get: () => Promise<T>): Promise<T> => {
      const f = o.cache ? join(o.cache, `boarddocs-${hex(key)}.json`) : null;
      if (f && existsSync(f)) return JSON.parse(readFileSync(f, 'utf8')) as T;
      const v = await get();
      if (f) writeFileSync(f, JSON.stringify(v));
      return v;
    };
    const cfg = {
      scope: city.scope, slug: city.slug, site: bd.site, committeeId: bd.committeeId, fromDate: bd.fromDate, idPrefix: bd.idPrefix,
      holdFrom: city.holdFrom, holdReason: city.holdReason,
    };
    return (store, runId, now, opts) =>
      runBoardDocs(
        store, cfg, runId, now,
        {
          // The meeting list is never cached: it is what tells a run which meetings exist today.
          fetchMeetings: fetchBoardDocsMeetings,
          fetchMinutes: (s, c, id) => cached(`minutes ${s} ${c} ${id}`, () => fetchBoardDocsMinutes(s, c, id)),
          fetchAgenda: (s, c, id) => cached(`agenda ${s} ${c} ${id}`, () => fetchBoardDocsAgenda(s, c, id)),
          names, terms,
        },
        { only: opts.only },
      );
  }
  if (city.reader === ELLETTSVILLE_READER) {
    const e = city.ellettsville;
    if (!e || !city.listUrl) throw new Error(`cities.json: ${city.scope} needs listUrl and an ellettsville block`);
    const engineKey = JSON.stringify(ocrEngine());
    const ocrText = async (bytes: Uint8Array) => {
      const f = o.cache ? join(o.cache, `ocr-${hex(bytes)}-${hex(engineKey).slice(0, 12)}.json`) : null;
      if (f && existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
      const out = await ocrPdf(bytes);
      if (f) writeFileSync(f, JSON.stringify(out));
      return out;
    };
    const cfg = { scope: city.scope, slug: city.slug, listUrl: city.listUrl, fromDate: e.fromDate, idPrefix: e.idPrefix, holdFrom: city.holdFrom, holdReason: city.holdReason };
    return (store, runId, now, opts) =>
      runEllettsville(
        store, cfg, runId, now,
        {
          // The listing is never cached: it is what tells a run which meetings exist today.
          fetchListing: (u, stop) => fetchEllettsvilleListing(u, stop, (x) => fetchEllettsvilleText(x)),
          fetchFile: o.fetchFile, pdfText: countyPdfText, names, terms,
          ...(o.noOcr ? {} : { detectScan, ocrText }),
        },
        opts,
      );
  }
  throw new Error(`the stand-in run has no reader "${city.reader}" (${city.scope})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
