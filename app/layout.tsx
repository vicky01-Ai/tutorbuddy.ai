import type { Metadata } from 'next'
import 'katex/dist/katex.min.css'
import './globals.css'
import { ThemeProvider } from '@/components/providers/ThemeProvider'

export const metadata: Metadata = {
  title: 'TutorBuddy AI — Your AI Study Partner',
  description: 'Upload your documents and let AI teach you, quiz you, and build flashcards from your own materials.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
