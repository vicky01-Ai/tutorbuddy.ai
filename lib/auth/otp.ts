import { createAdminClient } from '@/lib/supabase/admin'
import { normalizeEmail } from './email'
import {
  decryptTemporaryPassword,
  encryptTemporaryPassword,
  generateNumericOtp,
  generateResetToken,
  hashOtp,
  hashResetToken,
  verifyOtpHash,
  verifyResetTokenHash,
  type OtpPurpose,
} from './crypto'
import { sendOtpEmail } from './mailer'

export const OTP_EXPIRY_MINUTES = 5
export const OTP_EXPIRY_SECONDS = OTP_EXPIRY_MINUTES * 60
export const OTP_MAX_ATTEMPTS = 5
export const OTP_RESEND_COOLDOWN_SECONDS = 60
export const OTP_RATE_LIMIT_MAX_SENDS = 5
export const OTP_RATE_LIMIT_WINDOW_MINUTES = 15
export const PENDING_SIGNUP_TTL_MINUTES = 15
export const RESET_TOKEN_TTL_MINUTES = 10

export interface AuthUserRecord {
  id: string
  email: string
  email_confirmed_at: string | null
  raw_user_meta_data?: Record<string, unknown> | null
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false
  const msg = error.message ?? ''
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    error.code === 'PGRST202' ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  )
}

export function extractClientIp(headerGetter: { get(name: string): string | null }): string {
  const forwardedFor = headerGetter.get('x-forwarded-for')
  if (forwardedFor) {
    const first = forwardedFor.split(',')[0]?.trim()
    if (first) return first
  }
  const realIp = headerGetter.get('x-real-ip')?.trim()
  if (realIp) return realIp
  return 'unknown'
}

/**
 * Case-insensitively looks up an existing user in auth.users via service_role RPC.
 */
export async function findAuthUserByEmail(rawEmail: string): Promise<AuthUserRecord | null> {
  const email = normalizeEmail(rawEmail)
  if (!email) return null

  const admin = createAdminClient()
  const { data, error } = await admin.rpc('find_auth_user_by_email', {
    target_email: email,
  })

  if (!error && Array.isArray(data)) {
    const row = data[0] as AuthUserRecord | undefined
    return row ?? null
  }

  if (error && !isMissingTableError(error)) {
    console.error('[AUTH_FIND_USER_RPC_ERROR]', error)
  }

  // Fallback to paginated admin listUsers if RPC is not yet installed
  let page = 1
  const perPage = 200
  while (page <= 20) {
    const { data: listData, error: listErr } = await admin.auth.admin.listUsers({
      page,
      perPage,
    })
    if (listErr || !listData?.users?.length) break
    const matched = listData.users.find(
      (u) => normalizeEmail(u.email) === email
    )
    if (matched) {
      return {
        id: matched.id,
        email: normalizeEmail(matched.email),
        email_confirmed_at: matched.email_confirmed_at ?? null,
        raw_user_meta_data: matched.user_metadata ?? null,
      }
    }
    if (listData.users.length < perPage) break
    page += 1
  }

  return null
}

export async function savePendingSignup(params: {
  email: string
  displayName: string
  password: string
}): Promise<{ error?: string }> {
  const email = normalizeEmail(params.email)
  const admin = createAdminClient()
  const expiresAt = new Date(
    Date.now() + PENDING_SIGNUP_TTL_MINUTES * 60_000
  ).toISOString()

  const { error } = await admin.from('pending_signups').upsert(
    {
      email,
      display_name: params.displayName.trim(),
      password_ciphertext: encryptTemporaryPassword(params.password),
      expires_at: expiresAt,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'email' }
  )

  if (error) {
    console.error('[AUTH_PENDING_SIGNUP_SAVE_ERROR]', error)
    if (isMissingTableError(error)) {
      return {
        error:
          'Authentication tables are not initialized. Please run supabase/migrations/010_auth_otps_and_pending_signups.sql in Supabase SQL Editor.',
      }
    }
    return { error: 'Could not start registration. Please try again.' }
  }

  return {}
}

export async function getPendingSignup(rawEmail: string): Promise<{
  email: string
  displayName: string
  password: string
} | null> {
  const email = normalizeEmail(rawEmail)
  const admin = createAdminClient()

  const { data, error } = await admin
    .from('pending_signups')
    .select('email, display_name, password_ciphertext, expires_at')
    .eq('email', email)
    .maybeSingle()

  if (error || !data) return null

  if (new Date(data.expires_at).getTime() <= Date.now()) {
    await admin.from('pending_signups').delete().eq('email', email)
    return null
  }

  try {
    return {
      email: data.email,
      displayName: data.display_name,
      password: decryptTemporaryPassword(data.password_ciphertext),
    }
  } catch (err) {
    console.error('[AUTH_PENDING_SIGNUP_DECRYPT_ERROR]', err)
    return null
  }
}

