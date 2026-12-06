import { describe, it, expect } from 'vitest';
import { resolveSpeakerTags, resolveSpeakerTagsDeep } from './speakerTags.js';

describe('resolveSpeakerTags', () => {
  it('resolves known label', () => {
    expect(resolveSpeakerTags('[[SPEAKER_03]] moved the item.', { SPEAKER_03: 'Jane Doe' }))
      .toBe('Jane Doe moved the item.');
  });

  it('unknown label -> Unidentified speaker', () => {
    expect(resolveSpeakerTags('[[SPEAKER_09]] spoke.', {})).toBe('Unidentified speaker spoke.');
    expect(resolveSpeakerTags('[[SPEAKER_09]] spoke.', { SPEAKER_09: null })).toBe('Unidentified speaker spoke.');
  });

  it('text without tags unchanged', () => {
    const t = 'No tags [here] or [[ not a tag ]] at all.';
    expect(resolveSpeakerTags(t, { A: 'x' })).toBe(t);
  });

  it('resolves every occurrence, repeated calls are safe', () => {
    const names = { A: 'Ann', B: 'Bo' };
    expect(resolveSpeakerTags('[[A]] and [[B]] and [[A]]', names)).toBe('Ann and Bo and Ann');
    expect(resolveSpeakerTags('[[A]]', names)).toBe('Ann');
  });

  it('does not treat $ patterns in a name as replacement syntax', () => {
    expect(resolveSpeakerTags('[[A]]', { A: "$& $1 $'" })).toBe("$& $1 $'");
  });
});

describe('resolveSpeakerTagsDeep', () => {
  it('resolves strings nested in objects and arrays, leaves other values alone', () => {
    const out = resolveSpeakerTagsDeep(
      { a: '[[A]]', n: 3, b: [{ c: 'x [[A]]' }, null], t: true },
      { A: 'Ann' },
    );
    expect(out).toEqual({ a: 'Ann', n: 3, b: [{ c: 'x Ann' }, null], t: true });
  });
});
