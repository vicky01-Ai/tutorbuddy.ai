'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  House,
  FileText,
  ChatCircle,
  Trophy,
  Cards,
  Wrench,
  NotePencil,
  Moon,
  Sun,
} from '@phosphor-icons/react'
import { OwlLogo } from '@/components/ui/OwlLogo'
import { useTheme } from '@/components/providers/ThemeProvider'

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: House },
  { href: '/documents', label: 'My Documents', icon: FileText },
  { href: '/chat', label: 'Chat & Explanations', icon: ChatCircle },
  { href: '/quiz', label: 'Quiz Arena', icon: Trophy },
  { href: '/flashcards', label: 'Flashcards', icon: Cards },
  { href: '/study-tools', label: 'Study Tools', icon: Wrench },
  { href: '/notes', label: 'Personal Notes & Highlights', icon: NotePencil },
]

export function Sidebar() {
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()

  return (
    <aside
      className="fixed left-0 top-0 h-screen w-64 flex flex-col z-30"
      style={{ backgroundColor: 'var(--bg-sidebar)', borderRight: '1px solid var(--border)' }}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5 border-b" style={{ borderColor: 'var(--border)' }}>
        <OwlLogo className="w-9 h-9" style={{ color: 'var(--primary)' } as React.CSSProperties} />
        <span className="text-lg font-semibold" style={{ color: 'var(--text)' }}>
          TutorBuddy AI
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150"
              style={{
                backgroundColor: isActive ? 'var(--primary)' : 'transparent',
                color: isActive ? '#fff' : 'var(--text-muted)',
              }}
            >
              {isActive ? (
                <Icon size={20} weight="fill" />
              ) : (
                <Icon size={20} weight="regular" />
              )}
              <span>{label}</span>
            </Link>
          )
        })}
      </nav>

      {/* Dark mode toggle */}
      <div className="px-5 py-4 border-t" style={{ borderColor: 'var(--border)' }}>
        <button
          onClick={toggleTheme}
          aria-label="Toggle dark mode"
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all"
          style={{ color: 'var(--text-muted)' }}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
      </div>
    </aside>
  )
}
