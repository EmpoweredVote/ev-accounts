import { describe, it, expect, vi } from 'vitest';

vi.mock('./emailService.js', () => ({ sendEmail: vi.fn() }));
vi.mock('./accountEmail.js', () => ({ getAccountEmail: vi.fn() }));
vi.mock('./signupAlerts.js', () => ({ signupAlerts: { record: vi.fn() } }));
import { renderAccountDeletedEmail, ACCOUNT_DELETED_REPLY_TO, ACCOUNT_DELETED_FOOTER } from './accountDeletedEmail.js';
import { WELCOME_REPLY_TO } from './welcomeEmail.js';

describe('renderAccountDeletedEmail', () => {
  const { subject, html, text } = renderAccountDeletedEmail();

  it('uses the fixed subject', () => {
    expect(subject).toBe('Your Empowered Vote account has been deleted');
  });
  it('says the name stays reserved for 90 days', () => {
    expect(text).toContain('90 days');
    expect(html).toContain('90 days');
  });
  it('carries the fixed body copy', () => {
    expect(text).toContain('Your account has been deleted, as you asked.');
    expect(text).toContain('If you did not ask for this, reply to this email.');
  });
  it('holds no address outside the footer and no unfilled placeholder', () => {
    expect(ACCOUNT_DELETED_FOOTER).toContain('@');
    expect(text.split(ACCOUNT_DELETED_FOOTER).join('')).not.toContain('@');
    expect(html.split(ACCOUNT_DELETED_FOOTER).join('')).not.toContain('@');
    expect(text).not.toContain('{{');
    expect(html).not.toContain('{{');
  });
  it('has no button', () => {
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('FED12E');
  });
  it('replies go to the same address as the welcome email', () => {
    expect(ACCOUNT_DELETED_REPLY_TO).toBe(WELCOME_REPLY_TO);
  });
});
