import { useId, useRef, useState, type ReactNode } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { numeric, t } from '../../theme/tokens'
import { Icon } from '../Icon'
import { smoothPath, useWidth, type Pt } from './geometry'

const Root = styled.div`
  position: relative;
  min-height: 210px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  svg.curve { position: absolute; inset: 0 0 auto auto; overflow: visible; }
  .curve .hit { cursor: crosshair; }
  .figure { position: relative; z-index: 1; pointer-events: none; }
  .value { font-size: clamp(32px, 2.8vw, 42px); font-weight: 500; line-height: 1; letter-spacing: -0.05em; color: ${t.c.text}; ${numeric} }
  .value small { margin-left: 6px; font-size: 14px; font-weight: 500; letter-spacing: -0.01em; color: ${t.c.muted}; }
  .delta { display: flex; align-items: center; gap: 8px; margin-top: 14px; font-size: 14px; color: ${t.c.muted}; }
  .delta b { font-size: 15px; font-weight: 600; color: ${t.c.text}; ${numeric} }
  .delta .ico { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: ${t.c.sunken}; color: ${t.c.text}; }
  .delta .ico.bad { background: ${t.c.accent}; color: ${t.c.onAccent}; }
  .tip { position: absolute; z-index: 2; translate: -50% -100%; padding: 6px 11px; border-radius: ${t.radius.pill}; background: ${t.c.ink}; color: ${t.c.onInk}; font-size: 12px; font-weight: 600; white-space: nowrap; pointer-events: none; ${numeric} }
  .tip small { margin-left: 6px; font-weight: 500; opacity: 0.65; }
`

export interface CurveStatProps {
  /** Série mensal, da mais antiga à mais recente. */
  values: (number | null)[]
  labels: string[]
  format: (n: number) => string
  /** Número grande (já formatado). */
  value: ReactNode
  unit?: string
  /** Variação contra o mês anterior, em fração (0,12 = +12%). */
  delta?: number | null
  deltaLabel?: string
  /** Subir é ruim (ex.: R$ em risco): a seta vira acento quando sobe. */
  upIsBad?: boolean
}

/**
 * Indicador com curva: o número grande embaixo e a evolução mês a mês como uma curva suave
 * no canto. O ponto vazado marca o mês em foco; à direita dele, a malha de pontos é o "agora".
 */
export function CurveStat({ values, labels, format, value, unit, delta, deltaLabel = 'vs. mês anterior', upIsBad = false }: CurveStatProps) {
  const ref = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/:/g, '')
  const width = useWidth(ref, 360)
  const [hover, setHover] = useState<number | null>(null)

  const nums = values.map((v) => v ?? 0)
  const n = nums.length
  const W = Math.round(width * 0.72)
  const H = 120
  const lo = Math.min(...nums)
  const hi = Math.max(...nums)
  const span = hi - lo || 1
  const x = (i: number) => (n < 2 ? W : (i / (n - 1)) * (W - 8))
  const y = (v: number) => 10 + (1 - (v - lo) / span) * (H - 24)
  const pts: Pt[] = nums.map((v, i) => [x(i), y(v)])
  const line = smoothPath(pts)
  const active = hover ?? n - 1
  const ax = pts[active]?.[0] ?? 0
  const ay = pts[active]?.[1] ?? 0
  const rising = delta !== null && delta !== undefined && delta > 0
  const bad = delta !== null && delta !== undefined && (upIsBad ? delta > 0.005 : delta < -0.005)
  const stroke = bad ? t.c.accent : t.c.ink

  useGSAP(
    () => {
      if (prefersReducedMotion() || !ref.current) return
      const path = ref.current.querySelector<SVGPathElement>('path.line')
      if (!path) return
      const len = path.getTotalLength()
      gsap.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.3, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' })
      gsap.fromTo(ref.current.querySelectorAll('.area, .grid'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 1, delay: 0.4 })
    },
    { scope: ref, dependencies: [line] },
  )

  return (
    <Root ref={ref}>
      {n > 1 && (
        <svg className="curve" width={W} height={H + 30} viewBox={`0 -4 ${W} ${H + 30}`} role="img" aria-label={`Evolução: ${labels.map((l, i) => `${l} ${format(nums[i]!)}`).join(', ')}`} onMouseLeave={() => setHover(null)}>
          <defs>
            <linearGradient id={`fade-${uid}`} x1="0" x2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.05" />
              <stop offset="0.55" stopColor="currentColor" stopOpacity="0.55" />
              <stop offset="1" stopColor="currentColor" stopOpacity="1" />
            </linearGradient>
            <linearGradient id={`area-${uid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.1" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
            <pattern id={`dots-${uid}`} width="7" height="7" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="1" fill="currentColor" opacity="0.18" />
            </pattern>
          </defs>
          <g style={{ color: stroke }}>
            <rect className="grid" x={ax} y={ay} width={Math.max(0, W - ax)} height={Math.max(0, H + 22 - ay)} fill={`url(#dots-${uid})`} />
            <path className="area" d={`${line}L${W - 8},${H + 20}L0,${H + 20}Z`} fill={`url(#area-${uid})`} />
            <line x1={ax} x2={ax} y1={-4} y2={H + 22} stroke="currentColor" strokeOpacity="0.35" strokeDasharray="3 4" />
            <path className="line" d={line} fill="none" stroke={`url(#fade-${uid})`} strokeWidth="2" strokeLinecap="round" />
            <circle cx={ax} cy={ay} r="4.5" fill="var(--surface)" stroke="currentColor" strokeWidth="2" />
          </g>
          {pts.map(([px], i) => (
            <rect key={i} className="hit" x={px - W / (2 * Math.max(1, n - 1))} y={-4} width={W / Math.max(1, n - 1)} height={H + 30} fill="transparent" onMouseEnter={() => setHover(i)} />
          ))}
        </svg>
      )}
      {hover !== null && n > 1 && (
        <span className="tip" style={{ left: width - W + ax, top: ay - 10 }}>
          {format(nums[hover]!)}<small>{labels[hover]}</small>
        </span>
      )}
      <div className="figure">
        <div className="value">{value}{unit && <small>{unit}</small>}</div>
        {delta !== null && delta !== undefined && (
          <div className="delta">
            <span className={'ico' + (bad ? ' bad' : '')} style={{ rotate: rising ? '0deg' : '90deg' }}><Icon name="arrowUpRight" size={13} weight="bold" /></span>
            <b>{delta > 0 ? '+' : ''}{(delta * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</b>
            {deltaLabel}
          </div>
        )}
      </div>
    </Root>
  )
}
