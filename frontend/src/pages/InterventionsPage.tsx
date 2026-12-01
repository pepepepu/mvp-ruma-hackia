import { useNavigate } from 'react-router-dom'
import { getQueue } from '../api/ruma'
import { useApiData, useClampPage, usePage } from '../api/useApiData'
import { Badge } from '../components/Badge'
import { TableCard } from '../components/cards'
import { ActionButton, EmptyState, MainScreenTemplate, NoDataState } from '../components/screen'
import { monthShort } from '../domain/format'
import { useRuma } from '../state/useRuma'

const PAGE_SIZE = 12

export function InterventionsPage() {
  const { hasData, status, error, settings, select, reload, loadedAt, summary, version } = useRuma()
  const navigate = useNavigate()
  const [page, setPage] = usePage(settings.operator + '|' + settings.field)
  const decided = summary?.totals.decided ?? 0

  const list = useApiData(
    hasData && settings.operator ? (signal) => getQueue(settings, { status: 'decided', page, pageSize: PAGE_SIZE }, signal) : null,
    [hasData, settings.operator, settings.field, page, version],
  )
  useClampPage(list.data?.meta, !list.data?.data.length, page, setPage)
  const total = list.data?.meta.total ?? decided

  return (
    <MainScreenTemplate
      icon="work"
      eyebrow="Operação"
      title="Intervenções"
      subtitle="Acompanhe as decisões registradas durante a triagem. Elas ficam no servidor e valem para toda a equipe."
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
            actions={<ActionButton variant="primary" icon="queue" onClick={() => navigate('/fila')}>Abrir fila de investigação</ActionButton>}
          />
        )
      }
    >
      <TableCard
        title={`${total} ${total === 1 ? 'decisão registrada' : 'decisões registradas'}`}
        icon="work"
        table={{
          rows: list.data?.data ?? [],
          rowKey: (r) => r.wellId,
          noun: 'decisões',
          pageSize: PAGE_SIZE,
          total,
          page,
          onPageChange: setPage,
          loading: list.loading,
          emptyMessage: list.error ?? 'Nenhuma decisão registrada.',
          columns: [
            { id: 'id', header: 'Poço', cell: (r) => <strong>{r.wellId}</strong> },
            { id: 'field', header: 'Campo', cell: (r) => r.field, muted: true },
            { id: 'status', header: 'Situação', cell: (r) => <Badge status={r.status} /> },
            {
              id: 'when',
              header: 'Registrada em',
              muted: true,
              cell: (r) =>
                (r.decision ? new Date(r.decision.decidedAt).toLocaleDateString('pt-BR') : '—') +
                (r.decision?.period ? ' · ref. ' + monthShort(r.decision.period) : ''),
            },
            { id: 'note', header: 'Observação', cell: (r) => r.decision?.note || '—', muted: true },
            { id: 'open', header: '', align: 'right', cell: (r) => <ActionButton icon="eye" onClick={() => { select(r.wellId); navigate('/fila') }}>Ver poço</ActionButton> },
          ],
        }}
      />
    </MainScreenTemplate>
  )
}
