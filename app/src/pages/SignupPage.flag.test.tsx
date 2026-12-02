// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

/** D8: with the flag ON, the older form sends people to the new entry screen; OFF, it is unchanged. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const replace = vi.fn();
const roots: Array<() => void> = [];

async function render(flag: 'true' | '') {
  vi.resetModules();
  vi.stubEnv('VITE_SIGNUP_REDESIGN', flag);
  const { default: SignupPage } = await import('./SignupPage');
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(<MemoryRouter><SignupPage /></MemoryRouter>); });
  roots.push(() => act(() => root.unmount()));
  return container;
}

beforeEach(() => {
  replace.mockReset();
  vi.stubGlobal('location', { ...window.location, origin: 'https://app.empowered.vote', search: '', replace, href: 'https://app.empowered.vote/signup' });
});
afterEach(async () => { for (const r of roots.splice(0)) await r(); document.body.innerHTML = ''; vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('app/SignupPage', () => {
  it('flag OFF: the older form renders, with the invite code field, and nothing redirects', async () => {
    const c = await render('');
    expect(c.textContent).toContain('Civic name');
    expect(replace).not.toHaveBeenCalled();
  });

  it('flag ON: shows nothing of its own and sends the person to the new entry screen, returning to the app', async () => {
    const c = await render('true');
    expect(c.textContent).toBe('');
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith(`https://login.empowered.vote/signup?redirect=${encodeURIComponent('https://app.empowered.vote')}`);
  });
});
