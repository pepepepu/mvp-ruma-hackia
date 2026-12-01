import { useRef } from 'react'
import { fmt } from '../../domain/format'
import { cssVar as v } from '../../theme/themes'
import { gsap, prefersReducedMotion, useGSAP } from '../screen/motion'

export interface TrendChartProps {
  labels: string[]
  values: (number | null)[]
  water?: (number | null)[]
  expected?: number | null
  /** Curva ajustada, alinhada a `values` (null onde não há curva). O último ponto é o esperado. */
  curve?: (number | null)[]
  unit?: string
  height?: number
}

const W = 360

export function TrendChart({ labels, values, water, expected, curve, unit = 'bbl/dia', height = 150 }: TrendChartProps) {
  const ref = useRef<SVGSVGElement>(null)
  const n = values.length
  const nums = values.map((x) => x ?? 0)
  const hi = Math.max(...nums, expected ?? 0, ...(curve ?? []).map((c) => c ?? 0), 1e-6) * 1.08
  const waterHi = Math.max(...(water ?? []).map((x) => x ?? 0), 1e-6)
  const left = 34
  const bottom = height - 22
  const x = (i: number) => (n === 1 ? (left + W - 8) / 2 : left + (i * (W - left - 10)) / (n - 1))
  const y = (val: number) => bottom - (val / hi) * (bottom - 10)
  const line = nums.map((val, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(val).toFixed(1)}`).join('')
  const last = n - 1
  const showExpected = expected !== null && expected !== undefined && n > 1
  const curvePath = (curve ?? [])
    .map((c, i) => (c === null ? null : [x(i), y(c)] as const))
    .filter((pt): pt is readonly [number, number] => pt !== null)
    .map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`)
    .join('')
  const before = curve?.[last - 1] ?? nums[last - 1]
  const barW = Math.min(22, ((W - left) / Math.max(n, 1)) * 0.45)
  const step = Math.max(1, Math.ceil(n / 6))

  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      const path = ref.current!.querySelector<SVGPathElement>('[data-line]')
      if (path) {
        const len = path.getTotalLength()
        gsap.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.out' })
      }
      gsap.from(ref.current!.querySelectorAll('[data-bar]'), { scaleY: 0, transformOrigin: 'bottom', duration: 0.6, stagger: 0.03, ease: 'power2.out' })
      gsap.from(ref.current!.querySelectorAll('[data-pop]'), { autoAlpha: 0, scale: 0.4, transformOrigin: 'center', duration: 0.4, delay: 0.6, ease: 'back.out(2)' })
    },
    { dependencies: [values.join(), expected, curve?.join()], scope: ref },
  )

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${height}`} width="100%" role="img" aria-label={`Produção de petróleo por mês em ${unit}`} style={{ display: 'block' }}>
      <g fontSize="10" fontFamily="Segoe UI, sans-serif" style={{ fill: v('chartText') }}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <path d={`M${left} ${y(hi * f / 1.08)}H${W - 4}`} style={{ stroke: v('chartGrid') }} />
            <text x="0" y={y(hi * f / 1.08) + 3}>{fmt(hi * f / 1.08, hi < 20 ? 1 : 0)}</text>
          </g>
        ))}
        {labels.map((l, i) => (i % step === 0 || i === last) && (
          <text key={l} x={x(i)} y={height - 4} textAnchor={n > 1 && i === last ? 'end' : n > 1 && i === 0 ? 'start' : 'middle'}>{l}</text>
        ))}
      </g>
      {water?.map((w, i) => w !== null && w > 0 && (
        <rect key={'w' + i} data-bar x={x(i) - barW / 2} y={bottom - (w / waterHi) * (bottom - 10) * 0.6} width={barW} height={(w / waterHi) * (bottom - 10) * 0.6} rx="3" style={{ fill: v('chartGrid') }} />
      ))}
      {showExpected && (
        <>
          <path d={`M${x(last - 1)} ${y(before)}L${x(last)} ${y(expected!)}L${x(last)} ${y(nums[last])}Z`} style={{ fill: v('chartLoss'), opacity: nums[last] < expected! ? 1 : 0 }} />
          <path d={curvePath || `M${x(last - 1)} ${y(nums[last - 1])}L${x(last)} ${y(expected!)}`} fill="none" strokeWidth="2" strokeDasharray="4 3" style={{ stroke: v('chartShadow') }} />
          <circle data-pop cx={x(last)} cy={y(expected!)} r="3.4" style={{ fill: v('surface'), stroke: v('chartShadow') }} strokeWidth="2" />
        </>
      )}
      {n > 1 && <path data-line d={line} fill="none" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" style={{ stroke: v('chartReal') }} />}
      {n === 1 && <rect data-bar x={x(0) - 18} y={y(nums[0])} width="36" height={bottom - y(nums[0])} rx="6" style={{ fill: v('chartReal') }} />}
      <circle data-pop cx={x(last)} cy={y(nums[last])} r="4.2" style={{ fill: v('chartReal') }} />
    </svg>
  )
}
