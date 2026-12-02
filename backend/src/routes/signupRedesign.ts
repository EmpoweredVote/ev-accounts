/**
 * Routes for the redesigned sign-up flow (decisions D1-D39). Everything except /config answers
 * 404 while the flag is off, so the old flow is the only one reachable.
 */
import { Router, type Request, type Response, type NextFunction } from 'express';
import { isSignupRedesignEnabled } from '../lib/signupRedesign.js';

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

export default router;
