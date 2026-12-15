// OCR for scanned Monroe County minutes, inside the weekly job (Node on Render, no system binaries).
//
// Pages are rendered with pdfjs onto @napi-rs/canvas (both already dependencies) and read by tesseract.js (Tesseract
// compiled to WebAssembly). The English model is the npm package @tesseract.js-data/eng, read from node_modules:
// `langPath` is a local directory and `cacheMethod` is 'none', so nothing is downloaded or written at run time. If
// the model file is missing the worker fails to start; it never falls back to the CDN (tesseract.js only fetches
// when langPath is unset or a URL).
//
// The output is the same kind of text countyPdfText gives for a digital file: words become positioned runs
// (PdfTextItem, in PDF points) and go through the same layoutPages, pages joined with form feeds. So OCR text meets
// exactly the parser and checks that digital text meets. Nothing here corrects a word.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { PdfTextItem } from '../../pdfText.js';
import { layoutPages } from '../onboard/minutes.js';

/** Render resolution. 300 dpi is Tesseract's documented sweet spot; the copier scans are 200-300 dpi. */
export const OCR_DPI = 300;
/**
 * Page 1 carries the masthead in a small grey font. At 300 dpi 2025-01-14 read "Pater lversen"; at 600 dpi
 * "Peter Iversen" (measured 2026-12-11). A misread masthead fails the roster check, so the masthead box alone is
 * rendered again at this resolution and read on its own. Rendering the whole of page 1 at 600 dpi instead cost
 * about 500 MB more peak memory (1.4 GB against 0.85 GB, measured 2026-12-11), and the job runs on 2 GB. The
 * page-1 body is not read finer: on 2026-08-25 the attendance line "Liz Feitl" read "Feit!" at 300 dpi, "Feitl" at
 * 400 and "Feit]" at 450. One glyph flips with resolution, so no single resolution is right for every file; the
 * roster checks refuse the misread and the file stays an exception.
 */
export const OCR_MASTHEAD_DPI = 600;
/**
 * Where the member list sits on page 1, as shares of the page: the right third, below the top edge and above the
 * title (the title starts near 18% of the height; the last masthead line, "Kate Wiltz" or "Vacant", ends near 14%).
 */
export const MASTHEAD_BOX = { left: 0.64, top: 0.02, width: 0.36, height: 0.14 };
/**
 * The attendance list ("In Person — Liz Feitl"), as shares of page 1: full width, from just under the masthead to
 * half the page (the list and the staff list end near 40% on every scan seen). Only the part ATTENDANCE_BAND inside
 * its top and bottom edges is replaced.
 */
export const ATTENDANCE_BOX = { left: 0, top: 0.16, width: 1, height: 0.36 };
const ATTENDANCE_BAND = 0.02;
/**
 * Page segmentation: one uniform block, for whole pages and for the masthead box. It is the Tesseract library's own
 * default; it is set explicitly because switching to automatic segmentation after the masthead pass read "Iversen"
 * as "lversen" on later pages of 2026-08-25 (measured 2026-12-11).
 */
const PSM_SINGLE_BLOCK = '6';
/** A word this far (points) from every other word on its row is isolated: a speck, unless it reads confidently. */
const ISOLATED_PT = 144;
/** The model directory inside @tesseract.js-data/eng (integer LSTM "best", the one tesseract.js itself defaults to). */
export const OCR_MODEL = '4.0.0_best_int';

export interface OcrEngine {
  name: 'tesseract.js';
  version: string;
  core: string;
  model: string;
  dpi: number;
  mastheadDpi: number;
  /**
   * What drew the page images Tesseract read: the pdfjs version, the Node major version and the CPU architecture.
   * The same file can render to different pixels under another Node major or on another architecture (see
   * OCR_CORE_BUILD), and different pixels can read as different text, so this is recorded beside the engine.
   */
  render: string;
}

export interface OcrPage {
  page: number;
  words: number;
  /** Tesseract's mean word confidence for the page, 0-100. */
  meanConfidence: number;
  /** Words dropped as noise left of the page margin (wordsToItems). */
  droppedLeftOfMargin: number;
  /** Isolated specks dropped (wordsToItems). */
  droppedSpecks: number;
}

