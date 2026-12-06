# Sign-up polish: welcome email, no extra "Continue", the name-and-address screen

Date: 2026-12-04. Author: Chris Andrews (with Claude). Status: proposed.

The redesigned sign-up is live in production. Three small changes, chosen by Chris from prototypes in the preview
mode (`/signup/prototype`, development only, deleted before merge).

## Why

- The welcome email is three plain lines. It should look like it comes from Empowered Vote.
- After the email code, a whole screen exists only to say "Email verified" and offer "Continue". It is a wasted step.
- The name-and-address screen is a wall of text. People should see at a glance that what they type goes into a
  sealed vault, and that other members only see their public name.

## Goals, non-goals, anti-goals

- Goals: the three changes above, with the flag-off paths unchanged.
- Non-goals: new privacy claims; changes to the Inform flow (it already goes straight on after the code);
  other copy in `copy.ts`.
- Anti-goals: any claim stronger than today's (the go-live doc §7 privacy goal is still open); a name in the email;
  more colours on the screen than it needs.

## Approaches considered

**Name-and-address screen.** Round 1: A (two reason cards + vault strip), B (vault picture), C (reasons on request).
Chris preferred A, liked B's vault idea, no emojis. Round 2 built A's layout with three vault treatments (who-can-see
rows, sealed-vs-public boxes, a drawn vault door); Chris picked sealed-vs-public. Round 3 (D) put the two fields
inside the vault. Round 4 applied a quieter pass (Impeccable): one accent colour. **Chosen: D, quiet version.**

**Email.** Branded card, dark banner with next steps, plain letter; then a calm card. **Chosen: calm card**, with
the Sign in button below the vault note, and replies going to info@empowered.vote.

**No extra Continue.** One sensible way: verify goes straight to the name-and-address screen and the notice moves
onto it.

## The design

### 1. Name-and-address screen (`ConnectFlow.tsx`, screen `who`)

Top to bottom:

1. Step counter and heading, unchanged ("Who you are, kept sealed").
2. Only when arriving from the email code: a quiet status line (grey text, teal tick, `role="status"`):
   "Email verified. Your account is saved, so if you stop now you can finish later with the same invite code."
3. The vault: one panel, pale teal background, thin teal border. Heading with a teal lock icon:
   "Your name and address go into a sealed vault". Inside it:
   - Legal name field. Under it (`#su-legal-why`): person icon, **"One real person, one voice."** "Someone can be
     held accountable if the rules are broken."
   - Address field. Under it (`#su-address-why`): map-pin icon, **"Your own representatives and local issues."**
     "We keep your voting districts and an encrypted map point. No P.O. boxes." The "We'll place you in …" line and
     address errors stay under this field, as today.
   - A divider, then four small person icons with two lit in teal, and: "No one at Empowered Vote can open it alone.
     It takes two of our four board members acting together, and every opening is logged. We never sell what's
     inside."
4. Outside the vault, grey: eye-off icon, **"Other members only see your public name."** "You choose it on the next
   step."
5. Continue (yellow), unchanged behaviour.

Colour rule: teal means sealed and appears only on the vault; yellow only on the action; everything else neutral.
Icons are drawn SVGs, `aria-hidden`; no emoji. Works in light and dark mode and at 375 px with no sideways scroll.

### 2. No extra "Continue"

- `onVerified` goes straight to `who`. The `verified` screen and its `stepFor` entry are removed; the counter stays
  "Step 4 of 5" on `who`. Focus moves to the `who` heading (the existing `StepHeading` behaviour).
- The verified line shows only on the five-step path, right after the code; not on the upgrade path.
- The `who` screen's Back button: on the five-step path the account already exists and the email is verified, so
  there is nothing useful to go back to. **My call: no Back button there**; the upgrade path keeps Back to the code.

### 3. Welcome email (`backend/src/lib/welcomeEmail.ts`)

- Calm card, table layout, inline styles: logo (hosted at `login.empowered.vote/Empowered_Vote_Logo_2026.png`,
  alt text "Empowered Vote"), heading "Your Connect account is ready", one sentence ("You can now post, comment and
  appear on leaderboards under the public name you chose."), the pale teal vault note, then the yellow **Sign in**
  button linking to `https://login.empowered.vote/login`.
- Footer: "If you didn't create this account, reply to this email or write to info@empowered.vote right away."
  The "cannot receive replies" line goes.
- Replies: `sendEmail` gains an optional `replyTo` (sent to Resend as `reply_to`); the welcome email sets it to
  `info@empowered.vote`. The sender stays `noreply@empowered.vote`. Other callers are unchanged.
- **My call:** also send a plain-text version (`text`) of the same words, which helps inbox delivery and readers
  that block HTML. `sendEmail` gains an optional `text`.
- Still no name in the email; the function still takes no name argument. Subject unchanged.

## Constraints

- Live in production: anything merged reaches real people. Flag-off paths must keep working (tests cover them).
- Accessibility: labels, `aria-describedby` on both help lines (tests check `#su-legal-why`), focus on new headings.
- No production writes without Chris's go at that moment. A real-inbox test of the email sends one email through
  the production email account to a plus-address of Chris's; ask first.

## Left to the builder

- Where the icon SVGs live (a small shared file next to `ui.tsx` is fine).
- Exact Tailwind classes, carried over from the prototype.
- Test updates: `connect.test.tsx` (the four-screen walk, verify tests, the new status line, no `verified` screen),
  `welcomeEmail.test.ts` (no name, reply-to set, info@ line present, Sign in link), and an `emailService` test for
  `reply_to`/`text` if one exists.
- Delete `admin/src/pages/signup/prototype/` and its route before the PR.
