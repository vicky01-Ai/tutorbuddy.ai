'use client'

import React, { useEffect, useId, useRef, useState } from 'react'
import {
  Code,
  Eye,
  Copy,
  Check,
  ArrowsOutSimple,
  X,
  MagnifyingGlassPlus,
  MagnifyingGlassMinus,
  DownloadSimple,
} from '@phosphor-icons/react'

interface MermaidDiagramProps {
  code: string
}

/**
 * Normalizes common LLM Mermaid syntax quirks (smart quotes, HTML tags,
 * unquoted parentheses/colons/slashes in node labels) before rendering.
 */
export function normalizeMermaidSyntax(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^```mermaid\s*/i, '')
    .replace(/```$/i, '')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .trim()

  if (/^(flowchart|graph)\b/i.test(cleaned)) {
    return cleaned
      .replace(/(\b[A-Za-z0-9_-]+)\[([^\]"\n]+)\]/g, (_m, id, label) => {
        if (/[():/&%$#,]/.test(label)) {
          const cleanLabel = label.replace(/"/g, "'").trim()
          return `${id}["${cleanLabel}"]`
        }
        return `${id}[${label}]`
      })
      .replace(/(\b[A-Za-z0-9_-]+)\{([^}"\n]+)\}/g, (_m, id, label) => {
        if (/[():/&%$#,]/.test(label)) {
          const cleanLabel = label.replace(/"/g, "'").trim()
          return `${id}{"${cleanLabel}"}`
        }
        return `${id}{${label}}`
      })
  }

  return cleaned
}

function repairMermaidAggressively(raw: string): string {
  const normalized = normalizeMermaidSyntax(raw)
  return normalized
    .split('\n')
    .map(line => line.replace(/;+\s*$/, '').trimEnd())
    .filter(line => line.trim().length > 0)
    .join('\n')
}

export function MermaidDiagram({ code }: MermaidDiagramProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [svgHtml, setSvgHtml] = useState<string | null>(null)
  const [renderFailed, setRenderFailed] = useState(false)
  const [showSource, setShowSource] = useState(false)
  const [copied, setCopied] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [diagramZoom, setDiagramZoom] = useState<number>(100)
  const renderCountRef = useRef(0)

  useEffect(() => {
    let cancelled = false
    const trimmed = code.trim()
    if (!trimmed) return

    const timer = setTimeout(async () => {
      try {
        const mermaidMod = await import('mermaid')
        const mermaid = mermaidMod.default
        const isDark =
          typeof document !== 'undefined' &&
          document.documentElement.classList.contains('dark')

        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: isDark ? 'dark' : 'default',
          flowchart: { useMaxWidth: true, htmlLabels: false, curve: 'basis' },
        })

        const primaryAttempt = normalizeMermaidSyntax(trimmed)
        let renderedSvg: string | null = null

        try {
          const uniqueId = `tb-mermaid-${reactId}-${++renderCountRef.current}`
          const res = await mermaid.render(uniqueId, primaryAttempt)
          renderedSvg = res.svg
        } catch {
          const fallbackAttempt = repairMermaidAggressively(trimmed)
          if (fallbackAttempt && fallbackAttempt !== primaryAttempt) {
            const retryId = `tb-mermaid-retry-${reactId}-${++renderCountRef.current}`
            const retryRes = await mermaid.render(retryId, fallbackAttempt)
            renderedSvg = retryRes.svg
          }
        }

        if (!cancelled && renderedSvg) {
          setSvgHtml(renderedSvg)
          setRenderFailed(false)
        } else if (!cancelled && !svgHtml) {
          setRenderFailed(true)
        }
      } catch {
        if (!cancelled && !svgHtml) {
          setRenderFailed(true)
        }
      }
    }, 280)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [code, reactId, svgHtml])

  const handleCopy = () => {
    navigator.clipboard?.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const handleDownloadSvg = () => {
    if (!svgHtml) return
    const blob = new Blob([svgHtml], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `tutorbuddy-diagram-${reactId}.svg`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <div
        data-testid="mermaid-diagram-block"
        className="my-3 rounded-xl overflow-hidden border shadow-xs"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        <div
          className="flex items-center justify-between px-3 py-1.5 border-b text-[11px] font-semibold gap-2 flex-wrap"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
        >
          <span className="flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
            <span>🧩 Interactive Flowchart / Diagram</span>
          </span>

          <div className="flex items-center gap-1 flex-wrap">
            {svgHtml && !showSource && (
              <>
                <button
                  type="button"
                  onClick={() => setDiagramZoom(z => Math.max(60, z - 20))}
                  className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title="Zoom out diagram"
                  aria-label="Zoom out diagram"
                >
                  <MagnifyingGlassMinus size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setDiagramZoom(100)}
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title="Reset diagram zoom"
                >
                  {diagramZoom}%
                </button>
                <button
                  type="button"
                  onClick={() => setDiagramZoom(z => Math.min(200, z + 20))}
                  className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title="Zoom in diagram"
                  aria-label="Zoom in diagram"
                >
                  <MagnifyingGlassPlus size={12} />
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title="Download SVG"
                  aria-label="Download diagram SVG"
                >
                  <DownloadSimple size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsExpanded(true)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title="Expand diagram"
                >
                  <ArrowsOutSimple size={12} />
                  <span>Expand</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowSource(s => !s)}
              className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              {showSource ? <Eye size={12} /> : <Code size={12} />}
              <span>{showSource ? 'Diagram' : 'Code'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              {copied ? <Check size={12} weight="bold" /> : <Copy size={12} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        {showSource ? (
          <pre className="p-3 overflow-x-auto font-mono text-xs leading-relaxed bg-zinc-950 text-zinc-100">
            <code>{code}</code>
          </pre>
        ) : svgHtml ? (
          <div
            className="p-4 overflow-auto flex justify-center bg-white dark:bg-zinc-900/60 max-h-[420px]"
            data-testid="mermaid-svg-container"
          >
            <div
              className="chat-mermaid-zoom transition-transform origin-top"
              style={{ transform: `scale(${diagramZoom / 100})` }}
              dangerouslySetInnerHTML={{ __html: svgHtml }}
            />
          </div>
        ) : renderFailed ? (
          <div
            data-testid="mermaid-render-fallback"
            className="p-4 flex flex-col items-center justify-center gap-1.5 text-xs text-center"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="font-semibold" style={{ color: 'var(--text)' }}>
              Diagram preview could not be compiled cleanly.
            </span>
            <span>Click &ldquo;Code&rdquo; above if you want to inspect the diagram definition.</span>
          </div>
        ) : (
          <div className="p-6 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            <div className="w-3.5 h-3.5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            <span>Rendering interactive diagram...</span>
          </div>
        )}
      </div>

      {isExpanded && svgHtml && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/70 backdrop-blur-xs"
          onClick={() => setIsExpanded(false)}
        >
          <div
            className="relative max-w-5xl w-full max-h-[88vh] overflow-auto rounded-2xl p-6 bg-white dark:bg-zinc-900 shadow-2xl border"
            style={{ borderColor: 'var(--border)' }}
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              className="absolute top-3 right-3 p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Close expanded diagram"
              style={{ color: 'var(--text)' }}
            >
              <X size={18} />
            </button>
            <div
              className="flex justify-center pt-4"
              dangerouslySetInnerHTML={{ __html: svgHtml }}
            />
          </div>
        </div>
      )}
    </>
  )
}
