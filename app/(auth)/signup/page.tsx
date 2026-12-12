'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { signup } from '@/app/actions/auth'
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import { OtpVerification } from '@/components/auth/OtpVerification'
import { OwlLogo } from '@/components/ui/OwlLogo'
import { isValidEmailSyntax, normalizeEmail } from '@/lib/auth/email'
import { Eye, EyeSlash } from '@phosphor-icons/react'

const PENDING_EMAIL_STORAGE_KEY = 'pendingVerificationEmail'
const PENDING_EXPIRES_STORAGE_KEY = 'pendingVerificationExpiresAt'

export default function SignupPage() {
  const [step, setStep] = useState<'form' | 'verify'>('form')
  const [error, setError] = useState<string | null>(null)
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null)
  const [pendingEmail, setPendingEmail] = useState<string>('')
  const [pendingExpiresAt, setPendingExpiresAt] = useState<string | null>(null)
  const [initialCooldown, setInitialCooldown] = useState<number>(0)
  const [showPassword, setShowPassword] = useState(false)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      try {
        const savedEmail = normalizeEmail(
          window.sessionStorage.getItem(PENDING_EMAIL_STORAGE_KEY)
        )
        const savedExpiry = window.sessionStorage.getItem(PENDING_EXPIRES_STORAGE_KEY)
        if (savedEmail && isValidEmailSyntax(savedEmail)) {
          setPendingEmail(savedEmail)
          setPendingExpiresAt(savedExpiry)
          setStep('verify')
        }
      } catch {
        // Ignore sessionStorage availability errors
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  const clearPendingEmail = useCallback(() => {
    try {
      window.sessionStorage.removeItem(PENDING_EMAIL_STORAGE_KEY)
      window.sessionStorage.removeItem(PENDING_EXPIRES_STORAGE_KEY)
    } catch {
      // Ignore sessionStorage availability errors
    }
  }, [])

  const handleBackToForm = useCallback(() => {
    clearPendingEmail()
    setStep('form')
    setPendingEmail('')
    setPendingExpiresAt(null)
    setInitialCooldown(0)
    setVerifyNotice(null)
    setError(null)
  }, [clearPendingEmail])

  async function handleSubmit(formData: FormData) {
    if (isPending) return
    setError(null)
    setVerifyNotice(null)

    const normalizedEmail = normalizeEmail(formData.get('email'))
    formData.set('email', normalizedEmail)

    if (!isValidEmailSyntax(normalizedEmail)) {
      setError('Please enter a valid email address.')
      return
    }

    startTransition(async () => {
      const result = await signup(formData)
      if (result?.requiresEmailVerification) {
        const emailValue = normalizeEmail(result.email ?? normalizedEmail)
        try {
          window.sessionStorage.setItem(PENDING_EMAIL_STORAGE_KEY, emailValue)
          if (result.expiresAt) {
            window.sessionStorage.setItem(PENDING_EXPIRES_STORAGE_KEY, result.expiresAt)
          }
        } catch {
          // Ignore sessionStorage availability errors
        }
        setPendingEmail(emailValue)
        setPendingExpiresAt(result.expiresAt ?? null)
        setInitialCooldown(result.resendCooldownSeconds ?? 60)
        setVerifyNotice(
          result.message ?? 'We sent a 6-digit verification code to your email.'
        )
        setStep('verify')
        return
      }
      if (result?.error) setError(result.error)
    })
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center p-6"
      style={{ background: 'linear-gradient(135deg, #E7F1FD 0%, #D6E8FF 100%)' }}
    >
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex items-center justify-center gap-2 mb-6">
          <OwlLogo className="w-9 h-9" style={{ color: '#2366F2' } as React.CSSProperties} />
          <span className="text-xl font-bold" style={{ color: '#08101B' }}>TutorBuddy AI</span>
        </div>

        <div className="rounded-2xl p-8 shadow-sm" style={{ backgroundColor: '#fff' }}>
          {step === 'verify' && pendingEmail ? (
            <OtpVerification
              email={pendingEmail}
              purpose="signup"
              initialMessage={verifyNotice}
              initialExpiresAt={pendingExpiresAt}
              initialCooldownSeconds={initialCooldown}
              onSuccess={clearPendingEmail}
              onBack={handleBackToForm}
              backLabel="Change email"
            />
          ) : (
            <>
              <h2 className="text-2xl font-bold text-center mb-1" style={{ color: '#08101B' }}>
                Create your account
              </h2>
              <p className="text-center text-sm mb-6" style={{ color: '#515A6B' }}>
                Start learning smarter with your personal AI tutor.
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

              <GoogleSignInButton disabled={isPending} />

              <div className="relative my-5">
                <div className="absolute inset-0 flex items-center" aria-hidden="true">
                  <div className="w-full border-t" style={{ borderColor: '#DEE1E8' }} />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="px-3 font-medium" style={{ backgroundColor: '#fff', color: '#8A94A6' }}>
                    or sign up with email
                  </span>
                </div>
              </div>

              <form action={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="displayName" className="block text-sm font-medium mb-1.5" style={{ color: '#08101B' }}>
                    Display Name
                  </label>
                  <input
                    id="displayName" name="displayName" type="text"
                    autoComplete="name" required placeholder="Your name"
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                    style={{ border: '1px solid #DEE1E8', color: '#08101B', backgroundColor: '#fff' }}
                    onFocus={e => (e.target.style.borderColor = '#2366F2')}
                    onBlur={e => (e.target.style.borderColor = '#DEE1E8')}
                  />
                </div>

                <div>
                  <label htmlFor="email" className="block text-sm font-medium mb-1.5" style={{ color: '#08101B' }}>
                    Email Address
                  </label>
                  <input
                    id="email" name="email" type="email"
                    autoComplete="email" required placeholder="name@example.com"
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                    style={{ border: '1px solid #DEE1E8', color: '#08101B', backgroundColor: '#fff' }}
                    onFocus={e => (e.target.style.borderColor = '#2366F2')}
                    onBlur={e => {
                      e.target.style.borderColor = '#DEE1E8'
                      e.target.value = normalizeEmail(e.target.value)
                    }}
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-sm font-medium mb-1.5" style={{ color: '#08101B' }}>
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="password" name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password" required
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
                  <label htmlFor="confirmPassword" className="block text-sm font-medium mb-1.5" style={{ color: '#08101B' }}>
                    Confirm Password
                  </label>
                  <input
                    id="confirmPassword" name="confirmPassword"
                    type="password" autoComplete="new-password" required
                    placeholder="Repeat your password"
                    className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                    style={{ border: '1px solid #DEE1E8', color: '#08101B', backgroundColor: '#fff' }}
                    onFocus={e => (e.target.style.borderColor = '#2366F2')}
                    onBlur={e => (e.target.style.borderColor = '#DEE1E8')}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full py-3 rounded-xl text-white font-semibold text-sm transition-all"
                  style={{ backgroundColor: isPending ? '#6B9BFF' : '#2366F2', cursor: isPending ? 'not-allowed' : 'pointer' }}
                >
                  {isPending ? 'Sending code...' : 'Create Account'}
                </button>
              </form>

              <p className="text-center text-sm mt-6" style={{ color: '#515A6B' }}>
                Already have an account?{' '}
                <Link href="/login" className="font-semibold" style={{ color: '#2366F2' }}>
                  Log in
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
