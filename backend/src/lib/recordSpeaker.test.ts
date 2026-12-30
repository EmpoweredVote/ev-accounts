import { describe, it, expect } from 'vitest';
import { createHeadingCheck } from './headingAttribution.js';
import { isRecordPage, recordAttribution } from './recordSpeaker.js';

const FILL = Array.from({ length: 40 }, (_, i) => `and this is line ${i} of a long speech that goes on for a while,`).join('\n');
const PAGE = `<html><body><pre>
[House]
  The SPEAKER pro tempore. The Chair recognizes the gentleman.
  Mr. RYAN. Madam Speaker, I rise today in outrage and sadness.
${FILL}
and the people of my State know that the election was fair and square.
  I include in the Record the following statement:

       The local club is outraged by the acts of the mob, and by the lies
     that were told about the election that he lost.

  Mrs. McCLELLAN. Mr. Speaker, that is the lie of the stolen vote, and
[[Page H4]]
we will say so every day.
${FILL}
  Mr. SMITH of New Jersey. Madam Speaker, I share some of the concerns
about the way it was run.
  Ms. BLUNT ROCHESTER. Mr. President, every vote was counted.
</pre></body></html>`;
const ask = (span: string, fullName: string, lastName: string) => recordAttribution(PAGE, span, { fullName, lastName });

describe('recordAttribution: the Record names the speaker once, where the turn opens', () => {
  it('ties words far below the label to that member', () => {
    expect(ask('know that the election was fair and square', 'Tim Ryan', 'Ryan')).toEqual({ ok: true, by: 'record' });
  });
  it('reads mixed-case prefixes and family names of two words', () => {
    expect(ask('that is the lie of the stolen vote', 'Jennifer McClellan', 'McClellan').ok).toBe(true);
    expect(ask('every vote was counted', 'Lisa Blunt Rochester', 'Rochester').ok).toBe(true);
  });
  it('refuses the words of another member', () => {
    expect(ask('that is the lie of the stolen vote', 'Tim Ryan', 'Ryan')).toMatchObject({ ok: false, why: 'the speaker is McCLELLAN' });
  });
  it('refuses a letter printed inside the turn', () => {
    expect(ask('that were told about the election that he lost', 'Tim Ryan', 'Ryan')).toMatchObject({ ok: false, why: expect.stringContaining('printed matter') });
  });
  it('refuses a label with a state: a namesake sits in the chamber', () => {
    expect(ask('I share some of the concerns', 'Christopher H. Smith', 'Smith')).toMatchObject({ ok: false, why: expect.stringContaining('namesake') });
  });
  it('refuses words that run over two turns, and words of the chair', () => {
    expect(ask('about the way it was run. Ms. BLUNT ROCHESTER. Mr. President, every vote', 'Lisa Blunt Rochester', 'Rochester').ok).toBe(false);
    expect(ask('The Chair recognizes the gentleman', 'Tim Ryan', 'Ryan').ok).toBe(false);
  });
});

describe('createHeadingCheck on a Record page', () => {
  const url = 'https://www.govinfo.gov/content/pkg/CREC-2021-01-19/html/CREC-2021-01-19-pt1-PgH46.htm';
  it('uses the speaker labels, and says no when the page cannot be fetched', async () => {
    const names = { fullName: 'Tim Ryan', lastName: 'Ryan' };
    expect(await createHeadingCheck(async () => PAGE)(url, 'know that the election was fair and square', PAGE, names)).toEqual({ ok: true, by: 'record' });
    expect((await createHeadingCheck(async () => { throw new Error('HTTP 503'); })(url, 'know that the election', PAGE, names)).ok).toBe(false);
  });
  it('is only for Record pages', () => {
    expect(isRecordPage(url)).toBe(true);
    expect(isRecordPage('https://example.com/?u=govinfo.gov/content/pkg/CREC-2021-01-19/html/CREC-2021-01-19-pt1-PgH46.htm')).toBe(false);
  });
});
