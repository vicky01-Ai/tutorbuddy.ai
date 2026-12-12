import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { OtpVerification } from '@/components/auth/OtpVerification'

const mockServerAuth = {
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
}

const mockVerifyEmailDomain = vi.fn()
const mockFindAuthUserByEmail = vi.fn()
const mockSavePendingSignup = vi.fn()
const mockIssueOtpChallenge = vi.fn()

const mockReplace = vi.fn()
const mockRefresh = vi.fn()
const mockRedirect = vi.fn((url: string) => {
  const err = new Error(`NEXT_REDIRECT:${url}`) as Error & { digest?: string }
  err.digest = `NEXT_REDIRECT;replace;${url};307;`
  throw err
})
const mockRevalidatePath = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: mockServerAuth,
  })),
}))

vi.mock('@/lib/auth/email-server', () => ({
  verifyEmailDomain: (...args: unknown[]) => mockVerifyEmailDomain(...args),
}))

vi.mock('@/lib/auth/otp', () => ({
  extractClientIp: () => '127.0.0.1',
  findAuthUserByEmail: (...args: unknown[]) => mockFindAuthUserByEmail(...args),
  savePendingSignup: (...args: unknown[]) => mockSavePendingSignup(...args),
  issueOtpChallenge: (...args: unknown[]) => mockIssueOtpChallenge(...args),
}))

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers({ 'x-forwarded-for': '127.0.0.1' })),
}))

vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
  useRouter: () => ({
    replace: mockReplace,
    refresh: mockRefresh,
  }),
}))

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}))

