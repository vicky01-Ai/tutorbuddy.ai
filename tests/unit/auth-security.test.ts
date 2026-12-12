import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import {
  isBlockedEmailDomain,
  isValidEmailSyntax,
  normalizeEmail,
} from '@/lib/auth/email'
import { verifyEmailDomain } from '@/lib/auth/email-server'
import {
  decryptTemporaryPassword,
  encryptTemporaryPassword,
  generateNumericOtp,
  hashOtp,
  hashResetToken,
  verifyOtpHash,
  verifyResetTokenHash,
} from '@/lib/auth/crypto'

// In-memory Supabase Admin mock for full backend OTP, Reset Password, and Google OAuth tests
type OtpRow = {
  id: string
  email: string
  purpose: 'signup' | 'password_reset'
  otp_hash: string
  attempts: number
  max_attempts: number
  is_locked: boolean
  is_used: boolean
  expires_at: string
  last_sent_at: string
  request_ip: string | null
  reset_token_hash: string | null
  reset_expires_at: string | null
  reset_used: boolean
  created_at: string
}

type PendingRow = {
  email: string
  display_name: string
  password_ciphertext: string
  expires_at: string
  updated_at: string
}

type RateEventRow = {
  id: string
  rate_key: string
  purpose: string
  created_at: string
}

type AuthUserRow = {
  id: string
  email: string
  email_confirmed_at: string | null
  raw_user_meta_data: Record<string, unknown>
}

const dbState = {
  auth_otps: [] as OtpRow[],
  pending_signups: [] as PendingRow[],
  auth_rate_limit_events: [] as RateEventRow[],
  users: [] as AuthUserRow[],
  sentEmails: [] as Array<{ to: string; otp: string; purpose: string }>,
}

const mockSsrSignInWithPassword = vi.fn(async () => ({ error: null }))
const mockSsrVerifyOtp = vi.fn(async () => ({ error: null }))
const mockUpdateUserById = vi.fn(async (id: string, attrs: Record<string, unknown>) => {
  const user = dbState.users.find((u) => u.id === id)
  if (user && attrs.user_metadata) {
    user.raw_user_meta_data = attrs.user_metadata as Record<string, unknown>
  }
  return { data: { user }, error: null }
})
const mockCreateUser = vi.fn(async (attrs: { email: string; user_metadata?: Record<string, unknown> }) => {
  const user: AuthUserRow = {
    id: `user-${dbState.users.length + 1}`,
    email: attrs.email.toLowerCase(),
    email_confirmed_at: new Date().toISOString(),
    raw_user_meta_data: attrs.user_metadata ?? {},
  }
  dbState.users.push(user)
  return { data: { user }, error: null }
})
const mockGenerateLink = vi.fn(async ({ email }: { email: string }) => ({
  data: { properties: { hashed_token: `hashed-link-${email}` } },
  error: null,
}))

