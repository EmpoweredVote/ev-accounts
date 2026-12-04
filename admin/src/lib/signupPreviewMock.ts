/**
 * PREVIEW ONLY (development builds, never production): a fake server for the redesigned sign-up flow, so every
 * screen can be walked in a browser with no backend and no database. Installed from main.tsx only when
 * `import.meta.env.DEV` AND VITE_SIGNUP_REDESIGN=true AND VITE_SIGNUP_PREVIEW=true. In a production build the
 * condition is false at build time and this file is dropped (checked in Phase 5: the built bundle does not
 * contain the demo codes below).
 *
 * Demo codes (type them on the code screen):
 *   GOOD-1234  accepted          USED-1234  already used     OLDD-1234  expired
 *   NONE-1234  not found         SELF-1234  your own code (only when signed in)   RACE-1234  accepted, then
 *   "someone used it first" at the last step (the next code you type works)
 * Demo address words: "po box" -> P.O. box refused; "nowhere" -> not found; "down" -> lookup down;
 *   "rural" -> found, but in no covered district; anything else -> Bloomington, Indiana.
 * Demo names: containing "taken" -> taken; "badword" -> blocked.  Legal name containing "vaultfail" -> the vault fails.
 * Demo email "started@example.org" -> "You already started signing up".
 */
type Json = Record<string, unknown>;

const json = (status: number, body: Json) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const SUGGESTIONS = ['SwiftCedarOtter', 'QuietHeronMaple', 'BraveAspenLynx', 'GoldenFernWren', 'SunnyBirchMarten'];

export interface PreviewState { tier: 'inform' | 'connected'; signedIn: boolean; displayName: string | null; raceUsed: boolean; suggestion: number }
export const previewState: PreviewState = { tier: 'inform', signedIn: false, displayName: null, raceUsed: false, suggestion: 0 };

export function previewResponse(path: string, method: string, body: Json | null): Response | null {
  const b = body ?? {};
  if (path.endsWith('/signup/check-code')) {
    const code = String(b.code ?? '').toUpperCase();
    const status = code.startsWith('USED') ? 'used' : code.startsWith('OLDD') ? 'expired' : code.startsWith('NONE') ? 'not_found'
      : code.startsWith('SELF') ? (previewState.signedIn ? 'own_code' : 'ok') : code.length === 9 ? 'ok' : 'not_found';
    return json(200, { status });
  }
  if (path.endsWith('/signup/check-address')) {
    const a = String(b.address ?? '').toLowerCase();
    if (a.includes('po box')) return json(422, { code: 'PO_BOX_REJECTED' });
    if (a.includes('nowhere')) return json(422, { code: 'ADDRESS_NOT_FOUND' });
    if (a.includes('down')) return json(503, { code: 'GEOCODER_UNAVAILABLE' });
    return json(200, { ok: true, city: 'BLOOMINGTON', state: 'IN' });
  }
  if (path.endsWith('/signup/suggest-name')) return json(200, { name: SUGGESTIONS[previewState.suggestion++ % SUGGESTIONS.length]! });
  if (path.endsWith('/signup/check-name')) {
    const n = String(b.name ?? '').toLowerCase();
    return json(200, { status: n.includes('taken') ? 'taken' : n.includes('badword') ? 'blocked' : n.length < 5 ? 'bad_shape' : 'available' });
  }
  if (path.endsWith('/signup/finish')) {
    if (String(b.legal_name ?? '').toLowerCase().includes('vaultfail')) return json(500, { code: 'VAULT_FAILED' });
    if (String(b.code ?? '').toUpperCase().startsWith('RACE') && !previewState.raceUsed) { previewState.raceUsed = true; return json(409, { code: 'CODE_USED' }); }
    if (String(b.name ?? '').toLowerCase().includes('taken')) return json(409, { code: 'NAME_TAKEN', suggestion: SUGGESTIONS[previewState.suggestion++ % SUGGESTIONS.length] });
    previewState.tier = 'connected';
    previewState.displayName = String(b.name ?? '');
    return json(201, {
      ok: true, display_name: previewState.displayName, city: 'BLOOMINGTON', state: 'IN',
      districts_matched: !String(b.address ?? '').toLowerCase().includes('rural'), welcome_email_sent: true,
    });
  }
  if (path.endsWith('/auth/signup') && method === 'POST') {
    return String(b.email ?? '').toLowerCase() === 'started@example.org' ? json(409, { code: 'EMAIL_EXISTS' }) : json(201, { id: 'preview-user' });
  }
  if (path.endsWith('/auth/workos/authenticate')) return json(200, { status: 'email_verification_required' });
  if (path.endsWith('/auth/workos/verify-email')) { previewState.signedIn = true; return json(200, { access_token: 'PREVIEW-TOKEN' }); }
  if (path.endsWith('/auth/session')) return previewState.signedIn ? json(200, { access_token: 'PREVIEW-TOKEN' }) : json(401, {});
  if (path.endsWith('/account/me')) {
    return json(200, {
      id: 'preview-user', email: 'demo.person@example.org', is_admin: false, tier: previewState.tier, completed_onboarding: true,
      display_name: previewState.tier === 'connected' ? (previewState.displayName ?? 'SwiftCedarOtter') : null,
      location_consent: false, jurisdiction: null,
      inform_profile: previewState.tier === 'inform' ? { yellow_gem_balance: 0, last_essentials_location: null } : null,
    });
  }
  if (path.includes('/account/') || path.includes('/compass/') || path.includes('/invites/') || path.includes('/roles/')) return json(204, {});
  return null;
}

/** Replaces window.fetch for /api calls the flow makes. Anything not recognised goes to the real fetch. */
export function installSignupPreviewMock(): void {
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (/\/api\//.test(url) || url.startsWith('/api')) {
      const path = url.split('?')[0]!;
      let body: Json | null = null;
      try { body = init?.body ? (JSON.parse(String(init.body)) as Json) : null; } catch { body = null; }
      const res = previewResponse(path, (init?.method ?? 'GET').toUpperCase(), body);
      if (res) {
        await new Promise((r) => setTimeout(r, 150)); // a little delay, like a real server
        return res;
      }
    }
    return real(input, init);
  };
  console.info('[signup preview] fake server installed. This is a development-only demo; nothing is saved.');
}
