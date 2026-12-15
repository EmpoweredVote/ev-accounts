# Access token lifetimes, measured

**Measured 2026-12-13, off real production tokens, one per issuer.** Both numbers were owed
across several sessions and had never been written down. Neither is inferred.

| Issuer | `iss` | Lifetime | Is it a deliberate value? |
|---|---|---|---|
| Supabase | `https://<ref>.supabase.co/auth/v1` | **86,400 s** (24 hours) | **Chosen.** Not Supabase's hosted default, so someone set it. Set in the Supabase dashboard. |
| WorkOS | `https://api.workos.com/user_management/client_…` | **300 s** (5 minutes) | **Not chosen.** This is AuthKit's own default. |

They differ by a factor of 288.

## Where the numbers are NOT

🔴 **`supabase/config.toml` says `jwt_expiry = 3600` and that number is meaningless here.** It is
the Supabase CLI scaffold for `supabase start` — every port in the file is a localhost port — and
the value has never been edited in this repo's history. It is now commented as local-only. Do not
read it as a production setting, and do not change production by editing it.

The "~1h" that used to appear in four auth comments came from the same scaffold default. It was
never true of either issuer.

## 🟢 Nothing in the code hardcodes a lifetime, and that is load-bearing

`recordLogout` (`backend/src/lib/authService.ts`) sets its revocation TTL from **the token's own
`exp`**, not from a constant:

```ts
const ttl = Math.max(tokenExpAt - now, 0) + 60;   // +60 for clock skew
```

So sign-out revocation covers the real remaining life of the real token on both paths — about
360 s for WorkOS, about 86,460 s for Supabase — and a change at either issuer needs no code
change here. ▶ **If you ever replace that with a constant, you reintroduce a bug that a 288×
spread between issuers makes severe.**

`isTokenRevoked` is a live cache read on every request and is deliberately not memoised
(`backend/src/middleware/auth.ts`), so a sign-out takes effect at once rather than at expiry.

## 🔴 The finding that matters more than either number

**A session begun before the 2026-08-28 WorkOS cutover is never converted. It is refreshed as a
Supabase session indefinitely.**

`GET /api/auth/session` (`backend/src/routes/auth.ts`) takes the WorkOS `ev_wos_session` cookie
first and otherwise refreshes the pre-cutover `ev_session` Supabase cookie. Nothing ages that
path out and nothing reports it.

The consequence is the opposite of what you would guess:

- **New accounts** get WorkOS tokens that live **5 minutes**.
- **The oldest accounts** keep getting Supabase tokens that live **24 hours**.
- The oldest accounts are the admin accounts, because the account with no inviter is the first
  one in. **So the longest-lived credentials belong to the most privileged users.**

Signing out and signing back in converts an account — that is how the WorkOS number above was
finally measured. Nothing does it automatically.

⚠ Two independent sightings so far: Civic Spaces reported expecting WorkOS and getting a
Supabase-issued token on a live account, and the same thing was then reproduced here.

🔵 **`CC_0613` (`connect.caller_may_write()`) is not affected by any of this.** It is evaluated
per statement against live rows and never reads a claim, so no token lifetime binds it.

## How to measure either number again

Run this in the console of a tab signed in to the app. It prints the issuer and the lifetime and
**never the token**:

```js
fetch('https://api.empowered.vote/api/auth/session',{credentials:'include'}).then(function(r){if(r.status===401){console.log('NOT SIGNED IN on this origin (401)');return null;}var c=r.headers.get('content-type')||'';if(c.indexOf('json')<0){console.log('NOT THE API: status',r.status,'content-type',c);return null;}return r.json();}).then(function(d){if(!d)return;if(!d.access_token){console.log('NO TOKEN IN REPLY; keys:',Object.keys(d).join(','));return;}var p=JSON.parse(atob(d.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));console.log('issuer:',p.iss,'lifetime_seconds:',p.exp-p.iat);}).catch(function(e){console.log('FETCH FAILED:',e.message);});
```

🔵 **It self-identifies the issuer**, so the two cannot be mixed up — which is exactly how the
legacy-session finding above surfaced.

Controls run before it was trusted, and each one matters:

| Control | Result |
|---|---|
| Token with a known 4242 s lifetime (a number absent from the line) | prints **4242** — it computes, it does not echo a constant |
| 🔴 Tamper: move `exp` so the lifetime is 300 | follows to **300**, and re-asserting the old value **fails**. So it reads `exp` |
| Payload whose base64url really contains `-` / `_` | passes; the naive `atob` form throws `DOMException`. That is why the two `replace()` calls stay in |
| Signed-out (401), HTML reply, JSON without a token, network failure | each prints its own named message rather than throwing |
| 🟢 Against production Supabase | printed **86,400**, matching a figure measured independently beforehand |

⚠ **A relative `/api/auth/session` does not work** from an app tab: the app and the API are
different hosts, and the web host answers with `index.html`. Use the absolute URL above.