function createFakeTableQuery(table: 'auth_otps' | 'pending_signups' | 'auth_rate_limit_events') {
  const filters: Array<(row: Record<string, unknown>) => boolean> = []
  let orderCol: string | null = null
  let orderAsc = true
  let limitVal: number | null = null
  let mode: 'select' | 'update' | 'delete' = 'select'
  let updatePayload: Record<string, unknown> = {}
  let countOnly = false

  const builder: Record<string, unknown> = {
    select(_cols?: string, opts?: { count?: string; head?: boolean }) {
      if (opts?.head && opts?.count === 'exact') {
        countOnly = true
      }
      return builder
    },
    insert(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
      const items = Array.isArray(payload) ? payload : [payload]
      const inserted: Record<string, unknown>[] = []
      for (const item of items) {
        const row = {
          id: `row-${Math.random().toString(36).slice(2)}`,
          created_at: new Date().toISOString(),
          reset_token_hash: null,
          reset_expires_at: null,
          reset_used: false,
          ...item,
        }
        ;(dbState[table] as Array<Record<string, unknown>>).push(row)
        inserted.push(row)
      }
      return {
        select: () => ({
          single: async () => ({ data: inserted[0], error: null }),
        }),
        then: (resolve: (val: unknown) => void) => resolve({ data: inserted, error: null }),
      }
    },
    upsert(payload: Record<string, unknown>) {
      if (table === 'pending_signups') {
        const idx = dbState.pending_signups.findIndex((r) => r.email === payload.email)
        if (idx >= 0) {
          dbState.pending_signups[idx] = payload as PendingRow
        } else {
          dbState.pending_signups.push(payload as PendingRow)
        }
      }
      return Promise.resolve({ data: payload, error: null })
    },
    update(payload: Record<string, unknown>) {
      mode = 'update'
      updatePayload = payload
      return builder
    },
    delete() {
      mode = 'delete'
      return builder
    },
    eq(col: string, val: unknown) {
      filters.push((row) => row[col] === val)
      return builder
    },
    gte(col: string, val: string) {
      filters.push((row) => String(row[col]) >= val)
      return builder
    },
    not(col: string, op: string, val: unknown) {
      if (op === 'is' && val === null) {
        filters.push((row) => row[col] !== null && row[col] !== undefined)
      }
      return builder
    },
    order(col: string, opts?: { ascending?: boolean }) {
      orderCol = col
      orderAsc = opts?.ascending ?? true
      return builder
    },
    limit(n: number) {
      limitVal = n
      return builder
    },
    async maybeSingle() {
      const res = await execute()
      return { data: res.data?.[0] ?? null, error: null }
    },
    then(resolve: (val: unknown) => void) {
      return execute().then(resolve)
    },
  }

  async function execute(): Promise<{ data: Record<string, unknown>[] | null; count?: number; error: null }> {
    const rows = dbState[table] as Array<Record<string, unknown>>
    const matched = rows.filter((r) => filters.every((fn) => fn(r)))

    if (mode === 'delete') {
      dbState[table] = rows.filter((r) => !filters.every((fn) => fn(r))) as never
      return { data: matched, error: null }
    }

    if (mode === 'update') {
      for (const r of matched) {
        Object.assign(r, updatePayload)
      }
      return { data: matched, error: null }
    }

    if (countOnly) {
      return { data: null, count: matched.length, error: null }
    }

    const sorted = [...matched]
    if (orderCol) {
      sorted.sort((a, b) => {
        const av = String(a[orderCol!])
        const bv = String(b[orderCol!])
        return orderAsc ? av.localeCompare(bv) : bv.localeCompare(av)
      })
    }
    const sliced = limitVal !== null ? sorted.slice(0, limitVal) : sorted
    return { data: sliced, error: null }
  }

  return builder
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    rpc: async (fnName: string, params: { target_email: string }) => {
      if (fnName === 'find_auth_user_by_email') {
        const normalized = params.target_email.trim().toLowerCase()
        const found = dbState.users.filter((u) => u.email.toLowerCase() === normalized)
        return { data: found, error: null }
      }
      return { data: [], error: null }
    },
    from: (table: 'auth_otps' | 'pending_signups' | 'auth_rate_limit_events') =>
      createFakeTableQuery(table),
    auth: {
      admin: {
        createUser: mockCreateUser,
        updateUserById: mockUpdateUserById,
        generateLink: mockGenerateLink,
      },
    },
  }),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: mockSsrSignInWithPassword,
      verifyOtp: mockSsrVerifyOtp,
    },
  }),
}))

vi.mock('@/lib/auth/mailer', () => ({
  sendOtpEmail: vi.fn(async (params: { to: string; otp: string; purpose: string }) => {
    dbState.sentEmails.push(params)
  }),
}))

