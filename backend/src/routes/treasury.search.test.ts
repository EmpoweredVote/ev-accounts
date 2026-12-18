import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

/**
 * Route-layer coverage for GET /api/treasury/search — src/routes/treasury.ts.
 *
 * ⚠ city_id IS REQUIRED. Unscoped, searchCategories runs four substring LIKEs
 * over every top-level category in every place (5.9M rows across 15,230
 * places on 2026-12-17), hit the 30s statement timeout and shipped a 500
 * while holding a pool connection the whole time. The only caller,
 * treasury-tracker's BudgetSearch, always passes city_id, so the route now
 * refuses the unscoped call up front instead — same idea as /cities'
 * FULL_LIST_TOO_LARGE.
 *
 * Mocks follow treasury.cities.test.ts: treasury.ts loads db.js and the auth
 * middleware at module scope, which exit when env is absent.
 */

const { mockSearchCategories } = vi.hoisted(() => ({
  mockSearchCategories: vi.fn(),
}));

vi.mock('../lib/treasuryService.js', () => ({
  searchCategories: mockSearchCategories,
  getCities: vi.fn(),
  parseEntityTypes: vi.fn(),
  getEntityAliases: vi.fn(),
  getCityById: vi.fn(),
  getBudgetsByCityId: vi.fn(),
  getBudgetById: vi.fn(),
  getLineItemsByBudgetId: vi.fn(),
  getLinkedTransactions: vi.fn(),
  createCity: vi.fn(),
  createBudget: vi.fn(),
  createBudgetCategory: vi.fn(),
  createBudgetLineItem: vi.fn(),
  getEnrichmentQueueStatus: vi.fn(),
  getFederalContext: vi.fn(),
  getOrgFinancialSummary: vi.fn(),
}));

vi.mock('../middleware/auth.js', () => ({
  optionalAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock('../middleware/requireAdmin.js', () => ({
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import treasuryRouter from './treasury.js';

function makeApp() {
  const app = express();
  app.use('/api/treasury', treasuryRouter);
  return app;
}

const CITY_ID = '592cc4ec-23ad-4f5f-be93-8be4dd9bc557';

beforeEach(() => {
  vi.clearAllMocks();
  mockSearchCategories.mockResolvedValue([]);
});

describe('GET /api/treasury/search', () => {
  it('422s without city_id and never queries', async () => {
    const res = await request(makeApp()).get('/api/treasury/search?q=police');
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('MISSING_PARAM');
    expect(res.body.message).toContain('city_id');
    expect(mockSearchCategories).not.toHaveBeenCalled();
  });

  it('422s on a non-uuid city_id', async () => {
    const res = await request(makeApp()).get('/api/treasury/search?q=police&city_id=bloomington');
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('INVALID_ID');
    expect(mockSearchCategories).not.toHaveBeenCalled();
  });

  it('422s on a query under 2 characters', async () => {
    const res = await request(makeApp()).get(`/api/treasury/search?q=p&city_id=${CITY_ID}`);
    expect(res.status).toBe(422);
    expect(mockSearchCategories).not.toHaveBeenCalled();
  });

  it('passes q, city_id, year and a capped limit through', async () => {
    const res = await request(makeApp()).get(
      `/api/treasury/search?q=%20police%20&city_id=${CITY_ID}&year=2025&limit=500`
    );
    expect(res.status).toBe(200);
    expect(mockSearchCategories).toHaveBeenCalledWith('police', CITY_ID, 2025, 50);
  });
});
