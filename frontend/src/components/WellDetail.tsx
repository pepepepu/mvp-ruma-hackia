import { useState, type FormEvent } from 'react'
import styled from 'styled-components'
import { getQueueWell, getRadarWell } from '../api/ruma'
import { useApiData } from '../api/useApiData'
import { bbl, fmt, money, monthShort, pct, share } from '../domain/format'
import { EXPECTED_SOURCE_TEXT, peerCriterionText } from '../domain/peers'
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
  .split { display: grid; gap: 4px; margin-top: 8px; font-size: 12.5px; color: ${t.color.muted}; }
  .split span { display: flex; justify-content: space-between; gap: 8px; }
  .split b { color: ${t.color.text}; font-weight: 600; }
  .caption { margin: 8px 0 0; font-size: 12.5px; line-height: 1.5; color: ${t.color.muted}; }
  .caption code { font: 600 12px ui-monospace, SFMono-Regular, Menlo, monospace; color: ${t.color.primaryText}; }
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
const RadarBox = styled.div`
  display: grid;
  gap: 8px;
  margin-bottom: 16px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid ${t.color.border};
  background: ${t.color.surfaceAlt};
  font-size: 12.5px;
  color: ${t.color.muted};
  .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .top b { display: inline-flex; align-items: center; gap: 6px; color: ${t.color.text}; font-size: 13px; }
  .top b svg { color: ${t.color.amber}; }
  .chance { font-size: 18px; font-weight: 700; letter-spacing: -0.02em; color: ${t.color.text}; }
  .chips { display: flex; flex-wrap: wrap; gap: 5px; }
  .chips span { padding: 2px 8px; border-radius: 999px; background: ${t.color.tint}; }
`

