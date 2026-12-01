import { useState, type FormEvent } from 'react'
import styled from 'styled-components'
import { statusOf } from '../domain/analysis'
import { bbl, fmt, money, monthShort, pct, share } from '../domain/format'
import type { DecisionStatus } from '../domain/types'
import { useLoadedRuma } from '../state/useRuma'
import { theme as t } from '../theme/tokens'
import { Badge } from './Badge'
import { Card, ChartLegend } from './cards'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { ActionButton } from './screen'
import { useToast } from './toast'
import { Meter, MetricGrid, MetricTile, ReasonList, TrendChart } from './viz'

type Action = 'visit' | 'dismiss' | 'finish'
const ACTIONS: Record<Action, { status: DecisionStatus; title: string }> = {
  visit: { status: 'Visita marcada', title: 'Marcar visita' },
  dismiss: { status: 'Descartado', title: 'Descartar alerta' },
  finish: { status: 'Visitado', title: 'Registrar visita' },
}

const Section = styled.section`
  & + & { margin-top: 18px; padding-top: 16px; border-top: 1px solid ${t.color.borderSoft}; }
  h3 { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 10px; font-size: 13px; font-weight: 700; color: ${t.color.text}; }
  h3 small { font-weight: 500; color: ${t.color.subtle}; }
  .meters { display: grid; gap: 14px; }
  .note { display: flex; gap: 8px; margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: ${t.color.tint}; color: ${t.color.muted}; font-size: 12.5px; line-height: 1.45; }
  .note svg { flex: none; color: ${t.color.primaryText}; margin-top: 1px; }
  .loss { margin-top: 12px; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 12px 14px; border-radius: 12px; background: ${t.color.amberSoft}; color: ${t.color.amber}; font-size: 12.5px; font-weight: 600; }
  .loss strong { font-size: 18px; letter-spacing: -0.02em; }
`
const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 18px;
  > button { flex: 1 1 160px; }
