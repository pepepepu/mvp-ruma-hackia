import { useRef, useState } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { numeric, t } from '../../theme/tokens'
import { clamp, useWidth } from './geometry'

export type ScatterTone = 'accent' | 'accentSoft' | 'ink' | 'muted' | 'soft'
const FILL: Record<ScatterTone, string> = {
  accent: 'var(--accent)',
  accentSoft: 'color-mix(in srgb, var(--accent) 45%, var(--surface))',
  ink: 'var(--ink)',
  muted: 'var(--subtle)',
  soft: 'var(--line)',
}

const Root = styled.div`
  position: relative;
  svg { display: block; overflow: visible; }
  .axis { font-size: 11.5px; fill: ${t.c.muted}; ${numeric} }
  .title { font-size: 11.5px; font-weight: 600; fill: ${t.c.text2}; }
  .zone { font-size: 11px; font-weight: 600; fill: ${t.c.subtle}; letter-spacing: 0.02em; }
  .sq { cursor: pointer; transition: opacity 0.2s ease; }
  .tip {
    position: absolute;
    z-index: 2;
    translate: -50% calc(-100% - 12px);
    padding: 8px 12px;
    border-radius: 14px;
    background: ${t.c.ink};
    color: ${t.c.onInk};
    font-size: 12px;
    font-weight: 600;
    line-height: 1.35;
    white-space: nowrap;
    pointer-events: none;
    ${numeric}
  }
  .tip small { display: block; font-weight: 500; opacity: 0.7; }
`

export interface ScatterPoint {
  key: string
  x: number
  y: number
  tone: ScatterTone
  label: string
  detail?: string
  /** Desenha maior, por cima dos outros (ex.: o seu poço). */
  focus?: boolean
}

export interface SquareScatterProps {
  points: ScatterPoint[]
  x: { min: number; max: number; format: (n: number) => string; label: string; ticks?: number[] }
  y: { min: number; max: number; format: (n: number) => string; label: string; ticks?: number[] }
  /** Linhas de referência tracejadas. */
  refX?: number
  refY?: number
  /** Linha y = x (ex.: "sem mudança"). */
  diagonal?: boolean
  /** Linha de tendência (mínimos quadrados) tracejada. */
  trend?: boolean
  /** Rótulos discretos nos cantos: [sup. esq., sup. dir., inf. esq., inf. dir.]. */
  zones?: [string?, string?, string?, string?]
  height?: number
  onSelect?: (key: string) => void
  'aria-label'?: string
}

const range = (min: number, max: number, n = 4) => Array.from({ length: n + 1 }, (_, i) => min + ((max - min) * i) / n)

/**
 * Dispersão em quadradinhos: cada quadrado é um item, a cor é o grupo. Linhas tracejadas
 * dividem o plano em zonas; passe o mouse para ver o item e clique para abrir.
 */
