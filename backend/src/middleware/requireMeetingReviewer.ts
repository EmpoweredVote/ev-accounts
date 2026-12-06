import { Request, Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from './auth.js';
import { pool } from '../lib/db.js';

/** True if the user is in public.admin_users. */
export async function isAdminUser(userId: string): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM public.admin_users WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  return !!result.rowCount && result.rowCount > 0;
}

/**
 * requireMeetingReviewer — verify the authenticated user is either:
 *   1. An admin (in public.admin_users), OR
 *   2. Holds the active 'meeting_reviewer' role (public.user_roles + public.roles)
 *
 * Must be used AFTER requireAuth (which attaches req.userId).
 * Returns 403 if the user has neither.
 */
export async function requireMeetingReviewer(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const userId = (req as AuthenticatedRequest).userId;

  if (await isAdminUser(userId)) {
    return next();
  }

  const roleCheck = await pool.query(
    `SELECT 1 FROM public.user_roles ur
     JOIN public.roles r ON r.id = ur.role_id
     WHERE ur.user_id = $1
       AND r.slug = 'meeting_reviewer'
       AND ur.revoked_at IS NULL
     LIMIT 1`,
    [userId]
  );
  if (roleCheck.rowCount && roleCheck.rowCount > 0) {
    return next();
  }

  res.status(403).json({ error: 'Meeting reviewer access required' });
}