`
const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 16px;
  span { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 999px; background: ${t.color.tint}; color: ${t.color.muted}; font-size: 12px; }
`
export function WellDetail() {
  const { current: r, ranked, decisions, base, decide, undo } = useLoadedRuma()
  const toast = useToast()
  const [action, setAction] = useState<Action | null>(null)
  const status = statusOf(r, decisions)
  const w = r.well
  const multi = base.periods.length > 1
  const change = r.previous ? r.petroleum / r.previous - 1 : null

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!action) return
    const note = String(new FormData(e.currentTarget).get('note') ?? '').trim()
    const saved = await decide(r.id, { status: ACTIONS[action].status, note })
    setAction(null)
    if (saved) toast.success(ACTIONS[action].status, `Decisão registrada para o poço ${r.id}.`)
  }

  return (
    <Card
      id="detail"
      reveal={false}
      eyebrow={`${ranked.indexOf(r) + 1}º na fila · ${w.field}`}
      title={w.id}
      subtitle={w.operatorName && w.operatorName !== w.id ? `No operador: ${w.operatorName}` : undefined}
      headerTone="tint"
      actions={<Badge status={status} />}
    >
      <Meta>
        <span><Icon name="pin" size={13} className="" />{w.basin} · {w.state}</span>
        {w.installation && <span><Icon name="operator" size={13} className="" />{w.installation}</span>}
        {w.api !== null && w.api > 0 && <span>API {fmt(w.api, 1)}</span>}
      </Meta>

      <Section>
        <h3>Produção em {monthShort(r.period)} <small>médias diárias</small></h3>
        <MetricGrid>
          <MetricTile icon="oil" label="Petróleo" value={bbl(r.petroleum)} unit="bbl/d" hint={change !== null ? `${pct(change)} vs mês anterior` : undefined} trend={change === null ? undefined : change < 0 ? 'down' : 'up'} />
          <MetricTile icon="water" label="Água" value={bbl(r.water)} unit="bbl/d" hint={`BSW ${share(r.bsw)}`} />
          <MetricTile icon="gas" label="Gás" value={fmt(r.gas, r.gas < 10 ? 2 : 1)} unit="mil m³/d" />
          <MetricTile icon="clock" label="Tempo produzindo" value={fmt(r.hours)} unit="h" hint={`${share(r.uptime)} do mês`} trend={r.uptime < 0.75 ? 'down' : undefined} />
        </MetricGrid>
      </Section>

      {multi ? (
        <Section>
        <h3>Histórico de petróleo <small>bbl/dia</small></h3>
        <TrendChart labels={r.series.map((s) => monthShort(s.period))} values={r.series.map((s) => s.petroleum)} water={r.series.map((s) => s.water)} expected={r.expected} />
        <ChartLegend
          items={[
            { label: 'Petróleo', kind: 'line', color: 'chartReal' },
            ...(r.expected !== null ? [{ label: 'Esperado', kind: 'dash' as const, color: 'chartShadow' as const }] : []),
            { label: 'Água (escala própria)', kind: 'area', color: 'chartGrid' },
          ]}
        />
      </Section>
      ) : (
        <Section>
          <p className="note"><Icon name="info" size={15} className="" />Com um mês importado, a fila usa o tempo parado e a comparação com a bacia. Importe os meses anteriores para ver o histórico e o esperado.</p>
        </Section>
      )}

      <Section>
        <h3>Comparado aos vizinhos <small>{r.peers.count} poços de {r.peers.operators} operadoras</small></h3>
        <div className="meters">
          <Meter label="Tempo produzindo" value={r.uptime} display={share(r.uptime)} reference={r.peers.uptime} referenceLabel={`Mediana da bacia: ${share(r.peers.uptime)}`} tone={r.peers.uptime !== null && r.uptime < r.peers.uptime - 0.2 ? 'amber' : 'primary'} />
          <Meter label="Água no fluido (BSW)" value={r.bsw} display={share(r.bsw)} reference={r.peers.bsw} referenceLabel={`Mediana da bacia: ${share(r.peers.bsw)}`} tone={r.bsw !== null && r.peers.bsw !== null && r.bsw - r.peers.bsw >= 0.15 ? 'amber' : 'primary'} />
          {r.peers.factor !== null && (
            <Meter label="Variação no mês" value={0.5 + (change ?? 0)} display={change === null ? '—' : pct(change)} reference={0.5 + (r.peers.factor - 1)} referenceLabel={`Vizinhos variaram ${pct(r.peers.factor - 1)}`} tone={change !== null && change < r.peers.factor - 1 - 0.05 ? 'amber' : 'primary'} />
          )}
        </div>
      </Section>

      <Section>
        <h3>Por que está nessa posição?</h3>
        <ReasonList reasons={r.reasons} />
        {r.loss > 0 && (
          <div className="loss"><span>Perda estimada ({bbl(r.lossBbl)} bbl/dia)</span><strong>{money(r.loss)}/mês</strong></div>
        )}
      </Section>

      <Actions>
        {Object.hasOwn(decisions, r.id) ? (
          <>
            <ActionButton icon="undo" onClick={async () => { await undo(r.id); toast.info('Alerta reaberto', `O poço ${r.id} voltou para a fila.`) }}>Reabrir alerta</ActionButton>
            {status === 'Visita marcada' && <ActionButton icon="check" variant="primary" onClick={() => setAction('finish')}>Registrar visita</ActionButton>}
          </>
        ) : (
          <>
            <ActionButton icon="calendar" variant="primary" onClick={() => setAction('visit')}>Marcar para visita</ActionButton>
            <ActionButton icon="close" onClick={() => setAction('dismiss')}>Descartar alerta</ActionButton>
          </>
        )}
      </Actions>
      <Modal open={action !== null} title={action ? `${ACTIONS[action].title} · ${r.id}` : ''} onClose={() => setAction(null)}>
        <form onSubmit={submit}>
          <label>
            Observação {action === 'visit' && '(opcional)'}
            <textarea name="note" rows={3} maxLength={500} required={action !== 'visit'} />
          </label>
          <ActionButton type="submit" variant="primary" icon="check">Confirmar</ActionButton>
        </form>
      </Modal>
    </Card>
  )
}
