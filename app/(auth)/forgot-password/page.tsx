'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { forgotPassword } from '@/app/actions/auth'
import { OtpVerification } from '@/components/auth/OtpVerification'
import { OwlLogo } from '@/components/ui/OwlLogo'
import { isValidEmailSyntax, normalizeEmail } from '@/lib/auth/email'
import { CheckCircle, Eye, EyeSlash, LockKey, SpinnerGap } from '@phosphor-icons/react'

type Step = 'email' | 'otp' | 'reset' | 'success'

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [expiresAt, setExpiresAt] = useState<string | null>(null)
  const [initialCooldown, setInitialCooldown] = useState(0)
  const [resetToken, setResetToken] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [isResetting, setIsResetting] = useState(false)
  const [isPending, startTransition] = useTransition()

  async function handleEmailSubmit(formData: FormData) {
    if (isPending) return
    setError(null)
    setNotice(null)

    const normalized = normalizeEmail(formData.get('email'))
    formData.set('email', normalized)

    if (!isValidEmailSyntax(normalized)) {
      setError('Please enter a valid email address.')
      return
    }

    startTransition(async () => {
      const result = await forgotPassword(formData)
      if (result.error) {
        setError(result.error)
        return
      }
      if (result.success) {
        setEmail(result.email ?? normalized)
        setExpiresAt(result.expiresAt ?? null)
        setInitialCooldown(result.resendCooldownSeconds ?? 60)
        setNotice(result.message ?? 'We sent a 6-digit password reset code to your email.')
        setStep('otp')
      }
    })
  }

  async function handleResetSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (isResetting || !resetToken) return
    setError(null)

    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      setError('Password must contain uppercase, lowercase, and at least one number.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setIsResetting(true)
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizeEmail(email),
          resetToken,
          password,
          confirmPassword,
        }),
      })
      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean
        error?: string
        message?: string
      }

      if (!response.ok || !data.success) {
        setError(data.error ?? 'Could not reset password. Please try again.')
        return
      }

      setNotice(data.message ?? 'Your password has been reset successfully.')
      setResetToken(null)
      setPassword('')
      setConfirmPassword('')
      setStep('success')
    } catch {
      setError('Network error while resetting password. Please try again.')
    } finally {
      setIsResetting(false)
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center p-6"
      style={{ background: 'linear-gradient(135deg, #E7F1FD 0%, #D6E8FF 100%)' }}
    >
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-2 mb-6">
          <OwlLogo className="w-9 h-9" style={{ color: '#2366F2' } as React.CSSProperties} />
          <span className="text-xl font-bold" style={{ color: '#08101B' }}>TutorBuddy AI</span>
        </div>

        <div className="rounded-2xl p-8 shadow-sm" style={{ backgroundColor: '#fff' }}>
          {step === 'otp' && email ? (
            <OtpVerification
              email={email}
              purpose="password_reset"
              initialMessage={notice}
              initialExpiresAt={expiresAt}
              initialCooldownSeconds={initialCooldown}
              backLabel="Use a different email"
              onBack={() => {
                setStep('email')
                setError(null)
                setNotice(null)
              }}
              onVerified={(payload) => {
                if (!payload.resetToken) {
                  setError('Verification token missing. Please request a new code.')
                  return
                }
                setEmail(normalizeEmail(payload.email))
                setResetToken(payload.resetToken)
                setError(null)
                setNotice(null)
                setStep('reset')
              }}
            />
          ) : step === 'reset' ? (
            <>
              <div className="flex flex-col items-center text-center mb-5">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3"
                  style={{ background: '#E7F1FD', color: '#2366F2' }}
                >
                  <LockKey size={24} weight="duotone" />
                </div>
                <h2 className="text-2xl font-bold mb-1" style={{ color: '#08101B' }}>
                  Set new password
                </h2>
                <p className="text-sm" style={{ color: '#515A6B' }}>
                  Create a strong new password for{' '}
                  <span className="font-semibold" style={{ color: '#08101B' }}>{email}</span>
                </p>
              </div>

              {error && (
                <div
                  className="mb-4 px-4 py-3 rounded-lg text-sm"
                  role="alert"
                  style={{ backgroundColor: '#FDE8E5', color: '#D64545' }}
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleResetSubmit} className="space-y-4">
                <div>
                  <label htmlFor="newPassword" className="block text-sm font-medium mb-1.5" style={{ color: '#08101B' }}>
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="newPassword"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 chars, upper, lower, number"
                      className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all pr-11"
                      style={{ border: '1px solid #DEE1E8', color: '#08101B', backgroundColor: '#fff' }}
                      onFocus={e => (e.target.style.borderColor = '#2366F2')}
                      onBlur={e => (e.target.style.borderColor = '#DEE1E8')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(p => !p)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2"
                      style={{ color: '#515A6B' }}
                    >
                      {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="confirmNewPassword" className="block text-sm font-medium mb-1.5" style={{ color: '#08101B' }}>
                    Confirm New Password
                  </label>
                  <input
                    id="confirmNewPassword"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat your new password"
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                    style={{ border: '1px solid #DEE1E8', color: '#08101B', backgroundColor: '#fff' }}
                    onFocus={e => (e.target.style.borderColor = '#2366F2')}
                    onBlur={e => (e.target.style.borderColor = '#DEE1E8')}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isResetting}
                  className="w-full py-3 rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all"
                  style={{
                    backgroundColor: isResetting ? '#6B9BFF' : '#2366F2',
                    cursor: isResetting ? 'not-allowed' : 'pointer',
                  }}
                >
                  {isResetting ? (
                    <>
                      <SpinnerGap size={18} className="animate-spin" />
                      Updating Password...
                    </>
                  ) : (
                    'Reset Password'
                  )}
                </button>
              </form>
            </>
          ) : step === 'success' ? (
            <div className="text-center space-y-4">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto"
                style={{ backgroundColor: '#E7F5E8', color: '#2E9E57' }}
              >
                <CheckCircle size={26} weight="duotone" />
              </div>
              <h2 className="text-2xl font-bold" style={{ color: '#08101B' }}>
                Password updated
              </h2>
              <p className="text-sm" style={{ color: '#515A6B' }}>
                {notice ?? 'Your password has been reset successfully. You can now log in with your new password.'}
              </p>
              <Link
                href="/login"
                className="block w-full py-3 rounded-xl text-white font-semibold text-sm text-center"
                style={{ backgroundColor: '#2366F2' }}
              >
                Back to Log In
              </Link>
            </div>
          ) : (
            <>
              <h2 className="text-2xl font-bold text-center mb-1" style={{ color: '#08101B' }}>
                Forgot your password?
              </h2>
              <p className="text-center text-sm mb-6" style={{ color: '#515A6B' }}>
                Enter your registered email and we&apos;ll send you a 6-digit verification code.
              </p>

              {error && (
                <div
                  className="mb-4 px-4 py-3 rounded-lg text-sm"
                  role="alert"
                  style={{ backgroundColor: '#FDE8E5', color: '#D64545' }}
                >
                  {error}
                </div>
              )}

              <form action={handleEmailSubmit} className="space-y-4">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium mb-1.5" style={{ color: '#08101B' }}>
                    Email Address
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="name@example.com"
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                    style={{ border: '1px solid #DEE1E8', color: '#08101B', backgroundColor: '#fff' }}
                    onFocus={e => (e.target.style.borderColor = '#2366F2')}
                    onBlur={e => {
                      e.target.style.borderColor = '#DEE1E8'
                      e.target.value = normalizeEmail(e.target.value)
                    }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full py-3 rounded-xl text-white font-semibold text-sm"
                  style={{ backgroundColor: isPending ? '#6B9BFF' : '#2366F2' }}
                >
                  {isPending ? 'Sending code...' : 'Send Reset Code'}
                </button>
              </form>
            </>
          )}

          {step !== 'success' && (
            <p className="text-center text-sm mt-6" style={{ color: '#515A6B' }}>
              <Link href="/login" className="font-semibold" style={{ color: '#2366F2' }}>
                ← Back to Login
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
