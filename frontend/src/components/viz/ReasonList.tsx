import styled from 'styled-components'
import type { Reason, ReasonKind } from '../../domain/types'
import { t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'

const ICON: Record<ReasonKind, IconName> = { stopped: 'alert', downtime: 'clock', drop: 'decline', water: 'water', trend: 'trend', confidence: 'info' }

const List = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 10px;
  li { display: grid; grid-template-columns: 36px 1fr; gap: 12px; align-items: start; font-size: 13.5px; line-height: 1.5; color: ${t.c.text2}; }
  .ico { display: grid; place-items: center; width: 36px; height: 36px; border-radius: ${t.radius.pill}; }
  .amber { background: ${t.c.accent}; color: ${t.c.onAccent}; }
  .primary { background: ${t.c.ink}; color: ${t.c.onInk}; }
  .neutral { background: ${t.c.sunken}; color: ${t.c.text2}; }
  li > span:last-child { padding-top: 7px; }
`
/** Motivos da posição na fila, do mais grave para o menos grave. */
export function ReasonList({ reasons, empty = 'Produção dentro do esperado para o poço e para a bacia.' }: { reasons: Reason[]; empty?: string }) {
  if (!reasons.length)
    return (
      <List>
        <li><span className="ico neutral"><Icon name="tick" size={16} weight="bold" /></span><span>{empty}</span></li>
      </List>
    )
  return (
    <List>
      {reasons.map((r) => (
        <li key={r.kind + r.text} data-reason>
          <span className={'ico ' + r.tone}><Icon name={ICON[r.kind]} size={16} weight="bold" /></span>
          <span>{r.text}</span>
        </li>
      ))}
    </List>
  )
}
