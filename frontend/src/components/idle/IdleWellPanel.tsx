import { lazy, Suspense, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { errorMessage } from '../../api/client'
import { deleteIdleDecision, getIdleWell, putIdleDecision } from '../../api/ruma'
import type { IdleDecisionStatus, IdleDetail, IdleEvaluation, IdleSignal } from '../../api/types'
import { useApiData } from '../../api/useApiData'
import { bbl, fmt, monthLabel, moneyShort, monthShort, share } from '../../domain/format'
import type { ReasonKind } from '../../domain/types'
import { useRuma } from '../../state/useRuma'
import { numeric, t } from '../../theme/tokens'
import { Icon } from '../Icon'
import { useToast } from '../toast'
import { Button, Card, CardMessage, Modal } from '../ui'
import { ReasonList, StemChart } from '../viz'
import { ConfidencePill, DecisionPill } from './pills'
import { DossierModal } from './DossierModal'

const NeighborsMap = lazy(() => import('./NeighborsMap').then((m) => ({ default: m.NeighborsMap })))

const Section = styled.section`
  & + & { margin-top: 22px; padding-top: 20px; border-top: 1px solid ${t.c.lineSoft}; }
  h3 { margin: 0 0 12px; font-size: 13px; font-weight: 600; color: ${t.c.text}; }
  p { margin: 0; font-size: 13px; line-height: 1.6; color: ${t.c.muted}; }
  p + p { margin-top: 8px; }
`
/** Faixa da estimativa: pessimista a otimista, o provável marcado e a vazão de antes como referência. */
const Range = styled.div`
  position: relative;
  height: 46px;
  margin: 6px 0 2px;
  .track { position: absolute; left: 0; right: 0; top: 16px; height: 8px; border-radius: ${t.radius.pill}; background: ${t.c.sunken}; }
  .band { position: absolute; top: 16px; height: 8px; border-radius: ${t.radius.pill}; background: ${t.c.accentLine}; }
  .mark { position: absolute; top: 10px; width: 3px; height: 20px; margin-left: -1.5px; border-radius: 2px; background: ${t.c.accent}; }
  .before { position: absolute; top: 8px; width: 0; height: 24px; margin-left: -1px; border-left: 2px dashed ${t.c.ink}; }
  .lbl { position: absolute; top: 32px; transform: translateX(-50%); font-size: 11px; font-weight: 600; color: ${t.c.muted}; white-space: nowrap; ${numeric} }
  .lbl.top { top: -8px; color: ${t.c.text}; }
`
const Summary = styled.p`
  && { margin: 0 0 8px; font-size: 14.5px; line-height: 1.6; color: ${t.c.text2}; }
  b { font-weight: 600; color: ${t.c.text}; }
  > span:last-child { margin-left: 2px; vertical-align: 1px; }
`
/** Detalhes recolhidos: abrem só quando a pessoa quer saber mais. */
const More = styled.div`
  margin-top: 22px;
  border-top: 1px solid ${t.c.lineSoft};
  details { border-bottom: 1px solid ${t.c.lineSoft}; }
  details:last-child { border-bottom: 0; }
  summary { display: flex; align-items: center; justify-content: space-between; padding: 14px 0; font-size: 13.5px; font-weight: 600; color: ${t.c.text}; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: '+'; display: grid; place-items: center; width: 26px; height: 26px; border-radius: ${t.radius.pill}; background: ${t.c.sunken}; font-size: 15px; color: ${t.c.text2}; }
  details[open] summary::after { content: '−'; background: ${t.c.ink}; color: ${t.c.onInk}; }
  details > :not(summary) { margin-bottom: 14px; }
  p { margin: 0 0 8px; font-size: 13px; line-height: 1.6; color: ${t.c.muted}; }
  ul.reasons { margin: 0 0 8px; padding-left: 18px; font-size: 13px; color: ${t.c.muted}; }
  @media print { details { display: none; } }
`
const Neighbors = styled.table`
  width: 100%;
  margin-top: 12px;
  border-collapse: collapse;
  font-size: 12.5px;
  ${numeric}
  th, td { padding: 9px 6px; border-bottom: 1px solid ${t.c.lineSoft}; text-align: left; white-space: nowrap; }
  th { font-size: 12px; font-weight: 500; color: ${t.c.muted}; }
  td { color: ${t.c.text2}; }
  td.r, th.r { text-align: right; }
  td small { display: block; color: ${t.c.subtle}; font-size: 11px; }
  tr:last-child td { border-bottom: 0; }
`
const Buttons = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`
const QueueLink = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  height: 30px;
  padding: 0 12px;
  border-radius: ${t.radius.pill};
  background: ${t.c.accentSoft};
  box-shadow: inset 0 0 0 1px ${t.c.accentLine};
  color: ${t.c.accentText};
  font-size: 12.5px;
  font-weight: 600;
  &:hover { background: ${t.c.accentLine}; }
`
const Form = styled.form`
  display: grid;
  gap: 16px;
  label { display: grid; gap: 8px; font-size: 13px; font-weight: 600; color: ${t.c.text}; }
  label small { font-weight: 400; color: ${t.c.subtle}; }
  textarea { width: 100%; margin: 0; padding: 14px 16px; border-radius: ${t.radius.inner}; border: 0; background: ${t.c.sunken}; color: ${t.c.text}; font: 14px ${t.font}; resize: vertical; }
  textarea:focus { outline: 2px solid var(--focus); outline-offset: 0; }
  .buttons { display: flex; justify-content: flex-end; gap: 8px; }
`

const SIGNAL_KIND: Record<IdleSignal['kind'], ReasonKind> = { water: 'water', downtime: 'downtime', decline: 'trend', collective: 'stopped', short: 'confidence' }

function methodText(d: Pick<IdleDetail, 'method'>, ev: IdleEvaluation | null): string {
  if (d.method === 'neighbors') return 'Sem produção no período: a estimativa é a vazão dos vizinhos produzindo (de 25% a 75%), com desconto.'
  if (d.method === 'model')
    return `Modelo treinado com ${fmt(ev?.samples ?? 0)} casos reais de poços que voltaram a produzir. No teste, errou ${share(ev?.modelError ?? null)} na vazão, contra ${share(ev?.baselineError ?? null)} da referência.`
  return `Referência medida em ${fmt(ev?.samples ?? 0)} casos reais de poços que voltaram a produzir: na mediana, eles voltam com ${share(ev?.baselineFactor ?? null)} da vazão de antes.${ev?.ready ? ` O modelo com os sinais do poço errou mais que ela no teste (${share(ev.modelError)} contra ${share(ev.baselineError)}), então não é usado.` : ''}`
}

type Pending = { status: IdleDecisionStatus; title: string; required: boolean } | null

export function IdleWellPanel({ wellId, evaluation, audience, onChanged }: { wellId: string; evaluation: IdleEvaluation | null; audience: 'operator' | 'buyer'; onChanged: () => void }) {
  const { settings, updateSettings, select } = useRuma()
  const navigate = useNavigate()
  const toast = useToast()
  const [rev, setRev] = useState(0)
  const [pending, setPending] = useState<Pending>(null)
  const [saving, setSaving] = useState(false)
  const [dossier, setDossier] = useState(false)
  const [showNeighbors, setShowNeighbors] = useState(false)
  const res = useApiData((signal) => getIdleWell(wellId, signal), [wellId, rev])
  const d = res.data?.wellId === wellId ? res.data : undefined

  if (!d) return <Card title={wellId}><CardMessage>{res.error ?? 'Carregando o poço…'}</CardMessage></Card>

  const history = d.layer === 'history'
  const max = Math.max(d.high, d.preRate ?? 0, d.peerMedianRate ?? 0) * 1.08 || 1
  const at = (v: number) => `${Math.min(100, (v / max) * 100)}%`

  const decide = async (status: IdleDecisionStatus, note: string) => {
    setSaving(true)
    try {
      await putIdleDecision(d.wellId, status, note)
      toast.success(`${d.wellId}: ${status}`)
      setPending(null)
      setRev((r) => r + 1)
      onChanged()
    } catch (err) {
      toast.error('Não foi possível registrar a decisão', errorMessage(err))
    } finally {
      setSaving(false)
    }
  }
  const reopen = async () => {
    try {
      await deleteIdleDecision(d.wellId)
      setRev((r) => r + 1)
      onChanged()
    } catch (err) {
      toast.error('Não foi possível reabrir', errorMessage(err))
    }
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!pending) return
    void decide(pending.status, String(new FormData(e.currentTarget).get('note') ?? ''))
  }
  const goQueue = async () => {
    if (d.operator && d.operator !== settings.operator) await updateSettings({ operator: d.operator, field: '' })
    select(d.wellId)
    navigate('/fila')
  }

  return (
    <>
      <Card
        title={d.wellId}
        eyebrow={history ? 'Poço parado' : 'Só cadastro'}
        subtitle={`${d.field} · ${d.operator || 'operadora não informada'}`}
        actions={<Button icon="report" variant="solid" onClick={() => setDossier(true)}>Gerar dossiê</Button>}
      >
        <Section>
          <Summary>
            {history ? (
              <>Parado há <b>{d.monthsIdle} {d.monthsIdle === 1 ? 'mês' : 'meses'}</b> (última produção em {monthShort(d.lastPeriod!)}); produzia <b>{bbl(d.preRate ?? 0)} bbl/d</b>{d.preBsw !== null && <> com BSW de {share(d.preBsw)}</>}. </>
            ) : (
              <>Fechado no cadastro da ANP, sem produção no período. Pela vazão de {fmt(d.peers)} vizinhos, </>
            )}
            {history ? 'Deve voltar com cerca de ' : 'renderia cerca de '}<b>{bbl(d.probable)} bbl/d</b>, ou <b>{moneyShort(d.revenueYear)} por ano</b>. <ConfidencePill level={d.confidence} />
          </Summary>
          <Range aria-label={`Faixa estimada de ${bbl(d.low)} a ${bbl(d.high)} bbl/d, provável ${bbl(d.probable)}`}>
            <div className="track" />
            <div className="band" style={{ left: at(d.low), width: `calc(${at(d.high)} - ${at(d.low)})` }} />
            <div className="mark" style={{ left: at(d.probable) }} />
            <span className="lbl" style={{ left: at(d.probable) }}>provável {bbl(d.probable)}</span>
            {d.preRate !== null && (
              <>
                <div className="before" style={{ left: at(d.preRate) }} />
                <span className="lbl top" style={{ left: at(d.preRate) }}>antes {bbl(d.preRate)}</span>
              </>
            )}
          </Range>
          <p>Faixa de {bbl(d.low)} bbl/d (pessimista) a {bbl(d.high)} bbl/d (otimista), por dia produzido. A receita considera {share(evaluation?.uptime ?? 1)} do tempo operando.</p>
        </Section>

        {history && (
          <Section>
            <h3>Por que parou? · hipóteses</h3>
            <ReasonList reasons={d.signals.map((s) => ({ kind: SIGNAL_KIND[s.kind], tone: 'amber' as const, text: s.text }))} empty="Nenhum sinal claro nos meses antes da parada. A causa precisa ser levantada em campo." />
          </Section>
        )}

        <Section>
          <h3>Decisão da equipe</h3>
          {d.decision ? (
            <>
              <p><DecisionPill status={d.decision.status} /> em {new Date(d.decision.decidedAt).toLocaleDateString('pt-BR')}{d.decision.note ? ` · ${d.decision.note}` : ''}</p>
              <Buttons style={{ marginTop: 10 }}>
                {d.decision.status === 'Avaliar reativação' && <Button icon="check" variant="solid" onClick={() => setPending({ status: 'Reativação proposta', title: 'Propor reativação', required: false })}>Propor reativação</Button>}
                <Button icon="undo" onClick={reopen}>Reabrir</Button>
              </Buttons>
            </>
          ) : (
            <Buttons>
              <Button icon="eye" onClick={() => setPending({ status: 'Avaliar reativação', title: 'Avaliar reativação', required: false })}>Avaliar</Button>
              <Button icon="check" onClick={() => setPending({ status: 'Reativação proposta', title: 'Propor reativação', required: false })}>Propor reativação</Button>
              <Button icon="close" variant="ghost" onClick={() => setPending({ status: 'Descartado', title: 'Descartar poço', required: true })}>Descartar</Button>
            </Buttons>
          )}
          {d.inQueue && (
            <QueueLink type="button" onClick={goQueue}><Icon name="queue" size={14} />Também na fila de investigação · abrir</QueueLink>
          )}
        </Section>

        <More>
          <details>
            <summary>Por que esse número?</summary>
            <p>{methodText(d, evaluation)}</p>
            {evaluation?.coverage != null && d.method !== 'neighbors' && <p>No teste, a faixa pessimista a otimista acertou {share(evaluation.coverage)} das voltas reais.</p>}
            <p>Confiança {d.confidence}:</p>
            <ul className="reasons">{d.confidenceReasons.map((r) => <li key={r}>{r}</li>)}</ul>
            {d.drivers.length > 0 && <p>O que mais pesou: {d.drivers.map((x) => `${x.label.toLowerCase()} (${x.weight > 0 ? '↑' : '↓'})`).join(', ')}.</p>}
          </details>
          <details onToggle={(e) => setShowNeighbors(e.currentTarget.open)}>
            <summary>Vizinhos produzindo · {fmt(d.peers)}</summary>
            {showNeighbors && d.latitude !== null && d.longitude !== null && d.neighbors.length > 0 && (
              <Suspense fallback={null}>
                <NeighborsMap wellId={d.wellId} latitude={d.latitude} longitude={d.longitude} neighbors={d.neighbors} />
              </Suspense>
            )}
            {d.neighbors.length ? (
              <Neighbors>
                <thead><tr><th>Poço</th><th className="r">Distância</th><th className="r">Vazão</th></tr></thead>
                <tbody>
                  {d.neighbors.slice(0, 8).map((n) => (
                    <tr key={n.wellId}>
                      <td>{n.wellId}<small>{n.operator}{n.sameFormation ? ' · mesma formação' : ''}</small></td>
                      <td className="r">{n.distanceKm === null ? 'mesmo campo' : `${fmt(n.distanceKm, 1)} km`}</td>
                      <td className="r">{n.rate === null ? '—' : `${bbl(n.rate)} bbl/d`}</td>
                    </tr>
                  ))}
                </tbody>
              </Neighbors>
            ) : (
              <p>Nenhum vizinho com características parecidas produziu no último mês.</p>
            )}
          </details>
          {history && d.series.length > 1 && (
            <details>
              <summary>Produção no período</summary>
              <StemChart
                height={180}
                aria-label={`Petróleo de ${d.wellId} mês a mês`}
                items={d.series.map((s) => ({
                  key: s.period,
                  label: monthShort(s.period).slice(0, 3),
                  value: s.petroleum,
                  display: s.petroleum ? `${bbl(s.petroleum)} bbl/d` : 'Sem produção',
                  caption: `${monthLabel(s.period)}${s.water ? ` · água ${bbl(s.water)} bbl/d` : ''}`,
                  dim: !s.petroleum,
                }))}
              />
            </details>
          )}
        </More>
      </Card>

      <Modal open={!!pending} eyebrow={`Poço ${d.wellId}`} title={pending?.title ?? ''} onClose={() => setPending(null)}>
        <Form onSubmit={submit}>
          <label>
            <span>{pending?.required ? 'Motivo do descarte' : 'Observação'} {!pending?.required && <small>(opcional)</small>}</span>
            <textarea name="note" rows={4} maxLength={500} required={pending?.required} placeholder="O que a equipe precisa saber sobre esta decisão?" autoFocus />
          </label>
          <div className="buttons">
            <Button type="button" onClick={() => setPending(null)}>Cancelar</Button>
            <Button type="submit" variant="solid" icon="check" disabled={saving}>{saving ? 'Salvando…' : 'Confirmar'}</Button>
          </div>
        </Form>
      </Modal>

      <DossierModal
        open={dossier}
        onClose={() => setDossier(false)}
        input={{ wellId: d.wellId, audience }}
        title={`Dossiê de reativação · ${d.wellId}`}
        eyebrow={audience === 'buyer' ? 'Para quem avalia o campo' : 'Para a operação'}
      />
    </>
  )
}
