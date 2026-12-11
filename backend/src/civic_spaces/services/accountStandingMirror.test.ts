import { describe, it, expect, vi, beforeEach } from 'vitest'

// Importing the module pulls in config/database → lib/env, whose top-level validation calls
// process.exit(1) when the app's env vars are absent (as they are under vitest). Mock env to an
// empty object so the import chain resolves — the convention the rest of this module's unit
// tests use. No DB connection is opened at import time.
vi.mock('../../lib/env.js', () => ({ env: {} }))

const { queryMock } = vi.hoisted(() => ({ queryMock: vi.fn() }))
vi.mock('../config/database.js', () => ({ pool: { query: queryMock } }))

import { mirrorAccountStanding } from './accountStandingMirror.js'

describe('mirrorAccountStanding', () => {
  beforeEach(() => queryMock.mockReset())

  it('writes the new standing onto that member row and no other', async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [] })

    await mirrorAccountStanding('user-123', 'suspended')

    const [sql, params] = queryMock.mock.calls[0] as [string, unknown[]]
    expect(sql).toMatch(/UPDATE connected_profiles/)
    expect(sql).toMatch(/SET account_standing = \$2/)
    expect(sql).toMatch(/WHERE user_id = \$1/)
    expect(params).toEqual(['user-123', 'suspended'])
  })

  it('mirrors a reinstatement too', async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [] })

    await mirrorAccountStanding('user-123', 'active')

    const params = queryMock.mock.calls[0][1] as unknown[]
    expect(params[1]).toBe('active')
  })

  // 🔴 The directory is opt-in: a row exists only because the member went through
  // POST /api/civic-spaces/assign. Suspending an account that never joined must not put that
  // person in the member directory. An UPDATE that matches nothing is the correct outcome, so
  // this guards the SQL TEXT as well as the result — a mocked pool cannot see the statement,
  // and an upsert would pass every other assertion in this file.
  it('never creates a profile row for an account that has none', async () => {
    queryMock.mockResolvedValue({ rowCount: 0, rows: [] })

    const mirrored = await mirrorAccountStanding('never-joined', 'suspended')

    const sql = queryMock.mock.calls[0][0] as string
    expect(sql).not.toMatch(/INSERT/i)
    expect(sql).not.toMatch(/ON CONFLICT/i)
    expect(mirrored).toBe(false)
    expect(queryMock).toHaveBeenCalledTimes(1)
  })

  it('reports that a row was mirrored when one was', async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [] })
    expect(await mirrorAccountStanding('user-123', 'suspended')).toBe(true)
  })
})
