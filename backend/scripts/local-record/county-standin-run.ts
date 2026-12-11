// Monroe County Council: run the weekly job's county path end to end, with the database step replaced by a stand-in
// that records what WOULD be written. Nothing touches the database or the storage bucket.
//
//   npx tsx scripts/local-record/county-standin-run.ts --dates 2026-05-12,2026-08-25 [--now 2026-12-10] [--out file.json]
//   npx tsx scripts/local-record/county-standin-run.ts --all [--no-ocr]
//
// It runs the production code: the real list page, real SharePoint downloads (fetchSharePointFile), the job's own
// PDF text (countyPdfText, pdfjs), scan detection and OCR (scanDetect.ts, ocr.ts, as refresh.ts wires them), the
// reader, the checks and runCounty. Only the store is the stand-in
// (monroeCounty/recordingStore.ts). The terms are names.json's termStart/termEnd, a copy of the office_terms rows
// CA_0708 wrote (the job itself reads office_terms). The cities.json hold (holdFrom) applies as in the job.
//
//   --twice          run a second time over the same store (as next week's job would) and report what is new
//   --labels <date>  print each roll call's label and verbatim motion for one meeting
//   --all            every meeting the page lists, as the weekly job reads them (instead of --dates)
//   --no-ocr         leave OCR out, as the job ran before OCR: scans come out needs_ocr
//   --cache <dir>    keep each download (by URL) and each OCR result (by the file's sha256 and the engine) in <dir>, and
//                    reuse them on the next run. For working on the reader without 25 minutes of OCR per run; a report
//                    that measures OCR itself must run without it.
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
import { parseCityConfigs } from '../../src/lib/localRecord/refresh.js';
import { checkRenderEnvironment } from './render-environment.js';

const data = (p: string) => new URL(`../../data/local-record/${p}`, import.meta.url);

async function main() {
  const { values } = parseArgs({
    options: {
      dates: { type: 'string' }, now: { type: 'string' }, out: { type: 'string' }, summary: { type: 'string' }, twice: { type: 'boolean' }, labels: { type: 'string' },
      all: { type: 'boolean' }, 'no-ocr': { type: 'boolean' }, cache: { type: 'string' }, 'reread-scans': { type: 'boolean' }, 'any-node': { type: 'boolean' },
    },
  });
  if (!values['no-ocr']) for (const l of checkRenderEnvironment(values['any-node'] ?? false)) console.error(l);
  if (!values.dates && !values.all) throw new Error('--dates (comma-separated meeting dates) or --all is required');
  const only = values.all ? undefined : values.dates!.split(',').map((s) => s.trim());
  const now = new Date(`${values.now ?? new Date().toISOString().slice(0, 10)}T12:00:00Z`);

  const city = parseCityConfigs(JSON.parse(readFileSync(data('cities.json'), 'utf8'))).find((c) => c.scope === 'county:18105');
  if (!city?.listUrl) throw new Error('cities.json has no county:18105 row with a listUrl');
  const file = JSON.parse(readFileSync(data(`${city.slug}/names.json`), 'utf8')) as {
    city: string;
    members: { key: string; politicianId: string | null; onboardId: string | null; variants: string[]; termStart?: string; termEnd?: string | null }[];
  };
  const names: NameFile = {
    city: file.city,
    members: file.members.map((m) => ({ politicianId: m.politicianId ?? `standin-${m.key}`, onboardId: null, variants: m.variants })),
  };
  const terms: TermSpan[] = file.members.map((m) => {
    if (!m.politicianId || !m.termStart) throw new Error(`names.json: ${m.key} has no politicianId or termStart`);
    return { politicianId: m.politicianId, start: m.termStart, end: m.termEnd ?? null };
  });

  const cache = values.cache;
  if (cache) mkdirSync(cache, { recursive: true });
  const hex = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');
  const fetchFile = async (u: string): Promise<Uint8Array> => {
    const f = cache ? join(cache, `file-${hex(u)}.pdf`) : null;
    if (f && existsSync(f)) return new Uint8Array(readFileSync(f));
    const b = await fetchSharePointFile(u);
    if (f) writeFileSync(f, b);
    return b;
  };
  const engineKey = JSON.stringify(ocrEngine());
  const ocrText = async (bytes: Uint8Array) => {
    const f = cache ? join(cache, `ocr-${hex(bytes)}-${hex(engineKey).slice(0, 12)}.json`) : null;
    if (f && existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
    const out = await ocrPdf(bytes);
    if (f) writeFileSync(f, JSON.stringify(out));
    return out;
  };
  const deps: CountyDeps = {
    fetchListing: fetchListingPage, fetchFile, pdfText: countyPdfText, names, terms,
    ...(values['no-ocr'] ? {} : { detectScan, ocrText }),
  };
  const store = recordingStore();
  const result = await runCounty(
    store,
    { scope: city.scope, slug: city.slug, listUrl: city.listUrl, holdFrom: city.holdFrom, holdReason: city.holdReason },
    `standin-${now.toISOString()}`,
    now,
    deps,
    { only },
  );

  if (values.summary) {
    const sum = countySummary(result.meetings, { scope: city.scope, now: now.toISOString().slice(0, 10), producedBy: `stand-in, node ${process.versions.node} ${process.arch}` });
    writeFileSync(values.summary, `${JSON.stringify(sum, null, 2)}\n`);
    console.log(`wrote summary ${values.summary}`);
  }
  const missing = (only ?? []).filter((d) => !result.meetings.some((m) => m.date === d));
  console.log(`control: ${result.controlFailed ? JSON.stringify(result.controlFailed) : 'nothing confirmed yet, no control to run'}`);
  if (missing.length) console.log(`not on the page as a council or special meeting: ${missing.join(', ')}`);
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
    const again = await runCounty(
      store,
      { scope: city.scope, slug: city.slug, listUrl: city.listUrl, holdFrom: city.holdFrom, holdReason: city.holdReason },
      `standin-2-${now.toISOString()}`,
      now,
      deps,
      { only, rereadScans: values['reread-scans'] },
    );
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

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
