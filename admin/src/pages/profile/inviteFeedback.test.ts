/**
 * Task 3 of docs/superpowers/plans/2026-12-14-invite-keys-phase-0.md.
 *
 * 🔴 THE DEFECT WAS SILENCE, NOT FAILURE. ProfilePage's handleGenerate carried
 * `catch { /* CAP_REACHED or rate limit *\/ }` — an empty block — so a route that returned
 * 500 on every call produced a screen that did nothing whatsoever. Every assertion below
 * exists to make a silent outcome impossible.
 */
import { describe, it, expect } from 'vitest';
import { inviteFeedbackMessage } from './inviteFeedback';

function apiError(message: string, extra: { code?: string; status?: number } = {}): Error {
  return Object.assign(new Error(message), extra);
}

describe('inviteFeedbackMessage', () => {
  it('maps CAP_REACHED to a line about keys, not a status code', () => {
    const msg = inviteFeedbackMessage(apiError('API error: 409', { code: 'CAP_REACHED', status: 409 }));

    expect(msg).toMatch(/key/i);
    expect(msg).not.toMatch(/409|API error/);
  });

  // Review Focus 5 — the limiter allows 10 a day; a member who hits it must be told so.
  it('maps RATE_LIMIT_EXCEEDED to a line about trying again later', () => {
    const msg = inviteFeedbackMessage(apiError('API error: 429', { code: 'RATE_LIMIT_EXCEEDED', status: 429 }));

    expect(msg).toMatch(/again/i);
    expect(msg).not.toMatch(/429/);
  });

  // Review Focus 5 — these two mean different things and need different fixes: one is
  // "you are not a Connect member", the other is "your account is not verified yet".
  it('maps CONNECTED_REQUIRED and CONNECTED_UNVERIFIED to distinct lines', () => {
    const required = inviteFeedbackMessage(apiError('x', { code: 'CONNECTED_REQUIRED', status: 403 }));
    const unverified = inviteFeedbackMessage(apiError('x', { code: 'CONNECTED_UNVERIFIED', status: 403 }));

    expect(required).not.toBe(unverified);
    expect(unverified).toMatch(/verif/i);
  });

  // ⚠ THIS TEST'S NAME USED TO OVERSTATE WHAT IT PROVED. VALIDATION_ERROR was not in the
  // code map at all; the case passed through the generic message fallback. That worked only
  // because the route happens to attach a human sentence, and it was one route change away
  // from showing "Your invite code could not be created." for a name that is too long.
  // The three cases below pin the behaviour the name claims.
  it('prefers the server sentence for VALIDATION_ERROR, which names the actual problem', () => {
    const msg = inviteFeedbackMessage(
      apiError('That name is too long — 50 characters at most', { code: 'VALIDATION_ERROR', status: 422 }),
    );

    expect(msg).toMatch(/too long/i);
  });

  it('still says something specific for VALIDATION_ERROR with no server sentence', () => {
    const msg = inviteFeedbackMessage(apiError('', { code: 'VALIDATION_ERROR', status: 422 }));

    expect(msg).toMatch(/name/i);
    expect(msg).not.toMatch(/could not be created/i); // not the catch-all line
  });

  it('does not show apiFetch\'s status-code fallback for VALIDATION_ERROR', () => {
    const msg = inviteFeedbackMessage(apiError('API error: 422', { code: 'VALIDATION_ERROR', status: 422 }));

    expect(msg).not.toMatch(/API error/i);
    expect(msg).toMatch(/name/i);
  });

  it('maps NOT_CONNECTED to its own line', () => {
    expect(inviteFeedbackMessage(apiError('x', { code: 'NOT_CONNECTED', status: 403 }))).toMatch(/Connected/i);
  });

  it('falls back to the server message when the code is unrecognised', () => {
    const msg = inviteFeedbackMessage(apiError('The season is closed', { code: 'SOMETHING_NEW', status: 409 }));

    expect(msg).toBe('The season is closed');
  });

  it('falls back to the server message when there is no code at all', () => {
    expect(inviteFeedbackMessage(apiError('Session expired'))).toBe('Session expired');
  });

  it('falls back to a generic line when there is no message and no code', () => {
    expect(inviteFeedbackMessage(apiError(''))).toMatch(/\w/);
  });

  it('does not show the raw "API error: NNN" fallback apiFetch builds', () => {
    const msg = inviteFeedbackMessage(apiError('API error: 500', { status: 500 }));

    expect(msg).not.toMatch(/API error/);
  });

  // The guard. If this can ever return '', the screen goes silent again.
  it.each([
    [apiError('', { code: 'CAP_REACHED' })],
    [apiError('')],
    [new Error()],
    [null],
    [undefined],
    ['a bare string'],
    [{ code: 'CAP_REACHED' }],
  ])('never returns an empty string for %o', (err) => {
    const msg = inviteFeedbackMessage(err);

    expect(typeof msg).toBe('string');
    expect(msg.trim().length).toBeGreaterThan(0);
  });
});
