/**
 * Treasury routes — city budget data for the EV-Accounts API.
 *
 * Purpose: Satisfies CONS-08 — Treasury endpoints served by ev-accounts.
 * The Go server is no longer the authoritative source for treasury data.
 *
 * Public reads: no auth required (optionalAuth)
 * Admin writes: requireAuth + requireAdmin
 *
 * Architecture rules enforced here:
 *   - Service-role client is NOT used — all DB access via treasuryService (pool.query)
 *   - Treasury schema is NOT PostgREST-exposed; direct pool.query() only
 *   - Explicit UUID validation before any DB lookup
 *   - Zod validation on all write request bodies
 */

import { Router } from 'express';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  getCities,
  parseEntityTypes,
  getEntityAliases,
  getCityById,
  getBudgetsByCityId,
  getBudgetById,
  getLineItemsByBudgetId,
  getLinkedTransactions,
  searchCategories,
  createCity,
  createBudget,
  createBudgetCategory,
  createBudgetLineItem,
  getEnrichmentQueueStatus,
  getFederalContext,
  getOrgFinancialSummary,
} from '../lib/treasuryService.js';

const router = Router();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------
// Public read routes (optionalAuth — works unauthenticated)
// ---------------------------------------------------------------------------

// GET /api/treasury/cities
// ⚠ `?datasets=summary` replaces the per-budget-row `available_datasets` array
// with a compact `{ years, dataset_types }`. See getCities() for why. Any other
// value — including none — returns the default response byte-for-byte unchanged,
// because this endpoint is a cross-app contract and trimming it by default would
// be a silent breaking change.
//
// ⚠⚠ EXCEPT THE BARE PATH, WHICH IS A 422 `FULL_LIST_TOO_LARGE`. The full shape
// with no narrowing (no slug/entity_type/state/county_id/fields=index) carries
// one object per budget row for every entity. Budget rows doubled in October
// 2026 (583k): that response measured 122 MB, ~47 s and ~1 GB of RSS, and in
// prod it ran into ev_api's 30 s statement_timeout (57014) or a 499, holding a
// pool connection the whole time. Nobody got a usable answer from it, so a
// fast, explicit refusal is not a regression for any caller. Its last caller,
// Essentials' fetchTreasuryCities, moved to `?fields=index&datasets=summary`
// (essentials #223). A narrowed full list is still served unchanged.
//
// ⚠ `?slug=<entity-slug>` narrows the response to the single entity that slug
// addresses, as an ARRAY (empty when nothing matches) — same shape, same rows,
// same contract, so a caller can swap it in without special-casing the result.
// An unmatched slug is `[]`, never a substituted entity: TT turns that into its
// "entity not found" landing rather than rendering a different government's
// budget. Absent or empty `?slug=`, the response is unchanged.
//
// ⚠ `?entity_type=<csv>`, `?state=<abbr>`, `?county_id=<uuid>` are additive
// WHERE-clause narrowings (see CityFilters) — same row shape, same contract
// as `?slug=`. They compose with each other and with `?slug=`/`?datasets=`.
// Deliberate asymmetry: an unknown `entity_type` is a 422 `INVALID_ENTITY_TYPE`
// (a typo reading as "no such places" would be silently wrong — see
// parseEntityTypes), while an unknown `state` or `county_id` with no matches
// is `[]`, same as an unmatched slug — a state/county genuinely can have zero
// entities today. `county_id` must additionally be a UUID or it is a 422
// `INVALID_COUNTY_ID`. Absent, all three leave the response unchanged.
//
// ⚠ `?fields=index` swaps the response to the lean `TreasuryCityIndex` shape
// (id/name/state/entity_type/county_id/has_data/latest_year) for Treasury
// Tracker's entity switcher and landing search — see the `fields` note on
// `CityFilters`. Any other value, or absent, leaves the response unchanged.
//
// ⚠ CACHING: this endpoint is identical for every caller (the handler never
// reads req.user — optionalAuth is here for rate-limit identity only), so it is
// `public`. It is also the single largest thing on every Treasury Tracker page
// load and was previously served with NO Cache-Control at all, which made
// Cloudflare mark it DYNAMIC and every browser refetch all 3.2 MB on every
// visit. The entity list changes only when a loader runs, so five minutes of
// staleness costs nothing a reader can perceive; stale-while-revalidate keeps
// the refresh off the critical path for an hour after that.
router.get('/cities', optionalAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const slugParam = typeof req.query['slug'] === 'string' ? req.query['slug'].trim() : '';
    if (slugParam.length > 200) {
      res.status(422).json({ code: 'INVALID_SLUG', message: 'slug too long' });
      return;
    }

    const types = parseEntityTypes(req.query['entity_type']);
    if ('invalid' in types) {
      res.status(422).json({
        code: 'INVALID_ENTITY_TYPE',
        message: `unknown entity_type: ${types.invalid}`,
      });
      return;
    }

    const stateParam = typeof req.query['state'] === 'string' ? req.query['state'].trim() : '';
    const countyParam = typeof req.query['county_id'] === 'string' ? req.query['county_id'].trim() : '';
    if (countyParam && !UUID_REGEX.test(countyParam)) {
      res.status(422).json({ code: 'INVALID_COUNTY_ID', message: 'county_id must be a uuid' });
      return;
    }

    const mode = req.query['datasets'] === 'summary' ? 'summary' : 'full';
    const filters = {
      entityTypes: types.values,
      state: stateParam || undefined,
      countyId: countyParam || undefined,
      fields: req.query['fields'] === 'index' ? ('index' as const) : undefined,
    };
    if (
      mode === 'full' && !filters.fields && !slugParam &&
      !filters.entityTypes.length && !filters.state && !filters.countyId
    ) {
      res.status(422).json({
        code: 'FULL_LIST_TOO_LARGE',
        message:
          'the unfiltered full list is no longer served; use ?fields=index&datasets=summary ' +
          '(or ?datasets=summary), or narrow it with slug, entity_type, state or county_id',
      });
      return;
    }

    const cities = await getCities(mode, slugParam || undefined, filters);
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
    res.status(200).json(cities);
  } catch (err) {
    console.error('[GET /treasury/cities] error:', err);
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

// GET /api/treasury/aliases
// Names entities used to be published under, so Treasury Tracker can resolve a
// `?entity=` link whose slug was retired by a publisher rename. Static path, no
// input, no auth beyond the optional pass — the same public read as /cities.
// NOTE: registered before /cities/:id-style params.
router.get('/aliases', optionalAuth, async (_req: Request, res: Response): Promise<void> => {
  try {
    const aliases = await getEntityAliases();
    res.status(200).json(aliases);
  } catch (err) {
    console.error('[GET /treasury/aliases] error:', err);
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

// GET /api/treasury/federal/context
// Federal landing data (Phase 45): 64-year annual summary (receipts/outlays/
// deficit + BEA split) + keyed context metrics (FYTD, debt, interest, exclusion
// disclosures). Every row carries its source columns — the always-sourced rule.
// NOTE: registered before /cities/:id-style params; static path, no input.
router.get('/federal/context', optionalAuth, async (_req: Request, res: Response): Promise<void> => {
  try {
    const context = await getFederalContext();
    res.status(200).json(context);
  } catch (err) {
    console.error('[GET /treasury/federal/context] error:', err);
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

// GET /api/treasury/cities/:id
router.get('/cities/:id', optionalAuth, async (req: Request, res: Response): Promise<void> => {
  const id = req.params.id as string;
  if (!UUID_REGEX.test(id)) {
    res.status(422).json({ code: 'INVALID_ID', message: 'Invalid UUID format' });
    return;
  }

  try {
    const city = await getCityById(id);
    if (!city) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'City not found' });
      return;
    }
    res.status(200).json(city);
  } catch (err) {
    console.error('[GET /treasury/cities/:id] error:', err);
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

// GET /api/treasury/cities/:cityId/budgets
// Optional query: ?fiscal_year=2024
router.get(
  '/cities/:cityId/budgets',
  optionalAuth,
  async (req: Request, res: Response): Promise<void> => {
    const cityId = req.params.cityId as string;
    if (!UUID_REGEX.test(cityId)) {
      res.status(422).json({ code: 'INVALID_ID', message: 'Invalid UUID format' });
      return;
    }

    const fiscalYearRaw = req.query.fiscal_year as string | undefined;
    let fiscalYear: number | undefined;
    if (fiscalYearRaw !== undefined) {
      const parsed = Number(fiscalYearRaw);
      if (!Number.isInteger(parsed) || parsed < 1900 || parsed > 2100) {
        res.status(422).json({ code: 'VALIDATION_ERROR', message: 'Invalid fiscal_year' });
        return;
      }
      fiscalYear = parsed;
    }

    try {
      const budgets = await getBudgetsByCityId(cityId, fiscalYear);
      res.status(200).json(budgets);
    } catch (err) {
      console.error('[GET /treasury/cities/:cityId/budgets] error:', err);
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

// GET /api/treasury/orgs/:id/financial-summary
// Optional query: ?fiscal_year=2026 (latest available FY if omitted)
// Cross-team request (Treasury Tracker, 2026-06-20): reconciled per-org financial
// summary (treasury.org_financial_summary_live) for the donor-facing transparency view.
// Always-sourced, public read. NOTE: /orgs/ is its own namespace — no static-path-
// before-:id collision with /cities or /federal.
//
// ⚠ The service maps every field EXPLICITLY, so `SELECT *` alone does not make a new
// column serve forward-safely — the interface and the returned object must name it too.
// (Corrected 2026-09-22; the previous note here claimed otherwise.)
//
// Serves `pending_gross` (Treasury Tracker, 2026-09-22): donations arrived since the last
// reconcile. It is RAISED, not ON HAND — never add it to `balance`.
//
// No longer serves `recon_variance` / `recon_explanation` / `recon_by_source` (2026-11-25):
// the reconciliation gap is an operator diagnostic a donor cannot evaluate. See the note on
// OrgFinancialSummary in treasuryService.ts. `unmatched_deposits` is still served.
router.get(
  '/orgs/:id/financial-summary',
  optionalAuth,
  async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    if (!UUID_REGEX.test(id)) {
      res.status(422).json({ code: 'INVALID_ID', message: 'Invalid UUID format' });
      return;
    }

    const fiscalYearRaw = req.query.fiscal_year as string | undefined;
    let fiscalYear: number | undefined;
    if (fiscalYearRaw !== undefined) {
      const parsed = Number(fiscalYearRaw);
      if (!Number.isInteger(parsed) || parsed < 1900 || parsed > 2100) {
        res.status(422).json({ code: 'VALIDATION_ERROR', message: 'Invalid fiscal_year' });
        return;
      }
      fiscalYear = parsed;
    }

    try {
      const summary = await getOrgFinancialSummary(id, fiscalYear);
      if (!summary) {
        res.status(404).json({ code: 'NOT_FOUND', message: 'Org financial summary not found' });
        return;
      }
      res.status(200).json(summary);
    } catch (err) {
      console.error('[GET /treasury/orgs/:id/financial-summary] error:', err);
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

// GET /api/treasury/budgets/:id
router.get('/budgets/:id', optionalAuth, async (req: Request, res: Response): Promise<void> => {
  const id = req.params.id as string;
  if (!UUID_REGEX.test(id)) {
    res.status(422).json({ code: 'INVALID_ID', message: 'Invalid UUID format' });
    return;
  }

  try {
    const budget = await getBudgetById(id);
    if (!budget) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Budget not found' });
      return;
    }
    res.status(200).json(budget);
  } catch (err) {
    console.error('[GET /treasury/budgets/:id] error:', err);
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

// GET /api/treasury/budgets/:id/categories
router.get(
  '/budgets/:id/categories',
  optionalAuth,
  async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    if (!UUID_REGEX.test(id)) {
      res.status(422).json({ code: 'INVALID_ID', message: 'Invalid UUID format' });
      return;
    }

    try {
      const budget = await getBudgetById(id);
      if (!budget) {
        res.status(404).json({ code: 'NOT_FOUND', message: 'Budget not found' });
        return;
      }
      res.status(200).json(budget.categories);
    } catch (err) {
      console.error('[GET /treasury/budgets/:id/categories] error:', err);
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

// GET /api/treasury/budgets/:id/line-items
router.get(
  '/budgets/:id/line-items',
  optionalAuth,
  async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    if (!UUID_REGEX.test(id)) {
      res.status(422).json({ code: 'INVALID_ID', message: 'Invalid UUID format' });
      return;
    }

    try {
      const lineItems = await getLineItemsByBudgetId(id);
      res.status(200).json(lineItems);
    } catch (err) {
      console.error('[GET /treasury/budgets/:id/line-items] error:', err);
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

// GET /api/treasury/budgets/:id/transactions?link_key=fire|main&limit=20
// Returns a LinkedTransactionSummary for transactions matching the link_key prefix.
// Prefix matching: link_key=fire matches fire|main|general|supplies etc.
router.get(
  '/budgets/:id/transactions',
  optionalAuth,
  async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    if (!UUID_REGEX.test(id)) {
      res.status(422).json({ code: 'INVALID_ID', message: 'Invalid UUID format' });
      return;
    }

    const linkKey = req.query.link_key as string | undefined;
    if (!linkKey) {
      res.status(422).json({ code: 'MISSING_PARAM', message: 'link_key query parameter is required' });
      return;
    }

    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);

    try {
      const summary = await getLinkedTransactions(id, linkKey, limit);
      if (!summary) {
        res.status(200).json(null);
        return;
      }
      res.status(200).json(summary);
    } catch (err) {
      console.error('[GET /treasury/budgets/:id/transactions] error:', err);
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

// GET /api/treasury/search?q=roads&city_id=uuid&year=2025&limit=20  (city_id required)
// Natural language search across enriched category names, descriptions, and tags.
router.get('/search', optionalAuth, async (req: Request, res: Response): Promise<void> => {
  const q = req.query.q as string | undefined;
  if (!q || q.trim().length < 2) {
    res.status(422).json({ code: 'MISSING_PARAM', message: 'q (query) must be at least 2 characters' });
    return;
  }

  // ⚠ city_id is required. Unscoped, searchCategories runs substring LIKEs over
  // every top-level category in every place (5.9M rows, 15,230 places on
  // 2026-12-17): it hit the 30s statement timeout and answered 500 while holding
  // a pool connection. treasury-tracker, the only caller, always scopes.
  const cityId = req.query.city_id as string | undefined;
  if (!cityId) {
    res.status(422).json({ code: 'MISSING_PARAM', message: 'city_id is required: search one place at a time' });
    return;
  }
  if (!UUID_REGEX.test(cityId)) {
    res.status(422).json({ code: 'INVALID_ID', message: 'city_id must be a valid UUID' });
    return;
  }

  const fiscalYearRaw = req.query.year as string | undefined;
  let fiscalYear: number | undefined;
  if (fiscalYearRaw !== undefined) {
    const parsed = Number(fiscalYearRaw);
    if (!Number.isInteger(parsed) || parsed < 1900 || parsed > 2100) {
      res.status(422).json({ code: 'VALIDATION_ERROR', message: 'Invalid year' });
      return;
    }
    fiscalYear = parsed;
  }

  const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);

  try {
    const results = await searchCategories(q.trim(), cityId, fiscalYear, limit);
    res.status(200).json(results);
  } catch (err) {
    console.error('[GET /treasury/search] error:', err);
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  }
});

// ---------------------------------------------------------------------------
// Admin read routes (requireAuth + requireAdmin)
// ---------------------------------------------------------------------------

// GET /api/treasury/enrichment-queue/status
router.get(
  '/enrichment-queue/status',
  requireAuth,
  requireAdmin,
  async (_req: Request, res: Response): Promise<void> => {
    try {
      const status = await getEnrichmentQueueStatus();
      // Compute next scheduled run: next 2am UTC
      const now = new Date();
      const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 2, 0, 0));
      if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
      res.status(200).json({ ...status, next_scheduled: next.toISOString() });
    } catch (err) {
      console.error('[GET /treasury/enrichment-queue/status] error:', err);
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

// ---------------------------------------------------------------------------
// Admin write routes (requireAuth + requireAdmin)
// ---------------------------------------------------------------------------

// POST /api/treasury/cities
const createCitySchema = z.object({
  name: z.string().min(1),
  state: z.string().min(1),
  population: z.number().int().positive().optional().nullable(),
  entityType: z.string().min(1).optional().nullable(), // enables TIGER geo_id resolution at insert
});

router.post(
  '/cities',
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = createCitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ code: 'VALIDATION_ERROR', message: parsed.error.message });
      return;
    }

    try {
      const city = await createCity(parsed.data);
      res.status(201).json(city);
    } catch (err) {
      console.error('[POST /treasury/cities] error:', err);
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

// POST /api/treasury/budgets
const createBudgetSchema = z.object({
  cityId: z.string().uuid(),
  fiscalYear: z.number().int(),
  datasetType: z.string().min(1),
  totalBudget: z.number(),
  dataSource: z.string().optional().nullable(),
  hierarchy: z.array(z.string()).optional().nullable(),
});

router.post(
  '/budgets',
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    const parsed = createBudgetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ code: 'VALIDATION_ERROR', message: parsed.error.message });
      return;
    }

    try {
      const budget = await createBudget(parsed.data);
      res.status(201).json(budget);
    } catch (err) {
      console.error('[POST /treasury/budgets] error:', err);
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

// POST /api/treasury/budgets/:id/categories
const createBudgetCategorySchema = z.object({
  parentId: z.string().uuid().optional().nullable(),
  name: z.string().min(1),
  amount: z.number(),
  percentage: z.number().optional().nullable(),
  color: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  whyMatters: z.string().optional().nullable(),
  historicalChange: z.number().optional().nullable(),
  itemCount: z.number().int().optional().nullable(),
  sortOrder: z.number().int().optional().nullable(),
  depth: z.number().int().optional().nullable(),
  linkKey: z.string().optional().nullable(),
});

router.post(
  '/budgets/:id/categories',
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    if (!UUID_REGEX.test(id)) {
      res.status(422).json({ code: 'INVALID_ID', message: 'Invalid UUID format' });
      return;
    }

    const parsed = createBudgetCategorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ code: 'VALIDATION_ERROR', message: parsed.error.message });
      return;
    }

    try {
      const category = await createBudgetCategory(id, parsed.data);
      res.status(201).json(category);
    } catch (err) {
      console.error('[POST /treasury/budgets/:id/categories] error:', err);
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

// POST /api/treasury/budgets/:id/line-items
// Route :id is the budget UUID; categoryId must be supplied in the request body
// as a valid budget_categories.id for the FK constraint to succeed.
const createBudgetLineItemSchema = z.object({
  categoryId: z.string().uuid(),  // required — must be a valid budget_categories.id
  description: z.string().min(1),
  approvedAmount: z.number().optional().nullable(),
  actualAmount: z.number().optional().nullable(),
  basePay: z.number().optional().nullable(),
  benefits: z.number().optional().nullable(),
  overtime: z.number().optional().nullable(),
  other: z.number().optional().nullable(),
  startDate: z.string().optional().nullable(),
  vendor: z.string().optional().nullable(),
  date: z.string().optional().nullable(),
  paymentMethod: z.string().optional().nullable(),
  invoiceNumber: z.string().optional().nullable(),
  fund: z.string().optional().nullable(),
  expenseCategory: z.string().optional().nullable(),
});

router.post(
  '/budgets/:id/line-items',
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    if (!UUID_REGEX.test(id)) {
      res.status(422).json({ code: 'INVALID_ID', message: 'Invalid UUID format' });
      return;
    }

    const parsed = createBudgetLineItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ code: 'VALIDATION_ERROR', message: parsed.error.message });
      return;
    }

    try {
      const lineItem = await createBudgetLineItem(parsed.data.categoryId, parsed.data);
      res.status(201).json(lineItem);
    } catch (err) {
      console.error('[POST /treasury/budgets/:id/line-items] error:', err);
      res.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  }
);

export default router;
