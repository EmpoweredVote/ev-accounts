import { Request, Response, NextFunction } from 'express';
import { env } from '../lib/env.js';

export interface ServiceKeyRequest extends Request {
  permittedSources: string[];
}

// Built at module load time — env vars resolved once at startup.
// Keys are env var values; values are arrays of permitted source types.
// If an env var is undefined/empty, it is not added to the map.
//
// 🔴 THIS IS A Map, NOT AN OBJECT LITERAL, AND THAT IS THE WHOLE CHECK. It used to be
// `Record<string, string[]> = {}` looked up as `SERVICE_KEY_MAP[key]`. A plain object answers
// to every name it inherits from Object.prototype, so `X-Service-Key: constructor` found a
// function, which is truthy, and was admitted as a valid key. Measured on production
// 2026-11-28 (ev-cto security audit, finding A5-01): a junk key got 401; `constructor` got
// through to the route's own validation. A Map has no inherited keys: `.get()` returns only
// what `.set()` put there. Do not turn this back into an object, and do not index any other
// lookup table with a value a caller controls.
const SERVICE_KEY_MAP = new Map<string, string[]>();
if (env.TRIVIA_SERVICE_KEY) {
  SERVICE_KEY_MAP.set(env.TRIVIA_SERVICE_KEY, ['civic_trivia_championship_score']);
}
if (env.ADMIN_SERVICE_KEY) {
  SERVICE_KEY_MAP.set(env.ADMIN_SERVICE_KEY, ['admin_gift']);
}
if (env.LISTENING_XP_KEY) {
  SERVICE_KEY_MAP.set(env.LISTENING_XP_KEY, ['empowered_listening_session']);
}
if (env.ESSENTIALS_SERVICE_KEY) {
  SERVICE_KEY_MAP.set(env.ESSENTIALS_SERVICE_KEY, ['essentials-rep-lookup']);
}

/**
 * requireServiceKey — validate X-Service-Key header and attach permitted sources.
 * Returns 401 for missing or unrecognized key (matches requireAuth pattern).
 * After this middleware, (req as ServiceKeyRequest).permittedSources contains
 * the list of source types this key is authorized to use.
 */
export function requireServiceKey(req: Request, res: Response, next: NextFunction): void {
  // A repeated header arrives as string[]; only a single string can be a key.
  const key = req.headers['x-service-key'];
  const permittedSources = typeof key === 'string' && key ? SERVICE_KEY_MAP.get(key) : undefined;
  if (!permittedSources) {
    res.status(401).json({ error: 'Missing or invalid X-Service-Key' });
    return;
  }
  (req as ServiceKeyRequest).permittedSources = permittedSources;
  next();
}
