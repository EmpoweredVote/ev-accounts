import { Router, type Request, type Response } from 'express';
import { lookupCoarseLocation } from '../lib/geoIp.js';

/**
 * GET /api/geo — approximate location of the caller, for analytics (ev-cto decision 0043).
 *
 * No auth: anonymous visitors are counted too. Returns { country, region, city }, each null when unknown.
 * req.ip is the visitor (lib/trustProxy.ts). The address is looked up locally and never stored, logged or
 * returned. `private` keeps shared caches from serving one visitor's city to another.
 */
const router = Router();

router.get('/', (req: Request, res: Response) => {
  res.set('Cache-Control', 'private, max-age=3600');
  res.status(200).json(lookupCoarseLocation(req.ip));
});

export default router;
