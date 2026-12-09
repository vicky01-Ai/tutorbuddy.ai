import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { OtpVerifyStep } from '@/components/auth/OtpVerifyStep'

const mockAuth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  verifyOtp: vi.fn(),
  resend: vi.fn(),
}

const mockRedirect = vi.fn((url: string) => {
  const err = new Error(`NEXT_REDIRECT:${url}`) as Error & { digest?: string }
  err.digest = `NEXT_REDIRECT;replace;${url};307;`
  throw err
})

const mockRevalidatePath = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: mockAuth,
  })),
}))

vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
}))

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}))

describe('Auth OTP Server Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('signup omits emailRedirectTo and returns verify step data when session is absent', async () => {
    const { signup } = await import('@/app/actions/auth')
    mockAuth.signUp.mockResolvedValue({
      data: { user: { id: 'u1', identities: [{ id: 'i1' }] }, session: null },
      error: null,
    })

    const fd = new FormData()
    fd.set('displayName', 'Alice')
    fd.set('email', 'alice@example.com')
    fd.set('password', 'Password123')
    fd.set('confirmPassword', 'Password123')

    const result = await signup(fd)

    expect(mockAuth.signUp).toHaveBeenCalledTimes(1)
    const signUpArg = mockAuth.signUp.mock.calls[0][0]
    expect(signUpArg.email).toBe('alice@example.com')
    expect(signUpArg.options).not.toHaveProperty('emailRedirectTo')
    expect(result).toMatchObject({
      success: true,
      requiresEmailVerification: true,
      email: 'alice@example.com',
    })
    expect(mockRedirect).not.toHaveBeenCalled()
  })

  it('signup detects already-registered user when Supabase returns empty identities', async () => {
    const { signup } = await import('@/app/actions/auth')
    mockAuth.signUp.mockResolvedValue({
      data: { user: { id: 'u1', identities: [] }, session: null },
      error: null,
    })

    const fd = new FormData()
    fd.set('displayName', 'Alice')
    fd.set('email', 'alice@example.com')
    fd.set('password', 'Password123')
    fd.set('confirmPassword', 'Password123')

    const result = await signup(fd)
    expect(result).toEqual({
      error: 'This email may already be registered. Try logging in.',
    })
  })

  it('login handles email_not_confirmed by resending signup OTP and requesting verification', async () => {
    const { login } = await import('@/app/actions/auth')
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Email not confirmed', code: 'email_not_confirmed', status: 400 },
    })
    mockAuth.resend.mockResolvedValue({ data: {}, error: null })

    const fd = new FormData()
    fd.set('email', 'pending@example.com')
    fd.set('password', 'Password123')

    const result = await login(fd)

    expect(mockAuth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'pending@example.com',
    })
    expect(result).toMatchObject({
      requiresEmailVerification: true,
      email: 'pending@example.com',
    })
  })

  it('verifyEmailOtp calls verifyOtp with type "email", string token, and redirects to /dashboard', async () => {
    const { verifyEmailOtp } = await import('@/app/actions/auth')
    mockAuth.verifyOtp.mockResolvedValue({
      data: { session: { access_token: 'tok' } },
      error: null,
    })

    await expect(
      verifyEmailOtp({ email: 'alice@example.com', token: '00481923' })
    ).rejects.toThrow('NEXT_REDIRECT:/dashboard')

    expect(mockAuth.verifyOtp).toHaveBeenCalledWith({
      email: 'alice@example.com',
      token: '00481923',
      type: 'email',
    })
    expect(mockRevalidatePath).toHaveBeenCalledWith('/', 'layout')
    expect(mockRedirect).toHaveBeenCalledWith('/dashboard')
  })

  it('verifyEmailOtp returns clear error message on invalid/expired OTP', async () => {
    const { verifyEmailOtp } = await import('@/app/actions/auth')
    mockAuth.verifyOtp.mockResolvedValue({
      data: { session: null },
      error: { message: 'Token has expired or is invalid', code: 'otp_expired', status: 403 },
    })

    const result = await verifyEmailOtp({
      email: 'alice@example.com',
      token: '123456',
    })

    expect(result.error).toMatch(/Invalid or expired code/i)
  })

  it('resendSignupOtp calls supabase.auth.resend with type "signup"', async () => {
    const { resendSignupOtp } = await import('@/app/actions/auth')
    mockAuth.resend.mockResolvedValue({ data: {}, error: null })

    const result = await resendSignupOtp('alice@example.com')
    expect(mockAuth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'alice@example.com',
    })
    expect(result.success).toBe(true)
  })
})

describe('OtpVerifyStep Component', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('preserves leading-zero string OTP up to 10 digits and enables Verify when non-empty', async () => {
    const verifySpy = vi.fn().mockResolvedValue({})
    render(
      <OtpVerifyStep
        email="student@example.com"
        verifyAction={verifySpy}
        resendAction={vi.fn()}
      />
    )

    expect(screen.getByText('student@example.com')).toBeTruthy()

    const input = screen.getByLabelText('Verification Code') as HTMLInputElement
    const verifyButton = screen.getByRole('button', {
      name: 'Verify Email',
    }) as HTMLButtonElement
    expect(verifyButton.disabled).toBe(true)

    fireEvent.change(input, { target: { value: '00a73b918245' } })
    expect(input.value).toBe('0073918245')
    expect(verifyButton.disabled).toBe(false)

    await act(async () => {
      fireEvent.submit(input.closest('form')!)
    })

    expect(verifySpy).toHaveBeenCalledWith({
      email: 'student@example.com',
      token: '0073918245',
    })
  })

  it('starts a 60s resend cooldown and displays countdown', async () => {
    const resendSpy = vi.fn().mockResolvedValue({
      success: true,
      message: 'A new verification code has been sent to your email.',
    })

    render(
      <OtpVerifyStep
        email="student@example.com"
        verifyAction={vi.fn()}
        resendAction={resendSpy}
      />
    )

    const resendBtn = screen.getByRole('button', { name: 'Resend code' })
    await act(async () => {
      fireEvent.click(resendBtn)
    })

    expect(resendSpy).toHaveBeenCalledWith('student@example.com')
    expect(screen.getByRole('status').textContent).toContain(
      'A new verification code has been sent to your email.'
    )

    const cooldownBtn = screen.getByRole('button', {
      name: 'Resend code in 60s',
    }) as HTMLButtonElement
    expect(cooldownBtn.disabled).toBe(true)

    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(
      (
        screen.getByRole('button', {
          name: 'Resend code in 59s',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true)

    await act(async () => {
      vi.advanceTimersByTime(59_000)
    })
    expect(
      (
        screen.getByRole('button', {
          name: 'Resend code',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false)
  })
})
