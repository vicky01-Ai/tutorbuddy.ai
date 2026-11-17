import Link from 'next/link'
import { LandingNav } from '@/components/landing/LandingNav'
import { HeroVisualShowcase } from '@/components/landing/HeroVisualShowcase'
import { HowItWorksSection } from '@/components/landing/HowItWorksSection'
import { FeaturesSection } from '@/components/landing/FeaturesSection'
import { PricingSection } from '@/components/landing/PricingSection'
import { LandingFooter } from '@/components/landing/LandingFooter'
import { ShieldCheck, Sparkle, MagnifyingGlass, CheckCircle } from '@phosphor-icons/react/dist/ssr'

export const metadata = {
  title: 'TutorBuddy AI — The Intelligent AI Classroom for Your Study Materials',
  description:
    'Upload your PDFs, DOCX, and notes. TutorBuddy AI teaches you step-by-step with verified page citations, quizzes, and spaced repetition flashcards.',
  keywords: [
    'AI tutor',
    'study buddy',
    'document learning',
    'PDF tutor',
    'spaced repetition flashcards',
    'quiz generator',
    'page citations',
  ],
  openGraph: {
    title: 'TutorBuddy AI — The Intelligent AI Classroom for Your Study Materials',
    description:
      'Grounded AI tutor teaching strictly from your uploaded syllabus, textbooks, and notes with page citations.',
    type: 'website',
  },
}

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-page)' }}>
      {/* 1. Navigation Bar */}
      <LandingNav />

      {/* 2. Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-20 md:py-24 px-6 max-w-7xl mx-auto w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left Column: Headlines & Call to Actions (7 cols) */}
          <div className="lg:col-span-7 space-y-6 text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-bold" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--primary)' }}>
              <Sparkle size={14} weight="fill" />
              <span>Grounded in Your Own Materials — Zero Hallucination</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.12]" style={{ color: 'var(--text)' }}>
              The Intelligent AI Classroom for Your Study Materials.
            </h1>

            <p className="text-base sm:text-lg leading-relaxed max-w-2xl font-normal" style={{ color: 'var(--text-muted)' }}>
              Upload PDFs, DOCX, and TXT files to instantly meet your personalized, patient AI tutor. TutorBuddy explains complex topics step-by-step, answers every question with source page citations, quizzes you, and builds smart flashcards.
            </p>

            {/* CTAs matching design/Landing page.png */}
            <div className="flex items-center gap-4 flex-wrap pt-2">
              <Link
                href="/signup"
                className="flex items-center gap-2 px-8 py-4 rounded-2xl font-bold text-sm text-white shadow-lg hover:brightness-105 active:scale-95 transition-all"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                <span>Start Studying Free 🚀</span>
              </Link>

              <a
                href="#how-it-works"
                className="flex items-center gap-2 px-7 py-4 rounded-2xl font-bold text-sm border hover:bg-black/5 dark:hover:bg-white/5 transition-all shadow-xs"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                <span>Request Demo</span>
                <MagnifyingGlass size={16} weight="bold" />
              </a>
            </div>

            {/* Honest Trust Badges */}
            <div className="pt-4 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-4 text-xs font-medium flex-wrap" style={{ color: 'var(--text-muted)' }}>
                <span className="flex items-center gap-1.5">
                  <CheckCircle size={14} weight="fill" className="text-success" />
                  <span>100% Grounded in your uploaded pages</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle size={14} weight="fill" className="text-success" />
                  <span>Clickable [p. N] citations</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck size={14} weight="fill" style={{ color: 'var(--primary)' }} />
                  <span>PostgreSQL Row Level Security</span>
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: 3D Visual Showcase & Floating Cards (5 cols) */}
          <div className="lg:col-span-5 relative">
            <HeroVisualShowcase />
          </div>
        </div>
      </section>

      {/* 3. How It Works Section */}
      <HowItWorksSection />

      {/* 4. Features Section */}
      <FeaturesSection />

      {/* 5. Pricing Section */}
      <PricingSection />

      {/* 6. Footer */}
      <LandingFooter />
    </div>
  )
}
