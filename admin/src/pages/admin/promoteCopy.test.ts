import { describe, it, expect } from 'vitest';
import { promoteCopy } from './promoteCopy';

describe('promoteCopy', () => {
  it('redesign off: the old wording, unchanged', () => {
    const c = promoteCopy(false);
    expect(c.button).toBe('Promote to Connected');
    expect(c.success({})).toBe('Account successfully promoted to Connected tier.');
  });
  it('redesign on: an invite, and it never claims the account is already Connect', () => {
    const c = promoteCopy(true);
    expect(c.confirm).toBe('Send invite');
    expect(c.question('Ada')).toContain('Only this account can use it');
    expect(c.success({ email_sent: true, reused: false })).toBe('Invite sent. The account becomes Connect when the member finishes.');
    expect(c.success({ email_sent: true, reused: true })).toMatch(/^Invite re-sent/);
    expect(c.success({ email_sent: false })).toMatch(/didn't send/);
    expect(c.success({ email_sent: true })).not.toMatch(/promoted/i);
  });
});
