import { describe, it, expect, vi, beforeEach } from 'vitest';

const sendEmail = vi.hoisted(() => vi.fn());
const getAccountEmail = vi.hoisted(() => vi.fn());
const record = vi.hoisted(() => vi.fn());
vi.mock('./emailService.js', () => ({ sendEmail }));
vi.mock('./accountEmail.js', () => ({ getAccountEmail }));
vi.mock('./signupAlerts.js', () => ({ signupAlerts: { record } }));

import { sendWelcomeEmail, WELCOME_HTML, WELCOME_SUBJECT } from './welcomeEmail.js';

beforeEach(() => { sendEmail.mockReset(); getAccountEmail.mockReset(); record.mockReset(); });

describe('welcome email (D28)', () => {
  it('sends the fixed text to the account address', async () => {
    getAccountEmail.mockResolvedValue('person@example.org');
    sendEmail.mockResolvedValue(true);
    expect(await sendWelcomeEmail('u1')).toBe(true);
    expect(sendEmail).toHaveBeenCalledWith({ to: 'person@example.org', subject: WELCOME_SUBJECT, html: WELCOME_HTML });
  });
  it('contains no name: the function takes only a user id, and the text has no placeholders', () => {
    expect(sendWelcomeEmail.length).toBe(1);
    expect(WELCOME_HTML).not.toMatch(/\$\{|{{|%s|\[name\]/i);
    expect(WELCOME_SUBJECT).toBe('Your Empowered Vote Connect account is ready');
    expect(WELCOME_HTML).toContain('Other members only see the public name you chose.');
    // the sender is noreply@: the text must not tell people to reply to it (Phase 6 finding)
    expect(WELCOME_HTML).not.toMatch(/reply to this email/i);
    expect(WELCOME_HTML).toContain('info@empowered.vote');
  });
  it('no address known: sends nothing and does not throw', async () => {
    getAccountEmail.mockResolvedValue(null);
    expect(await sendWelcomeEmail('u1')).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it('a throwing sender never throws out', async () => {
    getAccountEmail.mockResolvedValue('a@b.co');
    sendEmail.mockRejectedValue(new Error('boom'));
    expect(await sendWelcomeEmail('u1')).toBe(false);
  });

  it('a welcome email that does not go out raises an alert (it was silent on 2026-12-04); one that does, does not', async () => {
    getAccountEmail.mockResolvedValue('person@example.org');
    sendEmail.mockResolvedValue(true);
    await sendWelcomeEmail('u1');
    expect(record).not.toHaveBeenCalled();

    sendEmail.mockResolvedValue(false);
    await sendWelcomeEmail('u1');
    expect(record).toHaveBeenLastCalledWith('welcome email', 'not sent (send failed)');

    getAccountEmail.mockResolvedValue(null);
    await sendWelcomeEmail('u1');
    expect(record).toHaveBeenLastCalledWith('welcome email', 'not sent (no address found)');

    getAccountEmail.mockResolvedValue('a@b.co');
    sendEmail.mockRejectedValue(new Error('boom'));
    await sendWelcomeEmail('u1');
    expect(record).toHaveBeenLastCalledWith('welcome email', 'not sent (error)');
    expect(JSON.stringify(record.mock.calls)).not.toMatch(/@|u1/);
  });
});
