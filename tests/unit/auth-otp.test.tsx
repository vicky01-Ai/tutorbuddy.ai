import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { OtpVerification } from '@/components/auth/OtpVerification'

const mockServerAuth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  verifyOtp: vi.fn(),
  resend: vi.fn(),
}

const mockBrowserAuth = {
  verifyOtp: vi.fn(),
  resend: vi.fn(),
}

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

vi.mock('@/lib/supabase/client', () => ({
  createClient: vi.fn(() => ({
    auth: mockBrowserAuth,
  })),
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

describe('Auth Server Actions for OTP Signup/Login', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('signup omits emailRedirectTo, keeps display_name metadata, and returns verify step data', async () => {
    const { signup } = await import('@/app/actions/auth')
    mockServerAuth.signUp.mockResolvedValue({
      data: { user: { id: 'u1', identities: [{ id: 'i1' }] }, session: null },
      error: null,
    })

    const fd = new FormData()
    fd.set('displayName', 'Alice')
    fd.set('email', 'alice@example.com')
    fd.set('password', 'Password123')
    fd.set('confirmPassword', 'Password123')

    const result = await signup(fd)

    expect(mockServerAuth.signUp).toHaveBeenCalledWith({
      email: 'alice@example.com',
      password: 'Password123',
      options: {
        data: { display_name: 'Alice' },
      },
    })
    expect(result).toMatchObject({
      success: true,
      requiresEmailVerification: true,
      email: 'alice@example.com',
    })
    expect(mockRedirect).not.toHaveBeenCalled()
  })

  it('signup detects already-registered user when Supabase returns empty identities', async () => {
    const { signup } = await import('@/app/actions/auth')
    mockServerAuth.signUp.mockResolvedValue({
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
      error: 'This email is already registered. Please log in.',
    })
  })

  it('login handles email_not_confirmed by resending signup OTP and requesting verification', async () => {
    const { login } = await import('@/app/actions/auth')
    mockServerAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Email not confirmed', code: 'email_not_confirmed', status: 400 },
    })
    mockServerAuth.resend.mockResolvedValue({ data: {}, error: null })

    const fd = new FormData()
    fd.set('email', 'pending@example.com')
    fd.set('password', 'Password123')

    const result = await login(fd)

    expect(mockServerAuth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'pending@example.com',
    })
    expect(result).toMatchObject({
      requiresEmailVerification: true,
      email: 'pending@example.com',
    })
  })
})

describe('OtpVerification Component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('focuses input, enforces >=6 digits up to 10, calls verifyOtp type "email", and navigates via router.replace', async () => {
    mockBrowserAuth.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null })
    const onSuccess = vi.fn()

    render(<OtpVerification email="student@example.com" onSuccess={onSuccess} />)

    expect(screen.getByText('Verify your email')).toBeTruthy()
    expect(screen.getByText('student@example.com')).toBeTruthy()

    const input = screen.getByLabelText('Verification Code') as HTMLInputElement
    expect(document.activeElement).toBe(input)

    const verifyButton = screen.getByRole('button', {
      name: 'Verify Email',
    }) as HTMLButtonElement
    expect(verifyButton.disabled).toBe(true)

    fireEvent.change(input, { target: { value: '00123' } })
    expect(verifyButton.disabled).toBe(true)

    fireEvent.change(input, { target: { value: '00a73b918245' } })
    expect(input.value).toBe('0073918245')
    expect(verifyButton.disabled).toBe(false)

    await act(async () => {
      fireEvent.submit(input.closest('form')!)
    })

    expect(mockBrowserAuth.verifyOtp).toHaveBeenCalledWith({
      email: 'student@example.com',
      token: '0073918245',
      type: 'email',
    })
    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(mockReplace).toHaveBeenCalledWith('/dashboard')
    expect(mockRefresh).toHaveBeenCalledTimes(1)
  })

  it('auto-submits once when an 8-digit code is pasted', async () => {
    mockBrowserAuth.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null })

    render(<OtpVerification email="student@example.com" />)
    const input = screen.getByLabelText('Verification Code') as HTMLInputElement

    await act(async () => {
      fireEvent.paste(input, {
        clipboardData: {
          getData: () => '1234-5678',
        },
      })
    })

    expect(input.value).toBe('12345678')
    expect(mockBrowserAuth.verifyOtp).toHaveBeenCalledTimes(1)
    expect(mockBrowserAuth.verifyOtp).toHaveBeenCalledWith({
      email: 'student@example.com',
      token: '12345678',
      type: 'email',
    })
  })

  it('shows inline error on invalid/expired code without clearing email', async () => {
    mockBrowserAuth.verifyOtp.mockResolvedValue({
      data: { session: null },
      error: { message: 'Token has expired or is invalid', status: 403 },
    })

    render(<OtpVerification email="student@example.com" />)
    const input = screen.getByLabelText('Verification Code') as HTMLInputElement
    fireEvent.change(input, { target: { value: '654321' } })

    await act(async () => {
      fireEvent.submit(input.closest('form')!)
    })

    expect(screen.getByRole('alert').textContent).toContain(
      'Invalid or expired code. Please try again.'
    )
    expect(screen.getByText('student@example.com')).toBeTruthy()
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('starts a 60s resend cooldown and handles rate limit errors', async () => {
    mockBrowserAuth.resend
      .mockResolvedValueOnce({ data: {}, error: null })
      .mockResolvedValueOnce({
        data: {},
        error: { message: 'For security purposes, wait 60 seconds', status: 429 },
      })

    render(<OtpVerification email="student@example.com" />)

    const resendBtn = screen.getByRole('button', { name: 'Resend code' })
    await act(async () => {
      fireEvent.click(resendBtn)
    })

    expect(mockBrowserAuth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'student@example.com',
    })
    expect(screen.getByRole('status').textContent).toContain(
      'A new code has been sent'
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
    expect(screen.getByRole('alert').textContent).toContain(
      'Please wait a bit before requesting another verification code.'
    )
  })
})
