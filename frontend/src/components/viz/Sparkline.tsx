import { t } from '../../theme/tokens'

/** Linha mínima de evolução. Caindo no período, ganha o acento. */
export function Sparkline({ values, width = 96, height = 32, label }: { values: (number | null)[]; width?: number; height?: number; label?: string }) {
  const nums = values.map((n) => n ?? 0)
  if (nums.length < 2) return null
  const hi = Math.max(...nums, 1e-9)
  const lo = Math.min(...nums)
  const span = hi - lo || hi || 1
  const x = (i: number) => 3 + (i * (width - 6)) / (nums.length - 1)
  const y = (n: number) => height - 4 - ((n - lo) / span) * (height - 8)
  const line = nums.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join('')
  const down = nums.at(-1)! < nums[0]!
  const color = down ? t.c.accent : t.c.ink
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label ?? 'Evolução da produção'}>
      <path d={line} fill="none" style={{ stroke: color }} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(nums.length - 1)} cy={y(nums.at(-1)!)} r="3" style={{ fill: color }} />
    </svg>
  )
}
