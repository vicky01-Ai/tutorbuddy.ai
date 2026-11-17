'use client'

import Link from 'next/link'
import { Check, Sparkle } from '@phosphor-icons/react'

export function PricingSection() {
  const freePerks = [
    '50 AI tutoring queries every day',
    'Full document support (PDF, DOCX, TXT up to 20MB)',
    'Verified [p. N] source citations with jump-to-page',
    'Adaptive Quiz Arena with weak-topic re-testing',
    'Spaced Repetition Flashcards (SuperMemo SRS)',
    'Personal Notes manager with Markdown & PDF export',
    'Daily study streaks & Pomodoro focus timer',
    'Strict Row Level Security (RLS) data privacy',
  ]

  const proPerks = [
    'Unlimited daily AI tutoring queries',
    'Large file uploads up to 100MB',
    'Priority Gemini 1.5 Pro deep-reasoning tutor',
    'Audio voice tutoring & podcast-style audio summaries',
    'Custom classroom & cohort study groups',
  ]

  return (
    <section id="pricing" className="py-20 px-6 max-w-7xl mx-auto border-t" style={{ borderColor: 'var(--border)' }}>
      <div className="text-center space-y-2 mb-16">
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
          Simple, Transparent Pricing
        </h2>
        <p className="text-base max-w-xl mx-auto" style={{ color: 'var(--text-muted)' }}>
          Start studying today at zero cost. No credit card required.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
        {/* Free Plan */}
        <div
          className="rounded-3xl p-8 border shadow-lg flex flex-col justify-between space-y-8 relative overflow-hidden"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--primary)',
            borderWidth: '2px',
          }}
        >
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">Student Standard</span>
                <h3 className="text-2xl font-extrabold mt-1" style={{ color: 'var(--text)' }}>
                  Forever Free
                </h3>
              </div>
              <span
                className="px-3 py-1 rounded-full text-xs font-bold"
                style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
              >
                Active Tier
              </span>
            </div>

            <div className="flex items-baseline gap-1">
              <span className="text-4xl font-extrabold" style={{ color: 'var(--text)' }}>
                $0
              </span>
              <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
                / month
              </span>
            </div>

            <ul className="space-y-3 text-xs font-medium" style={{ color: 'var(--text)' }}>
              {freePerks.map((perk, i) => (
                <li key={i} className="flex items-center gap-2.5">
                  <Check size={16} weight="bold" className="text-success flex-shrink-0" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
          </div>

          <Link
            href="/signup"
            className="w-full text-center py-3.5 rounded-2xl font-bold text-sm text-white shadow-md hover:brightness-105 active:scale-95 transition-all"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            Start Studying Free 🚀
          </Link>
        </div>

        {/* Pro Plan */}
        <div
          className="rounded-3xl p-8 border shadow-xs flex flex-col justify-between space-y-8 opacity-90 hover:opacity-100 transition-opacity"
          style={{
            backgroundColor: 'var(--bg-page)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-muted">Power Learner</span>
                <h3 className="text-2xl font-extrabold mt-1" style={{ color: 'var(--text)' }}>
                  Student Pro
                </h3>
              </div>
              <span
                className="px-3 py-1 rounded-full text-xs font-bold border"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              >
                Coming Soon
              </span>
            </div>

            <div className="flex items-baseline gap-1">
              <span className="text-4xl font-extrabold" style={{ color: 'var(--text)' }}>
                $8
              </span>
              <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
                / month (projected)
              </span>
            </div>

            <ul className="space-y-3 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {proPerks.map((perk, i) => (
                <li key={i} className="flex items-center gap-2.5">
                  <Sparkle size={16} weight="fill" className="text-primary flex-shrink-0" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            disabled
            className="w-full py-3.5 rounded-2xl font-bold text-sm border opacity-60 cursor-not-allowed"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            Coming in Pro Release
          </button>
        </div>
      </div>
    </section>
  )
}
