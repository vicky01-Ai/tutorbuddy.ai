'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  loginSchema,
  signupSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
} from '@/lib/schemas/auth'

// Generic error message to prevent user enumeration
const AUTH_ERROR_MESSAGE = 'Invalid email or password. Please try again.'
const ALREADY_REGISTERED_MESSAGE =
  'This email may already be registered. Try logging in.'

export type LoginActionResult = {
  error?: string
  requiresEmailVerification?: boolean
  email?: string
  message?: string
}

export type SignupActionResult = {
  error?: string
  success?: boolean
  requiresEmailVerification?: boolean
  email?: string
  message?: string
}

export type OtpActionResult = {
  error?: string
  success?: boolean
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

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  })

  if (error) {
    if (error.code === 'email_not_confirmed') {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: parsed.data.email,
      })

      if (resendError) {
        console.error('[AUTH_LOGIN_RESEND_OTP_ERROR]', {
          message: resendError.message,
          status: resendError.status,
          code: resendError.code,
        })
      }

      return {
        requiresEmailVerification: true,
        email: parsed.data.email,
        error: resendError
          ? 'Your email is not confirmed yet. Could not resend code automatically — click Resend code below.'
          : undefined,
        message: resendError
          ? undefined
          : 'Your email is not confirmed yet. We sent a new verification code to your email.',
      }
    }

    console.error('[AUTH_LOGIN_ERROR]', {
      message: error.message,
      status: error.status,
      code: error.code,
    })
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

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
    },
  })

  if (error) {
    console.error('[AUTH_SIGNUP_ERROR]', {
      message: error.message,
      status: error.status,
      code: error.code,
    })

    if (
      error.code === 'user_already_exists' ||
      error.message.toLowerCase().includes('already registered')
    ) {
      return { error: ALREADY_REGISTERED_MESSAGE }
    }

    return { error: 'Could not create account. Please try again.' }
  }

  // Supabase returns a user with empty identities (and no error) if already registered when email confirmation is enabled
  if (
    data?.user &&
    Array.isArray(data.user.identities) &&
    data.user.identities.length === 0
  ) {
    return { error: ALREADY_REGISTERED_MESSAGE }
  }

  if (data?.user && !data?.session) {
    console.log('[AUTH_SIGNUP_NOTICE] User created, awaiting email OTP verification.')
    return {
      success: true,
      requiresEmailVerification: true,
      email: parsed.data.email,
      message: 'We sent a verification code to your email.',
    }
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function verifyEmailOtp(input: {
  email: string
  token: string
}): Promise<OtpActionResult> {
  const parsed = verifyOtpSchema.safeParse({
    email: input.email.trim(),
    token: input.token.trim(),
  })

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        'Please enter the numeric verification code from your email.',
    }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.token,
    type: 'email',
  })

  if (error) {
    console.error('[AUTH_VERIFY_OTP_ERROR]', {
      message: error.message,
      status: error.status,
      code: error.code,
    })
    return {
      error: 'Invalid or expired code. Please check the code and try again.',
    }
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function resendSignupOtp(email: string): Promise<OtpActionResult> {
  const parsed = forgotPasswordSchema.safeParse({ email: email.trim() })
  if (!parsed.success) {
    return { error: 'Please provide a valid email address.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: parsed.data.email,
  })

  if (error) {
    console.error('[AUTH_RESEND_OTP_ERROR]', {
      message: error.message,
      status: error.status,
      code: error.code,
    })
    return {
      error: 'Could not resend verification code. Please try again in a moment.',
    }
  }

  return {
    success: true,
    message: 'A new verification code has been sent to your email.',
  }
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}

export async function forgotPassword(formData: FormData) {
  const raw = { email: formData.get('email') }
  const parsed = forgotPasswordSchema.safeParse(raw)

  if (!parsed.success) {
    return { error: 'Please enter a valid email address.' }
  }

  const supabase = await createClient()
  // Always return success to prevent email enumeration
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'}/auth/reset-password`,
  })

  return { success: 'If an account exists, you will receive a reset email.' }
}
