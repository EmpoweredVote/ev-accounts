/**
 * Admin "Promote to Connect" under the sign-up redesign: a Connect invite LOCKED to one account (CA_0460).
 *
 * A Connect account needs a public name and a sealed legal name and address that only the member can give, so an
 * admin no longer makes the account Connect directly. The admin grants it: this makes (or re-uses) a code that only
 * that account can claim and emails the member a link. The member finishes through the normal upgrade.
 *
 * 🔴 NO NAMES IN THE EMAIL (same rule as welcomeEmail.ts): the function takes only ids. The code goes to the member
 * and nowhere else — not in the result, not in a log. The link puts it after `#`, which no server ever receives.
 */
import { adminRpc } from './supabase.js';
import { getAccountEmail } from './accountEmail.js';
import { sendEmail } from './emailService.js';
import { env } from './env.js';
import { renderEmailHtml, renderEmailText, type EmailParts } from './emailLayout.js';

export const CONNECT_INVITE_SUBJECT = "You're invited to Empowered Vote Connect";

export const CONNECT_INVITE_REPLY_TO = 'info@empowered.vote';

/** Fixed wording; the only variable part is the link, which carries the code after `#`. */
function inviteParts(link: string): EmailParts {
  return {
    heading: "You're invited to Empowered Vote Connect",
    paragraphs: [
      "Connect is where verified people take part in civic discussion, under a public name that isn't their real name.",
      // Same advice as the public-name screen (admin/src/pages/signup/copy.ts, name.intro): "Pick one that doesn't reveal who you are."
      "To finish, you'll enter your real name and home address, which we keep sealed, then choose the name other members will see. Pick one that doesn't reveal who you are.",
    ],
    note: { lead: 'This invite works only for your account.', rest: 'Sign in with this email address first. It lasts 30 days.' },
    button: { label: 'Finish joining Connect', url: link },
    footer: "If you weren't expecting this, you can ignore it, or reply to this email.",
  };
}

export interface InviteResult { emailSent: boolean; expiresAt: string; reused: boolean }

export async function inviteToConnect(adminId: string, targetUserId: string): Promise<InviteResult> {
  const { data, error } = await adminRpc('create_reserved_invite', { p_admin: adminId, p_target: targetUserId }, 'connect');
  if (error) {
    if (error.message === 'USER_NOT_FOUND') throw Object.assign(new Error('User not found'), { code: 'NOT_FOUND' });
    if (error.message === 'ALREADY_CONNECT') {
      throw Object.assign(new Error('User is already Connected or Empowered'), { code: 'ALREADY_CONNECTED' });
    }
    throw new Error(error.message);
  }
  const r = data as { code: string; expires_at: string; reused: boolean };

  let emailSent = false;
  const to = await getAccountEmail(targetUserId);
  if (to) {
    const link = `${env.LOGIN_URL}/signup#code=${encodeURIComponent(r.code)}`;
    const parts = inviteParts(link);
    emailSent = await sendEmail({
      to, subject: CONNECT_INVITE_SUBJECT, html: renderEmailHtml(parts), text: renderEmailText(parts), replyTo: CONNECT_INVITE_REPLY_TO,
    });
  }
  return { emailSent, expiresAt: r.expires_at, reused: r.reused };
}
