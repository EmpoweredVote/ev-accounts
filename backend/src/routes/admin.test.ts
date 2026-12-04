import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// admin.ts imports adminService.js (which imports supabase.js + db.js) at module scope,
// plus requireAdmin.js (which also imports supabase.js). Neither is exercised by the
// elections coverage-map branches under test here, but importing admin.ts pulls them
// in transitively and — without these mocks — supabase.js's env.js validation calls
// process.exit(1) in a test environment with no real Supabase/DB env vars configured.
// Mocking db.js/supabase.js here follows the essentialsService.test.ts convention.
// The email helper loads env.js; admin code now uses it for real addresses (R4).
vi.mock('../lib/accountEmail.js', () => ({ withShownEmails: async (r: unknown[]) => r, resolveShownEmail: async () => '', findAccountIdByEmail: async () => null, getAccountEmail: async () => null }));
vi.mock('../lib/db.js', () => ({ pool: { query: vi.fn() } }));
// supabaseAdmin.from().insert() answers the audit-log write in the account-deletion tests below.
vi.mock('../lib/supabase.js', () => ({
  supabaseAdmin: { from: () => ({ insert: async () => ({ error: null }) }) },
  adminRpc: vi.fn(),
}));
// Account deletion (decision 2026-12-04): the admin route goes through the one deletion module.
const { mockDeleteAccountCompletely } = vi.hoisted(() => ({ mockDeleteAccountCompletely: vi.fn() }));
vi.mock('../lib/accountDeletion.js', () => ({ deleteAccountCompletely: mockDeleteAccountCompletely }));
// The promote route's sign-up-redesign branch (admin.promoteInvite.test.ts) imports these; both load env.js.
vi.mock('../lib/signupRedesign.js', () => ({ isSignupRedesignEnabled: () => false }));
vi.mock('../lib/connectInvite.js', () => ({ inviteToConnect: vi.fn() }));

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../middleware/requireAdmin.js', () => ({
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

const { mockGetElectionsStateScores, mockGetElectionsCountyScores, mockGetFederalDelegation } = vi.hoisted(() => ({
  mockGetElectionsStateScores: vi.fn(),
  mockGetElectionsCountyScores: vi.fn(),
  mockGetFederalDelegation: vi.fn(),
}));
vi.mock('../lib/electionsMapService.js', () => ({
  getElectionsStateScores: mockGetElectionsStateScores,
  getElectionsCountyScores: mockGetElectionsCountyScores,
}));
vi.mock('../lib/federalCoverage.js', () => ({
  getFederalDelegation: mockGetFederalDelegation,
}));

// Only resolveResearchReview is exercised below (task 13, R1 — approval input validation); the
// other three are mocked only because admin.ts imports them from the same module.
const { mockResolveResearchReview, mockRejectResearchReview } = vi.hoisted(() => ({
  mockResolveResearchReview: vi.fn().mockResolvedValue({ ladderRevisionUnknown: false }),
  mockRejectResearchReview: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../lib/researchEvidenceService.js', () => ({
  listPendingResearchReview: vi.fn(),
  getResearchReviewWithLadder: vi.fn(),
  resolveResearchReview: mockResolveResearchReview,
  rejectResearchReview: mockRejectResearchReview,
}));

// County banner review (plan 2). The route's only job beyond calling the service is turning a
// CountyBannerDecisionError into a 400 the operator can READ, so the mock exports a real class.
// The class lives inside vi.hoisted because vi.mock's factory is hoisted above every top-level
// declaration, and a plain `class` up here is not initialised by the time the factory runs.
const {
  mockListStates, mockGetStateCounties, mockRecordDecision, mockIsWritable, FakeDecisionError,
} = vi.hoisted(() => ({
  mockListStates: vi.fn(),
  mockGetStateCounties: vi.fn(),
  mockRecordDecision: vi.fn(),
  mockIsWritable: vi.fn(),
  FakeDecisionError: class extends Error {
    constructor(message: string) { super(message); this.name = 'CountyBannerDecisionError'; }
  },
}));
vi.mock('../lib/countyBannerReviewService.js', () => ({
  listStates: mockListStates,
  getStateCounties: mockGetStateCounties,
  recordDecision: mockRecordDecision,
  isWritable: mockIsWritable,
  CountyBannerDecisionError: FakeDecisionError,
}));

