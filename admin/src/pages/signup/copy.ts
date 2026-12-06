/**
 * Every string of the redesigned sign-up flow, from the decision records (D20-D35). All of it is DRAFT copy
 * (Chris: "isn't quite there yet, but fine for now"); edits change strings here, not structure.
 */
export const COPY = {
  entry: {
    heading: 'Create your Empowered Vote account',
    intro: 'You can use Empowered Vote without an account. An account lets you save your progress, or take part.',
    informTitle: 'Inform · free',
    informBody: 'Save your answers and keep them in sync on every browser and device. Needs only an email and a password. No one else can see you.',
    informButton: 'Create an Inform account',
    connectTitle: 'Connect · invite only',
    connectBody: "Everything Inform does, plus taking part: post, comment and appear on leaderboards, under a public name that isn't your real name. Needs an invite code, your real name and your address, which we keep sealed.",
    connectNote: 'Connect is invite only for now. If someone gave you a code, enter it here.',
    connectButton: 'I have an invite code',
  },
  inform: {
    heading: 'Create your Inform account',
    intro: 'Save your progress and keep it in sync on every browser and device. No one else can see your account.',
    submit: 'Create account',
  },
  verify: {
    heading: 'Check your email',
    verifiedNotice: 'Email verified. Your account is saved, so if you stop now you can finish later with the same invite code.',
  },
  code: {
    heading: 'Join Empowered Vote Connect',
    explainer: [
      'Connect is where verified people discuss civic issues.',
      'You take part under a public name that is not your real name, so other members cannot tell who you are.',
      'Your real name and address are kept sealed, so each person has one voice and everyone is accountable.',
    ],
    accepted: 'Code accepted',
    errors: {
      not_found: "We can't find that code. Check for typos. Codes look like ABCD-1234.",
      used: 'This code has already been used. Each code works once. Ask the person who gave it to you for a new one.',
      expired: 'This code has expired. Codes last 30 days. Ask the person who gave it to you for a new one.',
      own_code: "This code was created by your own account, so you can't use it. Use a code that someone else gave you.",
      reserved: 'This invite was sent to one particular account. Sign in with the email address it was sent to, then open the link in that email again.',
      rate: 'Too many tries. Please wait a few minutes and try again.',
      down: "We couldn't check the code right now. Please try again.",
    },
    reservedSignIn: 'Sign in',
  },
  who: {
    heading: 'Who you are, kept sealed',
    vaultHeading: 'Your name and address go into a sealed vault',
    nameLabel: 'Your full legal name',
    nameWhyLead: 'One real person, one voice.',
    nameWhy: 'Someone can be held accountable if the rules are broken.',
    addressLabel: 'Your home street address',
    addressWhyLead: 'Your own representatives and local issues.',
    addressWhy: 'We keep your voting districts and the location of the address you gave us, encrypted, so we can update your districts when the lines are redrawn. No P.O. boxes.',
    vaultRule: "No one at Empowered Vote can open it alone. It takes two of our four board members acting together, and every opening is logged. We never sell what's inside.",
    publicLead: 'Other members only see your public name.',
    publicRest: 'You choose it on the next step.',
    errors: {
      ADDRESS_NOT_FOUND: "We couldn't find that address. Check the number, street and ZIP code, and try again.",
      PO_BOX_REJECTED: "Please use your home street address. We can't accept P.O. boxes.",
      GEOCODER_UNAVAILABLE: "Address lookup isn't working right now. Nothing has been saved. Please try again in a few minutes. Your invite code is still good.",
    },
  },
  name: {
    heading: 'Choose your public name',
    intro: "This is the only name other members will see. Pick one that doesn't reveal who you are. Don't use your real name, your email, or anything people could trace back to you.",
    hint: '5 to 24 letters, numbers, - or _',
    limit: 'You can change it once every 30 days. After a change, a "renamed recently" tag shows beside it for 30 days.',
    suggestAnother: 'Suggest another',
    suggestOne: 'Suggest one for me',
    submit: 'Create my Connect account',
    retry: 'Try again',
    errors: {
      taken: 'That name is taken. Try another, or tap Suggest another.',
      blocked: "That name isn't allowed. Please choose a different one.",
      bad_shape: 'Use 5 to 24 letters, numbers, - or _.',
    },
    saveFailed: "We couldn't save your details safely, so we saved nothing. Please try again. If this keeps happening, contact us.",
    signedOut: 'Your sign-in ran out, so nothing was saved. Sign in again, then open your invite link to finish.',
    sessionUnavailable: "We couldn't reach the sign-in service, so nothing was saved. Please try again in a moment.",
    race: {
      used: ['Someone used this code first.', "Your email is verified, so your account is safe.", "You don't have a Connect account yet. Ask for a new code, enter it below, and we'll finish setting you up."],
      other: ["Your email is verified, so your account is safe.", "You don't have a Connect account yet. Enter a code below, and we'll finish setting you up."],
      label: 'New invite code',
      button: 'Finish',
    },
  },
  done: {
    newIntro: 'Your Connect account is ready.',
    upgradeIntro: 'Your account is now a Connect account. Your answers, XP and gems came with you.',
    sealed: 'Your real name and address are sealed in the vault. You can change your public name once every 30 days from your profile.',
    noDistrict: "We couldn't match your address to a district we cover yet. You can still use Connect. Local features will appear once we cover your area.",
    toProfile: 'Go to my profile',
    emailSent: "We've sent a confirmation to your email.",
    emailNotSent: "We couldn't send a confirmation email just now. Your account is ready anyway.",
  },
  startedAlready: 'You already started signing up with this email. Sign in to finish.',
} as const;

export function stepLabel(n: number, total: number): string {
  return `Step ${n} of ${total}`;
}
