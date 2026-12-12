import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { resetPasswordSchema } from '@/lib/schemas/auth'
import { findAuthUserByEmail, verifyAndConsumeResetToken } from '@/lib/auth/otp'

export async function POST(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = resetPasswordSchema.safeParse(body)
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message
    return NextResponse.json(
      { error: firstError ?? 'Please check your password requirements and try again.' },
      { status: 400 }
    )
  }

  const { email, resetToken, password } = parsed.data

  // Strictly enforce backend-verified OTP proof token bound to the exact normalized email
  const proof = await verifyAndConsumeResetToken({ email, resetToken })
  if (!proof.valid) {
    return NextResponse.json(
      { error: proof.error ?? 'Invalid or expired reset verification.' },
      { status: 403 }
    )
  }

  const user = await findAuthUserByEmail(proof.email)
  if (!user) {
    return NextResponse.json(
      { error: 'No account found with this email address.' },
      { status: 404 }
    )
  }

  const admin = createAdminClient()
  const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
    password,
    email_confirm: true,
  })

  if (updateError) {
    console.error('[AUTH_RESET_PASSWORD_UPDATE_ERROR]', updateError)
    return NextResponse.json(
      { error: 'Could not update your password. Please try again.' },
      { status: 500 }
    )
  }

  // Invalidate any lingering password reset OTP records for this email
  await admin
    .from('auth_otps')
    .update({ is_used: true, reset_used: true })
    .eq('email', proof.email)
    .eq('purpose', 'password_reset')

  return NextResponse.json({
    success: true,
    message: 'Your password has been reset successfully. You can now log in.',
  })
}
