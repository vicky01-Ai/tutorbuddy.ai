'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { signup } from '@/app/actions/auth'
import { OtpVerification } from '@/components/auth/OtpVerification'
import { OwlLogo } from '@/components/ui/OwlLogo'
import { Eye, EyeSlash } from '@phosphor-icons/react'

const PENDING_EMAIL_STORAGE_KEY = 'pendingVerificationEmail'

export default function SignupPage() {
  const [step, setStep] = useState<'form' | 'verify'>('form')
  const [error, setError] = useState<string | null>(null)
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null)
  const [pendingEmail, setPendingEmail] = useState<string>('')
  const [showPassword, setShowPassword] = useState(false)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      try {
        const savedEmail = window.sessionStorage.getItem(PENDING_EMAIL_STORAGE_KEY)
        if (savedEmail) {
          setPendingEmail(savedEmail)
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
    } catch {
      // Ignore sessionStorage availability errors
    }
  }, [])

  const handleBackToForm = useCallback(() => {
    clearPendingEmail()
    setStep('form')
    setPendingEmail('')
    setVerifyNotice(null)
    setError(null)
  }, [clearPendingEmail])

  async function handleSubmit(formData: FormData) {
    if (isPending) return
    setError(null)
    setVerifyNotice(null)
    startTransition(async () => {
      const result = await signup(formData)
      if (result?.requiresEmailVerification) {
        const emailValue =
          result.email ?? String(formData.get('email') ?? '').trim()
        try {
          window.sessionStorage.setItem(PENDING_EMAIL_STORAGE_KEY, emailValue)
        } catch {
          // Ignore sessionStorage availability errors
        }
        setPendingEmail(emailValue)
        setVerifyNotice(
          result.message ?? 'We sent a verification code to your email.'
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
              initialMessage={verifyNotice}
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
                    onBlur={e => (e.target.style.borderColor = '#DEE1E8')}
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
                      placeholder="Min 8 chars, 1 uppercase, 1 number"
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
                  {isPending ? 'Creating account...' : 'Create Account'}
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
