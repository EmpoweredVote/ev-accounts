# Sign-up redesign — how to preview it

Everything new is behind one flag, off by default. This page shows how to see every screen **without turning
the flag on for anyone**. Nothing here touches production, and nothing is saved.

## Open the preview (about one minute)

From the folder of the branch `feat/signup-redesign-phase5`:

```bash
cd admin
npm ci                      # first time only
VITE_SIGNUP_REDESIGN=true VITE_SIGNUP_PREVIEW=true npm run dev
```

Then open **http://localhost:5173/signup/preview** in a browser. (If port 5173 is busy, Vite prints another port.)

That page lists every screen and the demo values that reach each state. A built-in fake server answers every
call, so no backend, no database and no email is involved. Reload the page to start over.

| To see | Do this |
|---|---|
| Entry screen | open `/signup` |
| Inform sign-up (2 steps) | `/signup/inform`. Any 6 digits verify the email. |
| Connect sign-up (5 steps) | `/signup/connect`, code `GOOD-1234` |
| A code link | type `http://localhost:5173/signup?code=GOOD-1234` in the address bar. The code leaves the address bar at once. |
| The three code errors | `USED-1234`, `OLDD-1234`, `NONE-1234` |
| "Someone used it first" | code `RACE-1234`, then press "Create my Connect account" |
| Address errors | an address containing `po box`, `nowhere` or `down` |
| An address in no district | an address containing `rural` |
| Public name taken / blocked | a name containing `taken` / `badword` |
| The vault failing ("we saved nothing") | a legal name containing `vaultfail` |
| "You already started signing up" | email `started@example.org` |
| The upgrade (3 steps), the profile card and the "Your account" heading | on the preview page, "Sign in as a demo Inform account" |
| A Connect member's profile (no card) | on the preview page, "Sign in as a demo Connect account" |

## What the preview cannot show

- **The real backend.** A full local run needs a database that has the six new migrations (`CA_0449`–`CA_0454`).
  They are written and rehearsed but **not applied anywhere**, and this checkout's `backend/.env` points at the
  production database. So do not start the backend with `SIGNUP_REDESIGN=true` here: its sign-up routes would
  find no tables, and its login routes would talk to production. A real end-to-end run needs a staging
  database first (Phase 6).
- **Real emails, the vault and WorkOS.** The preview fakes all three.

## The flags (all off by default)

| Flag | Where | What it does |
|---|---|---|
| `SIGNUP_REDESIGN=true` | backend env | turns on `/api/signup/*`; `POST /api/auth/signup` takes email + password only |
| `VITE_SIGNUP_REDESIGN=true` | `admin/` build | new `/signup` screens, profile card and heading, login link, invite "Copy link" |
| `VITE_SIGNUP_REDESIGN=true` | `app/` build | the older sign-up page redirects to the new entry screen |
| `VITE_SIGNUP_PREVIEW=true` | `admin/` dev only | the fake server and `/signup/preview`. Ignored in a production build. |

Turn all three real flags on together or not at all. Flipping any of them in production is Phase 6.
