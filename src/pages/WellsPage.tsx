import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { Badge } from '../components/Badge'
import { TableCard, type Column } from '../components/cards'
import { ExportButton } from '../components/ExportButton'
import { FieldCard, FieldGrid } from '../components/FieldCard'
import { TextField } from '../components/forms'
import { ActionButton, MainScreenTemplate, NoDataState } from '../components/screen'
import { gsap, prefersReducedMotion, useGSAP } from '../components/screen/motion'
import { statusOf, summarizeFields } from '../domain/analysis'
import { bbl, fmt, monthLabel, share } from '../domain/format'
import type { RankedWell } from '../domain/types'
import { useRuma } from '../state/useRuma'
import { theme as t } from '../theme/tokens'

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  h2 { margin: 0; font-size: 18px; letter-spacing: -0.03em; color: ${t.color.text}; }
  p { margin: 2px 0 0; font-size: 13px; color: ${t.color.muted}; }
`
const Name = styled.span`
  display: flex;
  flex-direction: column;
  b { color: ${t.color.primaryText}; }
  small { color: ${t.color.muted}; font-size: 11.5px; }
`
const VISIBLE = 8

export function WellsPage() {
  const { base, status, ranked, decisions, reload, loadedAt, settings, period, select } = useRuma()
  const [field, setField] = useState('')
  const [all, setAll] = useState(false)
  const [query, setQuery] = useState('')
  const grid = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const fields = useMemo(() => summarizeFields(ranked, decisions), [ranked, decisions])
  const shown = all ? fields : fields.slice(0, VISIBLE)

  useGSAP(
    () => {
      if (prefersReducedMotion() || !grid.current) return
      gsap.from(grid.current.querySelectorAll('[data-card]'), { autoAlpha: 0, y: 14, duration: 0.45, stagger: 0.04, ease: 'power2.out' })
    },
    { dependencies: [all, fields.length], scope: grid },
  )

  const q = query.trim().toLowerCase()
  const rows = ranked.filter((r) => (!field || r.well.field === field) && (!q || (r.id + ' ' + r.well.operatorName + ' ' + r.well.installation).toLowerCase().includes(q)))
  const columns: Column<RankedWell>[] = [
    { id: 'id', header: 'Poço', cell: (r) => <Name><b>{r.id}</b>{r.well.operatorName !== r.id && <small>{r.well.operatorName}</small>}</Name> },
    { id: 'field', header: 'Campo', cell: (r) => r.well.field },
    { id: 'oil', header: 'Petróleo (bbl/d)', align: 'right', cell: (r) => bbl(r.petroleum) },
    { id: 'water', header: 'Água (bbl/d)', align: 'right', cell: (r) => bbl(r.water) },
    { id: 'bsw', header: 'BSW', align: 'right', cell: (r) => share(r.bsw) },
    { id: 'gas', header: 'Gás (mil m³/d)', align: 'right', cell: (r) => fmt(r.gas, 2) },
    { id: 'hours', header: 'Horas', align: 'right', cell: (r) => fmt(r.hours), muted: true },
    { id: 'inst', header: 'Instalação destino', cell: (r) => r.well.installation || '—', muted: true },
    { id: 'status', header: 'Situação', cell: (r) => <Badge status={statusOf(r, decisions)} /> },
  ]

  return (
    <MainScreenTemplate
      icon="well"
      eyebrow="Operação"
      title="Poços"
      subtitle={base && period ? `${fmt(ranked.length)} poços de ${settings.operator} em ${fields.length} ${fields.length === 1 ? 'campo' : 'campos'} · ${monthLabel(period)}` : 'Produção e situação dos poços por campo.'}
      actions={base && ranked.length > 0 && <ExportButton />}
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status === 'loading' ? 'loading' : 'ready'}
      empty={(!base || !ranked.length) && <NoDataState />}
    >
      <Head data-reveal>
        <div>
          <h2>Campos</h2>
          <p>{field ? `Mostrando só ${field}. Clique de novo para ver todos.` : 'Clique em um campo para filtrar os poços.'}</p>
        </div>
        {fields.length > VISIBLE && (
          <ActionButton variant="ghost" icon={all ? 'prev' : 'grid'} onClick={() => setAll(!all)}>{all ? 'Mostrar menos' : `Ver os ${fields.length} campos`}</ActionButton>
        )}
      </Head>
      <FieldGrid ref={grid} data-reveal>
        {shown.map((s) => <FieldCard key={s.field} summary={s} active={field === s.field} onClick={() => setField(field === s.field ? '' : s.field)} />)}
      </FieldGrid>
      <div data-reveal>
        <TableCard
          title={field ? `Poços de ${field}` : 'Todos os poços'}
          subtitle="Médias diárias do mês, no formato da ANP"
          icon="well"
          toolbar={<TextField icon="search" type="search" aria-label="Buscar poço" placeholder="Buscar poço ou instalação…" value={query} onChange={(e) => setQuery(e.target.value)} />}
          table={{ columns, rows, rowKey: (r) => r.id, pageSize: 12, noun: 'poços', resetKey: field + '|' + q, onRowClick: (r) => { select(r.id); navigate('/fila') }, emptyMessage: 'Nenhum poço encontrado.' }}
        />
      </div>
    </MainScreenTemplate>
  )
}
