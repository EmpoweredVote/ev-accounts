// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import DeleteAccount from './DeleteAccount';
import { useAuthStore } from '../../store/authStore';
import { Route, Routes } from 'react-router';
import { AuthGuard } from '../../components/AuthGuard';
import { DeletedNotice } from './DeleteAccount';
import { button, cleanup, click, flush, json, mount, text, type, type Mounted } from '../signup/testkit';

const workosSignOut = vi.fn();
vi.mock('../../lib/workosAuth', () => ({ workosSignOut: () => workosSignOut() }));

let calls: { url: string; body: Record<string, unknown> | null }[] = [];
let checks = 0;
let reply: () => Response;
let checkReply: () => Response;

beforeEach(() => {
  calls = [];
  checks = 0;
  workosSignOut.mockReset().mockResolvedValue(undefined);
  reply = () => json(200, { deleted: true, emailSent: true });
  checkReply = () => json(200, { mode: 'name', staff: false, blocked: false });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).includes('/account/me/delete-check')) { checks += 1; return checkReply(); }
    calls.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
    return reply();
  }));
});
afterEach(async () => { await cleanup(); vi.unstubAllGlobals(); });

const open = async (m: Mounted) => { await click(button(m, 'Delete my account')); await flush(); };
const field = (m: Mounted) => m.container.querySelector<HTMLInputElement>('input')!;
const finalBtn = (m: Mounted) => button(m, 'Delete my account forever') as HTMLButtonElement;

