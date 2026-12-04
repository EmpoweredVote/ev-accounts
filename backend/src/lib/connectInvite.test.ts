import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ rpc: vi.fn(), getAccountEmail: vi.fn(), sendEmail: vi.fn(), record: vi.fn() }));
vi.mock('./supabase.js', () => ({ adminRpc: h.rpc, supabaseAdmin: {} }));
vi.mock('./accountEmail.js', () => ({ getAccountEmail: h.getAccountEmail }));
vi.mock('./emailService.js', () => ({ sendEmail: h.sendEmail }));
vi.mock('./env.js', () => ({ env: { LOGIN_URL: 'https://login.empowered.vote' } }));

import { inviteToConnect, CONNECT_INVITE_SUBJECT } from './connectInvite.js';

beforeEach(() => {
  vi.clearAllMocks();
  h.rpc.mockResolvedValue({ data: { code: 'ABCD-2345', expires_at: '2027-01-03T00:00:00Z', reused: false }, error: null });
  h.getAccountEmail.mockResolvedValue('member@example.org');
  h.sendEmail.mockResolvedValue(true);
});

describe('inviteToConnect (admin "Promote to Connect" under the sign-up redesign)', () => {
  it('makes a code locked to the account and emails the member a link with the code after #', async () => {
    const r = await inviteToConnect('admin-1', 'member-1');
    expect(h.rpc).toHaveBeenCalledWith('create_reserved_invite', { p_admin: 'admin-1', p_target: 'member-1' }, 'connect');
    expect(r).toEqual({ emailSent: true, expiresAt: '2027-01-03T00:00:00Z', reused: false });
    const mail = h.sendEmail.mock.calls[0]![0] as { to: string; subject: string; html: string };
    expect(mail.to).toBe('member@example.org');
    expect(mail.subject).toBe(CONNECT_INVITE_SUBJECT);
    // the fragment is never sent to a server, so Render, the CDN and proxies never log the code
    expect(mail.html).toContain('https://login.empowered.vote/signup#code=ABCD-2345');
    expect(mail.html).not.toContain('?code=');
  });
  it('the result never carries the code (it goes only to the member)', async () => {
    expect(JSON.stringify(await inviteToConnect('admin-1', 'member-1'))).not.toContain('ABCD-2345');
  });
  it('no names in the email: the function takes only ids, and the text has no placeholders', async () => {
    await inviteToConnect('admin-1', 'member-1');
    const mail = h.sendEmail.mock.calls[0]![0] as { html: string; text: string };
    expect(mail.html).not.toMatch(/\$\{|{{|undefined|null/);
    expect(mail.text).not.toMatch(/\$\{|{{|undefined|null/);
  });
  it('uses the shared account-email look, with a plain-text copy and replies going to info@', async () => {
    await inviteToConnect('admin-1', 'member-1');
    const mail = h.sendEmail.mock.calls[0]![0] as { html: string; text: string; replyTo: string };
    expect(mail.html).toContain('alt="Empowered Vote"');                 // the logo card
    expect(mail.html).toContain('background:#FED12E');                    // the yellow button
    expect(mail.html).toContain('>Finish joining Connect</a>');
    expect(mail.html).toContain('href="https://login.empowered.vote/signup#code=ABCD-2345"');
    expect(mail.html).toContain('This invite works only for your account.'); // the teal note
    expect(mail.text).toContain('Finish joining Connect: https://login.empowered.vote/signup#code=ABCD-2345');
    expect(mail.replyTo).toBe('info@empowered.vote');
  });
  it('no address known: nothing sent, emailSent false (the code still exists, "send again" reuses it)', async () => {
    h.getAccountEmail.mockResolvedValue(null);
    expect(await inviteToConnect('admin-1', 'member-1')).toMatchObject({ emailSent: false });
    expect(h.sendEmail).not.toHaveBeenCalled();
  });
  it.each([['USER_NOT_FOUND', 'NOT_FOUND'], ['ALREADY_CONNECT', 'ALREADY_CONNECTED']])('database %s becomes code %s', async (msg, code) => {
    h.rpc.mockResolvedValue({ data: null, error: { message: msg } });
    await expect(inviteToConnect('admin-1', 'member-1')).rejects.toMatchObject({ code });
    expect(h.sendEmail).not.toHaveBeenCalled();
  });
});
