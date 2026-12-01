import { cssVar as v } from '../../theme/themes'

export function Sparkline({ values, width = 96, height = 30, label }: { values: (number | null)[]; width?: number; height?: number; label?: string }) {
  const nums = values.map((n) => n ?? 0)
  if (nums.length < 2) return null
  const hi = Math.max(...nums, 1e-9)
  const lo = Math.min(...nums)
  const span = hi - lo || hi || 1
  const x = (i: number) => 2 + (i * (width - 4)) / (nums.length - 1)
  const y = (n: number) => height - 3 - ((n - lo) / span) * (height - 6)
  const line = nums.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join('')
  const down = nums.at(-1)! < nums[0]
  const color = down ? v('amber') : v('chartReal')
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label ?? 'Evolução da produção'}>
      <path d={`${line}L${x(nums.length - 1)} ${height}L${x(0)} ${height}Z`} style={{ fill: color, opacity: 0.12 }} />
      <path d={line} fill="none" style={{ stroke: color }} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(nums.length - 1)} cy={y(nums.at(-1)!)} r="2.6" style={{ fill: color }} />
    </svg>
  )
}
