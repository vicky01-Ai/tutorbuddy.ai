'use client'

import React, { useMemo, useState } from 'react'

export interface ChartDataPoint {
  label: string
  value: number
  value2?: number
  x?: number
  y?: number
}

export interface ChartSpec {
  type: 'bar' | 'pie' | 'line' | 'scatter' | 'comparison'
  title?: string
  xLabel?: string
  yLabel?: string
  seriesLabels?: [string, string?]
  data: ChartDataPoint[]
}

const PALETTE = ['#2366F2', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4']

function parseChartJson(raw: string): ChartSpec | null {
  try {
    const parsed = JSON.parse(raw.trim())
    if (!parsed || !Array.isArray(parsed.data) || parsed.data.length === 0) return null
    const validTypes = ['bar', 'pie', 'line', 'scatter', 'comparison']
    const type = validTypes.includes(parsed.type) ? parsed.type : 'bar'
    return {
      type,
      title: typeof parsed.title === 'string' ? parsed.title : 'Data Visualization',
      xLabel: typeof parsed.xLabel === 'string' ? parsed.xLabel : undefined,
      yLabel: typeof parsed.yLabel === 'string' ? parsed.yLabel : undefined,
      seriesLabels: Array.isArray(parsed.seriesLabels) ? parsed.seriesLabels : undefined,
      data: parsed.data.map((d: Record<string, unknown>, idx: number) => ({
        label: String(d.label ?? `Item ${idx + 1}`),
        value: Number(d.value ?? d.y ?? 0),
        value2: d.value2 !== undefined ? Number(d.value2) : undefined,
        x: d.x !== undefined ? Number(d.x) : idx + 1,
        y: d.y !== undefined ? Number(d.y) : Number(d.value ?? 0),
      })),
    }
  } catch {
    return null
  }
}

export function ChartVisualBlock({ rawJson }: { rawJson: string }) {
  const spec = useMemo(() => parseChartJson(rawJson), [rawJson])
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  if (!spec) {
    return (
      <div
        className="my-3 rounded-xl border p-4 flex items-center justify-center gap-2 text-xs"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)', color: 'var(--text-muted)' }}
      >
        <div className="w-3.5 h-3.5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span>Building chart visualization...</span>
      </div>
    )
  }

  const width = 480
  const height = 220
  const padL = 48
  const padR = 20
  const padT = 20
  const padB = 42
  const plotW = width - padL - padR
  const plotH = height - padT - padB

  const allValues = spec.data.flatMap(d => (d.value2 !== undefined ? [d.value, d.value2] : [d.value]))
  const maxVal = Math.max(1, ...allValues)
  const minVal = Math.min(0, ...allValues)
  const range = Math.max(1, maxVal - minVal)

  const renderChartSvg = () => {
    if (spec.type === 'pie') {
      const total = Math.max(1, spec.data.reduce((s, d) => s + Math.max(0, d.value), 0))
      const cx = 110
      const cy = 105
      const r = 78
      const slices: React.ReactNode[] = []
      let currentAngle = -Math.PI / 2

      spec.data.forEach((d, idx) => {
        const val = Math.max(0, d.value)
        const frac = val / total
        const angle = frac * Math.PI * 2
        const endAngle = currentAngle + angle
        const x1 = cx + r * Math.cos(currentAngle)
        const y1 = cy + r * Math.sin(currentAngle)
        const x2 = cx + r * Math.cos(endAngle)
        const y2 = cy + r * Math.sin(endAngle)
        const largeArc = angle > Math.PI ? 1 : 0
        const pathData =
          spec.data.length === 1
            ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
            : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`

        slices.push(
          <path
            key={idx}
            d={pathData}
            fill={PALETTE[idx % PALETTE.length]}
            opacity={hoveredIdx === null || hoveredIdx === idx ? 0.92 : 0.45}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            className="transition-opacity cursor-pointer"
          />
        )
        currentAngle = endAngle
      })

      return (
        <div className="flex flex-col sm:flex-row items-center gap-4 justify-center p-2">
          <svg viewBox="0 0 220 210" className="w-48 h-44 flex-shrink-0">
            {slices}
          </svg>
          <div className="space-y-1.5 text-xs">
            {spec.data.map((d, idx) => {
              const pct = ((Math.max(0, d.value) / total) * 100).toFixed(1)
              return (
                <div
                  key={idx}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <span
                    className="w-3 h-3 rounded-xs flex-shrink-0"
                    style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                  />
                  <span className="font-medium" style={{ color: 'var(--text)' }}>
                    {d.label}:
                  </span>
                  <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                    {d.value.toLocaleString()} ({pct}%)
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )
    }

    if (spec.type === 'line') {
      const points = spec.data.map((d, i) => {
        const x = padL + (spec.data.length === 1 ? plotW / 2 : (i / (spec.data.length - 1)) * plotW)
        const y = padT + plotH - ((d.value - minVal) / range) * plotH
        return { x, y, ...d }
      })
      const poly = points.map(p => `${p.x},${p.y}`).join(' ')

      return (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-[520px] h-auto">
          {[0, 0.5, 1].map((t, i) => {
            const y = padT + plotH * (1 - t)
            const tickVal = Math.round(minVal + range * t)
            return (
              <g key={i}>
                <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="currentColor" strokeOpacity={0.12} />
                <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill="currentColor" opacity={0.65}>
                  {tickVal}
                </text>
              </g>
            )
          })}
          <polyline fill="none" stroke={PALETTE[0]} strokeWidth="2.5" points={poly} />
          {points.map((p, i) => (
            <g key={i} onMouseEnter={() => setHoveredIdx(i)} onMouseLeave={() => setHoveredIdx(null)}>
              <circle cx={p.x} cy={p.y} r={hoveredIdx === i ? 6 : 4} fill={PALETTE[0]} />
              <text x={p.x} y={padT + plotH + 16} textAnchor="middle" fontSize="9.5" fill="currentColor" opacity={0.75}>
                {p.label.slice(0, 10)}
              </text>
              {hoveredIdx === i && (
                <text x={p.x} y={Math.max(12, p.y - 10)} textAnchor="middle" fontSize="10" fontWeight="bold" fill={PALETTE[0]}>
                  {p.value.toLocaleString()}
                </text>
              )}
            </g>
          ))}
        </svg>
      )
    }

    if (spec.type === 'scatter') {
      const xs = spec.data.map(d => d.x ?? 0)
      const ys = spec.data.map(d => d.y ?? d.value)
      const minX = Math.min(...xs)
      const maxX = Math.max(minX + 1, ...xs)
      const minY = Math.min(0, ...ys)
      const maxY = Math.max(minY + 1, ...ys)

      return (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-[520px] h-auto">
          <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="currentColor" strokeOpacity={0.25} />
          <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="currentColor" strokeOpacity={0.25} />
          {spec.data.map((d, i) => {
            const cx = padL + (((d.x ?? i) - minX) / (maxX - minX)) * plotW
            const cy = padT + plotH - (((d.y ?? d.value) - minY) / (maxY - minY)) * plotH
            return (
              <g key={i} onMouseEnter={() => setHoveredIdx(i)} onMouseLeave={() => setHoveredIdx(null)}>
                <circle cx={cx} cy={cy} r={hoveredIdx === i ? 6.5 : 4.5} fill={PALETTE[i % PALETTE.length]} opacity={0.85} />
                {hoveredIdx === i && (
                  <text x={cx} y={Math.max(12, cy - 10)} textAnchor="middle" fontSize="10" fontWeight="bold" fill="currentColor">
                    {d.label}: ({d.x}, {d.y ?? d.value})
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      )
    }

    // Default: Bar or Comparison Bar Chart
    const hasSecondSeries = spec.data.some(d => d.value2 !== undefined)
    const groupW = plotW / spec.data.length
    const barW = Math.min(44, hasSecondSeries ? groupW * 0.34 : groupW * 0.56)

    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-[520px] h-auto">
        {[0, 0.5, 1].map((t, i) => {
          const y = padT + plotH * (1 - t)
          const tickVal = Math.round(minVal + range * t)
          return (
            <g key={i}>
              <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="currentColor" strokeOpacity={0.12} />
              <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill="currentColor" opacity={0.65}>
                {tickVal}
              </text>
            </g>
          )
        })}

        {spec.data.map((d, i) => {
          const centerX = padL + i * groupW + groupW / 2
          const h1 = Math.max(2, ((d.value - minVal) / range) * plotH)
          const y1 = padT + plotH - h1
          const x1 = hasSecondSeries ? centerX - barW - 2 : centerX - barW / 2

          const h2 = d.value2 !== undefined ? Math.max(2, ((d.value2 - minVal) / range) * plotH) : 0
          const y2 = padT + plotH - h2

          return (
            <g key={i} onMouseEnter={() => setHoveredIdx(i)} onMouseLeave={() => setHoveredIdx(null)}>
              <rect
                x={x1}
                y={y1}
                width={barW}
                height={h1}
                rx={4}
                fill={PALETTE[0]}
                opacity={hoveredIdx === null || hoveredIdx === i ? 0.92 : 0.65}
              />
              <text x={x1 + barW / 2} y={Math.max(12, y1 - 4)} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="currentColor">
                {d.value}
              </text>

              {hasSecondSeries && d.value2 !== undefined && (
                <>
                  <rect
                    x={centerX + 2}
                    y={y2}
                    width={barW}
                    height={h2}
                    rx={4}
                    fill={PALETTE[1]}
                    opacity={hoveredIdx === null || hoveredIdx === i ? 0.92 : 0.65}
                  />
                  <text x={centerX + 2 + barW / 2} y={Math.max(12, y2 - 4)} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="currentColor">
                    {d.value2}
                  </text>
                </>
              )}

              <text x={centerX} y={padT + plotH + 16} textAnchor="middle" fontSize="9.5" fill="currentColor" opacity={0.78}>
                {d.label.slice(0, 12)}
              </text>
            </g>
          )
        })}
      </svg>
    )
  }

  return (
    <div
      className="my-3 rounded-xl overflow-hidden border shadow-xs"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      data-testid="chart-visual-block"
    >
      <div
        className="flex items-center justify-between px-3 py-1.5 border-b text-[11px] font-semibold"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
      >
        <span style={{ color: 'var(--primary)' }}>📊 {spec.title}</span>
        {spec.seriesLabels && spec.seriesLabels.length > 0 && (
          <div className="flex items-center gap-3 text-[10px]">
            <span className="flex items-center gap-1" style={{ color: 'var(--text)' }}>
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: PALETTE[0] }} />
              {spec.seriesLabels[0]}
            </span>
            {spec.seriesLabels[1] && (
              <span className="flex items-center gap-1" style={{ color: 'var(--text)' }}>
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: PALETTE[1] }} />
                {spec.seriesLabels[1]}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="p-3 flex justify-center overflow-x-auto bg-white dark:bg-zinc-900/60" style={{ color: 'var(--text)' }}>
        {renderChartSvg()}
      </div>
    </div>
  )
}
