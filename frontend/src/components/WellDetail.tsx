import { useState, type FormEvent } from 'react'
import styled from 'styled-components'
import { getQueueWell } from '../api/ruma'
import { useApiData } from '../api/useApiData'
import { bbl, fmt, money, moneyShort, monthLabel, monthShort, pct, share } from '../domain/format'
import { EXPECTED_SOURCE_TEXT, peerCriterionText } from '../domain/peers'
import type { DecisionStatus } from '../domain/types'
import { useParams, useRuma } from '../state/useRuma'
import { MOBILE, numeric, t } from '../theme/tokens'
import { Icon } from './Icon'
import { useToast } from './toast'
import { Button, Card, CardMessage, Kpi, ListRow, ListRows, Modal, StatusTag } from './ui'
import { Legend, Meter, ReasonList, StemChart, type LegendKind } from './viz'

type Action = 'visit' | 'dismiss' | 'finish'
const ACTIONS: Record<Action, { status: DecisionStatus; title: string }> = {
  visit: { status: 'Visita marcada', title: 'Marcar visita' },
  dismiss: { status: 'Descartado', title: 'Descartar alerta' },
  finish: { status: 'Visitado', title: 'Registrar visita' },
}

/** Seção do detalhe do cálculo: título pequeno e conteúdo. */
const Section = styled.section`
  & + & { margin-top: 22px; padding-top: 20px; border-top: 1px solid ${t.c.lineSoft}; }
  h3 { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin: 0 0 12px; font-size: 13px; font-weight: 600; color: ${t.c.text}; }
  h3 small { font-size: 12px; font-weight: 500; color: ${t.c.muted}; }
  .meters { display: grid; gap: 18px; }
  .caption { font-size: 13px; line-height: 1.6; color: ${t.c.muted}; }
  .caption code { padding: 2px 8px; border-radius: ${t.radius.pill}; background: ${t.c.sunken}; font: 600 12px ui-monospace, SFMono-Regular, Menlo, monospace; color: ${t.c.text}; }
`
const Note = styled.p`
  display: flex;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 18px;
  background: ${t.c.sunken};
  color: ${t.c.text2};
  font-size: 13px;
  line-height: 1.5;
  svg { flex: none; margin-top: 2px; }
`
/** Lista rótulo → valor. */
const KeyValues = styled.dl`
  display: grid;
  margin: 0;
  > div { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid ${t.c.lineSoft}; font-size: 13px; }
  > div:last-child { border-bottom: 0; }
  dt { color: ${t.c.muted}; }
  dd { margin: 0; font-weight: 600; color: ${t.c.text}; text-align: right; ${numeric} }
  dd small { margin-left: 6px; font-weight: 400; color: ${t.c.muted}; }
`
/** Quatro números do poço em grade 2 × 2, com divisórias finas. */
const Stats = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  > div { padding: 18px 0 18px 20px; }
  > div:nth-child(odd) { padding-left: 0; padding-right: 20px; border-right: 1px solid ${t.c.lineSoft}; }
  > div:nth-child(-n + 2) { padding-top: 0; border-bottom: 1px solid ${t.c.lineSoft}; }
  > div:nth-child(n + 3) { padding-bottom: 0; }
