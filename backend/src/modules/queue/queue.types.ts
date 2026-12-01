/** Formatos de resposta das rotas da fila. Descritos em docs/endpoints.md. */
import type { AlertState, BasinOperatorSummary, DeclineCurve, ExpectedSource, FieldSummary, PeerCriterion, PeerStats, Reason, SeriesPoint, Status } from './queue.engine.ts'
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
  /** Vazão por dia produzido (petróleo ÷ fração do mês operada). */
  rate: number | null
  previous: number | null
  /** Petróleo esperado no mês (média diária) = real + perda. */
  expected: number | null
  /** Vazão por dia produzido esperada (curva de declínio, ou último mês válido × variação dos parecidos). */
  expectedRate: number | null
  expectedSource: ExpectedSource | null
  /** Fração do mês que o poço deveria operar (mediana dos parecidos, limitada). */
  targetUptime: number
  /** Desvio da vazão por dia produzido frente à esperada. */
  dev: number | null
  /** Perda por vazão abaixo da esperada, nas horas em que operou (bbl/dia). */
  rateLossBbl: number
  /** Perda por horas paradas além do normal dos parecidos (bbl/dia). */
  downtimeLossBbl: number
  lossBbl: number
  /** R$ em risco no mês: lossBbl × dias × preço. A fila é ordenada por ele. */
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
  curve: DeclineCurve | null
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
  /** Vazão por dia produzido no mês; null sem produção. */
  rate: number | null
  /** Vazão base usada para decidir se é parecido. */
  baseRate: number
  /** Variação do petróleo frente ao mês anterior; null sem mês anterior ou sem produção nele. */
  change: number | null
}

export interface NeighborsResponse {
  wellId: string
  operator: string
  basin: string
  period: string
  previousPeriod: string | null
  /** Como os parecidos foram escolhidos e a faixa de vazão base usada. */
  criterion: PeerCriterion | null
  baseRate: number | null
  rateMin: number | null
  rateMax: number | null
  operators: BasinOperatorSummary[]
  peers: { data: NeighborWell[]; meta: { page: number; pageSize: number; total: number; totalPages: number } }
}
