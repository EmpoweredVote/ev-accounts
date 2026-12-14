import { describe, it, expect, beforeEach } from 'vitest';
import express, { type Request, type Response, type NextFunction } from 'express';
import request from 'supertest';
import { refusalLog, type RefusalLine } from './refusalLog.js';

function app(lines: RefusalLine[]) {
  const a = express();
  a.use(refusalLog((l) => lines.push(l)));

  // A router whose own middleware refuses before any route matches (like requireAuth via router.use).
  const guarded = express.Router();
  guarded.use((req: Request, res: Response, next: NextFunction) => {
    if (!req.headers.authorization) {
      res.status(401).json({ error: 'Missing authorization header' });
      return;
    }
    (req as Request & { userId?: string }).userId = 'user-123';
    next();
  });
  guarded.get('/items/:id', (req, res) => {
    res.status(403).json({ error: 'Not allowed', code: 'NOT_OWNER' });
  });
  a.use('/api/things', guarded);

  // focused_communities style: the user is on req.user.id.
  a.get('/api/fc/:id', (req, res) => {
    (req as Request & { user?: { id: string } }).user = { id: 'fc-user-9' };
    res.status(403).json({ error: 'Tier too low for alice@example.com' });
  });

  a.get('/api/open', (_req, res) => { res.json({ ok: true }); });
  a.get('/api/plain', (_req, res) => { res.status(401).send('nope'); });
  a.get('/api/missing', (_req, res) => { res.status(404).json({ error: 'Not found' }); });
  return a;
}

describe('refusalLog', () => {
  let lines: RefusalLine[];
  beforeEach(() => { lines = []; });

  it('logs a 401 refused by router middleware, with the reason and no user id', async () => {
    await request(app(lines)).get('/api/things/items/42?token=secret-value').expect(401);
    expect(lines).toEqual([
      { event: 'request_refused', status: 401, method: 'GET', route: '/api/things/items/42', reason: 'Missing authorization header', userId: null },
    ]);
  });

  it('logs a 403 with the route pattern, the code and the known user id', async () => {
    await request(app(lines)).get('/api/things/items/42').set('Authorization', 'Bearer abc.def.ghi').expect(403);
    expect(lines).toEqual([
      { event: 'request_refused', status: 403, method: 'GET', route: '/api/things/items/:id', reason: 'NOT_OWNER: Not allowed', userId: 'user-123' },
    ]);
  });

  it('reads req.user.id, and never writes an email address', async () => {
    await request(app(lines)).get('/api/fc/7').expect(403);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.userId).toBe('fc-user-9');
    expect(lines[0]!.reason).toBe('Tier too low for [email]');
    expect(JSON.stringify(lines)).not.toContain('@');
  });

  it('never writes the query string, the token or the Authorization header', async () => {
    await request(app(lines)).get('/api/things/items/1?token=secret-value').set('Authorization', 'Bearer abc.def.ghi').expect(403);
    await request(app(lines)).get('/api/things/items/1?token=secret-value').expect(401);
    const text = JSON.stringify(lines);
    expect(lines).toHaveLength(2);
    expect(text).not.toContain('secret-value');
    expect(text).not.toContain('abc.def.ghi');
  });

  it('logs a refusal with a non-JSON body, reason null', async () => {
    await request(app(lines)).get('/api/plain').expect(401);
    expect(lines).toEqual([
      { event: 'request_refused', status: 401, method: 'GET', route: '/api/plain', reason: null, userId: null },
    ]);
  });

  it('stays silent on 200 and 404', async () => {
    await request(app(lines)).get('/api/open').expect(200);
    await request(app(lines)).get('/api/missing').expect(404);
    expect(lines).toEqual([]);
  });

  it('a throwing sink never breaks the response', async () => {
    const a = express();
    a.use(refusalLog(() => { throw new Error('sink down'); }));
    a.get('/x', (_req, res) => { res.status(401).json({ error: 'no' }); });
    await request(a).get('/x').expect(401, { error: 'no' });
  });
});
