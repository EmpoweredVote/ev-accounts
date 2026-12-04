// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import DeleteAccount from './DeleteAccount';
import { button, cleanup, click, flush, json, mount, text, type, type Mounted } from '../signup/testkit';

const workosSignOut = vi.fn();
vi.mock('../../lib/workosAuth', () => ({ workosSignOut: () => workosSignOut() }));

let calls: { url: string; body: Record<string, unknown> | null }[] = [];
let reply: () => Response;

beforeEach(() => {
  calls = [];
  workosSignOut.mockReset().mockResolvedValue(undefined);
  reply = () => json(200, { deleted: true });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
    return reply();
  }));
});
afterEach(async () => { await cleanup(); vi.unstubAllGlobals(); });

const open = async (m: Mounted) => { await click(button(m, 'Delete my account')); };
const field = (m: Mounted) => m.container.querySelector<HTMLInputElement>('input')!;
const finalBtn = (m: Mounted) => button(m, 'Delete my account forever') as HTMLButtonElement;

describe('DeleteAccount', () => {
  it('staff see the text and no button', async () => {
    const m = await mount(<DeleteAccount publicName="Ada" isStaff />);
    expect(text(m)).toContain('Staff accounts are deleted by an administrator.');
    expect(button(m, 'Delete my account')).toBeNull();
  });

  it('opens a labelled dialog, moves focus in, and the final button is disabled until the name matches', async () => {
    const m = await mount(<DeleteAccount publicName="SwiftCedarOtter" isStaff={false} />);
    await open(m);
    const dlg = m.container.querySelector('[role="dialog"]')!;
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(dlg.getAttribute('aria-labelledby')!)?.textContent).toBe('Delete your account?');
    expect(text(m)).toContain('Type your public name to confirm');
    expect(text(m)).toContain('This cannot be undone.');
    expect(dlg.contains(document.activeElement)).toBe(true);
    expect(finalBtn(m).disabled).toBe(true);
    await type(field(m), 'swiftcedar');
    expect(finalBtn(m).disabled).toBe(true);
    await type(field(m), '  swiftCEDARotter ');
    expect(finalBtn(m).disabled).toBe(false);
  });

  it('with no public name, needs exactly DELETE', async () => {
    const m = await mount(<DeleteAccount publicName={null} isStaff={false} />);
    await open(m);
    expect(text(m)).toContain('Type DELETE to confirm');
    await type(field(m), 'delete');
    expect(finalBtn(m).disabled).toBe(true);
    await type(field(m), ' DELETE ');
    expect(finalBtn(m).disabled).toBe(false);
  });

  it('Cancel and Escape close with no request, and focus returns to the link', async () => {
    const m = await mount(<DeleteAccount publicName="Ada" isStaff={false} />);
    await open(m);
    await click(button(m, 'Cancel'));
    expect(m.container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(button(m, 'Delete my account'));
    await open(m);
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(m.container.querySelector('[role="dialog"]')).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('a 400 shows the mismatch text', async () => {
    reply = () => json(400, { code: 'CONFIRM_MISMATCH', message: 'That does not match.' });
    const m = await mount(<DeleteAccount publicName="Ada" isStaff={false} />);
    await open(m);
    await type(field(m), 'ada');
    await click(finalBtn(m)); await flush();
    expect(text(m)).toContain("That doesn't match your public name.");
    expect(calls[0].url).toContain('/account/me/delete');
    expect(calls[0].body).toEqual({ confirm: 'ada' });
  });

  it('a 403 shows the staff text', async () => {
    reply = () => json(403, { code: 'STAFF_ACCOUNT', message: 'Staff accounts are deleted by an admin.' });
    const m = await mount(<DeleteAccount publicName="Ada" isStaff={false} />);
    await open(m); await type(field(m), 'Ada');
    await click(finalBtn(m)); await flush();
    expect(text(m)).toContain('Staff accounts are deleted by an administrator.');
  });

  it('a 500 asks for a reload', async () => {
    reply = () => json(500, { code: 'WORKOS_FAILED', message: 'Your account was not fully deleted. Please try again.' });
    const m = await mount(<DeleteAccount publicName="Ada" isStaff={false} />);
    await open(m); await type(field(m), 'Ada');
    await click(finalBtn(m)); await flush();
    expect(text(m)).toContain('Something went wrong. Reload the page and try again.');
  });

  it('success signs out and shows the goodbye text', async () => {
    const onDeleted = vi.fn();
    const m = await mount(<DeleteAccount publicName="Ada" isStaff={false} onDeleted={onDeleted} />);
    await open(m); await type(field(m), 'Ada');
    await click(finalBtn(m)); await flush();
    expect(workosSignOut).toHaveBeenCalled();
    expect(onDeleted).toHaveBeenCalled();
    expect(text(m)).toContain('Your account has been deleted. We sent a confirmation to your email.');
    expect(m.container.querySelector('[role="dialog"]')).toBeNull();
  });
});
