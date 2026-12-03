import { useNavigate } from 'react-router-dom'
import { getQueue } from '../api/ruma'
import { useApiData, useClampPage, usePage } from '../api/useApiData'
import { Bento, EmptyState, NoDataState, PageTemplate } from '../components/screen'
import { Button, Card, Kpi, KpiColumn, KpiColumns, StatusTag, TableCard, WellCell } from '../components/ui'
import { fmt, monthLabel, monthShort } from '../domain/format'
import { useRuma } from '../state/useRuma'

const PAGE_SIZE = 20

export function InterventionsPage() {
  const { hasData, status, error, settings, select, reload, loadedAt, summary, period, version } = useRuma()
  const navigate = useNavigate()
  const [page, setPage] = usePage(settings.operator + '|' + settings.field)
  const decided = summary?.totals.decided ?? 0
  const by = summary?.totals.byStatus

  const list = useApiData(
    hasData && settings.operator ? (signal) => getQueue(settings, { status: 'decided', page, pageSize: PAGE_SIZE }, signal) : null,
    [hasData, settings.operator, settings.field, page, version],
  )
  useClampPage(list.data?.meta, !list.data?.data.length, page, setPage)
  const total = list.data?.meta.total ?? decided
  const open = (id: string) => {
    select(id)
    navigate('/fila')
  }

  return (
    <PageTemplate
      eyebrow={period ? `${settings.operator} · ${monthLabel(period)}` : undefined}
      title="Intervenções"
      subtitle="As decisões registradas durante a triagem. Ficam no servidor e valem para toda a equipe."
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      empty={
        !hasData ? <NoDataState /> : !decided && (
          <EmptyState
            icon="work"
            title="Nenhuma decisão registrada"
            description="Selecione um poço na fila para marcar uma visita ou descartar o alerta."
            actions={<Button variant="solid" icon="queue" onClick={() => navigate('/fila')}>Abrir fila de investigação</Button>}
          />
        )
      }
    >
      {by && (
        <Card>
          <KpiColumns $cols={3}>
            <KpiColumn $tone="ink"><Kpi size="md" label="Visita marcada" value={by['Visita marcada'] ?? 0} format={(n) => fmt(Math.round(n))} /></KpiColumn>
            <KpiColumn><Kpi size="md" label="Visitado" value={by.Visitado ?? 0} format={(n) => fmt(Math.round(n))} /></KpiColumn>
            <KpiColumn><Kpi size="md" label="Descartado" value={by.Descartado ?? 0} format={(n) => fmt(Math.round(n))} /></KpiColumn>
          </KpiColumns>
        </Card>
      )}
      <Bento $cols="minmax(0, 1fr)">
        <TableCard
          title={`${fmt(total)} ${total === 1 ? 'decisão registrada' : 'decisões registradas'}`}
          subtitle="Clique numa linha para abrir o poço na fila"
          table={{
            rows: list.data?.data ?? [],
            rowKey: (r) => r.wellId,
            noun: 'decisões',
            pageSize: PAGE_SIZE,
            total,
            page,
            onPageChange: setPage,
            loading: list.loading,
            onRowClick: (r) => open(r.wellId),
            emptyMessage: list.error ?? 'Nenhuma decisão registrada.',
            columns: [
              { id: 'id', header: 'Poço', cell: (r) => <WellCell><b>{r.wellId}</b><small>{r.field}</small></WellCell> },
              { id: 'status', header: 'Situação', cell: (r) => <StatusTag status={r.status} /> },
              {
                id: 'when',
                header: 'Registrada em',
                muted: true,
                cell: (r) =>
                  (r.decision ? new Date(r.decision.decidedAt).toLocaleDateString('pt-BR') : '—') +
                  (r.decision?.period ? ' · ref. ' + monthShort(r.decision.period) : ''),
              },
              { id: 'note', header: 'Observação', cell: (r) => r.decision?.note || '—', muted: true },
              { id: 'open', header: '', align: 'right', cell: (r) => <Button size="sm" variant="outline" trailing="arrowUpRight" onClick={(e) => { e.stopPropagation(); open(r.wellId) }}>Ver poço</Button> },
            ],
          }}
        />
      </Bento>
    </PageTemplate>
  )
}
