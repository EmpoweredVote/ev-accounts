/**
 * The line a member reads when generating an invite code did not work.
 *
 * 🔴🔴 THIS MODULE EXISTS BECAUSE THE SCREEN USED TO SAY NOTHING. ProfilePage's
 * handleGenerate carried an empty `catch`, so `POST /api/invites/generate` — which raised
 * 42883 on every call it ever received — produced a button that did nothing at all. The
 * failure was not that the request failed; it was that the member could not tell.
 *
 * 🔴 NEVER RETURN AN EMPTY STRING. Every branch ends in a sentence. A caller that renders
 * `{error}` renders nothing for '', which is the original defect wearing a new hat.
 *
 * `apiFetch` (admin/src/lib/api.ts) throws an Error with `.code` and `.status` attached,
 * and falls back to the message "API error: NNN" when the body carries neither `error` nor
 * `message`. That fallback is not a sentence for a person, so it is filtered out here.
 */

const GENERIC = 'Your invite code could not be created. Please try again.';

/** Keyed on the server's stable `code`, which is append-only — see middleware/tierGuards.ts. */
const BY_CODE: Record<string, string> = {
  CAP_REACHED: 'You have no invite keys left right now.',
  NOT_CONNECTED: 'A verified Connected account is needed to invite someone.',
  CONNECTED_REQUIRED: 'Only Connected members can invite someone.',
  CONNECTED_UNVERIFIED: 'Your Connected account is not verified yet, so it cannot invite anyone.',
  RATE_LIMIT_EXCEEDED: 'You have generated as many codes as you can today. Please try again tomorrow.',
  INTERNAL_ERROR: 'Something went wrong at our end. Please try again.',
  VALIDATION_ERROR: 'That name could not be used. Please try a shorter one.',
};

/**
 * Codes whose server sentence beats the canned line above.
 *
 * 🔴 ORDER MATTERS, AND THE OBVIOUS ORDER IS WRONG. The route answers a 422 with the
 * specific reason ("That name is too long — 50 characters at most"). Looking the code up
 * first would replace that precise sentence with the vaguer fallback, making the message
 * worse for the one failure a member can actually fix themselves. The canned line is the
 * safety net for when the server sends no usable sentence, not the preferred answer.
 */
const SERVER_MESSAGE_WINS = new Set(['VALIDATION_ERROR']);

/** apiFetch's own last-resort string: a status code, not something to show a person. */
const API_ERROR_FALLBACK = /^API error:\s*\d+$/;

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

export function inviteFeedbackMessage(err: unknown): string {
  if (err === null || typeof err !== 'object') return GENERIC;

  const code = readString((err as { code?: unknown }).code);
  const serverMessage = readString((err as { message?: unknown }).message);
  const usableServerMessage =
    serverMessage && !API_ERROR_FALLBACK.test(serverMessage) ? serverMessage : null;

  if (code && SERVER_MESSAGE_WINS.has(code)) {
    return usableServerMessage ?? BY_CODE[code] ?? GENERIC;
  }

  if (code) {
    const known = BY_CODE[code];
    if (known) return known;
  }

  // An unrecognised code still carries a server message written for a human — the season
  // RPCs, for instance, name the unblocking step. Prefer it over a generic line.
  if (usableServerMessage) return usableServerMessage;

  return GENERIC;
}
