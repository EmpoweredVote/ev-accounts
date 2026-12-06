# Sign-up polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A branded welcome email with replies to info@, no extra "Continue" after the email code, and a clearer
name-and-address screen with the fields inside a sealed-vault panel.

**Architecture:** Backend: `sendEmail` gains optional `replyTo` and `text`; `welcomeEmail.ts` swaps its HTML for the
calm card. Admin: `ConnectFlow.tsx` drops the `verified` screen and renders the new `who` screen; strings live in
`copy.ts`, icons in a new `icons.tsx`. The prototype folder and route are deleted.

**Tech Stack:** TypeScript, Express backend (vitest), React + Tailwind admin (vitest + testing-library), Resend.

**Spec:** `docs/superpowers/specs/2026-12-04-signup-polish-design.md`

## Global Constraints

- Live in production; merge only when Chris asks. Flag-off paths unchanged.
- No name in the welcome email; `sendWelcomeEmail` keeps exactly one parameter (`userId`).
- No claim beyond: sealed vault; other members never see it; no one at Empowered Vote opens it alone; two of four
  board members acting together; every opening logged; never sold; districts + encrypted map point kept.
- No emoji; icons are inline SVG with `aria-hidden="true"`.
- Teal only on the vault, yellow only on the action button, everything else neutral.
- Help text ids stay `su-legal-why` and `su-address-why`, tied by `aria-describedby`.
- Commit with explicit pathspec: `git commit -F msg -- <paths>`.

## Review Focus

1. Address error after a failed lookup: still announced (`role="alert"`) and in the address field's
   `aria-describedby` alongside `su-address-why` (Task 3 test).
2. Back from the public-name screen to `who` after verifying: the "Email verified" line must not reappear (Task 2 test).
3. Images blocked in the email client: the logo has alt text "Empowered Vote" and nothing else depends on it (Task 1 test).
4. Other `sendEmail` callers: the Resend body has no `reply_to` or `text` key when they are not given (Task 1 test).
5. Dark mode and 375 px width: no sideways scroll, readable contrast (Task 4 visual check).

---

### Task 1: Welcome email (calm card, reply-to, plain text)

**Files:**
- Modify: `backend/src/lib/emailService.ts`
- Modify: `backend/src/lib/welcomeEmail.ts`
- Test: `backend/src/lib/welcomeEmail.test.ts`, create `backend/src/lib/emailService.test.ts`

**Interfaces:**
- Produces: `sendEmail(opts: { to: string | string[]; subject: string; html: string; text?: string; replyTo?: string }): Promise<boolean>`;
  exports `WELCOME_SUBJECT`, `WELCOME_HTML`, `WELCOME_TEXT`, `WELCOME_REPLY_TO = 'info@empowered.vote'`.

- [ ] **Step 1: Failing tests.** `emailService.test.ts` (stub `fetch`, set `RESEND_API_KEY` before import):
  - `sends reply_to and text when given` → parsed body has `reply_to: 'info@empowered.vote'`, `text: 'hi'`.
  - `omits reply_to and text when not given` → `'reply_to' in body === false`, `'text' in body === false`.
  In `welcomeEmail.test.ts`, update:
  - send call equals `{ to, subject: WELCOME_SUBJECT, html: WELCOME_HTML, text: WELCOME_TEXT, replyTo: 'info@empowered.vote' }`.
  - no-name test: both `WELCOME_HTML` and `WELCOME_TEXT` free of `${`, `{{`, `%s`, `[name]`; both contain
    `'Other members only see your public name.'`, `'reply to this email or write to info@empowered.vote'`; neither
    contains `'cannot receive replies'`.
  - `WELCOME_HTML` contains `alt="Empowered Vote"`, `href="https://login.empowered.vote/login"`, and `>Sign in<`;
    the index of `'sealed in a vault'` is less than the index of `>Sign in<` (button below the vault note).
- [ ] **Step 2: Run** `npm test --prefix backend -- emailService welcomeEmail` → FAIL.
- [ ] **Step 3: Implement.** `emailService.ts`: spread `reply_to`/`text` into the body only when defined.
  `welcomeEmail.ts`: `WELCOME_HTML` = the calm card from the prototype
  (`admin/src/pages/signup/prototype/emailVariants.ts`, variant `D`, button already below the vault note) with the
  footer replaced by: "If you didn't create this account, reply to this email or write to info@empowered.vote
  right away." `WELCOME_TEXT` = the same words as plain lines, ending with the Sign in URL and that footer line.
  Keep the header comment's no-names rule; update its Phase 6 note to say replies now go to info@ via reply-to.
- [ ] **Step 4: Run** the same command → PASS; then `npm test --prefix backend` → all pass; `npx tsc --noEmit -p backend`.
- [ ] **Step 5: Commit** `feat(signup): branded welcome email; replies go to info@empowered.vote`.

### Task 2: No extra "Continue" after the email code

