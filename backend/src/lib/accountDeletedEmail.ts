/**
 * The confirmation email sent after a member deletes their account.
 *
 * 🔴 NO NAMES AND NO ADDRESS IN IT. The function takes no argument, so nothing about the person can be put in by
 * mistake. The sender is noreply@, which cannot receive mail, so the caller sends it with ACCOUNT_DELETED_REPLY_TO
 * as the reply-to (the copy says "reply to this email").
 *
 * There is nothing for the member to do, so it has no button. The look is in emailLayout.ts.
 */
import { renderEmailHtml, renderEmailText, type EmailParts } from './emailLayout.js';
import { WELCOME_REPLY_TO } from './welcomeEmail.js';

export const ACCOUNT_DELETED_SUBJECT = 'Your Empowered Vote account has been deleted';
export const ACCOUNT_DELETED_REPLY_TO = WELCOME_REPLY_TO;
export const ACCOUNT_DELETED_FOOTER = `If you did not ask for this, write to ${WELCOME_REPLY_TO} right away.`;

const BODY =
  'Your account has been deleted, as you asked. We have erased your public name, your sign-in details and the ' +
  'private details you gave us. Your public name stays reserved for 90 days so nobody else can use it, then it is ' +
  'released. If you did not ask for this, reply to this email.';

const PARTS: EmailParts = {
  heading: ACCOUNT_DELETED_SUBJECT,
  paragraphs: [BODY],
  footer: ACCOUNT_DELETED_FOOTER,
};

export function renderAccountDeletedEmail(): { subject: string; html: string; text: string } {
  return { subject: ACCOUNT_DELETED_SUBJECT, html: renderEmailHtml(PARTS), text: renderEmailText(PARTS) };
}