describe('Auth Server Actions (Normalized Email, Domain Check, Pending Signup, Direct Login)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockVerifyEmailDomain.mockResolvedValue({ valid: true, email: 'alice@gmail.com' })
    mockFindAuthUserByEmail.mockResolvedValue(null)
    mockSavePendingSignup.mockResolvedValue({})
    mockIssueOtpChallenge.mockResolvedValue({
      success: true,
      email: 'alice@gmail.com',
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
      expiresInSeconds: 300,
      resendCooldownSeconds: 60,
    })
  })

  it('signup normalizes email, blocks active user creation before OTP, and sends verification challenge', async () => {
    const { signup } = await import('@/app/actions/auth')

    const fd = new FormData()
    fd.set('displayName', 'Alice')
    fd.set('email', '  Alice@Gmail.COM  ')
    fd.set('password', 'Password123')
    fd.set('confirmPassword', 'Password123')

    const result = await signup(fd)

    expect(mockVerifyEmailDomain).toHaveBeenCalledWith('alice@gmail.com')
    expect(mockFindAuthUserByEmail).toHaveBeenCalledWith('alice@gmail.com')
    expect(mockSavePendingSignup).toHaveBeenCalledWith({
      email: 'alice@gmail.com',
      displayName: 'Alice',
      password: 'Password123',
    })
    expect(mockIssueOtpChallenge).toHaveBeenCalledWith({
      email: 'alice@gmail.com',
      purpose: 'signup',
      clientIp: '127.0.0.1',
    })
    expect(result).toMatchObject({
      success: true,
      requiresEmailVerification: true,
      email: 'alice@gmail.com',
      resendCooldownSeconds: 60,
    })
    // Never expose OTP in response
    expect(JSON.stringify(result)).not.toMatch(/otp|token|code.*:\s*"\d{6}"/i)
    expect(mockRedirect).not.toHaveBeenCalled()
  })

  it('signup blocks invalid/fake email domains before saving or sending OTP', async () => {
    const { signup } = await import('@/app/actions/auth')
    mockVerifyEmailDomain.mockResolvedValue({
      valid: false,
      email: 'fake@nonexistent123.xyz',
      error: 'Could not verify email domain. Please enter a valid email address.',
    })

    const fd = new FormData()
    fd.set('displayName', 'Fake User')
    fd.set('email', 'fake@nonexistent123.xyz')
    fd.set('password', 'Password123')
    fd.set('confirmPassword', 'Password123')

    const result = await signup(fd)

    expect(result.error).toContain('Could not verify email domain')
    expect(mockSavePendingSignup).not.toHaveBeenCalled()
    expect(mockIssueOtpChallenge).not.toHaveBeenCalled()
  })

  it('signup treats Test@gmail.com and test@gmail.com as the same account and rejects duplicates', async () => {
    const { signup } = await import('@/app/actions/auth')
    mockVerifyEmailDomain.mockResolvedValue({ valid: true, email: 'test@gmail.com' })
    mockFindAuthUserByEmail.mockResolvedValue({
      id: 'u1',
      email: 'test@gmail.com',
      email_confirmed_at: '2026-01-01T00:00:00Z',
    })

    const fd = new FormData()
    fd.set('displayName', 'Test')
    fd.set('email', 'Test@Gmail.com')
    fd.set('password', 'Password123')
    fd.set('confirmPassword', 'Password123')

    const result = await signup(fd)
    expect(result).toEqual({
      error: 'This email is already registered. Please log in.',
    })
    expect(mockSavePendingSignup).not.toHaveBeenCalled()
    expect(mockIssueOtpChallenge).not.toHaveBeenCalled()
  })

  it('login normalizes email and signs verified user straight into /dashboard without requiring OTP', async () => {
    const { login } = await import('@/app/actions/auth')
    mockServerAuth.signInWithPassword.mockResolvedValue({
      data: { user: { id: 'u1' }, session: { access_token: 'tok' } },
      error: null,
    })

    const fd = new FormData()
    fd.set('email', '  Test@Gmail.com ')
    fd.set('password', 'Password123')

    await expect(login(fd)).rejects.toThrow('NEXT_REDIRECT:/dashboard')
    expect(mockServerAuth.signInWithPassword).toHaveBeenCalledWith({
      email: 'test@gmail.com',
      password: 'Password123',
    })
    expect(mockIssueOtpChallenge).not.toHaveBeenCalled()
  })

  it('login never triggers OTP for nonexistent/unconfirmed users', async () => {
    const { login } = await import('@/app/actions/auth')
    mockServerAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 },
    })

    const fd = new FormData()
    fd.set('email', 'Random@Gmail.com')
    fd.set('password', 'WrongPass123')

    const result = await login(fd)
    expect(result).toEqual({
      error: 'Invalid email or password. Please try again.',
    })
    expect(mockIssueOtpChallenge).not.toHaveBeenCalled()
  })

  it('forgotPassword rejects unknown email without sending any OTP', async () => {
    const { forgotPassword } = await import('@/app/actions/auth')
    mockVerifyEmailDomain.mockResolvedValue({ valid: true, email: 'nobody@gmail.com' })
    mockFindAuthUserByEmail.mockResolvedValue(null)

    const fd = new FormData()
    fd.set('email', 'Nobody@Gmail.com')

    const result = await forgotPassword(fd)
    expect(result.error).toContain('No account found')
    expect(mockIssueOtpChallenge).not.toHaveBeenCalled()
  })

  it('forgotPassword issues password_reset OTP when user exists', async () => {
    const { forgotPassword } = await import('@/app/actions/auth')
    mockVerifyEmailDomain.mockResolvedValue({ valid: true, email: 'alice@gmail.com' })
    mockFindAuthUserByEmail.mockResolvedValue({
      id: 'u1',
      email: 'alice@gmail.com',
      email_confirmed_at: '2026-01-01T00:00:00Z',
    })

    const fd = new FormData()
    fd.set('email', 'Alice@Gmail.com')

    const result = await forgotPassword(fd)
    expect(mockIssueOtpChallenge).toHaveBeenCalledWith({
      email: 'alice@gmail.com',
      purpose: 'password_reset',
      clientIp: '127.0.0.1',
    })
    expect(result).toMatchObject({
      success: true,
      email: 'alice@gmail.com',
    })
  })
})