export interface OcrResult {
  /** Layout text, pages joined with form feeds, as countyPdfText. */
  text: string;
  pageCount: number;
  pages: OcrPage[];
  engine: OcrEngine;
  ms: number;
}

/** One OCR word in page pixels (y down), with the line it belongs to. */
export interface OcrWord {
  text: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  confidence: number;
  /** Index of the Tesseract line, unique within the page. */
  lineId: number;
}

const require = createRequire(import.meta.url);

/** The tesseract.js-core wasm builds this module can load (LSTM-only, as the job uses only the LSTM engine). */
export type CoreBuild = 'simd-lstm' | 'lstm' | 'relaxedsimd-lstm';
/**
 * The wasm build every OCR run loads, on every machine. tesseract.js on its own picks the build by CPU feature
 * (worker-script/node/getCore.js: relaxed SIMD when the runtime has it, else SIMD, else plain). The job names it
 * instead, so the build is the same everywhere and is recorded.
 *
 * Measured 2026-12-12 (PR #2195): the build is NOT what made Chris's Apple Silicon Mac read three scans differently.
 * `simd-lstm`, `relaxedsimd-lstm` and `lstm` gave byte-identical text on x86 here, on CI x86 and on CI ARM Linux. The
 * difference is in the page images, before Tesseract sees them:
 *   - Node major version. Under Node 26, which has `Float16Array`, pdfjs stores font glyph paths as Float16
 *     (`FeatureTest.isFloat16ArraySupported`). That moves pixels on scans that carry a copier's invisible text layer
 *     (2025-10-28, 2025-11-18). Deleting `globalThis.Float16Array` before loading pdfjs under Node 26 gives the
 *     Node 22 image again. Render runs Node 22 (`backend/.node-version`).
 *   - CPU architecture. 2025-01-14 (no text layer) renders differently on ARM than on x86 under both Node 22 and 26.
 * ARM Linux on Node 26 reproduced the Mac's three meetings exactly. Speed: simd-lstm and relaxedsimd-lstm both take
 * about 3.1 s a page on x86; plain lstm about 9 s.
 */
export const OCR_CORE_BUILD: CoreBuild = 'simd-lstm';

/**
 * The engine as recorded on every OCR text copy. `core` names the tesseract.js-core version and the wasm build the
 * worker loaded (`OCR_CORE_BUILD`, never detected per machine); `render` names what drew the page images.
 */
export function ocrEngine(build: string = OCR_CORE_BUILD): OcrEngine {
  const v = (p: string) => (require(p) as { version: string }).version;
  return {
    name: 'tesseract.js', version: v('tesseract.js/package.json'), core: `${v('tesseract.js-core/package.json')} ${build}`, model: `eng ${OCR_MODEL}`,
    dpi: OCR_DPI, mastheadDpi: OCR_MASTHEAD_DPI,
    render: `pdfjs ${v('pdfjs-dist/package.json')}, node ${process.versions.node.split('.')[0]}, ${process.arch}`,
  };
}

/**
 * Which build tesseract.js would pick by itself on this machine (the test getCore.js makes). Not used to choose the
 * build any more; kept so a run can report what auto-detection would have done.
 */
export async function detectedCoreBuild(): Promise<string> {
  const req = createRequire(require.resolve('tesseract.js/package.json'));
  const { simd, relaxedSimd } = req('wasm-feature-detect') as { simd(): Promise<boolean>; relaxedSimd(): Promise<boolean> };
  if (await relaxedSimd()) return 'relaxedsimd-lstm';
  if (await simd()) return 'simd-lstm';
  return 'lstm';
}

/**
 * A worker script for tesseract.js that loads one named core build instead of detecting one. It is the package's own
 * node worker (worker-script/node/index.js) with `getCore` replaced, passed as a `data:` URL so nothing is written to
 * disk and the compiled job and tsx load it the same way. Every `require` resolves from the package's own directory.
 */
