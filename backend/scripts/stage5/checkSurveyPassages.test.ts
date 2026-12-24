import { describe, expect, it } from 'vitest';
import { isBallotpedia, isSurveyListPage, surveyVerdict } from './check-survey-passages.js';

const SITE = 'I firmly stand by the Second Amendment and believe it is a critical safeguard for every family in this state.';
const ANSWER = 'I worked to expand gun control and raised campaign money without taking any from firearm companies.';
const NOTICE = 'Campaign themes 2026 Jane Doe has not yet completed Ballotpedia\'s 2026 Candidate Connection survey.';
const REPRINT = `Campaign website Doe's campaign website stated the following: ${SITE}`;
const SURVEY = `Jane Doe completed Ballotpedia's Candidate Connection survey in 2024. The survey questions appear in bold. ${ANSWER} `
  + 'Note: Ballotpedia reserves the right to edit Candidate Connection survey responses.';

describe('surveyVerdict', () => {
  it('refuses campaign-site text on a page with no survey, notice or not', () => {
    expect(surveyVerdict(`${NOTICE} ${REPRINT}`, SITE)).toBe('not-survey');
    expect(surveyVerdict(`Campaign themes ${REPRINT}`, SITE)).toBe('not-survey');
  });
  it('on a page that carries both, passes the answer and refuses the reprint', () => {
    const page = `${NOTICE} ${REPRINT} ${SURVEY}`;
    expect(surveyVerdict(page, ANSWER)).toBe('survey');
    expect(surveyVerdict(page, SITE)).toBe('not-survey');
  });
  it('refuses a reprint printed after the survey', () => {
    expect(surveyVerdict(`${SURVEY} ${REPRINT}`, SITE)).toBe('not-survey');
  });
  it('never calls a page that is not on disk good', () => expect(surveyVerdict(null, ANSWER)).toBe('unchecked'));
});

describe('isBallotpedia', () => {
  it.each([['https://ballotpedia.org/Jane_Doe#Campaign_themes', true], ['https://news.ballotpedia.org/x/', true],
    ['https://example.org/ballotpedia.org', false], ['no url', false]])('%s -> %s', (u, want) => expect(isBallotpedia(u)).toBe(want));
});

describe('isSurveyListPage', () => {
  it.each([['https://ballotpedia.org/Idaho_House_of_Representatives_District_3B_candidate_surveys,_2022', true],
    ['https://ballotpedia.org/Jane_Doe', false], ['https://example.org/x_candidate_surveys,_2022', false]])('%s -> %s', (u, want) => expect(isSurveyListPage(u)).toBe(want));
});
