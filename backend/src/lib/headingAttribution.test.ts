import { describe, it, expect } from 'vitest';
import { formAttribution, headingAttribution, createHeadingCheck } from './headingAttribution.js';
import { verifyEvidence, checkNameProximity, matchSnippet } from './researchVerifier.js';

const QUOTE = 'I believe we need more permanent supportive housing in every part of this city, because people cannot get well while they are sleeping outside, and shelter alone will not end that';
const FAR = `<p>${'We should repair the roads and keep the parks open. '.repeat(20)}</p>`;
const Q = '<p><strong>What would you do about homelessness?</strong></p>';
const jane = { fullName: 'Jane Q. Doe', lastName: 'Doe' };
const bob = { fullName: 'Bob Rival', lastName: 'Rival' };
const page = (body: string) => `<html><body><nav><a>News</a></nav>${body}</body></html>`;
const says = (html: string, who = jane) => headingAttribution(html, QUOTE, who);

describe('headingAttribution: a one-person page', () => {
  const html = page(`<h1>Candidate Q&A: City Council District 4 — Jane Doe</h1><p>by Sam Writer</p>${Q}${FAR}<p>${QUOTE}.</p>`);
  it('accepts the person the title names, for an answer to a printed question', () => {
    expect(says(html)).toEqual({ ok: true, by: 'title' });
  });
  it('the old test alone fails this page (the reason this check exists)', () => {
    const text = html.replace(/<[^>]+>/g, ' ');
    const m = matchSnippet(QUOTE, text);
    expect(m.verdict).toBe('verified');
    expect(checkNameProximity({ ...jane, fullName: 'Jane Doe', pageText: text, matchOffsetInNormalized: (m as any).matchOffset }).verdict).toBe('name_not_present');
  });
  it('refuses a person the title does not name', () => {
    expect(says(html, bob).ok).toBe(false);
  });
  it('refuses a namesake by surname only', () => {
    expect(says(html, { fullName: 'John Doe', lastName: 'Doe' }).ok).toBe(false);
  });
  it('refuses with no printed question: a report about the person is not their words', () => {
    expect(says(html.replace(Q, ''))).toMatchObject({ ok: false, why: expect.stringContaining('not an answer') });
  });
  it.each([
    ['Five questions about Jane Doe', 'about the person'],
    ['Jane Doe vs. Bob Rival: the debate', 'another name'],
    ['Q&A: Bob Rival on Jane Doe', 'another name'],
  ])('refuses the title "%s"', (h1, why) => {
    const out = says(page(`<h1>${h1}</h1>${Q}${FAR}<p>${QUOTE}.</p>`));
    expect(out).toMatchObject({ ok: false, why: expect.stringContaining(why) });
  });
  it('refuses reported speech under the question', () => {
    const out = says(html.replace(`<p>${QUOTE}.</p>`, `<p>“${QUOTE},” Rival said.</p>`));
    expect(out).toMatchObject({ ok: false, why: expect.stringContaining('reported speech') });
  });
  it('refuses the question itself, and a caption', () => {
    expect(says(html.replace(`<p>${QUOTE}.</p>`, `<p><b>${QUOTE}?</b></p>`)).ok).toBe(false);
    expect(says(html.replace(`<p>${QUOTE}.</p>`, `<figcaption>${QUOTE}</figcaption>`)).ok).toBe(false);
  });
  it('a place named in a question is not a speaker, a person asked about is', () => {
    const withQ = (q: string) => says(html.replace(`<p>${QUOTE}`, `<p><b>${q}</b></p><p>${QUOTE}`)).ok;
    expect(withQ('What are your plans for Fort Worth?')).toBe(true);
    expect(withQ('Why is Bob Rival running?')).toBe(false);
  });
});