export function ocrWorkerUrl(build: CoreBuild): URL {
  const script = require.resolve('tesseract.js/src/worker-script/node/index.js');
  const core = require.resolve(`tesseract.js-core/tesseract-core-${build}`);
  const code = [
    `import { createRequire } from 'node:module';`,
    `const require = createRequire(${JSON.stringify(script)});`,
    `const { parentPort } = require('worker_threads');`,
    `const worker = require('..');`,
    `const core = require(${JSON.stringify(core)});`,
    `worker.setAdapter({ getCore: async () => core, gunzip: require('./gunzip'), fetch: globalThis.fetch, ...require('./cache') });`,
    `parentPort.on('message', (packet) => worker.dispatchHandlers(packet, (obj) => parentPort.postMessage(obj)));`,
  ].join('\n');
  return new URL(`data:text/javascript,${encodeURIComponent(code)}`);
}

/** The local model directory. Throws when the package is not installed, so a missing model is loud. */
export function modelDir(): string {
  return join(dirname(require.resolve('@tesseract.js-data/eng/package.json')), OCR_MODEL);
}

/**
 * pdfjs's own WebAssembly decoders (JBIG2, which also decodes CCITT fax images, and OpenJPEG), as a directory path with
 * a trailing slash. Without it pdfjs 6 cannot decode a 1-bit fax-compressed scan and draws the page WHITE, with no
 * error at the default verbosity: OCR then reads zero words and the file looks empty. Measured 2026-12-13 on five
 * Ellettsville IN minutes (Epson "CCITTFaxDecode" scans, 2024): blank before, read after. A file:// URL does not load in
 * Node ("Unable to load wasm data"); a plain path does.
 */
export function pdfjsWasmDir(): string {
  return `${join(dirname(require.resolve('pdfjs-dist/package.json')), 'wasm')}/`;
}

/** A word that is only scanner-edge noise: Tesseract reads the dark edge of a copier page as "|". */
const EDGE_NOISE = /^[|¦]+$/;
/** How far left of the page's margin a word may start and still count as at the margin (points). */
const MARGIN_SLACK_PT = 6;
/** Rows that must start in a column for it to be the margin. */
const MARGIN_MIN_ROWS = 3;

/**
 * OCR words of one page to positioned runs, in PDF points with y up (as pdfjs gives them), with the page's text
 * margin moved to x = 0.
 *
 * - Rows: Tesseract can split one printed row into two lines (a name and its vote, far apart), whose boxes differ by
 *   a pixel or two, and layoutPages joins runs whose y differ by under 2 points. So lines are grouped into rows by
 *   vertical overlap, and every word of a row gets the row's y.
 * - Margin: layoutPages measures columns from the leftmost run of the whole document, and the parser finds headings
 *   ("3.  ADOPTION OF AGENDA") and roll-call lines by their column. On a scan the leftmost run is often edge noise
 *   ("|") and the page sits a little differently on each sheet, so every line would shift. Each page's margin is the
 *   leftmost column (3-point bins) that at least MARGIN_MIN_ROWS rows start in. Not the most common start: on
 *   2026-08-25 page 2 most rows are indented, and the most common start dropped "4.", "5." and the movers' names.
 *   A word within MARGIN_SLACK_PT left of the margin is placed at it. A word further left that has no letter or
 *   digit is noise and dropped; one that has a letter or digit is KEPT where it is, so it shifts the page's columns
 *   and the page fails the parser's checks instead of losing a word silently.
 */
