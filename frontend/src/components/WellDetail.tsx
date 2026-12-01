import { useState, type FormEvent } from 'react'
import styled from 'styled-components'
import { getQueueWell } from '../api/ruma'
import { useApiData } from '../api/useApiData'
import { bbl, fmt, money, monthShort, pct, share } from '../domain/format'
import type { DecisionStatus } from '../domain/types'
import { useParams, useRuma } from '../state/useRuma'
import { theme as t } from '../theme/tokens'
import { Badge } from './Badge'
import { Card, CardMessage, ChartLegend } from './cards'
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
/** Painel do poço selecionado: busca GET /api/v1/queue/wells/{id} e registra as decisões no servidor. */
export function WellDetail() {
  const { currentId, settings, version, decide, undo } = useRuma()
  const params = useParams()
  const toast = useToast()
  const [action, setAction] = useState<Action | null>(null)
  const [saving, setSaving] = useState(false)
  const { data: r, error, loading } = useApiData(
    currentId ? (signal) => getQueueWell(settings, currentId, signal) : null,
    [currentId, settings.operator, settings.field, version],
  )

  if (!r || r.wellId !== currentId)
    return (
      <Card id="detail" reveal={false} title={currentId ?? 'Poço'} headerTone="tint">
        <CardMessage>{error ?? (loading ? 'Carregando o poço…' : 'Selecione um poço na fila.')}</CardMessage>
      </Card>
    )

  const status = r.status
  const multi = r.series.length > 1
  const change = r.previous ? r.petroleum / r.previous - 1 : null

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!action || saving) return
    const note = String(new FormData(e.currentTarget).get('note') ?? '').trim()
    setSaving(true)
    const saved = await decide(r.wellId, ACTIONS[action].status, note)
    setSaving(false)
    setAction(null)
    if (saved) toast.success(ACTIONS[action].status, `Decisão registrada para o poço ${r.wellId}.`)
  }

  return (
    <Card
      id="detail"
      reveal={false}
      eyebrow={`${r.rank}º na fila · ${r.field}`}
      title={r.wellId}
      subtitle={r.wellOperatorName && r.wellOperatorName !== r.wellId ? `No operador: ${r.wellOperatorName}` : undefined}
      headerTone="tint"
      actions={<Badge status={status} />}
    >
      <Meta>
        <span><Icon name="pin" size={13} className="" />{r.basin} · {r.state}</span>
        {r.installation && <span><Icon name="operator" size={13} className="" />{r.installation}</span>}
        {r.api !== null && r.api > 0 && <span>API {fmt(r.api, 1)}</span>}
      </Meta>

      <Section>
        <h3>Produção em {monthShort(r.period)} <small>médias diárias</small></h3>
        <MetricGrid>
          <MetricTile icon="oil" label="Petróleo" value={bbl(r.petroleum)} unit="bbl/d" hint={change !== null ? `${pct(change)} vs mês anterior` : undefined} trend={change === null ? undefined : change < 0 ? 'down' : 'up'} />
          <MetricTile icon="water" label="Água" value={bbl(r.water)} unit="bbl/d" hint={`BSW ${share(r.bsw)}`} />
          <MetricTile icon="gas" label="Gás" value={fmt(r.gas, r.gas < 10 ? 2 : 1)} unit="mil m³/d" />
          <MetricTile icon="clock" label="Tempo produzindo" value={fmt(r.hours)} unit="h" hint={`${share(r.uptime)} do mês`} trend={r.uptime < params.uptimeBarLow / 100 ? 'down' : undefined} />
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
          <Meter label="Tempo produzindo" value={r.uptime} display={share(r.uptime)} reference={r.peers.uptime} referenceLabel={`Mediana da bacia: ${share(r.peers.uptime)}`} tone={r.peers.uptime !== null && r.uptime < r.peers.uptime - params.uptimeGap / 100 ? 'amber' : 'primary'} />
          <Meter label="Água no fluido (BSW)" value={r.bsw} display={share(r.bsw)} reference={r.peers.bsw} referenceLabel={`Mediana da bacia: ${share(r.peers.bsw)}`} tone={r.bsw !== null && r.peers.bsw !== null && r.bsw - r.peers.bsw >= params.waterMargin / 100 ? 'amber' : 'primary'} />
          {r.peers.factor !== null && (
            <Meter label="Variação no mês" value={0.5 + (change ?? 0)} display={change === null ? '—' : pct(change)} reference={0.5 + (r.peers.factor - 1)} referenceLabel={`Vizinhos variaram ${pct(r.peers.factor - 1)}`} tone={change !== null && change < r.peers.factor - 1 - params.variationGap / 100 ? 'amber' : 'primary'} />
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
        {r.decision ? (
          <>
            <ActionButton icon="undo" onClick={async () => { if (await undo(r.wellId)) toast.info('Alerta reaberto', `O poço ${r.wellId} voltou para a fila.`) }}>Reabrir alerta</ActionButton>
            {status === 'Visita marcada' && <ActionButton icon="check" variant="primary" onClick={() => setAction('finish')}>Registrar visita</ActionButton>}
          </>
        ) : (
          <>
            <ActionButton icon="calendar" variant="primary" onClick={() => setAction('visit')}>Marcar para visita</ActionButton>
            <ActionButton icon="close" onClick={() => setAction('dismiss')}>Descartar alerta</ActionButton>
          </>
        )}
      </Actions>
      <Modal open={action !== null} title={action ? `${ACTIONS[action].title} · ${r.wellId}` : ''} onClose={() => setAction(null)}>
        <form onSubmit={submit}>
          <label>
            Observação {action === 'visit' && '(opcional)'}
            <textarea name="note" rows={3} maxLength={500} required={action !== 'visit'} />
          </label>
          <ActionButton type="submit" variant="primary" icon="check" disabled={saving}>{saving ? 'Salvando…' : 'Confirmar'}</ActionButton>
        </form>
      </Modal>
    </Card>
  )
}
