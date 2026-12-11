// Compare two Monroe County run summaries (stand-in or dry run) and print only the differences.
//
//   npx tsx scripts/local-record/county-summary-compare.ts data/local-record/monroe-county-in/expected-summary.json <yours.json>
//
// Exit 0 when every meeting agrees on every field (status, source, roll calls found, written, refused, votes, voice
// votes, refusal reasons, exceptions, OCR build and OCR text fingerprint) and the totals agree; exit 1 and one line per
// difference otherwise; exit 2 when a file cannot be read as a summary. The run's "now" and who produced each file are
// printed, not compared. When a scan differs, compare its ocrTextSha256 first: different means the OCR engine read the
// page differently on the two machines; equal means the same text was treated differently by the reader.
import { readFileSync } from 'node:fs';
import { compareSummaries, type RunSummaryFile } from '../../src/lib/localRecord/monroeCounty/summary.js';

function main(): number {
  const [first, second] = process.argv.slice(2);
  if (!first || !second) {
    console.error('usage: county-summary-compare.ts <expected.json> <other.json>');
    return 2;
  }
  let a: RunSummaryFile;
  let b: RunSummaryFile;
  let diffs: string[];
  try {
    a = JSON.parse(readFileSync(first, 'utf8')) as RunSummaryFile;
    b = JSON.parse(readFileSync(second, 'utf8')) as RunSummaryFile;
    diffs = compareSummaries(a, b);
  } catch (e) {
    console.error((e as Error).message);
    return 2;
  }
  console.log(`first:  ${first} (${a.producedBy}, now ${a.now}, ${a.totals.meetings} meetings, ${a.totals.written} roll calls written, ${a.totals.votes} votes)`);
  console.log(`second: ${second} (${b.producedBy}, now ${b.now}, ${b.totals.meetings} meetings, ${b.totals.written} roll calls written, ${b.totals.votes} votes)`);
  if (!diffs.length) {
    console.log('no differences');
    return 0;
  }
  for (const d of diffs) console.log(d);
  console.log(`${diffs.length} difference(s)`);
  return 1;
}

process.exit(main());
