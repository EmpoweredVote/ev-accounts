/**
 * Vote Smart is a pointer, never a source (ruling 2027-01-01). Each of its statements ends with a `Source:` link: that page, or an
 * archive.org copy of that same address, is what we read and cite. The ONE definition of "a Vote Smart address", used by
 * check-stance-sources.mjs (Postgres regex, every stored row) and sourceStore.ts (new findings, before anything is written).
 */

/** Same text in JS and in Postgres: votesmart.org and its subdomains, also behind an archive address. */
export const VOTE_SMART_PATTERN = '(^|/)([a-z0-9-]+[.])*votesmart[.]org([/:?#]|$)';

/** A finding stored from this moment on is refused; the four older ones of other topics stay, and the database gate lists their rows. */
export const VOTE_SMART_REFUSED_FROM = '2027-01-01T16:00:00.000Z';

export const isVoteSmart = (url) => new RegExp(VOTE_SMART_PATTERN, 'i').test(String(url ?? '').trim());
