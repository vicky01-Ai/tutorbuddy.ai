'use client'

import {
  Target,
  Cards,
  Trophy,
  Highlighter,
  TreeStructure,
  ShieldCheck,
} from '@phosphor-icons/react'

export function FeaturesSection() {
  const features = [
    {
      icon: <Target size={24} weight="bold" className="text-primary" />,
      title: 'Grounded Teacher AI',
      description:
        'Patient step-by-step answers strictly grounded in your materials with clickable [p. N] page citations that scroll directly to the source.',
    },
    {
      icon: <Cards size={24} weight="bold" className="text-primary" />,
      title: 'Spaced Repetition Flashcards',
      description:
        'Smart 3D flip flashcards powered by the SuperMemo SRS algorithm. Cards you find difficult reappear sooner until mastered.',
    },
    {
      icon: <Trophy size={24} weight="bold" className="text-primary" />,
      title: 'Quiz Arena & Weak Topics',
      description:
        'AI generates 4-option MCQs with explanations. Topics below 70% accuracy are automatically flagged for targeted re-testing.',
    },
    {
      icon: <Highlighter size={24} weight="bold" className="text-primary" />,
      title: '6-Color Notes & Highlights',
      description:
        'Select text to highlight in 6 vibrant colors, listen with speech synthesis, or add snippets to your permanent personal notes.',
    },
    {
      icon: <TreeStructure size={24} weight="bold" className="text-primary" />,
      title: 'Mind-Maps & Exam Roadmaps',
      description:
        'Distill 100-page textbooks into executive one-page summaries, hierarchical concept maps, and day-by-day exam schedules.',
    },
    {
      icon: <ShieldCheck size={24} weight="bold" className="text-primary" />,
      title: 'Zero-Knowledge Privacy',
      description:
        'Strict PostgreSQL Row Level Security (RLS) ensures your study documents and notes are cryptographically isolated to your account.',
    },
  ]

  return (
    <section id="features" className="py-20 px-6 max-w-7xl mx-auto border-t" style={{ borderColor: 'var(--border)' }}>
      <div className="text-center space-y-2 mb-16">
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
          Engineered for Academic Excellence
        </h2>
        <p className="text-base max-w-2xl mx-auto" style={{ color: 'var(--text-muted)' }}>
          Every feature is built around cognitive retention principles: active recall, spaced repetition, and verified grounding.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {features.map((feat, idx) => (
          <div
            key={idx}
            className="p-8 rounded-3xl border shadow-xs space-y-4 transition-all duration-300 hover:shadow-md"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--primary-soft)' }}
            >
              {feat.icon}
            </div>

            <h3 className="text-lg font-bold" style={{ color: 'var(--text)' }}>
              {feat.title}
            </h3>

            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {feat.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}