import adminRouter from './admin.js';

const app = express();
app.use(express.json());
app.use('/api/admin', adminRouter);

beforeEach(() => {
  mockGetElectionsStateScores.mockReset();
  mockGetElectionsCountyScores.mockReset();
  mockGetFederalDelegation.mockReset();
  mockResolveResearchReview.mockClear();
});

// Shared fixture race set — one statewide race (bare-state ocd_id, no county-pinnable
// path) and two county-pinnable races, so the state payload's countyCoverage.races_total
// (2) is internally consistent with what the county drill-down for the same state would
// report (races summed across counties == 2). This encodes the ELEC-03 contract: the
// state's county-pinnable denominator must never contradict the county endpoint's total
// for the same underlying race set.
const STATEWIDE_RACE = {
  race_id: 'r-gov', position_name: 'Governor', seats: 1, candidate_count: 2, ocd_id: 'ocd-division/country:us/state:mi',
};
const COUNTY_RACE_A = {
  race_id: 'r-a', position_name: 'County Clerk A', seats: 1, candidate_count: 1, ocd_id: 'ocd-division/country:us/state:mi/county:washtenaw',
};
const COUNTY_RACE_B = {
  race_id: 'r-b', position_name: 'County Clerk B', seats: 1, candidate_count: 0, ocd_id: 'ocd-division/country:us/state:mi/county:wayne',
};

const stateElection = {
  fips: '26',
  code: 'mi',
  election_date: '2026-11-03',
  election_type: 'general',
  coverage: 100,
  races_total: 1,
  races_covered: 1,
  countyCoverage: { status: 'scored' as const, coverage: 50, races_total: 2, races_covered: 1 },
  statewideRaces: [STATEWIDE_RACE],
};

const countyPayload = {
  state: 'mi',
  state_fips: '26',
  election_date: '2026-11-03',
  election_type: 'general',
  counties: [
    { fips: '26161', name: 'Washtenaw', status: 'scored' as const, coverage: 100, races: [COUNTY_RACE_A] },
    { fips: '26163', name: 'Wayne', status: 'scored' as const, coverage: 0, races: [COUNTY_RACE_B] },
  ],
};

describe('GET /api/admin/coverage/map?metric=elections&level=state', () => {
  it('200 with the exact partitioned StateElection payload, unmodified', async () => {
    mockGetElectionsStateScores.mockResolvedValueOnce([stateElection]);
    const res = await request(app).get('/api/admin/coverage/map?metric=elections&level=state');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ states: [stateElection] });
    expect(mockGetElectionsStateScores).toHaveBeenCalledWith({ refresh: false });
  });
});

describe('GET /api/admin/coverage/map?metric=elections&level=county', () => {
  it('200 with the mocked county drill-down payload, unmodified', async () => {
    mockGetElectionsCountyScores.mockResolvedValueOnce(countyPayload);
    const res = await request(app).get('/api/admin/coverage/map?metric=elections&level=county&state=mi');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(countyPayload);
    expect(mockGetElectionsCountyScores).toHaveBeenCalledWith('mi', { refresh: false });
  });

  it('400 when state param is missing (existing route guard, unchanged)', async () => {
    const res = await request(app).get('/api/admin/coverage/map?metric=elections&level=county');
    expect(res.status).toBe(400);
    expect(mockGetElectionsCountyScores).not.toHaveBeenCalled();
  });
});

