'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { forgotPassword } from '@/app/actions/auth'
import { OwlLogo } from '@/components/ui/OwlLogo'

export default function ForgotPasswordPage() {
  const [result, setResult] = useState<{ error?: string; success?: string } | null>(null)
  const [isPending, startTransition] = useTransition()

  async function handleSubmit(formData: FormData) {
    setResult(null)
    startTransition(async () => {
      const r = await forgotPassword(formData)
      setResult(r)
    })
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
          <h2 className="text-2xl font-bold text-center mb-1" style={{ color: '#08101B' }}>
            Forgot your password?
          </h2>
          <p className="text-center text-sm mb-6" style={{ color: '#515A6B' }}>
            Enter your email and we&apos;ll send you a reset link.
          </p>

          {result?.error && (
            <div
              className="mb-4 px-4 py-3 rounded-lg text-sm"
              role="alert"
              style={{ backgroundColor: '#FDE8E5', color: '#D64545' }}
            >
              {result.error}
            </div>
          )}

          {result?.success ? (
            <div
              className="mb-4 px-4 py-3 rounded-lg text-sm"
              style={{ backgroundColor: '#E7F5E8', color: '#2E9E57' }}
            >
              {result.success}
            </div>
          ) : (
            <form action={handleSubmit} className="space-y-4">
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
              <button
                type="submit"
                disabled={isPending}
                className="w-full py-3 rounded-xl text-white font-semibold text-sm"
                style={{ backgroundColor: isPending ? '#6B9BFF' : '#2366F2' }}
              >
                {isPending ? 'Sending...' : 'Send Reset Link'}
              </button>
            </form>
          )}

          <p className="text-center text-sm mt-6" style={{ color: '#515A6B' }}>
            <Link href="/login" className="font-semibold" style={{ color: '#2366F2' }}>
              ← Back to Login
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
