import Link from 'next/link'
import { OwlLogo } from '@/components/ui/OwlLogo'

export function LandingFooter() {
  return (
    <footer className="border-t py-12 px-6" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <OwlLogo className="w-8 h-8" style={{ color: 'var(--primary)' }} />
          <div>
            <span className="font-extrabold text-base tracking-tight" style={{ color: 'var(--text)' }}>
              TutorBuddy AI
            </span>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              The Intelligent AI Classroom for Your Study Materials.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
          <a href="#features" className="hover:text-primary">
            Features
          </a>
          <a href="#how-it-works" className="hover:text-primary">
            How it Works
          </a>
          <a href="#pricing" className="hover:text-primary">
            Pricing
          </a>
          <Link href="/login" className="hover:text-primary">
            Login
          </Link>
          <Link href="/signup" className="hover:text-primary">
            Sign Up
          </Link>
        </div>

        <div className="text-xs text-center md:text-right" style={{ color: 'var(--text-muted)' }}>
          <span>© {new Date().getFullYear()} TutorBuddy AI. All rights reserved.</span>
        </div>
      </div>
    </footer>
  )
}