describe('GET /api/admin/coverage/federal', () => {
  const member = {
    politician_id: 'p-1',
    full_name: 'Ashley Moody',
    title: 'Senator',
    tier: 'senate',
    district_ocd: 'ocd-division/country:us/state:fl',
    has_photo: true,
    researched: true,
    has_donors: false,
    voting_powers: 'full',
    representation_note: null,
  };

  it('200 with the delegation payload, unmodified, lowercasing the state code', async () => {
    mockGetFederalDelegation.mockResolvedValueOnce([member]);
    const res = await request(app).get('/api/admin/coverage/federal?state=FL');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ state: 'fl', members: [member] });
    expect(mockGetFederalDelegation).toHaveBeenCalledWith('fl');
  });

  it('400 when state param is missing or not a 2-letter code', async () => {
    for (const qs of ['', '?state=', '?state=flx', '?state=f1']) {
      const res = await request(app).get(`/api/admin/coverage/federal${qs}`);
      expect(res.status).toBe(400);
    }
    expect(mockGetFederalDelegation).not.toHaveBeenCalled();
  });
});

describe('ELEC-03: state/county denominator consistency', () => {
  it('the state countyCoverage.races_total matches the sum of the county drill-down races for the same state', async () => {
    mockGetElectionsStateScores.mockResolvedValueOnce([stateElection]);
    mockGetElectionsCountyScores.mockResolvedValueOnce(countyPayload);

    const stateRes = await request(app).get('/api/admin/coverage/map?metric=elections&level=state');
    const countyRes = await request(app).get('/api/admin/coverage/map?metric=elections&level=county&state=mi');

    const mi = stateRes.body.states.find((s: { code: string }) => s.code === 'mi');
    const countyDrilldownTotal = countyRes.body.counties.reduce(
      (sum: number, c: { races: unknown[] }) => sum + c.races.length,
      0,
    );

    // The route performs no aggregation of its own — this assertion proves the two
    // mocked service responses are internally consistent BY CONSTRUCTION (both derived
    // from the same fixture race set), and that the route forwards each number without
    // alteration. A regression in route glue that dropped/duplicated data would break
    // this equality even though each branch's own mock would still report success.
    expect(mi.countyCoverage.races_total).toBe(countyDrilldownTotal);
  });
});

