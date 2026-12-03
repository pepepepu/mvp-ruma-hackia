import styled from 'styled-components'
import { t } from '../../theme/tokens'

export type LegendKind = 'dot' | 'accentDot' | 'dash' | 'gap' | 'block' | 'faded'

const Root = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  font-size: 12px;
  color: ${t.c.muted};
  span { display: inline-flex; align-items: center; gap: 7px; }
  i { display: inline-block; flex: none; }
  i.dot, i.accentDot, i.faded { width: 9px; height: 9px; border-radius: 50%; background: ${t.c.text2}; }
  i.accentDot { background: ${t.c.accent}; }
  i.faded { opacity: 0.38; }
  i.dash { width: 18px; border-top: 1.5px dashed ${t.c.muted}; }
  i.gap { width: 3px; height: 12px; border-radius: 3px; background: ${t.c.accent}; }
  i.block { width: 10px; height: 10px; border-radius: 3px; background: ${t.c.sunkenStrong}; }
`
export function Legend({ items }: { items: { label: string; kind: LegendKind }[] }) {
  return (
    <Root>
      {items.map((it) => <span key={it.label}><i className={it.kind} />{it.label}</span>)}
    </Root>
  )
}
