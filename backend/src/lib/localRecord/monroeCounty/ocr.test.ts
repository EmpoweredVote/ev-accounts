// OCR layout (words to the parser's text) and the OCR engine itself on one real scan.
//
// The unit tests build Tesseract-shaped words by hand. Each layout rule has a control that changes one thing and
// shows the text the parser would see changing with it. The last block runs the real engine (tesseract.js, model
// from node_modules) on the smallest real scan, 2025-08-26 (2 pages), and pins its output: the same bytes must give
// the same text, or a stored exception's detail would change every week.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCountyMinutes } from './minutes.js';
import { OCR_CORE_BUILD, modelDir, ocrEngine, ocrLayoutText, ocrPdf, ocrWorkerUrl, wordsToItems, type OcrWord } from './ocr.js';

const SCALE = 300 / 72;
const H = 792;
/** A word at (x, y) in points on a letter page, as Tesseract gives it in 300 dpi pixels. */
let nextLine = 0;
function word(text: string, xPt: number, yPt: number, opts: { line?: number; conf?: number; dy?: number } = {}): OcrWord {
  const w = text.length * 5.5;
  const top = (yPt + (opts.dy ?? 0)) * SCALE;
  return { text, x0: xPt * SCALE, x1: (xPt + w) * SCALE, y0: top, y1: top + 10 * SCALE, confidence: opts.conf ?? 95, lineId: opts.line ?? nextLine++ };
}
/** One printed row of words on its own Tesseract line. */
const row = (y: number, ...parts: [string, number][]) => {
  const id = nextLine++;
  return parts.map(([t, x]) => word(t, x, y, { line: id }));
};
const text = (words: OcrWord[]) => ocrLayoutText(wordsToItems(words, 1, SCALE, H).items, 1).replace(/\n\f$/, '');

