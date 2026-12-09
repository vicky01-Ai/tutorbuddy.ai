'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, EnvelopeSimple, SpinnerGap } from '@phosphor-icons/react'
import { createClient } from '@/lib/supabase/client'

const RESEND_COOLDOWN_SECONDS = 60
const MIN_OTP_LENGTH = 6
const MAX_OTP_LENGTH = 10
const AUTO_SUBMIT_PASTE_LENGTH = 8
const POST_VERIFICATION_ROUTE = '/dashboard'

export interface OtpVerificationProps {
  email: string
  initialMessage?: string | null
  initialError?: string | null
  onSuccess?: () => void
  onBack?: () => void
  backLabel?: string
}

function isRateLimitError(err: { status?: number; message?: string; code?: string }): boolean {
  return (
    err.status === 429 ||
    err.code === 'over_email_send_rate_limit' ||
    err.code === 'over_request_rate_limit' ||
    /rate|limit|too many|once every|seconds/i.test(err.message ?? '')
  )
}

export function OtpVerification({
  email,
  initialMessage = null,
  initialError = null,
  onSuccess,
  onBack,
  backLabel = 'Change email',
}: OtpVerificationProps) {
  const router = useRouter()
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const isSubmittingRef = useRef(false)

  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(initialError)
  const [notice, setNotice] = useState<string | null>(initialMessage)
  const [cooldown, setCooldown] = useState(0)
  const [isVerifying, setIsVerifying] = useState(false)
  const [isResending, setIsResending] = useState(false)

  const getSupabase = useCallback(() => {
    if (!supabaseRef.current) {
      supabaseRef.current = createClient()
    }
    return supabaseRef.current
  }, [])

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

  const trimmedCode = code.trim()
  const isBusy = isVerifying || isResending
  const canVerify = trimmedCode.length >= MIN_OTP_LENGTH && !isBusy

  const submitOtp = useCallback(
    async (rawToken: string) => {
      const normalizedToken = rawToken.trim()
      if (normalizedToken.length < MIN_OTP_LENGTH || isSubmittingRef.current) {
        return
      }

      isSubmittingRef.current = true
      setError(null)
      setNotice(null)
      setIsVerifying(true)

      try {
        const supabase = getSupabase()
        const { error: verifyError } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: normalizedToken,
          type: 'email',
        })

        if (verifyError) {
          setError(
            isRateLimitError(verifyError)
              ? 'Too many verification attempts. Please wait a minute and try again.'
              : 'Invalid or expired code. Please try again.'
          )
          return
        }

        onSuccess?.()
        router.replace(POST_VERIFICATION_ROUTE)
        router.refresh()
      } catch {
        setError('Invalid or expired code. Please try again.')
      } finally {
        isSubmittingRef.current = false
        setIsVerifying(false)
      }
    },
    [email, getSupabase, onSuccess, router]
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

    if (pastedDigits.length === AUTO_SUBMIT_PASTE_LENGTH && !isBusy) {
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
      const supabase = getSupabase()
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
      })

      if (resendError) {
        setError(
          isRateLimitError(resendError)
            ? 'Please wait a bit before requesting another verification code.'
            : 'Could not resend verification code. Please try again.'
        )
        return
      }

      setNotice('A new code has been sent')
      setCooldown(RESEND_COOLDOWN_SECONDS)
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
          Verify your email
        </h2>
        <p className="text-sm mt-1.5" style={{ color: '#515A6B' }}>
          We sent a verification code to{' '}
          <span className="font-semibold break-all" style={{ color: '#08101B' }}>
            {email}
          </span>
        </p>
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
            placeholder="Enter code from email"
            aria-label="Verification Code"
            disabled={isBusy}
            className="w-full px-4 py-3 rounded-xl text-base font-semibold tracking-[0.25em] text-center outline-none transition-all"
            style={{
              border: '1px solid #DEE1E8',
              backgroundColor: '#fff',
              color: '#08101B',
            }}
            onFocus={(e) => (e.target.style.borderColor = '#2366F2')}
            onBlur={(e) => (e.target.style.borderColor = '#DEE1E8')}
          />
          <p className="text-xs mt-1.5 text-center" style={{ color: '#515A6B' }}>
            Enter the 6–10 digit code from your inbox or spam folder.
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
