// Fetch a page through the SAME fetch ladder the verifier uses, cache its text, and grep it.
// Usage: npx tsx .../_tools/page.ts <url> [regex ...]
//   prints length + every sentence-ish window (±300 chars) around each regex hit.
import 'dotenv/config';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createVerificationFetchSession } from '../../../../src/lib/verificationFetch.js';
import { createPageFetcher } from '../../../../src/lib/researchVerifier.js';

const [url, ...pats] = process.argv.slice(2);
const dir = new URL('../_cache/', import.meta.url);
mkdirSync(dir, { recursive: true });
const file = new URL(createHash('sha1').update(url).digest('hex').slice(0, 12) + '.txt', dir);
let text: string;
if (existsSync(file)) text = readFileSync(file, 'utf8');
else {
  const f = createPageFetcher(createVerificationFetchSession().fetch);
  const r: any = await f(url);
  text = r.text ?? '';
  writeFileSync(file, text);
  console.log(`fetched ok=${r.ok} status=${r.status ?? ''}`);
}
console.log(`${url}\nlen=${text.length} cache=${file.pathname}`);
if (!pats.length) console.log(text.slice(0, 1500));
for (const p of pats) {
  const re = new RegExp(p, 'gi');
  let m; let n = 0;
  while ((m = re.exec(text)) && n < 8) {
    n++;
    console.log(`--- /${p}/ @${m.index}\n${text.slice(Math.max(0, m.index - 350), m.index + 450)}`);
  }
  if (!n) console.log(`--- /${p}/ NO HIT`);
}