export function wordsToItems(
  words: OcrWord[],
  page: number,
  scale: number,
  pageHeightPt: number,
): { items: PdfTextItem[]; droppedLeftOfMargin: string[]; droppedSpecks: string[]; marginPt: number } {
  const lines = new Map<number, OcrWord[]>();
  for (const w of words) {
    if (!w.text.trim() || EDGE_NOISE.test(w.text.trim())) continue;
    const l = lines.get(w.lineId) ?? [];
    l.push(w);
    lines.set(w.lineId, l);
  }
  const boxes = [...lines.values()].map((ws) => ({
    ws,
    top: Math.min(...ws.map((w) => w.y0)),
    bottom: Math.max(...ws.map((w) => w.y1)),
  }));
  boxes.sort((a, b) => (a.top + a.bottom) / 2 - (b.top + b.bottom) / 2);
  const rows: { top: number; bottom: number; ws: OcrWord[] }[] = [];
  for (const b of boxes) {
    const row = rows.at(-1);
    const mid = (b.top + b.bottom) / 2;
    const rowMid = row ? (row.top + row.bottom) / 2 : 0;
    // Same row: each box's middle falls inside the other box.
    if (row && mid > row.top && mid < row.bottom && rowMid > b.top && rowMid < b.bottom) {
      row.ws.push(...b.ws);
      row.top = Math.min(row.top, b.top);
      row.bottom = Math.max(row.bottom, b.bottom);
    } else rows.push({ top: b.top, bottom: b.bottom, ws: [...b.ws] });
  }
  // The margin: the leftmost 3-point bin of row starts holding MARGIN_MIN_ROWS rows (else the most used bin).
  const starts = rows.map((r) => Math.min(...r.ws.map((w) => w.x0)) / scale);
  const bins = new Map<number, number[]>();
  for (const x of starts) bins.set(Math.round(x / 3), [...(bins.get(Math.round(x / 3)) ?? []), x]);
  const byX = [...bins.entries()].sort((a, b) => a[0] - b[0]).map(([, xs]) => xs);
  const best = byX.find((xs) => xs.length >= MARGIN_MIN_ROWS) ?? [...byX].sort((a, b) => b.length - a.length)[0] ?? [0];
  const marginPt = Math.min(...best);
  const items: PdfTextItem[] = [];
  const droppedLeftOfMargin: string[] = [];
  const droppedSpecks: string[] = [];
  for (const r of rows) {
    const y = pageHeightPt - (r.top + r.bottom) / 2 / scale;
    // Specks: a word that is only punctuation, a one- or two-character word Tesseract is unsure of, or a lone stroke, lying far from
    // every word on its row that is not itself speck-shaped (2026-08-25 page 1: "Unanimous" followed, 5 inches on,
    // by ";" and "f"). Distance is measured to the other words only, so two specks near each other cannot keep each
    // other.
    // A lone vertical stroke ("I", "i", "l", "1") far from the text is the binding or a fold, read as a letter at any
    // confidence (2026-08-11: "Deckard   Yes" followed, 5 inches on, by "I"; 2026-01-13: "i").
    const speckShaped = (w: OcrWord) => !/[A-Za-z0-9]/.test(w.text) || (w.confidence < 30 && w.text.length <= 2) || /^[Iil1]$/.test(w.text);
    const solid = r.ws.filter((o) => !speckShaped(o));
    for (const w of r.ws) {
      const gap = Math.min(Infinity, ...solid.filter((o) => o !== w).map((o) => Math.max(o.x0 - w.x1, w.x0 - o.x1) / scale));
      if (speckShaped(w) && gap > ISOLATED_PT) {
        droppedSpecks.push(w.text);
        continue;
      }
      const x = w.x0 / scale - marginPt;
      if (x < -MARGIN_SLACK_PT && !/[A-Za-z0-9]/.test(w.text)) {
        droppedLeftOfMargin.push(w.text);
        continue;
      }
      items.push({ page, x: x < -MARGIN_SLACK_PT ? x : Math.max(x, 0), y, w: (w.x1 - w.x0) / scale, str: w.text, dir: 0 });
    }
  }
  return { items, droppedLeftOfMargin, droppedSpecks, marginPt };
}

/**
 * Layout text from positioned runs, pages joined with form feeds (countyPdfText's shape). Each page is laid out on
 * its own: layoutPages measures columns from the leftmost run it is given, and one stray word kept left of one
 * page's margin shifted every page of 2026-08-25 by 66 columns when the document was laid out as a whole.
 */
export function ocrLayoutText(items: PdfTextItem[], pageCount: number): string {
  return Array.from({ length: pageCount }, (_, i) => {
    const lines = layoutPages(items.filter((it) => it.page === i + 1)).flatMap((p) => p.lines);
    return `${lines.join('\n')}\n\f`;
  }).join('');
}

interface TessWord { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }
interface TessBlock { paragraphs: { lines: { words: TessWord[] }[] }[] }

