import { useState, type FormEvent } from 'react'
import styled from 'styled-components'
import { getQueueWell } from '../api/ruma'
import { useApiData } from '../api/useApiData'
import { bbl, fmt, money, moneyShort, monthShort, pct, share } from '../domain/format'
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
import { Meter, ReasonList, TrendChart } from './viz'

type Action = 'visit' | 'dismiss' | 'finish'
const ACTIONS: Record<Action, { status: DecisionStatus; title: string }> = {
  visit: { status: 'Visita marcada', title: 'Marcar visita' },
  dismiss: { status: 'Descartado', title: 'Descartar alerta' },
  finish: { status: 'Visitado', title: 'Registrar visita' },
}

/** Todas as seções do painel têm o mesmo título: rótulo pequeno em caixa alta, como o cabeçalho da tabela. */
const Section = styled.section`
  & + & { margin-top: 20px; padding-top: 18px; border-top: 1px solid ${t.color.borderSoft}; }
  h3 {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin: 0 0 12px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: ${t.color.subtle};
  }
  h3 small { font-size: 11.5px; font-weight: 500; letter-spacing: 0; text-transform: none; color: ${t.color.subtle}; }
  .meters { display: grid; gap: 14px; }
  .note { display: flex; gap: 8px; padding: 10px 12px; border-radius: 10px; background: ${t.color.tint}; color: ${t.color.muted}; font-size: 12.5px; line-height: 1.45; }
  .note svg { flex: none; color: ${t.color.primaryText}; margin-top: 1px; }
  .caption { margin: 0; font-size: 12.5px; line-height: 1.55; color: ${t.color.muted}; }
  .caption code { font: 600 12px ui-monospace, SFMono-Regular, Menlo, monospace; color: ${t.color.primaryText}; }
`
/** Lista rótulo → valor, usada em todos os detalhes do poço. */
const KeyValues = styled.dl`
  display: grid;
  margin: 0;
  > div { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px dashed ${t.color.borderSoft}; font-size: 13px; }
  > div:last-child { border-bottom: 0; }
  dt { color: ${t.color.muted}; }
  dd { margin: 0; font-weight: 600; color: ${t.color.text}; text-align: right; font-variant-numeric: tabular-nums; }
  dd small { margin-left: 4px; font-weight: 400; color: ${t.color.subtle}; }
`
const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid ${t.color.borderSoft};
  > button { flex: 1 1 160px; }
`
/** Resumo do poço numa linha: quatro números lado a lado, separados por divisórias finas. */
const StatRow = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  row-gap: 16px;
  > div { min-width: 0; padding: 0 16px; }
  > div:nth-child(odd) { padding-left: 0; }
  > div:nth-child(even) { border-left: 1px solid ${t.color.borderSoft}; }
  .k { font-size: 12.5px; font-weight: 500; color: ${t.color.muted}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .v { margin-top: 4px; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; font-variant-numeric: tabular-nums; color: ${t.color.text}; white-space: nowrap; }
  .v small { margin-left: 4px; font-size: 12px; font-weight: 600; letter-spacing: 0; color: ${t.color.subtle}; }
  .v.risk { color: ${t.color.danger}; }
  .h { margin-top: 3px; font-size: 12px; font-weight: 500; color: ${t.color.muted}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .h.down { color: ${t.color.amber}; }
  .h.up { color: ${t.color.primaryText}; }
`
const Details = styled.details`
  margin-top: 18px;
  border-top: 1px solid ${t.color.borderSoft};
  summary {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 16px 0 0;
    font-size: 13px;
    font-weight: 600;
    color: ${t.color.primaryText};
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker { display: none; }
  summary svg { transition: transform 0.2s ease; }
  &[open] summary svg { transform: rotate(180deg); }
  .inner { padding-top: 18px; }
`
/** Coluna da direita: rola por dentro quando a tela é limitada a 100dvh. */
const Column = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  overflow-y: auto;
  > * { flex: none; }
  scrollbar-width: thin;
  scrollbar-color: ${t.color.border} transparent;
  @media (max-width: 960px) { overflow: visible; }
`

const Form = styled.form`
  display: grid;
  gap: 16px;
  label { display: grid; gap: 7px; font-size: 13px; font-weight: 600; color: ${t.color.textStrong}; }
  label small { font-weight: 400; color: ${t.color.subtle}; }
  textarea {
    width: 100%;
    margin: 0;
    padding: 12px 14px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.color.border};
    background: ${t.color.tint};
    color: ${t.color.text};
    font: 14px ${t.font};
    resize: vertical;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
    &:focus { outline: none; background: ${t.color.surface}; border-color: ${t.color.primary}; box-shadow: 0 0 0 4px color-mix(in srgb, ${t.color.primary} 16%, transparent); }
  }
  .buttons { display: flex; justify-content: flex-end; gap: 8px; }