describe('DeleteAccount', () => {
  it('asks the server what to show each time the dialog opens', async () => {
    const m = await mount(<DeleteAccount publicName="Ada" />);
    expect(checks).toBe(0);
    await open(m);
    expect(checks).toBe(1);
  });

  it('staff (from the server) see the staff text, no field and no final button', async () => {
    checkReply = () => json(200, { mode: 'name', staff: true, blocked: false });
    const m = await mount(<DeleteAccount publicName="Ada" />);
    await open(m);
    expect(text(m)).toContain('Staff accounts are deleted by an administrator.');
    expect(field(m)).toBeNull();
    expect(finalBtn(m)).toBeNull();
    const dlg = m.container.querySelector('[role="dialog"]')!;
    expect(dlg.contains(document.activeElement)).toBe(true);
  });

  it('a blocked account sees the write-to-us text, no field and no final button', async () => {
    checkReply = () => json(200, { mode: 'word', staff: false, blocked: true });
    const m = await mount(<DeleteAccount publicName="Ada" />);
    await open(m);
    expect(text(m)).toContain("Your account can't be deleted from this page. Write to info@empowered.vote and we will delete it for you.");
    expect(field(m)).toBeNull();
    expect(finalBtn(m)).toBeNull();
    await click(button(m, 'Close'));
    expect(m.container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('mode word with a non-null public name still asks for DELETE (review finding 1)', async () => {
    // /account/me always fills display_name, but the vault has no name: the server decides, and asks for DELETE.
    checkReply = () => json(200, { mode: 'word', staff: false, blocked: false });
    const m = await mount(<DeleteAccount publicName="FallbackName" />);
    await open(m);
    expect(text(m)).toContain('Type DELETE to confirm');
    await type(field(m), 'FallbackName');
    expect(finalBtn(m).disabled).toBe(true);
    await type(field(m), 'DELETE');
    expect(finalBtn(m).disabled).toBe(false);
    await click(finalBtn(m)); await flush();
    expect(calls[0].body).toEqual({ confirm: 'DELETE' });
  });

  it('a failed check shows the reload text and no field', async () => {
    checkReply = () => json(500, { code: 'INTERNAL_ERROR' });
    const m = await mount(<DeleteAccount publicName="Ada" />);
    await open(m);
    expect(text(m)).toContain('Something went wrong. Reload the page and try again.');
    expect(field(m)).toBeNull();
  });

  it('opens a labelled dialog, moves focus in, and the final button is disabled until the name matches', async () => {
    const m = await mount(<DeleteAccount publicName="SwiftCedarOtter" />);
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

  it('mode word needs exactly DELETE', async () => {
    checkReply = () => json(200, { mode: 'word', staff: false, blocked: false });
    const m = await mount(<DeleteAccount publicName={null} />);
    await open(m);
    expect(text(m)).toContain('Type DELETE to confirm');
    await type(field(m), 'delete');
    expect(finalBtn(m).disabled).toBe(true);
    await type(field(m), ' DELETE ');
    expect(finalBtn(m).disabled).toBe(false);
  });

  it('Cancel and Escape close with no request, and focus returns to the link', async () => {
    const m = await mount(<DeleteAccount publicName="Ada" />);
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
    reply = () => json(400, { code: 'CONFIRM_MISMATCH', message: 'Some other wording' });
    const m = await mount(<DeleteAccount publicName="Ada" />);
    await open(m);
    await type(field(m), 'ada');
    await click(finalBtn(m)); await flush();
    expect(text(m)).toContain("That doesn't match your public name.");
    expect(calls[0].url).toContain('/account/me/delete');
    expect(calls[0].body).toEqual({ confirm: 'ada' });
  });

  it('a 403 shows the staff text', async () => {
    reply = () => json(403, { code: 'STAFF_ACCOUNT', message: 'Different words' });
    const m = await mount(<DeleteAccount publicName="Ada" />);
    await open(m); await type(field(m), 'Ada');
    await click(finalBtn(m)); await flush();
    expect(text(m)).toContain('Staff accounts are deleted by an administrator.');
  });

  it('a 409 shows the blocked text and removes the field', async () => {
    reply = () => json(409, { code: 'ACCOUNT_DELETE_BLOCKED', message: 'Different words' });
    const m = await mount(<DeleteAccount publicName="Ada" />);
    await open(m); await type(field(m), 'Ada');
    await click(finalBtn(m)); await flush();
    expect(text(m)).toContain("Your account can't be deleted from this page.");
    expect(field(m)).toBeNull();
  });

  it('a 500 asks for a reload', async () => {
    reply = () => json(500, { code: 'WORKOS_FAILED', message: 'Your account was not fully deleted. Please try again.' });
    const m = await mount(<DeleteAccount publicName="Ada" />);
    await open(m); await type(field(m), 'Ada');
    await click(finalBtn(m)); await flush();
    expect(text(m)).toContain('Something went wrong. Reload the page and try again.');
  });

  it('success signs out and shows the goodbye text', async () => {
    const clearSpy = vi.spyOn(useAuthStore.getState(), 'clearAuth');
    const m = await mount(
      <Routes>
        <Route path="/account-deleted" element={<DeletedNotice />} />
        <Route path="/" element={<DeleteAccount publicName="Ada" />} />
      </Routes>);
    await open(m); await type(field(m), 'Ada');
    await click(finalBtn(m)); await flush();
    expect(workosSignOut).toHaveBeenCalled();
    expect(clearSpy).toHaveBeenCalled();
    expect(text(m)).toContain('Your account has been deleted. We sent a confirmation to your email.');
    expect(m.container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('success with emailSent: false shows only "Your account has been deleted."', async () => {
    reply = () => json(200, { deleted: true, emailSent: false });
    const m = await mount(
      <Routes>
        <Route path="/account-deleted" element={<DeletedNotice />} />
        <Route path="/" element={<DeleteAccount publicName="Ada" />} />
      </Routes>);
    await open(m); await type(field(m), 'Ada');
    await click(finalBtn(m)); await flush();
    expect(text(m)).toContain('Your account has been deleted.');
    expect(text(m)).not.toContain('We sent a confirmation');
  });

  it('Enter before a match sends no request', async () => {
    const m = await mount(<DeleteAccount publicName="Ada" />);
    await open(m); await type(field(m), 'Ad');
    await act(async () => { field(m).form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await flush();
    expect(calls).toHaveLength(0);
  });

  it('a double click sends one request and controls are disabled while busy', async () => {
    let release!: () => void;
    reply = () => json(200, { deleted: true });
    (fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/account/me/delete-check')) return checkReply();
      calls.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
      await new Promise<void>((r) => { release = r; });
      return json(200, { deleted: true });
    });
    const m = await mount(<DeleteAccount publicName="Ada" />);
    await open(m); await type(field(m), 'Ada');
    const f = field(m).form!;
    await act(async () => { f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(calls).toHaveLength(1);
    expect(finalBtn(m).disabled).toBe(true);
    expect((button(m, 'Cancel') as HTMLButtonElement).disabled).toBe(true);
    expect(field(m).disabled).toBe(true);
    await act(async () => { release(); }); await flush();
  });

  it('Tab and Shift+Tab cycle inside the dialog', async () => {
    const m = await mount(<DeleteAccount publicName="Ada" />);
    await open(m); await type(field(m), 'Ada');
    const cancel = button(m, 'Cancel') as HTMLElement;
    const last = finalBtn(m);
    last.focus();
    await act(async () => { last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); });
    expect(document.activeElement).toBe(field(m));
    await act(async () => { field(m).dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })); });
    expect(document.activeElement).toBe(last);
    await act(async () => { cancel.focus(); });
    const items = [field(m), cancel, last];
    const seen: Element[] = [];
    for (const _ of items) { seen.push(document.activeElement!); await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); }); }
    expect(seen).toContain(cancel);
    expect(document.activeElement).toBe(cancel);
  });

  it('deleting from /profile ends on the goodbye text, not the login form', async () => {
    useAuthStore.getState().setAuth('TOK', { id: 'u1', email: 'a@b.org', isAdmin: false, tier: 'connected', completedOnboarding: true });
    const m = await mount(
      <Routes>
        <Route path="/login" element={<p>LOGIN FORM</p>} />
        <Route path="/account-deleted" element={<DeletedNotice />} />
        <Route element={<AuthGuard />}>
          <Route path="/profile" element={<DeleteAccount publicName="Ada" />} />
        </Route>
      </Routes>, '/profile');
    await open(m); await type(field(m), 'Ada');
    await click(finalBtn(m)); await flush();
    expect(text(m)).toContain('Your account has been deleted. We sent a confirmation to your email.');
    expect(text(m)).not.toContain('LOGIN FORM');
  });

  it('/account-deleted renders with nobody signed in (a direct visit shows the full text)', async () => {
    useAuthStore.getState().clearAuth();
    const m = await mount(
      <Routes><Route path="/account-deleted" element={<DeletedNotice />} /></Routes>, '/account-deleted');
    expect(text(m)).toContain('Your account has been deleted. We sent a confirmation to your email.');
  });
});
