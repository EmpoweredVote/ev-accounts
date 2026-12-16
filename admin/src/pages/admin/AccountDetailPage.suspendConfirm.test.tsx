// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';

/**
 * The punitive suspend charges a third party. It docks the inviter's tolerance rating — 1.00
 * of 10.00 since CC_0614, four times what it used to be — locks their invite slot for 60
 * days, and can suspend them outright at zero. POST /unsuspend reverses none of that.
 *
 * It sat one careless click away, beside a near-identical button, with no confirmation and
 * no distinguishing feedback afterwards: both outcomes render as "suspended". This file
 * exists so it cannot go back to that.
 */
vi.mock('../../lib/api', () => ({ apiFetch: vi.fn() }));
const { apiFetch } = await import('../../lib/api');
const mocked = apiFetch as unknown as ReturnType<typeof vi.fn>;

const ACCOUNT = {
  id: 'member-9',
  display_name: 'Joined Person',
  email: 'joined@example.com',
  tier: 'connected',
  account_standing: 'active',
  created_at: '2026-01-01T00:00:00Z',
  legal_name: null,
  tolerance_rating: 10,
  connected_profile: null,
  roles: [],
  invited_by: { id: 'inviter-1', display_name: 'Ada Lovelace' },
  invited_users: [],
  calibration_status: null,
};

let root: Root | null = null;
let host: HTMLDivElement;

async function render() {
  const { AccountDetailPage } = await import('./AccountDetailPage');
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    root = createRoot(host);
    root.render(
      <MemoryRouter initialEntries={['/admin/accounts/member-9']}>
        <Routes>
          <Route path="/admin/accounts/:userId" element={<AccountDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
  });
  await act(async () => {
    await Promise.resolve();
  });
}

function buttonSaying(text: string): HTMLButtonElement | undefined {
  return Array.from(host.querySelectorAll('button')).find(
    (b) => (b.textContent ?? '').trim().toLowerCase() === text.toLowerCase(),
  ) as HTMLButtonElement | undefined;
}

async function click(el: Element) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
}

const suspendPosts = () =>
  mocked.mock.calls.filter(
    (c) => typeof c[0] === 'string' && c[0].includes('/suspend') && !c[0].includes('housekeeping'),
  );

beforeEach(() => {
  mocked.mockReset();
  mocked.mockImplementation((path: string) => {
    if (path === '/admin/accounts/member-9') return Promise.resolve(ACCOUNT);
    if (path.includes('xp-history')) return Promise.resolve({ entries: [], total: 0 });
    if (path.includes('promotion-history')) return Promise.resolve({ entries: [], total: 0 });
    if (path.includes('/account/profile/')) return Promise.resolve({});
    return Promise.resolve({ ok: true });
  });
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  vi.resetModules();
});

describe('the punitive suspend asks first', () => {
  it('does not suspend on the first click', async () => {
    await render();
    const btn = buttonSaying('Suspend Account');
    expect(btn).toBeDefined();
    await click(btn!);
    expect(suspendPosts()).toHaveLength(0);
  });

  it('says who gets charged, by name', async () => {
    await render();
    await click(buttonSaying('Suspend Account')!);
    // Naming the inviter is the point: the cost lands on a third party who is not on screen
    // in the moment of the click.
    // Scoped: the page renders the inviter elsewhere, so a whole-page search passes even
    // with no confirm at all. It has to be IN the confirm.
    const confirm = host.querySelector('[data-testid="suspend-confirm"]');
    expect(confirm).not.toBeNull();
    expect(confirm!.textContent).toContain('Ada Lovelace');
  });

  it('suspends once confirmed', async () => {
    await render();
    await click(buttonSaying('Suspend Account')!);
    const confirm = buttonSaying('Confirm suspension');
    expect(confirm).toBeDefined();
    await click(confirm!);
    expect(suspendPosts()).toHaveLength(1);
    expect(suspendPosts()[0][1]).toEqual({ method: 'POST' });
  });

  it('cancelling suspends nobody', async () => {
    await render();
    await click(buttonSaying('Suspend Account')!);
    await click(buttonSaying('Cancel')!);
    expect(suspendPosts()).toHaveLength(0);
    expect(buttonSaying('Suspend Account')).toBeDefined();
  });

  it('leaves the housekeeping suspend one click, because it charges nobody', async () => {
    await render();
    const btn = buttonSaying('Suspend (housekeeping)');
    expect(btn).toBeDefined();
    await click(btn!);
    const posts = mocked.mock.calls.filter(
      (c) => typeof c[0] === 'string' && c[0].includes('suspend-housekeeping'),
    );
    expect(posts).toHaveLength(1);
  });
});
