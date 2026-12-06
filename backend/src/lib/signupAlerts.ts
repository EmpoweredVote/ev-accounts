/**
 * Email alert when sign-up or login fails on OUR side (go-live 2026-12-04, chosen over a twice-daily manual check).
 *
 * WHAT COUNTS: any 5xx answer on /api/auth/* or /api/signup/* (server errors, VAULT_FAILED, SAVE_FAILED, an outside
 * service down), and a welcome email that did not go out. 4xx answers are normal (wrong password, bad invite code,
 * rate limited) and are ignored.
 *
 * HOW OFTEN: the first failure is emailed at once. After that, at most one email per hour: failures in between are
 * counted and sent together when the hour is up. A quiet hour sends nothing.
 *
 * 🔴 NO PERSONAL DATA in the email: only the method, the ROUTE PATTERN (`/reset/:token`, never the real path, so a
 * token in a URL can never reach an inbox), the status, an error code, counts and times. No IPs, ids or emails.
 *
 * Recipients: JOB_HEALTH_ALERT_TO, else ADMIN_EMAIL (the same as the job-health alarm). The counter lives in the
 * process: with more than one server copy, each copy sends its own hourly email.
 */
import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { sendEmail } from './emailService.js';

export interface AlerterDeps {
  send: (o: { to: string[]; subject: string; html: string }) => Promise<boolean>;
  now: () => number;
  recipients: () => string[];
  schedule: (fn: () => void, ms: number) => void;
}

export interface Alerter {
  record: (step: string, kind: string) => void;
  /** Resolves when any send in progress has finished (tests; never needed in production). */
  idle: () => Promise<void>;
}

const HOUR = 60 * 60 * 1000;

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hhmm = (t: number) => new Date(t).toISOString().slice(11, 16);

export function createSignupAlerter(deps: AlerterDeps, windowMs = HOUR): Alerter {
  const counts = new Map<string, { n: number; first: number; last: number }>();
  let lastSent: number | undefined;
  let timerPending = false;
  let inflight: Promise<void> = Promise.resolve();
  let warnedNoRecipient = false;

  function flushNow(): void {
    if (counts.size === 0) return;
    const snapshot = [...counts.entries()];
    counts.clear();
    lastSent = deps.now();
    inflight = inflight.then(() => send(snapshot)).catch((err) => {
      console.error('[signupAlerts] alert failed:', err);
    });
  }

  async function send(snapshot: Array<[string, { n: number; first: number; last: number }]>): Promise<void> {
    const total = snapshot.reduce((s, [, c]) => s + c.n, 0);
    const lines = snapshot.map(([key, c]) => `${c.n} × ${key} (first ${hhmm(c.first)}, last ${hhmm(c.last)} UTC)`);
    const to = deps.recipients();
    if (to.length === 0) {
      if (!warnedNoRecipient) {
        warnedNoRecipient = true;
        console.warn('[signupAlerts] neither JOB_HEALTH_ALERT_TO nor ADMIN_EMAIL is set — sign-up error alerts are not emailed');
      }
      return;
    }
    const subject = `Sign-up and login errors: ${total} in the last hour`;
    const html = `<p>Sign-up or login failed on our side:</p>
<ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('\n')}</ul>
<p>500 = our code or the database; 502/503 = usually an outside service (WorkOS, the address lookup).
Where to look: Render logs for <code>ev-accounts-api</code> at those times, and
<code>docs/signup-redesign-go-live.md</code> section 4 (ev-accounts).</p>
<p>At most one of these emails is sent per hour. Wrong passwords and bad invite codes are never counted.</p>`;
    const ok = await deps.send({ to, subject, html });
    // When the email cannot be sent, the Render log is the only copy.
    if (!ok) console.error('[signupAlerts] alert email NOT sent:', lines.join(' | '));
  }

  function record(step: string, kind: string): void {
    const t = deps.now();
    const key = `${kind} · ${step}`;
    const c = counts.get(key);
    if (c) { c.n += 1; c.last = t; } else counts.set(key, { n: 1, first: t, last: t });

    if (lastSent === undefined || t - lastSent >= windowMs) {
      flushNow();
    } else if (!timerPending) {
      timerPending = true;
      deps.schedule(() => { timerPending = false; flushNow(); }, lastSent + windowMs - t);
    }
  }

  return { record, idle: () => inflight };
}

/** Express middleware: records every 5xx answered under the path it is mounted on. */
export function signupErrorWatch(alerter: Pick<Alerter, 'record'>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const base = req.baseUrl; // captured now: express resets it when an error leaves the router
    res.on('finish', () => {
      if (res.statusCode < 500) return;
      const pattern = (req.route as { path?: unknown } | undefined)?.path;
      const step = `${req.method} ${base}${typeof pattern === 'string' ? pattern : ''}`;
      const code = typeof res.locals.errorCode === 'string' ? ` ${res.locals.errorCode}` : '';
      try { alerter.record(step, `HTTP ${res.statusCode}${code}`); } catch { /* an alert must never break a response */ }
    });
    next();
  };
}

/** The production alerter. */
export const signupAlerts: Alerter = createSignupAlerter({
  send: (o) => sendEmail(o),
  now: () => Date.now(),
  recipients: () => (process.env.JOB_HEALTH_ALERT_TO || process.env.ADMIN_EMAIL || '')
    .split(',').map((a) => a.trim()).filter(Boolean),
  schedule: (fn, ms) => { setTimeout(fn, ms).unref(); },
});
