import { describe, it, expect, vi, beforeEach } from 'vitest';

const sendEmail = vi.hoisted(() => vi.fn());
const getAccountEmail = vi.hoisted(() => vi.fn());
const record = vi.hoisted(() => vi.fn());
vi.mock('./emailService.js', () => ({ sendEmail }));
vi.mock('./accountEmail.js', () => ({ getAccountEmail }));
vi.mock('./signupAlerts.js', () => ({ signupAlerts: { record } }));

import { sendWelcomeEmail, WELCOME_HTML, WELCOME_REPLY_TO, WELCOME_SUBJECT, WELCOME_TEXT } from './welcomeEmail.js';

beforeEach(() => { sendEmail.mockReset(); getAccountEmail.mockReset(); record.mockReset(); });

describe('welcome email (D28)', () => {
  it('sends the fixed text to the account address', async () => {
    getAccountEmail.mockResolvedValue('person@example.org');
    sendEmail.mockResolvedValue(true);
    expect(await sendWelcomeEmail('u1')).toBe(true);
    expect(sendEmail).toHaveBeenCalledWith({
      to: 'person@example.org', subject: WELCOME_SUBJECT, html: WELCOME_HTML, text: WELCOME_TEXT, replyTo: 'info@empowered.vote',
    });
    expect(WELCOME_REPLY_TO).toBe('info@empowered.vote');
  });
  it('contains no name: the function takes only a user id, and neither version has placeholders', () => {
    expect(sendWelcomeEmail.length).toBe(1);
    expect(WELCOME_SUBJECT).toBe('Your Empowered Vote Connect account is ready');
    for (const body of [WELCOME_HTML, WELCOME_TEXT]) {
      expect(body).not.toMatch(/\$\{|{{|%s|\[name\]/i);
      expect(body).toContain('Other members only see your public name.');
      // replies now reach info@ through the reply-to header, so the email may say "reply"
      expect(body).toContain('reply to this email or write to info@empowered.vote');
      expect(body).not.toMatch(/cannot receive replies/i);
    }
  });
  it('the HTML card: logo with alt text, Sign in link, and the button below the vault note', () => {
    expect(WELCOME_HTML).toContain('alt="Empowered Vote"');
    expect(WELCOME_HTML).toContain('href="https://login.empowered.vote/login"');
    expect(WELCOME_HTML).toContain('>Sign in<');
    expect(WELCOME_HTML.indexOf('sealed in a vault')).toBeGreaterThan(-1);
    expect(WELCOME_HTML.indexOf('sealed in a vault')).toBeLessThan(WELCOME_HTML.indexOf('>Sign in<'));
    expect(WELCOME_TEXT).toContain('https://login.empowered.vote/login');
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