export async function deletePendingSignup(rawEmail: string): Promise<void> {
  const email = normalizeEmail(rawEmail)
  if (!email) return
  const admin = createAdminClient()
  await admin.from('pending_signups').delete().eq('email', email)
}

export interface IssueOtpResult {
  success: boolean
  email: string
  expiresAt?: string
  expiresInSeconds?: number
  resendCooldownSeconds?: number
  retryAfterSeconds?: number
  error?: string
}

async function checkRateLimits(
  email: string,
  purpose: OtpPurpose,
  clientIp: string
): Promise<{ allowed: boolean; retryAfterSeconds?: number; error?: string }> {
  const admin = createAdminClient()

  // 1. Check 60s cooldown since last OTP send for this email + purpose
  const { data: latestOtp, error: latestError } = await admin
    .from('auth_otps')
    .select('last_sent_at')
    .eq('email', email)
    .eq('purpose', purpose)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (latestError) {
    if (isMissingTableError(latestError)) {
      return {
        allowed: false,
        error:
          'Authentication tables are not initialized. Please run supabase/migrations/010_auth_otps_and_pending_signups.sql in Supabase SQL Editor.',
      }
    }
    console.error('[AUTH_OTP_COOLDOWN_CHECK_ERROR]', latestError)
    return { allowed: false, error: 'Unable to process verification request right now.' }
  }

  if (latestOtp?.last_sent_at) {
    const elapsedMs = Date.now() - new Date(latestOtp.last_sent_at).getTime()
    const cooldownMs = OTP_RESEND_COOLDOWN_SECONDS * 1000
    if (elapsedMs < cooldownMs) {
      const remainingSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000))
      return {
        allowed: false,
        retryAfterSeconds: remainingSeconds,
        error: `Please wait ${remainingSeconds}s before requesting another verification code.`,
      }
    }
  }

  // 2. Check max sends in rolling 15-minute window per email and per IP
  const windowStart = new Date(
    Date.now() - OTP_RATE_LIMIT_WINDOW_MINUTES * 60_000
  ).toISOString()

  const { count: emailCount, error: emailRateError } = await admin
    .from('auth_rate_limit_events')
    .select('id', { count: 'exact', head: true })
    .eq('rate_key', `email:${email}`)
    .eq('purpose', purpose)
    .gte('created_at', windowStart)

  if (emailRateError) {
    console.error('[AUTH_RATE_LIMIT_EMAIL_ERROR]', emailRateError)
    return { allowed: false, error: 'Unable to process verification request right now.' }
  }

  if ((emailCount ?? 0) >= OTP_RATE_LIMIT_MAX_SENDS) {
    return {
      allowed: false,
      retryAfterSeconds: OTP_RATE_LIMIT_WINDOW_MINUTES * 60,
      error: `Too many code requests for this email. Please try again in ${OTP_RATE_LIMIT_WINDOW_MINUTES} minutes.`,
    }
  }

  if (clientIp && clientIp !== 'unknown') {
    const { count: ipCount, error: ipRateError } = await admin
      .from('auth_rate_limit_events')
      .select('id', { count: 'exact', head: true })
      .eq('rate_key', `ip:${clientIp}`)
      .eq('purpose', purpose)
      .gte('created_at', windowStart)

    if (ipRateError) {
      console.error('[AUTH_RATE_LIMIT_IP_ERROR]', ipRateError)
      return { allowed: false, error: 'Unable to process verification request right now.' }
    }

    if ((ipCount ?? 0) >= OTP_RATE_LIMIT_MAX_SENDS) {
      return {
        allowed: false,
        retryAfterSeconds: OTP_RATE_LIMIT_WINDOW_MINUTES * 60,
        error: `Too many code requests from this IP address. Please try again in ${OTP_RATE_LIMIT_WINDOW_MINUTES} minutes.`,
      }
    }
  }

  return { allowed: true }
}

/**
 * Generates a 6-digit OTP, invalidates any prior active OTPs for (email, purpose),
 * hashes and stores it with a 5-minute TTL, enforces cooldown/rate limits, and emails it.
 * Never returns the plaintext OTP.
 */
