'use client'

import { FileText, ChatCircleDots, Sword } from '@phosphor-icons/react'

export function HowItWorksSection() {
  const steps = [
    {
      icon: <FileText size={24} weight="bold" className="text-primary" />,
      title: 'Upload Anything',
      description:
        'Drag & drop PDFs, Docs, or notes. We parse text, tables, and pages instantly.',
      badge: 'Step 1',
    },
    {
      icon: <ChatCircleDots size={24} weight="bold" className="text-primary" />,
      title: 'Ask & Understand',
      description:
        'Ask any question. Get patient, grounded explanations with source page numbers.',
      badge: 'Step 2',
    },
    {
      icon: <Sword size={24} weight="bold" className="text-primary" />,
      title: 'Practice & Retain',
      description:
        'AI-generated Quizzes & Flashcards focus on your weak spots to guarantee success.',
      badge: 'Step 3',
    },
  ]

  return (
    <section id="how-it-works" className="py-20 px-6 max-w-7xl mx-auto">
      <div className="text-center space-y-2 mb-12">
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
          How TutorBuddy Teaches You
        </h2>
        <p className="text-base" style={{ color: 'var(--text-muted)' }}>
          Three simple steps to mastery
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {steps.map((step, idx) => (
          <div
            key={idx}
            className="p-8 rounded-3xl border shadow-sm flex flex-col justify-between space-y-6 transition-all duration-300 hover:shadow-md hover:-translate-y-1"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-2xs"
                  style={{ backgroundColor: 'var(--primary-soft)' }}
                >
                  {step.icon}
                </div>
                <span
                  className="text-xs font-bold uppercase px-3 py-1 rounded-full"
                  style={{ backgroundColor: 'var(--bg-page)', color: 'var(--text-muted)' }}
                >
                  {step.badge}
                </span>
              </div>

              <h3 className="text-xl font-bold" style={{ color: 'var(--text)' }}>
                {step.title}
              </h3>

              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {step.description}
              </p>
            </div>

            <div className="w-12 h-1 rounded-full" style={{ backgroundColor: 'var(--primary-soft)' }} />
          </div>
        ))}
      </div>
    </section>
  )
}
