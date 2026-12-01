/**
 * Formatos de resposta da API. Espelham backend/src/modules/** /*.types.ts.
 * Referência completa: backend/docs/endpoints.md ou http://localhost:3333/docs.
 */
import type { AlertState, DecisionStatus, Reason, Status } from '../domain/types'

export interface Pagination {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface Decision {
  wellId: string
  status: DecisionStatus
  note: string
  period: string | null
  decidedAt: string
}

export interface QueueItem {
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
  alert: AlertState
  status: Status
  decision: Decision | null
  reasons: Reason[]
}

export interface SeriesPoint {
  period: string
  petroleum: number | null
  water: number | null
  uptime: number | null
}

export interface PeerStats {
  count: number
  operators: number
  petroleum: number | null
  bsw: number | null
  uptime: number | null
  factor: number | null
}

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
  period: string | null
  previousPeriod: string | null
  periods: string[]
}

export interface QueuePage {
  data: QueueItem[]
  meta: QueueMeta & Pagination
}

export interface FieldSummary {
  field: string
  wells: number
  producing: number
  petroleum: number
  water: number
  bsw: number | null
  uptime: number | null
  investigate: number
  healthy: number
  loss: number
  series: number[]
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

export interface WellOption {
  wellId: string
  field: string
  rank: number
}

export interface BasinOperator {
  operator: string
  wells: number
  petroleum: number
  perWell: number | null
  bsw: number | null
  uptime: number | null
}

export interface NeighborWell {
  wellId: string
  operator: string
  field: string
  petroleum: number
  bsw: number | null
  uptime: number
  change: number | null
}

export interface NeighborsResponse {
  wellId: string
  operator: string
  basin: string
  period: string
  previousPeriod: string | null
  operators: BasinOperator[]
  peers: { data: NeighborWell[]; meta: Pagination }
}

export interface OperatorSummary {
  operator: string
  wells: number
  producingWells: number
  basins: number
  fields: number
  petroleum: number
  water: number
  gasTotal: number
  bsw: number | null
}

export interface PeriodSummary {
  period: string
  days: number
  wells: number
  producingWells: number
  operators: number
  petroleum: number
  water: number
  gasTotal: number
  bsw: number | null
  sourceFile: string
  importedAt: string
  anpUpdatedAt: string | null
}

export interface ImportResult {
  file: string
  status: 'imported' | 'skipped' | 'failed'
  periods: string[]
  replacedPeriods: string[]
  rows: number
  records: number
  reason?: string
}

/** Filtros de situação aceitos por GET /api/v1/queue. */
export type StatusFilter = 'all' | 'priority' | 'decided' | Status

/** Valores dos parâmetros da fila, em unidades de gente (10 = 10%). Espelha parameters.definitions.ts do backend. */
export interface ParameterValues {
  investigateDrop: number
  observeDrop: number
  uptimeInvestigate: number
  uptimeGap: number
  barrelPrice: number
  lossDays: number
  barrelPriceNote: string
  uptimeTarget: number
  downtimeCap: number
  waterMargin: number
  minPeers: number
  peerFactorMin: number
  peerFactorMax: number
  ownFactorMin: number
  ownFactorMax: number
  trendWindow: number
  trendAlert: number
  uptimeBarLow: number
  fieldHealthyLow: number
  variationGap: number
}

export type ParameterKey = keyof ParameterValues
export type ParameterUnit = 'percent' | 'points' | 'brl_per_bbl' | 'days' | 'times' | 'wells' | 'months' | 'factor' | 'text'

interface BaseParameterDefinition {
  key: ParameterKey
  label: string
  description: string
  group: 'triage' | 'value' | 'advanced'
  section?: 'calculation' | 'display'
  unit: ParameterUnit
}

export type ParameterDefinition =
  | (BaseParameterDefinition & { type: 'number'; default: number; min: number; max: number; step: number; integer?: boolean })
  | (BaseParameterDefinition & { type: 'text'; default: string; maxLength: number })

export interface ParametersState {
  values: ParameterValues
  defaults: ParameterValues
  definitions: ParameterDefinition[]
  customized: ParameterKey[]
  updatedAt: string | null
}

export interface QueueImpact {
  wells: number
  byAlert: Record<AlertState, number>
  loss: number
  investigateLoss: number
}