export async function issueOtpChallenge(params: {
  email: string
  purpose: OtpPurpose
  clientIp: string
}): Promise<IssueOtpResult> {
  const email = normalizeEmail(params.email)
  const admin = createAdminClient()

  const rateCheck = await checkRateLimits(email, params.purpose, params.clientIp)
  if (!rateCheck.allowed) {
    return {
      success: false,
      email,
      retryAfterSeconds: rateCheck.retryAfterSeconds,
      error: rateCheck.error,
    }
  }

  // Immediately invalidate any previous active OTPs for this (email, purpose)
  const { error: invalidateError } = await admin
    .from('auth_otps')
    .update({ is_used: true })
    .eq('email', email)
    .eq('purpose', params.purpose)
    .eq('is_used', false)

  if (invalidateError) {
    console.error('[AUTH_OTP_INVALIDATE_ERROR]', invalidateError)
    return {
      success: false,
      email,
      error: 'Could not generate verification code. Please try again.',
    }
  }

  const otp = generateNumericOtp(6)
  const otpHash = hashOtp(otp, email, params.purpose)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60_000).toISOString()

  const { data: insertedRow, error: insertError } = await admin
    .from('auth_otps')
    .insert({
      email,
      purpose: params.purpose,
      otp_hash: otpHash,
      attempts: 0,
      max_attempts: OTP_MAX_ATTEMPTS,
      is_locked: false,
      is_used: false,
      expires_at: expiresAt,
      last_sent_at: now.toISOString(),
      request_ip: params.clientIp,
    })
    .select('id')
    .single()

  if (insertError || !insertedRow) {
    console.error('[AUTH_OTP_INSERT_ERROR]', insertError)
    return {
      success: false,
      email,
      error: 'Could not generate verification code. Please try again.',
    }
  }

  try {
    await sendOtpEmail({
      to: email,
      otp,
      purpose: params.purpose,
      expiresMinutes: OTP_EXPIRY_MINUTES,
    })
  } catch (mailError) {
    // Roll back usability of the unsent OTP
    await admin.from('auth_otps').update({ is_used: true }).eq('id', insertedRow.id)
    console.error('[AUTH_OTP_EMAIL_SEND_ERROR]', {
      message: mailError instanceof Error ? mailError.message : 'Unknown email error',
    })
    return {
      success: false,
      email,
      error:
        'Could not deliver verification email. Please verify email server configuration and try again.',
    }
  }

  const rateEvents: Array<{ rate_key: string; purpose: OtpPurpose }> = [
    { rate_key: `email:${email}`, purpose: params.purpose },
  ]
  if (params.clientIp && params.clientIp !== 'unknown') {
    rateEvents.push({ rate_key: `ip:${params.clientIp}`, purpose: params.purpose })
  }
  await admin.from('auth_rate_limit_events').insert(rateEvents)

  return {
    success: true,
    email,
    expiresAt,
    expiresInSeconds: OTP_EXPIRY_SECONDS,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  }
}

export interface VerifyOtpResult {
  valid: boolean
  email: string
  locked?: boolean
  expired?: boolean
  attemptsRemaining?: number
  resetToken?: string
  error?: string
}

/**
 * Strictly verifies a submitted OTP on the backend against the exact normalized
 * email and purpose. Enforces expiration (5 min) and locks after 5 failed attempts.
 */
