import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { getQueue } from '../api/ruma'
import type { QueueItem, StatusFilter } from '../api/types'
import { useApiData, useClampPage, useDebounced, usePage } from '../api/useApiData'
import { bbl, money, pct, share } from '../domain/format'
import { STATUSES } from '../domain/types'
import { useParams, useRuma } from '../state/useRuma'
import { theme as t } from '../theme/tokens'
import { Badge } from './Badge'
import { TableCard, type Column } from './cards'
import { SelectField, TextField } from './forms'

const FILTERS: [StatusFilter, string][] = [['all', 'Todas as situações'], ['priority', 'Prioritários'], ...STATUSES.map((s): [StatusFilter, string] => [s, s])]

const WellCell = styled.span`
  display: flex;
  flex-direction: column;
  gap: 1px;
  .name { display: flex; align-items: center; gap: 6px; }
  b { color: ${t.color.primaryText}; font-size: 13.5px; }
  small { color: ${t.color.muted}; font-size: 11.5px; }
`
const Tag = styled.span`
  display: inline-block;
  padding: 1px 7px;
  border-radius: 999px;
  background: ${t.color.tint};
  border: 1px solid ${t.color.borderSoft};
  color: ${t.color.muted};
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
`
/** "Poço novo · confiança baixa" para poço novo; nos demais casos, o motivo da confiança baixa. */
const confidenceTag = (r: QueueItem) => (r.confianca !== 'baixa' ? null : r.motivo_confianca?.startsWith('Poço novo') ? 'Poço novo · confiança baixa' : (r.motivo_confianca ?? 'Confiança baixa'))
const Uptime = styled.span<{ $low: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  i { position: relative; width: 34px; height: 6px; border-radius: 999px; background: ${t.color.borderSoft}; overflow: hidden; }
  i::after { content: ''; position: absolute; inset: 0; width: var(--w); border-radius: inherit; background: ${(p) => (p.$low ? t.color.amber : t.color.primary)}; }
`
const Delta = styled.span<{ $down: boolean }>`
  color: ${(p) => (p.$down ? t.color.amber : t.color.muted)};
  font-weight: ${(p) => (p.$down ? 700 : 500)};
`

/** Fila paginada no servidor: busca, filtro de campo e de situação viram parâmetros de GET /api/v1/queue. */
export function QueuePanel({ pageSize = 8 }: { pageSize?: number }) {
  const { settings, fields, version, currentId, select, summary } = useRuma()
  const params = useParams()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [field, setField] = useState('')
  const search = useDebounced(query.trim(), 300)
  const [page, setPage] = usePage([settings.operator, settings.field, filter, search, field].join('|'))
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const multi = !!summary?.previousPeriod

  const { data, error, loading } = useApiData(
    (signal) => getQueue(settings, { status: filter, search, filterField: field || undefined, page, pageSize }, signal),
    [settings.operator, settings.field, filter, search, field, page, pageSize, version],
  )

  // Depois de uma decisão, a página atual pode ficar vazia (ex.: filtro "Investigar"): volta para a última que existe.
  useClampPage(data?.meta, !data?.data.length, page, setPage)

  const columns: Column<QueueItem>[] = [
    { id: 'rank', header: '#', cell: (r) => r.rank, muted: true },
    { id: 'id', header: 'Poço', cell: (r) => <WellCell><span className="name"><b>{r.wellId}</b>{r.confianca === 'baixa' && <Tag title={`Confiança baixa: ${r.motivo_confianca ?? ''}. O R$ em risco conta ${params.confidenceWeight} na ordem da fila.`}>{confidenceTag(r)}</Tag>}</span><small>{r.field}</small></WellCell> },
    { id: 'oil', header: 'Petróleo', align: 'right', cell: (r) => bbl(r.petroleum) },
    multi
      ? { id: 'dev', header: 'Vazão vs. esperado', align: 'right', cell: (r) => (r.dev === null ? '—' : <Delta $down={r.dev <= -params.observeDrop / 100}>{pct(r.dev)}</Delta>) }
      : { id: 'bsw', header: 'BSW', align: 'right', cell: (r) => share(r.bsw) },
    { id: 'up', header: 'Operação', cell: (r) => <Uptime $low={r.uptime < params.uptimeBarLow / 100} style={{ ['--w' as string]: `${r.uptime * 100}%` }}><i />{share(r.uptime)}</Uptime> },
    { id: 'loss', header: 'R$ em risco/mês', align: 'right', cell: (r) => (r.loss ? money(r.loss) : '—') },
    { id: 'status', header: 'Situação', cell: (r) => <Badge status={r.status} /> },
  ]

  const open = (r: QueueItem) => {
    select(r.wellId)
    if (pathname !== '/fila') navigate('/fila')
    if (innerWidth < 960) setTimeout(() => document.getElementById('detail')?.scrollIntoView({ behavior: 'smooth' }))
  }

  return (
    <TableCard
      title="Poços por prioridade"
      subtitle={`${settings.operator}${settings.field ? ' · ' + settings.field : ''} · ordenados pelo R$ em risco (com peso menor para confiança baixa)`}
      icon="queue"
      reveal={false}
      toolbar={
        <>
          <TextField icon="search" type="search" aria-label="Buscar poço" placeholder="Buscar poço ou campo…" value={query} onChange={(e) => setQuery(e.target.value)} />
          {fields.length > 1 && !settings.field && (
            <SelectField icon="pin" aria-label="Filtrar campo" value={field} onChange={(e) => setField(e.target.value)} options={[{ value: '', label: 'Todos os campos' }, ...fields.map((f) => ({ value: f, label: f }))]} />
          )}
          <SelectField icon="layers" aria-label="Filtrar situação" value={filter} onChange={(e) => setFilter(e.target.value as StatusFilter)} options={FILTERS.map(([value, label]) => ({ value, label }))} />
        </>
      }
      table={{
        columns,
        rows: data?.data ?? [],
        rowKey: (r) => r.wellId,
        onRowClick: open,
        selectedKey: currentId ?? undefined,
        pageSize,
        noun: 'poços',
        total: data?.meta.total ?? 0,
        page,
        onPageChange: setPage,
        loading,
        emptyMessage: error ?? 'Nenhum poço corresponde à busca.',
      }}
    />
  )
}
