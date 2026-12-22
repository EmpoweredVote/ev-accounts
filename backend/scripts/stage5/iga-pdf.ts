/**
 * iga-pdf — save the original PDF of one Indiana bill version through the official MyIGA API reader (igaAdapter.ts).
 *   npx tsx --env-file=.env scripts/stage5/iga-pdf.ts <listed address> <out file> <session, e.g. 2023 or 2022ss1> <bill, e.g. HB1447>
 * A plain fetch of iga.in.gov returns "200 OK" with a JavaScript shell, never the PDF. Older listed addresses
 * (static-documents/…, …/bills/house/1447/#4.ENRS) no longer serve a file, so the version is found by its stage (ENRS) and
 * print number in the API's own list for the bill. Used by scripts/bill_text.py. Exit 0 only when the bytes are a PDF.
 * Never prints a header or the key.
 */
import { writeFileSync } from 'node:fs';
import { API_BASE, igaGet, parseIgaUrl } from '../../src/lib/adapters/igaAdapter.js';

const fail = (m: string): never => { console.error(m); process.exit(3); };
const [url, out, session, bill] = process.argv.slice(2);
if (!url || !out || !session || !bill) { console.error('usage: iga-pdf.ts <address> <out file> <session> <bill>'); process.exit(2); }

const save = async (u: string): Promise<boolean> => {
  const res = await igaGet(u, 'application/pdf').catch(() => null);
  if (!res?.ok) return false;
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (Buffer.from(bytes.slice(0, 5)).toString() !== '%PDF-') return false;
  writeFileSync(out, bytes);
  return true;
};

const ref = parseIgaUrl(url);
if (ref?.kind === 'pdf' && (await save(ref.url))) process.exit(0);

const m = /(?:\.|#)0*(\d+)\.([A-Z]{4})(?:\.pdf)?$/i.exec(url) ?? fail('the address names no bill version');
const res = await igaGet(`${API_BASE}/${session}/bills/${bill.toLowerCase()}`, 'application/json').catch(() => null);
if (!res?.ok) fail(`no API record for ${bill} (${session}); is IGA_API_KEY set?`);
const versions: Array<{ printVersionName?: string; pdfDownloadLink?: string }> = (await res!.json()).versions ?? [];
const stage = versions.filter((v) => v.printVersionName?.toUpperCase().endsWith('.' + m![2].toUpperCase()));
const hit = stage.find((v) => Number(v.printVersionName!.split('.')[1]) === Number(m![1])) ?? (stage.length === 1 ? stage[0] : undefined);
if (!hit?.pdfDownloadLink) fail(`the API lists no ${m![1]}.${m![2]} version (it lists ${versions.map((v) => v.printVersionName).join(', ') || 'none'})`);
if (!(await save(API_BASE + hit!.pdfDownloadLink))) fail(`the API did not serve a PDF for ${hit!.printVersionName}`);
