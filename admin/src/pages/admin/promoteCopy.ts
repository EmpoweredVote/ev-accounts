/**
 * Wording for the admin "Promote to Connect" action. With the sign-up redesign on, the action sends a Connect invite
 * locked to the account (backend CA_0460): the member finishes by giving their real name, address and public name,
 * so the account is NOT Connect the moment the admin clicks.
 */
export interface PromoteCopy {
  button: string;
  title: string;
  question: (name: string) => string;
  confirm: string;
  busy: string;
  success: (r: { email_sent?: boolean; reused?: boolean }) => string;
}

export function promoteCopy(redesign: boolean): PromoteCopy {
  if (!redesign) {
    return {
      button: 'Promote to Connected',
      title: 'Promote to Connected',
      question: (name) => `Promote ${name} from Inform to Connected tier?`,
      confirm: 'Promote to Connected',
      busy: 'Promoting...',
      success: () => 'Account successfully promoted to Connected tier.',
    };
  }
  return {
    button: 'Invite to Connect',
    title: 'Invite to Connect',
    question: (name) =>
      `Send ${name} a Connect invite? Only this account can use it. They finish by entering their real name, home address and a public name, and become Connect when they do.`,
    confirm: 'Send invite',
    busy: 'Sending...',
    success: (r) =>
      r.email_sent
        ? `Invite ${r.reused ? 're-sent' : 'sent'}. The account becomes Connect when the member finishes.`
        : "The invite is ready, but the email didn't send. Try again in a few minutes; the same invite will be re-sent.",
  };
}