describe('Email Normalization, Syntax & Domain Validation', () => {
  it('normalizes email inputs consistently', () => {
    expect(normalizeEmail('  Test.User@GMAIL.com \n')).toBe('test.user@gmail.com')
    expect(isValidEmailSyntax('  Test@Gmail.com ')).toBe(true)
    expect(isValidEmailSyntax('bad..dot@gmail.com')).toBe(false)
    expect(isValidEmailSyntax('no-tld@localhost')).toBe(false)
    expect(isValidEmailSyntax('user@123.456')).toBe(false)
  })

  it('blocks disposable/fake domains and domains without active MX records', async () => {
    expect(isBlockedEmailDomain('mailinator.com')).toBe(true)
    expect(isBlockedEmailDomain('sub.yopmail.com')).toBe(true)
    expect(isBlockedEmailDomain('gmail.com')).toBe(false)

    const disposableRes = await verifyEmailDomain('user@mailinator.com')
    expect(disposableRes.valid).toBe(false)

    const nullMxRes = await verifyEmailDomain('user@customdomain.com', async () => [
      { exchange: '', priority: 0 },
    ])
    expect(nullMxRes.valid).toBe(false)

    const nxDomainRes = await verifyEmailDomain('user@nonexistent.xyz', async () => {
      throw Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' })
    })
    expect(nxDomainRes.valid).toBe(false)

    const validMxRes = await verifyEmailDomain('  Test@Gmail.com ', async () => [
      { exchange: 'gmail-smtp-in.l.google.com', priority: 5 },
    ])
    expect(validMxRes).toEqual({ valid: true, email: 'test@gmail.com' })
  })
})

describe('OTP Cryptographic Hashing, Temporary Password Encryption & Reset Tokens', () => {
  beforeEach(() => {
    process.env.OTP_HMAC_SECRET = 'unit-test-secret-key-for-otp-hmac'
  })

  it('hashes OTP bound strictly to normalized email and purpose', () => {
    const otp = generateNumericOtp(6)
    expect(otp).toMatch(/^\d{6}$/)

    const hash = hashOtp(otp, 'alice@gmail.com', 'signup')
    expect(hash).not.toContain(otp)
    expect(verifyOtpHash(otp, 'alice@gmail.com', 'signup', hash)).toBe(true)
    // Wrong email or wrong purpose MUST fail
    expect(verifyOtpHash(otp, 'bob@gmail.com', 'signup', hash)).toBe(false)
    expect(verifyOtpHash(otp, 'alice@gmail.com', 'password_reset', hash)).toBe(false)
    expect(verifyOtpHash('000000', 'alice@gmail.com', 'signup', hash)).toBe(false)
  })

  it('encrypts and decrypts temporary signup passwords without storing plaintext', () => {
    const cipher = encryptTemporaryPassword('MySecretPass123!')
    expect(cipher).not.toContain('MySecretPass123!')
    expect(decryptTemporaryPassword(cipher)).toBe('MySecretPass123!')
  })

  it('verifies reset tokens strictly against normalized email', () => {
    const h = hashResetToken('token-abc-123', 'alice@gmail.com')
    expect(verifyResetTokenHash('token-abc-123', 'alice@gmail.com', h)).toBe(true)
    expect(verifyResetTokenHash('token-abc-123', 'other@gmail.com', h)).toBe(false)
  })
})

