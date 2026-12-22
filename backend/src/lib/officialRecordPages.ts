/** Reads the saved pages of an official-records file from disk (officialRecordEvidence.ts). No network. */
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { decodeEntities } from './htmlEntities.js';
import { extractPdfText, looksLikePdfBytes } from './pdfText.js';
import { loadOfficialRecords, type OfficialRecords, type SavedPageReader } from './officialRecordEvidence.js';

/** The page's text as printed: PDF text, or markup with its tags removed. */
export async function savedPageText(bytes: Uint8Array): Promise<string> {
  // The PDF reader takes ownership of the buffer it is given, so it gets a copy: the hash is taken from the original.
  if (looksLikePdfBytes(bytes)) return extractPdfText(Uint8Array.from(bytes));
  const raw = Buffer.from(bytes).toString('utf8');
  // A data file may write "León" as an escape; parsing it gives the name as printed.
  if (/^\s*[[{]/.test(raw)) { try { return JSON.stringify(JSON.parse(raw)); } catch { /* not data: read it as markup */ } }
  return decodeEntities(raw.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?[a-z!?][^>]*>/gi, ' '));
}

export const savedPagesIn = (dir: string): SavedPageReader => async (file) => {
  const bytes = new Uint8Array(await readFile(resolve(dir, file)));
  return { bytes, text: await savedPageText(bytes) };
};

export async function readOfficialRecords(path: string): Promise<OfficialRecords> {
  return loadOfficialRecords(await readFile(path, 'utf8'), savedPagesIn(dirname(resolve(path))));
}