// Task 13, R1: the route rejects a malformed body with 400 before resolveResearchReview ever
// runs — a bad shape must never reach the service (or the DB).
describe('POST /api/admin/research-review/:id/resolve — approval input validation', () => {
  it('400 when humanVerifiedUrls is not an array', async () => {
    const res = await request(app)
      .post('/api/admin/research-review/rev-1/resolve')
      .send({ humanVerifiedUrls: 'https://a.example' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/humanVerifiedUrls/);
    expect(mockResolveResearchReview).not.toHaveBeenCalled();
  });

  it('400 when humanVerifiedUrls contains a non-string entry', async () => {
    const res = await request(app)
      .post('/api/admin/research-review/rev-1/resolve')
      .send({ humanVerifiedUrls: ['https://a.example', 5] });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/humanVerifiedUrls/);
    expect(mockResolveResearchReview).not.toHaveBeenCalled();
  });

  it.each([7, 2.5, -1, '3'])('400 when valueOverride is %j (not absent, null, or an integer 0-5)', async (bad) => {
    const res = await request(app)
      .post('/api/admin/research-review/rev-1/resolve')
      .send({ valueOverride: bad });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/valueOverride/);
    expect(mockResolveResearchReview).not.toHaveBeenCalled();
  });

  it('400 when reasoningOverride is not a string', async () => {
    const res = await request(app)
      .post('/api/admin/research-review/rev-1/resolve')
      .send({ reasoningOverride: 42 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/reasoningOverride/);
    expect(mockResolveResearchReview).not.toHaveBeenCalled();
  });

  it('reaches the service when humanVerifiedUrls is absent and valueOverride is null (both allowed)', async () => {
    const res = await request(app)
      .post('/api/admin/research-review/rev-1/resolve')
      .send({ valueOverride: null });
    expect(res.status).toBe(200);
    expect(mockResolveResearchReview).toHaveBeenCalledTimes(1);
    const call = mockResolveResearchReview.mock.calls[0];
    expect(call[0]).toBe('rev-1');
    expect(call[2]).toEqual([]);
    expect(call[3]).toBe(null);
    expect(call[4]).toBeUndefined();
  });

  it('reaches the service with a valid integer valueOverride 1-5 and a string array', async () => {
    const res = await request(app)
      .post('/api/admin/research-review/rev-1/resolve')
      .send({ humanVerifiedUrls: ['https://a.example'], valueOverride: 3, reasoningOverride: 'why' });
    expect(res.status).toBe(200);
    const call = mockResolveResearchReview.mock.calls[0];
    expect(call[0]).toBe('rev-1');
    expect(call[2]).toEqual(['https://a.example']);
    expect(call[3]).toBe(3);
    expect(call[4]).toBe('why');
  });

  // CA_0303: 0 is a blank. The route passes it and its reason on; the service requires the reason.
  it('reaches the service with valueOverride 0 and a blankReasonOverride', async () => {
    const res = await request(app)
      .post('/api/admin/research-review/rev-1/resolve')
      .send({ valueOverride: 0, reasoningOverride: 'direction only', blankReasonOverride: 'direction-only' });
    expect(res.status).toBe(200);
    const call = mockResolveResearchReview.mock.calls[0];
    expect(call[3]).toBe(0);
    expect(call[5]).toBe('direction-only');
  });

  it('400 when blankReasonOverride is not a string', async () => {
    const res = await request(app)
      .post('/api/admin/research-review/rev-1/resolve')
      .send({ valueOverride: 0, blankReasonOverride: 3 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/blankReasonOverride/);
    expect(mockResolveResearchReview).not.toHaveBeenCalled();
  });

  // CA_0264: the ladder check's two outcomes, as the page receives them.
  it('returns ladderRevisionUnknown so the page can flag a legacy row', async () => {
    mockResolveResearchReview.mockResolvedValueOnce({ ladderRevisionUnknown: true });
    const res = await request(app).post('/api/admin/research-review/rev-1/resolve').send({});
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, ladderRevisionUnknown: true });
  });
  it('409 with the service message when the ladder changed since the row was researched', async () => {
    mockResolveResearchReview.mockRejectedValueOnce(Object.assign(
      new Error('the ladder changed since this row was researched — re-research it'), { code: 'CONFLICT' }));
    const res = await request(app).post('/api/admin/research-review/rev-1/resolve').send({});
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('the ladder changed since this row was researched — re-research it');
  });

  // Task 5, requirement 3: the route has no proposedValue/proposedReasoning to compare against
  // (that lives in the row the service already fetched), so this rule is enforced service-side —
  // the route just passes the INCOMPLETE code through as 422, same as every other INCOMPLETE.
  it('422 with the service message when a changed valueOverride carries no distinct reasoningOverride', async () => {
    mockResolveResearchReview.mockRejectedValueOnce(Object.assign(
      new Error('valueOverride differs from the proposed value — reasoningOverride must be present and explain the new value'),
      { code: 'INCOMPLETE' }));
    const res = await request(app)
      .post('/api/admin/research-review/rev-1/resolve')
      .send({ valueOverride: 4 });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe(
      'valueOverride differs from the proposed value — reasoningOverride must be present and explain the new value');
  });
});

