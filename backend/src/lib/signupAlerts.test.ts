import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import express from 'express';
import request from 'supertest';
import { createSignupAlerter, signupErrorWatch, type AlerterDeps } from './signupAlerts.js';

const HOUR = 60 * 60 * 1000;

function harness(recipients: string[] = ['ops@example.org']) {
  let t = Date.UTC(2026, 11, 4, 14, 0, 0);
  const sent: Array<{ to: string[]; subject: string; html: string }> = [];
  const timers: Array<{ at: number; fn: () => void }> = [];
  const deps: AlerterDeps = {
    send: vi.fn(async (o) => { sent.push(o); return true; }),
    now: () => t,
    recipients: () => recipients,
    schedule: (fn, ms) => { timers.push({ at: t + ms, fn }); },
  };
  const alerter = createSignupAlerter(deps, HOUR);
  const advance = async (ms: number) => {
    t += ms;
    const due = timers.filter((x) => x.at <= t);
    for (const tm of due) { timers.splice(timers.indexOf(tm), 1); tm.fn(); }
    await alerter.idle();
  };
  return { alerter, deps, sent, advance, timers };
}

describe('createSignupAlerter', () => {
  it('the first failure is emailed at once, with its step and count', async () => {
    const h = harness();
    h.alerter.record('POST /api/signup/finish', 'HTTP 500 VAULT_FAILED');
    await h.alerter.idle();
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]!.to).toEqual(['ops@example.org']);
    expect(h.sent[0]!.subject).toBe('Sign-up and login errors: 1 in the last hour');
    expect(h.sent[0]!.html).toContain('1 × HTTP 500 VAULT_FAILED · POST /api/signup/finish');
  });

  it('at most one email an hour: later failures are held, then sent together', async () => {
    const h = harness();
    h.alerter.record('POST /api/signup/finish', 'HTTP 500 SAVE_FAILED');
    await h.alerter.idle();
    h.alerter.record('POST /api/signup/finish', 'HTTP 500 SAVE_FAILED');
    h.alerter.record('POST /api/auth/signup', 'HTTP 502');
    h.alerter.record('POST /api/signup/finish', 'HTTP 500 SAVE_FAILED');
    await h.alerter.idle();
    expect(h.sent).toHaveLength(1); // still only the first
    await h.advance(HOUR - 1);
    expect(h.sent).toHaveLength(1);
    await h.advance(1);
    expect(h.sent).toHaveLength(2);
    expect(h.sent[1]!.subject).toBe('Sign-up and login errors: 3 in the last hour');
    expect(h.sent[1]!.html).toContain('2 × HTTP 500 SAVE_FAILED · POST /api/signup/finish');
    expect(h.sent[1]!.html).toContain('1 × HTTP 502 · POST /api/auth/signup');
  });

  it('a quiet hour sends nothing, and the next failure after it is emailed at once', async () => {
    const h = harness();
    h.alerter.record('A', 'HTTP 500');
    await h.alerter.idle();
    await h.advance(2 * HOUR);
    expect(h.sent).toHaveLength(1);
    h.alerter.record('B', 'HTTP 500');
    await h.alerter.idle();
    expect(h.sent).toHaveLength(2);
  });

  it('no recipient configured: no email, one warning, no crash', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const h = harness([]);
    h.alerter.record('A', 'HTTP 500');
    h.alerter.record('A', 'HTTP 500');
    await h.alerter.idle();
    await h.advance(HOUR);
    expect(h.deps.send).not.toHaveBeenCalled();
    expect(warn.mock.calls.filter((c) => String(c[0]).includes('[signupAlerts]'))).toHaveLength(1);
    warn.mockRestore();
  });

  it('a failed send logs the lines (the log is then the only copy) and never throws', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const h = harness();
    vi.mocked(h.deps.send).mockResolvedValueOnce(false);
    h.alerter.record('POST /api/signup/finish', 'HTTP 500');
    await h.alerter.idle();
    expect(err.mock.calls.some((c) => String(c.join(' ')).includes('1 × HTTP 500 · POST /api/signup/finish'))).toBe(true);
    err.mockRestore();
  });

  it('step and kind text is escaped in the email', async () => {
    const h = harness();
    h.alerter.record('<script>', 'HTTP 500');
    await h.alerter.idle();
    expect(h.sent[0]!.html).not.toContain('<script>');
    expect(h.sent[0]!.html).toContain('&lt;script&gt;');
  });
});

describe('signupErrorWatch middleware', () => {
  let recorded: Array<[string, string]>;
  const fake = { record: (s: string, k: string) => { recorded.push([s, k]); } };
  beforeEach(() => { recorded = []; });

  function app() {
    const a = express();
    const r = express.Router();
    r.post('/finish', (_q, res) => { res.locals.errorCode = 'VAULT_FAILED'; res.status(500).json({ code: 'VAULT_FAILED' }); });
    r.post('/reset/:token', (_q, res) => { res.status(500).end(); });
    r.post('/login', (_q, res) => { res.status(401).end(); });
    r.post('/boom', () => { throw new Error('x'); });
    r.post('/ok', (_q, res) => { res.status(201).end(); });
    a.use('/api/signup', signupErrorWatch(fake), r);
    const other = express.Router();
    other.post('/x', (_q, res) => { res.status(500).end(); });
    a.use('/api/other', other);
    return a;
  }
  const settle = () => new Promise((r) => setTimeout(r, 5));

  it('a 5xx is recorded with method, route pattern and the error code', async () => {
    await request(app()).post('/api/signup/finish?x=1');
    await settle();
    expect(recorded).toEqual([['POST /api/signup/finish', 'HTTP 500 VAULT_FAILED']]);
  });
  it('the route PATTERN is recorded, never the real path (no tokens in an email)', async () => {
    await request(app()).post('/api/signup/reset/SECRET-TOKEN-123');
    await settle();
    expect(recorded).toEqual([['POST /api/signup/reset/:token', 'HTTP 500']]);
    expect(JSON.stringify(recorded)).not.toContain('SECRET-TOKEN-123');
  });
  it('a thrown error (500 from express) is recorded', async () => {
    await request(app()).post('/api/signup/boom');
    await settle();
    expect(recorded).toHaveLength(1);
    expect(recorded[0]![1]).toBe('HTTP 500');
  });
  it('4xx and 2xx are not recorded (wrong passwords and bad codes are normal)', async () => {
    await request(app()).post('/api/signup/login');
    await request(app()).post('/api/signup/ok');
    await settle();
    expect(recorded).toEqual([]);
  });
  it('routes the watch is not mounted on are not recorded', async () => {
    await request(app()).post('/api/other/x');
    await settle();
    expect(recorded).toEqual([]);
  });
});

describe('the server uses it', () => {
  it('index.ts mounts the watch on /api/auth and /api/signup', () => {
    const src = readFileSync(new URL('../index.ts', import.meta.url), 'utf8');
    expect(src).toContain("app.use('/api/auth', signupErrorWatch(signupAlerts), authRouter);");
    expect(src).toContain("app.use('/api/signup', signupErrorWatch(signupAlerts), signupRedesignRouter);");
  });
});
