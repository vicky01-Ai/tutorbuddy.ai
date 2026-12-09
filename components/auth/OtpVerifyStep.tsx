'use client'

import { useEffect, useState } from 'react'
import { ArrowLeft, EnvelopeSimple, SpinnerGap } from '@phosphor-icons/react'
import {
  resendSignupOtp,
  verifyEmailOtp,
  type OtpActionResult,
} from '@/app/actions/auth'

const RESEND_COOLDOWN_SECONDS = 60
const MAX_OTP_LENGTH = 10

export interface OtpVerifyStepProps {
  email: string
  initialMessage?: string | null
  initialError?: string | null
  onBack?: () => void
  backLabel?: string
  verifyAction?: (input: { email: string; token: string }) => Promise<OtpActionResult>
  resendAction?: (email: string) => Promise<OtpActionResult>
}

function isNextRedirectError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'digest' in err &&
    typeof (err as { digest?: unknown }).digest === 'string' &&
    (err as { digest: string }).digest.startsWith('NEXT_REDIRECT')
  )
}

export function OtpVerifyStep({
  email,
  initialMessage = null,
  initialError = null,
  onBack,
  backLabel = 'Use a different email',
  verifyAction = verifyEmailOtp,
  resendAction = resendSignupOtp,
}: OtpVerifyStepProps) {
  const [otp, setOtp] = useState('')
  const [error, setError] = useState<string | null>(initialError)
  const [notice, setNotice] = useState<string | null>(initialMessage)
  const [cooldown, setCooldown] = useState(0)
  const [isVerifying, setIsVerifying] = useState(false)
  const [isResending, setIsResending] = useState(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const trimmedOtp = otp.trim()
  const isBusy = isVerifying || isResending

  const handleOtpChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, MAX_OTP_LENGTH)
    setOtp(digitsOnly)
    if (error) setError(null)
  }

  const handleVerifySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!trimmedOtp || isBusy) return

    setError(null)
    setNotice(null)
    setIsVerifying(true)

    try {
      const result = await verifyAction({
        email: email.trim(),
        token: trimmedOtp,
      })

      if (result?.error) {
        setError(result.error)
      }
    } catch (err) {
      if (isNextRedirectError(err)) {
        throw err
      }
      setError('Invalid or expired code. Please try again.')
    } finally {
      setIsVerifying(false)
    }
  }

  const handleResend = async () => {
    if (cooldown > 0 || isBusy) return

    setError(null)
    setNotice(null)
    setIsResending(true)

    try {
      const result = await resendAction(email.trim())
      if (result?.error) {
        setError(result.error)
        return
      }
      setNotice(
        result?.message ?? 'A new verification code has been sent to your email.'
      )
      setCooldown(RESEND_COOLDOWN_SECONDS)
    } catch {
      setError('Could not resend verification code. Please try again in a moment.')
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
        <h2 className="text-[22px] font-bold" style={{ color: '#08101B' }}>
          Verify your email
        </h2>
        <p className="text-[14px] mt-1.5" style={{ color: '#515A6B' }}>
          Enter the verification code sent to{' '}
          <span className="font-semibold break-all" style={{ color: '#08101B' }}>
            {email}
          </span>
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl text-[13px] font-medium"
          style={{
            background: '#FDE8E5',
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
          className="p-3.5 rounded-xl text-[13px] font-medium"
          style={{
            background: '#E7F5E8',
            color: '#2E9E57',
            border: '1px solid #C8E6C9',
          }}
        >
          {notice}
        </div>
      )}

      <form onSubmit={handleVerifySubmit} className="space-y-4">
        <div>
          <label
            htmlFor="otp-code"
            className="block text-[13px] font-medium mb-1.5"
            style={{ color: '#08101B' }}
          >
            Verification Code
          </label>
          <input
            id="otp-code"
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={MAX_OTP_LENGTH}
            value={otp}
            onChange={handleOtpChange}
            placeholder="Enter code from your email"
            aria-label="Verification Code"
            disabled={isBusy}
            autoFocus
            className="w-full px-3.5 py-2.5 rounded-xl text-[16px] font-semibold tracking-[0.25em] text-center outline-none transition-all focus:ring-2"
            style={{
              border: '1px solid #DEE1E8',
              background: '#fff',
              color: '#08101B',
            }}
          />
          <p className="text-[12px] mt-1.5 text-center" style={{ color: '#515A6B' }}>
            Check your inbox or spam folder for the numeric code.
          </p>
        </div>

        <button
          type="submit"
          disabled={trimmedOtp.length === 0 || isBusy}
          className="w-full py-3 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 transition-all hover:opacity-95 disabled:opacity-60 cursor-pointer"
          style={{ background: '#2366F2' }}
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
          className="text-[13px] font-semibold transition-opacity disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed flex items-center gap-1.5"
          style={{ color: '#2366F2' }}
        >
          {isResending ? (
            <>
              <SpinnerGap size={14} className="animate-spin" />
              Sending new code...
            </>
          ) : cooldown > 0 ? (
            `Resend code in ${cooldown}s`
          ) : (
            'Resend code'
          )}
        </button>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            disabled={isBusy}
            className="inline-flex items-center gap-1 text-[13px] font-medium hover:underline disabled:opacity-50 cursor-pointer"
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