describe('OtpVerification Component (Backend Verify, Live Countdown, Resend Cooldown)', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    global.fetch = vi.fn() as unknown as typeof fetch
  })

  afterEach(() => {
    vi.useRealTimers()
    global.fetch = originalFetch
  })

  it('normalizes email, shows 5:00 countdown timer, verifies via /api/auth/otp/verify, and redirects', async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, redirectTo: '/dashboard' }),
    } as Response)

    const onSuccess = vi.fn()
    const expiresAt = new Date(Date.now() + 300_000).toISOString()

    render(
      <OtpVerification
        email="  Student@Gmail.COM "
        initialExpiresAt={expiresAt}
        onSuccess={onSuccess}
      />
    )

    expect(screen.getByText('student@gmail.com')).toBeTruthy()
    expect(screen.getByTestId('otp-expiry-timer').textContent).toContain('05:00')

    const input = screen.getByLabelText('Verification Code') as HTMLInputElement
    expect(document.activeElement).toBe(input)

    fireEvent.change(input, { target: { value: '123456' } })
    await act(async () => {
      fireEvent.submit(input.closest('form')!)
    })

    expect(global.fetch).toHaveBeenCalledWith(
      '/api/auth/otp/verify',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          email: 'student@gmail.com',
          token: '123456',
          purpose: 'signup',
        }),
      })
    )
    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(mockReplace).toHaveBeenCalledWith('/dashboard')
    expect(mockRefresh).toHaveBeenCalledTimes(1)
  })

  it('expires countdown after 5 minutes and disables submit until resent', async () => {
    const expiresAt = new Date(Date.now() + 5_000).toISOString()
    render(<OtpVerification email="student@gmail.com" initialExpiresAt={expiresAt} />)

    const input = screen.getByLabelText('Verification Code') as HTMLInputElement
    fireEvent.change(input, { target: { value: '123456' } })

    const verifyButton = screen.getByRole('button', {
      name: 'Verify Email',
    }) as HTMLButtonElement
    expect(verifyButton.disabled).toBe(false)

    await act(async () => {
      vi.advanceTimersByTime(5_000)
    })

    expect(screen.getByTestId('otp-expiry-timer').textContent).toContain('Code expired')
    expect(verifyButton.disabled).toBe(true)
  })

  it('locks verification input on locked backend response (5 failed attempts)', async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({
        error: 'Too many failed attempts (5/5). This code is now locked.',
        locked: true,
      }),
    } as Response)

    render(<OtpVerification email="student@gmail.com" />)
    const input = screen.getByLabelText('Verification Code') as HTMLInputElement
    fireEvent.change(input, { target: { value: '000000' } })

    await act(async () => {
      fireEvent.submit(input.closest('form')!)
    })

    expect(screen.getByRole('alert').textContent).toContain('locked')
    expect(input.disabled).toBe(true)
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('enforces 60s resend cooldown and calls /api/auth/otp/resend', async () => {
    vi.mocked(global.fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
          resendCooldownSeconds: 60,
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({
          error: 'Too many code requests for this email. Please try again in 15 minutes.',
        }),
      } as Response)

    render(<OtpVerification email="Student@Gmail.com" />)

    const resendBtn = screen.getByRole('button', { name: 'Resend code' })
    await act(async () => {
      fireEvent.click(resendBtn)
    })

    expect(global.fetch).toHaveBeenCalledWith(
      '/api/auth/otp/resend',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: 'student@gmail.com', purpose: 'signup' }),
      })
    )

    const cooldownBtn = screen.getByRole('button', {
      name: 'Resend in 60s',
    }) as HTMLButtonElement
    expect(cooldownBtn.disabled).toBe(true)

    await act(async () => {
      vi.advanceTimersByTime(60_000)
    })

    const activeResend = screen.getByRole('button', {
      name: 'Resend code',
    }) as HTMLButtonElement
    expect(activeResend.disabled).toBe(false)

    await act(async () => {
      fireEvent.click(activeResend)
    })
    expect(screen.getByRole('alert').textContent).toContain('Too many code requests')
  })
})
