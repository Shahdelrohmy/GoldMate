// Small dependency-free SVG charts for the Admin dashboard. Display only: every number comes from the API.
import type { ReactNode } from 'react'

export type Slice = { label: string; value: number; color: string }

/** Ring chart with the total in the middle and a legend. */
export function DonutChart({ slices, centerLabel }: { slices: Slice[]; centerLabel: string }) {
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  const r = 54
  const circumference = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="donut">
      <svg viewBox="0 0 140 140" role="img" aria-label={centerLabel}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--color-border)" strokeWidth="18" />
        {total > 0
          ? slices
              .filter((s) => s.value > 0)
              .map((s) => {
                const length = (s.value / total) * circumference
                const circle = (
                  <circle
                    key={s.label}
                    cx="70"
                    cy="70"
                    r={r}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="18"
                    strokeDasharray={`${length} ${circumference - length}`}
                    strokeDashoffset={-offset}
                    transform="rotate(-90 70 70)"
                  />
                )
                offset += length
                return circle
              })
          : null}
        <text x="70" y="68" textAnchor="middle" className="donut-total">
          {total}
        </text>
        <text x="70" y="86" textAnchor="middle" className="donut-caption">
          {centerLabel}
        </text>
      </svg>
      <ul className="legend">
        {slices.map((s) => (
          <li key={s.label}>
            <span className="dot" style={{ background: s.color }} />
            {s.label}
            <strong>{s.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

export type Bar = { label: string; value: number }

/** Vertical bars (for example registrations per day). */
export function ColumnChart({ bars, color = 'var(--color-gold)' }: { bars: Bar[]; color?: string }) {
  const width = 600
  const height = 180
  const pad = { top: 16, bottom: 28, side: 8 }
  const max = Math.max(1, ...bars.map((b) => b.value))
  const slot = (width - pad.side * 2) / Math.max(1, bars.length)
  const barWidth = Math.min(28, slot * 0.6)
  const innerHeight = height - pad.top - pad.bottom
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart" role="img">
      <line x1={pad.side} x2={width - pad.side} y1={height - pad.bottom} y2={height - pad.bottom} stroke="var(--color-border)" />
      {bars.map((b, i) => {
        const h = (b.value / max) * innerHeight
        const x = pad.side + i * slot + (slot - barWidth) / 2
        return (
          <g key={b.label + i}>
            <rect x={x} y={height - pad.bottom - h} width={barWidth} height={Math.max(h, b.value > 0 ? 2 : 0)} rx="3" fill={color} />
            {b.value > 0 ? (
              <text x={x + barWidth / 2} y={height - pad.bottom - h - 4} textAnchor="middle" className="chart-value">
                {b.value}
              </text>
            ) : null}
            {i % Math.ceil(bars.length / 7) === 0 ? (
              <text x={x + barWidth / 2} y={height - 10} textAnchor="middle" className="chart-label">
                {b.label}
              </text>
            ) : null}
          </g>
        )
      })}
    </svg>
  )
}

/** Horizontal bars with a label on the left (for example approved shops by premium type). */
export function HorizontalBars({ bars }: { bars: Bar[] }) {
  const max = Math.max(1, ...bars.map((b) => b.value))
  return (
    <div className="hbars">
      {bars.map((b) => (
        <div key={b.label} className="hbar">
          <span className="hbar-label">{b.label}</span>
          <span className="hbar-track">
            <span className="hbar-fill" style={{ width: `${(b.value / max) * 100}%` }} />
          </span>
          <strong>{b.value}</strong>
        </div>
      ))}
    </div>
  )
}

export type Point = { label: string; value: number }

/** Line with a soft area below it. `format` turns a value into the text for the axis. */
export function LineChart({ points, format }: { points: Point[]; format: (value: number) => string }): ReactNode {
  const width = 600
  const height = 200
  const pad = { top: 12, bottom: 28, left: 8, right: 8 }
  if (points.length < 2) return null
  const values = points.map((p) => p.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const x = (i: number) => pad.left + (i / (points.length - 1)) * (width - pad.left - pad.right)
  const y = (v: number) => pad.top + (1 - (v - min) / span) * (height - pad.top - pad.bottom)
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1)},${height - pad.bottom} L${x(0)},${height - pad.bottom} Z`
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart" role="img">
      <path d={area} fill="var(--color-gold)" opacity="0.14" />
      <path d={line} fill="none" stroke="var(--color-gold)" strokeWidth="2.5" strokeLinejoin="round" />
      <text x={pad.left} y={pad.top + 10} className="chart-label">
        {format(max)}
      </text>
      <text x={pad.left} y={height - pad.bottom - 4} className="chart-label">
        {format(min)}
      </text>
      <text x={pad.left} y={height - 8} className="chart-label">
        {points[0].label}
      </text>
      <text x={width - pad.right} y={height - 8} textAnchor="end" className="chart-label">
        {points[points.length - 1].label}
      </text>
    </svg>
  )
}
