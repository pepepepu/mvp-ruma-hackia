import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { statusOf } from '../domain/analysis'
import { bbl, money, pct, share } from '../domain/format'
import { STATUSES, type RankedWell } from '../domain/types'
import { useLoadedRuma } from '../state/useRuma'
import { theme as t } from '../theme/tokens'
import { Badge } from './Badge'
import { TableCard, type Column } from './cards'
import { SelectField, TextField } from './forms'

const FILTERS: [string, string][] = [['all', 'Todas as situações'], ['priority', 'Prioritários'], ...STATUSES.map((s): [string, string] => [s, s])]

const WellCell = styled.span`
  display: flex;
  flex-direction: column;
  gap: 1px;
  b { color: ${t.color.primaryText}; font-size: 13.5px; }
  small { color: ${t.color.muted}; font-size: 11.5px; }
`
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
export function QueuePanel({ pageSize = 8 }: { pageSize?: number }) {
  const { ranked, decisions, selected, select, fields, settings, base } = useLoadedRuma()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [field, setField] = useState('')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const multi = base.periods.length > 1

  const q = query.trim().toLowerCase()
  const rows = ranked.filter((r) => {
    const s = statusOf(r, decisions)
    const text = (r.id + ' ' + r.well.operatorName + ' ' + r.well.field).toLowerCase()
    return (!q || text.includes(q)) && (!field || r.well.field === field) &&
      (filter === 'all' || (filter === 'priority' ? s === 'Investigar' || s === 'Observar' : s === filter))
  })

  const columns: Column<RankedWell>[] = [
    { id: 'rank', header: '#', cell: (r) => ranked.indexOf(r) + 1, muted: true },
    { id: 'id', header: 'Poço', cell: (r) => <WellCell><b>{r.id}</b><small>{r.well.field}</small></WellCell> },
    { id: 'oil', header: 'Petróleo', align: 'right', cell: (r) => bbl(r.petroleum) },
    multi
      ? { id: 'dev', header: 'Vs. esperado', align: 'right', cell: (r) => (r.dev === null ? '—' : <Delta $down={r.dev <= -0.035}>{pct(r.dev)}</Delta>) }
      : { id: 'bsw', header: 'BSW', align: 'right', cell: (r) => share(r.bsw) },
    { id: 'up', header: 'Operação', cell: (r) => <Uptime $low={r.uptime < 0.75} style={{ ['--w' as string]: `${r.uptime * 100}%` }}><i />{share(r.uptime)}</Uptime> },
    { id: 'loss', header: 'Perda/mês', align: 'right', cell: (r) => (r.loss ? money(r.loss) : '—') },
    { id: 'status', header: 'Situação', cell: (r) => <Badge status={statusOf(r, decisions)} /> },
  ]

  const open = (r: RankedWell) => {
    select(r.id)
    if (pathname !== '/fila') navigate('/fila')
    if (innerWidth < 960) setTimeout(() => document.getElementById('detail')?.scrollIntoView({ behavior: 'smooth' }))
  }

  return (
    <TableCard
      title="Poços por prioridade"
      subtitle={`${settings.operator}${settings.field ? ' · ' + settings.field : ''} · ordenados pela perda estimada`}
      icon="queue"
      reveal={false}
      toolbar={
        <>
          <TextField icon="search" type="search" aria-label="Buscar poço" placeholder="Buscar poço ou campo…" value={query} onChange={(e) => setQuery(e.target.value)} />
          {fields.length > 1 && !settings.field && (
            <SelectField icon="pin" aria-label="Filtrar campo" value={field} onChange={(e) => setField(e.target.value)} options={[{ value: '', label: 'Todos os campos' }, ...fields.map((f) => ({ value: f, label: f }))]} />
          )}
          <SelectField icon="layers" aria-label="Filtrar situação" value={filter} onChange={(e) => setFilter(e.target.value)} options={FILTERS.map(([value, label]) => ({ value, label }))} />
        </>
      }
      table={{ columns, rows, rowKey: (r) => r.id, onRowClick: open, selectedKey: selected || ranked[0]?.id, pageSize, noun: 'poços', resetKey: filter + '|' + q + '|' + field, emptyMessage: 'Nenhum poço corresponde à busca.' }}
    />
  )
}
