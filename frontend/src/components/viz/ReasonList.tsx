import styled from 'styled-components'
import type { Reason, ReasonKind } from '../../domain/types'
import { theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'

const ICON: Record<ReasonKind, IconName> = { stopped: 'alert', downtime: 'clock', drop: 'trend', water: 'water', trend: 'trend', confidence: 'info' }

const List = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 8px;
  li { display: grid; grid-template-columns: 30px 1fr; gap: 10px; align-items: start; font-size: 13px; line-height: 1.45; color: ${t.color.text}; }
  .ico { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 9px; }
  .amber { background: ${t.color.amberSoft}; color: ${t.color.amber}; }
  .primary { background: ${t.color.primarySoft}; color: ${t.color.primaryText}; }
  .neutral { background: ${t.color.tint}; color: ${t.color.muted}; }
  li > span:last-child { padding-top: 5px; }
`
export function ReasonList({ reasons, empty = 'Produção dentro do esperado para o poço e para a bacia.' }: { reasons: Reason[]; empty?: string }) {
  if (!reasons.length)
    return (
      <List>
        <li><span className="ico primary"><Icon name="check" size={16} className="" /></span><span>{empty}</span></li>
      </List>
    )
  return (
    <List>
      {reasons.map((r) => (
        <li key={r.kind + r.text}>
          <span className={'ico ' + r.tone}><Icon name={ICON[r.kind]} size={16} className="" /></span>
          <span>{r.text}</span>
        </li>
      ))}
    </List>
  )
}
