/**
 * The one welcome email for a new Connect account (sign-up redesign D28, D34; look: sign-up polish 2026-12-04).
 *
 * 🔴 NO NAMES IN IT. Not the public name, not the legal name: an email goes to a real address held by an email
 * provider, and a pseudonym in the body would hand that provider the very link this redesign keeps apart.
 * The function takes no name argument, so a name cannot be put in by mistake.
 *
 * The sender is noreply@, which cannot receive mail, so replies go to info@ through the reply-to header. That is
 * what lets the footer say "reply to this email" (Phase 6 had removed it while there was no reply-to).
 *
 * The look (tables, inline styles, logo with alt text, teal note, yellow button) is in emailLayout.ts.
 */
import { sendEmail } from './emailService.js';
import { getAccountEmail } from './accountEmail.js';
import { signupAlerts } from './signupAlerts.js';
import { renderEmailHtml, renderEmailText, EV_REPLY_TO, type EmailParts } from './emailLayout.js';

export const WELCOME_SUBJECT = 'Your Empowered Vote Connect account is ready';
export const WELCOME_REPLY_TO = EV_REPLY_TO;

const SIGN_IN_URL = 'https://login.empowered.vote/login';

const LINES = {
  heading: 'Your Connect account is ready',
  intro: 'You can now post, comment and appear on leaderboards under the public name you chose.',
  sealedLead: 'Your real name and address are sealed in a vault.',
  sealedRest: 'Other members only see your public name.',
  notYou: "If you didn't create this account, reply to this email or write to info@empowered.vote right away.",
} as const;

const PARTS: EmailParts = {
  heading: LINES.heading,
  paragraphs: [LINES.intro],
  note: { lead: LINES.sealedLead, rest: LINES.sealedRest },
  button: { label: 'Sign in', url: SIGN_IN_URL },
  footer: LINES.notYou,
};

// The layout lives in emailLayout.ts (shared with the Connect invite). emailLayout.test.ts pins this output to the
// exact bytes it had before the move.
export const WELCOME_HTML = renderEmailHtml(PARTS);
export const WELCOME_TEXT = renderEmailText(PARTS);

/** Never throws; a failed send never changes the sign-up result. Returns whether an email was sent. */
export async function sendWelcomeEmail(userId: string): Promise<boolean> {
  // A missed welcome email raises an alert (no id or address in it): it failed silently on 2026-12-04.
  try {
    const to = await getAccountEmail(userId);
    if (!to) { signupAlerts.record('welcome email', 'not sent (no address found)'); return false; }
    const sent = await sendEmail({ to, subject: WELCOME_SUBJECT, html: WELCOME_HTML, text: WELCOME_TEXT, replyTo: WELCOME_REPLY_TO });
    if (!sent) signupAlerts.record('welcome email', 'not sent (send failed)');
    return sent;
  } catch (err) {
    console.error('[welcomeEmail] failed:', err);
    signupAlerts.record('welcome email', 'not sent (error)');
    return false;
  }
}
