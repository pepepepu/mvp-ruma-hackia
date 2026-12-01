/** Formatos de resposta das rotas da fila. Descritos em docs/endpoints.md. */
import type { AlertState, BasinOperatorSummary, FieldSummary, PeerStats, Reason, SeriesPoint, Status } from './queue.engine.ts'
import type { Decision } from '../decisions/decisions.types.ts'

/** Um poço na fila (linha das tabelas). */
export interface QueueItem {
  /** Posição na fila da operadora (e do campo, se escolhido), começando em 1. Não muda com filtros. */
  rank: number
  wellId: string
  wellOperatorName: string
  operator: string
  field: string
  fields: string[]
  basin: string
  state: string
  installation: string
  api: number | null
  period: string
  petroleum: number
  water: number
  gas: number
  hours: number
  uptime: number
  bsw: number | null
  previous: number | null
  expected: number | null
  dev: number | null
  lossBbl: number
  loss: number
  /** Alerta calculado. */
  alert: AlertState
  /** Situação exibida: a decisão, se houver; senão, o alerta. */
  status: Status
  decision: Decision | null
  reasons: Reason[]
}

/** Detalhe de um poço da fila (painel lateral). */
export interface QueueWellDetail extends QueueItem {
  contract: string
  stream: string
  installationType: string
  ownFactor: number | null
  series: SeriesPoint[]
  peers: PeerStats
  queueSize: number
}

export interface QueueMeta {
  operator: string
  field: string
  /** Mês da fila (o mais recente do banco). */
  period: string | null
  /** Mês anterior, usado para o esperado; null com um único mês. */
  previousPeriod: string | null
  periods: string[]
}

export interface QueuePage {
  data: QueueItem[]
  meta: QueueMeta & { page: number; pageSize: number; total: number; totalPages: number }
}

export interface QueueSummary extends QueueMeta {
  totals: {
    wells: number
    producing: number
    petroleum: number
    water: number
    gas: number
    bsw: number | null
    loss: number
    investigateLoss: number
    decided: number
    alerts: number
    byStatus: Record<Status, number>
  }
  fields: FieldSummary[]
  topLosses: QueueItem[]
  firstWellId: string | null
}

export interface NeighborWell {
  wellId: string
  operator: string
  field: string
  petroleum: number
  bsw: number | null
  uptime: number
  /** Variação do petróleo frente ao mês anterior; null sem mês anterior ou sem produção nele. */
  change: number | null
}

export interface NeighborsResponse {
  wellId: string
  operator: string
  basin: string
  period: string
  previousPeriod: string | null
  operators: BasinOperatorSummary[]
  peers: { data: NeighborWell[]; meta: { page: number; pageSize: number; total: number; totalPages: number } }
}