describe('Backend OTP Security: Locking after 5 attempts, Expiry, Resend Caps, Invalidation & Reset Flow', () => {
  beforeEach(() => {
    process.env.OTP_HMAC_SECRET = 'unit-test-secret-key-for-otp-hmac'
    dbState.auth_otps = []
    dbState.pending_signups = []
    dbState.auth_rate_limit_events = []
    dbState.users = []
    dbState.sentEmails = []
    vi.clearAllMocks()
  })

  it('locks OTP after 5 failed attempts and blocks wrong-email verification', async () => {
    const { issueOtpChallenge, verifyOtpChallenge } = await import('@/lib/auth/otp')

    const issued = await issueOtpChallenge({
      email: 'Alice@Gmail.com',
      purpose: 'signup',
      clientIp: '10.0.0.1',
    })
    expect(issued.success).toBe(true)
    expect(dbState.sentEmails).toHaveLength(1)
    const realOtp = dbState.sentEmails[0]!.otp

    // Wrong email cannot verify Alice's OTP
    const wrongEmailRes = await verifyOtpChallenge({
      email: 'mallory@gmail.com',
      otp: realOtp,
      purpose: 'signup',
    })
    expect(wrongEmailRes.valid).toBe(false)

    // 5 wrong attempts lock the OTP
    for (let i = 1; i <= 4; i++) {
      const failRes = await verifyOtpChallenge({
        email: 'alice@gmail.com',
        otp: '000000',
        purpose: 'signup',
      })
      expect(failRes.valid).toBe(false)
      expect(failRes.locked).toBeFalsy()
      expect(failRes.attemptsRemaining).toBe(5 - i)
    }

    const fifthFail = await verifyOtpChallenge({
      email: 'alice@gmail.com',
      otp: '000000',
      purpose: 'signup',
    })
    expect(fifthFail.valid).toBe(false)
    expect(fifthFail.locked).toBe(true)

    // Even the real OTP is now rejected once locked
    const afterLock = await verifyOtpChallenge({
      email: 'alice@gmail.com',
      otp: realOtp,
      purpose: 'signup',
    })
    expect(afterLock.valid).toBe(false)
    expect(afterLock.locked).toBe(true)
  })

  it('rejects expired OTPs', async () => {
    const { issueOtpChallenge, verifyOtpChallenge } = await import('@/lib/auth/otp')
    await issueOtpChallenge({
      email: 'alice@gmail.com',
      purpose: 'signup',
      clientIp: '10.0.0.2',
    })
    const realOtp = dbState.sentEmails[0]!.otp

    // Force expiration in DB
    dbState.auth_otps[0]!.expires_at = new Date(Date.now() - 1000).toISOString()

    const res = await verifyOtpChallenge({
      email: 'alice@gmail.com',
      otp: realOtp,
      purpose: 'signup',
    })
    expect(res.valid).toBe(false)
    expect(res.expired).toBe(true)
  })

  it('enforces 60s cooldown, max 5 sends/15m per email/IP, and invalidates older OTPs on resend', async () => {
    const { issueOtpChallenge, verifyOtpChallenge } = await import('@/lib/auth/otp')

    const first = await issueOtpChallenge({
      email: 'bob@gmail.com',
      purpose: 'signup',
      clientIp: '10.0.0.3',
    })
    expect(first.success).toBe(true)
    const firstOtp = dbState.sentEmails[0]!.otp

    // Immediate resend within 60s must be blocked
    const immediateResend = await issueOtpChallenge({
      email: 'bob@gmail.com',
      purpose: 'signup',
      clientIp: '10.0.0.3',
    })
    expect(immediateResend.success).toBe(false)
    expect(immediateResend.retryAfterSeconds).toBeGreaterThan(0)

    // Simulate 61 seconds elapsed -> resend succeeds and invalidates firstOtp
    dbState.auth_otps[0]!.last_sent_at = new Date(Date.now() - 61_000).toISOString()
    const second = await issueOtpChallenge({
      email: 'bob@gmail.com',
      purpose: 'signup',
      clientIp: '10.0.0.3',
    })
    expect(second.success).toBe(true)
    const secondOtp = dbState.sentEmails[1]!.otp

    const tryOldOtp = await verifyOtpChallenge({
      email: 'bob@gmail.com',
      otp: firstOtp,
      purpose: 'signup',
    })
    expect(tryOldOtp.valid).toBe(false)

    // Exhaust 5 sends in 15m window -> 6th send blocked
    for (let i = 2; i < 5; i++) {
      dbState.auth_otps[dbState.auth_otps.length - 1]!.last_sent_at = new Date(
        Date.now() - 61_000
      ).toISOString()
      const next = await issueOtpChallenge({
        email: 'bob@gmail.com',
        purpose: 'signup',
        clientIp: '10.0.0.3',
      })
      expect(next.success).toBe(true)
    }

    dbState.auth_otps[dbState.auth_otps.length - 1]!.last_sent_at = new Date(
      Date.now() - 61_000
    ).toISOString()
    const sixth = await issueOtpChallenge({
      email: 'bob@gmail.com',
      purpose: 'signup',
      clientIp: '10.0.0.3',
    })
    expect(sixth.success).toBe(false)
    expect(sixth.error).toContain('Too many code requests')
    expect(secondOtp).toMatch(/^\d{6}$/)
  })

  it('prevents password reset OTP bypass and completes end-to-end reset when OTP is verified', async () => {
    dbState.users.push({
      id: 'u-reset-1',
      email: 'reset@gmail.com',
      email_confirmed_at: new Date().toISOString(),
      raw_user_meta_data: { display_name: 'Reset User' },
    })

    const { issueOtpChallenge, verifyOtpChallenge } = await import('@/lib/auth/otp')
    const { POST: resetPasswordPost } = await import('@/app/api/auth/reset-password/route')

    // Attempt direct reset without OTP -> MUST FAIL (403)
    const bypassReq = new NextRequest('http://localhost:3000/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'reset@gmail.com',
        resetToken: 'forged-token-attempt-123456',
        password: 'NewPassword123',
        confirmPassword: 'NewPassword123',
      }),
    })
    const bypassRes = await resetPasswordPost(bypassReq)
    expect(bypassRes.status).toBe(403)

    // Issue OTP -> verify OTP -> receive resetToken -> reset password
    await issueOtpChallenge({
      email: 'Reset@Gmail.com',
      purpose: 'password_reset',
      clientIp: '10.0.0.9',
    })
    const otp = dbState.sentEmails[0]!.otp

    const verifyRes = await verifyOtpChallenge({
      email: 'reset@gmail.com',
      otp,
      purpose: 'password_reset',
    })
    expect(verifyRes.valid).toBe(true)
    expect(verifyRes.resetToken).toBeTruthy()

    const validResetReq = new NextRequest('http://localhost:3000/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'Reset@Gmail.com',
        resetToken: verifyRes.resetToken,
        password: 'NewPassword123',
        confirmPassword: 'NewPassword123',
      }),
    })
    const okRes = await resetPasswordPost(validResetReq)
    expect(okRes.status).toBe(200)
    expect(mockUpdateUserById).toHaveBeenCalledWith('u-reset-1', {
      password: 'NewPassword123',
      email_confirm: true,
    })

    // Reusing same resetToken MUST fail
    const replayReq = new NextRequest('http://localhost:3000/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'Reset@Gmail.com',
        resetToken: verifyRes.resetToken,
        password: 'NewPassword123',
        confirmPassword: 'NewPassword123',
      }),
    })
    const replayRes = await resetPasswordPost(replayReq)
    expect(replayRes.status).toBe(403)
  })
})

