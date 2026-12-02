import styled from 'styled-components'
import { getNeighbors, getQueueWell, getWellOptions } from '../api/ruma'
import type { NeighborWell } from '../api/types'
import { useApiData, usePage } from '../api/useApiData'
import { Card, CardMessage, TableCard, WellCell } from '../components/cards'
import { SelectField } from '../components/forms'
import { MainScreenTemplate, NoDataState, ScrollColumn, Split } from '../components/screen'
import { BarList, Meter } from '../components/viz'
import { bbl, fmt, pct, share } from '../domain/format'
import { peerCriterionText } from '../domain/peers'
import { useRuma } from '../state/useRuma'
import { theme as t } from '../theme/tokens'

const Compare = styled.div`
  display: grid;
  gap: 18px;
  /* Mesmo resumo em números da Fila: dois valores lado a lado, separados por uma divisória fina. */
  .big { display: grid; grid-template-columns: 1fr 1fr; padding-bottom: 18px; border-bottom: 1px solid ${t.color.borderSoft}; }
  .big div { min-width: 0; padding: 0 16px; }
  .big div:first-child { padding-left: 0; }
  .big div + div { border-left: 1px solid ${t.color.borderSoft}; }
  .big small { display: block; font-size: 12.5px; font-weight: 500; color: ${t.color.muted}; }
  .big b { display: block; margin-top: 4px; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; color: ${t.color.text}; }
  .big div:first-child b { color: ${t.color.primaryText}; }
  .big b span { margin-left: 4px; font-size: 12px; font-weight: 600; letter-spacing: 0; color: ${t.color.subtle}; }
`
const PAGE_SIZE = 20

export function NeighborsPage() {
  const { hasData, status, error, currentId, select, reload, loadedAt, settings, version, params } = useRuma()
  const uptimeGap = (params?.uptimeGap ?? 0) / 100
  const waterMargin = (params?.waterMargin ?? 0) / 100
  const [page, setPage] = usePage(currentId ?? '')

  const options = useApiData(settings.operator ? (signal) => getWellOptions(settings, signal) : null, [settings.operator, settings.field, version])
  const detail = useApiData(currentId ? (signal) => getQueueWell(settings, currentId, signal) : null, [currentId, settings.operator, settings.field, version])
  const neighbors = useApiData(currentId ? (signal) => getNeighbors(currentId, page, PAGE_SIZE, signal) : null, [currentId, page, version])

  const r = detail.data?.wellId === currentId ? detail.data : undefined
  const nb = neighbors.data?.wellId === currentId ? neighbors.data : undefined
  const multi = !!nb?.previousPeriod

  return (
    <MainScreenTemplate
      fit
      title="Poços parecidos"
      info={nb ? peerCriterionText(nb, nb.basin, r?.state ?? '') : 'Compare um poço com poços parecidos de outras operadoras.'}
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      empty={(!hasData || !currentId) && <NoDataState />}
      actions={!!options.data?.data.length && currentId && (
        <SelectField
          icon="well"
          aria-label="Poço de referência"
          value={currentId}
          onChange={select}
          options={options.data.data.map((w) => ({ value: w.wellId, label: `${w.rank}º · ${w.wellId} · ${w.field}` }))}
        />
      )}
    >
      {!r || !nb ? (
        <Card title={currentId ?? 'Poço'}>
          <CardMessage>{detail.error ?? neighbors.error ?? 'Carregando poços parecidos…'}</CardMessage>
        </Card>
      ) : (
        <Split $cols="minmax(0, 1.8fr) minmax(320px, 1fr)">
          <TableCard
            fill
            title="Poços parecidos"
            subtitle={`${fmt(nb.peers.meta.total)} poços · bbl por dia produzido`}
            info={`Do mais próximo ao mais distante da vazão base de ${r.wellId}${nb.baseRate !== null ? ` (${bbl(nb.baseRate)} bbl por dia produzido)` : ''}.`}
            table={{
              rows: nb.peers.data,
              rowKey: (w) => w.wellId,
              noun: 'poços parecidos',
              pageSize: PAGE_SIZE,
              total: nb.peers.meta.total,
              page,
              onPageChange: setPage,
              loading: neighbors.loading,
              columns: [
                { id: 'id', header: 'Poço', cell: (w) => <WellCell><b>{w.wellId}</b><small title={`${w.operator} · ${w.field}`}>{w.operator} · {w.field}</small></WellCell> },
                { id: 'base', header: 'Vazão base', align: 'right', cell: (w) => bbl(w.baseRate), muted: true },
                { id: 'rate', header: 'Vazão no mês', align: 'right', cell: (w) => <b>{w.rate === null ? '—' : bbl(w.rate)}</b> },
                { id: 'oil', header: 'Petróleo', align: 'right', cell: (w) => bbl(w.petroleum) },
                { id: 'bsw', header: 'BSW', align: 'right', cell: (w) => share(w.bsw), muted: true },
                { id: 'up', header: 'Operação', align: 'right', cell: (w) => share(w.uptime), muted: true },
                ...(multi ? [{ id: 'var', header: 'Variação', align: 'right' as const, cell: (w: NeighborWell) => (w.change === null ? '—' : pct(w.change)) }] : []),
              ],
            }}
          />

          <ScrollColumn>
            <Card title={r.wellId} eyebrow="Seu poço × parecidos" subtitle={`${r.field} · ${settings.operator}`}>
              <Compare>
                <div className="big">
                  <div><small>Vazão por dia produzido</small><b>{r.rate === null ? '—' : <>{bbl(r.rate)}<span>bbl/d</span></>}</b></div>
                  <div><small>Mediana dos parecidos</small><b>{r.peers.rate === null ? '—' : <>{bbl(r.peers.rate)}<span>bbl/d</span></>}</b></div>
                </div>
                <Meter label="Tempo produzindo" value={r.uptime} display={share(r.uptime)} reference={r.peers.uptime} referenceLabel={`Parecidos: ${share(r.peers.uptime)}`} tone={r.peers.uptime !== null && r.uptime < r.peers.uptime - uptimeGap ? 'amber' : 'primary'} />
                <Meter label="Água no fluido (BSW)" value={r.bsw} display={share(r.bsw)} reference={r.peers.bsw} referenceLabel={`Parecidos: ${share(r.peers.bsw)}`} tone={r.bsw !== null && r.peers.bsw !== null && r.bsw - r.peers.bsw >= waterMargin ? 'amber' : 'primary'} />
                {r.peers.factor !== null && (
                  <Meter label="Variação no mês" value={0.5 + (r.previous ? r.petroleum / r.previous - 1 : 0)} display={r.previous ? pct(r.petroleum / r.previous - 1) : '—'} reference={0.5 + r.peers.factor - 1} referenceLabel={`Parecidos: ${pct(r.peers.factor - 1)}`} />
                )}
              </Compare>
            </Card>
            <Card title={`Operadoras na bacia ${nb.basin}`} info="Petróleo total no mês (bbl/dia), mediana por poço e BSW">
              <BarList
                items={nb.operators.slice(0, 8).map((o) => ({
                  key: o.operator,
                  label: o.operator,
                  value: o.petroleum,
                  display: bbl(o.petroleum, 0),
                  highlight: o.operator === settings.operator,
                  detail: `${fmt(o.wells)} poços · ${o.perWell === null ? '—' : bbl(o.perWell)} bbl/d por poço · BSW ${share(o.bsw)} · operação ${share(o.uptime)}`,
                }))}
              />
            </Card>
          </ScrollColumn>
        </Split>
      )}
    </MainScreenTemplate>
  )
}
