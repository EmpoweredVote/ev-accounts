import { describe, expect, it } from 'vitest';
import { signupEntryUrl, signupRedesignEnabled } from './signupFlag';

describe('signupFlag (app)', () => {
  it('is OFF unless the build sets VITE_SIGNUP_REDESIGN=true', () => {
    expect(signupRedesignEnabled).toBe(false);
  });
  it('builds the entry URL with an encoded return address, or none', () => {
    expect(signupEntryUrl('https://compass.empowered.vote/q?x=1', 'https://login.example')).toBe(
      'https://login.example/signup?redirect=https%3A%2F%2Fcompass.empowered.vote%2Fq%3Fx%3D1');
    expect(signupEntryUrl(null, 'https://login.example')).toBe('https://login.example/signup');
  });
});
