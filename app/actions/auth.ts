'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { verifyEmailDomain } from '@/lib/auth/email-server'
import {
  extractClientIp,
  findAuthUserByEmail,
  issueOtpChallenge,
  savePendingSignup,
} from '@/lib/auth/otp'
import {
  loginSchema,
  signupSchema,
  forgotPasswordSchema,
} from '@/lib/schemas/auth'

const AUTH_ERROR_MESSAGE = 'Invalid email or password. Please try again.'
const ALREADY_REGISTERED_MESSAGE =
  'This email is already registered. Please log in.'

export type LoginActionResult = {
  error?: string
  email?: string
  message?: string
}

export type SignupActionResult = {
  error?: string
  success?: boolean
  requiresEmailVerification?: boolean
  email?: string
  expiresAt?: string
  expiresInSeconds?: number
  resendCooldownSeconds?: number
  retryAfterSeconds?: number
  message?: string
}

export type ForgotPasswordActionResult = {
  error?: string
  success?: boolean
  email?: string
  expiresAt?: string
  expiresInSeconds?: number
  resendCooldownSeconds?: number
  retryAfterSeconds?: number
  message?: string
}

export async function login(formData: FormData): Promise<LoginActionResult> {
  const raw = {
    email: formData.get('email'),
    password: formData.get('password'),
    rememberMe: formData.get('rememberMe') === 'on',
  }

  const parsed = loginSchema.safeParse(raw)
  if (!parsed.success) {
    return { error: AUTH_ERROR_MESSAGE }
  }

  const normalizedEmail = parsed.data.email
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password: parsed.data.password,
  })

  if (error) {
    console.error('[AUTH_LOGIN_ERROR]', {
      message: error.message,
      status: error.status,
      code: error.code,
    })

    if (error.code === 'email_not_confirmed') {
      return {
        error:
          'Your email address is not verified yet. Please complete signup verification or sign in with Google.',
      }
    }

    return { error: AUTH_ERROR_MESSAGE }
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function signup(formData: FormData): Promise<SignupActionResult> {
  const raw = {
    displayName: formData.get('displayName'),
    email: formData.get('email'),
    password: formData.get('password'),
    confirmPassword: formData.get('confirmPassword'),
  }

  const parsed = signupSchema.safeParse(raw)
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message
    return { error: firstError ?? 'Please check your input and try again.' }
  }

  const normalizedEmail = parsed.data.email

  // 1. Verify email domain syntax, disposable blocklist, and DNS MX records
  const domainCheck = await verifyEmailDomain(normalizedEmail)
  if (!domainCheck.valid) {
    return {
      error: domainCheck.error ?? 'Please enter a valid email address.',
    }
  }

  // 2. Prevent duplicates case-insensitively before creating pending signup or sending OTP
  const existingUser = await findAuthUserByEmail(normalizedEmail)
  if (existingUser) {
    return { error: ALREADY_REGISTERED_MESSAGE }
  }

  // 3. Save pending signup (active user is NOT created in auth.users until OTP verification)
  const pendingResult = await savePendingSignup({
    email: normalizedEmail,
    displayName: parsed.data.displayName,
    password: parsed.data.password,
  })
  if (pendingResult.error) {
    return { error: pendingResult.error }
  }

  // 4. Generate, hash, store (5-min expiry), rate-limit, and email OTP
  const headerStore = await headers()
  const clientIp = extractClientIp(headerStore)
  const otpResult = await issueOtpChallenge({
    email: normalizedEmail,
    purpose: 'signup',
    clientIp,
  })

  if (!otpResult.success) {
    return {
      error: otpResult.error ?? 'Could not send verification code. Please try again.',
      retryAfterSeconds: otpResult.retryAfterSeconds,
    }
  }

  return {
    success: true,
    requiresEmailVerification: true,
    email: otpResult.email,
    expiresAt: otpResult.expiresAt,
    expiresInSeconds: otpResult.expiresInSeconds,
    resendCooldownSeconds: otpResult.resendCooldownSeconds,
    message: 'We sent a 6-digit verification code to your email.',
  }
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}

export async function forgotPassword(
  formData: FormData
): Promise<ForgotPasswordActionResult> {
  const raw = { email: formData.get('email') }
  const parsed = forgotPasswordSchema.safeParse(raw)

  if (!parsed.success) {
    return { error: 'Please enter a valid email address.' }
  }

  const normalizedEmail = parsed.data.email
  const domainCheck = await verifyEmailDomain(normalizedEmail)
  if (!domainCheck.valid) {
    return {
      error: domainCheck.error ?? 'Please enter a valid email address.',
    }
  }

  const existingUser = await findAuthUserByEmail(normalizedEmail)
  if (!existingUser) {
    return {
      error: 'No account found with this email address. Please check your email or sign up.',
    }
  }

  const headerStore = await headers()
  const clientIp = extractClientIp(headerStore)
  const otpResult = await issueOtpChallenge({
    email: normalizedEmail,
    purpose: 'password_reset',
    clientIp,
  })

  if (!otpResult.success) {
    return {
      error: otpResult.error ?? 'Could not send reset code. Please try again.',
      retryAfterSeconds: otpResult.retryAfterSeconds,
    }
  }

  return {
    success: true,
    email: otpResult.email,
    expiresAt: otpResult.expiresAt,
    expiresInSeconds: otpResult.expiresInSeconds,
    resendCooldownSeconds: otpResult.resendCooldownSeconds,
    message: 'We sent a 6-digit password reset code to your email.',
  }
}
