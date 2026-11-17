'use client'

import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ArrowSquareOut, Copy, Check } from '@phosphor-icons/react'

interface MarkdownMessageProps {
  content: string
  onCitationClick?: (pageNumber: number) => void
}

function renderWithCitations(
  children: React.ReactNode,
  onCitationClick?: (page: number) => void
): React.ReactNode {
  if (typeof children === 'string') {
    const parts = children.split(/(\[(?:p\.|page|p)\s*\d+\])/gi)
    if (parts.length === 1) return children

    return parts.map((part, i) => {
      const match = part.match(/\[(?:p\.|page|p)\s*(\d+)\]/i)
      if (match && onCitationClick) {
        const pageNum = parseInt(match[1], 10)
        return (
          <button
            key={i}
            type="button"
            onClick={() => onCitationClick(pageNum)}
            className="inline-flex items-center gap-0.5 mx-1 px-1.5 py-0.5 rounded-md text-xs font-bold transition-all hover:scale-105 active:scale-95 shadow-xs cursor-pointer align-baseline"
            style={{
              backgroundColor: 'var(--primary-soft)',
              color: 'var(--primary)',
              border: '1px solid var(--primary)',
            }}
            title={`Jump to Page ${pageNum} in document`}
          >
            <span>p. {pageNum}</span>
            <ArrowSquareOut size={11} />
          </button>
        )
      }
      return part
    })
  }

  if (Array.isArray(children)) {
    return children.map((c, i) => (
      <React.Fragment key={i}>
        {renderWithCitations(c, onCitationClick)}
      </React.Fragment>
    ))
  }

  return children
}

function CodeBlock({ children, className }: { children: React.ReactNode; className?: string }) {
  const [copied, setCopied] = useState(false)
  const codeString = String(children).replace(/\n$/, '')
  const language = className ? className.replace('language-', '') : 'text'

  const handleCopy = () => {
    navigator.clipboard.writeText(codeString)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="relative my-3 rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950 text-zinc-100 text-xs shadow-md">
      <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-900 border-b border-zinc-800 text-[11px] font-mono text-zinc-400">
        <span>{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-zinc-800 text-zinc-300 transition-colors cursor-pointer"
          title="Copy code"
        >
          {copied ? <Check size={12} weight="bold" /> : <Copy size={12} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto font-mono text-xs leading-relaxed">
        <code>{children}</code>
      </pre>
    </div>
  )
}

export function MarkdownMessage({ content, onCitationClick }: MarkdownMessageProps) {
  return (
    <div className="prose dark:prose-invert max-w-none text-sm leading-relaxed space-y-2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-base font-bold mt-4 mb-2 border-b pb-1" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>
              {renderWithCitations(children, onCitationClick)}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-sm font-bold mt-3 mb-1.5" style={{ color: 'var(--text)' }}>
              {renderWithCitations(children, onCitationClick)}
            </h2>
          ),
          h3: ({ children }) => {
            const rawText = String(children)
            const isAsaan =
              rawText.includes('Aur asaan bhasha me') ||
              rawText.includes('In Simpler Terms') ||
              rawText.includes('Aasan bhasha')

            const isExtra =
              rawText.includes('Bahar ke gyaan') ||
              rawText.includes('Additional Context') ||
              rawText.includes('General Knowledge')

            if (isAsaan) {
              return (
                <div
                  className="mt-3.5 mb-2 px-3 py-1.5 rounded-xl border flex items-center gap-2 font-bold text-xs"
                  style={{
                    backgroundColor: '#FEF3C7',
                    borderColor: '#FCD34D',
                    color: '#92400E',
                  }}
                >
                  <span className="text-sm">💡</span>
                  <span>{children}</span>
                </div>
              )
            }

            if (isExtra) {
              return (
                <div
                  className="mt-3.5 mb-2 px-3 py-1.5 rounded-xl border flex items-center gap-2 font-bold text-xs"
                  style={{
                    backgroundColor: '#DBEAFE',
                    borderColor: '#93C5FD',
                    color: '#1E40AF',
                  }}
                >
                  <span className="text-sm">🌐</span>
                  <span>{children}</span>
                </div>
              )
            }

            return (
              <h3 className="text-xs font-bold uppercase tracking-wider mt-3 mb-1 text-primary">
                {renderWithCitations(children, onCitationClick)}
              </h3>
            )
          },
          p: ({ children }) => (
            <p className="mb-2.5 last:mb-0 leading-relaxed font-sans" style={{ color: 'var(--text)' }}>
              {renderWithCitations(children, onCitationClick)}
            </p>
          ),
          strong: ({ children }) => (
            <strong className="font-bold" style={{ color: 'var(--text)' }}>
              {renderWithCitations(children, onCitationClick)}
            </strong>
          ),
          ul: ({ children }) => (
            <ul className="list-disc list-inside space-y-1.5 my-2.5 pl-1.5 font-sans" style={{ color: 'var(--text)' }}>
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal list-inside space-y-1.5 my-2.5 pl-1.5 font-sans" style={{ color: 'var(--text)' }}>
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="leading-relaxed">
              {renderWithCitations(children, onCitationClick)}
            </li>
          ),
          blockquote: ({ children }) => (
            <blockquote
              className="border-l-4 pl-3 my-2.5 italic rounded-r-lg py-1 bg-black/5 dark:bg-white/5"
              style={{ borderColor: 'var(--primary)', color: 'var(--text-muted)' }}
            >
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto my-3 rounded-xl border shadow-2xs" style={{ borderColor: 'var(--border)' }}>
              <table className="min-w-full text-xs font-sans border-collapse">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead style={{ backgroundColor: 'var(--surface)' }}>{children}</thead>
          ),
          th: ({ children }) => (
            <th
              className="px-3 py-2 border-b font-bold text-left text-[11px] uppercase tracking-wider"
              style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
            >
              {renderWithCitations(children, onCitationClick)}
            </th>
          ),
          td: ({ children }) => (
            <td
              className="px-3 py-2 border-b text-xs"
              style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
            >
              {renderWithCitations(children, onCitationClick)}
            </td>
          ),
          code: ({ className, children }) => {
            const isInline = !className && typeof children === 'string' && !children.includes('\n')
            if (isInline) {
              return (
                <code
                  className="px-1.5 py-0.5 rounded text-[12px] font-mono font-medium"
                  style={{
                    backgroundColor: 'var(--surface)',
                    color: 'var(--primary)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {children}
                </code>
              )
            }
            return <CodeBlock className={className}>{children}</CodeBlock>
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
