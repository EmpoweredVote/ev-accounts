// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { cleanup as kitCleanup, flush, json } from './testkit';

/** Profile (D34, D37): the "Your account" heading and the "Join Connect" card, flag on and off. */

const roots: Array<() => void> = [];

function profileFor(tier: 'inform' | 'connected', displayName: string | null) {
  return {
    id: 'u1', email: 'ada.private@example.org', display_name: displayName, tier, is_admin: false, location_consent: false,
    inform_profile: tier === 'inform' ? { yellow_gem_balance: 0, last_essentials_location: null } : null, jurisdiction: null,
  };
}

async function renderProfile(flag: 'true' | '', tier: 'inform' | 'connected', displayName: string | null) {
  vi.resetModules();
  vi.stubEnv('VITE_SIGNUP_REDESIGN', flag);
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/account/me')) return json(200, profileFor(tier, displayName));
    return json(204, {});
  }));
  const { default: ProfilePage } = await import('../ProfilePage');
  const { useAuthStore } = await import('../../store/authStore');
  useAuthStore.getState().setAuth('TOK', { id: 'u1', email: 'ada.private@example.org', isAdmin: false, tier, completedOnboarding: true });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(<MemoryRouter><ProfilePage /></MemoryRouter>); });
  await flush(8);
  roots.push(() => act(() => root.unmount()));
  return container;
}

beforeEach(() => { window.history.replaceState(null, '', '/profile'); });
afterEach(async () => { for (const r of roots.splice(0)) await r(); await kitCleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('flag ON, Inform account', () => {
  it('the heading is "Your account" with the person\'s own email beneath it, and the old typed name is never shown', async () => {
    const c = await renderProfile('true', 'inform', 'Old Typed Real Name');
    const h1 = c.querySelector('h1')!;
    expect(h1.textContent).toBe('Your account');
    expect(h1.nextElementSibling!.textContent).toBe('ada.private@example.org');
    expect(c.textContent).not.toContain('Old Typed Real Name');
  });

  it('with no stored name at all there is no email-prefix heading either', async () => {
    const c = await renderProfile('true', 'inform', null);
    expect(c.querySelector('h1')!.textContent).toBe('Your account');
    expect(c.querySelector('h1')!.textContent).not.toContain('ada.private');
  });

  it('shows the "Join Connect" card with a named region and the button to the code screen (no Request access)', async () => {
    const c = await renderProfile('true', 'inform', null);
    const card = c.querySelector('section[aria-labelledby="join-connect-heading"]')!;
    expect(card.querySelector('h2')!.textContent).toBe('Join Connect');
    expect(card.textContent).toContain('You keep your answers, XP and gems.');
    expect(card.textContent).toContain('It is invite only for now.');
    expect(card.textContent!.toLowerCase()).not.toContain('request access');
    expect(card.querySelector('a')!.textContent).toBe('I have an invite code');
    expect(card.querySelector('a')!.getAttribute('href')).toBe('/signup/connect');
    expect(c.textContent).not.toContain('Learn about Connected Accounts →'); // the old footer is replaced
  });
});

describe('flag ON, Connect account', () => {
  it('shows the public name as the heading and NO Join Connect card', async () => {
    const c = await renderProfile('true', 'connected', 'SwiftCedarOtter');
    expect(c.querySelector('h1')!.textContent).toBe('SwiftCedarOtter');
    expect(c.querySelector('section[aria-labelledby="join-connect-heading"]')).toBeNull();
    expect(c.textContent).not.toContain('Join Connect');
  });
});

describe('flag OFF: the profile is exactly as before', () => {
  it('Inform: the typed name is the heading, the old footer shows, and there is no Join Connect card', async () => {
    const c = await renderProfile('', 'inform', 'Old Typed Real Name');
    expect(c.querySelector('h1')!.textContent).toBe('Old Typed Real Name');
    expect(c.textContent).toContain('Learn about Connected Accounts →');
    expect(c.textContent).not.toContain('Join Connect');
    expect(c.textContent).not.toContain('Your account');
  });
  it('Inform with no stored name: the old email-prefix fallback is unchanged', async () => {
    const c = await renderProfile('', 'inform', null);
    expect(c.querySelector('h1')!.textContent).toBe('ada.private');
  });
});