describe('wordsToItems + ocrLayoutText', () => {
  // Three rows at the margin (x = 72) make it the margin.
  const body = [...row(100, ['Members', 72]), ...row(120, ['1.', 72], ['CALL', 108], ['TO', 140], ['ORDER', 160]), ...row(140, ['Shell', 72], ['called', 102], ['the', 140], ['Roll.', 162])];

  it('puts a name and its vote on one line when Tesseract splits them into two lines a pixel apart', () => {
    const words = [...body, word('Crossley', 72, 160, { line: 900 }), word('Yes', 160, 160, { line: 901, dy: 0.4 })];
    const t = text(words);
    expect(t.split('\n')).toContain('Crossley        Yes');
    // Control: the same two words five points apart are two rows, so the roll call would break.
    const apart = [...body, word('Crossley', 72, 160, { line: 900 }), word('Yes', 160, 160, { line: 901, dy: 12 })];
    expect(text(apart).split('\n')).not.toContain('Crossley        Yes');
  });

  it('drops an edge mark left of the margin: the text is exactly the text without it', () => {
    const clean = text(body);
    expect(clean.split('\n')[1]).toMatch(/^1\.\s+CALL\s+TO\s+ORDER$/);
    expect(text([...body, word('|', 10, 120)])).toBe(clean);
    expect(text([...body, word('¦', 10, 120)])).toBe(clean);
    // A bar inside a row (a fold or the binding showing through) is dropped too: no minutes print "|". The margin
    // and speck rules cannot reach this one; only the bar rule does.
    const roll = [...body, ...row(160, ['Crossley', 72], ['Yes', 160])];
    expect(text([...roll, word('|', 130, 160, { line: roll[roll.length - 1].lineId })])).toBe(text(roll));
    // Control: the same mark read as "l" (a letter) is kept, so every row moves right of it.
    const kept = text([...body, word('l', 10, 120)]);
    expect(kept).not.toBe(clean);
    expect(kept.split('\n')[0].startsWith('Members')).toBe(false);
  });

  it('takes the leftmost column three rows start in, not the most common one (2026-08-25 page 2)', () => {
    // Five indented rows outnumber the rows at the margin. A separator with no letter or digit sits at the margin;
    // it is dropped only if it lies left of the margin, so it shows which column was taken. (A separator alone on its
    // row is dropped either way, as a speck.)
    const indented = [100, 120, 140, 160, 180].flatMap((y) => row(y, ['Request', 108], ['text', 150]));
    const atMargin = [...row(200, ['4.', 72], ['PUBLIC', 108]), ...row(220, ['Hawk', 72], ['moved', 100]), ...row(240, ['Iversen', 72], ['seconded.', 115])];
    const sep = row(260, ['•', 72], ['Item', 84]);
    expect(wordsToItems([...indented, ...atMargin, ...sep], 1, SCALE, H).marginPt).toBe(72);
    expect(text([...indented, ...atMargin, ...sep])).toContain('•');
    // Control: with only two rows starting at x = 72 ("4. PUBLIC" and the separator's own row) the indented column
    // is the margin, and the separator is dropped.
    const two = [...indented, ...atMargin.slice(0, 2), ...sep];
    expect(wordsToItems(two, 1, SCALE, H).marginPt).toBe(108);
    expect(text(two)).not.toContain('•');
    // A word with a letter or digit left of the margin is never dropped: "4." survives either way.
    expect(text(two)).toMatch(/^4\.\s+PUBLIC$/m);
  });

  it('drops an isolated speck, but not an isolated word Tesseract reads with confidence', () => {
    const speck = row(160, ['Motion', 72], ['passed;', 108], ['7-0;', 150], ['Unanimous', 175]);
    const clean = text([...body, ...speck]);
    expect(clean).toMatch(/^Motion\s+passed;\s+7-0;\s+Unanimous$/m);
    expect(text([...body, ...speck, word(';', 450, 160, { line: speck[0].lineId, conf: 82 }), word('f', 540, 160, { line: speck[0].lineId, conf: 10 })])).toBe(clean);
    // Two specks close together are still specks: each is measured to the words of the line, not to the other.
    expect(text([...body, ...speck, word(';', 450, 160, { line: speck[0].lineId, conf: 82 }), word('f', 470, 160, { line: speck[0].lineId, conf: 10 })])).toBe(clean);
    // A lone stroke far out on the row is the binding read as a letter, at any confidence (2026-08-11 "I").
    const roll = [...body, ...row(180, ['Deckard', 72], ['Yes', 160])];
    expect(text([...roll, word('I', 520, 180, { line: roll[roll.length - 1].lineId, conf: 91 })])).toBe(text(roll));
    expect(text([...roll, word('I', 520, 180, { line: roll[roll.length - 1].lineId, conf: 91 })])).not.toMatch(/Yes\s+I$/m);
    expect(text([...roll, word('i', 520, 180, { line: roll[roll.length - 1].lineId, conf: 88 })])).toBe(text(roll));
    // Control: the same "I" next to the words is kept (a word, not a speck).
    expect(text([...roll, word('I', 190, 180, { line: roll[roll.length - 1].lineId, conf: 91 })])).toMatch(/Yes\s+I$/m);
    // Control: a confident isolated word is kept, so the line no longer reads as a result line.
    const kept = text([...body, ...speck, word('fee', 540, 160, { line: speck[0].lineId, conf: 90 })]);
    expect(kept.split('\n').find((l) => l.startsWith('Motion'))).toMatch(/fee$/);
  });

  it('lays out each page on its own: a stray word on page 2 does not move page 1', () => {
    const p1 = wordsToItems(body, 1, SCALE, H).items;
    const p2 = wordsToItems([...body, word('X', 5, 300)], 2, SCALE, H).items;
    const alone = ocrLayoutText(p1, 1).split('\f')[0];
    const two = ocrLayoutText([...p1, ...p2], 2).split('\f')[0];
    expect(two).toBe(alone);
    // Control: laid out as one page, the stray word (kept: it is a letter) moves page 1's rows right.
    const merged = ocrLayoutText([...p1, ...wordsToItems([...body, word('X', 5, 300)], 2, SCALE, H).items.map((i) => ({ ...i, page: 1 }))], 1).split('\f')[0];
    expect(merged).not.toBe(alone);
  });
});

