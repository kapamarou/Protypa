jest.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: jest.fn(),
  createSupabaseServiceClient: jest.fn(),
  isServiceRoleConfigured: jest.fn(),
}))
jest.mock('@/lib/ratelimit', () => ({
  checkRateLimit: jest.fn(),
  tooManyRequests: () => new Response(null, { status: 429 }),
}))

import { createSupabaseServerClient, createSupabaseServiceClient, isServiceRoleConfigured } from '@/lib/supabase/server'
import { checkRateLimit } from '@/lib/ratelimit'
import { DELETE } from './route'

const MOCK_USER = { id: 'user-abc', email: 'test@test.com' }
const request = (origin = 'http://localhost:3000') => new Request('http://localhost:3000/api/account/delete', { method: 'DELETE', headers: { origin } })
function makeServerMock(user: unknown = MOCK_USER) {
  return { auth: { getUser: jest.fn().mockResolvedValue({ data: { user }, error: null }) } }
}
function makeAdmin(purchases: number | null = 0, receipts: number | null = 0, authError: unknown = null, queryError: unknown = null) {
  const deleteUser = jest.fn().mockResolvedValue({ error: authError })
  const eq = jest.fn((column: string) => Promise.resolve({ count: column === 'user_id' ? purchases : receipts, error: queryError }))
  const select = jest.fn(() => ({ eq }))
  const from = jest.fn(() => ({ select }))
  jest.mocked(createSupabaseServiceClient).mockReturnValue({ from, auth: { admin: { deleteUser } } } as never)
  return { deleteUser, eq, from, select }
}

describe('DELETE /api/account/delete', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    jest.mocked(isServiceRoleConfigured).mockReturnValue(true)
    jest.mocked(checkRateLimit).mockResolvedValue({ allowed: true })
    jest.mocked(createSupabaseServerClient).mockResolvedValue(makeServerMock() as never)
  })
  it('rejects cross-origin requests', async () => {
    expect((await DELETE(request('https://example.com'))).status).toBe(403)
    expect(createSupabaseServerClient).not.toHaveBeenCalled()
  })
  it('returns 503 when supabase client is not configured', async () => {
    jest.mocked(createSupabaseServerClient).mockResolvedValue(null as never)
    expect((await DELETE(request())).status).toBe(503)
  })
  it('returns 401 without authentication', async () => {
    jest.mocked(createSupabaseServerClient).mockResolvedValue(makeServerMock(null) as never)
    expect((await DELETE(request())).status).toBe(401)
  })
  it('returns 503 without service role', async () => {
    jest.mocked(isServiceRoleConfigured).mockReturnValue(false)
    expect((await DELETE(request())).status).toBe(503)
  })
  it('returns 429 when rate limited', async () => {
    jest.mocked(checkRateLimit).mockResolvedValue({ allowed: false })
    expect((await DELETE(request())).status).toBe(429)
  })
  it.each([[1, 0], [0, 1], [1, 1]])('blocks deletion with financial records (%i purchases, %i receipts)', async (purchases, receipts) => {
    const admin = makeAdmin(purchases, receipts)
    const res = await DELETE(request())
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe('FINANCIAL_RECORDS')
    expect(admin.deleteUser).not.toHaveBeenCalled()
  })
  it('fails closed when the financial query fails', async () => {
    const admin = makeAdmin(null, 0, null, { code: '42501' })
    expect((await DELETE(request())).status).toBe(503)
    expect(admin.deleteUser).not.toHaveBeenCalled()
  })
  it('fails closed when a count is missing', async () => {
    const admin = makeAdmin(0, null)
    expect((await DELETE(request())).status).toBe(503)
    expect(admin.deleteUser).not.toHaveBeenCalled()
  })
  it('returns 409 for an Auth database failure', async () => {
    makeAdmin(0, 0, { code: 'unexpected_failure', status: 500 })
    expect((await DELETE(request())).status).toBe(409)
  })
  it('returns 500 for other Auth failures', async () => {
    makeAdmin(0, 0, { code: 'other', status: 500 })
    expect((await DELETE(request())).status).toBe(500)
  })
  it('deletes only the authenticated user after successful financial checks', async () => {
    const admin = makeAdmin()
    const res = await DELETE(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
    expect(admin.from).toHaveBeenCalledWith('purchases')
    expect(admin.from).toHaveBeenCalledWith('parent_receipts')
    expect(admin.eq).toHaveBeenCalledWith('user_id', MOCK_USER.id)
    expect(admin.eq).toHaveBeenCalledWith('parent_id', MOCK_USER.id)
    expect(admin.deleteUser).toHaveBeenCalledWith(MOCK_USER.id)
  })
})
