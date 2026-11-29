import { readFileSync, writeFileSync } from 'node:fs';
import { pdfMarkedTextWithStats, snapshotRefusal } from '../../../../scripts/lib/pdfMarkedText.js';
const [inp, out] = process.argv.slice(2);
const r: any = await pdfMarkedTextWithStats(new Uint8Array(readFileSync(inp)));
console.log('refusal:', snapshotRefusal?.(r) ?? null, 'keys', Object.keys(r));
writeFileSync(out, r.text);
