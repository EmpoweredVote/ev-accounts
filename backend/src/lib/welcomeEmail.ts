/**
 * The one welcome email for a new Connect account (sign-up redesign D28, D34).
 *
 * 🔴 NO NAMES IN IT. Not the public name, not the legal name: an email goes to a real address held by an email
 * provider, and a pseudonym in the body would hand that provider the very link this redesign keeps apart.
 * The function takes no name argument, so a name cannot be put in by mistake.
 */
import { sendEmail } from './emailService.js';
import { getAccountEmail } from './accountEmail.js';

export const WELCOME_SUBJECT = 'Your Empowered Vote Connect account is ready';

export const WELCOME_HTML = `<p>Your Connect account is ready. Sign in at login.empowered.vote.</p>
<p>Your real name and address are sealed in a vault. Other members only see the public name you chose.</p>
<p>If you didn't create this account, email info@empowered.vote right away. This address cannot receive replies.</p>`;

/** Never throws; a failed send never changes the sign-up result. Returns whether an email was sent. */
export async function sendWelcomeEmail(userId: string): Promise<boolean> {
  try {
    const to = await getAccountEmail(userId);
    if (!to) return false;
    return await sendEmail({ to, subject: WELCOME_SUBJECT, html: WELCOME_HTML });
  } catch (err) {
    console.error('[welcomeEmail] failed:', err);
    return false;
  }
}
