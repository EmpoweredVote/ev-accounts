/**
 * Save the verifier's own reading of a batch's PDF sources, so that evidence is cut from the text the verifier checks.
 *   npx tsx --env-file=.env scripts/stage5/verifier-pages.ts <batch dir> [host, default billstatus.ls.state.ms.us]
 *
 * WHY (fossil-fuels step 36, 2026-12-27). build_evidence.py reads a PDF with pdftotext, the verifier with its own reader.
 * On a Mississippi bill the two put the printed line numbers in different places ("1 AN ACT TO AMEND ..." against
 * "AN ACT TO AMEND ... 1 CODE OF 1972"), so a snippet from the first page, where the sponsor's name is, matched nowhere:
 * three people came back RE-RESEARCH with verified=0 although every word was on the page.
 *
 * Run it when step 12 says RE-RESEARCH on a PDF whose words are on the page. Then rebuild the evidence from the saved pages and
 * go on from step 5: build_evidence.py <the arguments run_recipe.py printed> --from-pre, then run_recipe.py <batch> --from 5.
 * It reads the PDFs of ONE host cited in research.csv and rewrites pages/<sha1>.txt; the pdftotext copy stays beside it as .pdftotext.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createVerificationFetchSession } from '../../src/lib/verificationFetch.js';

const [dir, host = 'billstatus.ls.state.ms.us'] = process.argv.slice(2);
if (!dir) { console.error('usage: verifier-pages.ts <batch dir> [host]'); process.exit(2); }
const urls = [...new Set(readFileSync(`${dir}/research.csv`, 'utf8').match(/https?:\/\/[^\s",;|]+?\.pdf/gi) ?? [])].filter((u) => new URL(u).host === host);
if (!urls.length) { console.error(`no PDF of ${host} in ${dir}/research.csv: nothing done`); process.exit(1); }
const session = createVerificationFetchSession();
mkdirSync(`${dir}/pages`, { recursive: true });
let bad = 0;
for (const u of urls) {
  const f = `${dir}/pages/${createHash('sha1').update(u).digest('hex')}.txt`;
  try {
    const t = (await session.fetch(u)).replace(/\s+/g, ' ').trim();
    if (t.length < 500) throw new Error(`only ${t.length} characters`);
    if (existsSync(f) && !existsSync(`${f}.pdftotext`)) copyFileSync(f, `${f}.pdftotext`);
    writeFileSync(f, t);
    console.log(`${u} ${t.length}`);
  } catch (e) { bad++; console.error(`NOT READ ${u}: ${(e as Error).message}`); }
}
await session.close();
process.exit(bad ? 1 : 0);
