import { useNavigate } from 'react-router-dom'
import { Badge } from '../components/Badge'
import { TableCard } from '../components/cards'
import { ActionButton, EmptyState, MainScreenTemplate, NoDataState } from '../components/screen'
import { statusOf } from '../domain/analysis'
import { monthShort } from '../domain/format'
import { useRuma } from '../state/useRuma'

export function InterventionsPage() {
  const { base, status, ranked, decisions, select, reload, loadedAt } = useRuma()
  const navigate = useNavigate()
  const entries = ranked.filter((r) => Object.hasOwn(decisions, r.id))
  return (
    <MainScreenTemplate
      icon="work"
      eyebrow="Operação"
      title="Intervenções"
      subtitle="Acompanhe as decisões registradas durante a triagem."
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status === 'loading' ? 'loading' : 'ready'}
      empty={
        !base ? <NoDataState /> : !entries.length && (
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
        title={`${entries.length} ${entries.length === 1 ? 'decisão registrada' : 'decisões registradas'}`}
        icon="work"
        table={{
          rows: entries,
          rowKey: (r) => r.id,
          noun: 'decisões',
          columns: [
            { id: 'id', header: 'Poço', cell: (r) => <strong>{r.id}</strong> },
            { id: 'field', header: 'Campo', cell: (r) => r.well.field, muted: true },
            { id: 'status', header: 'Situação', cell: (r) => <Badge status={statusOf(r, decisions)} /> },
            { id: 'when', header: 'Registrada em', cell: (r) => (decisions[r.id].at ? new Date(decisions[r.id].at!).toLocaleDateString('pt-BR') : '—') + (decisions[r.id].period ? ' · ref. ' + monthShort(decisions[r.id].period!) : ''), muted: true },
            { id: 'note', header: 'Observação', cell: (r) => decisions[r.id].note || '—', muted: true },
            { id: 'open', header: '', align: 'right', cell: (r) => <ActionButton icon="eye" onClick={() => { select(r.id); navigate('/fila') }}>Ver poço</ActionButton> },
          ],
        }}
      />
    </MainScreenTemplate>
  )
}