`
const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 22px;
  > button { flex: 1 1 150px; }
`
const Form = styled.form`
  display: grid;
  gap: 18px;
  label { display: grid; gap: 8px; font-size: 13px; font-weight: 600; color: ${t.c.text}; }
  label small { font-weight: 400; color: ${t.c.muted}; }
  textarea {
    width: 100%;
    padding: 14px 18px;
    border: 0;
    border-radius: 20px;
    background: ${t.c.sunken};
    color: ${t.c.text};
    font-size: 14px;
    resize: vertical;
    transition: background 0.2s ease, box-shadow 0.2s ease;
    &:focus { outline: none; background: ${t.c.surface}; box-shadow: inset 0 0 0 1px ${t.c.line}, 0 0 0 4px ${t.c.sunken}; }
  }
  .buttons { display: flex; justify-content: flex-end; gap: 8px; }
  ${MOBILE} { .buttons > * { flex: 1; } }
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
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="solid" icon="tick" disabled={saving}>{saving ? 'Salvando…' : 'Confirmar'}</Button>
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
  const { data: r, error, loading } = useApiData(currentId ? (signal) => getQueueWell(settings, currentId, signal) : null, [currentId, settings.operator, settings.field, version])

  if (!r || r.wellId !== currentId)
    return (
      <Card id="detail" title={currentId ?? 'Poço'} eyebrow="Poço selecionado">
        <CardMessage icon={error ? 'alert' : 'well'}>{error ?? (loading ? 'Carregando o poço…' : 'Selecione um poço na fila.')}</CardMessage>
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
  const devDown = r.dev !== null && r.dev <= -params.observeDrop / 100
  const upDown = r.uptime < params.uptimeBarLow / 100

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

  const legend: { label: string; kind: LegendKind }[] = [
    { label: 'Vazão por dia produzido', kind: 'dot' },
    ...(hasRise ? [{ label: riseLabel, kind: 'faded' as const }] : []),
    ...(expectedRateLine !== null ? [{ label: r.expectedSource === 'typical' ? 'Curva-tipo dos parecidos' : r.curve ? 'Curva ajustada' : 'Esperado', kind: 'dash' as const }] : []),
    ...(expectedRateLine !== null && (r.rate ?? 0) < expectedRateLine ? [{ label: 'Abaixo do esperado', kind: 'gap' as const }] : []),
    { label: 'Água', kind: 'block' },
  ]

  return (
    <>
      <Card
        id="detail"
        eyebrow={`${r.rank}º na fila · ${r.field}`}
        title={r.wellId}
        subtitle={multi ? 'Curva de declínio, em bbl por dia produzido' : r.wellOperatorName && r.wellOperatorName !== r.wellId ? `No operador: ${r.wellOperatorName}` : undefined}
        actions={<StatusTag status={status} size="md" />}
      >
        {multi ? (
          <>
            <StemChart
              key={r.wellId}
              height={250}
              aria-label={`Vazão de ${r.wellId} mês a mês`}
              items={r.series.map((s, i) => ({
                key: s.period,
                label: monthShort(s.period).slice(0, 3),
                value: s.rate,
                display: s.rate === null ? 'Sem produção' : `${bbl(s.rate)} bbl/d`,
                caption: monthLabel(s.period),
                dim: fitFrom !== null && i < fitFrom,
                flag: i === r.series.length - 1 && devDown,
              }))}
              overlay={curveLine}
              expected={expectedRateLine}
              background={r.series.map((s) => s.water)}
            />
            <div style={{ marginTop: 18 }}><Legend items={legend} /></div>
          </>
        ) : (
          <Note><Icon name="info" size={16} />Com um mês importado ainda não há curva de declínio. Importe os meses anteriores para ver o gráfico.</Note>
        )}
      </Card>

      <Card>
        <Stats>
          <Kpi size="sm" label="R$ em risco" value={r.loss > 0 ? moneyShort(r.loss) : 'R$ 0'} unit="/mês" hint={r.loss > 0 ? `${bbl(r.lossBbl)} bbl/dia` : 'sem perda'} hintTone={r.loss > 0 ? 'accent' : 'muted'} />
          <Kpi size="sm" label="Vazão por dia" value={r.rate === null ? '—' : bbl(r.rate)} unit="bbl/d" hint={r.dev !== null ? `${pct(r.dev)} vs esperado` : '—'} hintTone={devDown ? 'accent' : 'muted'} />
          <Kpi size="sm" label="Tempo produzindo" value={share(r.uptime)} hint={`normal ${share(r.targetUptime)}`} hintTone={upDown ? 'accent' : 'muted'} />
          <Kpi size="sm" label={`Petróleo em ${monthShort(r.period)}`} value={bbl(r.petroleum)} unit="bbl/d" hint={change !== null ? `${pct(change)} vs mês ant.` : '—'} hintTone={change !== null && change < 0 ? 'accent' : 'muted'} />
        </Stats>
        <Actions>
          {r.decision ? (
            <>
              <Button icon="undo" onClick={async () => { if (await undo(r.wellId)) toast.info('Alerta reaberto', `O poço ${r.wellId} voltou para a fila.`) }}>Reabrir alerta</Button>
              {status === 'Visita marcada' && <Button icon="tick" variant="solid" onClick={() => openAction('finish')}>Registrar visita</Button>}
            </>
          ) : (
            <>
              <Button icon="calendar" variant="solid" onClick={() => openAction('visit')}>Marcar para visita</Button>
              <Button icon="close" onClick={() => openAction('dismiss')}>Descartar alerta</Button>
            </>
          )}
        </Actions>
      </Card>

      <Card title="Por que está nessa posição" icon="target">
        <ReasonList reasons={r.reasons} />
        <ListRows style={{ marginTop: 14, borderTop: `1px solid ${t.c.lineSoft}` }}>
          <ListRow title="Detalhes do cálculo" subtitle="Curva, poços parecidos e origem do R$ em risco">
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
                r.expectedSource === 'typical' && r.typical ? (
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
                )
              ) : (
                <Note><Icon name="info" size={16} />Com um mês importado, a fila usa o tempo parado e a comparação com os poços parecidos. Importe os meses anteriores para ajustar a curva de declínio.</Note>
              )}
            </Section>

            <Section>
              <h3>Comparado aos parecidos <small>{r.peers.count} poços · {r.peers.operators} operadoras</small></h3>
              <p className="caption" style={{ marginBottom: 16 }}>{peerCriterionText(r.peers, r.basin, r.state)}{r.peers.rate !== null && ` Vazão mediana no mês: ${bbl(r.peers.rate)} bbl por dia produzido.`}</p>
              <div className="meters">
                <Meter label="Tempo produzindo" value={r.uptime} display={share(r.uptime)} reference={r.peers.uptime} referenceLabel={`Mediana dos parecidos: ${share(r.peers.uptime)}`} tone={r.peers.uptime !== null && r.uptime < r.peers.uptime - params.uptimeGap / 100 ? 'accent' : 'ink'} />
                <Meter label="Água no fluido (BSW)" value={r.bsw} display={share(r.bsw)} reference={r.peers.bsw} referenceLabel={`Mediana dos parecidos: ${share(r.peers.bsw)}`} tone={r.bsw !== null && r.peers.bsw !== null && r.bsw - r.peers.bsw >= params.waterMargin / 100 ? 'accent' : 'ink'} />
                {r.peers.factor !== null && (
                  <Meter label="Variação no mês" value={0.5 + (change ?? 0)} display={change === null ? '—' : pct(change)} reference={0.5 + (r.peers.factor - 1)} referenceLabel={`Parecidos variaram ${pct(r.peers.factor - 1)}`} tone={change !== null && change < r.peers.factor - 1 - params.variationGap / 100 ? 'accent' : 'ink'} />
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
          </ListRow>
        </ListRows>
      </Card>

      <DecisionModal open={action !== null} title={ACTIONS[shown].title} wellId={r.wellId} optional={shown === 'visit'} saving={saving} onClose={() => setAction(null)} onSubmit={submit} />
    </>
  )
}
