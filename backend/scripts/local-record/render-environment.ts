// The machine an OCR'd run depends on (monroeCounty/ocr.ts, OCR_CORE_BUILD). The same scan renders to different page
// images under another Node major version (pdfjs keeps glyph paths as Float16 where Node has Float16Array, from Node
// 26) and on another CPU architecture (ARM), and different images can read as different text. Render runs Node
// `backend/.node-version` on x86-64. So a stand-in or dry run on another Node major refuses to start, and each
// architecture has its own expected summary.
import { readFileSync } from 'node:fs';

/** The Node major version the job runs on (backend/.node-version). */
export function jobNodeMajor(): string {
  return readFileSync(new URL('../../.node-version', import.meta.url), 'utf8').trim().split('.')[0];
}

/** The expected summary of body `slug` (its data/local-record folder) to compare a run on this machine with, relative to backend/. */
export function expectedSummaryPath(arch: string = process.arch, slug = 'monroe-county-in'): string {
  return arch === 'x64'
    ? `data/local-record/${slug}/expected-summary.json`
    : `data/local-record/${slug}/expected-summary-${arch}.json`;
}

/**
 * Refuses (throws) when this Node's major version is not the job's, unless `anyNode` is set; returns the lines to
 * print about this machine otherwise.
 */
export function checkRenderEnvironment(
  anyNode: boolean,
  node: string = process.versions.node,
  arch: string = process.arch,
  slug = 'monroe-county-in',
): string[] {
  const major = node.split('.')[0];
  const want = jobNodeMajor();
  if (major !== want && !anyNode) {
    throw new Error(
      `this is Node ${node}; the job runs Node ${want} (backend/.node-version). OCR'd scans render differently under ` +
        `another Node major (pdfjs Float16 glyph paths from Node 26), so the summary would not compare. Run it with Node ` +
        `${want} (for example \`npx -y node@${want} ...\`, nvm or fnm), or pass --any-node to run anyway.`,
    );
  }
  const lines = [`render environment: node ${node}, ${arch}; compare with ${expectedSummaryPath(arch, slug)}`];
  if (major !== want) lines.push(`WARNING: Node ${major} is not the job's Node ${want}; OCR'd scans may read differently.`);
  if (arch !== 'x64') lines.push(`note: Render is x64. On ${arch}, scans may read differently from the job; ${expectedSummaryPath(arch, slug)} is the expected summary for ${arch}.`);
  return lines;
}
