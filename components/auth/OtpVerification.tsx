'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Clock, EnvelopeSimple, SpinnerGap } from '@phosphor-icons/react'
import { normalizeEmail } from '@/lib/auth/email'

const DEFAULT_EXPIRY_SECONDS = 5 * 60
const RESEND_COOLDOWN_SECONDS = 60
const MIN_OTP_LENGTH = 6
const MAX_OTP_LENGTH = 10
const AUTO_SUBMIT_PASTE_LENGTH = 6
const POST_VERIFICATION_ROUTE = '/dashboard'

export interface OtpVerificationProps {
  email: string
  purpose?: 'signup' | 'password_reset'
  initialMessage?: string | null
  initialError?: string | null
  initialExpiresAt?: string | null
  initialCooldownSeconds?: number
  onSuccess?: () => void
  onVerified?: (payload: { email: string; resetToken?: string }) => void
  onBack?: () => void
  backLabel?: string
}

function computeRemainingSeconds(expiresAt?: string | null): number {
  if (!expiresAt) return DEFAULT_EXPIRY_SECONDS
  const diff = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000)
  return Number.isFinite(diff) ? Math.max(0, diff) : DEFAULT_EXPIRY_SECONDS
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds)
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function OtpVerification({
  email,
  purpose = 'signup',
  initialMessage = null,
  initialError = null,
  initialExpiresAt = null,
  initialCooldownSeconds = 0,
  onSuccess,
  onVerified,
  onBack,
  backLabel = 'Change email',
}: OtpVerificationProps) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const isSubmittingRef = useRef(false)
  const normalizedEmail = normalizeEmail(email)

  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(initialError)
  const [notice, setNotice] = useState<string | null>(initialMessage)
  const [cooldown, setCooldown] = useState(Math.max(0, initialCooldownSeconds))
  const [expiryRemaining, setExpiryRemaining] = useState(() =>
    computeRemainingSeconds(initialExpiresAt)
  )
  const [isLocked, setIsLocked] = useState(false)
  const [isVerifying, setIsVerifying] = useState(false)
  const [isResending, setIsResending] = useState(false)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  useEffect(() => {
    if (expiryRemaining <= 0) return
    const timer = window.setInterval(() => {
      setExpiryRemaining((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [expiryRemaining])

  const trimmedCode = code.trim()
  const isExpired = expiryRemaining <= 0
  const isBusy = isVerifying || isResending
  const canVerify =
    trimmedCode.length >= MIN_OTP_LENGTH && !isBusy && !isExpired && !isLocked

  const submitOtp = useCallback(
    async (rawToken: string) => {
      const normalizedToken = rawToken.trim()
      if (
        normalizedToken.length < MIN_OTP_LENGTH ||
        isSubmittingRef.current ||
        isExpired ||
        isLocked
      ) {
        return
      }

      isSubmittingRef.current = true
      setError(null)
      setNotice(null)
      setIsVerifying(true)

      try {
        const response = await fetch('/api/auth/otp/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: normalizedEmail,
            token: normalizedToken,
            purpose,
          }),
        })

        const data = (await response.json().catch(() => ({}))) as {
          success?: boolean
          error?: string
          locked?: boolean
          expired?: boolean
          resetToken?: string
          redirectTo?: string
          email?: string
        }

        if (!response.ok || !data.success) {
          if (data.locked) setIsLocked(true)
          if (data.expired) setExpiryRemaining(0)
          setError(data.error ?? 'Invalid or expired verification code. Please try again.')
          return
        }

        if (purpose === 'password_reset') {
          onVerified?.({
            email: data.email ?? normalizedEmail,
            resetToken: data.resetToken,
          })
          return
        }

        onSuccess?.()
        router.replace(data.redirectTo || POST_VERIFICATION_ROUTE)
        router.refresh()
      } catch {
        setError('Could not verify code. Please check your connection and try again.')
      } finally {
        isSubmittingRef.current = false
        setIsVerifying(false)
      }
    },
    [isExpired, isLocked, normalizedEmail, onSuccess, onVerified, purpose, router]
  )

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, MAX_OTP_LENGTH)
    setCode(digitsOnly)
    if (error) setError(null)
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pastedDigits = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, MAX_OTP_LENGTH)

    if (!pastedDigits) return

    e.preventDefault()
    setCode(pastedDigits)
    if (error) setError(null)

    if (
      pastedDigits.length >= AUTO_SUBMIT_PASTE_LENGTH &&
      !isBusy &&
      !isExpired &&
      !isLocked
    ) {
      void submitOtp(pastedDigits)
    }
  }

  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    await submitOtp(code)
  }

  const handleResend = async () => {
    if (cooldown > 0 || isBusy) return

    setError(null)
    setNotice(null)
    setIsResending(true)

    try {
      const response = await fetch('/api/auth/otp/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          purpose,
        }),
      })

      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean
        error?: string
        expiresAt?: string
        resendCooldownSeconds?: number
        retryAfterSeconds?: number
      }

      if (!response.ok || !data.success) {
        if (typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0) {
          setCooldown(Math.min(RESEND_COOLDOWN_SECONDS, data.retryAfterSeconds))
        }
        setError(data.error ?? 'Could not resend verification code. Please try again.')
        return
      }

      setCode('')
      setIsLocked(false)
      setExpiryRemaining(computeRemainingSeconds(data.expiresAt))
      setCooldown(data.resendCooldownSeconds ?? RESEND_COOLDOWN_SECONDS)
      setNotice('A new verification code has been sent')
      inputRef.current?.focus()
    } catch {
      setError('Could not resend verification code. Please try again.')
    } finally {
      setIsResending(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center text-center">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3"
          style={{ background: '#E7F1FD', color: '#2366F2' }}
        >
          <EnvelopeSimple size={24} weight="duotone" />
        </div>
        <h2 className="text-2xl font-bold" style={{ color: '#08101B' }}>
          {purpose === 'password_reset' ? 'Enter reset code' : 'Verify your email'}
        </h2>
        <p className="text-sm mt-1.5" style={{ color: '#515A6B' }}>
          We sent a 6-digit verification code to{' '}
          <span className="font-semibold break-all" style={{ color: '#08101B' }}>
            {normalizedEmail}
          </span>
        </p>

        {/* Live OTP Expiration Timer */}
        <div
          data-testid="otp-expiry-timer"
          className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
          style={{
            backgroundColor: isExpired ? '#FDE8E5' : '#EEF4FF',
            color: isExpired ? '#D64545' : '#2366F2',
          }}
        >
          <Clock size={14} />
          {isExpired ? (
            <span>Code expired — request a new code</span>
          ) : (
            <span>Code expires in {formatCountdown(expiryRemaining)}</span>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="px-4 py-3 rounded-lg text-sm font-medium"
          style={{
            backgroundColor: '#FDE8E5',
            color: '#D64545',
            border: '1px solid #FAD2CC',
          }}
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="px-4 py-3 rounded-lg text-sm font-medium"
          style={{
            backgroundColor: '#E7F5E8',
            color: '#2E9E57',
            border: '1px solid #C8E6C9',
          }}
        >
          {notice}
        </div>
      )}

      <form onSubmit={handleFormSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="otp-code"
            className="block text-sm font-medium mb-1.5"
            style={{ color: '#08101B' }}
          >
            Verification Code
          </label>
          <input
            ref={inputRef}
            id="otp-code"
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={MAX_OTP_LENGTH}
            value={code}
            onChange={handleCodeChange}
            onPaste={handlePaste}
            placeholder="Enter 6-digit code"
            aria-label="Verification Code"
            disabled={isBusy || isLocked}
            className="w-full px-4 py-3 rounded-xl text-base font-semibold tracking-[0.25em] text-center outline-none transition-all disabled:opacity-60"
            style={{
              border: '1px solid #DEE1E8',
              backgroundColor: '#fff',
              color: '#08101B',
            }}
            onFocus={(e) => (e.target.style.borderColor = '#2366F2')}
            onBlur={(e) => (e.target.style.borderColor = '#DEE1E8')}
          />
          <p className="text-xs mt-1.5 text-center" style={{ color: '#515A6B' }}>
            Enter the 6-digit code from your inbox or spam folder.
          </p>
        </div>

        <button
          type="submit"
          disabled={!canVerify}
          className="w-full py-3 rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all hover:opacity-95 disabled:opacity-60"
          style={{
            backgroundColor: canVerify ? '#2366F2' : '#6B9BFF',
            cursor: canVerify ? 'pointer' : 'not-allowed',
          }}
        >
          {isVerifying ? (
            <>
              <SpinnerGap size={18} className="animate-spin" />
              Verifying...
            </>
          ) : purpose === 'password_reset' ? (
            'Verify Code'
          ) : (
            'Verify Email'
          )}
        </button>
      </form>

      <div className="flex flex-col items-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0 || isBusy}
          className="text-sm font-semibold transition-opacity disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed flex items-center gap-1.5"
          style={{ color: '#2366F2' }}
        >
          {isResending ? (
            <>
              <SpinnerGap size={14} className="animate-spin" />
              Sending new code...
            </>
          ) : cooldown > 0 ? (
            `Resend in ${cooldown}s`
          ) : (
            'Resend code'
          )}
        </button>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            disabled={isBusy}
            className="inline-flex items-center gap-1 text-sm font-medium hover:underline disabled:opacity-50 cursor-pointer"
            style={{ color: '#515A6B' }}
          >
            <ArrowLeft size={14} />
            {backLabel}
          </button>
        )}
      </div>
    </div>
  )
}
