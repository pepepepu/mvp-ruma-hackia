import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { getIdleIds, getQueue } from '../api/ruma'
import type { QueueItem, StatusFilter } from '../api/types'
import { useApiData, useClampPage, useDebounced, usePage } from '../api/useApiData'
import { money, pct, share } from '../domain/format'
import { STATUSES } from '../domain/types'
import { useParams, useRuma } from '../state/useRuma'
import { theme as t } from '../theme/tokens'
import { Badge } from './Badge'
import { Icon } from './Icon'
import { Money, TableCard, WellCell, type Column, type SortState } from './cards'
import { SelectField, TextField } from './forms'

const FILTERS: [StatusFilter, string][] = [['all', 'Todas as situações'], ['priority', 'Prioritários'], ...STATUSES.map((s): [StatusFilter, string] => [s, s])]

/** Confiança baixa: pill com ícone e o motivo resumido; o texto completo fica no tooltip. */
const LowConfidence = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 8px 1px 6px;
  border-radius: 999px;
  border: 1px solid ${t.color.border};
  color: ${t.color.muted};
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  cursor: help;
`
/** Poço que também está em Poços parados: pill clicável que abre a outra lista. */
const IdleTag = styled.button`
  && {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 1px 8px 1px 6px;
    border-radius: 999px;
    border: 1px solid ${t.color.primaryBorder};
    background: ${t.color.primarySoft};
    color: ${t.color.primaryText};
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
  }
`
const confidenceLabel = (r: QueueItem) => {
  const m = r.motivo_confianca ?? ''
  if (m.startsWith('Poço novo')) {
    const n = m.match(/\((\d+)/)?.[1]
    return n ? `Poço novo · ${n}m` : 'Poço novo'
  }
  if (m.startsWith('Curva-tipo')) return 'Curva-tipo'
  if (m.startsWith('Ajuste')) return 'Poucos meses'
  return 'Poucos dados'
}
const confidenceText = (r: QueueItem) => (r.motivo_confianca?.startsWith('Poço novo') ? 'Poço novo, confiança baixa' : `Confiança baixa: ${r.motivo_confianca ?? 'poucos dados'}`)
/** Operação baixa ganha cor âmbar; o resto segue o estilo das outras tabelas. */
const Uptime = styled.span<{ $low: boolean }>`
  ${(p) => p.$low && `color: ${t.color.amber}; font-weight: 700;`}
`
const Delta = styled.span<{ $down: boolean }>`
  color: ${(p) => (p.$down ? t.color.amber : t.color.muted)};
  font-weight: ${(p) => (p.$down ? 700 : 500)};
`

/** Fila paginada no servidor: busca, filtro de campo e de situação viram parâmetros de GET /api/v1/queue. */
export function QueuePanel({ pageSize = 8, fill = false }: { pageSize?: number; fill?: boolean }) {
  const { settings, fields, version, currentId, select, summary } = useRuma()
  const params = useParams()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [field, setField] = useState('')
  const search = useDebounced(query.trim(), 300)
  const [sort, setSort] = useState<SortState | null>(null)
  const [page, setPage] = usePage([settings.operator, settings.field, filter, search, field, sort?.id, sort?.dir].join('|'))
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const multi = !!summary?.previousPeriod
  const idle = useApiData((signal) => getIdleIds(settings.operator, signal), [settings.operator, version])
  const idleIds = new Set(idle.data?.data ?? [])

  const { data, error, loading } = useApiData(
    (signal) => getQueue(settings, { status: filter, search, filterField: field || undefined, sort: sort?.id as 'loss' | 'dev' | undefined, dir: sort?.dir, page, pageSize }, signal),
    [settings.operator, settings.field, filter, search, field, sort?.id, sort?.dir, page, pageSize, version],
  )

  // Depois de uma decisão, a página atual pode ficar vazia (ex.: filtro "Investigar"): volta para a última que existe.
  useClampPage(data?.meta, !data?.data.length, page, setPage)

  // 1º clique: piores primeiro (maior R$ / maior queda); 2º: inverso; 3º: volta à ordem da fila.
  const toggleSort = (id: string) =>
    setSort((cur) => {
      const first = id === 'loss' ? 'desc' : 'asc'
      if (cur?.id !== id) return { id, dir: first }
      return cur.dir === first ? { id, dir: first === 'desc' ? 'asc' : 'desc' } : null
    })

  const columns: Column<QueueItem>[] = [
    { id: 'rank', header: '#', cell: (r) => r.rank, muted: true },
    { id: 'id', header: 'Poço', cell: (r) => <WellCell><span className="name"><b>{r.wellId}</b>{idleIds.has(r.wellId) && <IdleTag type="button" title="Também em Poços parados: ver o potencial de reativação" onClick={(e) => { e.stopPropagation(); navigate(`/parados?poco=${encodeURIComponent(r.wellId)}`) }}><Icon name="power" size={12} className="" />Parado</IdleTag>}{r.confianca === 'baixa' && <LowConfidence title={`${confidenceText(r)}. O R$ em risco conta ×${params.confidenceWeight} na ordem da fila.`} aria-label={confidenceText(r)}><Icon name="info" size={13} className="" />{confidenceLabel(r)}</LowConfidence>}</span><small>{r.field}</small></WellCell> },
    { id: 'loss', header: 'R$ em risco', align: 'right', sortable: true, cell: (r) => <Money $zero={!r.loss}>{r.loss ? money(r.loss) : '—'}</Money> },
    { id: 'status', header: 'Situação', cell: (r) => <Badge status={r.status} /> },
    multi
      ? { id: 'dev', header: 'Vs. esperado', align: 'right', sortable: true, cell: (r) => (r.dev === null ? '—' : <Delta $down={r.dev <= -params.observeDrop / 100}>{pct(r.dev)}</Delta>) }
      : { id: 'bsw', header: 'BSW', align: 'right', cell: (r) => share(r.bsw), muted: true },
    { id: 'up', header: 'Operação', align: 'right', cell: (r) => <Uptime $low={r.uptime < params.uptimeBarLow / 100}>{share(r.uptime)}</Uptime>, muted: true },
  ]

  const open = (r: QueueItem) => {
    select(r.wellId)
    if (pathname !== '/fila') navigate('/fila')
    if (innerWidth < 960) setTimeout(() => document.getElementById('detail')?.scrollIntoView({ behavior: 'smooth' }))
  }

  return (
    <TableCard
      fill={fill}
      title="Poços por prioridade"
      info="Ordenados pelo R$ em risco por mês. Poços com confiança baixa (pill ao lado do nome) contam com peso menor na ordem."
     
      toolbar={
        <>
          <TextField icon="search" type="search" aria-label="Buscar poço" placeholder="Buscar poço ou campo…" value={query} onChange={(e) => setQuery(e.target.value)} />
          {fields.length > 1 && !settings.field && (
            <SelectField icon="pin" aria-label="Filtrar campo" value={field} onChange={setField} options={[{ value: '', label: 'Todos os campos' }, ...fields.map((f) => ({ value: f, label: f }))]} />
          )}
          <SelectField icon="layers" aria-label="Filtrar situação" value={filter} onChange={(v) => setFilter(v as StatusFilter)} options={FILTERS.map(([value, label]) => ({ value, label }))} />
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
        sort: { value: sort, onChange: toggleSort },
        emptyMessage: error ?? 'Nenhum poço corresponde à busca.',
      }}
    />
  )
}
