import { describe, expect, it } from 'vitest';
import { olderSeasonUnread } from './stage5OlderSeason.js';

const P = '00000000-0000-4000-8000-000000000001';
const page = 'https://www.example.gov/news/a-bill/';
const older = [{ politician_id: P, season: 'Season 2', value: 3, sources: [page] }];

describe('olderSeasonUnread', () => {
  it('names a blank person whose older answer cites a page that is not among the findings', () => {
    expect(olderSeasonUnread([{ politician_id: P, outcome: 'doesnt-fit' }], older, new Map([[P, ['https://example.gov/other']]])))
      .toEqual([{ politician_id: P, season: 'Season 2', value: 3, unread: [page] }]);
  });
  it('names a no-stance person who has no findings at all', () => {
    expect(olderSeasonUnread([{ politician_id: P, outcome: 'no-stance' }], older, new Map())).toHaveLength(1);
  });
  it('is quiet when the page was read, whatever the scheme, www, slash or fragment', () => {
    expect(olderSeasonUnread([{ politician_id: P, outcome: 'doesnt-fit' }], older, new Map([[P, ['http://example.gov/news/a-bill#top']]]))).toEqual([]);
  });
  it('is quiet for a seated person, an older blank, and an older answer with no source', () => {
    expect(olderSeasonUnread([{ politician_id: P, outcome: 'seated' }], older, new Map())).toEqual([]);
    expect(olderSeasonUnread([{ politician_id: P, outcome: 'doesnt-fit' }], [{ ...older[0], value: 0 }], new Map())).toEqual([]);
    expect(olderSeasonUnread([{ politician_id: P, outcome: 'doesnt-fit' }], [{ ...older[0], sources: null }], new Map())).toEqual([]);
  });
  it('knows one bill on two official sites (a govinfo text and a congress.gov page)', () => {
    const text = [{ ...older[0], sources: ['https://www.govinfo.gov/content/pkg/BILLS-119s1531is/html/BILLS-119s1531is.htm'] }];
    const blank = [{ politician_id: P, outcome: 'doesnt-fit' }];
    expect(olderSeasonUnread(blank, text, new Map([[P, ['https://www.congress.gov/bill/119th-congress/senate-bill/1531']]]))).toEqual([]);
    expect(olderSeasonUnread(blank, text, new Map([[P, ['https://www.congress.gov/bill/119th-congress/senate-bill/153']]]))).toHaveLength(1);
    expect(olderSeasonUnread(blank, text, new Map([[P, ['https://www.congress.gov/bill/119th-congress/house-bill/1531']]]))).toHaveLength(1);
  });
});