describe('headingAttribution: a candidate profile with a questionnaire below the biography', () => {
  // The layout of The Boulder Reporting Lab's voter guide: the name, a reported biography, then the answers.
  const html = page('<h1>Jane Doe</h1><h3>Jane Doe</h3><p>Endorsements</p><p>Better Boulder, Open Boulder</p><h4>Social Media</h4>'
    + '<h4>Contact Information</h4><p>Jane Doe is running for council. “I grew up here,” Doe said. Bob Rival said Doe is a friend.</p>'
    + '<h3>Answers to questionnaire:</h3><p><strong>Affordable housing: What would you do?</strong></p><p>Build more.</p>'
    + `<p><strong>Homelessness: What is one approach Boulder has not tried?</strong></p>${FAR}<p>${QUOTE}.</p>`);
  it('accepts an answer below the questionnaire heading', () => {
    expect(says(html)).toEqual({ ok: true, by: 'title' });
  });
  it('refuses another person, and a passage of the biography', () => {
    expect(says(html, bob).ok).toBe(false);
    expect(headingAttribution(html, 'Jane Doe is running for council', jane).ok).toBe(false);
    expect(headingAttribution(html, 'Bob Rival said Doe is a friend', jane).ok).toBe(false);
  });
  it.each([
    ['a title that is more than the name', '<h1>Jane Doe</h1>', '<h1>Jane Doe and the council race</h1>'],
    ['another person\'s heading above the answers', '<h3>Answers', '<h2>Bob Rival</h2><h3>Answers'],
    ['another person\'s bold name above the answers', '<h3>Answers', '<p><b>Bob Rival</b></p><h3>Answers'],
    ['another speaker among the answers', '<p>Build more.</p>', '<p>Bob Rival: Build more.</p>'],
    ['a one-word speaker label on a question', 'Homelessness: What', 'Rival: What'],
    ['a later heading that is not the questionnaire', '<p>Build more.</p>', '<h3>What others think</h3>'],
    ['no questionnaire heading', '<h3>Answers to questionnaire:</h3>', ''],
    ['reported speech among the answers', '<p>Build more.</p>', '<p>“Build more,” Rival said.</p>'],
  ])('refuses %s', (_why, from, to) => {
    expect(html).toContain(from);
    expect(says(html.replace(from, to)).ok).toBe(false);
  });
  it('refuses answers with no printed question', () => {
    expect(says(html.replace(/<p><strong>.*?<\/strong><\/p>/g, '')).ok).toBe(false);
  });
});

describe('headingAttribution: a page with several candidates', () => {
  const html = page(`<h1>Candidates answer our questions</h1><h2>Jane Doe</h2>${Q}${FAR}<p>${QUOTE}.</p>`
    + `<h2>Bob Rival (incumbent)</h2>${Q}${FAR}<p>Something else.</p>`);
  it('accepts the person whose section holds the quote', () => {
    expect(says(html)).toEqual({ ok: true, by: 'section' });
  });
  it('🔴 refuses the wrong person, whichever side their section is on', () => {
    expect(says(html, bob).ok).toBe(false);
    const after = page(`<h1>Candidates answer our questions</h1><h2>Bob Rival</h2>${FAR}<h2>Jane Doe</h2>${Q}${FAR}<p>${QUOTE}.</p>`);
    expect(says(after, bob)).toMatchObject({ ok: false, why: expect.stringContaining('another name governs') });
  });
  // The rival's name printed each way a page prints one, between our person's heading and the quote.
  it.each([
    ['heading', '<h3>Bob Rival</h3>'],
    ['heading with office', '<h3>Bob Rival, District 5</h3>'],
    ['capitals', '<h3>BOB RIVAL</h3>'],
    ['surname heading', '<h3>Rival</h3>'],
    ['bold line', '<p><strong>Bob Rival</strong></p>'],
    ['bold line after a break', '<p>Thank you.<br><strong>Bob Rival</strong></p>'],
    ['plain line', '<p>Bob Rival</p>'],
    ['plain line with office', '<p>Bob Rival, Commissioner, District 5</p>'],
    ['caption', '<figure><figcaption>Bob Rival, District 5</figcaption></figure>'],
    ['label', '<p><b>Bob Rival:</b> I agree.</p>'],
    ['surname label', '<p>Rival: I agree.</p>'],
    ['question label', '<p>Q: And then?</p>'],
  ])('refuses when the rival is printed as a %s', (_k, marker) => {
    expect(says(html).ok).toBe(true);
    const out = says(html.replace(`<p>${QUOTE}`, `${marker}<p>${QUOTE}`));
    expect(out).toMatchObject({ ok: false, why: expect.stringContaining('another name governs') });
  });
  it('never accepts on a caption', () => {
    expect(says(page(`<h1>Candidates answer</h1><figcaption>Jane Doe, District 4</figcaption>${Q}${FAR}<p>${QUOTE}.</p>`)).ok).toBe(false);
  });
  it('refuses a quote printed under both people', () => {
    expect(says(html.replace('Something else', QUOTE)).ok).toBe(false);
  });
});

