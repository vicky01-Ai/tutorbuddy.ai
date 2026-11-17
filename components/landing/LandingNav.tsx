'use client'

import { useState } from 'react'
import Link from 'next/link'
import { OwlLogo } from '@/components/ui/OwlLogo'
import { List, X } from '@phosphor-icons/react'

export function LandingNav() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <header className="sticky top-0 z-50 w-full border-b backdrop-blur-md transition-all" style={{ backgroundColor: 'rgba(237, 236, 241, 0.85)', borderColor: 'var(--border)' }}>
      <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-3 group">
          <OwlLogo className="w-9 h-9 transition-transform group-hover:scale-105" style={{ color: 'var(--primary)' }} />
          <span className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
            TutorBuddy AI
          </span>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-8 text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>
          <a href="#features" className="hover:text-primary transition-colors">
            Features
          </a>
          <a href="#how-it-works" className="hover:text-primary transition-colors">
            How it Works
          </a>
          <a href="#pricing" className="flex items-center gap-1.5 hover:text-primary transition-colors">
            <span>Pricing</span>
            <span
              className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
              style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
            >
              Free
            </span>
          </a>
        </nav>

        {/* Right Action Buttons */}
        <div className="hidden md:flex items-center gap-4">
          <Link
            href="/login"
            className="text-sm font-bold px-4 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            style={{ color: 'var(--text)' }}
          >
            Login
          </Link>
          <Link
            href="/signup"
            className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl font-bold text-sm text-white shadow-md hover:brightness-105 active:scale-95 transition-all"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <span>Start for Free 🚀</span>
          </Link>
        </div>

        {/* Mobile Hamburger Toggle */}
        <button
          onClick={() => setMobileMenuOpen(o => !o)}
          className="md:hidden p-2 rounded-xl border"
          style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X size={20} /> : <List size={20} />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden px-6 py-6 border-b space-y-4"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <nav className="flex flex-col gap-4 text-base font-semibold" style={{ color: 'var(--text)' }}>
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="hover:text-primary"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="hover:text-primary"
            >
              How it Works
            </a>
            <a
              href="#pricing"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between"
            >
              <span>Pricing</span>
              <span
                className="text-xs font-bold uppercase px-2 py-0.5 rounded-full"
                style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
              >
                Free
              </span>
            </a>
          </nav>

          <div className="pt-4 border-t flex flex-col gap-3" style={{ borderColor: 'var(--border)' }}>
            <Link
              href="/login"
              className="w-full text-center py-2.5 rounded-xl border text-sm font-bold"
              style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
            >
              Login
            </Link>
            <Link
              href="/signup"
              className="w-full text-center py-2.5 rounded-xl text-sm font-bold text-white shadow-md"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              Start for Free 🚀
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}
