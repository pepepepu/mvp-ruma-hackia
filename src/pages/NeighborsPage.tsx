import { useMemo } from 'react'
import styled from 'styled-components'
import { Card, TableCard } from '../components/cards'
import { SelectField } from '../components/forms'
import { MainScreenTemplate, NoDataState } from '../components/screen'
import { BarList, Meter } from '../components/viz'
import { basinPeers, bswOf, summarizeOperators, uptimeOf } from '../domain/analysis'
import { bbl, fmt, pct, share } from '../domain/format'
import { useRuma } from '../state/useRuma'
import { theme as t } from '../theme/tokens'

const Grid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr);
  gap: 16px;
  align-items: start;
  @media (max-width: 1100px) { grid-template-columns: 1fr; }
`
const Compare = styled.div`
  display: grid;
  gap: 18px;
  .big { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .big div { padding: 14px; border-radius: 12px; background: ${t.color.surfaceAlt}; border: 1px solid ${t.color.borderSoft}; }
  .big small { display: block; font-size: 12px; color: ${t.color.muted}; }
  .big b { display: block; margin-top: 4px; font-size: 22px; letter-spacing: -0.03em; color: ${t.color.text}; }
  .big div:first-child b { color: ${t.color.primaryText}; }
`
export function NeighborsPage() {
  const { base, status, ranked, current: r, select, reload, loadedAt, period, settings } = useRuma()
  const peers = useMemo(() => (base && r ? basinPeers(base, r.well) : []), [base, r])
  const operators = useMemo(() => (base && r ? summarizeOperators(base, r.well.basin) : []), [base, r])
  const multi = (base?.periods.length ?? 0) > 1
  const prev = base?.periods.at(-2)

  return (
    <MainScreenTemplate
      icon="peers"
      eyebrow="Operação"
      title="Vizinhos comparáveis"
      subtitle={r ? `Poços de outras operadoras na bacia ${r.well.basin}, comparados com ${r.id}.` : 'Compare um poço com outras operadoras da mesma bacia.'}
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status === 'loading' ? 'loading' : 'ready'}
      empty={(!base || !r) && <NoDataState />}
      actions={r && (
        <SelectField icon="well" aria-label="Poço de referência" value={r.id} onChange={(e) => select(e.target.value)} options={ranked.map((w) => ({ value: w.id, label: `${w.id} · ${w.well.field}` }))} />
      )}
    >
      {r && period && (
        <>
          <Grid data-reveal>
            <Card title={r.id} eyebrow="Seu poço × bacia" subtitle={`${r.well.field} · ${settings.operator}`} icon="well" reveal={false}>
              <Compare>
                <div className="big">
                  <div><small>Petróleo do poço</small><b>{bbl(r.petroleum)} bbl/d</b></div>
                  <div><small>Mediana dos vizinhos</small><b>{r.peers.petroleum === null ? '—' : bbl(r.peers.petroleum) + ' bbl/d'}</b></div>
                </div>
                <Meter label="Tempo produzindo" value={r.uptime} display={share(r.uptime)} reference={r.peers.uptime} referenceLabel={`Vizinhos: ${share(r.peers.uptime)}`} tone={r.peers.uptime !== null && r.uptime < r.peers.uptime - 0.2 ? 'amber' : 'primary'} />
                <Meter label="Água no fluido (BSW)" value={r.bsw} display={share(r.bsw)} reference={r.peers.bsw} referenceLabel={`Vizinhos: ${share(r.peers.bsw)}`} tone={r.bsw !== null && r.peers.bsw !== null && r.bsw - r.peers.bsw >= 0.15 ? 'amber' : 'primary'} />
                {r.peers.factor !== null && (
                  <Meter label="Variação no mês" value={0.5 + (r.previous ? r.petroleum / r.previous - 1 : 0)} display={r.previous ? pct(r.petroleum / r.previous - 1) : '—'} reference={0.5 + r.peers.factor - 1} referenceLabel={`Vizinhos: ${pct(r.peers.factor - 1)}`} />
                )}
              </Compare>
            </Card>
            <Card title={`Operadoras na bacia ${r.well.basin}`} subtitle="Petróleo total no mês (bbl/dia), mediana por poço e BSW" icon="operator" reveal={false}>
              <BarList
                items={operators.slice(0, 8).map((o) => ({
                  key: o.operator,
                  label: o.operator,
                  value: o.petroleum,
                  display: bbl(o.petroleum, 0),
                  highlight: o.operator === settings.operator,
                  detail: `${fmt(o.wells)} poços · ${o.perWell === null ? '—' : bbl(o.perWell)} bbl/d por poço · BSW ${share(o.bsw)} · operação ${share(o.uptime)}`,
                }))}
              />
            </Card>
          </Grid>
          <div data-reveal>
            <TableCard
              title="Vizinhos mais parecidos"
              subtitle={`${fmt(peers.length)} poços de outras operadoras, ordenados pela produção mais próxima de ${r.id}`}
              icon="peers"
              table={{
                rows: peers,
                rowKey: (w) => w.id,
                noun: 'vizinhos',
                pageSize: 10,
                resetKey: r.id,
                columns: [
                  { id: 'id', header: 'Poço', cell: (w) => <strong>{w.id}</strong> },
                  { id: 'op', header: 'Operador', cell: (w) => w.operator },
                  { id: 'field', header: 'Campo', cell: (w) => w.field, muted: true },
                  { id: 'oil', header: 'Petróleo (bbl/d)', align: 'right', cell: (w) => bbl(w.months[period].petroleum) },
                  { id: 'bsw', header: 'BSW', align: 'right', cell: (w) => share(bswOf(w.months[period].petroleum, w.months[period].water)) },
                  { id: 'up', header: 'Tempo produzindo', align: 'right', cell: (w) => share(uptimeOf(w.months[period].hours, period)) },
                  ...(multi && prev
                    ? [{ id: 'var', header: 'Variação', align: 'right' as const, cell: (w: (typeof peers)[number]) => ((w.months[prev]?.petroleum ?? 0) > 0 ? pct(w.months[period].petroleum / w.months[prev].petroleum - 1) : '—') }]
                    : []),
                ],
              }}
            />
          </div>
        </>
      )}
    </MainScreenTemplate>
  )
}
