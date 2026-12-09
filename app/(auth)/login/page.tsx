'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { login } from '@/app/actions/auth'
import { OtpVerification } from '@/components/auth/OtpVerification'
import { OwlLogo } from '@/components/ui/OwlLogo'
import { Eye, EyeSlash } from '@phosphor-icons/react'

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null)
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null)
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null)
  const [verifyError, setVerifyError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [isPending, startTransition] = useTransition()

  async function handleSubmit(formData: FormData) {
    if (isPending) return
    setError(null)
    setVerifyNotice(null)
    setVerifyError(null)
    startTransition(async () => {
      const result = await login(formData)
      if (result?.requiresEmailVerification) {
        const emailValue =
          result.email ?? String(formData.get('email') ?? '').trim()
        setUnconfirmedEmail(emailValue)
        setVerifyNotice(result.message ?? null)
        setVerifyError(result.error ?? null)
        return
      }
      if (result?.error) setError(result.error)
    })
  }

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: '#F0F4FF' }}>
      {/* Left panel */}
      <div
        className="hidden lg:flex flex-col justify-between w-1/2 p-12"
        style={{ background: 'linear-gradient(135deg, #E7F1FD 0%, #D6E8FF 100%)' }}
      >
        <div className="flex items-center gap-3">
          <OwlLogo className="w-10 h-10" style={{ color: '#2366F2' } as React.CSSProperties} />
          <span className="text-xl font-bold" style={{ color: '#08101B' }}>TutorBuddy AI</span>
        </div>
        <div>
          <h1 className="text-4xl font-bold mb-4" style={{ color: '#08101B' }}>
            Your patient AI study<br />partner, available 24/7.
          </h1>
          <p className="text-lg mb-8" style={{ color: '#515A6B' }}>
            Upload your study materials and transform them into<br />
            interactive lessons, instant quizzes, and smart flashcards.
          </p>
          <ul className="space-y-3">
            {[
              'RAG-grounded chat citing source pages',
              'Custom quiz generator based on your notes',
              'Interactive, smooth-flipping flashcards',
            ].map(item => (
              <li key={item} className="flex items-center gap-3" style={{ color: '#515A6B' }}>
                <div
                  className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: '#2366F2' }}
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M2 6L5 9L10 3" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div />
      </div>

      {/* Right panel: form */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="rounded-2xl p-8 shadow-sm" style={{ backgroundColor: '#fff' }}>
            {unconfirmedEmail ? (
              <OtpVerification
                email={unconfirmedEmail}
                initialMessage={verifyNotice}
                initialError={verifyError}
                backLabel="Back to log in"
                onSuccess={() => {
                  try {
                    window.sessionStorage.removeItem('pendingVerificationEmail')
                  } catch {
                    // Ignore sessionStorage availability errors
                  }
                }}
                onBack={() => {
                  setUnconfirmedEmail(null)
                  setVerifyNotice(null)
                  setVerifyError(null)
                  setError(null)
                }}
              />
            ) : (
              <>
                <h2 className="text-2xl font-bold text-center mb-1" style={{ color: '#08101B' }}>
                  Welcome back
                </h2>
                <p className="text-center text-sm mb-6" style={{ color: '#515A6B' }}>
                  Log in to your TutorBuddy account to continue your learning.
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
                      onBlur={e => (e.target.style.borderColor = '#DEE1E8')}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="password" className="block text-sm font-medium" style={{ color: '#08101B' }}>
                        Password
                      </label>
                      <Link href="/forgot-password" className="text-sm" style={{ color: '#2366F2' }}>
                        Forgot password?
                      </Link>
                    </div>
                    <div className="relative">
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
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

                  <div className="flex items-center gap-2">
                    <input
                      id="rememberMe"
                      name="rememberMe"
                      type="checkbox"
                      className="w-4 h-4 rounded"
                      style={{ accentColor: '#2366F2' }}
                    />
                    <label htmlFor="rememberMe" className="text-sm" style={{ color: '#515A6B' }}>
                      Remember me for 30 days
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={isPending}
                    className="w-full py-3 rounded-xl text-white font-semibold text-sm transition-all"
                    style={{
                      backgroundColor: isPending ? '#6B9BFF' : '#2366F2',
                      cursor: isPending ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {isPending ? 'Logging in...' : 'Log In'}
                  </button>
                </form>

                <p className="text-center text-sm mt-6" style={{ color: '#515A6B' }}>
                  Don&apos;t have an account?{' '}
                  <Link href="/signup" className="font-semibold" style={{ color: '#2366F2' }}>
                    Sign up
                  </Link>
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