**Files:**
- Modify: `admin/src/pages/signup/ConnectFlow.tsx` (Screen type, `stepFor`, `onVerified`, `verified` branch, `who` Back)
- Modify: `admin/src/pages/signup/copy.ts` (`verify.verifiedNotice`)
- Test: `admin/src/pages/signup/connect.test.tsx`

**Interfaces:**
- Produces: `Screen = 'code' | 'account' | 'verify' | 'who' | 'name' | 'done'`; state `justVerified: boolean`.
- `COPY.verify.verifiedNotice = 'Email verified. Your account is saved, so if you stop now you can finish later with the same invite code.'`

- [ ] **Step 1: Failing tests.** Rename the five-step test to `code -> email and password -> email code -> who -> name -> done`;
  after the 6-digit code: heading is `Who you are, kept sealed`, text has `Step 4 of 5` and `COPY.verify.verifiedNotice`,
  a `[role="status"]` element contains the notice, no `Continue` click needed, and `button(m, 'Back')` is null.
  New test `the verified line does not come back after Back from the public-name screen`: walk to `name`, click Back,
  expect text not to contain `'Email verified.'`. Upgrade path (`walks all four screens…`) expects no `'Email verified.'` and a Back button.
- [ ] **Step 2: Run** `npm test --prefix admin -- connect` → FAIL.
- [ ] **Step 3: Implement.** `onVerified` → `setJustVerified(true); setScreen('who')`; leaving `who` for `name`
  sets it false. Delete the `verified` screen branch and its `stepFor` entry. Render Back on `who` only when
  `variant === 'upgrade'` (goes to `code`). The status line itself is placed by Task 3; here render it as a plain
  `<p role="status">` under the heading.
- [ ] **Step 4: Run** → PASS; `npm test --prefix admin` all pass.
- [ ] **Step 5: Commit** `feat(signup): go straight to name and address after the email code`.

### Task 3: The name-and-address screen with the fields inside the vault

**Files:**
- Create: `admin/src/pages/signup/icons.tsx`
- Modify: `admin/src/pages/signup/copy.ts` (`who` block), `admin/src/pages/signup/ConnectFlow.tsx` (`who` branch)
- Test: `admin/src/pages/signup/connect.test.tsx`

**Interfaces:**
- Produces: `Icon({ d, className }): JSX.Element`, `ICON` path map (`person`, `pin`, `lock`, `eyeOff`, `check`),
  `TwoOfFour(): JSX.Element` — copied from the prototype.
- `COPY.who` keys: `heading`, `vaultHeading`, `nameLabel`, `nameWhyLead`, `nameWhy`, `addressLabel`,
  `addressWhyLead`, `addressWhy`, `vaultRule`, `publicLead`, `publicRest`, `errors` (unchanged). The old `vault`
  array is removed. Exact strings are the spec's §1.

- [ ] **Step 1: Failing tests** (upgrade walk): text contains `COPY.who.vaultHeading`, `COPY.who.vaultRule`,
  `'Other members only see your public name.'`; `#su-legal-why` contains `'One real person, one voice.'`;
  `#su-address-why` contains `'encrypted map point'`; both fields sit inside `section[aria-labelledby]` whose
  heading has the vault heading text; no text node contains an emoji (`/\p{Extended_Pictographic}/u`).
  Address-error test: after an error, `su-address`'s `aria-describedby` is `'su-address-why su-address-err'` and
  the error has `role="alert"`.
- [ ] **Step 2: Run** `npm test --prefix admin -- connect` → FAIL.
- [ ] **Step 3: Implement** the `who` branch from the prototype's `WhoVault` (quiet version), using the real
  inputs, state, `onBlur` lookup, "We'll place you in…" status line and error under the address field, the
  `justVerified` line from Task 2 styled as the prototype's verified line, and the existing submit button.
- [ ] **Step 4: Run** → PASS; `npm test --prefix admin`; `npx tsc --noEmit -p admin`.
- [ ] **Step 5: Commit** `feat(signup): name and address fields inside the sealed vault`.

### Task 4: Remove the prototype, check by eye, check the inbox

**Files:**
- Delete: `admin/src/pages/signup/prototype/`; Modify: `admin/src/App.tsx` (prototype import and route)

- [ ] **Step 1:** Delete the folder and route. `grep -rn prototype admin/src` → no sign-up prototype hits.
- [ ] **Step 2:** `npm test --prefix admin && npm test --prefix backend && npm run build --prefix admin` → pass.
- [ ] **Step 3:** Preview mode (`VITE_SIGNUP_REDESIGN=true VITE_SIGNUP_PREVIEW=true`), walk `/signup/connect` with
  `GOOD-1234` to the `who` screen; screenshot light and dark at 375 px; `scrollWidth <= innerWidth`. Repeat for the
  upgrade path. Run `impeccable detect` on the changed files.
- [ ] **Step 4: Ask Chris first.** Send one real welcome email to a plus-address of his through the production
  Resend key (a one-off script calling `sendEmail` with `WELCOME_*`), and check it in his inbox, including Reply.
- [ ] **Step 5: Commit** `chore(signup): remove the polish prototype`. Push/PR only when Chris asks.
