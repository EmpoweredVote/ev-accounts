import { describe, expect, it } from 'vitest';
import { answeringBatches, failing, type Live, type PendingRow } from './close-answered-reviews.js';

const at = (d: number) => new Date(Date.UTC(2026, 11, d));
const row: PendingRow = { id: 'r', politician_id: 'p', full_name_raw: 'Ann Able', batch_id: 'us-01', season_id: 'S3', proposed_value: 4, created_at: at(20) };
const live = (over: Partial<Live> = {}): Live => ({
  seasonId: 'S3', revisionId: 'R5', answers: [{ value: '5.0', topic_revision_id: 'R5' }],
  contexts: [{ reasoning: 'text ', updated_at: at(25), topic_revision_id: 'R5', summary_sha256: null }],
  outcomes: [{ outcome: 'seated' }], approved: [{ batch_id: 'us-02', proposed_value: 5, created_at: at(24) }],
  code: { outcome: 'seated', value: 5, reasoning: 'text' }, ...over,
});
const blank = (sha: string | null): Partial<Live> => ({
  answers: [{ value: '0.0', topic_revision_id: 'R5' }], contexts: [{ reasoning: 'why', updated_at: at(25), topic_revision_id: 'R5', summary_sha256: sha }],
  outcomes: [{ outcome: 'doesnt-fit' }], approved: [], code: { outcome: 'doesnt-fit' },
});

describe('close-answered-reviews', () => {
  it('closes a row a later approved batch answered, even with another value', () => {
    expect(failing(row, live())).toEqual([]);
    expect(answeringBatches(row, live())).toEqual(['us-02']);
  });
  it('closes a row of a person who fits no rung only when the explanation is written', () => {
    expect(failing(row, live(blank('abc')))).toEqual([]);
    expect(failing(row, live(blank(null)))).toEqual(['no written explanation', 'no later batch approved this value']);
  });
  it.each<[string, Partial<Live>, string]>([
    ['no answer', { answers: [] }, 'no single answer in the draft'],
    ['older revision', { answers: [{ value: 5, topic_revision_id: 'R4' }] }, 'answer on an older ladder revision'],
    ['no code file', { code: null }, 'no code file'],
    ['outcome', { outcomes: [{ outcome: 'no-stance' }] }, 'outcome differs from the code file'],
    ['value', { code: { outcome: 'seated', value: 3, reasoning: 'text' } }, 'value differs from the code file'],
    ['text', { code: { outcome: 'seated', value: 5, reasoning: 'other' } }, 'text differs from the code file'],
    ['old text', { contexts: [{ reasoning: 'text', updated_at: at(19), topic_revision_id: 'R5', summary_sha256: null }] }, 'the text is not newer than the row'],
    ['earlier batch', { approved: [{ batch_id: 'us-00', proposed_value: 5, created_at: at(19) }] }, 'no later batch approved this value'],
    ['its own batch', { approved: [{ batch_id: 'us-01', proposed_value: 5, created_at: at(24) }] }, 'no later batch approved this value'],
  ])('keeps the row: %s', (_n, over, why) => { expect(failing(row, live(over))).toEqual([why]); });
  it('keeps a row of another season', () => { expect(failing({ ...row, season_id: 'S2' }, live())).toEqual(['another season']); });
});