export async function verifyOtpChallenge(params: {
  email: string
  otp: string
  purpose: OtpPurpose
}): Promise<VerifyOtpResult> {
  const email = normalizeEmail(params.email)
  const token = params.otp.trim()
  const admin = createAdminClient()

  const { data: latestOtp, error: fetchError } = await admin
    .from('auth_otps')
    .select(
      'id, email, purpose, otp_hash, attempts, max_attempts, is_locked, is_used, expires_at'
    )
    .eq('email', email)
    .eq('purpose', params.purpose)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (fetchError) {
    console.error('[AUTH_OTP_VERIFY_FETCH_ERROR]', fetchError)
    if (isMissingTableError(fetchError)) {
      return {
        valid: false,
        email,
        error:
          'Authentication tables are not initialized. Please run supabase/migrations/010_auth_otps_and_pending_signups.sql in Supabase SQL Editor.',
      }
    }
    return {
      valid: false,
      email,
      error: 'Verification failed. Please try again.',
    }
  }

  if (!latestOtp) {
    return {
      valid: false,
      email,
      error: 'Invalid verification code or email address.',
    }
  }

  if (latestOtp.is_locked || latestOtp.attempts >= latestOtp.max_attempts) {
    return {
      valid: false,
      email,
      locked: true,
      attemptsRemaining: 0,
      error:
        'Too many failed attempts. This verification code is locked. Please request a new code.',
    }
  }

  if (latestOtp.is_used) {
    return {
      valid: false,
      email,
      error: 'This verification code has already been used or invalidated. Please request a new code.',
    }
  }

  if (new Date(latestOtp.expires_at).getTime() <= Date.now()) {
    await admin
      .from('auth_otps')
      .update({ is_used: true })
      .eq('id', latestOtp.id)

    return {
      valid: false,
      email,
      expired: true,
      error: 'Verification code has expired. Please request a new code.',
    }
  }

  const isMatch = verifyOtpHash(
    token,
    email,
    params.purpose,
    latestOtp.otp_hash
  )

  if (!isMatch) {
    const nextAttempts = (latestOtp.attempts ?? 0) + 1
    const maxAttempts = latestOtp.max_attempts ?? OTP_MAX_ATTEMPTS
    const shouldLock = nextAttempts >= maxAttempts

    await admin
      .from('auth_otps')
      .update({
        attempts: nextAttempts,
        is_locked: shouldLock,
        is_used: shouldLock,
      })
      .eq('id', latestOtp.id)
      .eq('is_used', false)

    if (shouldLock) {
      return {
        valid: false,
        email,
        locked: true,
        attemptsRemaining: 0,
        error: `Too many failed attempts (${maxAttempts}/${maxAttempts}). This code is now locked. Please request a new code.`,
      }
    }

    const remaining = maxAttempts - nextAttempts
    return {
      valid: false,
      email,
      attemptsRemaining: remaining,
      error: `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
    }
  }

  // Atomically consume the OTP so concurrent replay requests cannot succeed
  const updatePayload: Record<string, unknown> = { is_used: true }
  let resetToken: string | undefined

  if (params.purpose === 'password_reset') {
    resetToken = generateResetToken()
    updatePayload.reset_token_hash = hashResetToken(resetToken, email)
    updatePayload.reset_expires_at = new Date(
      Date.now() + RESET_TOKEN_TTL_MINUTES * 60_000
    ).toISOString()
    updatePayload.reset_used = false
  }

  const { data: consumedRow, error: consumeError } = await admin
    .from('auth_otps')
    .update(updatePayload)
    .eq('id', latestOtp.id)
    .eq('is_used', false)
    .eq('is_locked', false)
    .select('id')
    .maybeSingle()

  if (consumeError || !consumedRow) {
    return {
      valid: false,
      email,
      error: 'This verification code is no longer valid. Please request a new code.',
    }
  }

  return {
    valid: true,
    email,
    resetToken,
  }
}

/**
 * Verifies and atomically consumes a single-use password reset proof token
 * issued only after successful backend OTP verification.
 */
export async function verifyAndConsumeResetToken(params: {
  email: string
  resetToken: string
}): Promise<{ valid: boolean; email: string; error?: string }> {
  const email = normalizeEmail(params.email)
  const admin = createAdminClient()

  const { data: row, error } = await admin
    .from('auth_otps')
    .select('id, reset_token_hash, reset_expires_at, reset_used')
    .eq('email', email)
    .eq('purpose', 'password_reset')
    .eq('is_used', true)
    .eq('reset_used', false)
    .not('reset_token_hash', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error || !row || !row.reset_token_hash || !row.reset_expires_at) {
    return {
      valid: false,
      email,
      error: 'Invalid or expired password reset session. Please verify your OTP again.',
    }
  }

  if (new Date(row.reset_expires_at).getTime() <= Date.now()) {
    await admin.from('auth_otps').update({ reset_used: true }).eq('id', row.id)
    return {
      valid: false,
      email,
      error: 'Password reset session has expired. Please request a new verification code.',
    }
  }

  if (!verifyResetTokenHash(params.resetToken, email, row.reset_token_hash)) {
    return {
      valid: false,
      email,
      error: 'Invalid password reset verification token.',
    }
  }

  const { data: consumed, error: consumeError } = await admin
    .from('auth_otps')
    .update({ reset_used: true })
    .eq('id', row.id)
    .eq('reset_used', false)
    .select('id')
    .maybeSingle()

  if (consumeError || !consumed) {
    return {
      valid: false,
      email,
      error: 'This password reset token has already been used.',
    }
  }

  return { valid: true, email }
}
