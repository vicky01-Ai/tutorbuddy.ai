'use client'

import dynamic from 'next/dynamic'
import {
  UploadSimple,
  Trophy,
  Star,
  ArrowBendDownLeft,
  FileText,
  Sparkle,
} from '@phosphor-icons/react'

// Dynamic import of 3D Scene with ssr: false for fast initial load
const Hero3DScene = dynamic(
  () => import('./Hero3DScene').then(mod => mod.Hero3DScene),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[420px] flex items-center justify-center">
        <div className="w-12 h-12 rounded-full border-4 border-primary border-t-transparent animate-spin" />
      </div>
    ),
  }
)

export function HeroVisualShowcase() {
  return (
    <div className="relative w-full max-w-xl mx-auto h-[480px] sm:h-[540px] flex items-center justify-center select-none">
      {/* 1. Underlying 3D Canvas */}
      <div className="absolute inset-0 z-0">
        <Hero3DScene />
      </div>

      {/* 2. Floating "Upload Workspace" card matching design/Landing page.png */}
      <div
        className="absolute top-12 left-2 sm:left-6 z-10 p-5 rounded-2xl border shadow-xl backdrop-blur-md max-w-[280px] transition-transform duration-300 hover:scale-105"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.92)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
      >
        <div className="text-center space-y-1 mb-3">
          <h4 className="font-extrabold text-sm text-text" style={{ color: 'var(--text)' }}>
            Upload Workspace
          </h4>
          <p className="text-[11px] leading-tight text-muted" style={{ color: 'var(--text-muted)' }}>
            Drop your syllabus, textbook, or notes here to begin.
          </p>
        </div>

        <div className="flex items-center gap-2 mb-3">
          <div
            className="flex-1 px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center justify-between"
            style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <span>File picker...</span>
            <span className="text-[10px]">▼</span>
          </div>

          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shadow-xs flex-shrink-0"
            style={{ backgroundColor: 'var(--primary)', color: '#FFFFFF' }}
          >
            <UploadSimple size={16} weight="bold" />
          </div>
        </div>

        <div>
          <span className="text-[10px] font-bold block mb-1 text-muted" style={{ color: 'var(--text-muted)' }}>
            Popular files:
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="px-2 py-0.5 rounded-lg text-[10px] font-semibold border flex items-center gap-1"
              style={{ backgroundColor: 'var(--danger-bg)', borderColor: 'var(--danger)', color: 'var(--danger)' }}
            >
              <FileText size={10} />
              <span>Physics_CH4.pdf</span>
            </span>
            <span
              className="px-2 py-0.5 rounded-lg text-[10px] font-semibold border flex items-center gap-1"
              style={{ backgroundColor: 'var(--primary-soft)', borderColor: 'var(--primary)', color: 'var(--primary)' }}
            >
              <FileText size={10} />
              <span>Lecture_Notes.docx</span>
            </span>
          </div>
        </div>
      </div>

      {/* 3. Floating "Interactive Quiz Preview" badge matching design/Landing page.png */}
      <div
        className="absolute top-20 right-2 sm:right-6 z-10 p-4 rounded-2xl border shadow-xl backdrop-blur-md text-center space-y-2 transition-transform duration-300 hover:scale-105"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.95)',
          borderColor: 'var(--border)',
        }}
      >
        <span className="text-xs font-bold block" style={{ color: 'var(--text)' }}>
          Interactive Quiz Preview
        </span>

        <div className="flex items-center justify-center gap-2">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shadow-xs"
            style={{ backgroundColor: 'var(--streak-bg)', color: '#B45309' }}
          >
            <Trophy size={18} weight="fill" />
          </div>

          <span
            className="px-2.5 py-1 rounded-full text-xs font-extrabold"
            style={{ backgroundColor: 'var(--xp-bg)', color: 'var(--primary)' }}
          >
            +100 XP
          </span>
        </div>

        <div className="flex items-center justify-center gap-1 text-amber-400">
          <Star size={14} weight="fill" />
          <Star size={14} weight="fill" />
          <Star size={14} weight="fill" />
        </div>
      </div>

      {/* 4. Floating Question Flashcard matching design/Landing page.png */}
      <div
        className="absolute bottom-8 right-4 sm:right-10 z-10 p-5 rounded-2xl border shadow-xl backdrop-blur-md max-w-[260px] space-y-2 transition-transform duration-300 hover:scale-105"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.95)',
          borderColor: 'var(--primary)',
          borderWidth: '2px',
        }}
      >
        <div className="flex items-center justify-between text-[11px] font-bold text-muted" style={{ color: 'var(--text-muted)' }}>
          <span>Flashcard</span>
          <Sparkle size={14} style={{ color: 'var(--primary)' }} />
        </div>

        <p className="text-xs font-extrabold leading-snug" style={{ color: 'var(--text)' }}>
          Question: What is Glycolysis?
        </p>

        <div className="flex items-center justify-end text-muted pt-1" style={{ color: 'var(--text-muted)' }}>
          <ArrowBendDownLeft size={16} />
        </div>
      </div>
    </div>
  )
}