// I5 (final review 2026-09-24): a reject that finds no pending row is loud, not a silent 200.
describe('POST /api/admin/research-review/:id/reject', () => {
  it('200 on a pending row', async () => {
    const res = await request(app).post('/api/admin/research-review/rev-1/reject').send({ notes: 'n' });
    expect(res.status).toBe(200);
  });
  it('409 with the service message when the row is no longer pending', async () => {
    mockRejectResearchReview.mockRejectedValueOnce(Object.assign(
      new Error('Review row is resolved, not pending — only a pending row can be rejected'), { code: 'CONFLICT' }));
    const res = await request(app).post('/api/admin/research-review/rev-1/reject').send({});
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Review row is resolved, not pending — only a pending row can be rejected');
  });
  it('404 when the id names no row', async () => {
    mockRejectResearchReview.mockRejectedValueOnce(Object.assign(new Error('Not found'), { code: 'NOT_FOUND' }));
    const res = await request(app).post('/api/admin/research-review/nope/reject').send({});
    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// County banner review (plan 2 of the county banner programme)

describe('GET /api/admin/county-banners/*', () => {
  beforeEach(() => {
    mockListStates.mockReset();
    mockGetStateCounties.mockReset();
    mockRecordDecision.mockReset();
    mockIsWritable.mockReset();
  });

  it('lists states with a count per status', async () => {
    mockListStates.mockResolvedValue([
      { stateUsps: 'DE', counties: 3, pending: 2, keep: 1, needsAnotherLook: 0 },
    ]);
    const res = await request(app).get('/api/admin/county-banners/states');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { stateUsps: 'DE', counties: 3, pending: 2, keep: 1, needsAnotherLook: 0 },
    ]);
  });

  it('reports whether saving is switched on at all', async () => {
    // The page shows this from load. Discovering it on the twentieth county is the failure.
    mockIsWritable.mockResolvedValue(false);
    const res = await request(app).get('/api/admin/county-banners/health');
    expect(res.status).toBe(200);
    expect(res.body.writable).toBe(false);
  });

  it('returns a state\'s counties', async () => {
    mockGetStateCounties.mockResolvedValue([{ geoid: '10001', countyName: 'Kent County', candidates: [] }]);
    const res = await request(app).get('/api/admin/county-banners/DE');
    expect(res.status).toBe(200);
    expect(mockGetStateCounties).toHaveBeenCalledWith('DE');
    expect(res.body[0].geoid).toBe('10001');
  });
});

describe('POST /api/admin/county-banners/:geoid/decision', () => {
  const body = {
    status: 'keep', chosenTitle: 'File:A.jpg', verticalAnchor: 0.35,
    focus: '50% 30%', captionSighted: false,
  };

  beforeEach(() => { mockRecordDecision.mockReset(); });

  it('returns the saved row with focus unchanged', async () => {
    // Review Focus 2: a round trip that reformats the string is a silent re-centre.
    mockRecordDecision.mockResolvedValue({
      geoid: '10001', status: 'keep', focus: '50% 30%', decidedAt: '2026-11-20T10:00:00.000Z',
    });
    const res = await request(app).post('/api/admin/county-banners/10001/decision').send(body);
    expect(res.status).toBe(200);
    expect(res.body.focus).toBe('50% 30%');
    expect(res.body.decidedAt).toBe('2026-11-20T10:00:00.000Z');
  });

  it('returns 400 carrying the service message when the decision is refused', async () => {
    // 🔴 NOT a 500. The operator has to be able to read WHY the save was refused — that is the
    // "NOT SAVED, with the reason" half of the spec's saving rule.
    mockRecordDecision.mockRejectedValue(
      new FakeDecisionError('A county that needs another look ships blank.'),
    );
    const res = await request(app).post('/api/admin/county-banners/10001/decision').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('ships blank');
  });

  it('returns 500 without leaking internals when something unexpected breaks', async () => {
    mockRecordDecision.mockRejectedValue(new Error('connection terminated at 10.0.0.4'));
    const res = await request(app).post('/api/admin/county-banners/10001/decision').send(body);
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('10.0.0.4');
  });

  it('rejects a body that is not a decision', async () => {
    const res = await request(app)
      .post('/api/admin/county-banners/10001/decision')
      .send({ status: 'maybe' });
    expect(res.status).toBe(400);
    expect(mockRecordDecision).not.toHaveBeenCalled();
  });
});

describe('the audit log must not undo a save (review I10)', () => {
  it('still returns the saved row when the audit write fails', async () => {
    // 🔴 The decision is already in the database by this point. A throw here would report
    // "NOT SAVED" for a county that IS saved — the exact failure this surface exists to stop.
    mockRecordDecision.mockReset();
    mockRecordDecision.mockResolvedValue({ geoid: '10001', status: 'keep', focus: '50% 30%' });
    const res = await request(app)
      .post('/api/admin/county-banners/10001/decision')
      .send({ status: 'keep', chosenTitle: 'File:A.jpg', verticalAnchor: 0.35, focus: '50% 30%', captionSighted: false });
    expect(res.status).toBe(200);
    expect(res.body.focus).toBe('50% 30%');
  });
});

describe('DELETE /api/admin/accounts/:userId — one deletion module (decision 2026-12-04)', () => {
  // The shared app's requireAuth mock sets no user id; this one does, so SELF_DELETE can be tested.
  const asAdmin = express();
  asAdmin.use(express.json());
  asAdmin.use((req, _res, next) => { (req as unknown as { userId: string }).userId = 'admin-1'; next(); });
  asAdmin.use('/api/admin', adminRouter);

  beforeEach(() => {
    mockDeleteAccountCompletely.mockReset();
    mockDeleteAccountCompletely.mockResolvedValue({ nameErased: true, workosDeleted: true, emailSent: true });
  });

  it('admin delete calls deleteAccountCompletely with the target id', async () => {
    const res = await request(asAdmin).delete('/api/admin/accounts/member-9');
    expect(res.status).toBe(200);
    expect(mockDeleteAccountCompletely).toHaveBeenCalledTimes(1);
    expect(mockDeleteAccountCompletely.mock.calls[0][0]).toBe('member-9');
    // An admin removal sends no "deleted, as you asked" email.
    expect(mockDeleteAccountCompletely.mock.calls[0][2]).toEqual({ notify: false });
  });

  it('self-delete still 400, and nothing is deleted', async () => {
    const res = await request(asAdmin).delete('/api/admin/accounts/admin-1');
    expect(res.status).toBe(400);
    expect(mockDeleteAccountCompletely).not.toHaveBeenCalled();
  });

  it('a user Supabase does not know still 404', async () => {
    mockDeleteAccountCompletely.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'NOT_FOUND' }));
    const res = await request(asAdmin).delete('/api/admin/accounts/nobody');
    expect(res.status).toBe(404);
  });

  it('a blocked deletion → 409 naming the tables that hold rows', async () => {
    mockDeleteAccountCompletely.mockRejectedValueOnce(Object.assign(new Error('x'), {
      code: 'ACCOUNT_DELETE_BLOCKED', tables: ['inform.politician_answers', 'public.role_audit_log'],
    }));
    const res = await request(asAdmin).delete('/api/admin/accounts/member-9');
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ACCOUNT_DELETE_BLOCKED');
    expect(res.body.error).toContain('inform.politician_answers');
    expect(res.body.error).toContain('public.role_audit_log');
    expect(res.body.tables).toEqual(['inform.politician_answers', 'public.role_audit_log']);
  });

  it('a failed blocker check → 500 BLOCKER_CHECK_FAILED', async () => {
    mockDeleteAccountCompletely.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'BLOCKER_CHECK_FAILED' }));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await request(asAdmin).delete('/api/admin/accounts/member-9');
    expect(res.status).toBe(500);
    expect(res.body.code).toBe('BLOCKER_CHECK_FAILED');
  });

  it('a failed step → 500 with its code', async () => {
    mockDeleteAccountCompletely.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ERASE_FAILED' }));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await request(asAdmin).delete('/api/admin/accounts/member-9');
    expect(res.status).toBe(500);
    expect(res.body.code).toBe('ERASE_FAILED');
  });
});