describe('Google OAuth Account Creation & Case-Insensitive Linking', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    process.env.GOOGLE_CLIENT_ID = 'google-client-id'
    process.env.GOOGLE_CLIENT_SECRET = 'google-client-secret'
    dbState.users = []
    dbState.pending_signups = []
    vi.clearAllMocks()
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('creates a new verified user on first Google sign-in and links existing account without duplicate', async () => {
    const { GET: googleCallback } = await import('@/app/api/auth/google/callback/route')

    global.fetch = vi.fn(async (url: string | URL | Request) => {
      const urlStr = String(url)
      if (urlStr.includes('oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'g-access-token' }), { status: 200 })
      }
      return new Response(
        JSON.stringify({
          sub: 'google-sub-1',
          email: 'Student.One@Gmail.COM',
          email_verified: true,
          name: 'Student One',
          picture: 'https://lh3.googleusercontent.com/avatar.png',
        }),
        { status: 200 }
      )
    }) as unknown as typeof fetch

    const makeCallbackReq = () =>
      new NextRequest(
        'http://localhost:3000/api/auth/google/callback?code=authcode&state=validstate',
        {
          headers: {
            cookie: 'tb_oauth_state=validstate; tb_oauth_verifier=pkceverifier; tb_oauth_next=/dashboard',
          },
        }
      )

    // First sign-in creates user with normalized email
    const firstRes = await googleCallback(makeCallbackReq())
    expect(firstRes.status).toBe(307)
    expect(firstRes.headers.get('location')).toContain('/dashboard')
    expect(dbState.users).toHaveLength(1)
    expect(dbState.users[0]!.email).toBe('student.one@gmail.com')

    // Second sign-in with same email (different casing) links cleanly with ZERO duplicate user
    const secondRes = await googleCallback(makeCallbackReq())
    expect(secondRes.status).toBe(307)
    expect(dbState.users).toHaveLength(1)
    expect(mockCreateUser).toHaveBeenCalledTimes(1)
    expect(mockUpdateUserById).toHaveBeenCalledTimes(1)
    expect(mockSsrVerifyOtp).toHaveBeenCalledTimes(2)
  })
})
