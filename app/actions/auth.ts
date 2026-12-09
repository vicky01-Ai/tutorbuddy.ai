'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  loginSchema,
  signupSchema,
  forgotPasswordSchema,
} from '@/lib/schemas/auth'

// Generic error message to prevent user enumeration
const AUTH_ERROR_MESSAGE = 'Invalid email or password. Please try again.'
const ALREADY_REGISTERED_MESSAGE =
  'This email is already registered. Please log in.'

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

      const isRateLimited =
        resendError?.status === 429 ||
        /rate|limit|too many|seconds|after \d+/i.test(resendError?.message ?? '')

      return {
        requiresEmailVerification: true,
        email: parsed.data.email,
        error: resendError
          ? isRateLimited
            ? 'Your email is not confirmed yet. Too many code requests — please wait a minute before requesting a new code.'
            : 'Your email is not confirmed yet. Could not resend code automatically — click Resend code below.'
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