export function SquareScatter({ points, x, y, refX, refY, diagonal, trend, zones, height = 340, onSelect, 'aria-label': aria }: SquareScatterProps) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useWidth(ref, 640)
  const [hover, setHover] = useState<ScatterPoint | null>(null)
  const left = 66
  const right = 14
  const top = 14
  const bottom = 44
  const W = width - left - right
  const H = height - top - bottom
  const px = (v: number) => left + ((clamp(v, x.min, x.max) - x.min) / (x.max - x.min || 1)) * W
  const py = (v: number) => top + (1 - (clamp(v, y.min, y.max) - y.min) / (y.max - y.min || 1)) * H
  const xt = x.ticks ?? range(x.min, x.max)
  const yt = y.ticks ?? range(y.min, y.max)

  let fit: [number, number] | null = null
  if (trend && points.length > 2) {
    const n = points.length
    const mx = points.reduce((s, p) => s + p.x, 0) / n
    const my = points.reduce((s, p) => s + p.y, 0) / n
    const sxx = points.reduce((s, p) => s + (p.x - mx) ** 2, 0)
    const sxy = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0)
    const b = sxx ? sxy / sxx : 0
    fit = [b, my - b * mx]
  }
  const ordered = [...points].sort((a, b) => Number(!!a.focus) - Number(!!b.focus))

  useGSAP(
    () => {
      if (prefersReducedMotion() || !ref.current) return
      gsap.fromTo(ref.current.querySelectorAll('.sq'), { scale: 0, transformOrigin: 'center', transformBox: 'fill-box' }, { scale: 1, duration: 0.45, ease: 'back.out(2.2)', stagger: { each: 0.006, from: 'random' } })
      gsap.fromTo(ref.current.querySelectorAll('.guide'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8, delay: 0.3 })
    },
    { scope: ref, dependencies: [points.length] },
  )

  return (
    <Root ref={ref} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label={aria ?? 'Dispersão'}>
        {yt.map((v) => (
          <g key={'y' + v}>
            <line x1={left} x2={width - right} y1={py(v)} y2={py(v)} stroke="var(--line-soft)" />
            <text className="axis" x={left - 10} y={py(v) + 4} textAnchor="end">{y.format(v)}</text>
          </g>
        ))}
        {xt.map((v) => <text key={'x' + v} className="axis" x={px(v)} y={height - 24} textAnchor="middle">{x.format(v)}</text>)}
        <text className="title" x={left + W} y={height - 4} textAnchor="end">{x.label} →</text>
        <text className="title" x={12} y={top - 2} transform={`rotate(-90 12 ${top - 2})`} textAnchor="end">{y.label} →</text>
        {zones && (
          <g className="guide">
            {zones[0] && <text className="zone" x={left + 10} y={top + 16}>{zones[0]}</text>}
            {zones[1] && <text className="zone" x={left + W - 10} y={top + 16} textAnchor="end">{zones[1]}</text>}
            {zones[2] && <text className="zone" x={left + 10} y={top + H - 10}>{zones[2]}</text>}
            {zones[3] && <text className="zone" x={left + W - 10} y={top + H - 10} textAnchor="end">{zones[3]}</text>}
          </g>
        )}
        <g className="guide" stroke="var(--text2)" strokeDasharray="4 5" strokeWidth="1.2" opacity="0.7">
          {refX !== undefined && <line x1={px(refX)} x2={px(refX)} y1={top} y2={top + H} />}
          {refY !== undefined && <line x1={left} x2={left + W} y1={py(refY)} y2={py(refY)} />}
          {diagonal && <line x1={px(Math.max(x.min, y.min))} y1={py(Math.max(x.min, y.min))} x2={px(Math.min(x.max, y.max))} y2={py(Math.min(x.max, y.max))} />}
          {fit && <line x1={px(x.min)} y1={py(fit[0] * x.min + fit[1])} x2={px(x.max)} y2={py(fit[0] * x.max + fit[1])} />}
        </g>
        {ordered.map((p) => {
          const s = p.focus ? 14 : 9
          const dim = hover && hover.key !== p.key
          return (
            <rect
              key={p.key}
              className="sq"
              x={px(p.x) - s / 2}
              y={py(p.y) - s / 2}
              width={s}
              height={s}
              rx={p.focus ? 4 : 2.5}
              fill={FILL[p.tone]}
              stroke={p.focus ? 'var(--surface)' : undefined}
              strokeWidth={p.focus ? 2.5 : undefined}
              style={{ opacity: dim ? 0.35 : 1 }}
              onMouseEnter={() => setHover(p)}
              onClick={() => onSelect?.(p.key)}
            />
          )
        })}
      </svg>
      {hover && (
        <span className="tip" style={{ left: px(hover.x), top: py(hover.y) }}>
          {hover.label}
          {hover.detail && <small>{hover.detail}</small>}
        </span>
      )}
    </Root>
  )
}
