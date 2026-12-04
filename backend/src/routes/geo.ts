import { Router, type Request, type Response } from 'express';
import { lookupCoarseLocation } from '../lib/geoIp.js';
import { recordReach } from '../lib/reachCounter.js';

/**
 * GET /api/geo — approximate location of the caller, for analytics (ev-cto decision 0043).
 *
 * No auth: anonymous visitors are counted too. Returns { country, region, city }, each null when unknown.
 * req.ip is the visitor (lib/trustProxy.ts). The address is looked up locally and never stored, logged or
 * returned. `private` keeps shared caches from serving one visitor's city to another.
 *
 * Each answer also adds one to the day's reach total for that place (lib/reachCounter.ts, CA_0465): totals only,
 * so visitors whose ad blocker stops PostHog are still counted, without being tracked.
 */
const router = Router();

router.get('/', (req: Request, res: Response) => {
  res.set('Cache-Control', 'private, max-age=3600');
  const loc = lookupCoarseLocation(req.ip);
  recordReach(loc, req.get('user-agent'));
  res.status(200).json(loc);
});

export default router;
