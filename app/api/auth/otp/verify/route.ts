import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { verifyOtpSchema } from '@/lib/schemas/auth'
import {
  deletePendingSignup,
  findAuthUserByEmail,
  getPendingSignup,
  verifyOtpChallenge,
} from '@/lib/auth/otp'

export async function POST(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = verifyOtpSchema.safeParse(body)
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message
    return NextResponse.json(
      { error: firstError ?? 'Invalid verification request.' },
      { status: 400 }
    )
  }

  const { email, token, purpose } = parsed.data

  const result = await verifyOtpChallenge({
    email,
    otp: token,
    purpose,
  })

  if (!result.valid) {
    const status = result.locked ? 429 : 400
    return NextResponse.json(
      {
        error: result.error ?? 'Invalid or expired verification code.',
        locked: Boolean(result.locked),
        expired: Boolean(result.expired),
        attemptsRemaining: result.attemptsRemaining,
      },
      { status }
    )
  }

  if (purpose === 'password_reset') {
    return NextResponse.json({
      success: true,
      email: result.email,
      resetToken: result.resetToken,
      message: 'Verification code confirmed. You can now set a new password.',
    })
  }

  // Signup verification: now create the confirmed account in auth.users
  const pending = await getPendingSignup(result.email)
  if (!pending) {
    return NextResponse.json(
      {
        error:
          'Your signup session has expired. Please return to sign up and submit your details again.',
      },
      { status: 400 }
    )
  }

  const existingUser = await findAuthUserByEmail(pending.email)
  if (existingUser) {
    await deletePendingSignup(pending.email)
    return NextResponse.json(
      { error: 'This email is already registered. Please log in.' },
      { status: 409 }
    )
  }

  const admin = createAdminClient()
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: pending.email,
    password: pending.password,
    email_confirm: true,
    user_metadata: {
      display_name: pending.displayName,
    },
  })

  if (createError || !created?.user) {
    console.error('[AUTH_VERIFY_CREATE_USER_ERROR]', createError)
    const alreadyExists =
      createError?.message?.toLowerCase().includes('already') ||
      createError?.code === 'email_exists'
    if (alreadyExists) {
      await deletePendingSignup(pending.email)
      return NextResponse.json(
        { error: 'This email is already registered. Please log in.' },
        { status: 409 }
      )
    }
    return NextResponse.json(
      { error: 'Could not complete account creation. Please try again.' },
      { status: 500 }
    )
  }

  await deletePendingSignup(pending.email)

  // Sign the verified user in via SSR client so HTTP-only session cookies are set
  const supabase = await createClient()
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: pending.email,
    password: pending.password,
  })

  if (signInError) {
    console.error('[AUTH_VERIFY_SIGNIN_ERROR]', signInError)
    return NextResponse.json({
      success: true,
      redirectTo: '/login',
      message: 'Email verified! Please log in with your email and password.',
    })
  }

  return NextResponse.json({
    success: true,
    redirectTo: '/dashboard',
    message: 'Email verified successfully.',
  })
}