function RadarSection({ wellId, version }: { wellId: string; version: number }) {
  const { data } = useApiData((signal) => getRadarWell(wellId, signal), [wellId, version])
  const item = data?.data
  if (!item || !data?.meta.targetPeriod) return null
  return (
    <RadarBox>
      <div className="top">
        <b><Icon name="radar" size={15} className="" />Radar de {monthShort(data.meta.targetPeriod)}</b>
        <span className="chance">{share(item.probability)}</span>
      </div>
      <div>Chance {item.level} de entrar em Investigar no mês que vem, estimada pelo histórico de poços com sinais parecidos.</div>
      {item.drivers.length > 0 && <div className="chips">{item.drivers.map((d) => <span key={d.key}>{d.label}</span>)}</div>}
    </RadarBox>
  )
}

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
  // Curva desenhada: a própria do poço ou a curva-tipo dos parecidos.
  const drawn = r.expectedSource === 'typical' ? r.typical : r.curve
  const curveByPeriod = new Map(drawn?.points.map((pt) => [pt.period, pt.rate]))
  const curveLine = drawn ? r.series.map((s) => curveByPeriod.get(s.period) ?? null) : undefined
  // Meses antes do pico: subida inicial (poço jovem) ou antes da retomada (salto). Ficam fora do ajuste.
  const peakIndex = r.peakPeriod ? r.series.findIndex((s) => s.period === r.peakPeriod) : -1
  const fitFrom = peakIndex > 0 ? peakIndex : null
  const hasRise = fitFrom !== null && r.series.slice(0, fitFrom).some((s) => s.rate !== null)
  const riseLabel = r.fitRestart === 'jump' ? 'Antes da retomada (fora do ajuste)' : 'Subida inicial (fora do ajuste)'
  const fromWhat = r.fitRestart === 'jump' ? 'da retomada' : 'do pico'
  const expectedRateLine = r.expectedRate !== null && r.expectedSource !== 'current' ? r.expectedRate : null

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

      <RadarSection wellId={r.wellId} version={version} />

      <Section>
        <h3>Produção em {monthShort(r.period)} <small>médias diárias</small></h3>
        <MetricGrid>
          <MetricTile icon="oil" label="Petróleo (média do mês)" value={bbl(r.petroleum)} unit="bbl/d" hint={change !== null ? `${pct(change)} vs mês anterior` : undefined} trend={change === null ? undefined : change < 0 ? 'down' : 'up'} />
          <MetricTile icon="clock" label="Tempo produzindo" value={fmt(r.hours)} unit="h" hint={`${share(r.uptime)} do mês · normal ${share(r.targetUptime)}`} trend={r.uptime < params.uptimeBarLow / 100 ? 'down' : undefined} />
          <MetricTile icon="trend" label="Vazão por dia produzido" value={r.rate === null ? '—' : bbl(r.rate)} unit="bbl/d" hint={r.dev !== null ? `${pct(r.dev)} vs esperado` : 'petróleo ÷ tempo produzindo'} trend={r.dev === null ? undefined : r.dev <= -params.observeDrop / 100 ? 'down' : undefined} />
          <MetricTile icon="layers" label="Vazão esperada" value={expectedRateLine === null ? '—' : bbl(expectedRateLine)} unit="bbl/d" hint={r.expectedSource === 'curve' ? 'pela curva de declínio' : r.expectedSource === 'typical' ? 'pela curva-tipo dos parecidos' : r.expectedSource === 'previous' ? 'último mês × parecidos' : r.expectedSource === 'current' ? 'sem histórico' : 'sem referência'} />
          <MetricTile icon="water" label="Água" value={bbl(r.water)} unit="bbl/d" hint={`BSW ${share(r.bsw)}`} />
          <MetricTile icon="gas" label="Gás" value={fmt(r.gas, r.gas < 10 ? 2 : 1)} unit="mil m³/d" />
        </MetricGrid>
      </Section>

      {multi ? (
        <Section>
        <h3>Curva de declínio <small>bbl por dia produzido</small></h3>
        <TrendChart labels={r.series.map((s) => monthShort(s.period))} values={r.series.map((s) => s.rate)} water={r.series.map((s) => s.water)} expected={expectedRateLine} curve={curveLine} fitFrom={fitFrom} unit="bbl por dia produzido" />
        <ChartLegend
          items={[
            { label: 'Vazão real', kind: 'line', color: 'chartReal' },
            ...(hasRise ? [{ label: riseLabel, kind: 'line' as const, color: 'chartReal' as const, faded: true }] : []),
            ...(expectedRateLine !== null ? [{ label: r.expectedSource === 'typical' ? 'Curva-tipo dos parecidos' : r.curve ? 'Curva ajustada' : 'Esperado', kind: 'dash' as const, color: 'chartShadow' as const }] : []),
            { label: 'Água (escala própria)', kind: 'area', color: 'chartGrid' },
          ]}
        />
        {r.expectedSource === 'typical' && r.typical ? (
          <p className="caption">
            Curva-tipo de {r.typical.count} poços parecidos com a mesma idade, a partir do pico de {monthShort(r.typical.peak)}.{' '}
            Esperado: pico de {bbl(r.typical.peakRate)} × {fmt(r.typical.ratio, 2)} (mediana deles {r.typical.months} {r.typical.months === 1 ? 'mês' : 'meses'} depois do pico) = {bbl(r.typical.rate)} bbl/d.{' '}
            {r.typical.scope === 'state' ? `Poucos poços na bacia: candidatos do estado ${r.state}. ` : `Candidatos da bacia ${r.basin}, inclusive da mesma operadora. `}
            {r.age !== null && r.age < params.newMonths ? `Com ${r.age} ${r.age === 1 ? 'mês' : 'meses'} de produção, o poço ainda não tem curva própria.` : 'Faltam meses depois do pico para uma curva própria.'}
          </p>
        ) : r.curve ? (
          <p className="caption">
            <code>q(t) = {bbl(r.curve.qi)} × {fmt(r.curve.factor, 3)}<sup>t</sup></code> · exponencial ajustada {r.peakPeriod ? `a partir ${fromWhat}` : 'em'} ({monthShort(r.curve.from)} a {monthShort(r.curve.to)}, {r.curve.months} meses),{' '}
            {r.curve.decline > 0 ? `declínio de ${pct(-r.curve.decline)} ao mês` : 'sem declínio'}
            {r.curve.clamped && ' (limitado pelos parâmetros)'}. Meses com operação abaixo de {params.rateMinUptime}% ficam fora do ajuste.
          </p>
        ) : r.alert === 'Sem referência' ? (
          <p className="caption">Sem referência: o poço é novo ou tem poucos meses depois do pico, e não há {params.minPeers} poços parecidos com a mesma idade para montar a curva-tipo. O R$ em risco não é calculado.</p>
        ) : (
          r.expectedSource && <p className="caption">{EXPECTED_SOURCE_TEXT[r.expectedSource]}.</p>
        )}
      </Section>
      ) : (
        <Section>
          <p className="note"><Icon name="info" size={15} className="" />Com um mês importado, a fila usa o tempo parado e a comparação com os poços parecidos. Importe os meses anteriores para ajustar a curva de declínio.</p>
        </Section>
      )}

      <Section>
        <h3>Comparado aos poços parecidos <small>{r.peers.count} poços de {r.peers.operators} operadoras</small></h3>
        <p className="caption" style={{ margin: '0 0 12px' }}>{peerCriterionText(r.peers, r.basin, r.state)}{r.peers.rate !== null && ` Vazão mediana no mês: ${bbl(r.peers.rate)} bbl por dia produzido.`}</p>
        <div className="meters">
          <Meter label="Tempo produzindo" value={r.uptime} display={share(r.uptime)} reference={r.peers.uptime} referenceLabel={`Mediana dos parecidos: ${share(r.peers.uptime)}`} tone={r.peers.uptime !== null && r.uptime < r.peers.uptime - params.uptimeGap / 100 ? 'amber' : 'primary'} />
          <Meter label="Água no fluido (BSW)" value={r.bsw} display={share(r.bsw)} reference={r.peers.bsw} referenceLabel={`Mediana dos parecidos: ${share(r.peers.bsw)}`} tone={r.bsw !== null && r.peers.bsw !== null && r.bsw - r.peers.bsw >= params.waterMargin / 100 ? 'amber' : 'primary'} />
          {r.peers.factor !== null && (
            <Meter label="Variação no mês" value={0.5 + (change ?? 0)} display={change === null ? '—' : pct(change)} reference={0.5 + (r.peers.factor - 1)} referenceLabel={`Parecidos variaram ${pct(r.peers.factor - 1)}`} tone={change !== null && change < r.peers.factor - 1 - params.variationGap / 100 ? 'amber' : 'primary'} />
          )}
        </div>
      </Section>

      <Section>
        <h3>Por que está nessa posição?</h3>
        <ReasonList reasons={r.reasons} />
        {r.loss > 0 && (
          <>
            <div className="loss"><span>R$ em risco ({bbl(r.lossBbl)} bbl/dia)</span><strong>{money(r.loss)}/mês</strong></div>
            <div className="split">
              <span>Vazão abaixo do esperado, nas horas operadas <b>{bbl(r.rateLossBbl)} bbl/dia</b></span>
              <span>Horas paradas além do normal ({share(r.targetUptime)} do mês) <b>{bbl(r.downtimeLossBbl)} bbl/dia</b></span>
              {r.confianca === 'baixa' && <span>Confiança baixa: na ordem da fila o R$ em risco conta ×{fmt(params.confidenceWeight, 2)} <b>{money(r.adjustedLoss)}/mês</b></span>}
            </div>
          </>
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
