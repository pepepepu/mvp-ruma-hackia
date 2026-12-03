import { useRef, useState, type ReactNode } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { numeric, t } from '../../theme/tokens'
import { useWidth } from './geometry'

export type ArcTone = 'accent' | 'ink' | 'muted' | 'soft'
const FILL: Record<ArcTone, string> = { accent: 'var(--accent)', ink: 'var(--ink)', muted: 'var(--subtle)', soft: 'var(--line)' }

const Root = styled.div`
  position: relative;
  svg { display: block; margin: 0 auto; overflow: visible; }
  .seg { cursor: pointer; transition: opacity 0.25s ease; }
  .center { position: absolute; left: 50%; bottom: 4px; translate: -50% 0; width: 38%; text-align: center; pointer-events: none; }
  .center span { font-size: 11.5px !important; line-height: 1.3; }
  .center small { display: block; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: ${t.c.muted}; }
  .center b { display: block; margin-top: 4px; font-size: 26px; font-weight: 500; letter-spacing: -0.045em; line-height: 1; color: ${t.c.text}; ${numeric} }
  .center span { display: block; margin-top: 5px; font-size: 12.5px; color: ${t.c.muted}; }
`

export interface ArcSegment {
  key: string
  label: string
  value: number
  tone: ArcTone
  /** Texto do centro quando o segmento está em foco. */
  display?: string
}

const polar = (cx: number, cy: number, r: number, a: number) => [cx + r * Math.cos(a), cy - r * Math.sin(a)] as const

function sector(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  const [x0, y0] = polar(cx, cy, r1, a0)
  const [x1, y1] = polar(cx, cy, r1, a1)
  const [x2, y2] = polar(cx, cy, r0, a1)
  const [x3, y3] = polar(cx, cy, r0, a0)
  const large = a0 - a1 > Math.PI ? 1 : 0
  return `M${x0},${y0}A${r1},${r1} 0 ${large} 1 ${x1},${y1}L${x2},${y2}A${r0},${r0} 0 ${large} 0 ${x3},${y3}Z`
}

/**
 * Meia-lua em camadas: cada fatia é um grupo, do mais urgente (à esquerda) ao menos urgente.
 * A fatia em foco cresce para fora; o centro mostra o número dela.
 */
export function ArcGauge({ segments, label, value, caption }: { segments: ArcSegment[]; label: string; value: ReactNode; caption?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const width = Math.min(useWidth(ref, 420), 460)
  const [focus, setFocus] = useState<string | null>(null)
  const total = segments.reduce((s, x) => s + x.value, 0) || 1
  const cx = width / 2
  const R = width / 2 - 8
  const cy = R + 8
  const gap = 0.012
  let a = Math.PI
  const arcs = segments.map((s) => {
    const sweep = (s.value / total) * Math.PI
    const a0 = a
    a -= sweep
    return { ...s, a0: a0 - (a0 < Math.PI ? gap / 2 : 0), a1: a + (a > 0.0001 ? gap / 2 : 0) }
  })
  const current = segments.find((s) => s.key === focus)

  useGSAP(
    () => {
      if (prefersReducedMotion() || !ref.current) return
      gsap.fromTo(ref.current.querySelectorAll('.seg'), { scale: 0.55, autoAlpha: 0, svgOrigin: `${cx} ${cy}` }, { scale: 1, autoAlpha: 1, duration: 0.9, stagger: 0.09, ease: 'power3.out' })
    },
    { scope: ref, dependencies: [segments.length] },
  )

  return (
    <Root ref={ref} onMouseLeave={() => setFocus(null)}>
      <svg width={width} height={cy + 4} role="img" aria-label={`${label}: ${segments.map((s) => `${s.label} ${s.value}`).join(', ')}`}>
        <path d={sector(cx, cy, R * 0.97, R, Math.PI, 0)} fill="var(--sunken)" />
        <path d={sector(cx, cy, R * 0.44, R * 0.45, Math.PI, 0)} fill="var(--line)" />
        {arcs.map((s) => {
          const on = focus === s.key
          const dim = focus && !on
          return (
            <g key={s.key} className="seg" style={{ opacity: dim ? 0.35 : 1 }} onMouseEnter={() => setFocus(s.key)} onClick={() => setFocus(on ? null : s.key)}>
              <path d={sector(cx, cy, R * 0.5, on ? R * 0.93 : R * 0.88, s.a0, s.a1)} fill={FILL[s.tone]} style={{ transition: 'd 0.3s ease' }} />
              <path d={sector(cx, cy, R * 0.5, R * 0.64, s.a0, s.a1)} fill="var(--surface)" opacity="0.12" />
            </g>
          )
        })}
        <path d={`M${cx - R * 0.76},${cy}A${R * 0.76},${R * 0.76} 0 0 1 ${cx + R * 0.76},${cy}`} fill="none" stroke="var(--surface)" strokeOpacity="0.55" strokeDasharray="3 5" />
      </svg>
      <div className="center">
        <small>{current ? current.label : label}</small>
        <b>{current ? current.display ?? current.value : value}</b>
        {!current && caption && <span>{caption}</span>}
        {current && <span>{((current.value / total) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}% do total</span>}
      </div>
    </Root>
  )
}