// Cross-machine determinism (2026-12-12). Chris's Apple Silicon Mac on Node 26 read three scans differently from x86
// Linux on Node 22. The cause was the page images (pdfjs under Node 26, and ARM), not the wasm build: see
// OCR_CORE_BUILD. These pages are pinned byte for byte from x86 Linux on Node 22, the machine Render runs, and CI's
// backend job (x86 Linux, Node 22) runs them on every push. A different text here means this machine's OCR is not the
// one the expected summary was made with: scripts/local-record/ocr-fingerprint.ts says whether the page images or the
// engine differ.
describe('OCR gives the pinned text on this machine (2025-10-14, pages 1, 3 and 4)', () => {
  const scan = new URL('./__fixtures__/scans/2025-10-14.pdf', import.meta.url);
  const pinned = readFileSync(new URL('./__fixtures__/ocr/2025-10-14-pages-1-3-4.txt', import.meta.url), 'utf8');

  it('the job names one wasm build (simd-lstm) instead of letting tesseract.js detect one per machine', () => {
    expect(OCR_CORE_BUILD).toBe('simd-lstm');
  });

  it('reads the pinned text byte for byte, with the forced build', async () => {
    const r = await ocrPdf(new Uint8Array(readFileSync(scan)), { onlyPages: [1, 3, 4] });
    expect(r.engine.core).toBe(`7.0.0 ${OCR_CORE_BUILD}`);
    expect(r.text).toBe(pinned);
    // The pages hold what the hand count says: the masthead names and the item 8 and 9 roll calls.
    expect(r.text).toContain('Peter lversen');
    expect(r.text.match(/called the Roll/g)?.length).toBe(3);
  }, 120_000);

  it('the worker really runs the build it is given (a build missing from the package fails, not falls back)', () => {
    expect(() => ocrWorkerUrl('no-such-build' as never)).toThrow(/Cannot find module/);
    const code = decodeURIComponent(ocrWorkerUrl('simd-lstm').href.slice('data:text/javascript,'.length));
    expect(code).toContain('tesseract-core-simd-lstm');
    expect(code).not.toContain('relaxedsimd');
  });
});

describe('the OCR engine on a real scan (2025-08-26, 2 pages)', () => {
  const scan = new URL('./__fixtures__/scans/2025-08-26.pdf', import.meta.url);
  const pinned = readFileSync(new URL('./__fixtures__/ocr/2025-08-26.txt', import.meta.url), 'utf8');

  it('reads its model from node_modules, never the network', () => {
    expect(existsSync(`${modelDir()}/eng.traineddata.gz`)).toBe(true);
    expect(ocrEngine()).toMatchObject({ name: 'tesseract.js', model: 'eng 4.0.0_best_int', dpi: 300, mastheadDpi: 600 });
    expect(ocrEngine().render).toBe(`pdfjs 6.5.438, node ${process.versions.node.split('.')[0]}, ${process.arch}`);
  });

  it('refuses to start when the model directory is missing (no fallback download)', async () => {
    await expect(ocrPdf(new Uint8Array(readFileSync(scan)), { modelPath: '/nonexistent/model-dir' })).rejects.toThrow(/OCR model missing/);
  }, 60_000);

  it('gives the pinned text for the same bytes, and the text reads as the special meeting', async () => {
    const r = await ocrPdf(new Uint8Array(readFileSync(scan)));
    expect(r.pageCount).toBe(2);
    expect(r.text).toBe(pinned);
    const p = parseCountyMinutes(r.text);
    expect(p.meetingDate).toBe('2025-08-26');
    expect(p.masthead.map((m) => m.surname)).toEqual(['Crossley', 'Iversen', 'Deckard', 'Feitl', 'Hawk', 'Henry', 'Wiltz']);
    expect(p.rollCalls).toEqual([]);
  }, 120_000);
});
