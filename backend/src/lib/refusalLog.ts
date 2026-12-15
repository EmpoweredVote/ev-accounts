/**
 * One structured log line for every request the API refuses with 401 or 403 (security audit R9-06).
 *
 * Before this, a refusal existed only in Render's edge request log (about 14 days, no user id), so
 * "who was refused, and why" could not be answered from the app's own logs. The line carries the
 * route, the reason the handler gave, and the user id when authentication got that far.
 *
 * 🔴 WHAT IT MUST NEVER WRITE: a token, the Authorization header, a query string (tokens travel in
 * some), or an email address. The route is the matched pattern (`/items/:id`) when Express knows
 * it, else the path WITHOUT its query string; the reason is the response's own `error`/`code`
 * field, cut to 160 characters, with anything shaped like an email replaced by `[email]`.
 * The caller's address is not logged here: Render's request log already holds it for each request.
 *
 * Search Render's logs for `"event":"request_refused"`.
 */
import type { Request, Response, NextFunction, RequestHandler } from 'express';

export interface RefusalLine {
  event: 'request_refused';
  status: 401 | 403;
  method: string;
  route: string;
  reason: string | null;
  userId: string | null;
}

const EMAIL = /[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+/g;
const MAX_REASON = 160;

function scrub(s: string): string {
  return s.replace(EMAIL, '[email]');
}

function reasonOf(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const error = typeof b.error === 'string' ? b.error : typeof b.message === 'string' ? b.message : null;
  const code = typeof b.code === 'string' ? b.code : null;
  const text = code && error ? `${code}: ${error}` : (code ?? error);
  return text === null ? null : scrub(text).slice(0, MAX_REASON);
}

function userIdOf(req: Request): string | null {
  const r = req as Request & { userId?: unknown; user?: { id?: unknown } };
  if (typeof r.userId === 'string' && r.userId) return r.userId;
  if (r.user && typeof r.user.id === 'string' && r.user.id) return r.user.id;
  return null;
}

function routeOf(req: Request): string {
  const pattern = (req.route as { path?: unknown } | undefined)?.path;
  if (typeof pattern === 'string') return scrub(`${req.baseUrl}${pattern}`);
  return scrub((req.originalUrl || req.url).split('?')[0] ?? '');
}

function defaultSink(line: RefusalLine): void {
  console.warn(JSON.stringify(line));
}

/** Express middleware, mounted once ahead of every router. The sink is injectable for tests. */
export function refusalLog(sink: (line: RefusalLine) => void = defaultSink): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    let body: unknown;
    const json = res.json.bind(res);
    res.json = (b?: unknown) => { body = b; return json(b); };

    res.on('finish', () => {
      const status = res.statusCode;
      if (status !== 401 && status !== 403) return;
      try {
        sink({
          event: 'request_refused',
          status,
          method: req.method,
          route: routeOf(req),
          reason: reasonOf(body),
          userId: userIdOf(req),
        });
      } catch { /* a log line must never break a response */ }
    });
    next();
  };
}
