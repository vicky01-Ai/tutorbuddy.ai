'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loginSchema, signupSchema, forgotPasswordSchema } from '@/lib/schemas/auth'

// Generic error message to prevent user enumeration
const AUTH_ERROR_MESSAGE = 'Invalid email or password. Please try again.'

export async function login(formData: FormData) {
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

export async function signup(formData: FormData) {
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
    return { error: 'Could not create account. Please try again.' }
  }

  if (data?.user && !data?.session) {
    console.log('[AUTH_SIGNUP_NOTICE] User created, awaiting email verification.')
    return {
      success: true,
      requiresEmailVerification: true,
      message: 'Account created! Please check your email inbox to confirm your account, then log in.',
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
