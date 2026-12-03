import { useId, useRef, useState } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { numeric, t } from '../../theme/tokens'
import { niceTicks, useWidth } from './geometry'

const Root = styled.div`
  position: relative;
  svg { display: block; overflow: visible; }
  .axis { font-size: 11.5px; fill: ${t.c.muted}; ${numeric} }
  .col { cursor: pointer; }
  .tip {
    position: absolute;
    translate: -50% -100%;
    padding: 5px 10px;
    border-radius: ${t.radius.pill};
    background: ${t.c.surface};
    color: ${t.c.text};
    box-shadow: ${t.shadow.raised}, inset 0 0 0 1px ${t.c.lineSoft};
    font-size: 11.5px;
    font-weight: 600;
    white-space: nowrap;
    pointer-events: none;
    ${numeric}
  }
  .tip small { display: block; font-size: 10.5px; font-weight: 500; color: ${t.c.muted}; }
`

export interface HatchBandProps {
  labels: string[]
  /** Linha de cima e linha de baixo da faixa, mês a mês. */
  upper: number[]
  lower: number[]
  format: (n: number) => string
  /** Texto curto do valor de cada mês no balão (ex.: "R$ 12 mi em risco"). */
  describe?: (i: number) => string
  height?: number
  'aria-label'?: string
}

/**
 * Faixa listrada entre duas séries mês a mês. A espessura da faixa é a diferença entre elas;
 * o mês em foco vira uma cápsula com a variação da linha de cima contra o mês anterior.
 */
export function HatchBand({ labels, upper, lower, format, describe, height = 300, 'aria-label': aria }: HatchBandProps) {
  const ref = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/:/g, '')
  const width = useWidth(ref, 640)
  const n = labels.length
  const [hover, setHover] = useState<number | null>(null)
  const active = hover ?? n - 1

  const left = 56
  const right = 12
  const top = 34
  const bottom = 30
  const ticks = niceTicks(Math.max(...upper, ...lower, 1), 4)
  const max = ticks.at(-1)!
  const plotW = width - left - right
  const plotH = height - top - bottom
  const x = (i: number) => left + (n < 2 ? plotW / 2 : (i / (n - 1)) * plotW)
  const y = (v: number) => top + (1 - v / max) * plotH
  const up = upper.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
  const down = lower.map((v, i) => [x(i), y(v)] as const).reverse().map(([px, py]) => `L${px.toFixed(1)},${py.toFixed(1)}`).join('')
  const band = `${up}${down}Z`
  const change = active > 0 && upper[active - 1] ? upper[active]! / upper[active - 1]! - 1 : null
  const capW = Math.min(36, Math.max(22, plotW / Math.max(n, 1) * 0.45))
  const capTop = y(upper[active] ?? 0) - capW / 2
  const capBottom = y(lower[active] ?? 0) + capW / 2

  useGSAP(
    () => {
      if (prefersReducedMotion() || !ref.current) return
      const clip = ref.current.querySelector(`#reveal-${uid} rect`)
      if (clip) gsap.fromTo(clip, { attr: { width: 0 } }, { attr: { width: 4000 }, duration: 1.4, ease: 'power2.in' })
      gsap.fromTo(ref.current.querySelectorAll('.pt'), { scale: 0, transformOrigin: 'center' }, { scale: 1, duration: 0.4, stagger: 0.03, delay: 0.6, ease: 'back.out(2)' })
    },
    { scope: ref, dependencies: [n] },
  )

  return (
    <Root ref={ref} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} role="img" aria-label={aria ?? 'Faixa mês a mês'}>
        <defs>
          <pattern id={`hatch-${uid}`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
            <rect width="3.2" height="9" fill="var(--ink)" />
          </pattern>
          <clipPath id={`reveal-${uid}`}><rect x="0" y="0" width={4000} height={height} /></clipPath>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={left} x2={width - right} y1={y(v)} y2={y(v)} stroke="var(--line-soft)" />
            <text className="axis" x={left - 12} y={y(v) + 4} textAnchor="end">{format(v)}</text>
          </g>
        ))}
        {labels.map((l, i) => (
          <text key={l} className="axis" x={x(i)} y={height - 8} textAnchor="middle" style={i === active ? { fill: 'var(--text)', fontWeight: 600 } : undefined}>{l}</text>
        ))}
        <g clipPath={`url(#reveal-${uid})`}>
          <path d={band} fill={`url(#hatch-${uid})`} opacity="0.85" />
          <path d={up} fill="none" stroke="var(--ink)" strokeWidth="1" opacity="0.35" />
          {upper.map((v, i) => <circle key={'u' + i} className="pt" cx={x(i)} cy={y(v)} r="3.2" fill="var(--ink)" />)}
          {lower.map((v, i) => <circle key={'l' + i} className="pt" cx={x(i)} cy={y(v)} r="3.2" fill="var(--ink)" />)}
        </g>
        {n > 0 && (
          <g style={{ transition: 'transform 0.35s cubic-bezier(.2,.8,.2,1)' }}>
            <rect x={x(active) - capW / 2} y={capTop} width={capW} height={Math.max(capW, capBottom - capTop)} rx={capW / 2} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2.5" />
            <circle cx={x(active)} cy={y(upper[active] ?? 0)} r="4.5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
            <circle cx={x(active)} cy={y(lower[active] ?? 0)} r="4.5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
          </g>
        )}
        {labels.map((l, i) => (
          <rect key={'h' + l} className="col" x={x(i) - plotW / Math.max(1, n - 1) / 2} y={top - 20} width={plotW / Math.max(1, n - 1)} height={plotH + 40} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
        ))}
      </svg>
      {n > 0 && (
        <span className="tip" style={{ left: Math.min(Math.max(x(active), 70), width - 90), top: capTop - 8 }}>
          {change === null ? format(upper[active] ?? 0) : `${change > 0 ? '+' : ''}${(change * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`}
          {describe && <small>{describe(active)}</small>}
        </span>
      )}
    </Root>
  )
}
