import { NextRequest, NextResponse } from 'next/server'
import { resendOtpSchema } from '@/lib/schemas/auth'
import { verifyEmailDomain } from '@/lib/auth/email-server'
import {
  extractClientIp,
  findAuthUserByEmail,
  getPendingSignup,
  issueOtpChallenge,
} from '@/lib/auth/otp'

export async function POST(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = resendOtpSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please enter a valid email address.' },
      { status: 400 }
    )
  }

  const { email, purpose } = parsed.data

  const domainCheck = await verifyEmailDomain(email)
  if (!domainCheck.valid) {
    return NextResponse.json(
      { error: domainCheck.error ?? 'Please enter a valid email address.' },
      { status: 400 }
    )
  }

  if (purpose === 'signup') {
    const existingUser = await findAuthUserByEmail(email)
    if (existingUser) {
      return NextResponse.json(
        { error: 'This email is already registered. Please log in.' },
        { status: 409 }
      )
    }
    const pending = await getPendingSignup(email)
    if (!pending) {
      return NextResponse.json(
        {
          error:
            'No pending signup found for this email, or your session expired. Please sign up again.',
        },
        { status: 400 }
      )
    }
  } else {
    const existingUser = await findAuthUserByEmail(email)
    if (!existingUser) {
      return NextResponse.json(
        { error: 'No account found with this email address.' },
        { status: 404 }
      )
    }
  }

  const clientIp = extractClientIp(request.headers)
  const otpResult = await issueOtpChallenge({
    email,
    purpose,
    clientIp,
  })

  if (!otpResult.success) {
    return NextResponse.json(
      {
        error: otpResult.error ?? 'Could not resend verification code.',
        retryAfterSeconds: otpResult.retryAfterSeconds,
      },
      { status: otpResult.retryAfterSeconds ? 429 : 400 }
    )
  }

  return NextResponse.json({
    success: true,
    email: otpResult.email,
    expiresAt: otpResult.expiresAt,
    expiresInSeconds: otpResult.expiresInSeconds,
    resendCooldownSeconds: otpResult.resendCooldownSeconds,
    message: 'A new verification code has been sent to your email.',
  })
}
