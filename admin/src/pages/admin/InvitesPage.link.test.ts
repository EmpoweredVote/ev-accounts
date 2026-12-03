import { describe, expect, it } from 'vitest';
import { inviteLink } from './InvitesPage';

describe('inviteLink (D5)', () => {
  it('is /signup#code=XXXX-XXXX on the given origin (after #, so no server sees it)', () => {
    expect(inviteLink('ABCD-2345', 'https://login.empowered.vote')).toBe('https://login.empowered.vote/signup#code=ABCD-2345');
  });
  it('encodes anything unexpected in the code', () => {
    expect(inviteLink('AB CD&x=1', 'https://x.test')).toBe('https://x.test/signup#code=AB%20CD%26x%3D1');
  });
});