`

/** Modal de decisão (marcar visita, descartar, registrar visita) com observação. */
function DecisionModal({ open, title, wellId, optional, saving, onClose, onSubmit }: { open: boolean; title: string; wellId: string; optional: boolean; saving: boolean; onClose: () => void; onSubmit: (e: FormEvent<HTMLFormElement>) => void }) {
  return (
    <Modal open={open} eyebrow={`Poço ${wellId}`} title={title} onClose={onClose}>
      <Form onSubmit={onSubmit}>
        <label>
          <span>Observação {optional && <small>(opcional)</small>}</span>
          <textarea name="note" rows={4} maxLength={500} required={!optional} placeholder="O que a equipe precisa saber sobre esta decisão?" autoFocus />
        </label>
        <div className="buttons">
          <ActionButton type="button" onClick={onClose}>Cancelar</ActionButton>
          <ActionButton type="submit" variant="primary" icon="check" disabled={saving}>{saving ? 'Salvando…' : 'Confirmar'}</ActionButton>
        </div>
      </Form>
    </Modal>
  )
}

/** Painel do poço selecionado: busca GET /api/v1/queue/wells/{id} e registra as decisões no servidor. */
export function WellDetail() {
  const { currentId, settings, version, decide, undo } = useRuma()
  const params = useParams()
  const toast = useToast()
  const [action, setAction] = useState<Action | null>(null)
  // Guarda a última ação para o título não sumir enquanto o modal anima a saída.
  const [shown, setShown] = useState<Action>('visit')
  const openAction = (a: Action) => {
    setShown(a)
    setAction(a)
  }
  const [saving, setSaving] = useState(false)
  const { data: r, error, loading } = useApiData(
    currentId ? (signal) => getQueueWell(settings, currentId, signal) : null,
    [currentId, settings.operator, settings.field, version],
  )

  if (!r || r.wellId !== currentId)
    return (
      <Card id="detail" title={currentId ?? 'Poço'} headerTone="tint">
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

  const expectedSourceText =
    r.expectedSource === 'curve' ? 'curva de declínio' : r.expectedSource === 'typical' ? 'curva-tipo dos parecidos' : r.expectedSource === 'previous' ? 'último mês × parecidos' : r.expectedSource === 'current' ? 'sem histórico' : 'sem referência'

  const devDown = r.dev !== null && r.dev <= -params.observeDrop / 100
  const upDown = r.uptime < params.uptimeBarLow / 100

  return (
    <Column id="detail">
      <Card
        eyebrow={`${r.rank}º na fila · ${r.field}`}
        title={r.wellId}
        subtitle={multi ? 'Curva de declínio · bbl por dia produzido' : r.wellOperatorName && r.wellOperatorName !== r.wellId ? `No operador: ${r.wellOperatorName}` : undefined}
        actions={<Badge status={status} />}
      >
        {multi ? (
          <>
              <TrendChart labels={r.series.map((s) => monthShort(s.period))} values={r.series.map((s) => s.rate)} water={r.series.map((s) => s.water)} expected={expectedRateLine} curve={curveLine} fitFrom={fitFrom} unit="bbl por dia produzido" height={200} />
              <ChartLegend
                items={[
                  { label: 'Vazão real', kind: 'line', color: 'chartReal' },
                  ...(hasRise ? [{ label: riseLabel, kind: 'line' as const, color: 'chartReal' as const, faded: true }] : []),
                  ...(expectedRateLine !== null ? [{ label: r.expectedSource === 'typical' ? 'Curva-tipo dos parecidos' : r.curve ? 'Curva ajustada' : 'Esperado', kind: 'dash' as const, color: 'chartShadow' as const }] : []),
                  { label: 'Água', kind: 'area', color: 'chartGrid' },
                ]}
              />
          </>
        ) : (
          <Section><p className="note"><Icon name="info" size={15} className="" />Com um mês importado ainda não há curva de declínio. Importe os meses anteriores para ver o gráfico.</p></Section>
        )}
      </Card>

      <Card>
        <StatRow>
          <div>
            <div className="k">R$ em risco</div>
            <div className={'v' + (r.loss > 0 ? ' risk' : '')}>{r.loss > 0 ? moneyShort(r.loss) : 'R$ 0'}<small>/mês</small></div>
            <div className="h">{r.loss > 0 ? `${bbl(r.lossBbl)} bbl/dia` : 'sem perda'}</div>
          </div>
          <div>
            <div className="k">Vazão por dia</div>
            <div className="v">{r.rate === null ? '—' : bbl(r.rate)}<small>bbl/d</small></div>
            <div className={'h' + (devDown ? ' down' : '')}>{r.dev !== null ? `${pct(r.dev)} vs esperado` : '—'}</div>
          </div>
          <div>
            <div className="k">Tempo produzindo</div>
            <div className="v">{share(r.uptime)}</div>
            <div className={'h' + (upDown ? ' down' : '')}>normal {share(r.targetUptime)}</div>
          </div>
          <div>
            <div className="k">Petróleo em {monthShort(r.period)}</div>
            <div className="v">{bbl(r.petroleum)}<small>bbl/d</small></div>
            <div className={'h' + (change === null ? '' : change < 0 ? ' down' : ' up')}>{change !== null ? `${pct(change)} vs mês ant.` : '—'}</div>
          </div>
        </StatRow>
        <Actions>
          {r.decision ? (
            <>
              <ActionButton icon="undo" onClick={async () => { if (await undo(r.wellId)) toast.info('Alerta reaberto', `O poço ${r.wellId} voltou para a fila.`) }}>Reabrir alerta</ActionButton>
              {status === 'Visita marcada' && <ActionButton icon="check" variant="primary" onClick={() => openAction('finish')}>Registrar visita</ActionButton>}
            </>
          ) : (
            <>
              <ActionButton icon="calendar" variant="primary" onClick={() => openAction('visit')}>Marcar para visita</ActionButton>
              <ActionButton icon="close" onClick={() => openAction('dismiss')}>Descartar alerta</ActionButton>
            </>
          )}
        </Actions>
      </Card>


      <Card title="Por que está nessa posição">
        <ReasonList reasons={r.reasons} />
        <Details>
          <summary>Ver detalhes do cálculo<Icon name="caretDown" size={14} className="" /></summary>
          <div className="inner">
            <Section>
              <h3>Poço</h3>
              <KeyValues>
                <div><dt>Bacia</dt><dd>{r.basin} · {r.state}</dd></div>
                {r.installation && <div><dt>Instalação</dt><dd>{r.installation}</dd></div>}
                {r.api !== null && r.api > 0 && <div><dt>Grau API</dt><dd>{fmt(r.api, 1)}</dd></div>}
                <div><dt>Horas produzindo</dt><dd>{fmt(r.hours)} h</dd></div>
                <div><dt>Água</dt><dd>{bbl(r.water)} bbl/d<small>BSW {share(r.bsw)}</small></dd></div>
                <div><dt>Gás</dt><dd>{fmt(r.gas, r.gas < 10 ? 2 : 1)} mil m³/d</dd></div>
                <div><dt>Vazão esperada</dt><dd>{expectedRateLine === null ? '—' : `${bbl(expectedRateLine)} bbl/d`}<small>{expectedSourceText}</small></dd></div>
              </KeyValues>
            </Section>

            <Section>
              <h3>Como o esperado foi calculado</h3>
              {multi ? (
                <>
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
                </>
              ) : (
                <p className="note"><Icon name="info" size={15} className="" />Com um mês importado, a fila usa o tempo parado e a comparação com os poços parecidos. Importe os meses anteriores para ajustar a curva de declínio.</p>
              )}
            </Section>

            <Section>
              <h3>Comparado aos parecidos <small>{r.peers.count} poços · {r.peers.operators} operadoras</small></h3>
              <p className="caption" style={{ marginBottom: 14 }}>{peerCriterionText(r.peers, r.basin, r.state)}{r.peers.rate !== null && ` Vazão mediana no mês: ${bbl(r.peers.rate)} bbl por dia produzido.`}</p>
              <div className="meters">
                <Meter label="Tempo produzindo" value={r.uptime} display={share(r.uptime)} reference={r.peers.uptime} referenceLabel={`Mediana dos parecidos: ${share(r.peers.uptime)}`} tone={r.peers.uptime !== null && r.uptime < r.peers.uptime - params.uptimeGap / 100 ? 'amber' : 'primary'} />
                <Meter label="Água no fluido (BSW)" value={r.bsw} display={share(r.bsw)} reference={r.peers.bsw} referenceLabel={`Mediana dos parecidos: ${share(r.peers.bsw)}`} tone={r.bsw !== null && r.peers.bsw !== null && r.bsw - r.peers.bsw >= params.waterMargin / 100 ? 'amber' : 'primary'} />
                {r.peers.factor !== null && (
                  <Meter label="Variação no mês" value={0.5 + (change ?? 0)} display={change === null ? '—' : pct(change)} reference={0.5 + (r.peers.factor - 1)} referenceLabel={`Parecidos variaram ${pct(r.peers.factor - 1)}`} tone={change !== null && change < r.peers.factor - 1 - params.variationGap / 100 ? 'amber' : 'primary'} />
                )}
              </div>
            </Section>

            {r.loss > 0 && (
              <Section>
                <h3>De onde vem o R$ em risco</h3>
                <KeyValues>
                  <div><dt>Vazão abaixo do esperado</dt><dd>{bbl(r.rateLossBbl)} bbl/dia</dd></div>
                  <div><dt>Horas paradas além do normal</dt><dd>{bbl(r.downtimeLossBbl)} bbl/dia</dd></div>
                  {r.confianca === 'baixa' && <div><dt>Peso na fila (confiança baixa ×{fmt(params.confidenceWeight, 2)})</dt><dd>{money(r.adjustedLoss)}/mês</dd></div>}
                </KeyValues>
              </Section>
            )}
          </div>
        </Details>
      </Card>

      <DecisionModal
        open={action !== null}
        title={ACTIONS[shown].title}
        wellId={r.wellId}
        optional={shown === 'visit'}
        saving={saving}
        onClose={() => setAction(null)}
        onSubmit={submit}
      />
    </Column>
  )
}
