// Does this machine's OCR give the same text as the pinned reference? And if not, is it the page images or the engine?
//
//   npx tsx scripts/local-record/ocr-fingerprint.ts                       # the job's build (OCR_CORE_BUILD)
//   npx tsx scripts/local-record/ocr-fingerprint.ts --builds simd-lstm,relaxedsimd-lstm,lstm
//   npx tsx scripts/local-record/ocr-fingerprint.ts --write               # re-pin (only on purpose, after an engine change)
//
// It OCRs a few pages of the two scans committed under monroeCounty/__fixtures__/scans, through ocrPdf exactly as the
// job does, and prints for each file and build: the sha256 of every image handed to Tesseract (each page at 300 dpi,
// then page 1's 600 dpi masthead and attendance crops) and of the OCR text, each marked same or DIFFERENT against
// __fixtures__/ocr/fingerprint.json. Images different: pdfjs or the canvas rendered the page differently on this
// machine. Images the same and text different: the OCR engine read the same pixels differently.
//
// Exit 1 when the job's build (OCR_CORE_BUILD) gives different text from the pinned text. Another build that differs is
// reported, not an error: the point of running it is to see whether it does.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { arch, cpus, platform } from 'node:os';
import { parseArgs } from 'node:util';
import { OCR_CORE_BUILD, detectedCoreBuild, ocrPdf, type CoreBuild } from '../../src/lib/localRecord/monroeCounty/ocr.js';

const FIX = new URL('../../src/lib/localRecord/monroeCounty/__fixtures__/', import.meta.url);
/** The pages read: page 1 carries the fine passes; the others are body pages with roll calls. */
export const FINGERPRINT_PAGES: Record<string, number[]> = { '2025-08-26': [1, 2], '2025-10-14': [1, 3, 4] };

interface Pinned {
  build: string;
  files: Record<string, { pages: number[]; images: string[]; text: string }>;
}

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');

async function fingerprint(date: string, build: CoreBuild) {
  const images: string[] = [];
  const r = await ocrPdf(new Uint8Array(readFileSync(new URL(`scans/${date}.pdf`, FIX))), {
    build,
    onlyPages: FINGERPRINT_PAGES[date],
    onImage: ({ png }) => images.push(sha(png)),
  });
  return { images, text: sha(r.text), ms: r.ms, core: r.engine.core };
}

async function main(): Promise<number> {
  const { values } = parseArgs({ options: { builds: { type: 'string' }, write: { type: 'boolean' } } });
  const builds = (values.builds ?? OCR_CORE_BUILD).split(',').map((s) => s.trim()) as CoreBuild[];
  console.log(
    `machine: ${platform()} ${arch()}, ${cpus()[0]?.model ?? 'cpu unknown'}, node ${process.version}; ` +
      `tesseract.js would pick ${await detectedCoreBuild()} by itself; the job uses ${OCR_CORE_BUILD}`,
  );
  const pinnedUrl = new URL('ocr/fingerprint.json', FIX);
  if (values.write) {
    const files: Pinned['files'] = {};
    for (const date of Object.keys(FINGERPRINT_PAGES)) {
      const f = await fingerprint(date, OCR_CORE_BUILD);
      files[date] = { pages: FINGERPRINT_PAGES[date], images: f.images, text: f.text };
    }
    writeFileSync(pinnedUrl, `${JSON.stringify({ build: OCR_CORE_BUILD, files } satisfies Pinned, null, 2)}\n`);
    console.log(`pinned ${OCR_CORE_BUILD} fingerprints written`);
    return 0;
  }
  const pinned = JSON.parse(readFileSync(pinnedUrl, 'utf8')) as Pinned;
  let failed = false;
  for (const build of builds) {
    for (const date of Object.keys(FINGERPRINT_PAGES)) {
      const p = pinned.files[date];
      const f = await fingerprint(date, build);
      const imgs = f.images.map((h, i) => (h === p.images[i] ? 'same' : 'DIFFERENT'));
      const textSame = f.text === p.text;
      console.log(
        `${build.padEnd(16)} ${date} pages ${p.pages.join(',')}: images ${imgs.join(' ')}; text ${textSame ? 'same' : 'DIFFERENT'} ` +
          `(${f.text.slice(0, 12)}, pinned ${p.text.slice(0, 12)}); ${(f.ms / 1000).toFixed(1)} s`,
      );
      if (!textSame && build === OCR_CORE_BUILD) failed = true;
    }
  }
  console.log(failed ? `the job's build (${OCR_CORE_BUILD}) does NOT reproduce the pinned text on this machine` : `the job's build reproduces the pinned text`);
  return failed ? 1 : 0;
}

main().then((c) => process.exit(c), (e) => {
  console.error(e);
  process.exit(2);
});
