import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { cssVar as v, type ColorName } from '../../theme/themes'
import { Card, type CardProps } from './Card'

export interface LegendItem {
  label: string
  kind: 'line' | 'dash' | 'area'
  color: ColorName
  /** Esmaecido, como a parte do gráfico que representa. */
  faded?: boolean
}

const Legend = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  margin-top: 8px;
  font-size: 11.5px;
  color: ${t.color.muted};
  span { display: inline-flex; align-items: center; gap: 6px; }
  i { display: inline-block; width: 18px; }
  i.line { border-top: 3px solid; }
  i.dash { border-top: 2px dashed; }
  i.area { height: 9px; border-radius: 2px; }
`
export function ChartLegend({ items }: { items: LegendItem[] }) {
  return (
    <Legend>
      {items.map((it) => (
        <span key={it.label}>
          <i className={it.kind} style={{ ...(it.kind === 'area' ? { background: v(it.color) } : { borderColor: v(it.color) }), ...(it.faded && { opacity: 0.35 }) }} />
          {it.label}
        </span>
      ))}
    </Legend>
  )
}

export function ChartCard({ unit, legend, children, ...card }: CardProps & { unit?: string; legend?: LegendItem[] }) {
  return (
    <Card {...card} actions={card.actions ?? (unit && <small>{unit}</small>)}>
      {children}
      {legend && <ChartLegend items={legend} />}
    </Card>
  )
}
