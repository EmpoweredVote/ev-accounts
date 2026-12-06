import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Same module-scope mocks as essentials.path15.test.ts.
const { poolQueryMock, adminRpcMock, repsByJurisdictionMock, localOfficialsMock } = vi.hoisted(
  () => ({
    poolQueryMock: vi.fn(),
    adminRpcMock: vi.fn(),
    repsByJurisdictionMock: vi.fn(),
    localOfficialsMock: vi.fn(),
  })
);

vi.mock('../lib/db.js', () => ({ pool: { query: poolQueryMock } }));
vi.mock('../lib/supabase.js', () => ({ supabaseAdmin: {}, adminRpc: adminRpcMock }));
vi.mock('../lib/essentialsService.js', () => ({
  getRepresentativesByAddress: vi.fn(),
  getRepresentativesByJurisdiction: repsByJurisdictionMock,
  getLocalOfficialsByUserId: localOfficialsMock,
  getGovernmentById: vi.fn(),
  getChamberById: vi.fn(),
  getDistrictById: vi.fn(),
}));
vi.mock('../lib/electionService.js', () => ({
  getElectionsByCoordinate: vi.fn(),
  getElectionsByGeoIds: vi.fn().mockResolvedValue([]),
  getCandidateById: vi.fn(),
}));
vi.mock('../lib/voterInfoService.js', () => ({ getVoterInfo: vi.fn() }));
vi.mock('../lib/geocodingService.js', () => ({
  geocodeAddress: vi.fn(),
  GeocodingError: class GeocodingError extends Error {},
}));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: { userId?: string }, _res: unknown, next: () => void) => {
    req.userId = 'user-1';
    next();
  },
  optionalAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../middleware/tierGuards.js', () => ({
  requireConnected: (_req: unknown, _res: unknown, next: () => void) => next(),
  requireEmpowered: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import essentialsRouter from './essentials.js';

const app = express();
app.use(express.json());
app.use('/api/essentials', essentialsRouter);

/** A member in Los Angeles County with every district stored and the TIGER cache filled. */
const PROFILE = {
  congressional_geo_id: '0632',
  state_senate_geo_id: '06022',
  state_house_geo_id: '06041',
  county_geo_id: '06037',
  school_district_geo_id: '0622710',
  municipality_geo_id: '0644000',
  jurisdiction_state: 'CA',
  jurisdiction_city: 'Los Angeles',
  has_coords: true,
};

function routePoolQueries(cache: Array<{ layer: string; geoid: string }>) {
  poolQueryMock.mockImplementation((sql: string) => {
    if (typeof sql !== 'string') return Promise.resolve({ rows: [] });
    if (sql.includes('FROM connect.connected_profiles')) {
      return Promise.resolve({ rows: [PROFILE], rowCount: 1 });
    }
    if (sql.includes('FROM connect.user_districts')) {
      return Promise.resolve({ rows: cache, rowCount: cache.length });
    }
    if (sql.includes('d.tiger_geoid')) {
      return Promise.resolve({
        rows: [
          { district_type: 'NATIONAL_LOWER', geo_id: '0632' },
          { district_type: 'STATE_UPPER', geo_id: '06022' },
        ],
      });
    }
    return Promise.resolve({ rows: [] });
  });
}

beforeEach(() => {
  poolQueryMock.mockReset();
  adminRpcMock.mockReset();
  repsByJurisdictionMock.mockReset();
  localOfficialsMock.mockReset();
  repsByJurisdictionMock.mockResolvedValue([]);
  localOfficialsMock.mockResolvedValue([]);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('/representatives/me Path 0 (TIGER cache)', () => {
  // The cache holds congressional, legislative and school layers only. Path 0 used to pass
  // county and school district as null, so a member served by it lost the sheriff, the DA,
  // the county judges and the school board, while Path 1 showed them.
  it('looks up the stored county and school district', async () => {
    routePoolQueries([
      { layer: 'us_house', geoid: '0632' },
      { layer: 'ca_senate', geoid: '06022' },
    ]);

    const res = await request(app).get('/api/essentials/representatives/me');

    expect(res.status).toBe(200);
    expect(repsByJurisdictionMock).toHaveBeenCalledTimes(1);
    expect(repsByJurisdictionMock.mock.calls[0][0]).toMatchObject({
      congressional: '0632',
      state_senate: '06022',
      county: '06037',
      school_district: '0622710',
    });
  });

  it('keeps a vacant X-layer county seat beside a vacant whole-county seat', async () => {
    routePoolQueries([{ layer: 'us_house', geoid: '0632' }]);
    repsByJurisdictionMock.mockResolvedValue([
      { id: null, office_id: 'assessor', office_title: 'Assessor' },
    ]);
    localOfficialsMock.mockResolvedValue([
      { id: null, office_id: 'supervisor-3', office_title: 'Supervisor' },
    ]);

    const res = await request(app).get('/api/essentials/representatives/me');

    expect(res.body.map((r: { office_id: string }) => r.office_id)).toEqual([
      'assessor',
      'supervisor-3',
    ]);
  });
});

describe('/representatives/me Path 1 (stored districts)', () => {
  it('keeps a vacant X-layer county seat beside a vacant whole-county seat', async () => {
    routePoolQueries([]); // no cache -> Path 1
    repsByJurisdictionMock.mockResolvedValue([
      { id: null, office_id: 'assessor', office_title: 'Assessor' },
    ]);
    localOfficialsMock.mockResolvedValue([
      { id: null, office_id: 'supervisor-3', office_title: 'Supervisor' },
    ]);

    const res = await request(app).get('/api/essentials/representatives/me');

    expect(res.body.map((r: { office_id: string }) => r.office_id)).toEqual([
      'assessor',
      'supervisor-3',
    ]);
  });
});
