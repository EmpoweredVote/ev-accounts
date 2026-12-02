// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import EntryPage from './EntryPage';
import SignupRoute from './SignupRoute';
import { useAuthStore } from '../../store/authStore';
import { clearCapturedCode, takeCodeFromAddress } from '../../lib/signupCode';
import { cleanup, mount, text } from './testkit';

const leavePage = vi.fn();
vi.mock('../../lib/leavePage', () => ({ leavePage: (u: string) => leavePage(u) }));

const ME = { id: 'u1', email: 'a@example.org', isAdmin: false, tier: 'inform' as const, completedOnboarding: true };

beforeEach(() => { leavePage.mockReset(); useAuthStore.getState().clearAuth(); window.history.replaceState(null, '', '/signup'); });
afterEach(async () => { await cleanup(); clearCapturedCode(); });

describe('EntryPage (D30)', () => {
  it('has the page heading, the no-account line, two named cards (Inform first) and Sign in', async () => {
    const m = await mount(<EntryPage />);
    const h1 = m.container.querySelector('h1')!;
    expect(h1.textContent).toBe('Create your Empowered Vote account');
    expect(text(m)).toContain('You can use Empowered Vote without an account.');
    const cards = Array.from(m.container.querySelectorAll('section'));
    expect(cards).toHaveLength(2);
    expect(cards[0]!.querySelector('h2')!.textContent).toBe('Inform · free');
    expect(cards[1]!.querySelector('h2')!.textContent).toBe('Connect · invite only');
    expect(cards[0]!.querySelector('a')!.textContent).toBe('Create an Inform account');
    expect(cards[1]!.querySelector('a')!.textContent).toBe('I have an invite code');
    expect(cards[0]!.getAttribute('aria-labelledby')).toBe(cards[0]!.querySelector('h2')!.id);
    expect(m.container.querySelector('a[href="/login"]')!.textContent).toBe('Sign in');
  });

  it('never offers "Request access" (D33)', async () => {
    const m = await mount(<EntryPage />);
    expect(text(m).toLowerCase()).not.toContain('request access');
  });

  it('carries a valid ?redirect= through every link and says where the person returns', async () => {
    const target = 'https://compass.empowered.vote/quiz';
    window.history.replaceState(null, '', `/signup?redirect=${encodeURIComponent(target)}`);
    const m = await mount(<EntryPage />);
    const enc = encodeURIComponent(target);
    expect(m.container.querySelector(`a[href="/signup/inform?redirect=${enc}"]`)).not.toBeNull();
    expect(m.container.querySelector(`a[href="/signup/connect?redirect=${enc}"]`)).not.toBeNull();
    expect(m.container.querySelector(`a[href="/login?redirect=${enc}"]`)).not.toBeNull();
    expect(text(m)).toContain("You'll be returned to Compass after signing up.");
  });

  it('drops a redirect to any other site (control: the same page with a good one keeps it)', async () => {
    window.history.replaceState(null, '', `/signup?redirect=${encodeURIComponent('https://evil.example/steal')}`);
    const m = await mount(<EntryPage />);
    expect(m.container.innerHTML).not.toContain('evil.example');
    expect(m.container.querySelector('a[href="/signup/inform"]')).not.toBeNull();
    expect(text(m)).not.toContain("You'll be returned");
  });
});

describe('SignupRoute (D38)', () => {
  const routes = (
    <Routes>
      <Route path="/signup" element={<SignupRoute />} />
      <Route path="/profile" element={<div>PROFILE PAGE</div>} />
      <Route path="/signup/connect" element={<div>CONNECT SCREEN</div>} />
    </Routes>
  );

  it('signed out, no code: the entry screen', async () => {
    const m = await mount(routes, '/signup');
    expect(text(m)).toContain('Create your Empowered Vote account');
  });

  it('signed in, no code: /profile (an account holder has no use for the entry screen)', async () => {
    useAuthStore.getState().setAuth('tok', ME);
    const m = await mount(routes, '/signup');
    expect(text(m)).toContain('PROFILE PAGE');
  });

  it('signed in, no code, with a redirect: leaves for the redirect target', async () => {
    const target = 'https://compass.empowered.vote/quiz';
    window.history.replaceState(null, '', `/signup?redirect=${encodeURIComponent(target)}`);
    useAuthStore.getState().setAuth('tok', ME);
    await mount(routes, '/signup');
    expect(leavePage).toHaveBeenCalledWith(target);
  });

  it('a code in the link skips the entry screen and opens Connect, signed in or not', async () => {
    window.history.replaceState(null, '', '/signup?code=ABCD-2345');
    takeCodeFromAddress();
    const m = await mount(routes, '/signup');
    expect(text(m)).toContain('CONNECT SCREEN');
    expect(text(m)).not.toContain('Create your Empowered Vote account');
    clearCapturedCode();
  });
});
