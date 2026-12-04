/**
 * Routes for the redesigned sign-up flow (decisions D1-D39). Everything except /config answers
 * 404 while the flag is off, so the old flow is the only one reachable.
 *
 *   GET  /config          always answers { enabled }
 *   POST /check-code      code check, claims nothing. Signed-in optional (own-code needs the caller). 10 / 15 min / IP.
 *   POST /check-address   address lookup for screen 4 (signed in)
 *   POST /suggest-name    a free generated name (signed in)
 *   POST /check-name      taken / available / blocked / bad shape (signed in)
 *   POST /finish          the ONE final action for a new Connect sign-up and an Inform upgrade (signed in)
 */
import { Router, type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { isSignupRedesignEnabled } from '../lib/signupRedesign.js';
import { requireAuth, optionalAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createSharedRateLimitStore } from '../lib/rateLimitStore.js';
import { pool } from '../lib/db.js';
import { checkName, suggestName } from '../lib/pseudonymService.js';
import { geocodeAddress, GeocodingError } from '../lib/geocodingService.js';
import { finishConnect, type FinishErrorCode } from '../lib/finishConnect.js';

const router = Router();

router.get('/config', (_req: Request, res: Response): void => {
  res.json({ enabled: isSignupRedesignEnabled() });
});

// Flag gate for every route registered below this line.
router.use((_req: Request, res: Response, next: NextFunction): void => {
  if (!isSignupRedesignEnabled()) {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Not found' });
    return;
  }
  next();
});

/** One limiter per purpose, each with its own shared counter so they never share a budget. */
function limiter(namespace: string, max: number) {
  const store = createSharedRateLimitStore(namespace);
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    ...(store ? { store } : {}),
    message: { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests, please try again later' },
  });
}
const codeLimiter = limiter('signup-code', 10); // D26 / handoff: the guard against guessing codes
const nameLimiter = limiter('signup-names', 30);
const addressLimiter = limiter('signup-address', 20);
const finishLimiter = limiter('signup-finish', 20);

function invalid(res: Response, message: string): void {
  res.status(422).json({ code: 'VALIDATION_ERROR', message });
}

// --- POST /check-code ------------------------------------------------------

const codeBody = z.object({ code: z.string().max(40) });
const CODE_SHAPE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;

router.post('/check-code', codeLimiter, optionalAuth, async (req: Request, res: Response): Promise<void> => {
  const parsed = codeBody.safeParse(req.body);
  if (!parsed.success) return invalid(res, 'Invalid request body');
  const code = parsed.data.code.toUpperCase().trim();
  // A code that cannot exist never reaches the database.
  if (!CODE_SHAPE.test(code)) {
    res.json({ status: 'not_found' });
    return;
  }
  const caller = (req as Partial<AuthenticatedRequest>).userId ?? null;
  try {
    const { rows } = await pool.query<{ status: string }>(
      `SELECT connect.check_invite_code($1, $2) AS status`,
      [code, caller],
    );
    res.json({ status: rows[0]?.status ?? 'not_found' });
  } catch (err) {
    console.error('[signup/check-code] failed:', err);
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

// --- POST /check-address ---------------------------------------------------

const addressBody = z.object({ address: z.string().trim().min(5).max(300) });

router.post('/check-address', addressLimiter, requireAuth, async (req: Request, res: Response): Promise<void> => {
  const parsed = addressBody.safeParse(req.body);
  if (!parsed.success) return invalid(res, 'Invalid request body');
  try {
    const geo = await geocodeAddress(parsed.data.address);
    // Only the place name goes back, never coordinates (the server never trusts or hands out a point).
    res.json({ ok: true, city: geo.city, state: geo.state });
  } catch (err) {
    if (err instanceof GeocodingError) {
      const status = err.code === 'GEOCODER_UNAVAILABLE' ? 503 : 422;
      res.status(status).json({ code: err.code });
      return;
    }
    console.error('[signup/check-address] failed:', err);
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

// --- POST /suggest-name, POST /check-name ----------------------------------

router.post('/suggest-name', nameLimiter, requireAuth, async (_req: Request, res: Response): Promise<void> => {
  try {
    res.json({ name: await suggestName() });
  } catch (err) {
    console.error('[signup/suggest-name] failed:', err);
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

const nameBody = z.object({ name: z.string().max(60) });

router.post('/check-name', nameLimiter, requireAuth, async (req: Request, res: Response): Promise<void> => {
  const parsed = nameBody.safeParse(req.body);
  if (!parsed.success) return invalid(res, 'Invalid request body');
  try {
    // 'taken' covers a name held for 90 days too, so nobody learns someone just renamed (D25).
    res.json({ status: await checkName(parsed.data.name) });
  } catch (err) {
    console.error('[signup/check-name] failed:', err);
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

// --- POST /finish ----------------------------------------------------------

const finishBody = z.object({
  legal_name: z.string().trim().min(1).max(200),
  address: z.string().trim().min(5).max(300),
  code: z.string().min(9).max(9),
  name: z.string().max(60),
  name_source: z.enum(['generated', 'chosen']),
});

const FINISH_STATUS: Record<FinishErrorCode, number> = {
  CODE_NOT_FOUND: 404, CODE_USED: 409, CODE_EXPIRED: 410, OWN_CODE: 403, CODE_RESERVED: 403,
  NAME_TAKEN: 409, NAME_BLOCKED: 422, BAD_SHAPE: 422,
  ADDRESS_NOT_FOUND: 422, PO_BOX_REJECTED: 422, GEOCODER_UNAVAILABLE: 503,
  ALREADY_CONNECT: 409, VAULT_FAILED: 500, SAVE_FAILED: 500,
};

router.post('/finish', finishLimiter, requireAuth, async (req: Request, res: Response): Promise<void> => {
  const parsed = finishBody.safeParse(req.body);
  if (!parsed.success) return invalid(res, 'Invalid request body');
  const { userId } = req as AuthenticatedRequest;
  const b = parsed.data;
  const result = await finishConnect({
    userId, legalName: b.legal_name, address: b.address, code: b.code,
    name: b.name, nameSource: b.name_source,
  });
  if (result.ok) {
    res.status(201).json({
      ok: true,
      display_name: result.displayName,
      city: result.city,
      state: result.state,
      districts_matched: result.districtsMatched,
      welcome_email_sent: result.welcomeEmailSent,
    });
    return;
  }
  // D25 point 5: when the name was taken in the meantime, hand back a fresh suggestion with the answer.
  let suggestion: string | undefined;
  if (result.code === 'NAME_TAKEN') {
    try { suggestion = await suggestName(); } catch { /* no suggestion; the client shows "taken" alone */ }
  }
  res.locals.errorCode = result.code; // named in the error alert when the answer is a 5xx (lib/signupAlerts.ts)
  res.status(FINISH_STATUS[result.code]).json({ code: result.code, ...(suggestion ? { suggestion } : {}) });
});

export default router;
