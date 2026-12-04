import { describe, it, expect, vi } from 'vitest';

vi.mock('./emailService.js', () => ({ sendEmail: vi.fn() }));
vi.mock('./accountEmail.js', () => ({ getAccountEmail: vi.fn() }));
vi.mock('./signupAlerts.js', () => ({ signupAlerts: { record: vi.fn() } }));
import { readFileSync } from 'node:fs';
import { WELCOME_HTML, WELCOME_TEXT } from './welcomeEmail.js';

// The welcome email as it was before its layout moved into emailLayout.ts (saved from #1771's code, 2026-12-04).
// Moving the layout must not change one character of what members receive.
const fixture = (f: string) => readFileSync(new URL(`./__fixtures__/${f}`, import.meta.url), 'utf8');

describe('emailLayout keeps the welcome email exactly as it was', () => {
  it('HTML is byte-identical', () => { expect(WELCOME_HTML).toBe(fixture('welcome-email.html')); });
  it('plain text is byte-identical', () => { expect(WELCOME_TEXT).toBe(fixture('welcome-email.txt')); });
});
