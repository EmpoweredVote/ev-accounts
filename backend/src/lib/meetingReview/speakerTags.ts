// Summaries refer to speakers by stable tags like [[SPEAKER_03]]; the API
// swaps in the speaker's current name at read time, so a rename in the review
// UI shows up everywhere without rewriting the stored summary.

const TAG = /\[\[([A-Za-z0-9_]+)\]\]/g;

export const UNIDENTIFIED_SPEAKER = 'Unidentified speaker';

export function resolveSpeakerTags(text: string, names: Record<string, string | null>): string {
  // Function replacer: a name containing "$&" etc. must not act as a pattern.
  return text.replace(TAG, (_m, label: string) => {
    const name = Object.prototype.hasOwnProperty.call(names, label) ? names[label] : null;
    return name && name.trim() ? name : UNIDENTIFIED_SPEAKER;
  });
}

/** True if any string inside `value` contains a speaker tag. */
export function containsSpeakerTag(value: unknown): boolean {
  if (typeof value === 'string') return value.includes('[[') && /\[\[[A-Za-z0-9_]+\]\]/.test(value);
  if (Array.isArray(value)) return value.some(containsSpeakerTag);
  if (value && typeof value === 'object') return Object.values(value).some(containsSpeakerTag);
  return false;
}

/** Resolves tags in every string nested in `value`; other values pass through. */
export function resolveSpeakerTagsDeep<T>(value: T, names: Record<string, string | null>): T {
  if (typeof value === 'string') return resolveSpeakerTags(value, names) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => resolveSpeakerTagsDeep(v, names)) as unknown as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, resolveSpeakerTagsDeep(v, names)]),
    ) as T;
  }
  return value;
}