describe('headingAttribution: speaker labels', () => {
  const talk = (label: string, first = '<p><b>Wes Early:</b> Hello.</p><p><b>Jane Doe:</b> Hello.</p>') =>
    page(`<h1>One year in</h1>${first}<p><b>WE:</b> And housing?</p><p><b>${label}:</b> Well.</p>${FAR}<p>${QUOTE}.</p>`);
  it('accepts a full name, and a surname or initials once the full name has introduced them', () => {
    for (const l of ['Jane Doe', 'Doe', 'JD']) expect(says(talk(l))).toEqual({ ok: true, by: 'section' });
  });
  it('refuses short labels nobody introduced, or that two speakers share', () => {
    expect(says(talk('JD', '')).ok).toBe(false);
    expect(says(talk('JD', '<p><b>Jane Doe:</b> Hi.</p><p><b>Jim Dale:</b> Hi.</p>')).ok).toBe(false);
  });
  it('refuses the interviewer\'s words', () => {
    for (const l of ['WE', 'Early', 'Q', 'Street Roots', 'KUT']) expect(says(talk(l))).toMatchObject({ ok: false, why: expect.stringContaining('another name governs') });
  });
  it('a form field is not a speaker', () => {
    const out = says(page(`<h1>Voter guide</h1><h2>Jane Doe</h2><p><b>Age:</b> 41</p>${FAR}<p>${QUOTE}.</p>`));
    expect(out).toEqual({ ok: true, by: 'section' });
  });
});

describe('formAttribution: a PDF questionnaire', () => {
  const text = `2025 City Council Candidate Questionnaire Name: Jane Doe Office Sought: City Council ${'road repair '.repeat(100)} ${QUOTE}`;
  it('accepts the one candidate-name field, and only for that person', () => {
    expect(formAttribution(text, QUOTE, jane)).toEqual({ ok: true, by: 'form' });
    expect(formAttribution(text, QUOTE, bob).ok).toBe(false);
  });
  it('refuses two name fields, a late field, and a document that is not a questionnaire', () => {
    expect(formAttribution(`${text} Name: Bob Rival`, QUOTE, jane).ok).toBe(false);
    expect(formAttribution(`Questionnaire ${'x '.repeat(600)} Name: Jane Doe ${QUOTE}`, QUOTE, jane).ok).toBe(false);
    expect(formAttribution(text.replace('Questionnaire', 'Letter'), QUOTE, jane).ok).toBe(false);
  });
});

describe('verifyEvidence with headingCheck', () => {
  const url = 'https://news.example/qa';
  const html = page(`<h1>Candidates answer</h1><h2>Jane Doe</h2>${Q}${FAR}<p>${QUOTE}.</p>${FAR}<h2>Bob Rival</h2>${FAR}`);
  const run = (name: string, lastName: string, fetchHtml: () => Promise<string>) => verifyEvidence({
    stanceRows: [{ full_name: name, politician_id: 'p', topic_key: 't', value: 1, reasoning: 'r' }],
    evidenceRows: [{ full_name: name, topic_key: 't', source_url: url, snippet: QUOTE, snippet_index: 1 }],
    fetcher: async () => ({ ok: true, text: html.replace(/<[^>]+>/g, ' ') }),
    threshold: 1, politicianNames: { [name]: { fullName: name, lastName } }, headingCheck: createHeadingCheck(fetchHtml),
  });
  it('passes the right person and says how, and fails the wrong one', async () => {
    const ok = await run('Jane Doe', 'Doe', async () => html);
    expect(ok.pushable[0].verifiedSources[0].snippets[0]).toMatchObject({ attributedBy: 'section', verdict: { verdict: 'verified' } });
    const wrong = await run('Bob Rival', 'Rival', async () => html);
    expect(wrong.needsReResearch[0].failedSources[0].snippets[0].verdict.verdict).toBe('name_not_present');
  });
  it('a page that cannot be read as HTML stays failed', async () => {
    const out = await run('Jane Doe', 'Doe', async () => { throw new Error('HTTP 403'); });
    expect(out.pushable).toHaveLength(0);
  });
});
