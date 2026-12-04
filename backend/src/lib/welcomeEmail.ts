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
 * Email HTML: tables and inline styles only. Images may be blocked, so the logo has alt text and nothing else
 * depends on it. Colours: neutrals, teal only on the sealed-vault note, yellow only on the Sign in button.
 */
import { sendEmail } from './emailService.js';
import { getAccountEmail } from './accountEmail.js';
import { signupAlerts } from './signupAlerts.js';

export const WELCOME_SUBJECT = 'Your Empowered Vote Connect account is ready';
export const WELCOME_REPLY_TO = 'info@empowered.vote';

const SIGN_IN_URL = 'https://login.empowered.vote/login';
const LOGO_URL = 'https://login.empowered.vote/Empowered_Vote_Logo_2026.png';
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

const LINES = {
  heading: 'Your Connect account is ready',
  intro: 'You can now post, comment and appear on leaderboards under the public name you chose.',
  sealedLead: 'Your real name and address are sealed in a vault.',
  sealedRest: 'Other members only see your public name.',
  notYou: "If you didn't create this account, reply to this email or write to info@empowered.vote right away.",
} as const;

export const WELCOME_HTML = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f3f4f6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f4f6;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border-radius:16px;">
<tr><td style="padding:32px 32px 0;"><img src="${LOGO_URL}" width="150" alt="Empowered Vote" style="display:block;border:0;width:150px;height:auto;"></td></tr>
<tr><td style="padding:28px 32px 0;${FONT}">
<h1 style="margin:0 0 10px;font-size:21px;line-height:28px;font-weight:700;color:#1c1c1c;">${LINES.heading}</h1>
<p style="margin:0;font-size:15px;line-height:23px;color:#374151;">${LINES.intro}</p>
</td></tr>
<tr><td style="padding:20px 32px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef5f7;border:1px solid #c4dde3;border-radius:12px;"><tr><td style="padding:14px 16px;${FONT}font-size:14px;line-height:21px;color:#1f5563;">
<strong style="color:#1c1c1c;">${LINES.sealedLead}</strong> ${LINES.sealedRest}
</td></tr></table>
</td></tr>
<tr><td style="padding:24px 32px 0;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-radius:10px;background:#FED12E;">
<a href="${SIGN_IN_URL}" style="display:inline-block;padding:12px 24px;${FONT}font-size:15px;font-weight:600;color:#1c1c1c;text-decoration:none;border-radius:10px;">Sign in</a>
</td></tr></table>
</td></tr>
<tr><td style="padding:28px 32px 32px;">
<p style="margin:0;${FONT}font-size:12px;line-height:18px;color:#6b7280;">${LINES.notYou}</p>
</td></tr>
</table>
</td></tr></table></body></html>`;

export const WELCOME_TEXT = [
  LINES.heading,
  '',
  LINES.intro,
  '',
  `${LINES.sealedLead} ${LINES.sealedRest}`,
  '',
  `Sign in: ${SIGN_IN_URL}`,
  '',
  LINES.notYou,
].join('\n');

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
