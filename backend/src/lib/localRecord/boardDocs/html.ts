// BoardDocs HTML to lines of text. Minutes are pasted from a word processor: every paragraph is a <p> or <div>
// wrapped in many <span>s, with &nbsp; and curly quotes. One block element becomes one line; spaces are collapsed.
import * as cheerio from 'cheerio';

const BLOCKS = 'p,div,li,tr,h1,h2,h3,h4,h5,h6,dt,dd,table,ul,ol,blockquote';

/** The visible text of an HTML fragment, one line per block element, without empty lines. */
export function htmlLines(html: string): string[] {
  const $ = cheerio.load(html, null, false);
  $('script,style').remove();
  $('br').replaceWith('\n');
  $(BLOCKS).each((_, el) => {
    $(el).prepend('\n').append('\n');
  });
  return $.root()
    .text()
    .split('\n')
    .map((l) => l.replace(/[\s\u00a0]+/g, ' ').trim())
    .filter((l) => l !== '');
}