/** OCR every page of a PDF. One worker for the whole file, terminated at the end. */
type Canvas = { width: number; height: number; toBuffer(t: string): Buffer };
type CanvasAndContext = { canvas: Canvas; context: unknown };
type CanvasFactory = { create(w: number, h: number): CanvasAndContext; reset(c: CanvasAndContext, w: number, h: number): void };

export async function ocrPdf(
  bytes: Uint8Array,
  opts: {
    dpi?: number;
    mastheadDpi?: number;
    onlyPages?: number[];
    onPage?: (p: OcrPage) => void;
    /** Tests only: another model directory, to show a missing model fails instead of downloading one. */
    modelPath?: string;
    /** Measurement only: another core build (the job always uses OCR_CORE_BUILD). */
    build?: CoreBuild;
    /** Diagnostics only: every image handed to Tesseract (the page at `dpi`, then page 1's fine-pass crops). */
    onImage?: (img: { page: number; part: 'page' | 'fine'; png: Buffer }) => void;
  } = {},
): Promise<OcrResult> {
  const started = Date.now();
  const dpi = opts.dpi ?? OCR_DPI;
  const mdpi = opts.mastheadDpi ?? OCR_MASTHEAD_DPI;
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { createWorker } = await import('tesseract.js');
  const langPath = opts.modelPath ?? modelDir();
  // A missing model must fail here. tesseract.js reports it from its worker thread as an uncaught exception and
  // createWorker never settles (measured 2026-12-11): the job would hang or die instead of raising an error.
  if (!existsSync(join(langPath, 'eng.traineddata.gz'))) throw new Error(`OCR model missing: ${join(langPath, 'eng.traineddata.gz')}`);
  const build = opts.build ?? OCR_CORE_BUILD;
  const worker = await createWorker('eng', 1, { langPath, cacheMethod: 'none', gzip: true, workerPath: ocrWorkerUrl(build) as never });
  await worker.setParameters({ tessedit_pageseg_mode: PSM_SINGLE_BLOCK as never });
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0, wasmUrl: pdfjsWasmDir() });
  const items: PdfTextItem[] = [];
  const pages: OcrPage[] = [];
  let pageCount: number;
  let lineId = 0;
  const collect = (blocks: TessBlock[] | null): OcrWord[] => {
    const out: OcrWord[] = [];
    for (const b of blocks ?? []) {
      for (const p of b.paragraphs) {
        for (const l of p.lines) {
          for (const w of l.words) out.push({ text: w.text, confidence: w.confidence, lineId, ...w.bbox });
          lineId++;
        }
      }
    }
    return out;
  };
  try {
    const doc = await task.promise;
    pageCount = doc.numPages;
    const factory = (doc as unknown as { canvasFactory: CanvasFactory }).canvasFactory;
    // One canvas for every page, resized only when a page's size differs: a new canvas per page grew the process by
    // about 70 MB a page (measured 2026-12-11 on the 59-page 2026-08-11 file).
    let sheet: CanvasAndContext | null = null;
    for (let n = 1; n <= pageCount; n++) {
      if (opts.onlyPages && !opts.onlyPages.includes(n)) continue;
      const page = await doc.getPage(n);
      const scale = dpi / 72;
      const vp = page.getViewport({ scale });
      const w = Math.ceil(vp.width);
      const h = Math.ceil(vp.height);
      if (!sheet) sheet = factory.create(w, h);
      else if (sheet.canvas.width !== w || sheet.canvas.height !== h) factory.reset(sheet, w, h);
      await page.render({ canvas: sheet.canvas, canvasContext: sheet.context, viewport: vp } as never).promise;
      const png = sheet.canvas.toBuffer('image/png');
      opts.onImage?.({ page: n, part: 'page', png });
      lineId = 0;
      const { data } = await worker.recognize(png, {}, { blocks: true, text: false });
      let words = collect(data.blocks as TessBlock[] | null);
      if (n === 1) {
        // Fine passes on page 1. The masthead: page-wide segmentation runs the small grey member list into the address
        // block and the seal ("David G. Henry" read "Cie", "Kate Wiltz" "WA" on 2026-08-25). The attendance list: at
        // 300 dpi "Liz Feitl" read "Liz Feit!" on 13 of 28 scans (measured 2026-12-11), which fails the member count
        // of every roll call in the file. Each box is rendered alone at OCR_MASTHEAD_DPI on a small canvas, read as
        // one block, and its words replace the page-wide words there, scaled back to the page's pixels.
        const finePass = async (r: { left: number; top: number; width: number; height: number }, band: number, by: 'word' | 'line') => {
          const k = mdpi / (scale * 72);
          const box = { left: Math.round(r.left * w), top: Math.round(r.top * h), width: Math.round(r.width * w), height: Math.round(r.height * h) };
          const mvp = page.getViewport({ scale: mdpi / 72 });
          const crop = factory.create(Math.round(box.width * k), Math.round(box.height * k));
          await page.render({
            canvas: crop.canvas, canvasContext: crop.context, viewport: mvp, transform: [1, 0, 0, 1, -box.left * k, -box.top * k],
          } as never).promise;
          const cropPng = crop.canvas.toBuffer('image/png');
          opts.onImage?.({ page: n, part: 'fine', png: cropPng });
          factory.reset(crop, 1, 1);
          const read = await worker.recognize(cropPng, {}, { blocks: true, text: false });
          // Only the inner part of the box is replaced (`band`, a share of the page height, off its top and bottom):
          // a line the crop cuts through at its edge reads as garbage. The test is per Tesseract line, by the line's
          // middle: tested per word, a title line at the edge came out twice ("COUNTY COUNTY COUNCIL COUNCIL").
          const top = box.top + band * h;
          const bottom = box.top + box.height - band * h;
          const linesInside = (ws: OcrWord[]) => {
            const mid = new Map<number, { cx: number; cy: number; n: number }>();
            for (const x of ws) {
              const m = mid.get(x.lineId) ?? { cx: 0, cy: 0, n: 0 };
              m.cx += (x.x0 + x.x1) / 2;
              m.cy += (x.y0 + x.y1) / 2;
              m.n++;
              mid.set(x.lineId, m);
            }
            const ids = new Set<number>();
            for (const [id, m] of mid) {
              const cx = m.cx / m.n;
              const cy = m.cy / m.n;
              if (cx >= box.left && cx <= box.left + box.width && cy >= top && cy <= bottom) ids.add(id);
            }
            return ids;
          };
          const back = collect(read.data.blocks as TessBlock[] | null).map((x) => ({
            ...x, x0: x.x0 / k + box.left, x1: x.x1 / k + box.left, y0: x.y0 / k + box.top, y1: x.y1 / k + box.top,
          }));
          if (by === 'word') {
            // The masthead: page-wide lines there run from the seal across into the member list, so their middle
            // lies outside the box. Replace word by word.
            const inside = (x: OcrWord) => {
              const cx = (x.x0 + x.x1) / 2;
              const cy = (x.y0 + x.y1) / 2;
              return cx >= box.left && cx <= box.left + box.width && cy >= top && cy <= bottom;
            };
            words = [...words.filter((x) => !inside(x)), ...back.filter(inside)];
            return;
          }
          const replaced = linesInside(words);
          const taken = linesInside(back);
          words = [...words.filter((x) => !replaced.has(x.lineId)), ...back.filter((x) => taken.has(x.lineId))];
        };
        await finePass(MASTHEAD_BOX, 0, 'word');
        await finePass(ATTENDANCE_BOX, ATTENDANCE_BAND, 'line');
      }
      page.cleanup();
      const laid = wordsToItems(words, n, scale, vp.height / scale);
      items.push(...laid.items);
      const conf = words.length ? words.reduce((a, x) => a + x.confidence, 0) / words.length : 0;
      const rec: OcrPage = {
        page: n, words: words.length, meanConfidence: Math.round(conf * 10) / 10, droppedLeftOfMargin: laid.droppedLeftOfMargin.length,
        droppedSpecks: laid.droppedSpecks.length,
      };
      pages.push(rec);
      opts.onPage?.(rec);
    }
  } finally {
    await task.destroy();
    await worker.terminate();
  }
  return { text: ocrLayoutText(items, pageCount), pageCount, pages, engine: ocrEngine(build), ms: Date.now() - started };
}
