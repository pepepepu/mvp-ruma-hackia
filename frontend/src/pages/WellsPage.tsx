import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { getQueue } from '../api/ruma'
import type { QueueItem } from '../api/types'
import { useApiData, useClampPage, useDebounced, usePage } from '../api/useApiData'
import { Badge } from '../components/Badge'
import { Card, Clip, TableCard, WellCell, type Column } from '../components/cards'
import { ExportButton } from '../components/ExportButton'
import { FieldCard } from '../components/FieldCard'
import { TextField } from '../components/forms'
import { Icon } from '../components/Icon'
import { MainScreenTemplate, NoDataState, Split } from '../components/screen'
import { gsap, prefersReducedMotion, useGSAP } from '../components/screen/motion'
import { bbl, fmt, monthLabel, share } from '../domain/format'
import { useRuma } from '../state/useRuma'
import { theme as t } from '../theme/tokens'

/** Lista de campos: rola por dentro do card. */
const FieldList = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: grid;
  align-content: start;
  gap: 10px;
  padding: 4px 12px 16px;
  scrollbar-width: thin;
  scrollbar-color: ${t.color.border} transparent;
  @media (max-width: 960px) { max-height: 420px; }
`
/** "Todos os campos": mesma linguagem do card de campo, em versão compacta. */
const AllFields = styled.button<{ $active: boolean }>`
  display: flex !important;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px !important;
  border-radius: ${t.radius.md} !important;
  border: 1px solid ${(p) => (p.$active ? t.color.primary : t.color.border)} !important;
  background: ${(p) => (p.$active ? t.color.primarySoft : t.color.surface)} !important;
  color: ${(p) => (p.$active ? t.color.primaryText : t.color.text)};
  font-size: 13.5px;
  text-align: left;
  transition: border-color 0.15s ease, background 0.15s ease;
  small { font-size: 12px; font-weight: 500; color: ${t.color.muted}; }
`
/** Envolve o card da tabela. Na troca de campo só as linhas animam (fade do DataTable), para não piscar duas vezes. */
const TableSlot = styled.div`
  min-height: 0;
  display: flex;
  flex-direction: column;
  > * { flex: 1; }
`
const PAGE_SIZE = 20

export function WellsPage() {
  const { hasData, status, error, summary, reload, loadedAt, settings, period, select, version } = useRuma()
  const [field, setField] = useState('')
  const [query, setQuery] = useState('')
  const search = useDebounced(query.trim(), 300)
  const [page, setPage] = usePage([settings.operator, settings.field, field, search].join('|'))
  const list = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const fields = summary?.fields ?? []
  const totals = summary?.totals

  const wells = useApiData(
    hasData && settings.operator ? (signal) => getQueue(settings, { filterField: field || undefined, search, page, pageSize: PAGE_SIZE }, signal) : null,
    [hasData, settings.operator, settings.field, field, search, page, version],
  )
  useClampPage(wells.data?.meta, !wells.data?.data.length, page, setPage)

  // Surgimento dos cards de campo, em sequência curta.
  useGSAP(
    () => {
      if (prefersReducedMotion() || !list.current) return
      const items = list.current.querySelectorAll('[data-card]')
      if (items.length) gsap.fromTo(items, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power2.out', stagger: 0.035, delay: 0.15, clearProps: 'transform' })
    },
    { dependencies: [fields.length] },
  )

  const columns: Column<QueueItem>[] = [
    { id: 'id', header: 'Poço', cell: (r) => <WellCell><b>{r.wellId}</b><small>{field ? (r.wellOperatorName !== r.wellId ? r.wellOperatorName : '—') : r.field}</small></WellCell> },
    { id: 'status', header: 'Situação', cell: (r) => <Badge status={r.status} /> },
    { id: 'oil', header: 'Petróleo', align: 'right', cell: (r) => <b>{bbl(r.petroleum)}</b> },
    { id: 'water', header: 'Água', align: 'right', cell: (r) => bbl(r.water) },
    { id: 'bsw', header: 'BSW', align: 'right', cell: (r) => share(r.bsw), muted: true },
    { id: 'gas', header: 'Gás', align: 'right', cell: (r) => fmt(r.gas, 2), muted: true },
    { id: 'hours', header: 'Horas', align: 'right', cell: (r) => fmt(r.hours), muted: true },
    { id: 'inst', header: 'Instalação', cell: (r) => (r.installation ? <Clip title={r.installation}>{r.installation}</Clip> : '—'), muted: true },
  ]

  return (
    <MainScreenTemplate
      fit
      title="Poços"
      subtitle={summary && period ? `${fmt(summary.totals.wells)} poços de ${settings.operator} em ${fields.length} ${fields.length === 1 ? 'campo' : 'campos'} · ${monthLabel(period)}` : 'Produção e situação dos poços por campo.'}
      actions={!!summary?.totals.wells && <ExportButton />}
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      empty={(!hasData || !summary?.totals.wells) && <NoDataState />}
    >
      <Split $cols="minmax(280px, 0.65fr) minmax(0, 1.7fr)">
        <Card fill padding="none" title="Campos" info="Clique em um campo para ver só os poços dele. Petróleo em bbl/dia, média do mês.">
          <FieldList ref={list}>
            <AllFields type="button" $active={!field} aria-pressed={!field} onClick={() => setField('')} data-card>
              <span><b>Todos os campos</b><br /><small>{fmt(totals?.wells ?? 0)} poços · {fields.length} campos</small></span>
              {!field && <Icon name="check" size={18} className="" />}
            </AllFields>
            {fields.map((s) => <FieldCard key={s.field} summary={s} active={field === s.field} onClick={() => setField(field === s.field ? '' : s.field)} />)}
          </FieldList>
        </Card>
        <TableSlot>
          <TableCard
            fill
            reveal
            title={field ? field : 'Todos os poços'}
            subtitle={field ? 'Poços do campo, na ordem da fila' : undefined}
            info="Médias diárias do mês, no formato da ANP: petróleo e água em bbl/dia, gás em mil m³/dia."
            toolbar={<TextField icon="search" type="search" aria-label="Buscar poço" placeholder="Buscar poço ou instalação…" value={query} onChange={(e) => setQuery(e.target.value)} />}
            table={{
              columns,
              rows: wells.data?.data ?? [],
              rowKey: (r) => r.wellId,
              pageSize: PAGE_SIZE,
              noun: 'poços',
              total: wells.data?.meta.total ?? 0,
              page,
              onPageChange: setPage,
              loading: wells.loading,
              onRowClick: (r) => {
                select(r.wellId)
                navigate('/fila')
              },
              emptyMessage: wells.error ?? 'Nenhum poço encontrado.',
            }}
          />
        </TableSlot>
      </Split>
    </MainScreenTemplate>
  )
}
