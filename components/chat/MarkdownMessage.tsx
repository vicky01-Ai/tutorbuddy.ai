'use client'

import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import {
  ArrowSquareOut,
  Copy,
  Check,
  CaretDown,
  CaretRight,
  Info,
  Lightbulb,
  Warning,
  X,
} from '@phosphor-icons/react'
import { MermaidDiagram } from './MermaidDiagram'
import { ChartVisualBlock } from './ChartVisualBlock'

interface MarkdownMessageProps {
  content: string
  onCitationClick?: (pageNumber: number) => void
}

function extractNodeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractNodeText).join('')
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractNodeText(node.props.children)
  }
  return ''
}

/**
 * Converts LaTeX \[ ... \] and \( ... \) blocks outside fenced/inline code spans
 * into $$ ... $$ and $ ... $ for reliable KaTeX rendering with remark-math.
 */
export function normalizeMathDelimiters(markdown: string): string {
  const parts = markdown.split(/(```[\s\S]*?```|`[^`\n]+`)/g)
  return parts
    .map((segment, index) => {
      // Odd indices are code blocks or inline code — keep untouched
      if (index % 2 === 1) return segment
      return segment
        .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner) => `$$\n${inner.trim()}\n$$`)
        .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner) => `$${inner.trim()}$`)
    })
    .join('')
}

function isSafeMediaUrl(url?: string): boolean {
  if (!url) return false
  const trimmed = url.trim().toLowerCase()
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
  )
}

function isSafeLinkUrl(url?: string): boolean {
  if (!url) return false
  const trimmed = url.trim().toLowerCase()
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('mailto:')
  )
}

function renderWithCitations(
  children: React.ReactNode,
  onCitationClick?: (page: number) => void
): React.ReactNode {
  if (typeof children === 'string') {
    const parts = children.split(/(\[(?:p\.|pages?|p)\s*[\d,\s(?:p\.)?(?:pages?)?]+\])/gi)
    if (parts.length === 1) return children

    return parts.map((part, i) => {
      const match = part.match(/^\[(?:p\.|pages?|p)\s*([\d,\s(?:p\.)?(?:pages?)?]+)\]$/i)
      if (match && onCitationClick) {
        const nums = match[1].match(/\d+/g)
        if (nums && nums.length > 0) {
          return (
            <span key={i} className="inline-flex items-center flex-wrap gap-1 mx-0.5 align-baseline">
              {nums.map((n, j) => {
                const pageNum = parseInt(n, 10)
                if (isNaN(pageNum) || pageNum <= 0) return null
                return (
                  <button
                    key={`${i}-${j}`}
                    type="button"
                    onClick={() => onCitationClick(pageNum)}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[0.85em] font-bold transition-all hover:scale-105 active:scale-95 shadow-xs cursor-pointer align-baseline"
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
              })}
            </span>
          )
        }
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
  const codeString = extractNodeText(children).replace(/\n$/, '')
  const langMatch = className?.match(/language-([a-z0-9_+-]+)/i)
  const language = langMatch ? langMatch[1].toLowerCase() : 'text'

  if (language === 'mermaid') {
    return <MermaidDiagram code={codeString} />
  }

  if (language === 'chart') {
    return <ChartVisualBlock rawJson={codeString} />
  }

  const handleCopy = () => {
    navigator.clipboard?.writeText(codeString)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div
      data-testid="syntax-code-block"
      className="relative my-3 rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950 text-zinc-100 text-[0.88em] shadow-md"
    >
      <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-900 border-b border-zinc-800 text-[0.85em] font-mono text-zinc-400">
        <span className="uppercase tracking-wider text-[10px] font-semibold text-zinc-300">
          {language}
        </span>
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
      <pre className="code-block-pre p-3.5 overflow-x-auto font-mono text-[0.95em] leading-relaxed">
        <code className={className}>{children}</code>
      </pre>
    </div>
  )
}

function InteractiveCheckbox({ checked }: { checked?: boolean }) {
  const [isChecked, setIsChecked] = useState(Boolean(checked))
  return (
    <input
      type="checkbox"
      checked={isChecked}
      onChange={() => setIsChecked(prev => !prev)}
      className="mr-2 align-middle rounded border cursor-pointer accent-blue-600"
      aria-label="Study task item"
    />
  )
}

function MarkdownImageCard({ src, alt }: { src?: string; alt?: string }) {
  const [expanded, setExpanded] = useState(false)
  if (!isSafeMediaUrl(src)) return null

  return (
    <>
      <span
        data-testid="markdown-image-card"
        className="my-3 inline-block max-w-full rounded-xl overflow-hidden border shadow-xs align-middle"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt || 'Visual learning aid'}
          onClick={() => setExpanded(true)}
          className="block max-h-72 w-auto max-w-full object-contain cursor-zoom-in bg-white/80 dark:bg-zinc-900"
        />
        {alt && (
          <span
            className="block px-3 py-1.5 text-[11px] font-medium border-t"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            {alt}
          </span>
        )}
      </span>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/75 backdrop-blur-xs"
          onClick={() => setExpanded(false)}
        >
          <div className="relative max-w-4xl max-h-[88vh]" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Close expanded image"
              className="absolute -top-3 -right-3 p-1.5 rounded-full bg-zinc-900 text-white shadow-lg cursor-pointer"
            >
              <X size={16} />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt || 'Visual preview'}
              className="max-h-[84vh] max-w-full rounded-xl shadow-2xl object-contain bg-white"
            />
          </div>
        </div>
      )}
    </>
  )
}

function ExpandableAnswer({
  title,
  body,
  onCitationClick,
}: {
  title: string
  body: string
  onCitationClick?: (page: number) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <div
      className="my-2.5 rounded-xl border overflow-hidden"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
    >
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-2 px-3 py-2 text-[0.9em] font-bold text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        style={{ color: 'var(--primary)' }}
      >
        {open ? <CaretDown size={14} weight="bold" /> : <CaretRight size={14} weight="bold" />}
        <span>{title}</span>
      </button>
      {open && (
        <div className="px-3 pb-3 pt-1 border-t text-[0.92em]" style={{ borderColor: 'var(--border)' }}>
          <MarkdownChunk content={body} onCitationClick={onCitationClick} />
        </div>
      )}
    </div>
  )
}

function CalloutBlock({ children }: { children: React.ReactNode }) {
  const raw = extractNodeText(children).trim()
  const match = raw.match(/^\[!(TIP|NOTE|IMPORTANT|WARNING)\]\s*/i)

  if (!match) {
    return (
      <blockquote
        className="border-l-4 pl-3 my-2.5 italic rounded-r-lg py-1 bg-black/5 dark:bg-white/5"
        style={{ borderColor: 'var(--primary)', color: 'var(--text-muted)' }}
      >
        {children}
      </blockquote>
    )
  }

  const kind = match[1].toUpperCase()
  const cleanedText = raw.replace(/^\[!(TIP|NOTE|IMPORTANT|WARNING)\]\s*/i, '')

  const palette =
    kind === 'TIP'
      ? { bg: '#ECFDF5', border: '#6EE7B7', text: '#065F46', icon: <Lightbulb size={15} weight="fill" /> }
      : kind === 'WARNING'
        ? { bg: '#FEF3C7', border: '#FCD34D', text: '#92400E', icon: <Warning size={15} weight="fill" /> }
        : { bg: '#EFF6FF', border: '#93C5FD', text: '#1E40AF', icon: <Info size={15} weight="fill" /> }

  return (
    <div
      data-testid={`callout-${kind.toLowerCase()}`}
      className="my-2.5 rounded-xl border p-3 text-[0.92em]"
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.border,
        color: palette.text,
      }}
    >
      <div className="flex items-center gap-1.5 font-bold text-xs mb-1">
        {palette.icon}
        <span>{kind}</span>
      </div>
      <div className="leading-relaxed">{cleanedText}</div>
    </div>
  )
}

function MarkdownChunk({ content, onCitationClick }: MarkdownMessageProps) {
  const normalizedContent = normalizeMathDelimiters(content)

  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[
        [
          rehypeHighlight,
          {
            detect: true,
            plainText: ['mermaid', 'chart', 'text', 'plaintext'],
          },
        ],
        [
          rehypeKatex,
          {
            strict: false,
            throwOnError: false,
          },
        ],
      ]}
      components={{
        h1: ({ children }) => (
          <h1
            className="text-[1.18em] font-bold mt-4 mb-2 border-b pb-1"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            {renderWithCitations(children, onCitationClick)}
          </h1>
        ),
        h2: ({ children }) => (
          <h2 className="text-[1.06em] font-bold mt-3 mb-1.5" style={{ color: 'var(--text)' }}>
            {renderWithCitations(children, onCitationClick)}
          </h2>
        ),
        h3: ({ children }) => {
          const rawText = extractNodeText(children)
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
                className="mt-3.5 mb-2 px-3 py-1.5 rounded-xl border flex items-center gap-2 font-bold text-[0.9em]"
                style={{
                  backgroundColor: '#FEF3C7',
                  borderColor: '#FCD34D',
                  color: '#92400E',
                }}
              >
                <span className="text-[1.05em]">💡</span>
                <span>{children}</span>
              </div>
            )
          }

          if (isExtra) {
            return (
              <div
                className="mt-3.5 mb-2 px-3 py-1.5 rounded-xl border flex items-center gap-2 font-bold text-[0.9em]"
                style={{
                  backgroundColor: '#DBEAFE',
                  borderColor: '#93C5FD',
                  color: '#1E40AF',
                }}
              >
                <span className="text-[1.05em]">🌐</span>
                <span>{children}</span>
              </div>
            )
          }

          return (
            <h3 className="text-[0.9em] font-bold uppercase tracking-wider mt-3 mb-1 text-primary">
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
        input: ({ type, checked }) => {
          if (type === 'checkbox') {
            return <InteractiveCheckbox checked={checked} />
          }
          return null
        },
        blockquote: ({ children }) => <CalloutBlock>{children}</CalloutBlock>,
        a: ({ href, children }) => {
          if (!isSafeLinkUrl(href)) {
            return <span>{children}</span>
          }
          const isExternal = href?.startsWith('http')
          return (
            <a
              href={href}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
              className="underline font-medium hover:opacity-80"
              style={{ color: 'var(--primary)' }}
            >
              {children}
            </a>
          )
        },
        img: ({ src, alt }) => (
          <MarkdownImageCard
            src={typeof src === 'string' ? src : undefined}
            alt={typeof alt === 'string' ? alt : undefined}
          />
        ),
        table: ({ children }) => (
          <div className="overflow-x-auto my-3 rounded-xl border shadow-2xs" style={{ borderColor: 'var(--border)' }}>
            <table className="min-w-full text-[0.88em] font-sans border-collapse">
              {children}
            </table>
          </div>
        ),
        thead: ({ children }) => (
          <thead style={{ backgroundColor: 'var(--surface)' }}>{children}</thead>
        ),
        th: ({ children }) => (
          <th
            className="px-3 py-2 border-b font-bold text-left text-[0.9em] uppercase tracking-wider"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            {renderWithCitations(children, onCitationClick)}
          </th>
        ),
        td: ({ children }) => (
          <td
            className="px-3 py-2 border-b text-[1em]"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            {renderWithCitations(children, onCitationClick)}
          </td>
        ),
        pre: ({ children }) => <>{children}</>,
        code: ({ className, children }) => {
          const textValue = extractNodeText(children)
          const isInline = !className && !textValue.includes('\n')
          if (isInline) {
            return (
              <code
                className="px-1.5 py-0.5 rounded text-[0.88em] font-mono font-medium"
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
      {normalizedContent}
    </ReactMarkdown>
  )
}

export function MarkdownMessage({ content, onCitationClick }: MarkdownMessageProps) {
  // Safely extract <details><summary>...</summary>...</details> blocks into interactive accordions without enabling raw HTML
  const segments = content.split(/(<details>[\s\S]*?<\/details>)/gi)

  return (
    <div className="prose dark:prose-invert max-w-none text-[1em] leading-relaxed space-y-2">
      {segments.map((seg, idx) => {
        const detailsMatch = seg.match(/^<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>$/i)
        if (detailsMatch) {
          return (
            <ExpandableAnswer
              key={idx}
              title={detailsMatch[1].trim() || 'Show Answer & Explanation'}
              body={detailsMatch[2].trim()}
              onCitationClick={onCitationClick}
            />
          )
        }
        if (!seg.trim()) return null
        return <MarkdownChunk key={idx} content={seg} onCitationClick={onCitationClick} />
      })}
    </div>
  )
}
